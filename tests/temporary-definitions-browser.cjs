const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),C=require('../src/core.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true])for(const unfold of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);
  const snapshot=()=>page.evaluate(()=>LambdaSnapshot.decodeStartingState(localStorage.getItem('lambda-lab-v2')));
  await page.locator('#expression').fill('f = λx.old');await page.locator('#save-inline-definitions').click();await page.waitForFunction(()=>!document.getElementById('save-inline-definitions').disabled);
  assert.equal((await snapshot()).functions.length,1);
  await page.locator('#unfold-functions').setChecked(unfold);await page.locator('#reduction-animation').uncheck();
  const source='f = λx.x\ntemporary = λn.f n\ntemporary 4_church';
  await page.locator('#expression').fill(source);await page.locator('#convert').click();
  assert.ok(await page.locator('#error-message').isHidden());assert.match(await page.locator('#inline-definition-feedback').textContent(),/临时定义/);
  assert.equal(await page.locator('.function-item').count(),1);assert.equal((await snapshot()).functions[0].source,'λx.old');
  assert.equal(await page.locator('#step-count').textContent(),'0');
  await page.locator('#save-state').click();await page.reload();
  await page.waitForFunction(text=>document.getElementById('expression').value===text,source);
  assert.equal(await page.locator('.function-item').count(),1);await page.locator('#fast-run').click();
  await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');
  assert.equal(C.churchNumber(C.parse(await page.locator('#current-expression').textContent())),4);
  await page.locator('#expression').fill('f 4_church');await page.locator('#convert').click();await page.locator('#fast-run').click();
  await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),C.parse('old')));
  const oldDiagram=await page.locator('#current-expression').textContent();
  await page.locator('#expression').fill('unsaved = λx.x');await page.locator('#convert').click();
  assert.match(await page.locator('#inline-definition-feedback').textContent(),/末行/);assert.equal(await page.locator('#current-expression').textContent(),oldDiagram);
  assert.equal(await page.locator('.function-item').count(),1);assert.equal((await snapshot()).functions.length,1);
  await page.locator('#save-inline-definitions').click();await page.waitForFunction(()=>!document.getElementById('save-inline-definitions').disabled);
  assert.equal(await page.locator('.function-item[data-name="unsaved"]').count(),1);assert.equal((await snapshot()).functions.length,2);
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'mobile offline':'desktop HTTP'}, unfold=${unfold}: temporary scope, no library writes, restore, explicit save`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
