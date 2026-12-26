const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const P=require('../src/presets.js'),G=require('../src/guide.js'),C=require('../src/core.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(r=>server.once('listening',r));const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1440,height:950},isMobile:mobile,hasTouch:mobile,acceptDownloads:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);
  assert.equal(await page.locator('html').getAttribute('data-game-version'),require('../package.json').version);
  assert.equal(await page.evaluate(()=>LambdaPresets.examples.length),P.examples.length);
  await page.locator('#growth-window').selectOption('0');
  const convert=async source=>{await page.locator('#expression').fill(source);await page.locator('#convert').click();await page.waitForFunction(()=>document.getElementById('convert').disabled===false);assert.ok(await page.locator('#error-message').isHidden(),source);};
  const fast=async(expected,quick=false)=>{if(quick){await page.locator('#decimal-value').click();await page.waitForFunction(()=>document.getElementById('decimal-value').textContent==='快速求值',null,{timeout:60000});assert.ok((await page.locator('#decimal-value-result').textContent()).includes(expected));assert.equal(await page.locator('#step-count').textContent(),'0');}else{await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形',null,{timeout:60000});assert.equal(await page.locator('#decoded').textContent(),expected);}};
  await page.locator('#number-encoding').selectOption('rational');await convert('-3/4');assert.equal(await page.locator('#decoded').textContent(),'有理数 -3/4');
  await convert('+3/-4_q');assert.equal(await page.locator('#decoded').textContent(),'有理数 -3/4');
  const cases=[['iadd','丘奇整数 2'],['qadd','有理数 5/6'],['qfloor','丘奇整数 -3'],['qdecimal','小数 0.125'],['dround','小数 10'],['dfloor','小数 -2'],['qdiv','有理数 -5/6']];
  for(const [operation,want] of cases){
   const example=P.examples.find(e=>e.numericOperation?.name===operation),index=P.examples.indexOf(example);
   await page.locator('#examples').selectOption(String(index));
   const source=await page.locator('#expression').inputValue();assert.ok(C.equal(C.parse(source),C.parse(example.term)),operation+' source retained');
   await page.locator('#convert').click();assert.equal(await page.locator('#step-count').textContent(),'0');await fast(want,['qadd','qdiv','qdecimal'].includes(operation));
   await page.locator('#mode-guide').click();await page.locator('#guide-example').selectOption(String(index));await page.locator('#guide-add-library').click();
   assert.doesNotMatch(await page.locator('#guide-library-feedback').textContent(),/不一致|失败/);
   await page.locator('#guide-back').click();await convert(G.lesson(example).compact);await fast(want,['qadd','qdiv','qdecimal'].includes(operation));console.log('PASS '+operation);
  }
  const nand=P.examples.find(e=>e.listOperation?.name==='nandrows'||e.name.includes('与非真值表'));assert.ok(nand);
  await page.locator('#examples').selectOption(String(P.examples.indexOf(nand)));await page.locator('#convert').click();await fast('布尔输出 [真，真，真，假]');
  await page.locator('#number-encoding').selectOption('rational');await convert('-3/4');await page.locator('#save-state').click();
  const download=page.waitForEvent('download');await page.locator('#export-state').click();const archive=fs.readFileSync(await (await download).path());
  await page.reload();await page.waitForFunction(()=>document.getElementById('decoded').textContent==='有理数 -3/4');assert.equal(await page.locator('#number-encoding').inputValue(),'rational');
  await convert('1/2');await page.locator('#import-file').setInputFiles({name:'numbers.json',mimeType:'application/json',buffer:archive});
  await page.waitForFunction(()=>document.getElementById('decoded').textContent==='有理数 -3/4');assert.ok(await page.locator('.function-item[data-name="qadd"]').count());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  console.log(`PASS numeric UI, pure source, normal runs, exact library imports, decoding, NAND, archive export/import/reload (${mobile?'mobile offline':'desktop HTTP'})`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
