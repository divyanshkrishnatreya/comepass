# ComePass Architecture

## Runtime Flow

1. User enters session from `HomeScreen`.
2. `SessionScreen` starts:
   - network state listener
   - realtime session subscription
   - adaptive location tracking
   - magnetometer heading tracking
3. Sensor + location snapshots are published to Firebase.
4. Remote peers are filtered and rendered in compass UI.
5. Target rotation is calculated using bearing math and smoothing.
6. Magnetic rendering uses spring physics to animate dot and avatar placement.

## Core Layers

- UI:
  - `app/screens/*`
  - `app/components/*`
- State:
  - `app/store/useSessionStore.ts`
- Services:
  - `app/services/firebase.ts`
  - `app/services/location.ts`
  - `app/services/compass.ts`
  - `app/services/sync.ts`
- Math + smoothing:
  - `app/utils/math.ts`
  - `app/utils/smoothing.ts`
- Physics + scaling:
  - `app/utils/physics.ts`
  - `app/utils/scaling.ts`
- Motion hooks:
  - `app/hooks/useMagneticMotion.ts`

## Sync Model

Each session document keeps users in `sessions/<sessionId>/users/<userId>`.

Important fields:

- Position: `lat`, `lng`
- Orientation: `heading`
- Presence: `isSharing`, `lastUpdated`
- Identity/UI: `avatar`, `color`, `name`

Freshness windows:

- Hidden if older than `15s`
- Stale visual state after `10s`

## Publish Strategy

- Debounced writes for burst control
- Max-wait flush to avoid starvation during high-frequency updates
- Explicit write error propagation to UI

## Location Strategy

- Adaptive intervals:
  - moving: `2s`
  - default: `5s`
  - idle: `8s`
- Timeout-protected GPS fetch
- Last-known fallback to avoid silent stalls

## Direction Logic

- Bearing from current user to target peer
- Rotation computed as `bearing - heading`
- Circular smoothing to prevent jumpy transitions

## Magnetic UI Stack (V0.31)

- `MagneticDot` drives center motion using spring + damping.
- `Ripple` renders fluid pulse expansion behind center dot.
- `Avatar` instances use spring-based polar placement around the dial.
- `Compass` applies overlap-safe avatar bearing adjustment and responsive sizing.

## Operational Dependencies

- Correct Firebase Realtime Database URL (region-aware)
- Device location permission granted
- Both peers online and sharing enabled
