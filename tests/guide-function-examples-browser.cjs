const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));const browser=await pw.chromium.launch();
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:'http://127.0.0.1:'+server.address().port);
  const draft=await page.locator('#expression').inputValue(),functions=await page.locator('.function-item').count();await page.locator('#mode-guide').click();
  for(const prefix of ['有序对','阶乘 · 迭代','列表小数加法','多项式','正弦','λ解释器']){
   const index=await page.evaluate(prefix=>LambdaPresets.examples.findIndex(example=>example.name.startsWith(prefix)),prefix);assert.ok(index>=0,prefix);await page.locator('#guide-example').selectOption(String(index));
   const actual=await page.evaluate(index=>{const doc=LambdaGuide.lesson(LambdaPresets.examples[index]),samples=LambdaGuide.functionExamples(doc),rows=[...document.querySelectorAll('#guide-symbols > [data-definition]')];return rows.map(row=>{const box=row.querySelector('.guide-function-example'),sample=samples.get(row.dataset.definition),definition=row.querySelector('details > pre');return {name:row.dataset.definition,hasExample:!!box,expected:sample.call+'\n→ '+sample.result,actual:box?.querySelector('code')?.textContent,afterDefinition:!!(definition.compareDocumentPosition(box)&Node.DOCUMENT_POSITION_FOLLOWING),buttons:box.querySelectorAll('button').length};});},index);
   assert.ok(actual.length>0,prefix);for(const row of actual){assert.ok(row.hasExample,row.name);assert.equal(row.actual,row.expected,row.name);assert.ok(row.afterDefinition,row.name);assert.equal(row.buttons,0);assert.ok(!row.actual.includes('__guide_literal_'));}
   await page.locator('#guide-symbols > [data-definition] > details').first().evaluate(details=>{details.open=true;});assert.ok(await page.locator('.guide-function-example').first().isVisible());
   await page.evaluate(()=>{window.guideExampleCore={step:LambdaCore.step,normalize:LambdaCore.normalize};LambdaCore.step=LambdaCore.normalize=()=>{throw Error('function examples must not start an evaluator');};});
   await page.locator('#guide-example').dispatchEvent('change');await page.evaluate(()=>{LambdaCore.step=window.guideExampleCore.step;LambdaCore.normalize=window.guideExampleCore.normalize;delete window.guideExampleCore;});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));console.log('PASS '+(mobile?'mobile offline':'desktop HTTP')+' '+prefix+': '+actual.length+' function examples under their definitions');
  }
  const coverage=await page.evaluate(()=>{
   const select=document.querySelector('#guide-example');let definitions=0;const problems=[];
   for(let index=0;index<LambdaPresets.examples.length;index++){
    select.value=String(index);select.dispatchEvent(new Event('change',{bubbles:true}));
    const doc=LambdaGuide.lesson(LambdaPresets.examples[index]),samples=LambdaGuide.functionExamples(doc),rows=[...document.querySelectorAll('#guide-symbols > [data-definition]')];
    if(rows.length!==doc.symbols.length)problems.push(index+': definition count');
    for(const row of rows){definitions++;const sample=samples.get(row.dataset.definition),code=row.querySelector('.guide-function-example code');if(!sample||code?.textContent!==sample.call+'\n→ '+sample.result)problems.push(index+': '+row.dataset.definition);}
   }
   return {lessons:LambdaPresets.examples.length,definitions,problems};
  });
  assert.deepEqual(coverage.problems,[]);assert.equal(coverage.lessons,269);assert.equal(coverage.definitions,4182);console.log('PASS '+(mobile?'mobile offline':'desktop HTTP')+' all '+coverage.lessons+' lessons / '+coverage.definitions+' rendered helper examples');
  assert.equal(await page.locator('#expression').inputValue(),draft);assert.equal(await page.locator('.function-item').count(),functions);assert.deepEqual(errors,[]);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
