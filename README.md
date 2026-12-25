# Nutri Buddy

A mobile nutrition tracker built with Expo, React Native, Expo Router and TypeScript. Android, iPhone and the browser preview share the same code. Meals are stored on the device, and a small Node.js backend handles Gemini photo analysis.

## Project layout

- `mobile-v2/`: the app. See [its README](mobile-v2/README.md) for design, behaviour and checks.
- `backend/`: the photo-analysis service. See [backend setup](backend/README.md).
- `docs/`: hosting, phone testing and nutrition-analysis notes.
- `scripts/dev-v2.cjs`: starts the app and the local backend together.

## Run locally

Use Node.js 24 LTS (see `mobile-v2/.nvmrc`).

```powershell
npm --prefix mobile-v2 ci
npm --prefix backend ci
npm run dev
```

Open http://localhost:8082. To try it on a phone, run `npm start` and scan the Expo QR code with Expo Go on the same Wi-Fi. Put your Gemini API key only in `backend/.env` (start from `backend/.env.example`).

## Themes

Settings → Theme switches between **Classic** (the default) and **Studio** (bold numbers, uppercase labels and meals on a time line). The choice is saved on the device and kept across restarts; switching restarts the app in the new theme.

## Hosted testing

Only `backend/` is hosted, as one Northflank Sandbox service (Dockerfile `/backend/Dockerfile`, build context `/backend`, port 3001). The app is built into an installable preview with EAS. Follow [the setup guide](docs/NORTHFLANK_SETUP.md) and [the phone test guide](docs/PHONE_TESTING.md).

## What belongs in Git

Commit this folder as the repository root. `.gitignore` keeps out environment files (`.env`, `.env.local`), deployment credentials and backups (`.deployment/`), signing keys, dependencies, build output, local tool settings and design experiments. The blank `.env.example` templates are included.

## Checks

```powershell
npm run typecheck
npm run lint
npm run build              # web export; fails if developer tools or sample data are bundled
npm run test:backend
npm --prefix mobile-v2 run test:storage
# With the app running on port 8082:
npm --prefix mobile-v2 run test:v2
npm --prefix mobile-v2 run test:meals
npm --prefix mobile-v2 run test:refinements
npm --prefix mobile-v2 run test:logging
```

Meal and food photos are illustrative and never affect nutrition. Analysis estimates stay editable before saving, and the free Gemini tier may use submissions to improve Google products.
