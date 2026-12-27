const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const C=require('../src/core.js'),D=require('../src/decimal.js'),P=require('../src/presets.js'),G=require('../src/guide.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);await page.locator('#reduction-animation').uncheck();await page.locator('#growth-window').selectOption('0');await page.locator('#decimal-places').fill('3');
  for(const op of ['ADD','SUB','MUL','DIV','POW','SHL','SHR']){
   const index=P.examples.findIndex(example=>example.decimalOperation===op),example=P.examples[index];
   await page.locator('#examples').selectOption(String(index));assert.ok(await page.locator('#error-message').isHidden());
   const initial=await page.locator('#current-expression').textContent();assert.ok(!/λtag/.test(initial));
   await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形',null,{timeout:60000});
   assert.equal(await page.locator('#decoded').textContent(),'小数 '+example.expected,op);assert.equal(await page.locator('.function-item').count(),0);
   const result=C.parse(await page.locator('#current-expression').textContent());assert.ok(D.read(result));assert.equal(D.read(result,{legacyOnly:true}),null);
   await page.locator('#mode-guide').click();await page.locator('#guide-example').selectOption(String(index));
   assert.ok(!/fromexternal|toexternal|Scott/.test(await page.locator('#guide-core').textContent()),op);
   assert.ok(!/fromexternal|toexternal|Scott/.test(await page.locator('#guide-basics-section').textContent()),op);
   await page.locator('#guide-back').click();console.log(`PASS ${mobile?'mobile offline':'desktop HTTP'} native ${op} example and tutorial`);
  }
  const index=P.examples.findIndex(example=>example.decimalOperation==='ADD'),doc=G.lesson(P.examples[index]);await page.locator('#mode-guide').click();await page.locator('#guide-example').selectOption(String(index));await page.locator('#guide-add-library').click();await page.locator('#guide-back').click();
  await page.locator('#expression').fill(doc.entryContract.name+' 9.99_decimal 0.01_decimal');await page.locator('#convert').click();await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形',null,{timeout:60000});assert.equal(await page.locator('#decoded').textContent(),'小数 10');
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'mobile offline':'desktop HTTP'} imported native decimal addition with carry`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
