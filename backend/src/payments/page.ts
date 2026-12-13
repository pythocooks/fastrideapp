import { config } from '../config.ts';
import type { Row } from '../db.ts';
import type { Place } from '../geo.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + n.toFixed(2);

const STYLE = `
:root { --ink:#1B191A; --muted:#6B6668; --surface:#F4F3F2; --border:#E2E0DE; --ok:#1E8E4E; --bad:#C62828 }
* { box-sizing:border-box }
body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,sans-serif; background:#fff; color:var(--ink); -webkit-font-smoothing:antialiased }
header { background:var(--ink); color:#fff; padding:28px 22px 26px; }
.brand { font-family:Georgia,serif; letter-spacing:3px; font-weight:700; font-size:15px; opacity:.9 }
.amount { font-size:40px; font-weight:800; letter-spacing:-1px; margin-top:16px }
.for { color:#BDB8B3; font-size:14px; margin-top:4px }
main { padding:20px 22px 40px; max-width:520px; margin:0 auto }
.trip { background:var(--surface); border-radius:14px; padding:14px 16px; font-size:14px; line-height:1.45 }
.trip b { display:block; font-size:15px }
.row { display:flex; justify-content:space-between; padding:3px 0; color:var(--muted) }
.row.total { color:var(--ink); font-weight:700; border-top:1px solid var(--border); margin-top:6px; padding-top:9px }
.applepay { margin:22px 0 6px; }
.apple-pay-btn { display:flex; align-items:center; justify-content:center; gap:6px; width:100%; height:52px; border-radius:12px; border:0; background:#000; color:#fff; font-size:19px; font-weight:600; cursor:pointer }
.apple-pay-btn svg { height:22px; fill:#fff; margin-top:-3px }
#apple-pay-button { min-height:52px }
.or { display:flex; align-items:center; gap:10px; color:var(--muted); font-size:13px; margin:18px 0 }
.or:before,.or:after { content:''; flex:1; height:1px; background:var(--border) }
label { display:block; font-size:12.5px; font-weight:600; color:var(--muted); margin:12px 0 6px }
.field, input.field { height:50px; width:100%; border-radius:12px; background:var(--surface); border:1.5px solid transparent; padding:0 14px; font-size:17px; color:var(--ink); font-family:inherit }
input.field:focus { outline:none; border-color:var(--ink); background:#fff }
.split { display:flex; gap:10px } .split > div { flex:1 }
.pay { margin-top:22px; width:100%; height:54px; border-radius:12px; border:0; background:var(--ink); color:#fff; font-size:17px; font-weight:700; cursor:pointer }
.pay:disabled { opacity:.5 }
.err { color:var(--bad); font-size:14px; margin-top:12px; min-height:18px }
.secure { display:flex; gap:8px; align-items:center; justify-content:center; color:var(--muted); font-size:12.5px; margin-top:18px }
.test { background:#FFF4E0; color:#7A4B00; border-radius:10px; padding:10px 12px; font-size:13px; margin-bottom:16px }
.result { text-align:center; padding:60px 24px }
.badge { width:64px; height:64px; border-radius:32px; display:flex; align-items:center; justify-content:center; margin:0 auto 18px; color:#fff; font-size:34px }
.back { display:inline-block; margin-top:24px; background:var(--ink); color:#fff; text-decoration:none; padding:15px 26px; border-radius:12px; font-weight:700 }
`;

const APPLE_LOGO = '<svg viewBox="0 0 17 20" aria-hidden="true"><path d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM11.6 3c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5z"/></svg>';

function shell(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
}

export function paymentPage(p: { payment: Row; trip: Row; postUrl: string; applePayUrl: string }) {
  const { payment, trip } = p;
  const pickup = JSON.parse(trip.pickup) as Place;
  const dropoff = trip.dropoff ? (JSON.parse(trip.dropoff) as Place) : null;
  const lines = JSON.parse(trip.lines) as { label: string; amount: number }[];
  const live = config.payanywhere.mode !== 'mock';
  const what = payment.purpose === 'tip' ? 'Tip for your chauffeur' : trip.kind === 'hourly' ? `${trip.hours}-hour chauffeur service` : `Ride to ${dropoff?.name ?? ''}`;
  const summary = payment.purpose === 'tip'
    ? `<div class="row total"><span>Tip</span><span>${money(payment.amount)}</span></div>`
    : lines.map((l) => `<div class="row"><span>${esc(l.label)}</span><span>${money(l.amount)}</span></div>`).join('') +
      `<div class="row total"><span>Total</span><span>${money(payment.amount)}</span></div>`;

  const cardFields = live
    ? `<label>Card number</label><div id="card-number" class="field"></div>
       <div class="split"><div><label>Month</label><input id="card-month" class="field" inputmode="numeric" maxlength="2" placeholder="MM" autocomplete="cc-exp-month"></div>
       <div><label>Year</label><input id="card-year" class="field" inputmode="numeric" maxlength="2" placeholder="YY" autocomplete="cc-exp-year"></div>
       <div><label>CVV</label><div id="card-cvv" class="field"></div></div></div>
       <label>Billing ZIP</label><div id="zipFirst5" class="field"></div>
       <input type="hidden" id="card-token" name="card-token"><input type="hidden" id="avs-fields-data" name="avs-fields-data">`
    : `<label>Card number</label><input id="t-number" class="field" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" maxlength="19">
       <div class="split"><div><label>Expiry</label><input id="t-exp" class="field" inputmode="numeric" placeholder="MM/YY" maxlength="5" autocomplete="cc-exp"></div>
       <div><label>CVV</label><input id="t-cvv" class="field" inputmode="numeric" placeholder="123" maxlength="4" autocomplete="cc-csc"></div></div>
       <label>Billing ZIP</label><input id="t-zip" class="field" inputmode="numeric" placeholder="75201" maxlength="5" autocomplete="postal-code">
       <input type="hidden" name="test-last4" id="test-last4">`;

  const script = live
    ? `<script src="${esc(config.payanywhere.sdkUrl)}"></script>
<script>
// North (PayAnywhere) iFrame JavaScript SDK. Card data is entered in North's iframes and never reaches Fast-Ride.
const AMOUNT = ${payment.amount.toFixed(2)};
const sdk = PayNowSdk();
const err = (m) => { document.getElementById('err').textContent = m || ''; };
sdk.init(${JSON.stringify(config.payanywhere.gatewayPublicKey)}, ${JSON.stringify(config.payanywhere.mid)}, {
  cardFieldId: 'card-number', cvvFieldId: 'card-cvv', zipFieldId: 'zipFirst5',
  applePayButton: { id: 'apple-pay-button', buttonStyle: 'black', type: 'plain', locale: 'en-US' },
});
sdk.on('ready', () => { document.getElementById('pay-btn').disabled = false; });
sdk.on('errors', (e) => err((e && (e.message || e.error)) || 'Check your card details'));
sdk.on('applePayButtonClick', () => sdk.createApplePayRequest({ label: 'Fast-Ride', amount: AMOUNT }));
sdk.on('applePayComplete', async (res) => {
  if (!res || res.status !== 'success') return err(res && res.status === 'merchantValidationFailure' ? 'Apple Pay is not available for this merchant yet.' : 'Apple Pay was not completed.');
  const r = await fetch(${JSON.stringify(p.applePayUrl)}, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(res) });
  document.open(); document.write(await r.text()); document.close();
});
async function getToken() {
  err(''); document.getElementById('pay-btn').disabled = true;
  document.getElementById('card-token').value = '';
  try {
    await sdk.addCard({ month: document.getElementById('card-month').value, year: document.getElementById('card-year').value });
    const token = await sdk.getCardToken();
    if (!token) throw new Error('Check your card details');
    document.getElementById('card-token').value = token;
    document.getElementById('avs-fields-data').value = JSON.stringify(sdk.getAVSFields());
    document.getElementById('pay').submit();
  } catch (e) { err(e.message); document.getElementById('pay-btn').disabled = false; }
}
document.getElementById('pay-btn').addEventListener('click', getToken);
</script>`
    : `<script>
// TEST MODE: no gateway is called and card numbers are never sent; only the last 4 digits are posted so 0002 can simulate a decline.
const n = document.getElementById('t-number');
n.addEventListener('input', () => { const d = n.value.replace(/\\D/g, '').slice(0, 16); n.value = d.replace(/(\\d{4})(?=\\d)/g, '$1 '); });
const ex = document.getElementById('t-exp');
ex.addEventListener('input', () => { const d = ex.value.replace(/\\D/g, '').slice(0, 4); ex.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; });
document.getElementById('pay-btn').disabled = false;
document.getElementById('pay-btn').addEventListener('click', () => {
  const d = n.value.replace(/\\D/g, '');
  if (d.length < 15 || !/^\\d{2}\\/\\d{2}$/.test(ex.value) || document.getElementById('t-cvv').value.length < 3) { document.getElementById('err').textContent = 'Check your card details'; return; }
  document.getElementById('test-last4').value = d.slice(-4);
  ['t-number', 't-exp', 't-cvv', 't-zip'].forEach((i) => document.getElementById(i).removeAttribute('name'));
  document.getElementById('pay').submit();
});
document.getElementById('test-apple-pay').addEventListener('click', async () => {
  const r = await fetch(${JSON.stringify(p.applePayUrl)}, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'success', test: true }) });
  document.open(); document.write(await r.text()); document.close();
});
</script>`;

  return shell(`Pay ${money(payment.amount)} · Fast-Ride`, `
<header>
  <div class="brand">FAST-RIDE</div>
  <div class="amount">${money(payment.amount)}</div>
  <div class="for">${esc(what)}</div>
</header>
<main>
  ${live ? '' : '<div class="test"><b>Test mode.</b> No real charge is made. Use any card number; one ending in 0002 is declined.</div>'}
  <div class="trip"><b>${esc(pickup.name)}${dropoff ? ' → ' + esc(dropoff.name) : ''}</b>
    ${trip.scheduled_at ? `<span style="color:var(--muted)">${esc(new Date(trip.scheduled_at).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span>` : ''}
    <div style="margin-top:8px">${summary}</div>
  </div>
  <div class="applepay">${live ? '<div id="apple-pay-button"></div>' : `<button type="button" class="apple-pay-btn" id="test-apple-pay" aria-label="Pay with Apple Pay">${APPLE_LOGO}<span>Pay</span></button>`}</div>
  <div class="or">or pay with card</div>
  <form id="pay" method="POST" action="${esc(p.postUrl)}" autocomplete="on">
    ${cardFields}
    <button type="button" class="pay" id="pay-btn" disabled>Pay ${money(payment.amount)}</button>
    <div class="err" id="err" role="alert"></div>
  </form>
  <div class="secure">🔒 Payments processed securely by PayAnywhere</div>
</main>
${script}`);
}

export function resultPage(p: { approved: boolean; amount: number; message?: string; returnUrl: string; retryUrl?: string }) {
  return shell(p.approved ? 'Payment complete' : 'Payment failed', `
<div class="result">
  <div class="badge" style="background:${p.approved ? 'var(--ok)' : 'var(--bad)'}">${p.approved ? '✓' : '!'}</div>
  <div style="font-size:24px;font-weight:800">${p.approved ? `${money(p.amount)} paid` : 'Payment not completed'}</div>
  <div style="color:var(--muted);margin-top:8px">${esc(p.approved ? 'Returning you to Fast-Ride…' : p.message ?? 'Your card was not charged.')}</div>
  ${p.approved ? '' : p.retryUrl ? `<a class="back" href="${esc(p.retryUrl)}">Try again</a><br>` : ''}
  <a class="back" style="${p.approved ? '' : 'background:#F4F3F2;color:#1B191A'}" href="${esc(p.returnUrl)}">Return to Fast-Ride</a>
</div>
${p.approved ? `<script>setTimeout(() => { location.href = ${JSON.stringify(p.returnUrl)}; }, 1200);</script>` : ''}`);
}
