const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const C=require('../src/core.js'),M=require('../src/polynomial.js'),P=require('../src/presets.js'),G=require('../src/guide.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);await page.locator('#reduction-animation').uncheck();
  const index=P.examples.findIndex(example=>example.name.startsWith('多项式')),example=P.examples[index],doc=G.lesson(example),expected=C.normalize(C.parse(example.term),1000);
  await page.locator('#examples').selectOption(String(index));assert.ok((await page.locator('#expression').inputValue()).length<250);assert.ok(await page.locator('#error-message').isHidden());
  await page.locator('#step').click();await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');
  assert.equal(await page.locator('#decoded').textContent(),'Church 数 15');assert.equal(Number(await page.locator('#step-count').textContent()),expected.steps);
  assert.equal(C.churchNumber(C.parse(await page.locator('#current-expression').textContent())),15);assert.equal(await page.locator('.function-item').count(),0);
  await page.locator('#back').click();assert.equal(Number(await page.locator('#step-count').textContent()),expected.steps-1);await page.locator('#step').click();assert.equal(await page.locator('#decoded').textContent(),'Church 数 15');
  await page.locator('#mode-guide').click();await page.locator('#guide-example').selectOption(String(index));assert.ok(!/encodepoly|evalpoly|divmod/.test(await page.locator('#guide-core').textContent()));assert.equal(await page.locator('#guide-inputs tbody tr').count(),2);
  await page.locator('#guide-add-library').click();await page.locator('#guide-back').click();
  await page.locator('#expression').fill(doc.entryContract.name+' (λx.x) 3_church');await page.locator('#convert').click();await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');assert.equal(await page.locator('#decoded').textContent(),'Church 数 3');
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'mobile offline':'desktop HTTP'} direct polynomial application, ${expected.steps} beta steps, undo/redo, tutorial and imported function`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
