import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export default async function buildVersions(base){
  const {CURRENT,releases}=require('../src/versions.js'),[manager,isolation]=await Promise.all(['src/versions.js','src/version-storage.js'].map(file=>readFile(path.join(base,file),'utf8')));let bytes=0;
  for(const {version} of releases.filter(entry=>entry.version!==CURRENT)){
    let html=await readFile(path.join(base,'versions',version+'.source.txt'),'utf8');
    html=html.replace(/<script>([\s\S]*?)<\/script>/g,(block,script)=>script.includes('root.LambdaVersions=API')?'':block);
    html=html.replace(/<html([^>]*)>/,(_,attributes)=>`<html${attributes.replace(/\sdata-game-version="[^"]*"/g,'')} data-game-version="${version}">`);
    const patch=(needle,replacement)=>{if(!html.includes(needle))throw Error('历史版本缺少安全适配位置：'+needle);html=html.replace(needle,()=>replacement);};
    patch('</head>',`<script>\n${isolation}\n</script><script>\n${manager}\n</script></head>`);
    if(!html.includes('prepareVersionSwitch:'))patch('return {expand:t=>L.expand(t,functions),','return {prepareVersionSwitch:()=>{if(restoring||replayController)throw new C.LambdaError("正在恢复存档，请稍后再切换版本。");clearTimeout(saveTimer);const snapshot=captured(),archive=S.encodeBackup(snapshot,checkpoint);storeSnapshot(snapshot);lastCaptured=signature(snapshot);return archive;},expand:t=>L.expand(t,functions),');
    if(!html.includes('window.LambdaVersions.init({beforeSwitch:'))patch('  workspace.restoreInitial().then(restored=>{','  window.LambdaVersions.init({beforeSwitch:()=>{stop();cancelRewind();cancelConversion();if(valueJob)clearValue();return workspace.prepareVersionSwitch();}});\n  workspace.restoreInitial().then(restored=>{');
    for(const folder of ['versions','dist/versions']){await mkdir(path.join(base,folder),{recursive:true});await writeFile(path.join(base,folder,version+'.html'),html);}bytes+=Buffer.byteLength(html);
  }return bytes;
}
