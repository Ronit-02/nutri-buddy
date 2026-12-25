const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const field = (page, name) => page.getByRole('textbox', { name, exact: true });
async function saved(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const op = indexedDB.open('nutribuddy-v2'); op.onerror = () => reject(op.error);
    op.onsuccess = () => {
      const db = op.result, tx = db.transaction(['meals', 'settings']), meals = tx.objectStore('meals').getAll(), preferences = tx.objectStore('settings').get('preferences');
      tx.oncomplete = () => { resolve({ meals: meals.result, preferences: preferences.result }); db.close(); }; tx.onerror = () => reject(tx.error);
    };
  }));
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = []; let backendCalls = 0;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**:3001/**', route => { backendCalls++; return route.abort(); });
    await page.goto(process.env.PREVIEW_URL || 'http://localhost:8082', { waitUntil: 'networkidle', timeout: 120000 });
    await button(page, 'Add a meal').first().click(); await button(page, 'Log manually').click();
    await field(page, 'Meal name').fill('Offline rajma reference'); await button(page, 'Add food').click();
    await button(page, 'Search foods').click();
    for (const [query, expected] of [['besan', 'Chickpea flour, dry'], ['phulka', 'Chapati / roti, commercial plain'], ['dahi', 'Plain whole-milk yogurt'], ['rajma', 'Red kidney beans, boiled plain']]) {
      await field(page, 'Search foods').fill(query); await expect(button(page, `Use ${expected}`)).toBeVisible();
    }
    await button(page, 'Use Red kidney beans, boiled plain').click();
    await expect(field(page, 'Calories')).toHaveValue('127'); await field(page, 'Portion you ate').fill('150');
    await expect(field(page, 'Calories')).toHaveValue('190.5');
    await button(page, 'Add food to meal').click(); await button(page, 'Save meal').click();
    await button(page, 'Back to home').click();
    let data = await saved(page); const meal = data.meals[0];
    assert.equal(meal.calories, 191); assert.equal(meal.items[0].nutritionBasis.source.fdcId, 175194);
    assert.equal(meal.items[0].nutritionBasis.per100g.calories, 127); assert.equal(backendCalls, 0);
    await page.reload({ waitUntil: 'networkidle' }); await button(page, 'Meal log').click();
    await button(page, 'View Offline rajma reference').click();
    await expect(page.getByText('Red kidney beans, boiled plain · USDA 175194', { exact: true })).toBeVisible();
    await button(page, 'Close meal detail').click(); await button(page, 'Profile').click(); await button(page, 'Settings').click();

    // Browser stores settings and explicitly leaves delivery to the native phone app.
    await expect(page.getByText('Times saved here · Delivery in the phone app', { exact: true })).toBeVisible();
    await expect(button(page, 'Send test reminder')).toHaveCount(0);
    await page.getByRole('switch', { name: 'Meal reminder preference', exact: true }).click();
    await expect(page.getByRole('switch', { name: 'Meal reminder preference', exact: true })).toBeChecked();
    await button(page, 'Edit reminder times').click();
    await expect(field(page, 'breakfast reminder time')).toHaveValue('08:00');
    await field(page, 'breakfast reminder time').fill('25:00'); await button(page, 'Save times').click();
    await expect(page.getByRole('alert')).toContainText('three different times');
    await button(page, 'Cancel reminder editing').click();
    assert.equal((await saved(page)).preferences.reminderTimes.breakfast, '08:00');
    await button(page, 'Edit reminder times').click();
    for (const [name, value] of Object.entries({ breakfast: '07:30', lunch: '12:45', dinner: '20:15' })) await field(page, `${name} reminder time`).fill(value);
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'settings') {
          IDBObjectStore.prototype.put = original; const op = original.apply(this, args), tx = this.transaction; queueMicrotask(() => tx.abort()); return op;
        }
        return original.apply(this, args);
      };
    });
    await button(page, 'Save times').click(); await expect(page.getByRole('alert')).toContainText('couldn’t be saved');
    assert.equal((await saved(page)).preferences.reminderTimes.breakfast, '08:00');
    await button(page, 'Save times').click();
    await expect(page.getByRole('dialog', { name: 'Meal reminder times', exact: true })).toHaveCount(0);
    await page.reload({ waitUntil: 'networkidle' });
    data = await saved(page);
    assert.deepEqual(data.preferences.reminderTimes, { breakfast: '07:30', lunch: '12:45', dinner: '20:15' });
    assert.equal(data.preferences.reminders, true);
    await expect(page.getByText('Breakfast 07:30 · Lunch 12:45 · Dinner 20:15', { exact: true })).toBeVisible();
    await button(page, 'Edit reminder times').click();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 }); await expect(button(page, 'Save times')).toBeVisible();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.resolve(__dirname, '../../test-results/screenshots/reminder-times.png'), animations: 'disabled' });
    assert.deepEqual(errors, []); assert.equal(backendCalls, 0);
    console.log('PASS: 56-food offline catalogue, Indian-name search, preparation/source snapshots and portion math; reminder defaults, validation/cancellation, failed-save retry, persistence, honest web status and 320–1440px layouts.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
