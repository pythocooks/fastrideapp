import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from './config.ts';
import { type Db, now } from './db.ts';

export type User = { id: string; phone: string | null; name: string; email: string; role: 'rider' | 'driver' | 'admin'; rating: number; business_account: number; created_at: number };

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** US numbers only, stored as E.164. */
export function normalizePhone(input: unknown): string {
  const d = String(input ?? '').replace(/\D/g, '');
  const ten = d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
  if (ten.length !== 10) throw new HttpError(400, 'Enter a 10-digit US mobile number');
  return '+1' + ten;
}

const OTP_TTL = 10 * 60000;
const DEV_CODE = '000000';

export async function startOtp(db: Db, phone: string) {
  if (config.devAuth) {
    const code = String(randomInt(0, 1e6)).padStart(6, '0');
    db.prepare('INSERT INTO otp_codes (phone, code, expires_at, attempts) VALUES (?,?,?,0) ON CONFLICT(phone) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0').run(phone, code, now() + OTP_TTL);
    console.log(`[auth] dev code for ${phone}: ${code} (or ${DEV_CODE})`);
    return;
  }
  await twilio(`Services/${config.twilio.verifySid}/Verifications`, { To: phone, Channel: 'sms' });
}

export async function checkOtp(db: Db, phone: string, code: string): Promise<boolean> {
  code = String(code ?? '').replace(/\D/g, '');
  if (config.devAuth) {
    const row = db.prepare('SELECT * FROM otp_codes WHERE phone = ?').get(phone) as any;
    if (code === DEV_CODE) return true;
    if (!row || row.expires_at < now() || row.attempts >= 5) return false;
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ?').run(phone);
    const ok = row.code.length === code.length && timingSafeEqual(Buffer.from(row.code), Buffer.from(code));
    if (ok) db.prepare('DELETE FROM otp_codes WHERE phone = ?').run(phone);
    return ok;
  }
  const r = await twilio(`Services/${config.twilio.verifySid}/VerificationCheck`, { To: phone, Code: code });
  return r.status === 'approved';
}

async function twilio(path: string, form: Record<string, string>) {
  const res = await fetch(`https://verify.twilio.com/v2/${path}`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${config.twilio.accountSid}:${config.twilio.authToken}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(form),
  });
  const j = (await res.json()) as any;
  if (!res.ok) {
    console.error('[twilio]', res.status, j);
    throw new HttpError(res.status === 429 ? 429 : 502, res.status === 429 ? 'Too many attempts. Try again later.' : 'Could not send the code');
  }
  return j;
}

const appleJwks = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

/** Verifies a Sign in with Apple identity token from the iOS app. */
export async function verifyAppleToken(identityToken: string) {
  const { payload } = await jwtVerify(identityToken, appleJwks, { issuer: 'https://appleid.apple.com', audience: config.apple.bundleId });
  return { sub: String(payload.sub), email: typeof payload.email === 'string' ? payload.email : '' };
}

export function createSession(db: Db, userId: string) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)').run(token, userId, now());
  return token;
}

export function userForToken(db: Db, token: string | undefined | null): User | null {
  if (!token) return null;
  return (db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token) as User | undefined) ?? null;
}

declare global {
  namespace Express { interface Request { user?: User } }
}

export const requireUser = (db: Db) => (req: Request, _res: Response, next: NextFunction) => {
  const h = req.headers.authorization;
  const user = userForToken(db, h?.startsWith('Bearer ') ? h.slice(7) : null);
  if (!user) return next(new HttpError(401, 'Sign in required'));
  req.user = user;
  next();
};

export const requireRole = (...roles: User['role'][]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) return next(new HttpError(403, 'Not allowed'));
  next();
};

export const publicUser = (u: User) => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone ?? '', role: u.role, rating: u.rating,
  businessAccount: !!u.business_account, memberSince: u.created_at,
});
