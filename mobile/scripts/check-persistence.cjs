const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium, expect } = require("@playwright/test");

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "nutribuddy-browser-"));
  const url = process.env.PREVIEW_URL || "http://localhost:8082";
  let context;
  const errors = [];
  async function open() {
    context = await chromium.launchPersistentContext(profile, {
      channel: "chrome", headless: true,
      viewport: { width: 390, height: 844 }, reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  }
  async function ready(page) {
    await page.goto(url, { waitUntil: "networkidle", timeout: 120000 });
    await expect(page.getByRole("button", { name: "Home", exact: true })).toBeVisible();
  }
  async function records(page) {
    return page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const op = indexedDB.open("nutribuddy-v2");
        op.onsuccess = () => resolve(op.result); op.onerror = () => reject(op.error);
      });
      const transaction = db.transaction(["meals", "photos"]);
      const [meals, photos] = await Promise.all(["meals", "photos"].map((name) => new Promise((resolve, reject) => {
        const op = transaction.objectStore(name).getAll();
        op.onsuccess = () => resolve(op.result); op.onerror = () => reject(op.error);
      })));
      db.close();
      return { meals, photos: photos.map((photo) => photo.size) };
    });
  }
  try {
    let page = await open();
    await ready(page);
    await expect(page.getByTestId("water-card")).toContainText("0 of 10 glasses");
    await expect(page.getByTestId("latest-meal")).toHaveCount(0);
    // Queue several taps while previous writes are still pending.
    const water = page.getByRole("button", { name: "Add a glass of water", exact: true });
    for (let index = 0; index < 3; index++) await water.click({ delay: 0 });
    await expect(page.getByTestId("water-card")).toContainText("7 more glasses to go");
    await page.getByRole("button", { name: "Profile", exact: true }).click(); await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Goals & Home", exact: true }).click();
    await page.getByRole("button", { name: "Edit Energy target", exact: true }).click();
    await page.getByRole("textbox", { name: "calories goal", exact: true }).fill("2500");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    // The new target shows on Profile under Daily goals.
    await page.getByRole("button", { name: "Back to profile", exact: true }).click();
    await expect(page.getByText("2,500 kcal", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const reminder = page.getByRole("switch", { name: "Meal reminder preference", exact: true });
    await reminder.click();
    await expect(reminder).toBeChecked();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose a photo", exact: true }).click();
    await (await chooser).setFiles(path.resolve(__dirname, "../assets/meals/breakfast.jpg"));
    await page.getByRole("textbox", { name: "Meal name", exact: true }).fill("Persistent photo");
    // Abort an actual write transaction; the review must stay open with a retry.
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === "meals") {
          IDBObjectStore.prototype.put = original;
          const operation = original.apply(this, args);
          const transaction = this.transaction;
          queueMicrotask(() => transaction.abort());
          return operation;
        }
        return original.apply(this, args);
      };
    });
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("couldn’t be saved");
    assert.equal((await records(page)).meals.length, 0);
    assert.equal((await records(page)).photos.length, 0);
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Saved in Nutri Buddy", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    const photoBytes = (await records(page)).photos[0];
    assert.ok(photoBytes > 0);
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();
    const nextPhoto = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose a photo", exact: true }).click();
    await (await nextPhoto).setFiles(path.resolve(__dirname, "../assets/meals/lunch.jpg"));
    await page.getByRole("textbox", { name: "Meal name", exact: true }).fill("Persistent meal");
    await page.getByRole("button", { name: "Log manually", exact: true }).click();
    for (const [name, value] of Object.entries({"Food name":"Lunch recipe", "Ingredient name":"Lunch", "Ingredient quantity":"150", "Ingredient calories":"855", "Ingredient protein":"20", "Ingredient carbs":"30", "Ingredient fat":"40", "Ingredient fiber":"4"})) await page.getByRole("textbox", { name, exact: true }).fill(value);
    await page.getByRole("button", { name: "Add food to meal", exact: true }).click();
    await page.getByRole("button", { name: "Save meal", exact: true }).click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    await page.waitForURL((value) => value.pathname === "/");
    await expect(page.getByText("855", { exact: true }).first()).toBeVisible();
    await context.close();

    page = await open();
    await ready(page);
    await expect(page.getByTestId("water-card")).toContainText("7 more glasses to go");
    await expect(page.getByRole("button", { name: "View Persistent meal", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "View Persistent photo", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    const photoMeal = page.getByRole("button", { name: "View Persistent photo", exact: true });
    await expect(photoMeal).toBeVisible();
    await expect(photoMeal).toContainText("Nutrition pending");
    await expect.poll(() => photoMeal.getByRole("img", { name: "Persistent photo", exact: true }).evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
    const restored = await records(page);
    assert.equal(restored.meals.length, 2);
    assert.equal(restored.photos[0], photoBytes);
    assert.equal(restored.meals.find((meal) => meal.name === "Persistent meal").items[0].quantity, 150);
    await page.getByRole("button", { name: "Profile", exact: true }).click(); await expect(page.getByText("2,500 kcal", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByRole("switch", { name: "Meal reminder preference", exact: true })).toBeChecked();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    // A read failure must not reset or overwrite the database.
    await page.waitForURL((value) => value.pathname === "/");
    await page.addInitScript(() => {
      const original = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function (...args) {
        if (this.name === "meals") {
          IDBObjectStore.prototype.getAll = original;
          throw new Error("Temporary read failure");
        }
        return original.apply(this, args);
      };
    });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("Couldn’t open your saved data", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Retry opening diary", exact: true }).click();
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    await expect(page.getByRole("button", { name: "View Persistent photo", exact: true })).toBeVisible();
    assert.equal((await records(page)).meals.length, 2);
    await page.getByRole("button", { name: "View Persistent photo", exact: true }).click();
    await page.getByRole("button", { name: "Remove meal", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Remove meal?", exact: true }).getByRole("button", { name: "Remove meal", exact: true }).click();
    await expect(page.getByRole("button", { name: "View Persistent photo", exact: true })).toHaveCount(0);
    assert.equal((await records(page)).photos.length, 1);
    // Move the clock to tomorrow and reload: yesterday's meal must remain in history.
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.waitForURL((value) => value.pathname === "/");
    const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(12, 0, 0, 0);
    await page.clock.install({ time: date });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Retry opening diary", exact: true }).click();
    await expect(page.getByTestId("water-card")).toContainText("0 of 10 glasses");
    await expect(page.getByRole("button", { name: "View Persistent meal", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    await page.getByRole("button", { name: "Previous diary day", exact: true }).click();
    await expect(page.getByRole("button", { name: "View Persistent meal", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "View Persistent meal", exact: true }).click();
    await page.getByRole("button", { name: "Remove meal", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Remove meal?", exact: true }).getByRole("button", { name: "Remove meal", exact: true }).click();
    await context.close();
    page = await open();
    await ready(page);
    assert.equal((await records(page)).meals.length, 0);
    assert.equal((await records(page)).photos.length, 0);
    assert.deepEqual(errors, []);
    console.log("PASS: full browser restart restores meals, photo bytes, portions, goals, hydration and preferences; failed writes/reads retry safely; date rollover preserves history; deleted records/photos stay deleted.");
  } finally {
    await context?.close();
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("nutribuddy-browser-"));
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
