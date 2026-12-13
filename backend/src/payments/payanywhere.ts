import { config, payanywhereBaseUrl } from '../config.ts';

/**
 * PayAnywhere (North) gateway client.
 *
 * Follows North's iFrame JavaScript SDK guide: the browser tokenizes the card
 * (or Apple Pay) and the server exchanges its API credentials for a JWT at
 * POST /auth, then charges with POST /mids/{MID}/gateways/payment using the
 * x-nabwss-appsource header.
 *
 * The /auth and /payment request bodies are not in the public guide; they are
 * in North's Postman collection for your API account. PAYANYWHERE_AUTH_JSON
 * carries the /auth body as North gives it, and buildPaymentBody() below must
 * be checked against the Postman collection before going live.
 */

export type ChargeResult = { approved: boolean; reference?: string; message?: string; raw?: unknown };

export const payanywhereEnabled = () => config.payanywhere.mode !== 'mock';

let cachedJwt: { token: string; at: number } | null = null;

async function jwt(): Promise<string> {
  if (cachedJwt && Date.now() - cachedJwt.at < 10 * 60000) return cachedJwt.token;
  const body = config.payanywhere.authBody;
  if (!body) throw new Error('PAYANYWHERE_AUTH_JSON is not set');
  const res = await fetch(`${payanywhereBaseUrl()}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-nabwss-appsource': config.payanywhere.appSource },
    body,
    signal: AbortSignal.timeout(15000),
  });
  const j = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !j.token) throw new Error(`PayAnywhere auth failed (${res.status})`);
  cachedJwt = { token: j.token, at: Date.now() };
  return j.token;
}

/** VERIFY against North's Postman collection: field names below are placeholders from the guide's form fields. */
function buildPaymentBody(p: { amount: number; cardToken: string; avs?: unknown; invoice: string; description: string }) {
  return {
    amount: p.amount.toFixed(2),
    'card-token': p.cardToken,
    avs: p.avs ?? undefined,
    invoice: p.invoice,
    description: p.description,
  };
}

export async function chargeCardToken(p: { amount: number; cardToken: string; avs?: unknown; invoice: string; description: string }): Promise<ChargeResult> {
  const token = await jwt();
  const res = await fetch(`${payanywhereBaseUrl()}/mids/${encodeURIComponent(config.payanywhere.mid)}/gateways/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-nabwss-appsource': config.payanywhere.appSource },
    body: JSON.stringify(buildPaymentBody(p)),
    signal: AbortSignal.timeout(30000),
  });
  const raw = (await res.json().catch(() => ({}))) as any;
  // The guide names uniq_id as the transaction identifier used for voids and refunds.
  const reference = raw?.uniq_id ?? raw?.data?.uniq_id;
  const approved = res.ok && !!reference && !/declin|error|fail/i.test(String(raw?.status ?? raw?.message ?? ''));
  return { approved, reference, message: raw?.message ?? raw?.status, raw };
}

/** Test-mode charge. Card numbers ending 0002 decline, everything else approves. */
export function mockCharge(amount: number, last4: string | undefined): ChargeResult {
  if (last4 === '0002') return { approved: false, message: 'Card declined (test card)' };
  return { approved: true, reference: `mock_${Date.now()}`, message: `Approved $${amount.toFixed(2)} (test mode)` };
}
