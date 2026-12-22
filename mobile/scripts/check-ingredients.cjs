const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium,expect}=require('@playwright/test');
const fixture=require('../../backend/test/fixtures/ingredient-meal.json');
async function meals(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const op=indexedDB.open('nutribuddy',1);op.onerror=()=>reject(op.error);op.onsuccess=()=>{const db=op.result,req=db.transaction('meals').objectStore('meals').getAll();req.onsuccess=()=>{resolve(req.result);db.close();};req.onerror=()=>reject(req.error);};}));}
const field=(page,name)=>page.getByRole('textbox',{name,exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function addPhoto(page,name){await page.getByRole('button',{name:'Add a meal',exact:true}).first().click();const chooser=page.waitForEvent('filechooser');await button(page,'Choose photo').click();await(await chooser).setFiles(path.resolve(__dirname,'../assets/meals/breakfast.jpg'));await field(page,'Meal name').fill(name);}
async function shot(page,name){await page.screenshot({path:path.resolve(__dirname,`../../test-results/screenshots/ai-${name}.png`)});}
async function main(){
  const {validateAnalysis}=await import('../../backend/src/analysis.mjs');
  const analysis={...validateAnalysis(fixture),provider:'gemini',model:'ingredient-test',analyzedAt:'2026-12-17T10:00:00Z',catalogVersion:'test'};
  for(const item of analysis.items)Object.assign(item.recipe,{model:analysis.model,analyzedAt:analysis.analyzedAt,promptVersion:analysis.promptVersion});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[];let calls=0;page.on('pageerror',e=>errors.push(e.message));
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','content-type':'application/json'};
    await page.route('**:3001/analyze',route=>{if(route.request().method==='OPTIONS')return route.fulfill({status:204,headers});calls++;return route.fulfill({status:200,headers,body:JSON.stringify({analysis,catalog:[]})});});
    await page.route('**:3001/foods',route=>route.fulfill({status:200,headers,body:JSON.stringify({catalog:[]})}));
    await page.goto(process.env.PREVIEW_URL||'http://localhost:8081',{waitUntil:'networkidle',timeout:120000});
    await expect(page.getByText('Daily overview',{exact:true})).toBeVisible();
    await addPhoto(page,'Ingredient test meal');
    await expect(button(page,'Save draft')).toBeVisible();
    await expect(button(page,'Save meal')).toHaveCount(0);
    await button(page,'Analyze meal').click();
    await expect(page.getByText('AI estimate',{exact:true})).toBeVisible();
    await expect(page.getByText('722',{exact:true})).toBeVisible();
    await expect(button(page,'Save meal')).toBeVisible();
    await shot(page,'review');
    await button(page,'Edit food Peanut butter sandwich').click();
    await expect(field(page,'Calories')).toHaveValue('722');
    await expect(field(page,'Portion you ate')).toHaveValue('180');
    await shot(page,'dish-editor');
    await button(page,'Edit ingredient Peanut butter').click();
    await expect(field(page,'Ingredient quantity')).toHaveValue('80');
    await expect(field(page,'Ingredient calories')).toHaveCount(0);
    await button(page,'Edit nutrition for ingredient Peanut butter').click();
    await page.getByRole('button',{name:/^Ingredient nutrition reference,/}).click();
    await page.getByRole('radio',{name:'Ingredient values per 100 g',exact:true}).click();
    await expect(field(page,'Ingredient calories')).toHaveValue('590');
    await button(page,'Save changes').click();
    await expect(page.getByText('AI estimate',{exact:true})).toBeVisible();
    await button(page,'Edit food Peanut butter sandwich').click();
    await button(page,'Edit ingredient Peanut butter').click();
    await button(page,'Edit nutrition for ingredient Peanut butter').click();
    await expect(field(page,'Ingredient calories')).toHaveValue('472');
    await page.getByRole('button',{name:/^Ingredient nutrition reference,/}).click();
    await page.getByRole('radio',{name:'Ingredient values per gram',exact:true}).click();
    await expect(field(page,'Ingredient calories')).toHaveValue('5.9');
    await field(page,'Ingredient quantity').fill('40');
    await shot(page,'ingredient-editor');
    await expect(field(page,'Calories')).toHaveValue('486');
    await expect(field(page,'Portion you ate')).toHaveValue('140');
    await field(page,'Calories').fill('600');
    await expect(button(page,'Use ingredient totals')).toBeVisible();
    await field(page,'Ingredient quantity').fill('20');
    await expect(field(page,'Calories')).toHaveValue('600');
    await button(page,'Use ingredient totals').click();
    await expect(field(page,'Calories')).toHaveValue('368');
    await field(page,'Calories').fill('500');
    await button(page,'Save changes').click();
    await button(page,'Save draft').click();
    await expect(page.getByText('Saved in Nutri Buddy',{exact:true})).toBeVisible();
    await button(page,'Back to overview').click();
    const draft=(await meals(page))[0];
    assert.equal(draft.nutritionStatus,'pending');assert.equal(draft.reviewDraft.rows[0].manual.calories,'500');
    assert.equal(draft.reviewDraft.rows[0].recipe.ingredients[1].grams,20);
    assert.equal(calls,1);
    await page.reload({waitUntil:'networkidle'});
    await page.getByRole("button", { name: "Diary", exact: true }).click();
    await button(page,'View Ingredient test meal').click();
    await button(page,'Continue draft').click();
    await button(page,'Edit food Peanut butter sandwich').click();
    await expect(field(page,'Calories')).toHaveValue('500');
    await button(page,'Use ingredient totals').click();
    await expect(field(page,'Calories')).toHaveValue('368');
    // Add and remove a user ingredient; no network request or nutrient double counting.
    await button(page,'Add ingredient').click();
    await field(page,'Ingredient name').fill('Olive oil');
    await field(page,'Ingredient quantity').fill('5');
    await page.getByRole('button',{name:/^Ingredient nutrition reference,/}).click();
    await page.getByRole('radio',{name:'Ingredient values per gram',exact:true}).click();
    for(const [name,value]of Object.entries({'Ingredient calories':'8.84','Ingredient protein':'0','Ingredient carbs':'0','Ingredient fat':'1','Ingredient fiber':'0'}))await field(page,name).fill(value);
    await expect(field(page,'Calories')).toHaveValue('412.2');
    await button(page,'Remove ingredient Olive oil').click();
    await expect(field(page,'Calories')).toHaveValue('368');
    // Native-sized layouts must retain readable fields and visible footer actions.
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await button(page,'Edit ingredient Bread').click();
      for(const input of await page.getByRole('textbox').all()){
        const bounds=await input.evaluate(e=>({font:parseFloat(getComputedStyle(e).fontSize),left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));
        assert.ok(bounds.font>=16);assert.ok(bounds.left>=0&&bounds.right<=width+1);
      }
      await button(page,'Edit ingredient Bread').click();
    }
    await page.setViewportSize({width:390,height:844});
    await field(page,'Portion you ate').fill('100');
    assert.ok(Math.abs(Number(await field(page,'Calories').inputValue())-368*100/120)<0.00001);
    await button(page,'Save changes').click();
    await button(page,'Save meal').click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    const first=(await meals(page))[0];
    assert.equal(first.id,draft.id);assert.equal(first.loggedAt,draft.loggedAt);
    assert.equal(first.calories,307);assert.equal(first.nutritionStatus,'estimated');
    assert.equal(first.items[0].recipe.model,'ingredient-test');assert.equal(first.items[0].recipe.edited,true);
    assert.equal(first.items[0].manualNutrition,undefined);
    assert.equal(first.analysis.schemaVersion,2);
    await button(page,'Back to overview').click();
    // Reusing a model estimate retains AI provenance and never invokes Gemini again.
    await addPhoto(page,'Reused AI meal');
    await button(page,'Log manually').click();
    await button(page,'Search foods').click();
    await page.getByRole('tab',{name:'My meals',exact:true}).click();
    await button(page,'Use Peanut butter sandwich from Ingredient test meal').click();
    await button(page,'Add food to meal').click();
    await button(page,'Save meal').click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    const saved=await meals(page),reused=saved.find(meal=>meal.name==='Reused AI meal');
    assert.equal(reused.nutritionStatus,'estimated');assert.equal(reused.items[0].manualNutrition,undefined);
    assert.equal(reused.items[0].recipe.model,'ingredient-test');assert.equal(reused.items[0].reusedFrom.mealId,first.id);
    assert.deepEqual(saved.find(meal=>meal.id===first.id),first);assert.equal(calls,1);assert.deepEqual(errors,[]);
    console.log('PASS: full AI nutrition without catalogue match, per-gram ingredient math, individual edits, explicit overrides, add/remove ingredients, proportional scaling, draft restoration, snapshot persistence, AI-preserving reuse, and 320–1440px layouts.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
