const test=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFileSync,readdirSync}=require('node:fs');
const root=require('node:path').join(__dirname,'..');
test('the manual workflow runs every browser script and the separate hints mode exactly once',()=>{
  const script=require('../package.json').scripts['test:browser'];
  const [node,file]=script.split(' ');
  assert.equal(node,'node');
  const list=execFileSync(process.execPath,[file,'--list'],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/);
  const expected=readdirSync(__dirname).filter(f=>f.endsWith('browser.cjs')).map(f=>'tests/'+f);
  expected.push('tests/challenges-browser.cjs --hints-only');
  assert.deepEqual(list.sort(),expected.sort());
  const workflow=readFileSync(root+'/.github/workflows/manual-test.yml','utf8');
  assert.equal(workflow.match(/- run: npm run test:browser\s*$/gm)?.length,1);
  assert.doesNotMatch(workflow,/node tests\/[^ ]*browser\.cjs/);
});
