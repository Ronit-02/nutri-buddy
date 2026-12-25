# Nutri Buddy v2

The Nutri Buddy app: Expo / React Native with a peach-and-white design, in two themes (Classic and Studio).

## Run

Use the Node version in .nvmrc (Node 24 LTS). From the workspace root:

```powershell
npm --prefix mobile-v2 ci
npm run dev:v2
```

Open http://localhost:8082. For a phone, run npm run start:v2 and scan its Expo Go QR code. For only the web client, run npm --prefix mobile-v2 run web.

## Identity

- App name: Nutri Buddy v2; slug: nutri-buddy-v2; URL scheme: nutribuddy-v2.
- Android and iOS identifier: com.ronit02.nutribuddy.v2.
- Native database: nutribuddy-v2.db; browser database: nutribuddy-v2.
- The app uses the analysis backend in ../backend. The v2 runner starts it when needed. Backend secrets stay in backend/.env; the frontend only uses its existing public connection settings.
- A fresh installation starts with an empty meal log and zero water.
- A separate Expo Services project must be linked before making a v2 cloud build.

## Themes

Settings → General → Theme offers **Classic** (the default) and **Studio**. Both use the same colours. Studio sets text in Outfit and adds uppercase labels, big display numbers, a 14-block bar for the main goal, a grid for the other nutrients and the meal log as a time line (src/screens/studio/). The choice is saved on the device (expo-sqlite key-value store; localStorage on the web, see src/themePreference.ts) and read once at startup in src/theme.ts, because styles are built when modules load. Choosing a theme saves it and restarts the app with `reloadAppAsync`.

## Design and behavior

Home, Meal log, Progress, Profile and Settings share one design. The peach accent, white canvas, charcoal type, Phosphor icons, fixed header, central Add button and wide Water action card are shared across platforms. Goal cards stay in two columns and track-only nutrients share one “Tracked today” card. Settings > Goals & Home lists every nutrient (hidden ones too), Water, Home sections and on-target days. Pick-one controls use one segmented control (DesignSystem `Segmented`) and one chip (`Chip`); peach marks actions and selections only. Times follow the device's 12- or 24-hour setting (`formatClock`), and the app column is capped at 480 px on wide screens.

Meals, photo analysis, nutrient calculations, reusable meals and reminders retain the original application's core behavior. The surrounding flows are refined: manual logging opens search and recent foods first, dates and times use pickers, and saves return to the selected diary date. Target amounts, goal roles and completion rules share one editor and commit together. Home offers dismissible first-use guidance and a saved Water ordering preference.

The logo is a monoline "n" with a leaf off its shoulder, the n centred on a peach tile. Its geometry lives in src/components/logo-mark.json; BrandMark.tsx draws it in the app and `node scripts/render-logo.cjs . assets` (with Microsoft Edge installed) regenerates every icon, the splash and the favicon from the same file. The startup screen (src/components/Loading.tsx) uses "Sprout": the n draws itself in one stroke, the leaf grows out of its shoulder, both hold and fade (2.4 s loop). It fades in only after 150 ms and stays still when the device asks for reduced motion; LoadingDots replaces small spinners.

Colours: peach is only for actions; each nutrient has one data colour (protein ember, energy cocoa, carbs amber, fat plum, fiber olive, water lake blue). The Home badge counts days logged in a row; Progress shows that and how many of the last 7 days were on target.

Home's title is the time-of-day greeting. Below it one card holds the date, today's meal count and the week: today is a soft peach column, a green check marks a met goal and a grey dot a logged day. Inside a meal window (1 hour before to 3 hours after each reminder time in Settings) with that meal not yet logged, a quiet “Log dinner ›” link replaces the count. On first use a floating tip points at the Add button instead of a card on Home; it goes after the first meal or when closed. Add a meal has two groups: Log with a photo (Take photo, Upload photo) and Find a food or meal (search, then Recent (that meal type's usual meals, then the latest; at most five) and Saved (every saved meal) tabs, ending with “Not listed? Enter nutrition manually”); a row reuses the meal through the existing check-and-save step. A chosen photo is analyzed straight away. Library foods open on USDA household portions (src/data/food-portions.json, built by `node scripts/build-food-portions.mjs <SR Legacy CSV directory>`): a stepper in the chosen unit with the weight editable below, and nutrition read-only until Edit nutrition. Search lists library foods with energy for their first household portion. Review shows one row per food and names the meal after its foods; closing keeps a draft. Meals are saved with Save meal in meal details (stored as copies in preferences, so they survive edits to or removal of the original entry). The meal log groups meals by type under a small icon (sunrise, sun, apple, moon). Goals & Home groups nutrients by role (main goal, side goals, tracking only, hidden); each nutrient's role and rule are segmented controls. It also shows what the protein, carbs and fat targets add up to in kcal and flags a gap of more than 10% from the energy target.

Food pictures are real photos in assets/foods/photos (see its README for the house style, the 94 keys and the source of each photo). `node scripts/import-food-photos.mjs <folder>` crops and adds photos named after their keys and regenerates src/data/food-photos.ts. src/components/FoodPicture.tsx uses a library food's own photo, then one matched by food or meal name; meals without a photo of their own fall back to a general meal photo, and foods without one show a plain utensils mark. Photos never identify a food or affect nutrition. The app shows no data-source names (such as USDA) in its interface.

For local testing, development builds show Settings > Developer > Load sample data: two weeks of catalog-based meals, three saved meals and some water. Remove sample data deletes only those meals (ids start with demo-). This section and src/dev never ship: they are loaded only when __DEV__ is true, and scripts/check-production.cjs fails any export that contains them.

Progress shows calendar weeks (Monday to Sunday, like Home's week strip) or months, stepped through with ‹ ›. Averages explicitly use days with eligible entries, show record coverage and pending meals, and distinguish unlogged days from recorded zeros. Bars can be selected for details. Unknown fiber stays unavailable or partial. Every total and chart uses saved records rather than mockup fixture values. Goal completion still requires logged nutrition; hidden and track-only metrics do not earn streaks.

## Validation

```powershell
npm run typecheck:v2
npm run lint:v2
npm run build:v2   # web export, then fails if developer tools or sample data are in the bundle
npm --prefix mobile-v2 run check:production   # same check for web, Android and iOS exports (also runs in EAS builds)
npm --prefix mobile-v2 run test:storage
npm --prefix mobile-v2 run test:reminders
npm --prefix mobile-v2 run test:analysis-connection
# With the v2 web server running on port 8082:
npm --prefix mobile-v2 run test:v2
npm --prefix mobile-v2 run test:meals
npm --prefix mobile-v2 run test:refinements
npm --prefix mobile-v2 run test:logging
# Compile web, Android and iOS bundles without signing or installing:
cd mobile-v2
node node_modules/expo/bin/cli export --platform all --output-dir dist-native-check
```

Validation includes TypeScript, lint, web/Android/iOS bundle exports, 20 storage and calculation tests, nine reminder tests, five analysis-connection tests, the meal-editing flow and v2 browser checks. Storage tests include a transaction failure between writing goals and preferences, confirming both roll back together. Browser checks cover first use, metric editing, failed-save retry, exact Water amounts, section ordering, goal streaks, period averages, chart selection, diary dates, reminders and layouts from 320 to 1440 pixels. Analysis requests in browser tests use fixtures; they do not make paid model calls.

Physical camera permissions, native notifications and signed native installation still need a real device.
