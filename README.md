# Fast-Ride — iOS app + backend

One app for [Fast-Ride](https://fast-ride.com) riders, chauffeurs and ops, plus the backend that runs it. Fast-Ride is a chauffeur service in Dallas–Fort Worth run by Dallas Fort Worth Transportation LLC.

- **App** (repo root): Expo SDK 58 / React Native 0.88 / Expo Router, TypeScript. The signed-in phone number decides which side of the app opens.
- **Backend** (`backend/`): Node 22 + Express + SQLite + WebSocket. It holds all data (no mock data in the app), prices every ride, runs dispatch, sends notifications and hosts the PayAnywhere payment page with Apple Pay. See [backend/README.md](backend/README.md).

## How a ride flows

1. **Rider** requests a ride. The backend prices it, then the app opens Fast-Ride's secure payment page (card or Apple Pay through PayAnywhere). Business accounts skip payment and are invoiced.
2. Once paid, the ride is **pending**, and every **ops** user gets a notification (in-app + push).
3. **Ops** opens the ride and assigns a chauffeur from the online list. The list is sorted by vehicle match, availability and distance to pickup. Ops is warned before assigning someone offline, busy or in a different vehicle.
4. The **chauffeur** gets a "New ride assigned" notification. They tap *Start driving to pickup*, then *I've arrived*, enter the rider's 4-digit PIN to start the ride, and finish with *Complete ride*. A chauffeur can decline a ride, which sends it back to ops.
5. The rider follows the car live, gets a notification at each step, then rates and tips (the tip is paid on the payment page too).

## The three sides

| Role | Tabs / screens |
| --- | --- |
| Rider | Home, booking (ride options, hourly, schedule), payment, live trip, chat with the chauffeur, rate & tip, activity/receipts, wallet & promos, saved places, safety, help |
| Chauffeur (`src/app/driver`) | **Rides**: online switch, GPS reporting while online, current ride and upcoming assigned rides. **Ride screen**: Apple Maps navigation, call or message the rider, PIN check, status buttons, decline. **Earnings**, **Messages** (dispatch line + rider chats), **Account** |
| Ops / admin (`src/app/ops`) | **Dispatch** board: live map, counts, tabs for Needs chauffeur / Active / Scheduled / Done. **Ride**: full details, rider phone, PIN, payment status and refund flags, assign/reassign/unassign, cancel, rider↔chauffeur chat, activity log. **Chauffeurs**: online / available / on a ride. **Messages**: chat with any chauffeur |

Screenshots: `docs/screenshots/roles/` and `docs/gallery-4-rider-pay.png`, `gallery-5-ops.png`, `gallery-6-chauffeur.png`.

## Pricing (`backend/src/pricing.ts`, server-side)

These come from **fast-ride.com/rates**:
- Flat Premium SUV rates: Downtown Dallas ↔ DFW $165, Downtown Dallas → Love Field $95, Frisco → DFW $195, Frisco → Love Field $195
- Minimum transportation charge: $125
- Hourly rates: Suburban $145 (4 hr min) and Escalade $195 (4 hr min), plus a 20% gratuity

**Fleet in the app:** black SUVs only (Chevrolet Suburban and Cadillac Escalade). The website's Sprinter, party bus and motor coach are deliberately left out.

These are **assumptions in the app**. The website doesn't publish them, so Fast-Ride should confirm or change them:
- Distance pricing for trips without a flat rate: $55 base plus $5.25 per mile for the Premium SUV, with the $125 minimum. I tuned this to land near the published airport rates.
- Transfer price multiplier: Escalade ×1.34 (the ratio of the hourly rates)
- Test promo codes `WELCOME10` and `DFW15`

## Running locally

```bash
# 1. Backend (demo data, test payments, code 000000 accepted)
cd backend && npm install && npm run seed && npm run dev     # http://localhost:4000

# 2. App
npm install
npx expo start --web                 # browser preview
npx expo run:ios                     # iOS Simulator (needs macOS + Xcode)
npx eas-cli@latest build -p ios --profile development   # or build in the cloud
```

On a real phone, point the app at your computer or server: `EXPO_PUBLIC_API_URL=http://<lan-ip>:4000 npx expo start`.

**Demo logins** (dev server, SMS code `000000`):

| Phone | Who |
| --- | --- |
| (214) 555-0123 | Jordan Ellis, rider (has a business account) |
| (214) 555-0100 | Fast-Ride Ops, admin |
| (214) 555-0199 | Chris Dalton, chauffeur (real: you drive the ride through the app) |
| (214) 555-0101 / 0102 / 0103 | Marcus, Elena, Dana: simulated chauffeurs that drive themselves once assigned |

On the payment page in test mode any card works, and a card ending in 0002 is declined.

## Keys needed for production

| Key | For |
| --- | --- |
| PayAnywhere (North) MID, gateway public key, API app source + credentials | Card and Apple Pay charges |
| Apple Pay merchant domain file (from North / Apple) | Apple Pay on the payment page |
| Twilio Verify (account SID, auth token, service SID) | SMS sign-in codes |
| EAS project ID (`eas init`) | Push notifications |
| Apple bundle ID | Sign in with Apple token check |
| Google Maps Platform key (optional) | Real road routes and distances; without it, distance is estimated |

All keys are set in `backend/.env` (see `backend/.env.example`). The app holds no secrets.

Bundle ID: `com.fastride.rider`. Calls, WhatsApp and email go to Fast-Ride's real contact details (469-996-0411, reservation@fast-ride.com).
