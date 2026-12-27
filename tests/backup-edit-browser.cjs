const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
let pw;
try { pw = require('playwright'); }
catch { pw = require(path.resolve(path.dirname(process.execPath), '../node_modules/playwright')); }

const url = pathToFileURL(path.resolve(__dirname, '../dist/lambda-lab.html')).href;
async function openPage(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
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
    window.LambdaAndroid = {
      saveFile() {},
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

(async () => {
  const browser = await pw.chromium.launch();
  try {
    const results = await Promise.allSettled(['#clear-all', '#load-default-state'].map(button => verifyConflict(browser, button)));
    for (const result of results) if (result.status === 'rejected') console.error(result.reason);
    assert.ok(results.every(result => result.status === 'fulfilled'));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
