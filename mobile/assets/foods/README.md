# Food template photos

`templates.png` is a single, square 3×3 photo atlas bundled locally with the app. It was generated using the built-in imagegen tool (not the CLI). The original is retained in the tool's generated-images directory; the project copy is the asset consumed by the app. No image service is called while browsing foods. These are illustrative food photos and never a source of nutrition values or a substitute for the user's original meal photo.

`FoodThumbnail.tsx` clips a cell from the atlas. Row-major order:

| Row | Left | Middle | Right |
| --- | --- | --- | --- |
| 1 | Plain cooked white rice | Plain boiled lentils | Plain yogurt |
| 2 | Hard-boiled egg | Banana | Avocado |
| 3 | Olive oil | Peanut butter sandwich | Generic food bowl (reserved) |

Current photo suggestions use the uploaded meal photo. Historical foods use their previous meal's saved photo when available. The atlas provides example food photos for known types; an unknown type uses a neutral icon. These pictures never participate in food identification or nutrition calculation. Historical photo references use meal IDs, not temporary blob/file URLs in nutrition snapshots; deleting the source meal therefore falls back to an example/icon without affecting copied nutrition.

## Full generation prompt

Create ONE production asset: a perfectly square photographic food thumbnail atlas containing exactly a 3 by 3 grid of nine square photographs. All nine cells exactly equal in width and height, no gaps, no dividing lines, no rounded corners, no margins, no text, no numbers, no watermarks. This is a single sprite sheet for a nutrition app. Exact row-major cell order is mandatory. Top row: (1) a small white ceramic bowl of plain cooked long-grain WHITE RICE; (2) a small white ceramic bowl of plain cooked brown-green LENTILS with no garnish or sauce; (3) a small white ceramic bowl of plain white YOGURT with no toppings. Middle row: (4) two peeled HARD-BOILED EGG halves on a small white plate showing yellow yolks; (5) one ripe yellow BANANA partly peeled on a plain plate; (6) an AVOCADO cut in half, one half showing a brown pit. Bottom row: (7) a clear small glass cruet of golden OLIVE OIL beside a few olives; (8) a whole-wheat PEANUT BUTTER SANDWICH sliced diagonally so filling is visible; (9) a generic inviting balanced mixed FOOD BOWL with rice, cooked vegetables and beans. Professional natural food photography, soft daylight, very pale warm ivory seamless tabletop in every cell, matching visual style, three-quarter overhead view. Each food centered well inside its own cell, generous breathing room within each cell, simple minimal composition and visible ingredient textures. No objects cross cell boundaries. Entire square filled by the 3x3 photographs. The images illustrate food categories, not amounts or nutrition values.
