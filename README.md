# ComePass

Real-time, sensor-driven directional social app built with Expo + React Native.  
Users join the same session code and see live directional context toward shared peers.

## What It Does

- Session-based multiplayer flow (`Create` / `Join` with 6-char code)
- Realtime sync through Firebase Realtime Database
- Adaptive location tracking with battery-aware cadence
- Magnetometer-based heading tracking + smoothing
- Multi-user peer presence (active/stale filtering)
- Focus mode vs group mode navigation
- Radial selector from center dot (250ms ease-out)
- Settings menu with 5-level accuracy/power control
- Local avatar/name overrides for other users
- Proximity intelligence (approaching / moving away / stationary)
- Arrival detection (`<15m`) with vibration + stabilized UI
- Spring-physics magnetic dot (`app/utils/physics.ts`)
- Ripple layer + depth/parallax-ready compass rendering
- Responsive compass scaling system for small/medium/large devices
- Dark UI with magnetic compass center interaction

## Tech Stack

- Expo / React Native (TypeScript)
- Zustand (state store)
- Firebase Realtime Database
- `expo-location`, `expo-sensors`, `expo-network`, `expo-linking`

## Quick Start

1. Install dependencies

```bash
npm install
```

2. Configure environment

```bash
cp .env.example .env
```

Required keys:

- `EXPO_PUBLIC_FIREBASE_API_KEY`
- `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `EXPO_PUBLIC_FIREBASE_DATABASE_URL`
- `EXPO_PUBLIC_FIREBASE_PROJECT_ID`
- `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `EXPO_PUBLIC_FIREBASE_APP_ID`

3. Start Metro (recommended for device testing)

```bash
npx expo start -c --lan --port 8082
```

4. Open app

- USB-connected Android: open from terminal prompt (`a`) or auto-open
- Wireless phone on same Wi-Fi: use `exp://<your-lan-ip>:8082` in Expo Go

## Firebase Setup Notes

- Make sure **Realtime Database is created** in Firebase console.
- Use the exact DB URL from console (region-aware), for example:
  `https://<project>-default-rtdb.asia-southeast1.firebasedatabase.app/`
- If DB URL is wrong or DB is not created, session sync will not publish peers.

Recommended dev rules (replace in Firebase console for development only):

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

## Realtime Data Model

```json
{
  "sessions": {
    "ABC123": {
      "users": {
        "u_XYZ": {
          "lat": 12.9716,
          "lng": 77.5946,
          "heading": 120.5,
          "avatar": "🧭",
          "color": "#22d3ee",
          "name": "North 42",
          "isSharing": true,
          "lastUpdated": 1760000000000,
          "accuracyMode": 3
        }
      },
      "lastUpdated": 1760000000000
    }
  }
}
```

## Scripts

- `npm run start`
- `npm run android`
- `npm run ios`
- `npm run web`
- `npm run typecheck`

## Project Structure

- `App.tsx`
- `app/components/*`
- `app/screens/*`
- `app/services/*`
- `app/store/*`
- `app/utils/*`

## Troubleshooting

- `0 peers` on both phones:
  - Verify both are in the same session code
  - Ensure `Share My Location` is ON on both devices
  - Check DB URL in `.env` matches Firebase console exactly
  - Confirm Realtime Database rules allow writes (for dev)
- Wireless device cannot open update:
  - Use LAN URL, not `127.0.0.1`
  - Keep phone and laptop on same Wi-Fi
  - Disable mobile data during testing
- Stuck location updates:
  - Allow precise location permission in device settings
  - Move device slightly to force fresh readings

## Additional Docs

- [`v0.31_update_plan.md`](./v0.31_update_plan.md)
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
