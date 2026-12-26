const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
let pw;try{pw=require('playwright');}catch{pw=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright'));}
process.env.PORT='0';const server=require('../scripts/serve.cjs');
(async()=>{
  if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
  const browser=await pw.chromium.launch();
  try{for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:{width:mobile?390:1440,height:1000},isMobile:mobile,hasTouch:mobile}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(mobile?pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href:`http://127.0.0.1:${server.address().port}`);
    const current=()=>page.locator('#current-expression').textContent(),count=()=>page.locator('#step-count').textContent();
    const source=async text=>{await page.locator('#expression').fill(text);await page.locator('#convert').click();};
    const hit=name=>page.locator(`[data-redex-hit][aria-label^="点击 λ${name} "]`);
    const tap=async locator=>{if(mobile)await locator.tap();else await locator.click();};
    const saved=async()=>{await page.waitForFunction(()=>{const data=JSON.parse(localStorage.getItem('lambda-lab-v2')||'null'),n=Number(document.getElementById('custom-reduction-note').textContent.match(/已记住 (\d+)/)?.[1]);return data&&(data.customReductions?.length??0)===n&&data.session.steps===Number(document.getElementById('step-count').textContent);});return page.evaluate(()=>JSON.parse(localStorage.getItem('lambda-lab-v2')));};
    await page.locator('#number-encoding').selectOption('church');await page.locator('#reduction-order').selectOption('custom');
    assert.equal(await page.locator('#reduction-direction').isVisible(),false);
    assert.equal(await page.locator('#reduction-direction-label').isVisible(),false);
    await source('(λx.x) ((λy.y) z)');assert.equal(await page.locator('#state-badge').textContent(),'等待点击');assert.ok(await page.locator('#run').isDisabled());assert.ok(await page.locator('#step').isDisabled());
    await tap(hit('y'));assert.equal(await current(),'(λx.x) z');assert.equal(await count(),'1');assert.ok(await page.locator('#fast-run').isDisabled());
    await tap(hit('x'));assert.equal(await current(),'z');assert.equal((await saved()).customReductions.length,2);
    await page.locator('#reset').click();assert.equal(await count(),'0');await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('current-expression').textContent==='z');assert.equal(await count(),'2');
    assert.deepEqual((await saved()).session.choices,[[0,['arg']],[1,[]]]);
    await page.locator('#save-state').click();await page.reload();assert.equal(await current(),'z');assert.equal(await page.locator('#reduction-order').inputValue(),'custom');assert.equal((await saved()).customReductions.length,2);
    const download=page.waitForEvent('download');await page.locator('#export-state').click();const archive=await (await download).path();assert.equal(JSON.parse(fs.readFileSync(archive,'utf8')).customReductions.length,2);
    await source('other');await page.locator('#import-file').setInputFiles(archive);await page.waitForFunction(()=>document.getElementById('current-expression').textContent==='z');assert.equal((await saved()).customReductions.length,2);assert.equal(await page.locator('#reduction-order').inputValue(),'custom');
    await page.locator('#back').click();assert.equal(await current(),'(λx.x) z');await page.locator('#back').click();assert.equal(await current(),'(λx.x) ((λy.y) z)');
    // A known state can still be clicked differently, replacing only that choice.
    await tap(hit('x'));assert.equal(await current(),'(λy.y) z');assert.equal(await page.locator('#run').isDisabled(),false);assert.equal((await saved()).customReductions.length,2);
    await tap(hit('y'));await page.locator('#reset').click();await page.locator('#run').click();await page.waitForFunction(()=>document.getElementById('current-expression').textContent==='z');assert.equal(await count(),'2');assert.deepEqual((await saved()).session.choices,[[0,[]]]);
    await page.locator('#unfold-functions').check();await source('(λx.x) ((λy.y) z)');assert.ok(await page.locator('#run').isDisabled());assert.equal((await saved()).customReductions.length,2);
    await tap(hit('y'));await page.locator('#data-as-functions').uncheck();await source('(λx.x) ((λy.y) z)');assert.ok(await page.locator('#run').isDisabled());assert.equal((await saved()).customReductions.length,3);
    await page.locator('#data-as-functions').check();await source('(λx.x) ((λy.y) z)');assert.equal(await page.locator('#step').isDisabled(),false);await page.locator('#step').click();assert.equal(await current(),'(λx.x) z');assert.ok(await page.locator('#run').isDisabled());
    // Name unfolding is a separately learned choice and one layer per click.
    for(const [name,text] of [['inner','λq.q'],['outer','inner']]){await page.locator('#function-name').fill(name);await page.locator('#function-source').fill(text);await page.locator('#function-add').click();}
    await source('outer z');const unfold=name=>page.getByRole('button',{name:`点击函数 ${name}，展开一层`,exact:true});
    await tap(unfold('outer'));assert.equal(await current(),'inner z');assert.ok(await page.locator('#step').isDisabled());await tap(unfold('inner'));await tap(hit('q'));assert.equal(await current(),'z');
    await page.locator('#reset').click();await page.locator('#fast-run').click();await page.waitForFunction(()=>document.getElementById('current-expression').textContent==='z');assert.equal(await count(),'3');
    // Other strategies still expose direction and make their usual first choice.
    await page.locator('#reduction-order').selectOption('applicative');assert.ok(await page.locator('#reduction-direction').isVisible());await source('(λx.x) ((λy.y) z)');await page.locator('#step').click();assert.equal(await current(),'(λx.x) z');
    await page.locator('#reduction-order').selectOption('normal');await source('(λx.x) ((λy.y) z)');await page.locator('#step').click();assert.equal(await current(),'(λy.y) z');
    assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(`PASS custom reduction: explicit choices, replacement, replay, undo, archive, setting isolation, unfolding and ordinary orders (${mobile?'mobile offline':'desktop HTTP'})`);
    await context.close();
  }}finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
