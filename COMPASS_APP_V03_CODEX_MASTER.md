# 🧭 COMPASS APP V0.3 — ULTRA CODEX MASTER SPEC

## 🎯 OBJECTIVE
Build a scalable, real-time spatial social app with magnetic navigation, identity-aware tracking, adaptive performance, and premium UX.

---

## 🧱 TECH STACK (STRICT)
- React Native (Expo)
- Zustand (state management)
- Firebase Realtime Database
- Expo Location + Sensors

---

## 📡 DATA MODEL

sessions: {
  sessionId: {
    users: {
      userId: {
        lat: number,
        lng: number,
        heading: number,
        avatar: string,
        color: string,
        name: string,
        isSharing: boolean,
        lastUpdated: timestamp,
        accuracyMode: number
      }
    }
  }
}

---

## 🌊 CORE UI — MAGNETIC SYSTEM

- Central dot = current user
- Dot offset based on direction (max 10px)
- Dynamic pull strength based on distance

Formula:
intensity = clamp(1 / distance, min, max)

Smoothing:
smoothed = prev + 0.1 * (target - prev)

---

## 👤 AVATAR SYSTEM

- Emoji or image
- Per-user customization
- Each user can override how others appear locally

---

## 📡 PRESENCE SYSTEM

- Show only isSharing = true
- Hide stale (>15s)
- Show “last seen”

---

## 🎯 RADIAL SELECTOR

- Tap center → open circular menu
- Select user → close
- Smooth animation (250ms ease-out)

---

## 👥 MULTI-USER MODE

- Render multiple users
- Focus mode vs group mode toggle

---

## 🔋 SETTINGS MENU (NEW)

### A. Accuracy vs Power Slider (5 Levels)

Levels:
1 → Ultra Battery Saver (10s updates, low accuracy)
2 → Battery Saver (6–8s)
3 → Balanced (default, 5s)
4 → High Accuracy (2–3s)
5 → Real-time (1s or fastest possible)

Behavior:
- Dynamically adjust location polling
- Adjust sensor refresh rate

---

### B. User Customization

User can:
- Set name
- Choose avatar (emoji/image)
- Assign custom avatar for OTHER users locally

Structure:
localOverrides: {
  userId: {
    avatar,
    name
  }
}

---

## 📏 PROXIMITY INTELLIGENCE

- Show distance (meters/km)
- Detect:
  - Approaching
  - Moving away
  - Stationary

---

## 🎯 ARRIVAL SYSTEM

If distance < 15m:
- Trigger vibration
- Show “You’re near”
- Stabilize UI

---

## ⚙️ CORE LOGIC

bearing = calculateBearing(user, target)
rotation = bearing - heading

---

## 🔋 ADAPTIVE ENGINE

- Reduce updates if idle
- Increase updates if close
- Reduce when app backgrounded

---

## 🧠 CODEX RULES

- Build step-by-step
- No full app generation
- Modular files only
- Hooks only
- No hallucinations

---

## 📁 STRUCTURE

/app
  /components
  /screens
  /services
  /store
  /utils

---

## 🚀 EXECUTION PLAN

1. Firebase
2. Zustand
3. Location engine
4. Magnetic UI
5. Avatar system
6. Presence system
7. Settings system
8. Optimization

---

## ✅ SUCCESS CRITERIA

- Smooth animation
- Accurate direction
- Battery optimized
- Clean UI
