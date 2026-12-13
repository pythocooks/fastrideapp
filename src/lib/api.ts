import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * API base URL: EXPO_PUBLIC_API_URL at build time, else app.json extra.apiUrl.
 * On a phone, "localhost" is the phone itself; set EXPO_PUBLIC_API_URL to your
 * machine's LAN address or the deployed API.
 */
export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string) || 'http://localhost:4000').replace(/\/$/, '');

const TOKEN_KEY = 'fastride.session';
let token: string | null = null;

export const tokenStore = {
  async load() {
    token = Platform.OS === 'web' ? globalThis.localStorage?.getItem(TOKEN_KEY) ?? null : await SecureStore.getItemAsync(TOKEN_KEY);
    return token;
  },
  async save(t: string | null) {
    token = t;
    if (Platform.OS === 'web') {
      if (t) globalThis.localStorage?.setItem(TOKEN_KEY, t); else globalThis.localStorage?.removeItem(TOKEN_KEY);
    } else if (t) await SecureStore.setItemAsync(TOKEN_KEY, t);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
  get: () => token,
};

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, message: string, body?: any) { super(message); this.status = status; this.body = body; }
}

export async function api<T = any>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach Fast-Ride. Check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.error ?? `Request failed (${res.status})`, json);
  return json as T;
}

/** Live updates. Reconnects with backoff; `onOpen` lets callers refetch after a gap. */
export function connectLive(onEvent: (e: any) => void, onOpen: () => void) {
  let ws: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = () => {
    if (closed || !token) return;
    ws = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/ws?token=${encodeURIComponent(token)}`);
    ws.onopen = () => { attempt = 0; onOpen(); };
    ws.onmessage = (m) => { try { onEvent(JSON.parse(String(m.data))); } catch {} };
    ws.onclose = (e) => {
      if (closed || e.code === 4401) return;
      timer = setTimeout(open, Math.min(15000, 500 * 2 ** attempt++));
    };
  };
  open();
  return () => { closed = true; clearTimeout(timer); ws?.close(); };
}
