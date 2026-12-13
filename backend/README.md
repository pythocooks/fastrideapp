# Fast-Ride backend

Node 22 (runs TypeScript directly), Express 5, SQLite (`node:sqlite`), WebSocket (`ws`).

```bash
npm install
npm run seed        # reset the DB and load demo data
npm run dev         # http://localhost:4000, restarts on change
npm test            # end-to-end API tests
npm run typecheck
npm run add-driver -- --name "Sam Lee" --phone 2145550142 --vehicle suburban --plate "FRD 1234"
npm run add-driver -- --name "Ops Desk" --phone 2145550150 --admin
```

Config lives in `.env` (copy `.env.example`). Defaults are for development: dev sign-in codes, test-mode payments, simulated chauffeurs, demo data. **Set `DEV_AUTH=false`, `SIMULATE_DRIVERS=false` and `SEED_DEMO=false` in production.** A `Dockerfile` is included. Put the DB on a persistent volume (`DB_PATH`) and serve over HTTPS at `PUBLIC_URL` (Apple Pay requires HTTPS on a verified domain).

## What it does

| Piece | File |
| --- | --- |
| Schema and seed | `src/db.ts`, `src/seed.ts` |
| Phone (Twilio Verify) and Apple sign-in, sessions, roles | `src/auth.ts` |
| Pricing: flat rates by zone, distance formula, hourly, promos | `src/pricing.ts` |
| REST API under `/v1` (rider, chauffeur, ops, messages) | `src/api.ts` |
| Live updates (`/ws`) and Expo push notifications | `src/realtime.ts` |
| Payment page with Apple Pay, PayAnywhere gateway | `src/payments/` |
| Background jobs: expire unpaid requests, simulated chauffeurs | `src/sim.ts` |

Ride status: `awaiting_payment → pending → assigned → en_route → arrived → in_progress → completed`, or `canceled`. Ops is notified at `pending`. Only ops can assign. A chauffeur sees only their own rides, and never the rider's PIN.

## Payments (PayAnywhere / North)

The app never sees card data. It opens `GET /pay/:id`, a Fast-Ride-branded page that loads North's **iFrame JS SDK** (card fields + Apple Pay button). The server then charges the token through `POST {proxy}/mids/{MID}/gateways/payment`, using a JWT from `/auth`.

- `PAYANYWHERE_MODE=mock` (default): a test page, no network calls.
- `sandbox` → `proxy.payanywhere.dev`, `production` → `proxy.payanywhere.com`.
- **Before going live**, confirm two request bodies against North's Postman collection: the `/auth` body (`PAYANYWHERE_AUTH_JSON`) and `buildPaymentBody` in `src/payments/payanywhere.ts` (marked VERIFY).
- Apple Pay approvals in live mode are flagged `needs_review` on the ops ride screen until server-side confirmation is wired in.
- Refunds for canceled card rides are flagged `refund_due` for ops to issue in Payments Hub.
- Fares and tips are separate charges, because no card-on-file/auth-capture API is confirmed for this account.
