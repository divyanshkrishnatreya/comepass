# 🧭 COMPASS APP V0.2 — CODEX MASTER SPEC

## 🎯 OBJECTIVE
Build a real-time spatial social mobile app where users can sense direction toward other users using a fluid magnetic UI instead of a traditional compass.

---

## 🧱 TECH STACK (STRICT)
- React Native (Expo)
- Zustand (state management)
- Firebase Realtime Database
- Expo Location + Magnetometer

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
        lastUpdated: timestamp
      }
    }
  }
}

---

## 🌊 CORE UI — MAGNETIC DOT SYSTEM

- Center dot represents current user
- Dot is slightly pulled toward target direction (max 10px offset)
- Movement must be smoothed using interpolation
- No hard jumps

Smoothing:
smoothed = prev + 0.1 * (target - prev)

---

## 👤 AVATAR SYSTEM

- Each user has:
  - avatar (emoji or image)
  - color (glow)
- Render avatars around compass using bearing
- Size: 32–48px
- Circular only

Position:
x = centerX + radius * cos(angle)
y = centerY + radius * sin(angle)

---

## 📡 PRESENCE SYSTEM

- Show ONLY users where isSharing === true
- Hide users if lastUpdated > 15 seconds

States:
- Active → full opacity
- Stale → reduced opacity
- Offline → hidden

---

## 🎯 RADIAL SELECTOR

- Tap center → open circular avatar menu
- Radius: 80–120px
- Even spacing using polar coordinates
- Select user → close menu

Animation:
- Duration: 250ms
- Scale + opacity
- Ease-out

---

## 👥 MULTI-USER MODE

- Render multiple users around compass
- Allow selecting active target
- Highlight selected user

---

## 🔋 BATTERY OPTIMIZATION

- Default update: 5s
- Moving: 2s
- Idle: 8s
- Movement threshold: 5 meters

---

## ⚙️ CORE LOGIC

bearing = calculateBearing(user, target)
rotation = bearing - heading

---

## 🎨 UI STYLE

- Dark theme
- Minimal
- Subtle glow
- Smooth animations only

---

## 🧠 CODEX RULES

- Generate code module by module
- Do NOT generate entire app at once
- Use functional components only
- Use hooks
- Do NOT hallucinate APIs
- Follow folder structure strictly

---

## 📁 FOLDER STRUCTURE

/ app
  /components
  /screens
  /services
  /store
  /utils

---

## 🚀 EXECUTION PLAN

1. Firebase setup
2. Zustand store
3. Location + sensors
4. Compass logic
5. UI components
6. Radial selector
7. Presence filtering

---

## ✅ SUCCESS CRITERIA

- Smooth UI (no jitter)
- Accurate direction
- Low battery usage
- Clean minimal interface
