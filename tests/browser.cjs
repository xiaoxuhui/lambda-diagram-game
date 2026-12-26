const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let playwright;
try { playwright=require('playwright'); }
catch { playwright=require(path.resolve(path.dirname(process.execPath),'../node_modules/playwright')); }
const { chromium }=playwright;
const artifact=path.resolve(__dirname,'artifacts');fs.mkdirSync(artifact,{recursive:true});
process.env.PORT='0';
const server=require('../scripts/serve.cjs');
const C=require('../src/core.js'),P=require('../src/presets.js');

(async()=>{
  if(!server.listening) await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true});
  console.log(`Browser: Chromium ${browser.version()}`);
  const context=await browser.newContext({viewport:{width:1440,height:1080},acceptDownloads:true,hasTouch:true});
  const page=await context.newPage();let passed=0;const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=async(name,fn)=>{await fn();passed++;console.log(`PASS I${String(passed).padStart(2,'0')} ${name}`);};
  const source=async(s)=>{await page.locator('#number-encoding').selectOption('church');await page.locator('#expression').fill(s);await page.locator('#convert').click();};
  const normal=async()=>{await page.locator('#speed').selectOption('180');await page.locator('#run').click();await page.waitForFunction(()=>document.getElementById('state-badge').textContent==='已到正规形');};
  try {
    await page.goto(base);
    await check('initial diagram and next-redex highlight',async()=>{
      assert.equal(await page.locator('#diagram-mount svg').count(),1);
      assert.equal(await page.locator('#diagram-mount [data-active]').count(),2);
      assert.equal(await page.locator('#current-expression').textContent(),'(λx.x) (λy.y)');
    });
    await check('shortcut inserts λ at cursor',async()=>{
      await page.locator('#expression').fill('x.x');
      await page.locator('#expression').evaluate(el=>{el.focus();el.setSelectionRange(0,0);});
      await page.locator('[data-insert="λ"]').click();
      assert.equal(await page.locator('#expression').inputValue(),'λx.x');
      assert.equal(await page.locator('#expression').evaluate(el=>el.selectionStart),1);
    });
    await check('shortcut replaces selection',async()=>{
      await page.locator('#expression').fill('abc');
      await page.locator('#expression').evaluate(el=>{el.focus();el.setSelectionRange(1,2);});
      await page.locator('[data-insert="λ"]').click();
      assert.equal(await page.locator('#expression').inputValue(),'aλc');
    });
    await check('both shortcut bars contain only lambda; ordinary symbols remain typeable',async()=>{
      assert.equal(await page.locator('#symbol-toolbar button').count(),1);
      assert.equal(await page.locator('#function-keys button').count(),1);
      assert.equal(await page.locator('[data-insert]').count(),1);
      assert.equal(await page.locator('#symbol-toolbar button').textContent(),'λ');
      assert.equal(await page.locator('#function-keys button').textContent(),'λ');
      await source('(λx.x) (λy.y)');
      assert.equal(await page.locator('#current-expression').textContent(),'(λx.x) (λy.y)');
    });
    await check('Ctrl+Enter converts without losing editor content',async()=>{
      await page.locator('#expression').fill('λx.x');await page.locator('#expression').press('Control+Enter');
      assert.equal(await page.locator('#current-expression').textContent(),'λx.x');assert.equal(await page.locator('#state-badge').textContent(),'已到正规形');
    });
    await check('step, history, back, and reset remain consistent',async()=>{
      await source('(λx.x)(λy.y)');await page.locator('#step').click();
      assert.equal(await page.locator('#current-expression').textContent(),'λy.y');assert.equal(await page.locator('#step-count').textContent(),'1');
      await page.locator('#history-details summary').click();assert.equal(await page.locator('#history-list li').count(),2);
      await page.locator('#back').click();assert.equal(await page.locator('#step-count').textContent(),'0');
      await page.locator('#step').click();await page.locator('#reset').click();assert.equal(await page.locator('#step-count').textContent(),'0');
    });
    await check('capture avoidance is visible and free wire stays dashed',async()=>{
      await source('(λx.λy.x) y');await page.locator('#step').click();
      assert.equal(await page.locator('#current-expression').textContent(),'λy1.y');
      assert.equal(await page.locator('#diagram-mount [stroke-dasharray]').count(),1);
    });
    await check('automatic run and pause stop the timer',async()=>{
      await source(P.examples.find(e=>e.name==='加法 · 2 + 3').term);await page.locator('#speed').selectOption('1200');await page.locator('#run').click();
      assert.equal(await page.locator('#run-label').textContent(),'暂停');
      await page.locator('#run').click();const count=await page.locator('#step-count').textContent();
      await page.waitForTimeout(1300);assert.equal(await page.locator('#step-count').textContent(),count);
    });
    await check('Church arithmetic runs to 5',async()=>{
      await normal();assert.equal(await page.locator('#decoded').textContent(),'Church 数 5');
      assert.ok(await page.locator('#step').isEnabled());const count=await page.locator('#step-count').textContent();
      await page.locator('#step').click();assert.equal(await page.locator('#step-count').textContent(),count);assert.equal(await page.locator('#decoded').textContent(),'Church 数 5');
    });
    await check('editing during execution cancels stale timer and controls',async()=>{
      await source(P.examples.find(e=>e.name==='加法 · 2 + 3').term);await page.locator('#speed').selectOption('1200');await page.locator('#run').click();
      await page.locator('#expression').fill('λz.z');assert.ok(await page.locator('#step').isDisabled());
      assert.equal(await page.locator('#state-badge').textContent(),'已编辑 · 请转换');await page.waitForTimeout(1300);
      assert.equal(await page.locator('#step-count').textContent(),'0');
    });
    await check('bad input gives location and clears executable state',async()=>{
      await source('λx.');assert.ok(await page.locator('#error-message').isVisible());
      assert.match(await page.locator('#error-message').textContent(),/第 4 个字符/);
      assert.ok(await page.locator('#run').isDisabled());assert.equal(await page.locator('#diagram-mount svg').count(),0);
    });
    await check('long input is accepted without a character quota',async()=>{
      const text='λx.'+' '.repeat(20000)+'x';await source(text);assert.ok(await page.locator('#error-message').isHidden());assert.equal(await page.locator('#current-expression').textContent(),'λx.x');
      assert.equal(await page.locator('#char-count').textContent(),`${text.length} 字符`);
    });
    await check('a confirmed cycle stops automatic run and remains available for single stepping',async()=>{
      await source('(λx.x x)(λx.x x)');await page.locator('#speed').selectOption('180');await page.locator('#run').click();
      await page.waitForFunction(()=>document.getElementById('run-status').textContent.includes('重复归约循环'));
      assert.equal(await page.locator('#step-count').textContent(),'1');
      await page.locator('#step').click();assert.equal(await page.locator('#step-count').textContent(),'2');
    });
    await check('zoom controls and fit change SVG size',async()=>{
      await source(P.examples.find(e=>e.name==='加法 · 2 + 3').term);const w=await page.locator('#diagram-mount svg').getAttribute('width');
      await page.locator('#zoom-in').click();
      await page.waitForFunction(width=>Number(document.querySelector('#diagram-mount svg').getAttribute('width'))>width,Number(w));
      await page.locator('#zoom-out').click();await page.locator('#fit').click();
      assert.equal(await page.locator('#diagram-mount svg').getAttribute('width'),w);
    });
    await check('SVG export is a valid self-contained diagram',async()=>{
      const downloadPromise=page.waitForEvent('download');await page.locator('#export-svg').click();const download=await downloadPromise;
      await download.saveAs(path.join(artifact,'lambda-diagram.svg'));
      const svg=fs.readFileSync(path.join(artifact,'lambda-diagram.svg'),'utf8');assert.match(svg,/xmlns=/);assert.match(svg,/data-kind="abstraction"/);assert.match(svg,/<rect/);
    });
    await check('help and example selector work',async()=>{
      await page.locator('#help-toggle').click();assert.ok(await page.locator('#help-panel').isVisible());await page.locator('#help-toggle').click();
      await page.locator('#examples').selectOption(String(P.examples.findIndex(e=>e.name==='Church 数字 2')));assert.equal(await page.locator('#decoded').textContent(),'Church 数 2');
    });
    await check('challenge requires normal form and hints toggle',async()=>{
      await page.locator('#mode-challenge').click();await page.locator('#check-answer').click();
      assert.match(await page.locator('#challenge-feedback').textContent(),/先.*编写表达式/);
      assert.ok(await page.locator('#hint').isVisible());assert.equal(await page.locator('#challenge-target, #answer-toggle').count(),0);
      await page.locator('#hint-toggle').click();assert.ok(await page.locator('#hint').isHidden());
      await page.locator('#hint-toggle').click();assert.ok(await page.locator('#hint').isVisible());
    });
    await check('all five challenge flows complete through real clicks',async()=>{
      for(let i=0;i<5;i++) {
        await page.locator('#level-list button').nth(i).click();await source(P.inputSourceFor(P.levels[i]));await normal();await page.locator('#check-answer').click();
        assert.match(await page.locator('#challenge-feedback').textContent(),/完成/);
      }
      assert.equal(await page.locator('#progress-text').textContent(),'5 / 30 关已完成');
    });
    await check('alpha-equivalent user answer is accepted',async()=>{
      await page.locator('#level-list button').first().click();await source('(λz.z) (λq.q)');await page.locator('#step').click();
      await page.locator('#check-answer').click();assert.match(await page.locator('#challenge-feedback').textContent(),/完成/);
    });
    await check('incorrect normal form is rejected',async()=>{
      await source('λx.λy.x');await page.locator('#check-answer').click();assert.match(await page.locator('#challenge-feedback').textContent(),/还不是/);
    });
    await check('draft and progress survive reload',async()=>{
      await source('λa.a');await page.reload();assert.equal(await page.locator('#expression').inputValue(),'λa.a');
      assert.equal(await page.locator('#progress-text').textContent(),'5 / 30 关已完成');
    });
    await check('desktop has no horizontal overflow and controls are visible',async()=>{
      await page.locator('#mode-free').click();await source(P.examples.find(e=>e.name==='加法 · 2 + 3').term);await page.locator('#history-details').evaluate(el=>el.open=false);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:path.join(artifact,'desktop.png'),fullPage:true});
    });
    await check('mobile touch input and controls stay within viewport',async()=>{
      await page.setViewportSize({width:390,height:844});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      for(const id of ['convert','run','step','back','reset','export-svg']) {const b=await page.locator('#'+id).boundingBox();assert.ok(b.x>=0&&b.x+b.width<=391,id);}
      await page.locator('#expression').fill('x.x');await page.locator('#expression').evaluate(el=>{el.focus();el.setSelectionRange(0,0);});
      await page.locator('[data-insert="λ"]').tap();await page.locator('#convert').tap();assert.equal(await page.locator('#decoded').textContent(),'I · 恒等函数');
      await page.screenshot({path:path.join(artifact,'mobile.png'),fullPage:true});
    });
    await check('mobile challenge layout has no overflow',async()=>{
      await page.locator('#mode-challenge').click();await page.locator('#level-list button').last().click();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:path.join(artifact,'mobile-challenge.png'),fullPage:true});
    });
    await check('long variable label cannot escape diagram',async()=>{
      await page.locator('#mode-free').click();await source('variable'.repeat(100));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(await page.locator('#diagram-mount text').evaluate(el=>[...el.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('')),'variable'.repeat(100));
    });
    await check('offline built HTML runs without network requests',async()=>{
      const offline=await context.newPage();const requests=[];
      offline.on('pageerror',e=>errors.push(e.message));offline.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
      await offline.goto(pathToFileURL(path.resolve(__dirname,'../dist/lambda-lab.html')).href);
      // 离线页是后台标签页时 requestAnimationFrame 会被节流，表达式区迟迟不回填，先激活再点。
      await offline.bringToFront();
      await offline.locator('#step').click();
      assert.equal(await offline.locator('#current-expression').textContent(),'λy.y');
      assert.deepEqual(requests,[]);await offline.close();
    });
    await check('inaccessible storage does not break calculation',async()=>{
      const isolated=await browser.newContext();await isolated.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw Error('storage unavailable');}});});
      const p=await isolated.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.bringToFront();await p.locator('#step').click();
      assert.equal(await p.locator('#current-expression').textContent(),'λy.y');await isolated.close();
    });
    await check('the Lambda interpreter runs in the normal editor and its result survives reload',async()=>{
      await source('(λx.λy.x) y');
      await page.locator('summary').filter({hasText:'用 λ 解释 λ'}).click();
      await page.locator('#compile-meta-lambda').click();
      assert.equal(await page.locator('#current-expression').textContent(),'(λx.λy.x) y');
      assert.equal(await page.locator('#fast-run').isDisabled(),true);
      await page.locator('#convert').click();
      await page.locator('#reduction-order').selectOption('normal');
      await page.locator('#fast-run').click();
      await page.waitForFunction(()=>document.getElementById('decoded').textContent==='解释器结果：λx0.y');
      assert.ok(Number(await page.locator('#step-count').textContent())>1);
      const savedSteps=await page.locator('#step-count').textContent();
      await page.locator('#save-state').click();
      await page.reload();
      await page.waitForFunction(steps=>document.getElementById('decoded').textContent==='解释器结果：λx0.y'&&document.getElementById('step-count').textContent===steps,savedSteps);
      assert.equal(await page.locator('#decoded').textContent(),'解释器结果：λx0.y');
    });
    await check('pasting a generated interpreter with a trailing function evaluates the complete input',async()=>{
      await page.locator('#function-name').fill('succ');
      await page.locator('#function-source').fill('λn f x.n f (f x)');
      await page.locator('#function-add').click();
      await page.waitForFunction(()=>document.getElementById('function-list').textContent.includes('succ'));
      const generated=await page.evaluate(()=>LambdaMeta.compile('succ 2'));
      await source(generated+' ((λn f x.n f (f x)) 2)');
      await page.locator('#reduction-order').selectOption('applicative');
      await page.locator('#reduction-direction').selectOption('right');
      await page.locator('#fast-run').click();
      await page.waitForFunction(()=>document.getElementById('decoded').textContent==='解释器结果：丘奇数 27');
      assert.equal(await page.locator('#reduction-order').inputValue(),'normal');
      assert.equal(await page.locator('#reduction-direction').inputValue(),'left');
      const count=Number(await page.locator('#step-count').textContent());
      assert.equal(await page.locator('#history-count').textContent(),`${count} 次替换`);
      await page.locator('#history-details').evaluate(details=>details.open=true);
      await page.locator('#history-list li').last().getByRole('button',{name:'查看此步'}).click();
      assert.ok(await page.locator('#history-list li').last().locator('code').textContent());
    });
    await check('the interpreter preserves the numeric encoding and shows the decoded Lambda expression',async()=>{
      await page.locator('#number-encoding').selectOption('decimal');
      await page.locator('#expression').fill('(λx.x) 2');await page.locator('#convert').click();await page.locator('#step').click();
      assert.equal(await page.locator('#decoded').textContent(),'小数 2');
      const direct=await page.locator('#current-expression').textContent();
      const compile=page.locator('#compile-meta-lambda');
      if(!await compile.isVisible())await page.locator('summary').filter({hasText:'用 λ 解释 λ'}).click();
      await compile.click();
      assert.equal(await page.locator('#number-encoding').inputValue(),'decimal');
      await page.locator('#convert').click();await page.locator('#fast-run').click();
      await page.waitForFunction(()=>document.getElementById('decoded').textContent==='解释器结果：小数 2');
      await page.locator('#interpreted-result summary').click();
      await page.waitForFunction(()=>document.getElementById('interpreted-expression').textContent.length>0);
      const decoded=await page.locator('#interpreted-expression').textContent();
      assert.ok(C.equal(C.parse(decoded),C.parse(direct)));
      await page.locator('#back').click();assert.ok(await page.locator('#interpreted-result').isHidden());
      await page.locator('#step').click();assert.ok(await page.locator('#interpreted-result').isVisible());
      await page.locator('#mode-challenge').click();assert.ok(await page.locator('#interpreted-result').isHidden());assert.ok(await page.locator('#normal-form').isHidden());
      assert.equal(await page.locator('#decoded').textContent(),'');assert.equal(await page.locator('#current-expression').textContent(),'—');assert.equal(await page.locator('#expression').inputValue(),'');assert.ok(await page.locator('#run').isDisabled());
    });
    await check('restoring the old interpreter runs the pasted example without any saved functions',async()=>{
      const legacy=fs.readFileSync(path.join(__dirname,'fixtures/meta-lambda-legacy.txt'),'utf8');
      const isolated=await browser.newContext();
      try{
        const restored=await isolated.newPage();
        restored.on('pageerror',e=>errors.push(e.message));
        await restored.addInitScript(({draft,original})=>{
          const key='lambda-lab-v2';
          if(!localStorage.getItem(key)||sessionStorage.getItem('legacy-fixture-installed'))return;
          const snapshot=JSON.parse(localStorage.getItem(key));
          snapshot.draft=draft;
          snapshot.session={original,steps:0,dirty:false,halt:''};
          snapshot.view.strategy='applicative';snapshot.view.direction='right';
          localStorage.setItem(key,JSON.stringify(snapshot));
          sessionStorage.setItem('legacy-fixture-installed','1');
        },{draft:legacy,original:C.parse(legacy)});
        await restored.goto(base);
        await restored.reload();
        assert.equal(await restored.locator('#function-count').textContent(),'0 个函数');
        await restored.locator('#fast-run').click();
        await restored.waitForFunction(()=>document.getElementById('decoded').textContent==='解释器结果：丘奇数 27');
      }finally{await isolated.close();}
    });
    await check('no browser JavaScript errors',async()=>assert.deepEqual(errors,[]));
    console.log(`Browser checks: ${passed} passed, 0 failed.`);
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
