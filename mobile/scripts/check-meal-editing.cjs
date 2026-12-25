const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const fixture = require('../../backend/test/fixtures/ingredient-meal.json');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const field = (page, name) => page.getByRole('textbox', { name, exact: true });


async function chooseDate(page, date) {
  await button(page, 'Choose meal date').click();
  const target = new Date(date + 'T12:00:00'), now = new Date();
  const months = (target.getFullYear() - now.getFullYear()) * 12 + target.getMonth() - now.getMonth();
  for(let i=0;i<Math.abs(months);i++) await button(page, months < 0 ? 'Previous month' : 'Next month').click();
  await button(page, date).click();
}
async function expectDate(page, date) {
  await button(page,'Choose meal date').click();
  await expect(button(page,date)).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Escape');
}
async function chooseTime(page,time) {
 await button(page,'Choose meal time').click();
 await button(page,'Hour '+Number(time.slice(0,2))).click();
 await button(page,'Minute '+Number(time.slice(3))).click();await button(page,'Set time').click();
}
async function addFood(page) {
 await button(page,'Add food').click();
 if(await button(page,'Enter nutrition manually').count())await button(page,'Enter nutrition manually').click();
}
async function finish(page) {
 await expect(page.getByRole('heading',{name:'Meal log',exact:true})).toBeVisible();
 await button(page,'Home').click();
}

async function records(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('nutribuddy-v2');
      open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error);
    });
    const tx = db.transaction(['meals', 'photos']);
    const read = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const [meals, photos] = await Promise.all([
      read(tx.objectStore('meals').getAll()), read(tx.objectStore('photos').getAll()),
    ]);
    db.close();
    const hashes = await Promise.all(photos.map(async photo =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await photo.arrayBuffer()))).map(value => value.toString(16).padStart(2, '0')).join('')));
    return { meals, hashes };
  });
}

async function failNextSave(page) {
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'meals') {
        IDBObjectStore.prototype.put = original;
        const operation = original.apply(this, args), tx = this.transaction;
        queueMicrotask(() => tx.abort()); return operation;
      }
      return original.apply(this, args);
    };
  });
}

async function main() {
  const { validateAnalysis } = await import('../../backend/src/analysis.mjs');
  const analysis = { ...validateAnalysis(fixture), provider: 'gemini', model: 'editing-test', analyzedAt: '2026-12-17T10:00:00Z', catalogVersion: 'test' };
  for (const item of analysis.items) Object.assign(item.recipe, { model: analysis.model, analyzedAt: analysis.analyzedAt, promptVersion: analysis.promptVersion });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    const errors = []; let calls = 0, analysisMode = 'busy';
    page.on('pageerror', error => errors.push(error.message));
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization', 'content-type': 'application/json' };
    await page.route('**/analyze', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      calls++;
      return route.fulfill({ status: analysisMode === 'busy' ? 503 : 200, headers,
        body: JSON.stringify(analysisMode === 'busy' ? { code: 'PROVIDER_BUSY' } : { analysis, catalog: [] }) });
    });
    await page.route('**/foods', route => route.fulfill({ status: 503, headers, body: '{}' }));
    const url = process.env.PREVIEW_URL || 'http://localhost:8082';
    await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
    await expect(page.getByRole('heading', { name: /^Good (morning|afternoon|evening)$/ })).toBeVisible();
    const dates = await page.evaluate(() => {
      const day = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const today = new Date(), yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      return { today: day(today), yesterday: day(yesterday) };
    });

    // Both the empty-state and floating diary actions honor the selected date.
    await button(page, 'Meal log').click(); await button(page, 'Previous diary day').click();
    await button(page, 'Add a meal').last().click(); await button(page, 'Search foods and meals').click(); await button(page, 'Edit meal details').click();
    await expectDate(page, dates.yesterday);
    await button(page, 'Back from meal details').click(); await button(page, 'Close add meal menu').click();
    await button(page, 'Home').click();

    // No camera, food service or provider is needed to log a meal.
    await button(page, 'Add a meal').first().click(); await button(page, 'Search foods and meals').click(); await button(page, 'Edit meal details').click();
    await field(page, 'Meal name').fill('Manual lunch');
    await chooseDate(page, dates.today);
    await addFood(page);
    await field(page, 'Food name').fill('Oat milk'); await field(page, 'Portion you ate').fill('200');
    for (const [name, value] of Object.entries({ Calories: '120', Protein: '4', Carbs: '16', Fat: '5' })) await field(page, name).fill(value);
    await button(page, 'Add food to meal').click();
    await failNextSave(page); await button(page, 'Save meal').click();
    await expect(page.getByRole('alert')).toContainText('couldn’t be saved');
    assert.deepEqual(await records(page), { meals: [], hashes: [] });
    await button(page, 'Save meal').click(); await expect(page.getByText('Meal saved.', { exact: true }).last()).toBeVisible();
    const original = await records(page);
    assert.equal(original.meals.length, 1); assert.equal(original.hashes.length, 0);
    assert.equal(original.meals[0].entryMethod, 'manual'); assert.equal(original.meals[0].fiberCoverage, 'unavailable');
    await finish(page); await button(page, 'Meal log').click();
    await button(page, 'View Manual lunch').click();
    await expect(page.getByText('Nutrition entered by you', { exact: true })).toBeVisible();
    await expect(page.getByText('Unavailable', { exact: true })).toBeVisible();
    await expect(page.getByText('0 g', { exact: true })).toHaveCount(0);

    // Cancelling after applying a food edit discards the whole meal-edit session.
    await button(page, 'Edit meal').click(); await field(page, 'Meal name').fill('Discard this name');
    await button(page, 'Review nutrition').click(); await button(page, 'Edit food Oat milk').click();
    await field(page, 'Portion you ate').fill('400'); await button(page, 'Save changes').click();
    await button(page, 'Cancel meal editing').click();
    assert.deepEqual(await records(page), original);

    // Moving an entry updates the existing ID and leaves the original date's totals.
    await button(page, 'View Manual lunch').click(); await button(page, 'Edit meal').click();
    await field(page, 'Meal name').fill('Earlier lunch'); await chooseDate(page, dates.yesterday);
    await chooseTime(page, '08:15'); await button(page, 'Meal category Breakfast').click();
    await button(page, 'Review nutrition').click(); await button(page, 'Edit food Oat milk').click();
    await field(page, 'Portion you ate').fill('400'); await button(page, 'Save changes').click();
    await failNextSave(page); await button(page, 'Save changes').click();
    await expect(page.getByRole('alert')).toContainText('couldn’t be saved');
    assert.deepEqual(await records(page), original);
    await button(page, 'Save changes').click(); await finish(page);
    let stored = await records(page), earlier = stored.meals[0];
    assert.equal(stored.meals.length, 1); assert.equal(earlier.id, original.meals[0].id);
    assert.equal(earlier.localDate, dates.yesterday); assert.equal(earlier.time24, '08:15');
    assert.equal(earlier.category, 'Breakfast'); assert.equal(earlier.calories, 240);
    await expect(page.getByTestId('nutrient-energy')).toHaveAttribute('aria-label', 'Energy: 0 kcal, At least 2,400 kcal');
    await page.reload({ waitUntil: 'networkidle' }); await button(page, 'Meal log').click();
    await expect(button(page, 'View Earlier lunch')).toHaveCount(0);
    await button(page, 'Previous diary day').click(); await button(page, 'View Earlier lunch').click();

    // Reusing a whole meal gets a new ID/date and independent portions.
    await button(page, 'Log meal again').click(); await field(page, 'Meal name').fill('Copied lunch');
    await expectDate(page, dates.today);
    await button(page, 'Review nutrition').click(); await button(page, 'Edit food Oat milk').click();
    await field(page, 'Portion you ate').fill('200'); await button(page, 'Save changes').click();
    await button(page, 'Save meal').click(); await finish(page);
    stored = await records(page);
    assert.equal(stored.meals.length, 2); assert.equal(stored.hashes.length, 0);
    assert.deepEqual(stored.meals.find(meal => meal.id === earlier.id), earlier);
    assert.equal(stored.meals.find(meal => meal.name === 'Copied lunch').calories, 120);
    assert.equal(calls, 0);

    // The original provider error is visible, and completed AI meals edit without uploading again.
    await button(page, 'Add a meal').first().click(); const chooser = page.waitForEvent('filechooser');
    await button(page, 'Choose a photo').click(); await (await chooser).setFiles(path.resolve(__dirname, '../assets/meals/breakfast.jpg'));
    // A chosen photo is analyzed straight away; the meal is named in Review.
    await expect(page.getByText('Gemini is busy or temporarily unavailable. Try again shortly, or add foods manually.', { exact: true })).toBeVisible();
    analysisMode = 'success'; await button(page, 'Try again').click();
    await field(page, 'Meal name').fill('Photo editing'); await button(page, 'Save meal').click(); await finish(page);
    const beforeAI = await records(page), ai = beforeAI.meals.find(meal => meal.name === 'Photo editing');
    await button(page, 'Meal log').click(); await button(page, 'View Photo editing').click(); await button(page, 'Edit meal').click();
    await button(page, 'Review nutrition').click(); await button(page, `Edit food ${ai.items[0].name}`).click();
    await expect(field(page, 'Calories')).toHaveValue(String(ai.calories));
    await field(page, 'Portion you ate').fill('90'); await button(page, 'Save changes').click();
    await button(page, 'Save changes').click(); await finish(page);
    stored = await records(page); const changedAI = stored.meals.find(meal => meal.id === ai.id);
    assert.equal(stored.meals.length, 3); assert.deepEqual(stored.hashes, beforeAI.hashes);
    assert.equal(changedAI.calories, 361); assert.equal(changedAI.items[0].recipe.model, 'editing-test');
    assert.equal(changedAI.items[0].entryOrigin, ai.items[0].entryOrigin);
    assert.equal(changedAI.items[0].reusedFrom, undefined); assert.equal(calls, 2);
    await page.reload({ waitUntil: 'networkidle' }); await button(page, 'Meal log').click();
    await button(page, 'View Photo editing').click(); await button(page, 'Log meal again').click();
    await field(page, 'Meal name').fill('Copied AI meal'); await button(page, 'Review nutrition').click();
    await button(page, 'Save meal').click(); await finish(page);
    stored = await records(page); const copiedAI = stored.meals.find(meal => meal.name === 'Copied AI meal');
    assert.equal(copiedAI.items[0].recipe.model, 'editing-test'); assert.equal(copiedAI.items[0].reusedFrom.mealId, ai.id);
    assert.equal(copiedAI.calories, changedAI.calories); assert.equal(stored.hashes.length, 2); assert.equal(calls, 2);
    assert.deepEqual(stored.meals.find(meal => meal.id === ai.id), changedAI);

    // Photo-free unfinished nutrition survives reopening and stays outside totals.
    await button(page, 'Add a meal').first().click(); await button(page, 'Search foods and meals').click(); await button(page, 'Edit meal details').click();
    await field(page, 'Meal name').fill('Unfinished manual'); await addFood(page);
    await field(page, 'Food name').fill('Pending soup'); await field(page, 'Calories').fill('200');
    // Closing keeps unfinished work as a draft; there is no separate Save draft action.
    await button(page, 'Add food to meal').click(); await expect(button(page, 'Save draft')).toHaveCount(0); await button(page, 'Close and keep draft').click();
    await finish(page); await page.reload({ waitUntil: 'networkidle' });
    await button(page, 'Meal log').click(); await button(page, 'View Unfinished manual').click();
    await button(page, 'Edit food Pending soup').click(); await expect(field(page, 'Calories')).toHaveValue('200');
    await expect(field(page, 'Protein')).toHaveValue('');
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(button(page, 'Save changes')).toBeVisible();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
      const rect = await button(page, 'Save changes').boundingBox();
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= 900);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.resolve(__dirname, '../../test-results/screenshots/manual-no-photo-editor.png'), animations: 'disabled' });
    assert.deepEqual(errors, []);
    console.log('PASS: photo-free manual logging/drafts, date/time validation, unknown fiber, cancellation, failed-save recovery, backdating without duplicates, independent whole-meal reuse, AI/source preservation, photo byte persistence and visible provider errors.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
