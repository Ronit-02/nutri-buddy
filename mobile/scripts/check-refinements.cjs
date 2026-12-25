const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, expect} = require('@playwright/test');
const out = path.resolve(__dirname, '../../test-results/v2-refinements/final');
const b = (p,n) => p.getByRole('button',{name:n,exact:true});
// Goals & Home opens on its sections; nutrients sit under Nutrition goals. Open it first unless a nutrient row is already showing.
const editTarget = async (p, name) => { const goals = b(p, 'Nutrition goals'), row = b(p, 'Edit ' + name + ' target'); await goals.or(row).first().waitFor(); if (await goals.isVisible()) await goals.click(); await row.click(); };
async function settings(p) {return p.evaluate(() => new Promise((resolve,reject) => {const open=indexedDB.open('nutribuddy-v2');open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result,tx=db.transaction('settings'),store=tx.objectStore('settings'),values=store.getAll(),keys=store.getAllKeys();tx.oncomplete=()=>{db.close();resolve(Object.fromEntries(keys.result.map((k,i)=>[k,values.result[i]])));};};}));}
async function shot(p,name) {await p.waitForTimeout(250);await p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});}
async function editHome(p) {await b(p,'Profile').click(); await b(p,'Settings').click();await b(p,'Goals & Home').click();}
// Home's title is the greeting; the other tabs keep their names.
const title = (p,name) => p.getByRole('heading',{name:name==='Home'?/^Good (morning|afternoon|evening)$/:name,exact:name!=='Home'});
async function main() {
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});p.setDefaultTimeout(20000);p.setDefaultNavigationTimeout(120000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 try {
  await p.goto(process.env.PREVIEW_URL || 'http://localhost:8082',{waitUntil:'networkidle',timeout:120000});
  await expect(p.getByTestId('welcome-card')).toBeVisible();await shot(p,'01-welcome');
  // The first-use tip floats over Home; closing it is remembered.
  await expect(b(p,'Log your first meal')).toBeVisible();await b(p,'Dismiss getting started').click();
  await expect(p.getByTestId('welcome-card')).toHaveCount(0);await p.reload({waitUntil:'networkidle'});await expect(p.getByTestId('welcome-card')).toHaveCount(0);
  await b(p,'Add a glass of water').scrollIntoViewIfNeeded();await expect(b(p,'Add a glass of water')).toBeVisible();
  const water=await p.getByTestId('water-card').boundingBox(),energy=await p.getByTestId('nutrient-energy').boundingBox();assert.ok(water.y>energy.y);
  // Home's one edit button opens Goals & Home; a nutrient row edits that nutrient, and commits target + role atomically.
  const before=await settings(p);await b(p,'Edit goals and Home').click();await editTarget(p, 'Protein');const field=p.getByRole('textbox',{name:'protein goal',exact:true});await expect(field).toBeVisible();
  await field.fill('0');await b(p,'Save changes').click();await expect(p.getByRole('alert')).toContainText('positive target');assert.deepEqual(await settings(p),before);
  await field.fill('120');await b(p,'Protein rule: In range').click();await p.getByRole('textbox',{name:'Protein range percent',exact:true}).fill('5');
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const op=put.apply(this,args);if(this.name==='settings'&&args[1]==='preferences'){IDBObjectStore.prototype.put=put;const tx=this.transaction;queueMicrotask(()=>tx.abort());}return op;};});
  await b(p,'Save changes').click();await expect(p.getByRole('alert')).toContainText('still here');assert.deepEqual(await settings(p),before);await expect(field).toHaveValue('120');
  await b(p,'Save changes').click();assert.equal((await settings(p)).goals.protein,120);await expect(title(p,'Home')).toBeVisible();
  await b(p,'Edit goals and Home').click();await editTarget(p, 'Protein');await field.fill('130');await b(p,'Close Protein').click();await expect(p.getByRole('heading',{name:'Discard changes?',exact:true})).toBeVisible();await b(p,'Keep editing').click();await expect(field).toHaveValue('130');await b(p,'Close Protein').click();await b(p,'Discard changes').click();assert.equal((await settings(p)).goals.protein,120);
  // X dismisses the entire sheet; the back arrow only returns to its parent.
  // Hidden nutrients are listed in Goals & Home itself, so there is no separate Add metric step.
  await editHome(p);await expect(b(p,'Add metric')).toHaveCount(0);await editTarget(p, 'Fiber');await b(p,'Close Fiber').click();await expect(p.getByTestId('dashboard-editor')).toHaveCount(0);
  await b(p,'Goals & Home').click();await editTarget(p, 'Fiber');await b(p,'Fiber: Track only').click();await b(p,'Back to editing').click();
  await expect(p.getByRole('heading',{name:'Nutrition goals',exact:true})).toBeVisible();await expect(b(p,'Fiber: Track')).toHaveAttribute('aria-pressed','true');await expect(p.getByTestId('goal-main')).toBeVisible();await b(p,'Save changes').click();await b(p,'Home').click();
  // Tracked nutrients share the three-column row with the goals; a fourth wraps to a new row at the same width.
  const carbs=await p.getByTestId('nutrient-carbs').boundingBox(),goal=await p.getByTestId('nutrient-energy').boundingBox();assert.ok(Math.abs(carbs.y-goal.y)<1&&carbs.x>goal.x&&Math.abs(carbs.width-goal.width)<1);
  const a=await p.getByTestId('nutrient-fat').boundingBox(),z=await p.getByTestId('nutrient-fiber').boundingBox();assert.ok(Math.abs(a.width-z.width)<1);assert.ok(z.y>a.y);
  // Trackers always follow the nutrients, so the old water-order switch is gone.
  assert.ok((await p.getByTestId('water-card').boundingBox()).y>z.y);
  await editHome(p);await b(p,'Home sections').click();await expect(p.getByRole('switch',{name:'Water before metrics',exact:true})).toHaveCount(0);await p.keyboard.press('Escape');await b(p,'Home').click();
  await shot(p,'02-home');
  await b(p,'Add a meal').click();await b(p,'Search foods and meals').click();await expect(p.getByRole('textbox',{name:'Search foods',exact:true})).toBeVisible();await shot(p,'03-food-search');
  await b(p,'Enter nutrition manually').click();await expect(p.getByRole('heading',{name:'Add food',exact:true})).toBeVisible();await p.waitForTimeout(250);
  const header=await p.getByRole('heading',{name:'Add food',exact:true}).boundingBox();assert.ok(header.y>=0&&header.y<70);
  for(const [name,value]of Object.entries({'Food name':'Rajma rice','Portion you ate':'350',Calories:'560',Protein:'19',Carbs:'88',Fat:'14'}))await p.getByRole('textbox',{name,exact:true}).fill(value);
  await shot(p,'04-food-editor');await b(p,'Add food to meal').click();
  await expect(p.getByRole('img',{name:/Example food photo/})).toHaveCount(0);
  // One save action: closing keeps a draft. The meal is named after its food until renamed.
  await expect(b(p,'Close and keep draft')).toBeVisible();await expect(b(p,'Save draft')).toHaveCount(0);await expect(p.getByRole('textbox',{name:'Meal name',exact:true})).toHaveAttribute('placeholder','Rajma rice');await shot(p,'05-review');
  await b(p,'Save meal').click();await expect(p.getByRole('heading',{name:'Meal log',exact:true})).toBeVisible();await expect(b(p,'View Rajma rice')).toBeVisible();await expect(b(p,'Back to home')).toHaveCount(0);await shot(p,'06-diary');
  // Recorded zero is data; a day without records and unknown fiber are not zeros.
  const today=await p.evaluate(()=>new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0'));
  await p.evaluate(()=>new Promise((resolve,reject)=>{const open=indexedDB.open('nutribuddy-v2');open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result,tx=db.transaction('meals','readwrite');const day=new Date();day.setDate(day.getDate()-1);const local=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const base={category:'Lunch',time:'13:30',entryMethod:'manual',description:'Test entry',calories:0,protein:0,carbs:0,fat:0,fiber:0,loggedAt:day.toISOString(),fiberCoverage:'unavailable'};tx.objectStore('meals').put({...base,id:'zero',name:'Recorded zero protein',nutritionStatus:'manual',localDate:local(day)});tx.objectStore('meals').put({...base,id:'pending',name:'Unfinished meal',nutritionStatus:'pending',localDate:local(new Date())});tx.oncomplete=()=>{db.close();resolve();};};}));
  await p.reload({waitUntil:'networkidle'});await expect(p.getByTestId('diary-summary')).toContainText('1 logged · 1 pending');await expect(b(p,'Finish review Unfinished meal')).toBeVisible();
  await b(p,'Progress').click();await expect(p.getByTestId('period-average')).toHaveText('0 g');const monday=await p.evaluate(()=>new Date().getDay()===1);if(!monday)await expect(p.getByTestId('period-coverage')).toContainText(/2 of \d days logged · 1 pending/);
  if(!monday){await p.getByTestId(/^chart-day-/).first().click();await expect(p.getByTestId('chart-selection')).toContainText(/No entries|logged/);}await p.getByTestId('chart-day-'+today).click();await expect(p.getByTestId('chart-selection')).toContainText('19 g logged');
  await expect(b(p,'Choose period')).toHaveCount(0);await shot(p,'07-progress');await b(p,'Previous week').click();await b(p,'Previous week').click();await expect(p.getByTestId('period-average')).toHaveText('—');await expect(p.getByText('No entries yet',{exact:true})).toBeVisible();await shot(p,'08-empty-progress');await b(p,'Week').click();
  await b(p,'Profile').click(); await b(p,'Settings').click();await expect(p.getByText('Units',{exact:true})).toBeVisible();await expect(b(p,'Measurements')).toHaveCount(0);
  for(const width of [320,390,430,768,1440]){await p.setViewportSize({width,height:900});for(const name of ['Home','Meal log','Progress','Profile']){await b(p,name).click();await expect(title(p,name)).toBeVisible();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name+' fits '+width);await shot(p,`layout-${width}-${name.replace(' ','-')}`);}}
  await p.setViewportSize({width:320,height:844});await b(p,'Home').click();await b(p,'Edit goals and Home').click();await editTarget(p, 'Protein');await shot(p,'09-metric-320');await b(p,'Close Protein').click();
  await b(p,'Meal log').click();await b(p,'Finish review Unfinished meal').click();await expect(p.getByRole('heading',{name:'Meal details',exact:true})).toBeVisible();
  assert.deepEqual(errors,[]);console.log('PASS: first-use tip dismissal persists; direct metric editing; atomic IndexedDB rollback/retry; draft discard/back/close; hidden metrics listed in Goals & Home; three-column nutrients with trackers below; search-first logging; neutral manual thumbnails; readable actions; automatic diary return; pending review shortcut; zero vs missing Progress and selectable dates; static Units; 320–1440px layouts; no browser errors.');
 }catch(error){await shot(p,'failure');fs.writeFileSync(path.join(out,'failure.txt'),await p.locator('body').ariaSnapshot());throw error;}finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
