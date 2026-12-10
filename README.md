# Alee Club

Pageant and audition app for Alee Club (Miss & Mr Teen India, Kids, Mrs India).

- `frontend/` — Expo (React Native) app for Android, iOS and web, including the admin panel (`/admin`)
- `backend/` — FastAPI + MongoDB API

## Run locally

```bash
# backend
cd backend
cp .env.example .env        # fill MONGO_URL, DB_NAME, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
# for local testing you may set PAYMENTS_DEV_MOCK=true and OTP_DEV_LOG=true
pip install -r requirements.txt
uvicorn server:app --reload --port 8001

# app
cd frontend
cp .env.example .env        # EXPO_PUBLIC_BACKEND_URL=http://<your-ip>:8001
yarn install
npx expo start              # press w for web
```

Native modules (Razorpay, Google / Apple sign-in, SecureStore) need a development build:
`eas build --profile development` — they don't run in Expo Go.

## Tests

```bash
cd backend
pip install pytest mongomock-motor
pytest tests -q
```

## Publishing

See [STORE_PUBLISHING.md](STORE_PUBLISHING.md) for Google Play, the App Store and the web build.
