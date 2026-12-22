const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(process.env.PREVIEW_URL || 'http://localhost:8081', { waitUntil: 'networkidle', timeout: 120000 });
    await expect(page.getByRole('heading', { name: 'Daily overview', exact: true })).toBeVisible();
    // Use isolated browser storage: a counted meal, pending draft, history, and above-goal water.
    await page.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open('nutribuddy', 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction(['meals', 'hydration'], 'readwrite');
        const local = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const today = local(new Date());
        const meal = { id: 'studio-current', name: 'Studio lunch', category: 'Lunch', time: '13:30', description: '', sampleImage: 'lunch', calories: 2643, protein: 156, carbs: 318, fat: 83, fiber: 31, fiberCoverage: 'complete', nutritionStatus: 'manual', localDate: today, loggedAt: new Date().toISOString() };
        tx.objectStore('meals').put(meal);
        tx.objectStore('meals').put({ ...meal, id: 'studio-pending', name: 'Pending studio photo', loggedAt: new Date(Date.now() - 60000).toISOString(), nutritionStatus: 'pending', fiberCoverage: 'unavailable', calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
        for (let offset = 1; offset <= 2; offset++) {
          const date = new Date(); date.setDate(date.getDate() - offset);
          tx.objectStore('meals').put({ ...meal, id: `studio-history-${offset}`, localDate: local(date), loggedAt: date.toISOString() });
        }
        tx.objectStore('hydration').put(9, today);
        tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
      };
    }));
    await page.reload({ waitUntil: 'networkidle' });
    const latest = page.getByTestId('latest-meal');
    await expect(latest).toHaveCount(0);
    await expect(page.getByTestId('logging-consistency')).toHaveCount(0);
    await expect(page.getByText('Tracking summary', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('logging-streak')).toHaveAttribute('aria-label', '3 day logging streak');
    await button(page, 'Open logging trends').click();
    await expect(page.getByRole('heading', { name: 'Nutrition trends', exact: true })).toBeVisible();
    await button(page, 'Overview').click();
    await expect(button(page, 'View Pending studio photo')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Filter / })).toHaveCount(0);
    await button(page, 'Diary').click();
    await expect(button(page, 'View Studio lunch')).toBeVisible();
    await expect(button(page, 'View Pending studio photo')).toBeVisible();
    await button(page, 'Filter Lunch').click();
    await expect(button(page, 'View Studio lunch')).toBeVisible();
    await button(page, 'Previous diary day').click();
    await expect(button(page, 'View Studio lunch')).toBeVisible();
    await button(page, 'Overview').click();
    // Display settings persist independently of meal data and survive failed writes.
    const displaySwitch = key => page.getByRole('switch', { name: `Show ${key} on overview`, exact: true });
    const choose = async (key, enabled) => {
      const control = displaySwitch(key);
      await expect(control).toBeEnabled();
      if (await control.isChecked() !== enabled) await control.click();
      if (enabled) await expect(control).toBeChecked(); else await expect(control).not.toBeChecked();
    };
    await button(page, 'Profile').click();
    for (const key of ['week & streak', 'daily energy', 'hydration']) await choose(key, false);
    await choose('latest meal', true);
    await button(page, 'Overview').click();
    await expect(page.getByTestId('logging-week')).toHaveCount(0);
    await expect(page.getByTestId('logging-streak')).toHaveCount(0);
    await expect(page.getByText('Daily energy', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('water-glass')).toHaveCount(0);
    await expect(page.getByTestId('overview-nutrients')).toBeVisible();
    await expect(latest.getByRole('button', { name: 'View Studio lunch', exact: true })).toBeVisible();
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('logging-week')).toHaveCount(0);
    await expect(page.getByTestId('water-glass')).toHaveCount(0);
    await expect(latest.getByRole('button', { name: 'View Studio lunch', exact: true })).toBeVisible();
    await button(page, 'Profile').click();
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'settings') {
          IDBObjectStore.prototype.put = original;
          const operation = original.apply(this, args), transaction = this.transaction;
          queueMicrotask(() => transaction.abort());
          return operation;
        }
        return original.apply(this, args);
      };
    });
    await displaySwitch('nutrients').click();
    await expect(page.getByText('Preferences couldn’t be saved. Please try again.', { exact: true })).toBeVisible();
    await expect(displaySwitch('nutrients')).toBeChecked();
    await button(page, 'Dismiss message').click();
    for (const key of ['week & streak', 'daily energy', 'nutrients', 'hydration']) await choose(key, true);
    await choose('latest meal', false);
    await button(page, 'Overview').click();
    await expect(page.getByText('Above calorie goal', { exact: true })).toBeVisible();
    for (const text of ['+16 g above', '+18 g above', '+13 g above', '+243 kcal']) await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(page.getByTestId('water-glass')).toHaveAttribute('aria-label', /2,250 ml.*250 ml above goal/);
    assert.equal(await page.locator('[id^="hydration-spill-"]').count(), 1);
    await expect(button(page, 'Review meals awaiting nutrition')).toBeVisible();
    await button(page, 'Remove a glass of water').click();
    await expect(page.getByText('8 of 8 glasses', { exact: true })).toBeVisible();
    assert.equal(await page.locator('[id^="hydration-spill-"]').count(), 0);
    await button(page, 'Add a glass').click();
    await expect(page.getByText('9 glasses logged', { exact: true })).toBeVisible();
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('9 glasses logged', { exact: true })).toBeVisible();
    await expect(page.getByText('Goal reached', { exact: true })).toBeVisible();
    for (const width of [320, 390, 768, 960, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [route, heading, mealAction] of [['Overview', 'Daily overview', true], [width >= 960 ? 'Food diary' : 'Diary', 'Food diary', true], [width >= 960 ? 'Trends' : 'Trends', 'Nutrition trends', false], ['Profile', 'Profile & goals', false]]) {
        await button(page, route).click();
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        assert.equal(await button(page, 'Profile').count(), 1);
        assert.equal(await button(page, 'Open profile').count(), 0);
        assert.equal(await button(page, 'Add a meal').count(), mealAction ? 1 : 0);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
        if (mealAction && width < 960) { const bounds = await button(page, 'Add a meal').boundingBox(); assert.equal(bounds.width, 140); assert.equal(bounds.height, 48); }
        if (width < 960) {
          const backdrop = page.getByTestId('navigation-backdrop');
          const shelf = await backdrop.boundingBox();
          const scroll = await page.getByTestId('page-scroll').boundingBox();
          assert.equal(shelf.y + shelf.height, 900);
          assert.ok(scroll.y + scroll.height <= shelf.y + 1, 'Scrolling content ends above the navigation base');
          assert.equal(await page.evaluate(() => document.elementFromPoint(2, innerHeight - 2)?.getAttribute('data-testid')), 'navigation-backdrop');
          await page.getByTestId('page-scroll').evaluate(node => { node.scrollTop = node.scrollHeight; });
          const footer = await page.getByText('Saved in this browser', { exact: true }).boundingBox();
          const clearance = mealAction ? (await button(page, 'Add a meal').boundingBox()).y : shelf.y;
          assert.ok(footer.y + footer.height < clearance, `Last content remains above the floating action and navigation: ${width}px ${route}, footer ${footer.y + footer.height}, clearance ${clearance}`);
        } else await expect(page.getByTestId('navigation-backdrop')).toHaveCount(0);
      }
      await button(page, 'Overview').click();
      if (width === 390 || width === 1440) await page.screenshot({ path: path.resolve(__dirname, `../../test-results/screenshots/studio-implemented-${width}.png`) });
      if (width === 390) {
        await page.getByTestId('water-glass').scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.resolve(__dirname, '../../test-results/screenshots/studio-refined-habits.png') });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, 'Add a meal').click();
    await expect(button(page, 'Choose photo')).toBeVisible();
    await expect(button(page, 'Take photo')).toBeVisible();
    assert.deepEqual(errors, []);
    console.log('PASS: compact week/streak header opens Trends; default Overview omits meal/summary cards; configurable sections persist and failed writes retain settings; Diary history, neutral surplus, hydration spill and reload, navigation, all routes at 320-1440; no browser errors.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
