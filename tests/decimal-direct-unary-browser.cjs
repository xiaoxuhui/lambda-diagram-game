const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const C=require('../src/core.js'),D=require('../src/decimal.js'),P=require('../src/presets.js'),G=require('../src/guide.js');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);await page.locator('#reduction-animation').uncheck();
  for(const [op,value,want]of [['NEG','1.25','-1.25'],['NEG','-1.25','1.25'],['NEG','0','0'],['ABS','-1.25','1.25']]){
   const source=D.expression(op,[value+'_decimal']);await page.locator('#expression').fill(source);await page.locator('#convert').click();assert.ok(await page.locator('#error-message').isHidden());
   const expected=C.normalize(C.A(D.program(op),D.encodeLiteral(value)),1000);
   for(let i=0;i<expected.steps;i++)await page.locator('#step').click();
   assert.equal(await page.locator('#state-badge').textContent(),'已到正规形');assert.equal(await page.locator('#decoded').textContent(),'小数 '+want);assert.equal(Number(await page.locator('#step-count').textContent()),expected.steps);
   assert.ok(C.equal(C.parse(await page.locator('#current-expression').textContent()),expected.term));
   assert.equal(await page.locator('.function-item').count(),0);
  }
  const index=P.examples.findIndex(example=>example.decimalOperation==='NEG'),doc=G.lesson(P.examples[index]);
  await page.locator('#mode-guide').click();await page.locator('#guide-example').selectOption(String(index));
  assert.ok(!/fromexternal|toexternal|Scott/.test(await page.locator('#guide-basics-section').textContent()));
  await page.locator('#guide-add-library').click();await page.locator('#guide-back').click();
  await page.locator('#expression').fill(G.libraryNames(doc)[0]+' -0.125_decimal');await page.locator('#convert').click();await page.locator('#fast-run').click();
  await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');assert.equal(await page.locator('#decoded').textContent(),'小数 0.125');
  assert.deepEqual(errors,[]);console.log(`PASS ${mobile?'mobile offline':'desktop HTTP'} native negate/absolute, exact beta steps, direct tutorial and imported function`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
