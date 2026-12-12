# Fast-Ride — iOS rider app

The rider app for [Fast-Ride](https://fast-ride.com), a chauffeur and ground transportation service in Dallas–Fort Worth run by Dallas Fort Worth Transportation LLC. It covers the same rider features as Uber, with Fast-Ride's fleet, published rates and branding.

Built with **Expo SDK 58 / React Native 0.88 / Expo Router**, in TypeScript.

## Features

| Area | What's in the app |
| --- | --- |
| Onboarding | Phone sign-in with an SMS code, Sign in with Apple, and a name and email for receipts |
| Home | Map with nearby vehicles, a "Where to?" bar, **Later** scheduling, saved and recent places, suggestions, the airport flat-rate promo, and a banner while a ride is in progress |
| Booking | Pickup and drop-off search for DFW locations, a rider count, choice of black SUV (Suburban or Escalade) with ETA and drop-off time, prices including flat rates, a fare breakdown, flight number for airport trips, payment picker and promo codes |
| Reserve | Schedule a ride ahead by day and time (needs 1 hour's notice) and get a confirmation screen |
| Hourly & events | Suburban or Escalade, an hours stepper that enforces the 4-hour minimum, passengers, occasion, notes, and a quote that includes the 20% gratuity |
| Live trip | Finding a chauffeur, chauffeur on the way (moving car on the map, ETA, ride PIN, plate, rating), arrived, on trip (route progress), then complete |
| In trip | Message the chauffeur (with quick replies), call, share the trip, safety toolkit, and cancel with a confirmation |
| After the trip | Star rating, compliment tags, tip presets or a custom tip, a receipt, emailing the receipt, and booking the same ride again |
| Activity | Past and upcoming rides, trip details and receipts, and cancelling a reservation |
| Account | Profile, saved places, wallet (cards, Apple Pay, business account, promos, credit), safety (911, trusted contacts, share trip), help (call, WhatsApp, email, FAQ, legal) |

## Pricing (`src/lib/pricing.ts`)

These come from **fast-ride.com/rates**:
- Flat Premium SUV rates: Downtown Dallas ↔ DFW $165, Downtown Dallas → Love Field $95, Frisco → DFW $195, Frisco → Love Field $195
- Minimum transportation charge: $125
- Hourly rates: Suburban $145 (4 hr min) and Escalade $195 (4 hr min), plus a 20% gratuity

**Fleet in the app:** black SUVs only (Chevrolet Suburban and Cadillac Escalade). The website's Sprinter, party bus and motor coach are deliberately left out.

These are **assumptions in the app**. The website doesn't publish them, so Fast-Ride should confirm or change them:
- Distance pricing for trips without a flat rate: $55 base plus $5.25 per mile for the Premium SUV, with the $125 minimum. I tuned this to land near the published airport rates.
- Transfer price multiplier: Escalade ×1.34 (the ratio of the hourly rates)
- `peakMultiplier` (default 1) for surge pricing
- Test promo codes `WELCOME10` and `DFW15`

## What's simulated

There is no Fast-Ride backend yet, so `src/lib/store.tsx` stands in for these:
- **Dispatch**: matching a chauffeur, the drive to pickup, and the trip itself are driven by a timer. The chauffeurs are sample profiles.
- **Auth**: any 4-digit code is accepted.
- **Payments**: cards are stored in local state only. Production needs a processor such as Stripe with Apple Pay.
- **Routing**: routes are drawn as curves and road distance is estimated (straight line × 1.28). Production should use MapKit directions or Google Directions.
- The data persists on the device with AsyncStorage.

Calls, WhatsApp and email go to Fast-Ride's real contact details (469-996-0411, reservation@fast-ride.com).

## Running

```bash
npm install
npx expo run:ios        # development build in the iOS Simulator (needs macOS and Xcode)
# or, with no Mac:
npx eas-cli@latest build -p ios --profile development
npx expo start --web    # browser preview (the map is a drawn map of DFW instead of Apple Maps)
```

On iOS the map uses Apple Maps through `react-native-maps` (`src/components/map/RideMap.tsx`). The web preview uses a drawn map of Dallas–Fort Worth (`RideMap.web.tsx`).

Bundle ID: `com.fastride.rider`. The app icon and splash screen come from the fast-ride.com logo.
