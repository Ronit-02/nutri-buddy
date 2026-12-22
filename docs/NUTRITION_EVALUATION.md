# Nutrition evaluation — first live pilot

Run: 18 December 2026 IST (17 December, 18:31 UTC). Model: `gemini-3.5-flash-lite`. Prompt: `ingredient-per-gram-v1`. Eight real requests, no retries or model changes. All eight completed. These results evaluate the existing prompt; it was not tuned against these examples.

## Results

| Quantity | Mean absolute error | Median absolute percentage error | Weighted absolute percentage error |
| --- | ---: | ---: | ---: |
| Calories | 18.16 kcal | 18.27% | 13.65% |
| Protein | 1.07 g | 33.16% | 24.37% |
| Carbohydrates | 3.09 g | 31.08% | 16.19% |
| Fat | 0.95 g | 9.63% | 19.40% |
| Edible portion mass | 27.38 g | 14.05% | 20.70% |

The mean absolute percentage calorie error was **56.49%**. This differs greatly from the median and weighted error because two reference portions contained only 3.28 and 4.20 kcal. The smallest carrot portion was estimated at 40 g versus an 8 g reference, producing a 326.83% calorie error despite an absolute error of 10.72 kcal. Small portions remain in the report. No overall “accuracy percentage” is derived from these numbers.

| Held-out dish | Reference kcal | Predicted kcal | Reference grams | Predicted grams |
| --- | ---: | ---: | ---: | ---: |
| `dish_1558641200` | 3.28 | 14.00 | 8 | 40 |
| `dish_1558376801` | 4.20 | 5.50 | 15 | 20 |
| `dish_1557937079` | 146.07 | 135.25 | 27 | 25 |
| `dish_1567007814` | 73.00 | 69.00 | 152 | 165 |
| `dish_1558639555` | 156.05 | 196.80 | 320 | 420 |
| `dish_1562168696` | 95.11 | 91.60 | 141 | 145 |
| `dish_1563909580` | 544.31 | 601.10 | 361 | 420 |
| `dish_1561147944` | 42.37 | 25.00 | 34 | 30 |

The last mixed salad was underestimated by about 41% in calories, and its reference ingredient list includes dressing, oil and almonds that are difficult to infer from the photo. These cases support keeping editable quantities, ingredients and inference notes central to review. Adding more database records does not measure an unseen amount of cooking fat.

The [machine-readable result](../backend/evaluation/results/nutrition5k-pilot.json) contains per-sample results, ingredient estimates, token usage when supplied, latency, failures, density-error diagnostics, model/prompt versions and the manifest hash. It contains no provider keys or raw provider payloads.

Mean request latency was 5.69 seconds, median 4.53 seconds, and maximum 13.03 seconds. The provider reported 15,933 total tokens across these eight calls. Token usage is not a cost estimate; the evaluation did not change the account's billing or model configuration.

## Method and limits

The images and reference values come from [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k), which provides weighed portions and nutrient values derived from ingredient references. Its cafeteria imagery is not representative of Indian home cooking, restaurant variability or photos taken by our users. Reference values are dataset annotations, not laboratory measurements of these plates. A modern model may have encountered this public dataset during training; membership in its official test split does not establish that the model has never seen the images.

Selection was fixed before predictions: intersect the official RGB test split with available overhead RGB images; rank IDs by SHA-256 using a fixed seed; select three dishes with 1–3 annotated ingredients, three with 4–7, and two with 8 or more. Selected timestamps are at least ten minutes apart to reduce repeated incremental scans. No prediction-dependent filtering was applied. The [manifest](../backend/evaluation/nutrition5k/manifest.json) records the policy, references, image URLs, conversion, attribution and hashes.

Only each JPEG was sent through the production analyzer. Ingredient names, weights and reference nutrition stayed in the evaluation process. Overhead PNG images were converted to JPEG at quality 0.75 with a maximum dimension of 1280 pixels. The model received no depth input or calibrated plate scale. This follows the app's image-only setting but is not a full physical-camera preprocessing test.

MAE averages absolute errors in the original units. Median APE describes the middle per-image relative error. WAPE is total absolute error divided by total reference quantity. MAPE averages per-image relative errors and is very sensitive to tiny reference values. Zero reference values are excluded only from percentage metrics, with their metric sample counts disclosed; absolute errors still include them. Failed calls reduce completion and are not silently counted as accurate. Fiber is not benchmarked because these references do not provide it.

Eight samples, one run and a single capture setup cannot establish sustained availability, a confidence interval or release accuracy. **Indian home-cooking accuracy remains unmeasured.**

## Reproduce or extend

From the workspace root, with the existing backend key configured:

```powershell
# Download the fixed public pilot and prepare JPEGs; no Gemini request:
npm --prefix backend run evaluate:prepare
# Explicit real requests, capped at eight in this command:
$env:NODE_USE_SYSTEM_CA = "1"
npm --prefix backend run evaluate:nutrition -- --live --limit 8 --out backend/evaluation/results/new-run.json
```

The runner validates all image hashes and reference fields before making any request, caps an invocation at sixteen requests, sends one request per example, and saves a checkpoint after every result. Reports embed their manifests; an existing output path is rejected to preserve earlier results. JPEG preparation uses the existing mobile Playwright dependency and installed Chrome. Re-running a live command consumes provider quota again. Automated tests exercise arithmetic and reporting with fixtures and never call Gemini.

For Indian meals, copy [the local manifest template](../backend/evaluation/local-meals/manifest.example.json). It intentionally contains null references and is rejected until real measurements are entered. Prioritize plain rice/dal, roti and sabzi, rajma/chole, poha/upma, idli/dosa with sides, paneer dishes, fried snacks, and meals containing hidden ghee or oil. Include different portions, lighting, plate sizes and household recipes.

Weigh edible ingredients and added fat, record raw/cooked states and package/source nutrients, weigh the cooked batch yield, and weigh the photographed portion. For each nutrient, use the batch's ingredient nutrient total multiplied by `portion grams / cooked batch yield grams`. Keep unsupported nutrient-retention effects explicit; the result is a reproducible reference estimate, not a laboratory result. Photograph before eating and retain any leftovers/bones separately from edible mass. Record source versions and the measurement method. Do not enter the app's own predictions as reference nutrition.

Keep development examples separate from a later untouched validation set. Report errors, identification misses, correction burden, latency, completion and cuisine/portion coverage together. The current pilot is a baseline for comparison, not permission to advertise a numerical accuracy claim.

## Attribution

Nutrition5k: Quin Thames, Arjun Karpur, Wade Norris, Fangting Xia, Liviu Panait, Tobias Weyand and Jack Sim. *Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food*, CVPR 2021, pp. 8903–8911. Dataset: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Included evaluation images were converted from PNG to JPEG; they are not used as food-library photos.
