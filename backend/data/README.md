# Sourced food catalogue

The 56 records in `foods.json` are selected from the official [USDA FoodData Central SR Legacy download](https://fdc.nal.usda.gov/download-datasets/). SR Legacy is a historical reference dataset; downloading it now does not make its composition values newly measured. Attribution: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central. Public domain.

Every record keeps its FDC ID, exact USDA description, publication date, source link, nutrients per 100 edible grams and preparation notes. Search aliases include common Indian names. Plain boiled beans/dal, dry flour, cooked grains and commercially prepared chapati/naan remain distinct. These records do not silently replace an AI recipe and do not define the user's household recipe. The catalogue is also bundled in the app for offline use.

The original seven IDs remain stable. Saved meals retain their own selected nutrient/source snapshots, so catalogue updates do not rewrite history. No paid provider, scraped recipe nutrients or restricted demonstration API key is used.

To rebuild:

1. Download and extract `FoodData_Central_sr_legacy_food_csv_2018-04.zip` from the official download page.
2. Run `node backend/scripts/build-food-catalog.mjs <extracted-directory>` from the workspace root. The directory must contain `food.csv`, `food_nutrient.csv` and `nutrient.csv`.
3. Review the resulting backend and mobile snapshots together. The builder validates nutrient IDs/units, requires all five supported nutrients, records CSV hashes, and writes matching files. Selection, aliases and preparation notes live in `food-selection.json`.

Energy uses nutrient 1008 (kcal); protein 1003, carbohydrate 1005, total fat 1004 and dietary fiber 1079 use grams. Missing values cause an import error rather than being replaced with zero. Raw and cooked records must be selected by their actual preparation state. Recipe templates and micronutrient tracking are separate work; the current expansion does not invent them.
