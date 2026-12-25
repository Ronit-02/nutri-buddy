const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium, expect} = require('@playwright/test');
const button = (page, name) => page.getByRole('button', {name, exact:true});
const field = (page, name) => page.getByRole('textbox', {name, exact:true});
const dialog = (page, name, alert = false) => page.getByRole(alert ? 'alertdialog' : 'dialog', {name, exact:true});
async function meals(page) { return page.evaluate(() => new Promise((resolve,reject) => {
  const op=indexedDB.open('nutribuddy-v2'); op.onerror=()=>reject(op.error); op.onsuccess=()=>{const db=op.result,request=db.transaction('meals').objectStore('meals').getAll();request.onsuccess=()=>{resolve(request.result);db.close();};request.onerror=()=>reject(request.error);};
})); }
async function photo(page, name) {
  await button(page,'Add a meal').first().click(); const chooser=page.waitForEvent('filechooser');
  await button(page,'Choose a photo').click(); await (await chooser).setFiles(path.resolve(__dirname,'../assets/meals/breakfast.jpg'));
  await field(page,'Meal name').fill(name);
}
async function main() {
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.env.PREVIEW_URL || 'http://localhost:8082',{waitUntil:'networkidle',timeout:120000});
    // Goal editing is a separate task; cancel and invalid input cannot change saved targets.
    await button(page,'Profile').click(); await button(page,'Settings').click(); await button(page,'Edit goals').click();
    await expect(dialog(page,'Daily targets')).toBeVisible();
    await field(page,'calories goal').fill('2600'); await button(page,'Cancel goal editing').click();
    await expect(dialog(page,'Daily targets')).toHaveCount(0); await expect(button(page,'Edit goals')).toBeFocused();
    await expect(page.getByText('At least 2,400 kcal',{exact:true})).toBeVisible();
    await button(page,'Edit goals').click(); await field(page,'calories goal').fill('0'); await button(page,'Save goals').click();
    await expect(dialog(page,'Daily targets').getByRole('alert')).toContainText('positive');
    await page.keyboard.press('Escape'); await expect(dialog(page,'Daily targets')).toHaveCount(0);
    await button(page,'Edit goals').click(); await field(page,'calories goal').fill('2600'); await button(page,'Save goals').click();
    await expect(dialog(page,'Daily targets')).toHaveCount(0); await expect(page.getByText('At least 2,600 kcal',{exact:true})).toBeVisible();
    await button(page,'Home').click();
    // A reference picker overlays the editor instead of inserting another form section.
    await photo(page,'Dialog meal'); await button(page,'Log manually').click();
    await field(page,'Food name').fill('Peanut butter'); await field(page,'Ingredient name').fill('Peanut butter');
    await field(page,'Ingredient quantity').fill('30');
    for(const [name,value] of Object.entries({'Ingredient calories':'177','Ingredient protein':'7.5','Ingredient carbs':'6','Ingredient fat':'15','Ingredient fiber':'2.4'})) await field(page,name).fill(value);
    const reference=page.getByRole('button',{name:/^Ingredient nutrition reference,/});
    const before=await field(page,'Ingredient calories').boundingBox(); await reference.click();
    await expect(dialog(page,'Values for')).toBeVisible(); await expect(page.getByRole('radio',{name:'Ingredient values this amount',exact:true})).toBeFocused();
    assert.equal(await field(page,'Ingredient calories').count(),0,'The underlying editor must be inaccessible while the picker is open');
    await button(page,'Cancel nutrition reference').click(); await expect(reference).toBeFocused();
    assert.deepEqual(await field(page,'Ingredient calories').boundingBox(),before,'Opening a picker must not move fields');
    await reference.click(); await page.getByRole('radio',{name:'Ingredient values per 100 g',exact:true}).click();
    await expect(field(page,'Ingredient calories')).toHaveValue('590'); await expect(field(page,'Calories')).toHaveValue('177');
    await button(page,'Add food to meal').click(); await button(page,'Save draft').click();
    await expect(page.getByText('Saved in Nutri Buddy',{exact:true})).toBeVisible(); await button(page,'Back to home').click();
    const original=(await meals(page))[0];
    await page.getByRole("button", { name: "Meal log", exact: true }).click();
    await button(page,'View Dialog meal').click();
    // Destructive confirmation is separate, keyboard trapped, and safe to cancel.
    await button(page,'Remove meal').click(); const confirmation=dialog(page,'Remove meal?',true);
    await expect(confirmation).toBeVisible(); await expect(confirmation.getByRole('button',{name:'Cancel',exact:true})).toBeFocused();
    await expect(button(page,'Close meal detail')).toHaveCount(0,'Meal details must be inaccessible under the confirmation');
    for(let i=0;i<6;i++) { await page.keyboard.press('Tab'); assert.equal(await confirmation.evaluate(el=>el.contains(document.activeElement)),true); }
    for(let i=0;i<4;i++) { await page.keyboard.press('Shift+Tab'); assert.equal(await confirmation.evaluate(el=>el.contains(document.activeElement)),true); }
    await page.keyboard.press('Escape'); await expect(confirmation).toHaveCount(0); await expect(button(page,'Remove meal')).toBeFocused();
    assert.deepEqual((await meals(page))[0],original);
    await button(page,'Remove meal').click(); await confirmation.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal((await meals(page)).length,1);
    // Failed deletion stays in the dialog and leaves saved data intact for retry.
    await page.evaluate(()=>{const originalDelete=IDBObjectStore.prototype.delete;IDBObjectStore.prototype.delete=function(...args){if(this.name==='meals'){IDBObjectStore.prototype.delete=originalDelete;const request=originalDelete.apply(this,args);queueMicrotask(()=>this.transaction.abort());return request;}return originalDelete.apply(this,args);};});
    await button(page,'Remove meal').click(); await confirmation.getByRole('button',{name:'Remove meal',exact:true}).click();
    await expect(confirmation.getByRole('alert')).toContainText('couldn’t be removed'); assert.deepEqual((await meals(page))[0],original);
    await confirmation.getByRole('button',{name:'Cancel',exact:true}).click();
    // Phone and desktop confirmation layouts keep both actions reachable.
    for(const width of [320,390,768,1440]) {
      await page.setViewportSize({width,height:844}); await button(page,'Remove meal').click();
      const bounds=await confirmation.boundingBox(); assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1);
      await expect(confirmation.getByRole('button',{name:'Remove meal',exact:true})).toBeInViewport();
      await expect(confirmation.getByRole('button',{name:'Cancel',exact:true})).toBeInViewport();
      if(width===390)await page.screenshot({path:path.resolve(__dirname,'../../test-results/screenshots/dialog-remove-meal.png')});
      await confirmation.getByRole('button',{name:'Cancel',exact:true}).click();
    }
    await button(page,'Remove meal').click(); await confirmation.getByRole('button',{name:'Remove meal',exact:true}).click();
    await expect(button(page,'View Dialog meal')).toHaveCount(0); assert.equal((await meals(page)).length,0); assert.deepEqual(errors,[]);
    console.log('PASS: separate goal and reference dialogs; preserved layout/calculations; modal focus, keyboard trapping and restoration; deletion cancel/Escape, failed-delete retry/data retention, final removal and 320–1440px layouts.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
