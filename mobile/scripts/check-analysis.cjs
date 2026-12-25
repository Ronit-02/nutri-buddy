const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, expect } = require("@playwright/test");
const { foods: catalog, version } = require("../../backend/data/foods.json");

const result = {
  analysis: {
    provider: "gemini", model: "test-model", analyzedAt: "2026-12-17T06:00:00.000Z", catalogVersion: version,
    mealName: "Suggested rice meal", notes: "Confirm portions and preparation.", items: [
      { name: "Rice", foodId: "cooked_white_rice", grams: 150, notes: "Cooked weight." },
      { name: "Lentils", foodId: null, grams: 100, notes: "Choose the preparation." },
    ],
  }, catalog,
};

async function databaseMeals(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const operation = indexedDB.open("nutribuddy-v2");
    operation.onerror = () => reject(operation.error);
    operation.onsuccess = () => {
      const db = operation.result;
      const request = db.transaction("meals").objectStore("meals").getAll();
      request.onsuccess = () => { resolve(request.result); db.close(); };
      request.onerror = () => { reject(request.error); db.close(); };
    };
  }));
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const errors = []; let calls = 0; let mode = "quota";
    let releaseDelayed;
    let markDelayed;
    const delayedStarted = new Promise((resolve) => { markDelayed = resolve; });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/analyze", async (route) => {
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "content-type": "application/json" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      calls++;
      const body = route.request().postDataJSON();
      assert.equal(body.mimeType, "image/jpeg");
      assert.equal(Buffer.from(body.imageBase64, "base64")[0], 0xff);
      if (mode === "quota") return route.fulfill({ status: 429, headers, body: JSON.stringify({ code: "PROVIDER_QUOTA" }) });
      if (mode === "delay") {
        markDelayed();
        await new Promise((resolve) => { releaseDelayed = resolve; });
        await route.fulfill({ status: 200, headers, body: JSON.stringify(result) }).catch(() => undefined);
        return;
      }
      return route.fulfill({ status: 200, headers, body: JSON.stringify(result) });
    });
    await page.goto(process.env.PREVIEW_URL || "http://localhost:8082", { waitUntil: "networkidle", timeout: 120000 });
    await expect(page.getByRole("button", { name: "Home", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose a photo", exact: true }).click();
    await (await chooser).setFiles(path.resolve(__dirname, "../assets/meals/breakfast.jpg"));
    await expect(page.getByRole("button", { name: "Analyze meal", exact: true })).toBeVisible();
    assert.equal(calls, 0, "A photo must not be uploaded before the user chooses analysis");
    await page.getByRole("textbox", { name: "Meal name", exact: true }).fill("My reviewed meal");
    await page.getByRole("button", { name: "Analyze meal", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Couldn’t analyze this photo");
    await expect(page.getByRole("button", { name: "Save draft", exact: true })).toBeEnabled();
    mode = "success";
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Review meal", exact: true })).toBeVisible();
    await expect(page.getByText("My reviewed meal", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save meal", exact: true })).toHaveCount(0);
    assert.equal((await databaseMeals(page)).length, 0, "Analysis alone must not save or count a meal");
    await page.getByRole("button", { name: "Replace food Lentils", exact: true }).click();
    await page.getByRole("button", { name: "Use Lentils, boiled plain", exact: true }).click();
    await page.getByRole("button", { name: "Replace food", exact: true }).click();
    await expect(page.getByText("311 kcal", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Edit food Rice", exact: true }).click();
    await page.getByRole("textbox", { name: "Portion you ate", exact: true }).fill("0");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("between 1 and 2,000 g");
    await page.getByRole("textbox", { name: "Portion you ate", exact: true }).fill("200");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.getByText("376 kcal", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save meal", exact: true }).click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    await expect(page.getByText("376", { exact: true }).first()).toBeVisible();
    const stored = (await databaseMeals(page))[0];
    assert.equal(stored.nutritionStatus, "estimated");
    assert.equal(stored.analysis.catalogVersion, version);
    assert.equal(stored.items[0].nutritionBasis.source.fdcId, 168878);
    assert.equal(stored.items[0].quantity, 200);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("376", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    await page.getByRole("button", { name: "View My reviewed meal", exact: true }).click();
    await expect(page.getByText("Photo-assisted estimate · Reviewed portions and sourced food records.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close meal detail", exact: true }).click();

    // Save another photo without analysis, then analyze the existing record in place.
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();
    const nextChooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose a photo", exact: true }).click();
    await (await nextChooser).setFiles(path.resolve(__dirname, "../assets/meals/lunch.jpg"));
    await page.getByRole("textbox", { name: "Meal name", exact: true }).fill("Saved pending photo");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Saved in Nutri Buddy", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    const pending = (await databaseMeals(page)).find((meal) => meal.name === "Saved pending photo");
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    await page.getByRole("button", { name: "View Saved pending photo", exact: true }).click();
    await page.getByRole("button", { name: "Continue draft", exact: true }).click();
    await page.getByRole("button", { name: "Analyze meal", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Review meal", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Replace food Lentils", exact: true }).click();
    await page.getByRole("button", { name: "Use Lentils, boiled plain", exact: true }).click();
    await page.getByRole("button", { name: "Replace food", exact: true }).click();
    await page.getByRole("button", { name: "Save meal", exact: true }).click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    const saved = await databaseMeals(page);
    assert.equal(saved.length, 2, "Analyzing a saved photo must update its existing record");
    const updated = saved.find((meal) => meal.id === pending.id);
    assert.equal(updated.localDate, pending.localDate);
    assert.equal(updated.loggedAt, pending.loggedAt);
    assert.equal(updated.name, pending.name);
    assert.equal(updated.nutritionStatus, "estimated");
    assert.equal(updated.calories, 311);
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    await expect(page.getByRole("button", { name: "Home", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();
    const canceledChooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose a photo", exact: true }).click();
    await (await canceledChooser).setFiles(path.resolve(__dirname, "../assets/meals/breakfast.jpg"));
    await page.getByRole("textbox", { name: "Meal name", exact: true }).fill("Canceled analysis photo");
    mode = "delay";
    await page.getByRole("button", { name: "Analyze meal", exact: true }).click();
    await delayedStarted;
    await expect(page.getByRole("heading", { name: "Analyzing your meal", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log manually", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Analyze meal", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Cancel analysis", exact: true }).click();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Saved in Nutri Buddy", { exact: true })).toBeVisible();
    releaseDelayed();
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    const canceled = (await databaseMeals(page)).find((meal) => meal.name === "Canceled analysis photo");
    assert.equal(canceled.nutritionStatus, "pending");
    assert.equal(canceled.analysis, undefined);
    await expect(page.getByText("687", { exact: true }).first()).toBeVisible();
    assert.deepEqual(errors, []);
    console.log("PASS: explicit photo upload, JPEG preparation, quota retry, food matching, portion validation, sourced calculations, confirmation-only totals, persistence, updating saved photos without duplicates, and canceling late analysis safely.");
  } finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
