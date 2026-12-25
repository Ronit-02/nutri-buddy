# Meal analysis service

For private remote testing, follow [the Northflank Sandbox setup guide](../docs/NORTHFLANK_SETUP.md). The private `nutri-buddy` repository holds both `backend/` and `mobile-v2/`, but only `backend/` runs in Northflank; `mobile/` becomes the app installed on your phone. `npm --prefix backend run prepare:northflank` generates/reuses ignored local testing tokens; push the original repository root rather than the old backend-only upload folder. No account or service is created by this command.

Use Node.js 24. From the workspace root, `npm run dev` starts this server and the web app. `npm start` starts this server and Expo's phone QR flow. `npm run api` starts only this service on port 3001.

Put the Gemini key in `backend/.env` as `GEMINI_API_KEY=...`. Do not copy it into `mobile/`, an `EXPO_PUBLIC_` variable, a URL, logs, or source control. The checked-in `.env.example` lists optional settings. There are no backend npm dependencies to install.

The default model is `gemini-3.5-flash-lite`. A live check on 17 December 2026 returned a version-2 ingredient estimate for the bundled sample photo in 4.9 seconds. Earlier attempts received HTTP 503 overload; one successful call does not establish sustained availability or nutrition accuracy. Free-tier access depends on the Google project's eligibility, billing configuration and quotas. Older `gemini-2.5-flash-lite` was rejected for this new-user key and is not used as a fallback. The backend does not enable billing, automatically switch models, or automatically retry provider requests. Override `GEMINI_MODEL` only deliberately.

The app asks before sending a selected, resized JPEG to Google. The server holds it in memory for that request and does not write uploaded photos, API keys, or raw provider responses to disk or logs. Local meal photos still live in the app's document storage. Google's free-tier data-use terms apply to photos sent for analysis.

`POST /analyze` accepts `{ "mimeType": "image/jpeg", "imageBase64": "..." }`, up to 4 MiB decoded. The version-2 analysis returns dishes with ingredient names, edible grams, per-gram calories/macros, inferred-ingredient flags and short assumptions. Calories use kcal/g; other nutrients use g/g. Fiber can be unknown. Preparation is optional. The server validates the structure, per-gram limits and ingredient mass, ignores model-supplied totals, and computes dish and meal nutrients by multiplying each ingredient's grams by its nutrient density. The normalized result includes `schemaVersion: 2` and a prompt version. In-app corrections use the same arithmetic without another provider request. The client checks recipe validity and recomputes active reviewed values. Old saved records/drafts remain readable.

No seven-food match is required for an estimate. `GET /foods` still serves the cached catalogue for an explicit user-selected replacement, without a Gemini request. Those values are actual cached records; the generated ingredient values are labelled AI estimates and do not claim a live database lookup. `GET /health` reports local service availability/key presence without contacting Gemini. Manual values and dish-total overrides retain their provenance; incomplete entries stay pending and can be resumed. Unknown fiber remains unavailable/partial.

The optional catalogue in `data/foods.json` contains **56** USDA FoodData Central SR Legacy records, including Indian staples and aliases, raw/cooked grains and legumes, commercial chapati/naan, dairy, eggs, tofu, meat/fish, produce, nuts, seeds and cooking fats. It is built from the official public-domain bulk download with nutrient-unit validation and CSV hashes; the same snapshot is bundled in the app for offline search. Source metadata and historical nutrient snapshots are preserved. Attribution: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central. A prepared curry must not silently receive nutrients from a plain boiled ingredient record. See [catalogue documentation](data/README.md).

The [first live evaluation](../docs/NUTRITION_EVALUATION.md) made one request for each of eight predetermined Nutrition5k test images, with no retries or prompt tuning. Results and reference/image hashes are preserved under `evaluation/`. The diagnostic runner supports other measured meal manifests and records calorie/macro/mass errors, completion, latency and available token usage. It never sends reference nutrition to Gemini. Indian home-cooking accuracy is still unmeasured. Automated tests make no provider calls.

The default **local** access mode listens on the computer's interfaces for Expo Go over the same Wi-Fi. Host headers, remote addresses and browser origins are limited to loopback/private-network addresses. It defaults to two concurrent requests and 30 provider attempts per hour per server process. `ANALYSIS_HOURLY_LIMIT` can be set between 1 and 100. These are process-local limits, not a billing cap.

An explicit **sandbox** access mode supports private hosted testing over the provider's HTTPS endpoint. It requires a separate 32–128-character URL-safe `ANALYSIS_ACCESS_TOKEN`; `/foods` and `/analyze` require a bearer header. `/health` is public and does not contact Gemini. Browser origins must be explicitly listed in `ANALYSIS_ALLOWED_ORIGINS`; native requests do not use browser CORS. The container defaults to sandbox mode; normal startup keeps local mode. Sandbox mode defaults to ten provider attempts/hour unless overridden. Deploy only one instance because counters are process-local and reset on restart.

The test app uses `EXPO_PUBLIC_ANALYSIS_TEST_TOKEN` for this temporary access gate. That token is visible in its bundle and must only be used in private builds; it is not production authentication. The Gemini credential always stays server-side. A public launch still needs real user/device authentication, durable deployment-wide abuse controls and a production hosting plan. Installed builds require `EXPO_PUBLIC_ANALYSIS_URL` to point to HTTPS; they never automatically connect to a local machine.

Gemini HTTP 503 responses are returned as `PROVIDER_BUSY` with a clear temporary-unavailability message. HTTP 429 is `PROVIDER_QUOTA`; other non-success provider responses remain `PROVIDER_ERROR`. Raw provider responses and credentials are not returned to the app. No automatic provider retry or model switch is performed. A working `/health` response verifies this local service and key presence, not the availability of Google's model.

Checks from the workspace root:

```powershell
npm run test:backend
npm --prefix backend run test:live # Explicit real request, using the bundled sample photo
npm --prefix mobile-v2 run test:analysis # Deterministic browser checks with mocked analysis responses
npm --prefix mobile-v2 run test:review # Manual fallback, unfinished inputs, serving math, and readable layouts
npm --prefix mobile-v2 run test:ingredients # Full estimates, ingredient edits, overrides, AI-origin reuse and persistence
```

The browser check needs the Expo web server running. Physical Android/iPhone permission, camera, local HTTP connectivity and close/reopen checks still require devices. No account, cloud database, cloud photo history, durable analysis job queue, or automatic upload-on-reconnect has been added.
