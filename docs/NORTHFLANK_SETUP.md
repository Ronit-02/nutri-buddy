# Nutri Buddy: one GitHub repository, hosted backend, installed mobile app

The private **`nutri-buddy`** repository stores all source code. Only `backend/` runs on Northflank. The Expo/React Native code in `mobile-v2/` is built into an app installed on your phone.

```text
Private GitHub repository: nutri-buddy
  backend/ -> one Northflank Sandbox service
  mobile-v2/  -> signed mobile build -> installed on your phone

Installed app -- HTTPS --> Northflank backend --> Gemini
```

There is no hosted frontend service or web login. This uses one Sandbox service slot; the other remains available within the plan's quotas. The local web preview can still be used for development. Meals, photos and preferences stay on the device; no cloud database, backup or sync is added.

## 1. Create the accounts

1. Sign in at [Northflank](https://app.northflank.com/) and select **Sandbox** on Northflank Cloud. Complete the payment-method verification in your browser.
2. Create an empty **private** GitHub repository named `nutri-buddy`. If using the new-repository commands below, leave README/gitignore/license initialization off.
3. Link GitHub in Northflank and grant access to this repository.

No BYOC cluster, database, volume, GPU, second service, paid upgrade or custom domain is needed. Sandbox is for private testing, not a public production launch. If a step asks for a paid upgrade, check the selected resource before continuing.

[Sandbox plan](https://northflank.com/pricing)

## 2. Prepare the token and push the original repository root

From the original Nutri Buddy folder containing both `backend/` and `mobile-v2/`:

```powershell
npm --prefix backend run prepare:northflank
```

The command generates/reuses `.deployment/northflank-testing.env`. Existing backend tokens are preserved and obsolete web-login values are removed. No credential is printed and the Gemini key is not copied.

**Push the original project root, not the old `.deployment/northflank-upload` directory.** Keep actual `.env` files, `.deployment/`, dependencies and generated output out of Git. The root `.gitignore` excludes them. Git applies these exclusions; dragging the entire local folder into GitHub's upload screen does not.

For a new local repository and an empty GitHub repository:

```powershell
git init -b main
git check-ignore backend/.env mobile-v2/.env.local .deployment/northflank-testing.env
git add .
git diff --cached --name-only
git commit -m "Prepare Nutri Buddy mobile app and hosted testing backend"
git remote add origin https://github.com/YOUR_USER/nutri-buddy.git
git push -u origin main
```

Replace `YOUR_USER` and complete GitHub authentication if prompted. The staged list should include `backend/`, `mobile-v2/`, `mobile-v2/eas.json` and the root files; it must not include actual `.env` files or `.deployment/`. Keep existing history if this folder is already a repository.

## 3. Create only the backend service in Northflank

Create a project named `nutri-buddy-testing` in a nearby available Sandbox region, then add one combined build/deployment service:

| Setting | Value |
| --- | --- |
| Service name | `nutri-buddy-api` |
| Repository / branch | `nutri-buddy` / `main` |
| Service type | Combined build and deployment |
| Build method | Dockerfile |
| Dockerfile location | `/backend/Dockerfile` |
| Build context | `/backend` |
| Instances | `1` |
| Compute | Default/free Sandbox allocation |
| Public HTTP container port | `3001` |
| HTTP health path | `/health` |

The build context restricts this container to backend files even though GitHub contains the entire app. Do not add a service for `mobile-v2/`.

Set these as **runtime variables/secrets**, not build arguments:

| Variable | Value |
| --- | --- |
| `ANALYSIS_ACCESS_MODE` | `sandbox` |
| `ANALYSIS_ACCESS_TOKEN` | Same-named value from `.deployment/northflank-testing.env` |
| `GEMINI_API_KEY` | Existing key from `backend/.env` |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `ANALYSIS_HOURLY_LIMIT` | `10` |
| `HOST` | `0.0.0.0` |
| `PORT` | `3001` |
| `ANALYSIS_ALLOWED_ORIGINS` | Blank for native apps; optionally `http://localhost:8081` for the local browser preview |

Copy values directly between local files and Northflank, not through chat or source control. The in-memory hourly limiter resets on restart and is not a billing cap; keep one instance and the Gemini project on its intended free tier.

In networking, expose port 3001 as HTTP/Public. Northflank supplies the external **HTTPS** URL. Add a `/health` check on port 3001; suggested settings are a 10-second startup delay, 30-second interval and 3-second timeout.

[Dockerfile and context](https://northflank.com/docs/v1/application/build/build-with-a-dockerfile) · [public ports and TLS](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code)

## 4. Verify the hosted backend and configure the phone app

Deploy the service and open `https://BACKEND_HOST/health`. Expect `service: "nutri-buddy-analysis"`, `configured: true` and `accessMode: "sandbox"`.

From the original repository root:

```powershell
npm --prefix backend run check:northflank -- --url https://BACKEND_HOST
npm --prefix backend run configure:northflank -- --url https://BACKEND_HOST
```

The check makes no Gemini request. The configuration command preserves unrelated values and writes the HTTPS URL and testing token to ignored `mobile-v2/.env.local` for local Expo testing. The Gemini key remains server-side.

This revocable testing token is embedded in private mobile builds and is extractable. It is a temporary gate for your personal testing app, not public-production authentication. Keep test builds private.

## 5. Build an installable app after the backend URL is ready

`mobile-v2/eas.json` includes a **preview** profile for internal distribution, with development-client mode off. Its Android output is an APK with the app JavaScript bundled inside, so normal use does not need Metro or your laptop to stay running.

For an Android phone:

1. Create/sign in to an Expo account and link this mobile project. Run these from `mobile-v2/`:

   ```powershell
   npx eas-cli@latest login
   npx eas-cli@latest build:configure
   ```

   Complete account/project setup and choose an Android application identifier when prompted. Keep the existing `preview` profile in `eas.json`.

2. In that Expo project's **preview environment**, set:

   | Variable | Value |
   | --- | --- |
   | `EXPO_PUBLIC_ANALYSIS_URL` | `https://BACKEND_HOST` |
   | `EXPO_PUBLIC_ANALYSIS_TEST_TOKEN` | Same testing token used by the backend |

   Configure them through the Expo dashboard; do not commit their values. Ignored local `.env.local` files are not automatically available to cloud builds. These values are bundled into the private app even if dashboard visibility is marked sensitive; never put the Gemini key there.

3. Check your Expo build allowance, then create the private preview build:

   ```powershell
   npx eas-cli@latest build --platform android --profile preview
   ```

4. Open the resulting build link on your Android phone, download the APK and install it. Google Play publication is not required for this personal testing flow. Keep the build link private.

For an iPhone, the backend setup is identical, but installation uses iOS signing and a registered test device rather than an APK. Expo's ad hoc internal-distribution flow requires an appropriate paid Apple Developer account. Set up that signing path before starting an iOS build.

[Android APK builds](https://docs.expo.dev/build-reference/apk/) · [internal distribution](https://docs.expo.dev/build/internal-distribution/) · [cloud build variables](https://docs.expo.dev/eas/environment-variables/usage/)

## 6. Test from the installed app

Close the laptop's development servers. Open the installed app, confirm manual logging and saved records work, then explicitly analyze one photo. Analysis needs internet and consumes a Gemini request; logging and saved records remain local. Test notifications using [the phone guide](PHONE_TESTING.md).

Expo Go and development-client builds can still require Metro; use the preview APK to test independent operation. Changing a bundled backend URL or token requires rebuilding the installed preview app.

## Status

These files do not create accounts, push Git changes, deploy a service, queue a mobile build or change billing. Those steps require your account setup, backend URL and signing configuration. Northflank Docker execution and a signed device build remain to be verified after setup.
