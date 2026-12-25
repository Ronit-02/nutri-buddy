const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("@playwright/test");

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(process.env.PREVIEW_URL || "http://localhost:8082", {
      waitUntil: "networkidle",
      timeout: 120000,
    });
    await page.getByText("2,400 kcal remaining", { exact: true }).waitFor({ timeout: 120000 });
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();

    // The browser version of the camera control requests the rear camera.
    const cameraOpening = page.waitForEvent("filechooser");
    await page
      .getByRole("button", { name: "Take a photo", exact: true })
      .click();
    const cameraChooser = await cameraOpening;
    assert.equal(
      await cameraChooser.element().getAttribute("capture"),
      "environment",
    );
    await cameraChooser.setFiles([]);
    await page
      .getByRole("button", { name: "Choose a photo", exact: true })
      .waitFor();
    assert.equal(
      await page.getByText("Meal photo", { exact: true }).count(),
      0,
      "Canceling must not create a photo draft",
    );

    const galleryOpening = page.waitForEvent("filechooser");
    await page
      .getByRole("button", { name: "Choose a photo", exact: true })
      .click();
    const galleryChooser = await galleryOpening;
    assert.equal(await galleryChooser.element().getAttribute("capture"), null);
    await galleryChooser.setFiles(
      path.resolve(__dirname, "../assets/meals/breakfast.jpg"),
    );
    await page.getByText("Meal photo", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Analyze meal", exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Meal name", exact: true })
        .inputValue(),
      "My meal",
    );
    assert.equal(
      await page.getByText("Whole wheat roti", { exact: true }).count(),
      0,
      "An uploaded image must not receive sample foods",
    );
    assert.equal(
      await page.getByText("SAMPLE ESTIMATE", { exact: true }).count(),
      0,
    );
    await page
      .getByRole("textbox", { name: "Meal name", exact: true })
      .fill("My dinner photo");
    await page
      .getByRole("button", { name: "Meal category Dinner", exact: true })
      .click();
    await page.screenshot({
      path: path.resolve(
        __dirname,
        "../../test-results/screenshots/real-photo-review.png",
      ),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await page
      .getByText("Saved in Nutri Buddy", { exact: true })
      .waitFor();
    const savedDraft = await page.evaluate(() => new Promise(resolve => {
      const op = indexedDB.open("nutribuddy-v2"); op.onsuccess = () => { const db = op.result; const request = db.transaction("meals").objectStore("meals").getAll(); request.onsuccess = () => { resolve(request.result); db.close(); }; };
    }));
    await page.getByRole("button", { name: "Continue editing", exact: true }).click();
    await page.getByRole("textbox", { name: "Meal name", exact: true }).fill("My dinner photo");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await page.getByText("Saved in Nutri Buddy", { exact: true }).waitFor();
    const resavedDraft = await page.evaluate(() => new Promise(resolve => {
      const op = indexedDB.open("nutribuddy-v2"); op.onsuccess = () => { const db = op.result; const request = db.transaction("meals").objectStore("meals").getAll(); request.onsuccess = () => { resolve(request.result); db.close(); }; };
    }));
    assert.equal(resavedDraft.length, 1, "Continuing and resaving must update the same draft");
    assert.equal(resavedDraft[0].id, savedDraft[0].id);
    assert.equal(resavedDraft[0].loggedAt, savedDraft[0].loggedAt);
    await page
      .getByRole("button", { name: "Back to home", exact: true })
      .click();
    await page.getByText("2,400 kcal remaining", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    const meal = page.getByRole("button", {
      name: "View My dinner photo",
      exact: true,
    });
    await meal.waitFor();
    assert.match(await meal.innerText(), /Nutrition pending/);
    assert.doesNotMatch(
      await meal.innerText(),
      /0g protein|0g carbs|0g fat|735/,
    );
    await meal.click();
    await page.getByText("Nutrition pending", { exact: true }).waitFor();
    assert.equal(
      await page
        .getByText("Sample meal · Illustrative nutrition for design review.", {
          exact: true,
        })
        .count(),
      0,
    );
    await page
      .getByRole("button", { name: "Remove meal", exact: true })
      .click();
    await page
      .getByRole("alertdialog", { name: "Remove meal?", exact: true }).getByRole("button", { name: "Remove meal", exact: true })
      .click();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await page.getByText("2,400 kcal remaining", { exact: true }).waitFor();

    // A new flow starts cleanly with only the approved camera/gallery choices.
    await page.getByRole("button", { name: "Add a meal", exact: true }).first().click();
    assert.equal(await page.getByText("SAMPLE MEALS", { exact: true }).count(), 0);
    await page.getByRole("button", { name: "Choose a photo", exact: true }).waitFor();
    await page.getByRole("button", { name: "Close add meal menu", exact: true }).click();
    assert.deepEqual(errors, []);
    console.log(
      "PASS: camera chooser, cancellation, gallery selection, photo preview, draft save, pending nutrition, unchanged totals, deletion, and clean compact entry.",
    );
    console.log(
      "Hardware camera and native permission prompts need a physical-device check in Expo Go.",
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
