const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const button = (page, name) => page.getByRole('button', { name, exact: true });
// Goals & Home opens on its sections; nutrients sit under Nutrition goals. Open it first unless a nutrient row is already showing.
const editTarget = async (p, name) => { const goals = button(p, 'Nutrition goals'), row = button(p, 'Edit ' + name + ' target'); await goals.or(row).first().waitFor(); if (await goals.isVisible()) await goals.click(); await row.click(); };

async function settings(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('nutribuddy-v2');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { const db = open.result, read = db.transaction('settings').objectStore('settings').get('preferences'); read.onsuccess = () => { db.close(); resolve(read.result); }; read.onerror = () => reject(read.error); };
  }));
}
async function editor(page) { await button(page, 'Profile').click(); await button(page, 'Settings').click(); await button(page, 'Goals & Home').click(); await expect(page.getByRole('dialog', { name: 'Goals & Home', exact: true })).toBeVisible(); }
// Home's title is the greeting; the other tabs keep their names.
const title = (page, name) => page.getByRole('heading', { name: name === 'Home' ? /^Good (morning|afternoon|evening)$/ : name, exact: name !== 'Home' });
async function done(page) { await button(page, 'Save changes').click(); await expect(page.getByTestId('dashboard-editor')).toHaveCount(0); }

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(process.env.PREVIEW_URL || 'http://localhost:8082', { waitUntil: 'networkidle', timeout: 120000 });
    await expect(title(page, 'Home')).toBeVisible();
    assert.equal(await page.evaluate(async () => (await indexedDB.databases()).some(db => db.name === 'nutribuddy')), false, 'V2 never opens the original database');
    await expect(page.getByTestId('logging-streak')).toHaveCount(0);
    await expect(button(page, 'Add metric')).toHaveCount(0);
    // Water goes up one glass per tap.
    for (let i = 0; i < 5; i++) { await button(page, 'Add a glass of water').click(); await expect(page.getByTestId('water-card')).toContainText((9 - i) + (i === 8 ? ' more glass ' : ' more glasses')); }
    await expect(page.getByTestId('water-card')).toContainText('1 L');
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('water-card')).toContainText('1 L');
    await expect(page.getByTestId('logging-streak')).toHaveCount(0);

    // Showing a hidden metric is an editor draft until Save changes succeeds.
    const showFiber = async () => { await editTarget(page, 'Fiber'); await button(page, 'Fiber: Track only').click(); await button(page, 'Back to editing').click(); };
    await editor(page); await showFiber(); await button(page, 'Close Nutrition goals').click(); await button(page, 'Discard changes').click();
    await button(page, 'Home').click(); await expect(page.getByTestId('nutrient-fiber')).toHaveCount(0);
    await editor(page); await showFiber(); await done(page);
    await button(page, 'Home').click(); await expect(page.getByTestId('nutrient-fiber')).toHaveAttribute('aria-label', /not provided/);
    await expect(page.getByTestId('goal-progress-fiber')).toHaveCount(0);
    await page.reload({ waitUntil: 'networkidle' }); await expect(page.getByTestId('nutrient-fiber')).toBeVisible();

    // A failed settings transaction preserves the saved choices and the draft.
    const before = await settings(page);
    await editor(page); await editTarget(page, 'Energy'); await button(page, 'Energy: Track only').click(); await button(page, 'Back to editing').click();
    await page.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...args) { if (this.name === 'settings') { IDBObjectStore.prototype.put = put; const operation = put.apply(this, args), tx = this.transaction; queueMicrotask(() => tx.abort()); return operation; } return put.apply(this, args); }; });
    await button(page, 'Save changes').click(); await expect(page.getByRole('alert')).toContainText('still here');
    assert.deepEqual(await settings(page), before);
    await done(page); assert.equal((await settings(page)).nutrientModes.calories, 'track');

    // Real logged nutrition and configured rules determine the streak.
    await button(page, 'Goals & Home').click(); await editTarget(page, 'Protein');
    await page.getByRole('textbox', { name: 'protein goal', exact: true }).fill('120');
    await button(page, 'Save changes').click();
    await editor(page); await editTarget(page, 'Protein'); await button(page, 'Protein rule: In range').click();
    await page.getByRole('textbox', { name: 'Protein range percent', exact: true }).fill('5');
    await button(page, 'Back to editing').click(); await done(page);
    const dates = await page.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open('nutribuddy-v2'); open.onerror = () => reject(open.error);
      open.onsuccess = () => { const db = open.result, tx = db.transaction('meals', 'readwrite');
        const local = date => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
        const days = [];
        for (let i = 0; i < 3; i++) { const date = new Date(); date.setDate(date.getDate() - i); days.push(local(date)); tx.objectStore('meals').put({ id: 'v2-check-' + i, name: 'Logged lunch', category: 'Lunch', time: '13:30', entryMethod: 'manual', nutritionStatus: 'manual', description: '', calories: 600, protein: 120, carbs: 60, fat: 12, fiber: 0, fiberCoverage: 'unavailable', localDate: local(date), loggedAt: date.toISOString() }); }
        tx.objectStore('meals').put({ id: 'pending', name: 'Unfinished meal', category: 'Dinner', time: '19:30', entryMethod: 'manual', nutritionStatus: 'pending', description: '', calories: 9000, protein: 9000, carbs: 0, fat: 0, fiber: 0, localDate: days[0], loggedAt: new Date().toISOString() });
        tx.oncomplete = () => { db.close(); resolve(days); }; tx.onerror = () => reject(tx.error);
      };
    }));
    await page.reload({ waitUntil: 'networkidle' }); await button(page, 'Home').click();
    await expect(page.getByTestId('logging-streak')).toHaveAttribute('aria-label', '3 days logged in a row');
    await expect(page.getByText('Goal achieved', { exact: true })).toBeVisible();
    await expect(button(page, 'Review meals awaiting nutrition')).toBeVisible();
    await expect(page.getByTestId('nutrient-fiber')).toHaveAttribute('aria-label', /not provided/);
    await button(page, 'Progress').click(); await expect(page.getByTestId('period-average')).toHaveText('120 g');
    await expect(page.getByTestId('logged-streak')).toContainText('3 days'); await expect(page.getByTestId('on-target')).toContainText('3 of 7');
    // Calendar weeks: last week is empty unless the logged days started there (Monday or Tuesday runs).
    const weekStart = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    await button(page, 'Previous week').click(); if (dates.every(date => date >= weekStart)) await expect(page.getByTestId('period-average')).toContainText('—');
    await button(page, 'Next week').click(); await button(page, 'Month').click();
    assert.equal(dates.length, 3);
    const expected = '120';
    await expect(page.getByTestId('period-average')).toContainText(expected);
    await button(page, 'Week').click();

    await button(page, 'Meal log').click(); await expect(page.getByTestId('diary-summary')).toContainText('600');
    await button(page, 'Previous diary day').click(); await expect(page.getByTestId('diary-summary')).toContainText('600');
    await button(page, 'Choose date').click(); await button(page, 'Choose today').click();
    await expect(page.getByTestId('diary-summary')).toContainText('600');

    await button(page, 'Profile').click(); await button(page, 'Settings').click();
    const reminder = page.getByRole('switch', { name: 'Meal reminder preference', exact: true });
    await reminder.click(); await expect(reminder).toBeChecked();
    await page.reload({ waitUntil: 'networkidle' }); await expect(reminder).toBeChecked();
    for (const width of [320, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ['Home', 'Meal log', 'Progress', 'Profile']) {
        await button(page, name).click(); await expect(title(page, name)).toBeVisible();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, name + ' fits ' + width);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 }); await button(page, 'Home').click();
    await page.screenshot({ path: path.resolve(__dirname, '../../test-results/screenshots/v2-functional-home.png') });
    assert.deepEqual(errors, []);
    console.log('PASS: isolated v2 storage; exact water amounts and persistence; showing a hidden metric cancel/save and failed-save retry; real goal streaks and ranged targets; weekly/monthly averages exclude drafts; diary dates; reminder preference; 320-1440px navigation; no browser errors.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
