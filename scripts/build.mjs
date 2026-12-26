import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import buildGuideNames from './build-guide-names.cjs';
import buildVersions from './build-versions.mjs';
const base = fileURLToPath(new URL('../', import.meta.url));
buildGuideNames();
let html = await readFile(base+'index.html', 'utf8');
const css = await readFile(base+'src/style.css', 'utf8');
html = html.replace('<link rel="stylesheet" href="src/style.css">', `<style>\n${css}\n</style>`);
for (const name of ['replay-guard','core','natural-compare','function-reduction','custom-reduction','trace','mixed-reduction','random-reduction','run-guard','lazy-eval','meta-lambda','decimal','numeric','digit-numbers','data-encoding','palette','diagram','diagram-view','polynomial','sequences','recursive-sequences','boolean-circuits','list-operations','guide-name-data','guide-names','presets','guide-polynomial','guide-advanced','guide-details','guide-pairs','guide','challenges','library','snapshot','download','default-state','storage-scope','save-timeline','workspace-tools','definitions','viewport','encoding-table','data-encoding-editor','input-format-editor','combinator-compiler','parameter-compiler','combinator-guide','example-library','versions','vendor/html2canvas.min','interface-video','history-video','app']) {
  const js = await readFile(base+`src/${name}.js`, 'utf8');
  html = html.replace(`<script src="src/${name}.js"></script>`, `<script>\n${js}\n</script>`);
}
const replayHTML=html.replace('<script src="src/replay-template.js"></script>','');
const replayScript='window.LambdaReplayHTML='+JSON.stringify(replayHTML).replaceAll('<','\\u003c')+';';
await writeFile(base+'src/replay-template.js',replayScript);
html=html.replace('<script src="src/replay-template.js"></script>','<script>\n'+replayScript+'\n</script>');
await mkdir(base+'dist', { recursive:true });
await writeFile(base+'dist/lambda-lab.html', html);
await buildVersions(base);
console.log(`Built dist/lambda-lab.html (${Buffer.byteLength(html)} bytes), no external dependencies.`);
