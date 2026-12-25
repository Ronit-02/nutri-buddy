// Browser checks for the mealtime greeting, the Add a meal sheet, saved meals,
// the simplified meal log and the development sample data. Needs the v2 web server on port 8082.
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const b = (p, n) => p.getByRole('button', { name: n, exact: true });
// Goals & Home opens on its sections; nutrients sit under Nutrition goals. Open it first unless a nutrient row is already showing.
const editTarget = async (p, name) => { const goals = b(p, 'Nutrition goals'), row = b(p, 'Edit ' + name + ' target'); await goals.or(row).first().waitFor(); if (await goals.isVisible()) await goals.click(); await row.click(); };
const URL = process.env.PREVIEW_URL || 'http://localhost:8082';
const at = clock => new Date(`2026-12-24T${clock}:00`);

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    // Reduced motion keeps entrance animations from waiting on the fixed clock.
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(20000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.clock.setFixedTime(at('19:40'));
    await p.goto(URL, { waitUntil: 'networkidle', timeout: 120000 });

    // Empty diary: greeting only, no prompt while the first-use card is showing.
    // The greeting is Home's title; the line below it carries the date.
    await expect(p.getByRole('heading', { name: 'Good evening', exact: true })).toBeVisible();
    await expect(p.getByTestId('greeting')).toContainText('Thursday 24 December');
    await expect(b(p, 'Log dinner')).toHaveCount(0);

    // Sample data (development builds only).
    await b(p, 'Profile').click(); await b(p, 'Settings').click(); await b(p, 'Load sample data').click();
    await expect(p.getByText(/sample meals added/)).toBeVisible();

    // 19:40 is inside the dinner window and today's sample dinner is not logged.
    await b(p, 'Home').click();
    await b(p, 'Log dinner').click();
    await expect(p.getByRole('heading', { name: 'Add dinner', exact: true })).toBeVisible();
    // One search field; camera, gallery and manual entry; Recent (usual dinners, then latest) and Saved tabs.
    for (const name of ['Search foods and meals', 'Take a photo', 'Choose a photo', 'Enter manually']) await expect(b(p, name)).toBeVisible();
    await expect(p.getByRole('tab', { name: 'Recent meals' })).toHaveAttribute('aria-selected', 'true');
    const quick = p.getByRole('button', { name: /^Log .* again$/ });
    assert.ok(await quick.count() >= 1 && await quick.count() <= 5, 'one to five recent meals');
    await expect(b(p, 'Log Salmon, sweet potato & spinach again')).toContainText('Usual dinner · 6 times');
    await p.getByRole('tab', { name: 'Saved meals' }).click();
    assert.equal(await quick.first().getAttribute('aria-label'), 'Log Eggs on toast again', 'saved meals are listed');
    await expect(quick.first()).toContainText('Saved');
    await p.getByRole('tab', { name: 'Recent meals' }).click();
    const names = await quick.evaluateAll(items => items.map(item => item.getAttribute('aria-label').toLowerCase()));
    assert.equal(new Set(names).size, names.length, 'each meal appears once');

    // A card opens the check-and-save step as dinner, dated today.
    await b(p, 'Log Salmon, sweet potato & spinach again').click();
    await expect(p.getByRole('heading', { name: 'Meal details', exact: true })).toBeVisible();
    await expect(p.getByRole('textbox', { name: 'Meal name', exact: true })).toHaveValue('Salmon, sweet potato & spinach');
    await p.reload({ waitUntil: 'networkidle' });

    // Meal log: only logged meal types, one line per meal, no empty slots.
    await b(p, 'Meal log').click();
    const list = p.getByTestId('meal-list');
    await expect(list.getByRole('heading', { name: 'Breakfast', exact: true })).toBeVisible();
    await expect(list.getByRole('heading', { name: 'Dinner', exact: true })).toHaveCount(0);
    await expect(list.getByText('Not logged')).toHaveCount(0);
    await expect(b(p, 'View Chicken rice bowl')).toContainText('536 kcal');
    // No future diary days; the summary shows energy against its target; meal types use one label.
    await expect(b(p, 'Next diary day')).toBeDisabled();
    await expect(p.getByTestId('diary-summary')).toContainText('/ 2,400 kcal');
    await expect(list.getByRole('heading', { name: 'Snack', exact: true })).toBeVisible();
    await b(p, 'Previous diary day').click(); await expect(b(p, 'Next diary day')).toBeEnabled(); await b(p, 'Next diary day').click();

    // Saving from meal details adds the meal to the Saved tab; removing takes it away.
    await b(p, 'View Chicken rice bowl').click(); await b(p, 'Add to saved meals').click();
    await expect(b(p, 'Remove from saved meals')).toBeVisible();
    await p.keyboard.press('Escape'); await b(p, 'Add a meal').click(); await p.getByRole('tab', { name: 'Saved meals' }).click();
    await expect(b(p, 'Log Chicken rice bowl again')).toContainText('Saved');
    await b(p, 'Close add meal menu').click();

    // Nutrients sit in three columns; Progress averages show their target; today waits until it ends.
    await b(p, 'Home').click();
    await expect(p.getByTestId('overview-nutrients')).toContainText('Carbs'); await expect(p.getByTestId('nutrient-carbs')).toContainText(' g');
    // Trackers: water by tapping glasses (the last full one empties), weight typed, and Edit chooses which appear.
    // One glass at a time: + adds, − takes it back.
    const water = p.getByTestId('water-card'), before = await water.textContent();
    await b(p, 'Add a glass of water').click(); await expect(water).not.toHaveText(before);
    await b(p, 'Remove a glass of water').click(); await expect(water).toHaveText(before);
    await b(p, 'Log weight').click(); await p.getByRole('textbox', { name: 'Weight', exact: true }).fill('72.4'); await b(p, 'Save weight').click();
    await expect(p.getByTestId('weight-card')).toContainText('72.4'); await expect(b(p, 'Edit weight')).toBeVisible();
    await expect(p.getByTestId('fruit-card')).toHaveCount(0); await expect(p.getByTestId('coffee-card')).toHaveCount(0);
    await b(p, 'Edit goals and Home').click(); await b(p, 'Trackers').click(); await p.getByRole('switch', { name: 'Show sleep', exact: true }).click(); await b(p, 'Save changes').click();
    await expect(p.getByTestId('sleep-card')).toHaveCount(0);
    await p.reload({ waitUntil: 'networkidle' });
    await expect(p.getByTestId('weight-card')).toContainText('72.4'); await expect(p.getByTestId('sleep-card')).toHaveCount(0);
    await b(p, 'Progress').click();
    await expect(p.getByTestId('average-calories')).toContainText('of 2,400');
    await expect(p.getByTestId('period-coverage')).toContainText('days logged');
    await b(p, 'About these averages').click(); await expect(p.getByText(/Today counts once it ends\./)).toBeVisible();
    // Settings has no duplicate reminder button in its header and no separate main-goal card.
    await b(p, 'Profile').click(); await b(p, 'Settings').click();
    await expect(b(p, 'Your main goal')).toHaveCount(0);
    await expect(b(p, 'Goals & Home')).toContainText('Protein 140 g');
    for (const gone of ['Daily targets', 'Edit home', 'On-target days']) await expect(b(p, gone)).toHaveCount(0);
    await expect(p.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    // Daily targets shows what the macro targets add up to (140*4 + 300*4 + 70*9 = 2,390 kcal).
    await b(p, 'Goals & Home').click(); await b(p, 'Nutrition goals').click(); await expect(p.getByTestId('macro-hint')).toContainText('about 2,390 kcal');
    await expect(p.getByTestId('macro-hint')).toContainText('Close to your 2,400 kcal energy target');
    await editTarget(p, 'Protein'); await p.getByRole('textbox', { name: 'protein goal', exact: true }).fill('220');
    await expect(p.getByTestId('macro-hint')).toContainText('That is 310 kcal more than your 2,400 kcal energy target');
    await b(p, 'Close').click().catch(() => p.keyboard.press('Escape')); await b(p, 'Discard changes').click().catch(() => {});
    // Future days on the Home week strip cannot be opened.
    await b(p, 'Home').click();
    await expect(p.getByRole('button', { name: '25 December 2026', exact: true })).toBeDisabled();
    // Outside the dinner window, or once lunch is logged, there is no prompt.
    await p.clock.setFixedTime(at('13:10')); await p.goto(URL, { waitUntil: 'networkidle' });
    await expect(p.getByRole('heading', { name: 'Good afternoon', exact: true })).toBeVisible();
    await expect(b(p, 'Log lunch')).toHaveCount(0);
    await p.clock.setFixedTime(at('23:30')); await p.goto(URL, { waitUntil: 'networkidle' });
    await expect(p.getByRole('button', { name: /^Log (breakfast|lunch|dinner)$/ })).toHaveCount(0);

    // Removing sample data deletes only sample meals and their saved entries.
    await b(p, 'Profile').click(); await b(p, 'Settings').click(); await b(p, 'Remove sample data').click();
    await expect(p.getByText(/sample meals removed/)).toBeVisible();
    await b(p, 'Meal log').click(); await expect(p.getByText('No meals logged')).toBeVisible();

    assert.deepEqual(errors, []);
    console.log('PASS: greeting title and prompt windows; Add a meal search, camera, gallery and manual entry, Recent and Saved tabs (max five recent, no duplicates); reuse opens dinner review; saved-meal toggle; meal log shows only logged types without empty slots; trackers save and can be switched off; sample data load/remove; no browser errors.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
