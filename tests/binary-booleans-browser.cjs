const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const C=require('../src/core.js'),N=require('../src/digit-numbers.js'),P=require('../src/presets.js'),X=require('../src/list-operations.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
 const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);
  await page.locator('#growth-window').selectOption('0');await page.locator('#reduction-animation').uncheck();
  await page.locator('#expression').fill('13_binary');await page.locator('#convert').click();
  assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),N.encodeBinary('13')));
  assert.equal(await page.locator('#decoded').textContent(),'二进制数位列表 13（1101₂）');
  const samples=X.examples.filter(example=>example.category==='二进制列表').slice(0,10);
  for(const example of samples){
   await page.locator('#examples').selectOption(String(P.examples.indexOf(example)));
   await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');
   assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),C.parse(example.expected)),example.name);
   if(example.expectedLabel)assert.equal(await page.locator('#decoded').textContent(),example.expectedLabel,example.name);
  }
  const add=X.examples.find(example=>example.listOperation.name==='addbits');
  await page.locator('#examples').selectOption(String(P.examples.indexOf(add)));await page.locator('#example-add-library').click();
  await page.locator('#expression').fill('addbits 7_binary 1_binary');await page.locator('#convert').click();await page.locator('#fast-run').click();
  await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');
  assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),N.encodeBinary('8')));
  assert.equal(await page.locator('#decoded').textContent(),'二进制数位列表 8（1000₂）');
  await page.locator('#save-state').click();await page.reload();
  await page.waitForFunction(()=>document.getElementById('expression').value==='addbits 7_binary 1_binary');
  assert.equal(await page.locator('#decoded').textContent(),'二进制数位列表 8（1000₂）');
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'mobile offline':'desktop HTTP'} boolean bits, gates, carry, conversions, imported function and isolated save`);
  await context.close();
 }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
