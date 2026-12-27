const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),C=require('../src/core.js'),P=require('../src/presets.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{if(!server.listening)await new Promise(r=>server.once('listening',r));const browser=await pw.chromium.launch();try{
 for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1440,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);
  assert.equal(await page.locator('html').getAttribute('data-game-version'),require('../package.json').version);await page.locator('#growth-window').selectOption('0');
  const example=P.examples.find(e=>e.name.startsWith('序对除法')),index=P.examples.indexOf(example);
  for(const unfold of [false,true]){
   await page.locator('#unfold-functions').setChecked(unfold);await page.locator('#examples').selectOption(String(index));
   assert.equal(await page.locator('#expression').inputValue(),P.inputSourceFor(example));assert.equal(await page.locator('#step-count').textContent(),'0');
   assert.doesNotMatch(await page.locator('#current-expression').textContent(),/λ(?:pair|pred|succ|iszero|true|false)\b/);
   await page.locator('#step').click();assert.equal(await page.locator('#step-count').textContent(),'1');await page.locator('#back').click();assert.equal(await page.locator('#step-count').textContent(),'0');
  }
  await page.locator('#mode-guide').click();await page.locator('#guide-example').selectOption(String(index));await page.locator('#guide-load').click();assert.equal(await page.locator('#expression').inputValue(),P.inputSourceFor(example));
  const sk=P.examples.findIndex(e=>e.name.startsWith('S K K'));await page.locator('#examples').selectOption(String(sk));await page.locator('#example-fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),C.parse('λx.x')));
  const typed='(λtrue.true) (λa.λb.a)';await page.locator('#expression').fill(typed);await page.locator('#convert').click();assert.equal(await page.locator('#step-count').textContent(),'0');assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),C.parse(typed)));
  await page.locator('#save-state').click();await page.reload();await page.waitForFunction(s=>document.getElementById('expression').value===s,typed);assert.equal(await page.locator('#step-count').textContent(),'0');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);console.log('PASS load, guide load, quick example, both unfold modes, real beta steps, undo, typed input and saved restoration: '+(mobile?'mobile offline':'desktop HTTP'));await context.close();
 }
 const context=await browser.newContext(),page=await context.newPage();await page.goto(`http://127.0.0.1:${server.address().port}`);const index=P.examples.findIndex(e=>e.decimalOperation==='TAN'),tan=P.examples[index];
 await page.locator('#examples').selectOption(String(index));
 await page.waitForFunction(()=>!document.getElementById('convert').disabled);
 const source=await page.locator('#expression').inputValue();
 assert.equal(source,P.inputSourceFor(tan));
 const E=require('../src/data-encoding.js'),G=require('../src/guide.js');
 const parsed=E.parse(source).term;
 assert.ok(C.equal(parsed,E.parse(P.rawInputSourceFor(tan)).term));
 assert.ok(C.inspect(parsed).nodes<10000);
 assert.ok(await page.locator('#error-message').isHidden());
 // Old saved and pasted programs can still use the fully inlined form.
 const legacy=G.catalog().program(P.rawInputSourceFor(tan),tan.name).source;
 assert.ok(legacy.length>100000);
 await page.locator('#expression').fill(legacy);
 await page.locator('#convert').click();
 await page.waitForFunction(()=>!document.getElementById('convert').disabled);
 assert.equal(await page.locator('#expression').inputValue(),legacy);
 assert.ok(await page.locator('#error-message').isHidden());
 assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),E.parse(legacy).term));
 console.log('PASS compact and legacy 100k+ character trigonometric programs both load intact');
 await context.close();
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
