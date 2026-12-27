const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
let pw;
try { pw = require('playwright'); }
catch { pw = require(path.resolve(path.dirname(process.execPath), '../node_modules/playwright')); }

const url = pathToFileURL(path.resolve(__dirname, '../dist/lambda-lab.html')).href;
async function openPage(browser) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    // Hold the archive after its final timeline read, before any file is written.
    let api;
    Object.defineProperty(window, 'LambdaSaveTimeline', {
      configurable: true,
      get() { return api; },
      set(value) {
        api = value;
        const create = api.create;
        api.create = options => {
          const journal = create(options);
          const importTimeline = journal.importTimeline;
          journal.importTimeline = async (...args) => {
            if (window.holdImport) await new Promise(resolve => { window.finishImport = resolve; });
            return importTimeline(...args);
          };
          const list = journal.list;
          journal.list = async () => {
            const data = await list();
            if (window.holdRead) {
              window.holdRead = false;
              await new Promise((resolve, reject) => {
                window.finishRead = fail => fail ? reject(Error('模拟读取失败')) : resolve();
              });
            }
            return data;
          };
          return journal;
        };
      }
    });
    window.backups = [];
    window.exported = [];
    window.LambdaAndroid = {
      saveFile(name, content) { window.exported.push(content); },
      saveFileConfirmed(name, text) { window.backups.push(JSON.parse(text)); return true; }
    };
  });
  await page.goto(url);
  await edit(page, 'oldDraft');
  return page;
}

async function edit(page, draft) {
  await page.fill('#expression', draft);
  await page.waitForFunction(text => JSON.parse(localStorage.getItem('lambda-lab-v2'))?.draft === text, draft);
}

async function startBackup(page, button) {
  await page.evaluate(() => { window.holdRead = true; });
  await page.click(button);
  await page.waitForFunction(() => !!window.finishRead);
}

async function archiveFor(page) {
  await edit(page, 'importedDraft');
  await page.click('#export-state');
  await page.waitForFunction(() => window.exported.length);
  const buffer = Buffer.from(await page.evaluate(() => window.exported[0]));
  assert.ok(JSON.parse(buffer).recordingTimeline.entries.length);
  await edit(page, 'beforeImport');
  await page.click('#save-state');
  return {name:'timeline.json', mimeType:'application/json', buffer};
}

async function verifyImport(browser) {
  const page = await openPage(browser);
  try {
    const file = await archiveFor(page);
    await page.evaluate(() => { window.holdImport = true; });
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForFunction(() => !!window.finishImport);
    assert.equal(await page.evaluate(() => document.body.inert), true);
    await page.locator('#expression').evaluate(editor => editor.focus());
    await page.keyboard.type('duringImport');
    assert.equal(await page.inputValue('#expression'), 'beforeImport');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lambda-lab-v2')).draft), 'beforeImport');
    await page.evaluate(() => window.finishImport());
    await page.waitForFunction(() => !document.body.inert && document.querySelector('#save-feedback').textContent.includes('存档已导入'));
    assert.equal(await page.inputValue('#expression'), 'importedDraft');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#expression').value === 'importedDraft');
    console.log('PASS slow timeline import blocks editing until the new state is committed');
  } finally { await page.close(); }
}

async function verifyFileRead(browser) {
  const context = await browser.newContext();
  const page = await openPage(context);
  try {
    const file = await archiveFor(page);
    await page.evaluate(() => {
      const read = File.prototype.text;
      File.prototype.text = async function() {
        window.reads = (window.reads || 0) + 1;
        await new Promise((resolve, reject) => {
          window.finishFile = fail => fail ? reject(Error('模拟文件读取失败')) : resolve();
        });
        return read.call(this);
      };
    });
    // Start within the same event as the edit, before debounce. An interrupted
    // import must not cost the user the last input even if the page closes.
    await page.evaluate(() => {
      const editor = document.querySelector('#expression');
      editor.value = 'pendingBeforeImport';
      editor.dispatchEvent(new Event('input', {bubbles:true}));
      const transfer = new DataTransfer();
      transfer.items.add(new File(['{}'], 'slow.json'));
      const input = document.querySelector('#import-file');
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
    });
    await page.waitForFunction(() => !!window.finishFile);
    assert.equal(await page.evaluate(() => document.body.inert), true);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lambda-lab-v2')).draft), 'pendingBeforeImport');
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForFunction(() => document.querySelector('#save-feedback').textContent.includes('正在备份'));
    assert.equal(await page.evaluate(() => window.reads), 1);
    await page.evaluate(() => window.finishFile(true));
    await page.waitForFunction(() => !document.body.inert && document.querySelector('#save-feedback').textContent.includes('模拟文件读取失败'));
    await edit(page, 'afterReadError');
    console.log('PASS pending draft saved before file read, duplicate blocked and failed read unlocks editor');

    await page.locator('#import-file').setInputFiles(file);
    await page.waitForFunction(() => window.reads === 2);
    const peer = await page.context().newPage();
    await peer.goto(url);
    await peer.waitForFunction(() => document.querySelector('#expression').value === 'afterReadError');
    await edit(peer, 'newerTabDraft');
    await page.evaluate(() => window.finishFile(false));
    await page.waitForFunction(() => !document.body.inert && document.querySelector('#save-feedback').textContent.includes('另一个页面'));
    assert.equal(await page.inputValue('#expression'), 'afterReadError');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lambda-lab-v2')).draft), 'newerTabDraft');
    await peer.close();
    console.log('PASS concurrent save from another tab survives a delayed import');
  } finally { await context.close(); }
}

async function verifyAbort(browser) {
  const page = await openPage(browser);
  try {
    const file = await archiveFor(page);
    const saved = await page.evaluate(async () => {
      const add = IDBObjectStore.prototype.add, set = Storage.prototype.setItem;
      let transaction;
      IDBObjectStore.prototype.add = function(...args) {
        transaction = this.transaction;
        return add.apply(this, args);
      };
      Storage.prototype.setItem = function(key, value) {
        set.call(this, key, value);
        if (key === 'lambda-lab-v2' && JSON.parse(value).draft === 'importedDraft') {
          transaction.abort();
          window.aborted = true;
          Storage.prototype.setItem = set;
          IDBObjectStore.prototype.add = add;
        }
      };
      return {...localStorage};
    });
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForFunction(() => window.aborted && !document.body.inert && document.querySelector('#save-feedback').textContent.includes('导入失败'));
    assert.deepEqual(await page.evaluate(() => ({...localStorage})), saved);
    assert.equal(await page.inputValue('#expression'), 'beforeImport');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#expression').value === 'beforeImport');
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForFunction(() => document.querySelector('#expression').value === 'importedDraft');
    console.log('PASS late transaction abort rolls back autosave, recovery keys and checkpoint, then retry works');
  } finally { await page.close(); }
}

async function verifySwitch(browser) {
  const page = await openPage(browser);
  try {
    await page.click('#mode-versions');
    await startBackup(page, '[data-version-select="0.7.2"]');
    await page.keyboard.press('Escape');
    await edit(page, 'afterClosingDialog');
    await page.evaluate(() => window.finishRead(false));
    await page.waitForFunction(() => !document.querySelector('#version-error').hidden || window.backups.length);
    assert.equal(page.url(), url);
    assert.equal(await page.evaluate(() => window.backups.length), 0);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#expression').value === 'afterClosingDialog');
    console.log('PASS closing the version picker cancels pending navigation and retains edits');
  } finally { await page.close(); }
}

async function verifyReplay(browser) {
  const page = await openPage(browser);
  try {
    await page.click('#save-state');
    await edit(page, 'afterCheckpoint');
    await page.evaluate(() => {
      const decode = LambdaSnapshot.decodeAsync;
      LambdaSnapshot.decodeAsync = async (...args) => {
        await new Promise(resolve => { window.resumeReplay = resolve; });
        return decode(...args);
      };
    });
    await page.click('#restore-state');
    await page.waitForFunction(() => !!window.resumeReplay);
    assert.equal(await page.evaluate(() => document.body.inert), true);
    await page.evaluate(() => window.resumeReplay());
    await page.waitForFunction(() => !document.body.inert && document.querySelector('#expression').value === 'oldDraft');
    await page.addInitScript(() => {
      let api;
      Object.defineProperty(window, 'LambdaSnapshot', {
        configurable:true, get() { return api; }, set(value) {
          api = value;
          const decode = api.decodeAsync;
          api.decodeAsync = async (...args) => {
            await new Promise(resolve => { window.resumeBoot = resolve; });
            return decode(...args);
          };
        }
      });
    });
    await page.reload();
    await page.waitForFunction(() => !!window.resumeBoot);
    assert.equal(await page.evaluate(() => document.body.inert), true);
    await page.evaluate(() => window.resumeBoot());
    await page.waitForFunction(() => !document.body.inert && document.querySelector('#expression').value === 'oldDraft');
    await edit(page, 'afterBoot');
    console.log('PASS checkpoint and startup replay block editing and release controls after apply');
  } finally { await page.close(); }
}

async function verifyConflict(browser, button) {
  const page = await openPage(browser);
  try {
    await startBackup(page, button);
    await edit(page, 'newDraft');
    await page.evaluate(() => window.finishRead(false));
    await page.waitForFunction(() => window.backups.length || document.querySelector('#save-feedback').textContent.includes('备份期间'));
    assert.equal(await page.evaluate(() => window.backups.length), 0, button + ' exported a stale backup');
    assert.equal(await page.inputValue('#expression'), 'newDraft');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#expression').value === 'newDraft');
    console.log('PASS', button, 'preserves edits across reload');
  } finally { await page.close(); }
}

async function verifyPendingEdit(browser) {
  const page = await openPage(browser);
  try {
    await startBackup(page, '#clear-all');
    await page.evaluate(() => {
      const editor = document.querySelector('#expression');
      editor.value = 'pendingDraft';
      editor.dispatchEvent(new Event('input', {bubbles:true}));
      // Resume within this event turn, before the autosave timer can fire.
      window.finishRead(false);
    });
    await page.waitForFunction(() => document.querySelector('#save-feedback').textContent.includes('备份期间'));
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('lambda-lab-v2')).draft === 'pendingDraft');
    assert.equal(await page.evaluate(() => window.backups.length), 0);
    console.log('PASS pending input is preserved and autosaved');
  } finally { await page.close(); }
}

async function verifyCheckpoint(browser) {
  const page = await openPage(browser);
  try {
    await startBackup(page, '#load-default-state');
    await page.click('#save-state');
    await page.evaluate(() => window.finishRead(false));
    await page.waitForFunction(() => document.querySelector('#save-feedback').textContent.includes('备份期间'));
    assert.equal(await page.evaluate(() => window.backups.length), 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lambda-lab-checkpoint-v2')).draft), 'oldDraft');
    console.log('PASS checkpoint created while backing up is preserved');
  } finally { await page.close(); }
}

async function verifyRetry(browser) {
  const page = await openPage(browser);
  try {
    await startBackup(page, '#clear-all');
    await page.click('#load-default-state');
    await page.waitForFunction(() => document.querySelector('#save-feedback').textContent.includes('正在备份'));
    await page.evaluate(() => window.finishRead(true));
    await page.waitForFunction(() => document.querySelector('#save-feedback').textContent.includes('模拟读取失败'));
    assert.equal(await page.inputValue('#expression'), 'oldDraft');
    assert.equal(await page.evaluate(() => window.backups.length), 0);
    await edit(page, 'retryDraft');
    await page.click('#clear-all');
    await page.waitForFunction(() => document.querySelector('#expression').value === '' && !document.querySelector('#clear-all').disabled);
    assert.deepEqual(await page.evaluate(() => window.backups.map(save => save.draft)), ['retryDraft']);
    console.log('PASS concurrent requests rejected and retry works after failed read');
  } finally { await page.close(); }
}

(async () => {
  const browser = await pw.chromium.launch();
  try {
    await verifyFileRead(browser);
    await verifyAbort(browser);
    await verifyReplay(browser);
    await verifySwitch(browser);
    await verifyImport(browser);
    await verifyConflict(browser, '#clear-all');
    await verifyConflict(browser, '#load-default-state');
    await verifyPendingEdit(browser);
    await verifyCheckpoint(browser);
    await verifyRetry(browser);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
