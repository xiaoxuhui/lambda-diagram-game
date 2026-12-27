import {spawn} from 'node:child_process';
import {readdirSync, mkdirSync, mkdtempSync, createWriteStream, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const suites = readdirSync(join(root, 'tests')).sort()
  .filter(name => /(?:^|-)browser[.]cjs$/.test(name))
  .map(name => ['tests/' + name]);
suites.push(['tests/challenges-browser.cjs', '--hints-only']);
if (suites.length < 80) throw Error('Expected at least 79 browser scripts and the challenge hints run');
const args = process.argv.slice(2);
if (args.includes('--list')) {
  console.log(suites.map(s => s.join(' ')).join('\n'));
} else {
  const jobs = Number(args.find(a => a.startsWith('--jobs='))?.slice(7) ?? 2);
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 4) throw Error('Use --jobs=1 to --jobs=4');
  const parent = process.env.BROWSER_TEST_REPORT_DIR || join(root, 'tests', 'artifacts');
  mkdirSync(parent, {recursive:true});
  const dir = mkdtempSync(join(parent, 'browser-'));
  console.log('Browser logs:', dir);
  let next = 0;
  const results = [];
  async function worker() {
    while (next < suites.length) {
      const index = next++, command = suites[index];
      const name = command[1] ? 'hints' : command[0].slice(6, -4);
      const log = createWriteStream(join(dir, name + '.log'), {flags:'wx'});
      const start = Date.now();
      const child = spawn(process.execPath, command, {cwd:root, stdio:['ignore','pipe','pipe'], timeout:1200000});
      child.stdout.pipe(log, {end:false});
      child.stderr.pipe(log, {end:false});
      child.on('error', error => log.write(String(error)));
      const result = await new Promise(resolve => child.once('close', (code,signal) =>
        log.end(() => resolve({command:command.join(' '), code, signal, ms:Date.now()-start}))));
      results.push(result);
      writeFileSync(join(dir, 'results.json'), JSON.stringify(results, null, 2));
      console.log(results.length + '/' + suites.length, result.code === 0 ? 'PASS' : 'FAIL', result.command);
    }
  }
  await Promise.all(Array.from({length:jobs},worker));
  const failures = results.filter(test => test.code !== 0);
  console.log('Browser checks:', results.length - failures.length, 'passed,', failures.length, 'failed');
  if (failures.length || results.length !== suites.length) process.exitCode = 1;
}
