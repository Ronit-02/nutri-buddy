# Nutri Buddy

A mobile nutrition tracker built with React Native, Expo, Expo Router, and TypeScript. Android and iPhone share the same components. Meals are stored locally, and a Node.js backend handles Gemini photo analysis.

## Run locally

Use Node.js 24 LTS or another version supported by the installed Expo SDK.

```powershell
cd mobile
npm install
cd ..
npm run dev
```

Open the local URL printed by Expo. The root development commands start both Expo and the local analysis backend on port 3001. On a phone-sized browser the app uses a bottom navigation bar; on desktop it uses a sidebar. To preview on a physical phone, run `npm start` and scan the Expo QR code with a compatible Expo Go version on the same Wi-Fi. Put your Gemini API key only in `backend/.env`; see [backend setup](backend/README.md). For the frontend alone, use `npm --prefix mobile run web`.

## Private hosted testing

The private `nutri-buddy` GitHub repository stores all source code. Only `backend/` is hosted in one Northflank Sandbox service: Dockerfile `/backend/Dockerfile`, build context `/backend`, port 3001. The Expo/React Native code in `mobile/` is built into an app installed on your phone. Follow [the complete setup guide](docs/NORTHFLANK_SETUP.md), which includes the backend variables, app connection and an internal Android preview APK profile in `mobile/eas.json`. There is no hosted frontend or web login. The preparation command generates/reuses ignored local testing tokens; keep actual `.env` files and `.deployment/` out of Git. The installed preview includes its app code and does not need Metro for normal use. Analysis still needs internet and the hosted backend. No cloud database, sync or backup is added; account setup, backend deployment and signed mobile builds remain separate steps to complete.

## What belongs in Git

Use this project root as the repository. Include `backend/`, `mobile/`, `scripts/`, operational documentation in `docs/`, and root files such as `.gitignore`, `package.json` and `README.md`. The mobile lockfile, app assets, functional tests, food catalogue and nutrition evaluation fixtures are part of the source repository.

The ignore rules exclude actual environment files, deployment credentials, signing keys, dependencies, generated app output, install packages, local tool settings, design mockups and generated screenshots. Blank `.env.example` templates remain included. Use Git or GitHub Desktop from the project root so these exclusions apply; GitHub's browser upload does not apply your local ignore rules. The prepared `nutri-buddy-github-export` folder contains the upload-ready files for browser upload.

## What you can try

- Overview: logged-energy progress, compact macro summaries, meal filters, hydration, and logging consistency.
- Food diary: browse calendar dates and open saved meal details.
- Add a meal: take a photo, choose one from your gallery, or choose **Log manually** without a photo. Set the name, category, calendar date and 24-hour time. Diary actions default to the selected date. Camera access is requested when you tap **Take photo**. If access was permanently denied, the flow offers **Open settings**.
- Photo-free manual entry supports portion nutrition or package-label values per 100 g, unknown fiber, and unfinished drafts. It works without the analysis backend or food library.
- Food search includes 56 bundled USDA reference foods and works offline. Search common Indian names such as rajma, besan, phulka, dahi, moong and toor. Raw/cooked states and commercial chapati/naan references remain explicit; plain beans are not a prepared curry. Historical meals retain their chosen source snapshots. See [catalogue provenance and rebuild instructions](backend/data/README.md).
- Analyze a real photo with Gemini to get dish names, ingredient quantities, and estimated calories/macros. The model returns nutrients per gram; the backend multiplies by edible ingredient grams and adds dish/meal totals. A photo uploads only when you tap **Analyze meal photo**. **Save photo for later** keeps a pending photo; **Save meal** sits in the review footer after nutrition is ready.
- Review uses a compact food list, a separate food-picker modal with **Foods** and **My meals**, and one shared food editor. Tap a number or **Edit nutrition** to change it. Values default to the portion eaten, with **Per 100 g** available for package labels. **+ Add food → Create food** uses the same editor. Missing nutrition appears as gray zero placeholders with **Needs nutrition**, while explicitly entered zeros are stored as real values. **Finish nutrition** opens an incomplete food; **Save for later** keeps a draft outside daily totals. **Finish meal nutrition** restores it later without uploading the photo again. Unknown fiber remains unavailable/partial.
- AI dishes open an editor with editable dish totals and an ingredient list. Each ingredient supports name, grams, calories, protein, carbs, fat and optional fiber; values can be entered for its amount, per 100 g, or per gram. Changing quantity recalculates totals without another AI request. Adding/removing ingredients is supported. Direct dish-total edits create a visibly labelled override; **Use ingredient totals** restores calculation from ingredients. Assumed ingredients/quantities remain labelled. Preparation is not a required field.
- Food suggestions show the selected meal photo; library results have bundled template photos; **My meals** searches foods grouped by previous completed meals and shows their saved photos. Selecting a food copies its nutrition and source snapshot into the current review and scales it to the current portion. The original meal is unchanged. Pending and illustrative sample meals are excluded from reusable nutrition. Template photos illustrate food types and do not determine nutrition.
- Open a saved meal and choose **Edit meal** to change its name, category, date/time, foods, ingredients, portions or nutrition. **Review nutrition → Save changes** updates the existing entry. Cancel discards the session; a failed save leaves the original record intact. Editing stored nutrition does not call Gemini. Older entries containing only aggregate totals retain those totals when their meal details are edited.
- **Log meal again** copies all completed foods into a new review for today. Adjust the new meal's date and portions before saving; the original meal, source snapshots and AI provenance remain independent. Pending and illustrative meals cannot be reused.
- Remove a meal and watch the displayed totals update. Unknown fiber in saved details shows **Unavailable**; incomplete fiber coverage shows **Partial data**.
- Trends: change the chart period and see totals and streaks from saved records.
- Profile: edit goals and enable local meal reminders at editable defaults of 08:00, 13:00 and 20:00. Permission is requested only from a user action. Native reminders survive normal app closure, avoid duplicate schedules, open the diary when tapped, and can be tested with **Send test reminder**. The browser saves settings and clearly leaves delivery to the phone app. Use [the phone test guide](docs/PHONE_TESTING.md).

This app supports real camera/gallery input alongside explicitly labeled sample meals. A new installation starts with an empty diary. Meals, reviewed portions and source records, goals, hydration by date, and the reminder preference are saved locally and restored when the app reopens. Real photos start with **Nutrition pending**. When every food has either a sourced match or complete calories/macros entered by the user, **Save meal** confirms the reviewed values. Foods with missing nutrition keep the whole meal pending and outside calorie/macro totals and logging streak eligibility. Manual values are labeled and stored separately from database records and Gemini suggestions. Real photos never receive sample meal nutrients. Sample nutrition remains illustrative. No account or cloud database is needed; Gemini analysis requires a configured local or private hosted backend and its server-side API key. Manual entry and reuse of stored nutrition do not require Gemini or a food-library connection.

The default photo pipeline uses editable AI ingredient estimates and is not restricted to the reference catalogue. It requests `kcal/g` for calories and `g/g` for macros, distinguishes inferred recipe details, validates numeric bounds and units, and calculates totals in code. No external nutrition database lookup is claimed for those generated values. The 56 bundled USDA records are optional, explicit replacements: selecting one replaces the chosen food's active nutrition with that source snapshot. This is not automatic. Saved AI recipes retain model, prompt version, assumptions, edits and per-gram values; reuse preserves AI provenance. Food pictures are illustrative examples and never participate in nutrition calculations or image matching. Analysis still requires review before saving. Google's free-tier submissions may be used to improve its products. Analysis failures show their specific sanitized reason. Research and the confirmed scope are in [docs/NUTRITION_ANALYSIS_DECISION.md](docs/NUTRITION_ANALYSIS_DECISION.md).

The first [live nutrition pilot](docs/NUTRITION_EVALUATION.md) used eight fixed held-out Nutrition5k images and the unchanged `gemini-3.5-flash-lite` prompt. All completed. Calorie MAE was 18.16 kcal, median relative error 18.27%, weighted relative error 13.65%, and mean relative error 56.49% because very small portions had large relative errors. This small cafeteria-image pilot does not establish a general accuracy percentage or Indian home-cooking accuracy. Its photos, references, selection policy, hashes and predictions are preserved; a template supports later locally weighed Indian meals.

On Android and iPhone, records live in a local `nutribuddy.db` SQLite database. Photos are copied to the app's documents directory and referenced by relative filename, so temporary camera paths and changes to the app's base directory do not break saved images. Deleting a meal also removes its saved photo; startup retries cleanup of unused photo files. Versioned schema migrations preserve existing records. The browser preview uses IndexedDB for records and photo blobs, keeping native modules out of the web bundle. Browser records are separate for each browser profile and origin, including the port.

Saves are confirmed only after storage succeeds. A failed save keeps the meal review open for retry; a failed read shows a retry screen and does not replace saved data with defaults. Daily totals use each meal's recorded local calendar date, and hydration starts at zero on a new day without deleting past water logs. Diary date navigation supports earlier months and years. Trends derive from saved records; a logging streak counts days with a saved meal that has nutrition values. Changing the phone timezone affects future entries without regrouping earlier dates.

No cloud backup, export/import, cross-device sync, or encryption beyond platform storage protections is implemented. Uninstalling the app, clearing its data, or clearing browser storage may remove the diary. Local reminders are implemented on Android/iPhone; actual notification delivery, force-close/reopen and photo capture still require the user's physical-device checks. Android reminder delivery is best effort and does not request exact-alarm privileges. Reopen after changing timezone to refresh schedules. Installed development builds created before this change need rebuilding for the added native notification module.

Next implementation stage: physical-device validation by the user, weighed Indian-meal evaluation, hosted Sandbox verification and backup/sync. Broader recipe templates and micronutrient tracking remain separate work. The backend defaults to LAN-only development and has an explicit bearer-protected Sandbox mode for private hosted testing. The shared test token is extractable from private app bundles; a public launch still needs real user/device authentication and durable deployment-wide limits. Backend image uploads are not retained on disk. There is no durable analysis job queue or background retry after app termination; save an unresolved photo or unfinished manual review to complete later. Installed builds require an explicit HTTPS analysis URL.

On a physical Android or iPhone, open the app in Expo Go and use **Add a meal → Take a photo**. Allow camera access when prompted. Use **Choose from gallery** for existing images. Browser camera behavior depends on the browser and device; desktop browsers generally show a file picker instead of a camera. Photo capture and native permission prompts still need verification on your physical phone.

## Checks

```powershell
npm run typecheck
npm --prefix mobile run lint
npm run build
npm --prefix mobile run test:storage
npm --prefix mobile run test:reminders
# With the Expo web server running:
npm --prefix mobile run test:persistence
npm --prefix mobile run test:photo
npm run test:backend
npm --prefix mobile run test:analysis
npm --prefix mobile run test:review
npm --prefix mobile run test:ingredients
npm --prefix mobile run test:dialogs
npm --prefix mobile run test:studio
npm --prefix mobile run test:meals
npm --prefix mobile run test:coverage
# Optional explicit live call using the bundled sample photo:
npm --prefix backend run test:live
```

## Design

Precision with an evergreen accent (`#286B4F`), white surfaces, graphite text, thin dividers, and restrained corner radii. DM Sans typography, tabular nutrition values, a simple monogram, and Lucide icons keep the interface focused on tracking. The mascot and celebratory copy have been replaced with compact metrics and neutral labels. Shared colors and typography are in `mobile/src/theme.ts`, and screens/components live under `mobile/src/`.

The three bundled sample photos come from Unsplash:

- [Egg and avocado toast](https://images.unsplash.com/photo-1525351484163-7529414344d8)
- [Indian thali](https://images.unsplash.com/photo-1546833999-b9f581a1996d)
- [Strawberry dessert pots](https://images.unsplash.com/photo-1488477181946-6428a0291777), used as an illustrative berry-pot image; its recipe and nutrients are not inferred from this photo.

The food-library thumbnail atlas is a locally bundled image generated with the built-in imagegen tool. Its layout and full generation prompt are documented in [mobile/assets/foods/README.md](mobile/assets/foods/README.md). It provides illustrative photos; actual saved meal photos stay on the device and are reused directly in meal-history search.

Routes live in `mobile/src/app/`: `/`, `/diary`, `/trends`, and `/profile`. Persistence code lives in `mobile/src/storage/`. The shared layout loads saved records before showing the screens and queues writes to prevent overlapping changes from losing data.

