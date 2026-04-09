# Setup and Release

## Local Setup

```bash
npm install
cp .env.example .env
```

Fill `.env` with Firebase project values.

## Firebase Checklist

1. Create Realtime Database in Firebase console.
2. Copy exact DB URL (region-aware) into:
   - `EXPO_PUBLIC_FIREBASE_DATABASE_URL`
3. For development, use permissive rules temporarily.

## Run on Two Phones

```bash
npx expo start -c --lan --port 8082
```

- Phone 1 (USB or local): open from terminal or QR
- Phone 2 (wireless): open `exp://<LAN-IP>:8082`

Do not use `127.0.0.1` on a second phone.

## Git and Release Steps

```bash
git init
git add .
git commit -m "Initial commit: ComePass app and docs"
git branch -M main
git remote add origin git@github.com:<username>/comepass.git
git push -u origin main
```

## Production Hardening TODO

- Replace open database rules with authenticated rules
- Add auth layer (OTP or Firebase Auth)
- Add CI for typecheck and lint
- Add e2e tests for multi-device sync

