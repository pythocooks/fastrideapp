import type { IncomingMessage, Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { type User, userForToken } from './auth.ts';
import type { Db } from './db.ts';

/**
 * WebSocket hub. Clients connect to /ws?token=<session>, receive JSON events:
 *   { type: 'trip', trip }               a trip they can see changed
 *   { type: 'message', thread, message } new chat message
 *   { type: 'driver', driver }           (ops only) a chauffeur's status or location changed
 *   { type: 'notify', title, body, data } something needs attention
 */
export class Hub {
  private sockets = new Map<string, Set<WebSocket>>();
  private db: Db;
  constructor(db: Db) { this.db = db; }

  attach(server: Server) {
    const wss = new WebSocketServer({ server, path: '/ws' });
    wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const token = new URL(req.url ?? '', 'http://x').searchParams.get('token');
      const user = userForToken(this.db, token);
      if (!user) return ws.close(4401, 'unauthorized');
      const set = this.sockets.get(user.id) ?? new Set();
      set.add(ws);
      this.sockets.set(user.id, set);
      (ws as any).user = user;
      (ws as any).alive = true;
      ws.on('pong', () => ((ws as any).alive = true));
      ws.on('close', () => set.delete(ws));
      ws.send(JSON.stringify({ type: 'hello', userId: user.id }));
    });
    const ping = setInterval(() => {
      for (const ws of wss.clients) {
        if (!(ws as any).alive) { ws.terminate(); continue; }
        (ws as any).alive = false;
        ws.ping();
      }
    }, 30000);
    ping.unref();
    server.on('close', () => wss.close());
    wss.on('close', () => clearInterval(ping));
    return wss;
  }

  send(userId: string, event: object) {
    const msg = JSON.stringify(event);
    for (const ws of this.sockets.get(userId) ?? []) if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  }

  adminIds(): string[] {
    return (this.db.prepare("SELECT id FROM users WHERE role = 'admin'").all() as { id: string }[]).map((r) => r.id);
  }

  toAdmins(event: object) {
    for (const a of this.adminIds()) this.send(a, event);
  }

  isConnected(userId: string) {
    return [...(this.sockets.get(userId) ?? [])].some((s) => s.readyState === WebSocket.OPEN);
  }

  /** In-app alert over WebSocket, plus an Expo push notification for when the app is closed. */
  notify(userIds: string[], title: string, body: string, data: Record<string, unknown> = {}) {
    for (const uid of userIds) this.send(uid, { type: 'notify', title, body, data });
    const rows = userIds.length
      ? (this.db.prepare(`SELECT push_token FROM users WHERE push_token IS NOT NULL AND id IN (${userIds.map(() => '?').join(',')})`).all(...userIds) as { push_token: string }[])
      : [];
    const messages = rows.map((r) => ({ to: r.push_token, title, body, data, sound: 'default' }));
    if (!messages.length) return;
    fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    }).catch((e) => console.warn('[push] send failed:', e.message));
  }
}

export type { User };
