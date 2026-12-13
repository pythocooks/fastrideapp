import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';

process.env.DEV_AUTH = 'true';
process.env.SIMULATE_DRIVERS = 'false';
process.env.PAYANYWHERE_MODE = 'mock';
const { createApp } = await import('../src/server.ts');
const { config } = await import('../src/config.ts');

let base = '';
let server: any;
before(async () => {
  ({ server } = createApp({ dbPath: ':memory:', demo: true }));
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  config.publicUrl = base;
});
after(() => { server.closeAllConnections(); server.close(); });

async function call(token: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base + '/v1' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, ...json };
}
async function login(phone: string) {
  await call(null, 'POST', '/auth/start', { phone });
  const r = await call(null, 'POST', '/auth/verify', { phone, code: '000000' });
  assert.ok(r.token, JSON.stringify(r));
  return r as { token: string; user: any; isNew: boolean };
}
async function pay(payUrl: string, last4 = '4242') {
  const page = await fetch(payUrl);
  assert.equal(page.status, 200);
  const html = await page.text();
  // A form control named or id'd "submit" shadows form.submit() and breaks the page in browsers.
  assert.doesNotMatch(html, /(id|name)="submit"/);
  const u = new URL(payUrl);
  const res = await fetch(payUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `test-last4=${last4}` });
  return { html, result: await res.text(), u };
}

const downtown = { id: 'adolphus', name: 'The Adolphus Hotel', address: '1321 Commerce St, Dallas, TX', coord: { latitude: 32.7799, longitude: -96.7995 } };
const dfw = { id: 'dfw', name: 'DFW International Airport', address: '2400 Aviation Dr', coord: { latitude: 32.8998, longitude: -97.0403 }, zone: 'frisco' /* ignored by server */ };

test('full ride: rider books and pays, ops assigns, chauffeur drives, rider tips', async () => {
  const rider = await login('214-555-0123');
  assert.equal(rider.user.role, 'rider');
  const ops = await login('2145550100');
  assert.equal(ops.user.role, 'admin');
  const chris = await login('(214) 555-0199');
  assert.equal(chris.user.role, 'driver');

  const q = await call(rider.token, 'POST', '/quotes', { pickup: downtown, dropoff: dfw });
  const suv = q.quotes.find((x: any) => x.vehicleId === 'suburban');
  assert.equal(suv.total, 165, 'published flat rate');
  assert.equal(suv.flatRate, true);
  assert.equal(q.quotes.find((x: any) => x.vehicleId === 'escalade').total, 222);

  const created = await call(rider.token, 'POST', '/trips', { kind: 'transfer', pickup: downtown, dropoff: dfw, vehicleId: 'suburban', paymentMethod: 'card', flightNumber: 'aa 1452', returnUrl: 'fastride://payment-complete' });
  assert.equal(created.status, 201);
  assert.equal(created.trip.status, 'awaiting_payment');
  assert.equal(created.trip.total, 165);
  const tripId = created.trip.id;

  // Declined card leaves the ride unpaid.
  const declined = await pay(created.payUrl, '0002');
  assert.match(declined.html, /Pay \$165\.00/);
  assert.match(declined.html, /Apple Pay/);
  assert.match(declined.result, /Payment not completed/);
  assert.equal((await call(rider.token, 'GET', `/trips/${tripId}`)).trip.status, 'awaiting_payment');

  const retry = await call(rider.token, 'POST', `/trips/${tripId}/pay`, { returnUrl: 'fastride://payment-complete' });
  const ok = await pay(retry.payUrl);
  assert.match(ok.result, /\$165\.00 paid/);
  assert.match(ok.result, /fastride:\/\/payment-complete\?payment=/);
  const paid = (await call(rider.token, 'GET', `/trips/${tripId}`)).trip;
  assert.equal(paid.status, 'pending');
  assert.equal(paid.paid, true);

  // Reusing a payment link is refused.
  assert.equal((await fetch(retry.payUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'test-last4=4242' })).status, 409);

  // Ops board shows it waiting for a chauffeur.
  const board = await call(ops.token, 'GET', '/admin/board');
  assert.ok(board.pending.some((t: any) => t.id === tripId));
  assert.ok(board.drivers.some((d: any) => d.id === 'usr_chris'));

  // Riders and chauffeurs cannot use ops endpoints.
  assert.equal((await call(rider.token, 'GET', '/admin/board')).status, 403);
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/assign`, { driverId: 'usr_chris' })).status, 403);

  // Chris is offline: ops must confirm.
  const warn = await call(ops.token, 'POST', `/trips/${tripId}/assign`, { driverId: 'usr_chris' });
  assert.equal(warn.status, 409);
  assert.equal(warn.needsConfirm, true);
  assert.equal((await call(chris.token, 'POST', '/driver/status', { online: true })).online, true);
  const assigned = await call(ops.token, 'POST', `/trips/${tripId}/assign`, { driverId: 'usr_chris' });
  assert.equal(assigned.trip.status, 'assigned');

  // Chauffeur sees the ride but never the PIN.
  const mine = await call(chris.token, 'GET', '/trips');
  const dt = mine.trips.find((t: any) => t.id === tripId);
  assert.ok(dt);
  assert.equal(dt.pin, undefined);
  assert.equal(dt.flightNumber, 'AA 1452');
  assert.equal(dt.rider.name, 'Jordan E.');

  // Rider sees the chauffeur via the dispatch line, plus their PIN.
  const rv = (await call(rider.token, 'GET', `/trips/${tripId}`)).trip;
  assert.equal(rv.driver.name, 'Chris D.');
  assert.equal(rv.driver.phone, '+14699960411');
  assert.match(rv.pin, /^\d{4}$/);

  await call(chris.token, 'POST', '/driver/location', { latitude: 32.79, longitude: -96.81, heading: 90 });
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/start`, { pin: rv.pin })).status, 409, 'cannot start before arriving');
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/en-route`)).trip.status, 'en_route');
  assert.ok((await call(rider.token, 'GET', `/trips/${tripId}`)).trip.driver.location, 'rider sees chauffeur location en route');
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/arrived`)).trip.status, 'arrived');
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/start`, { pin: '0000' === rv.pin ? '1111' : '0000' })).status, 400, 'wrong PIN');
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/start`, { pin: rv.pin })).trip.status, 'in_progress');
  await call(chris.token, 'POST', '/driver/location', { latitude: 32.85, longitude: -96.95 });
  assert.ok((await call(rider.token, 'GET', `/trips/${tripId}`)).trip.progress > 0.2);
  assert.equal((await call(chris.token, 'POST', '/driver/status', { online: false })).status, 409, 'cannot go offline mid-ride');
  assert.equal((await call(chris.token, 'POST', `/trips/${tripId}/complete`)).trip.status, 'completed');

  // Rating + tip opens a tip payment.
  const rated = await call(rider.token, 'POST', `/trips/${tripId}/rate`, { rating: 5, tip: 33, returnUrl: 'fastride://payment-complete' });
  assert.ok(rated.payUrl);
  const tipPay = await pay(rated.payUrl);
  assert.match(tipPay.html, /Tip for your chauffeur/);
  const done = (await call(rider.token, 'GET', `/trips/${tripId}`)).trip;
  assert.equal(done.tip, 33);
  assert.equal(done.rating, 5);

  const earn = await call(chris.token, 'GET', '/driver/earnings');
  assert.equal(earn.today.trips, 1);
  assert.equal(earn.today.fares, 165);
  assert.equal(earn.today.tips, 33);
});

test('ops and chauffeur chat; rider and chauffeur chat on a trip', async () => {
  const ops = await login('2145550100');
  const marcus = await login('2145550101');
  const rider = await login('2145550123');
  const sent = await call(ops.token, 'POST', '/threads/ops:usr_marcus/messages', { text: 'Can you cover a 6am DFW run tomorrow?' });
  assert.equal(sent.status, 201);
  const inbox = await call(marcus.token, 'GET', '/threads');
  assert.equal(inbox.threads.length, 1);
  assert.equal(inbox.threads[0].unread, 1);
  await call(marcus.token, 'POST', '/threads/ops:usr_marcus/messages', { text: 'Yes, I can.' });
  const msgs = await call(ops.token, 'GET', '/threads/ops:usr_marcus/messages');
  assert.deepEqual(msgs.messages.map((m: any) => m.senderRole), ['admin', 'driver']);
  assert.equal((await call(rider.token, 'GET', '/threads/ops:usr_marcus/messages')).status, 404, 'riders cannot read ops threads');
  assert.equal((await call(marcus.token, 'GET', '/threads/ops:usr_elena/messages')).status, 404, 'chauffeurs cannot read each other');
  const opsInbox = await call(ops.token, 'GET', '/threads');
  assert.ok(opsInbox.threads.length >= 4, 'ops sees a thread per chauffeur');
});

test('business billing, scheduling rules, cancel and refund, promos, validation', async () => {
  const rider = await login('2145550123');
  const ops = await login('2145550100');
  const tomorrow = Date.now() + 26 * 3600000;
  const hourly = await call(rider.token, 'POST', '/trips', { kind: 'hourly', pickup: downtown, vehicleId: 'escalade', hours: 2, paymentMethod: 'business', scheduledAt: tomorrow });
  assert.equal(hourly.status, 201);
  assert.equal(hourly.trip.status, 'pending', 'business rides skip card payment');
  assert.equal(hourly.trip.hours, 4, '4-hour minimum enforced');
  assert.equal(hourly.trip.total, 936);
  assert.equal(hourly.payUrl, undefined);

  assert.equal((await call(rider.token, 'POST', '/trips', { kind: 'transfer', pickup: downtown, dropoff: dfw, vehicleId: 'suburban', paymentMethod: 'card', scheduledAt: Date.now() + 10 * 60000 })).status, 400, 'needs 1 hour notice');
  assert.equal((await call(rider.token, 'POST', '/trips', { kind: 'transfer', pickup: downtown, dropoff: dfw, vehicleId: 'sprinter', paymentMethod: 'card' })).status, 400, 'SUVs only');

  const newbie = await login('2145559999');
  assert.equal(newbie.isNew, true);
  await call(newbie.token, 'PATCH', '/me', { name: 'Sam Lee', email: 'sam@example.com' });
  assert.equal((await call(newbie.token, 'POST', '/trips', { kind: 'hourly', pickup: downtown, vehicleId: 'suburban', hours: 4, paymentMethod: 'business', scheduledAt: tomorrow })).status, 400, 'no business account');

  // Promo applies once.
  assert.equal((await call(newbie.token, 'POST', '/me/promo', { code: 'nope' })).status, 404);
  assert.equal((await call(newbie.token, 'POST', '/me/promo', { code: 'welcome10' })).promo.pct, 0.1);
  const q = await call(newbie.token, 'POST', '/quotes', { pickup: downtown, dropoff: dfw });
  assert.equal(q.quotes[0].total, 165 - 17);
  const t = await call(newbie.token, 'POST', '/trips', { kind: 'transfer', pickup: downtown, dropoff: dfw, vehicleId: 'suburban', paymentMethod: 'card' });
  assert.equal(t.trip.total, 148);
  await pay(t.payUrl);
  assert.equal((await call(newbie.token, 'GET', '/me/promo')).promo, null, 'promo consumed');

  // Ops cancels; mock payment is refunded and the promo is returned.
  const canceled = await call(ops.token, 'POST', `/trips/${t.trip.id}/cancel`);
  assert.equal(canceled.trip.status, 'canceled');
  assert.equal(canceled.trip.payments.find((p: any) => p.purpose === 'fare').status, 'refunded');
  assert.equal((await call(newbie.token, 'GET', '/me/promo')).promo.code, 'WELCOME10');

  assert.equal((await call(null, 'GET', '/trips')).status, 401);
  assert.equal((await call(rider.token, 'GET', `/trips/${t.trip.id}`)).status, 404, 'cannot see other riders');
  assert.equal((await call(null, 'POST', '/auth/verify', { phone: '2145550123', code: '123456' })).status, 401);
  const bad = await fetch(`${base}/pay/pay_nope?t=xxxxxxxxxxxxxxxxxxxxxxxxxxxx`);
  assert.equal(bad.status, 404);
});
