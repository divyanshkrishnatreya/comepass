# 🧭 Live Direction Compass App — Ultra Detailed Engineering Spec (Codex Optimized)

## 🔥 Product Intent
Build a scalable, battery-efficient, real-time compass app that points users toward each other using GPS + device orientation.

---

## 🧱 FINALIZED DECISIONS

- Platform: React Native (Expo), Android first → iOS ready
- State Management: Zustand (scalable, minimal)
- Connection: Session Code + Shareable Deep Link
- Tracking: Always-on ONLY when enabled via UI toggle
- Priority: Battery efficiency > accuracy
- UI: Clean + subtle premium (smooth but minimal animations)
- Flexibility Level: 6/10 (follow structure but allow minor optimization)
- Users: 2-user + multi-user support
- Auth: None (MVP), future OTP
- Offline: Freeze last direction + show banner

---

## 📐 SYSTEM ARCHITECTURE

Frontend:
- React Native (Expo)
- Zustand (global state)

Backend:
- Firebase Realtime Database

Sensors:
- expo-location
- expo-sensors (magnetometer)

---

## 📁 PROJECT STRUCTURE

/app
  /components
    Compass.tsx
    Arrow.tsx
  /screens
    HomeScreen.tsx
    SessionScreen.tsx
  /store
    useSessionStore.ts
  /services
    firebase.ts
    location.ts
    compass.ts
    sync.ts
  /utils
    math.ts
    smoothing.ts

---

## 🔐 FIREBASE SCHEMA

sessions: {
  sessionId: {
    users: {
      userId: {
        lat: number,
        lng: number,
        heading: number,
        lastUpdated: timestamp
      }
    }
  }
}

---

## 🧠 CORE LOGIC

### 1. Bearing Calculation
Use great-circle formula.

### 2. Rotation Logic
rotation = bearing - heading

### 3. Smoothing (MANDATORY)
Apply low-pass filter:

smoothed = prev + alpha * (current - prev)

alpha = 0.1–0.2

---

## 🔋 BATTERY OPTIMIZATION

- Default interval: 5 sec
- If movement detected: 2 sec
- If idle: 8 sec
- Movement threshold: 5 meters

---

## 🌐 REALTIME SYNC

- Listen to Firebase updates
- Debounce updates (300ms)
- Ignore stale data (>15 sec old)

---

## 📱 UI REQUIREMENTS

- Circular compass
- Center arrow
- Smooth rotation (no jitter)
- Distance display
- Status banner (offline / connected)

---

## 🔗 CONNECTION SYSTEM

### Session Code
- 6-char alphanumeric

### Deep Link
app://join?sessionId=XXXXXX

---

## ⚠️ EDGE CASES

- GPS drift → smoothing
- No permission → block UI
- Network loss → freeze UI
- Sensor noise → filter

---

## 🚀 CODE GENERATION RULES (FOR CODEX)

- Use functional components ONLY
- Use hooks
- DO NOT invent APIs
- Build module-by-module
- Stop after each file generation
- Follow folder structure strictly

---

## 📦 DELIVERABLES

- Fully working Expo app
- Zustand store setup
- Firebase integration
- Compass + arrow UI
- Setup instructions

---

## 🧪 FUTURE ROADMAP

- OTP authentication
- Background tracking toggle
- AR direction mode
- Map integration

---

## ✅ SUCCESS CRITERIA

- Arrow points correctly within ±10°
- Updates within 3–5 seconds
- No major battery drain
- Smooth UI (no jitter)

