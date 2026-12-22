const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const { foods: catalog, version } = require('../../backend/data/foods.json');
const response = { analysis: { provider:'gemini', model:'review-test', analyzedAt:new Date().toISOString(), catalogVersion:version,
  mealName:'Sandwich and rice', notes:'Review the portions.', items:[
    {name:'Peanut butter sandwich',foodId:null,grams:150,notes:'Choose a match or enter the nutrition.'},
    {name:'Rice',foodId:'cooked_white_rice',grams:100,notes:'Confirm cooked weight.'},
  ] }, catalog };
async function records(page){return page.evaluate(()=>new Promise((resolve,reject)=>{
  const op=indexedDB.open('nutribuddy',1);op.onerror=()=>reject(op.error);op.onsuccess=()=>{
    const db=op.result,req=db.transaction('meals').objectStore('meals').getAll();
    req.onsuccess=()=>{resolve(req.result);db.close();};req.onerror=()=>{reject(req.error);db.close();};
  };
}));}
async function photo(page,name){
  await page.getByRole('button',{name:'Add a meal',exact:true}).first().click();
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Choose photo',exact:true}).click();
  await(await chooser).setFiles(path.resolve(__dirname,'../assets/meals/breakfast.jpg'));
  await page.getByRole('textbox',{name:'Meal name',exact:true}).fill(name);
}
async function screenshot(page,name){await page.screenshot({path:path.resolve(__dirname,`../../test-results/screenshots/implemented-${name}.png`)});}
async function values(page,fields){for(const [name,value] of Object.entries(fields))await page.getByRole('textbox',{name,exact:true}).fill(value);}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[];let calls=0,fail=false;
    page.on('pageerror',error=>errors.push(error.message));
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','content-type':'application/json'};
    await page.route('**:3001/analyze',route=>{
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
      calls++;return route.fulfill({status:fail?503:200,headers,body:JSON.stringify(fail?{code:'PROVIDER_BUSY'}:response)});
    });
    await page.route('**:3001/foods',route=>route.fulfill({status:fail?503:200,headers,body:JSON.stringify({catalog})}));
    await page.goto(process.env.PREVIEW_URL||'http://localhost:8081',{waitUntil:'networkidle',timeout:120000});
    await expect(page.getByText('Daily overview',{exact:true})).toBeVisible();
    await photo(page,'Review layout meal');
    await page.getByRole('button',{name:'Analyze meal',exact:true}).click();
    await expect(page.getByText('Needs nutrition',{exact:true})).toBeVisible();
    await expect(page.getByText('Food library',{exact:true})).toBeVisible();
    await expect(page.getByRole('img',{name:'Meal photo for Peanut butter sandwich',exact:true})).toBeVisible();
    await screenshot(page,'review');
    await page.getByRole('button',{name:'Replace food Peanut butter sandwich',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Replace food',exact:true})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Review meal',exact:true})).toHaveCount(0);
    await expect(page.getByRole('img',{name:'Example food photo for White rice, cooked',exact:true})).toBeVisible();
    await screenshot(page,'food-picker');
    await page.getByRole('textbox',{name:'Search foods',exact:true}).fill('unknown filling sandwich');
    await expect(page.getByText('No matching food yet',{exact:true})).toBeVisible();
    await page.getByRole('tab',{name:'My meals',exact:true}).click();
    await expect(page.getByText('Your meals will appear here',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Back from replace food',exact:true}).click();
    await page.getByRole('button',{name:'Edit calories for Peanut butter sandwich, not added',exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Calories',exact:true})).toBeFocused();
    await expect(page.getByRole('textbox',{name:'Calories',exact:true})).toHaveValue('');
    await screenshot(page,'food-editor');
    await values(page,{Calories:'250'});
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await expect(page.getByRole('button',{name:'Finish nutrition',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Save draft',exact:true}).click();
    await expect(page.getByText('Saved in Nutri Buddy',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Back to overview',exact:true}).click();
    const before=(await records(page))[0];
    assert.equal(before.reviewDraft.rows[0].manual.calories,'250');
    assert.equal(before.reviewDraft.rows[0].manual.servingGrams,'150');
    assert.equal(before.nutritionStatus,'pending');
    await page.reload({waitUntil:'networkidle'});
    await page.getByRole("button", { name: "Diary", exact: true }).click();
    await page.getByRole('button',{name:'View Review layout meal',exact:true}).click();
    await page.getByRole('button',{name:'Continue draft',exact:true}).click();
    await page.getByRole('button',{name:'Edit food Peanut butter sandwich',exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Calories',exact:true})).toHaveValue('250');
    await expect(page.getByRole('textbox',{name:'Protein',exact:true})).toHaveValue('');
    assert.equal(calls,1,'Resuming a saved draft must not upload a photo');
    await page.getByRole('button',{name:'Per 100 g',exact:true}).click();
    assert.ok(Math.abs(Number(await page.getByRole('textbox',{name:'Calories',exact:true}).inputValue())-250/1.5)<0.00001);
    await values(page,{Calories:'200',Protein:'6',Carbs:'20',Fat:'5'});
    await page.getByRole('button',{name:'This portion',exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Calories',exact:true})).toHaveValue('300');
    await values(page,{'Portion you ate':'75'});
    await expect(page.getByRole('textbox',{name:'Calories',exact:true})).toHaveValue('150');
    await page.getByRole('button',{name:'Notes & source',exact:true}).click();
    await values(page,{'Source or notes':'Package label'});
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await page.getByRole('button',{name:'Save meal',exact:true}).click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    const mixed=(await records(page))[0];
    assert.equal(mixed.id,before.id);assert.equal(mixed.loggedAt,before.loggedAt);
    assert.equal(mixed.calories,280);assert.equal(mixed.nutritionStatus,'estimated');
    assert.equal(mixed.fiberCoverage,'partial');assert.equal(mixed.reviewDraft,undefined);
    assert.equal(mixed.items[0].manualNutrition.basisGrams,75);
    assert.equal(mixed.items[0].manualNutrition.sourceNote,'Package label');
    assert.equal('fiber' in mixed.items[0],false);
    await page.getByRole('button',{name:'Back to overview',exact:true}).click();
    // Reuse a historical food and its actual saved photo, without mutating the old record.
    await photo(page,'Reused lunch');
    await page.getByRole('button',{name:'Analyze meal',exact:true}).click();
    await page.getByRole('button',{name:'Replace food Peanut butter sandwich',exact:true}).click();
    await page.getByRole('tab',{name:'My meals',exact:true}).click();
    await page.getByRole('textbox',{name:'Search your meals',exact:true}).fill('Review layout');
    await expect(page.getByRole('img',{name:'Previous meal photo for Review layout meal',exact:true})).toBeVisible();
    await screenshot(page,'my-meals');
    await page.getByRole('button',{name:'Use Peanut butter sandwich from Review layout meal',exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Portion you ate',exact:true})).toHaveValue('150');
    await expect(page.getByRole('textbox',{name:'Calories',exact:true})).toHaveValue('300');
    await page.getByRole('button',{name:'Replace food',exact:true}).click();
    await page.getByRole('button',{name:'Add food',exact:true}).click();
    await page.getByRole('button',{name:'Use Banana',exact:true}).click();
    await page.getByRole('button',{name:'Add food to meal',exact:true}).click();
    await page.getByRole('button',{name:'Edit food Banana',exact:true}).click();
    await page.getByRole('button',{name:'Remove food',exact:true}).click();
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await page.getByRole('button',{name:'Edit food Banana',exact:true}).click();
    await page.getByRole('button',{name:'Remove food',exact:true}).click();
    await page.getByRole('button',{name:'Edit food Peanut butter sandwich',exact:true}).click();
    await values(page,{Calories:'999'});
    await page.getByRole('button',{name:'Back from edit food',exact:true}).click();
    await page.getByRole('button',{name:'Save meal',exact:true}).click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    const saved=await records(page),reused=saved.find(meal=>meal.name==='Reused lunch');
    assert.equal(reused.calories,430);assert.equal(reused.items[0].reusedFrom.mealId,mixed.id);
    assert.deepEqual(saved.find(meal=>meal.id===mixed.id),mixed,'Reusing a food must not alter history');
    await page.getByRole('button',{name:'Back to overview',exact:true}).click();
    // An offline library and failed model still allow a complete manual meal.
    fail=true;await photo(page,'Manual fallback meal');
    await page.getByRole('button',{name:'Analyze meal',exact:true}).click();
    await expect(page.getByRole('alert')).toContainText('Couldn’t analyze this photo');
    await screenshot(page,'analysis-failed');
    await page.getByRole('button',{name:'Log manually',exact:true}).click();
    await page.getByRole('button',{name:'Search foods',exact:true}).click();
    await expect(page.getByRole('button',{name:'Use White rice, cooked',exact:true})).toBeVisible();
    await page.getByRole('tab',{name:'My meals',exact:true}).click();
    await expect(page.getByRole('button',{name:'Use Peanut butter sandwich from Review layout meal',exact:true})).toBeVisible();
    await page.getByRole('textbox',{name:'Search your meals',exact:true}).fill('Smoothie');
    await page.getByRole('button',{name:'Add ingredients',exact:true}).click();
    await values(page,{'Portion you ate':'200',Calories:'100',Protein:'4',Carbs:'16',Fat:'2'});
    await page.getByRole('button',{name:'Add food to meal',exact:true}).click();
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.getByRole('button',{name:'Edit food Smoothie',exact:true}).click();
      const inputs=await page.getByRole('textbox').all();
      for(const input of inputs){const bounds=await input.evaluate(e=>({font:parseFloat(getComputedStyle(e).fontSize),left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));assert.ok(bounds.font>=16);assert.ok(bounds.left>=0&&bounds.right<=width+1);}
      await page.getByRole('button',{name:'Back from edit food',exact:true}).click();
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Add food',exact:true}).click();
    await page.getByRole('button',{name:'Add ingredients',exact:true}).click();
    await values(page,{'Food name':'Water','Ingredient name':'Water','Portion you ate':'250',Calories:'0',Protein:'0',Carbs:'0',Fat:'0'});
    await page.getByRole('button',{name:'Add food to meal',exact:true}).click();
    await page.getByRole('button',{name:'Save meal',exact:true}).click();
    await expect(page.getByText("Meal saved", { exact: true }).last()).toBeVisible();
    const manual=(await records(page)).find(meal=>meal.name==='Manual fallback meal');
    assert.equal(manual.nutritionStatus,'manual');assert.equal(manual.analysis,undefined);
    assert.equal(manual.calories,100);assert.equal(manual.fiberCoverage,'unavailable');
    assert.equal(manual.items[1].calories,0);assert.equal(calls,3);assert.deepEqual(errors,[]);
    console.log('PASS: separate modal search, library templates, historical photos and independent reuse, shared editor, cancel/remove, portion conversion, explicit-zero versus missing, draft persistence, offline/manual fallback and 320–1440px layouts.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
