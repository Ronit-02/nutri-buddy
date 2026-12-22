# Photo nutrition analysis: research and implementation decision

Research date: 17 December 2026. Status: scope confirmed and implemented with the existing Gemini key and no additional paid service. Automated contract/arithmetic/UI/storage checks pass. A subsequent live prompt check completed in 4.9 seconds with the bundled sample photo and returned version-2 ingredient estimates. Earlier calls received HTTP 503 overload. Measured nutrition accuracy and sustained provider availability are not established.

## Confirmed implementation

Follow-up on 18 December 2026 IST: the optional catalogue has expanded from seven to 56 traced USDA records and is bundled for offline search, with Indian-name aliases and explicit preparation notes. A fixed eight-image Nutrition5k live pilot is complete; [results and limitations](NUTRITION_EVALUATION.md) are reported without claiming general or Indian-meal accuracy. The default prompt is unchanged.

The user selected complete editable AI estimates by default, Indian home-cooked meals/snacks as the evaluation priority, and the existing Gemini key/free sources first. The user then confirmed ingredient-by-ingredient quantity and nutrition editing, editable dish totals, preparation as optional, and a clearer final-save placement.

The model returns ingredient edible grams and nutrients **per one gram**. The backend validates them and calculates dish/meal sums; it does not accept redundant generated totals. The app repeats this arithmetic for local edits. The recipe and source metadata are preserved in saved snapshots. A direct dish-total edit becomes an explicit override, and **Use ingredient totals** switches back to ingredient calculation. Reuse retains AI origin and never updates an earlier meal's snapshot.

The cached USDA records are now an **optional, explicit replacement in the food picker**. They are not silently substituted into an AI estimate. This resolves the user's concern about an unexplained comparison step and avoids claiming external verification. A future larger database integration can be evaluated separately. The initial research recommendation below describes the broader options; this paragraph records the selected implementation boundary.

**Save meal** is in the review footer after nutrition is ready. Before analysis, **Save photo for later** is a secondary photo/draft action. No extra model request is made when ingredient weights or saved nutrient values are edited. Inference notes are retained; no model accuracy percentage is claimed.

## Product problem

The previous implementation recognized a dish but often left nutrition empty. Its backend prompt expressly forbade Gemini from producing nutrition and asked it to choose an ID from seven cached USDA records. A sandwich had no matching ID, so the review showed missing values. This was a coverage failure in our implementation, rather than evidence that Gemini cannot estimate nutrients.

The generated food-photo “templates” are illustrative thumbnails only. No photo-similarity comparison uses them. The current match is selected by Gemini from a text list of food names, preparation notes and IDs. The app then calculates nutrients from the selected record and estimated grams. These pictures should be called **example food photos** in documentation and relevant UI to avoid suggesting they are nutrition models or comparison images.

## What the sources establish

### Structured model output is possible, but requires validation

[Google's structured-output documentation](https://aistudio.google.com/docs/structured-output) supports JSON Schema output and says semantic correctness is not guaranteed. This supports requesting food names, ingredients, preparation, portion estimates and nutrients together, while validating units, bounds and totals in application code. Valid JSON is not proof of correct nutrition. [Image-understanding documentation](https://aistudio.google.com/docs/image-understanding) describes image input and the need for evaluation of generated output.

### Ingredient decomposition is worth evaluating

A [CVPR 2025 workshop paper](https://openaccess.thecvf.com/content/CVPR2025W/MTF/papers/Khlaisamniang_Decomposing_Food_Images_for_Better_Nutrition_Analysis_A_Nutritionist-Inspired_Two-Step_CVPRW_2025_paper.pdf) evaluated separating food/ingredient/portion analysis from nutrition estimation on Nutrition320 and Gindee121, using older multimodal models. Its improvements varied by model, dataset and nutrient. This motivates exposing an ingredient breakdown; it does not prove that a new one-request prompt or our configured Gemini model achieves the same results. Two actual model calls also add a request and associated latency/cost. Start with a structured breakdown, then compare one versus two calls using measured results before adding the extra call.

A [2025 validation study](https://pmc.ncbi.nlm.nih.gov/articles/PMC12513282/) compared three older models on 52 images against weighed foods and database-derived reference nutrients. It found nutrient- and portion-dependent errors. The tested Gemini model was 1.5 Pro, not our 3.5 Flash-Lite. The study supports reporting estimates and testing portion error; it cannot supply an accuracy percentage for this app or rank today's models.

### A nutrition database provides reference records, not an automatic recipe measurement

[USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) offers food search and details endpoints, public-domain reference data, and an API requiring a key. Its documented default is 1,000 requests/hour/IP; DEMO_KEY is limited to 30/hour and 50/day and is intended for exploration. A production integration should use a backend key and caching rather than relying on DEMO_KEY. Matching the right preparation and portion remains our responsibility. Those limits and the additional API dependency matter when comparing architectures.

[Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) provides product ingredients and nutrition, with read access using an identifying User-Agent. Its data are community-contributed and not guaranteed complete or accurate. It is useful for identifiable packaged products; it does not determine the recipe of an unlabelled home-cooked curry. Its documented product/search limits and database/image licences require consideration. Do not send user photos or create public product records as a side effect of meal analysis.

### A commercial integrated service is another option, with conditions

[FatSecret's image-recognition API](https://platform.fatsecret.com/docs/v2/image.recognition) combines image recognition, portion estimation and matching to its country database, and recommends a user-review screen. Its documentation restricts which returned values can be stored under the described API permissions. [The editions page](https://platform.fatsecret.com/api-editions) lists image recognition as an additional usage-billed feature. This needs account, budget and storage-permission review before selecting it for an app that currently saves full nutrition snapshots locally. Vendor statements are product claims, not an independent accuracy comparison.

## Architecture comparison

| Approach | Requests and dependencies | What the user gets | Main limitation | Fit here |
| --- | --- | --- | --- | --- |
| Current name/grams plus seven-record gate | One Gemini call and a local lookup | Nutrition only for a few plain foods | Ordinary dishes remain incomplete | Unsuitable as the default photo flow |
| Gemini returns complete editable estimates | One model call; existing key | Food, portions, ingredients and estimated calories/macros | Generated values and hidden recipe details can be wrong | Practical baseline if AI estimates are accepted |
| Gemini breakdown plus reference lookup | Model plus cached or external nutrient lookups | Traceable ingredient nutrients where a suitable match exists, with estimates for gaps | Matching quality, coverage and API latency/dependencies | Recommended target, with explicit provenance and graceful fallback |
| Integrated commercial image/nutrition API | One vendor integration; additional account/plan | Recognition and matched nutrition together | Cost, contract/storage restrictions and vendor dependency | Evaluate only if the budget and terms fit |

Request counts describe the proposed design. They are not measured latency benchmarks. A local cache avoids an external lookup, but requires coverage and maintenance. A larger database alone cannot identify hidden oil, a spread's brand or exact ingredient ratios from a photograph.

## Recommended product behavior

The default experience should return an editable, useful nutrition estimate for a recognizable meal. A database miss should not automatically erase or prevent that estimate.

1. Identify dishes, visible components and preparation. Distinguish visible ingredients from inferred recipe assumptions. Do not claim an exact brand, filling or hidden ingredient was observed when it was not.
2. Return a structured ingredient/portion breakdown and estimated nutrient values. If a suitable source record is actually retrieved or selected, use its nutrient snapshot and preserve its ID. An instruction to “use USDA” does not make model-generated values USDA-backed.
3. Calculate ingredient contributions and meal totals in code. Keep edible grams, nutrient basis and units explicit. Count either a composite dish's ingredient sum or its dish total, never both.
4. Show source labels such as **AI estimate**, **Database nutrients · estimated portion**, and **Entered by you**. Qualitative assumptions should explain uncertainty; do not invent calibrated confidence percentages.
5. Let the user correct portion, ingredients or nutrient values before saving. Keep the existing simple review, shared editor and saved-meal picker.
6. Save the reviewed values, provenance and assumptions as a snapshot. Reuse must retain that origin and must not rewrite history.
7. For a non-food photo or a genuinely unavailable estimate, retain an honest pending state and manual entry. Unknown is not a confirmed zero.

Example: an identified sandwich should normally show estimated calories/protein/carbs/fat and a breakdown such as bread and spread, with quantities and assumptions visible. If the filling is ambiguous, say so and make it easy to correct. The app must not pretend the photograph revealed its exact recipe.

## Implementation boundaries

- Preserve the existing Gemini key on the backend. No keys in the app or logs.
- Remove the instruction forbidding nutrition estimates and the requirement that a seven-food match exist before nutrition can be shown.
- Keep the cached USDA entries as optional source records, rather than a coverage gate.
- Add a versioned analysis contract with ingredient-level quantities/nutrients, assumptions and source metadata. Validate it on the backend and client.
- Keep existing saved meals and drafts readable. Editing a generated estimate must update its active provenance; copied AI values must never become labelled as database-verified or manually entered merely because they were reused.
- Database expansion is a separate integration choice. Do not silently add a paid provider, rely on the restricted demonstration API key, scrape unreviewed nutrition values, or claim an external lookup happened when it did not.
- Gemini HTTP 503 overload is a separate availability problem. A richer prompt does not fix provider capacity. Preserve clear failure handling; measure availability and response time without silently switching paid models.

## Acceptance checks before declaring the feature implemented

- A sandwich with no catalogue ID returns editable nutrition and an ingredient breakdown.
- A mixed Indian dish exposes inferred oil/recipe assumptions rather than hiding them.
- Ingredient contributions sum consistently to the displayed dish/meal total, with no double counting.
- Units, per-100-g versus portion values, missing fields, zeros, numeric bounds and implausible output are validated.
- Changing portion scales the chosen estimate; manual overrides have clear precedence.
- Provider errors, malformed/partial output and non-food photos have understandable outcomes.
- Save/reopen, older drafts, history reuse and the approved review/editor layout continue working.
- A live check uses a small, explicit set of sample images and reports completion, latency and token usage if available. These photos have no weighed ground truth, so a successful live check is not an accuracy validation.
- For a release accuracy claim, evaluate representative weighed meals and reference recipes, including Indian mixed dishes. Report calorie/macro/portion errors and correction burden. Do not derive a release claim from a few attractive screenshots.

## Product choices confirmed by the user

1. Show complete editable AI estimates by default, including when no database match exists.
2. Prioritize Indian home-cooked meals and common snacks.
3. Use the existing Gemini key and free sources first.
4. Allow individual ingredient quantities and nutrition as well as dish totals to be edited.
5. Preparation details are optional.

No paid service or additional API key has been added. API-shape, calculation, persistence and UI tests use explicit sample fixtures. They are not a nutrition-accuracy benchmark. The live request was attempted once after implementation and returned `PROVIDER_BUSY` (Google HTTP 503), which remains a separate provider-availability limitation.
