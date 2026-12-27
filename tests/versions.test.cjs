const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const V=require('../src/versions.js');
test('version record matches the actual application and provides both built offline programs',()=>{
 assert.equal(V.CURRENT,require('../package.json').version);assert.deepEqual(V.releases.map(item=>item.version),['0.7.3','0.7.2','0.7.1','0.7.0','0.6.6','0.6.5','0.6.4','0.6.3','0.6.2','0.6.1','0.6.0','0.5.3','0.5.2','0.5.1']);
 assert.ok(V.releases[0].notes.some(text=>text.includes('组合子')));assert.ok(V.releases[0].notes.some(text=>text.includes('存档')));
 for(const file of ['../versions/0.5.1.html','../dist/versions/0.5.1.html']){const html=fs.readFileSync(path.join(__dirname,file),'utf8');assert.match(html,/data-game-version="0.5.1"/);assert.match(html,/lambda-lab-release:/);assert.match(html,/prepareVersionSwitch/);assert.match(html,/LambdaVersions.init/);assert.ok(!html.includes('<script src='));}
});
test('switch links preserve arbitrary save numbers and return to the actual source entry',()=>{
 for(const href of ['http://127.0.0.1:4189/?recover=%7B1%2B1%7D','http://localhost/dist/lambda-lab.html?recover=3.%7B1415926%7D','file:///D:/game/lambda-lab.html?recover=2']){
  const old=new URL(V.targetURL('0.5.1',href));assert.ok(old.pathname.endsWith('/versions/0.5.1.html'));assert.equal(old.searchParams.get('recover'),new URL(href).searchParams.get('recover'));assert.equal(V.targetURL(V.CURRENT,old.href),new URL(href).href);
 }
 assert.throws(()=>V.targetURL('0.1.0','http://localhost/'),/不可用/);
 const back=new URL(V.targetURL(V.CURRENT,'http://localhost/versions/0.5.1.html?return=https://example.com/&recover=2'));assert.equal(back.origin,'http://localhost');assert.equal(back.searchParams.get('recover'),'2');
});
