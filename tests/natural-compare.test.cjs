const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),N=require('../src/natural-compare.js'),P=require('../src/presets.js'),G=require('../src/guide.js'),L=require('../src/library.js');
const normal=source=>{const result=C.normalize(C.parse(source),10000);assert.equal(result.status,'normal');return result;};
test('the shared natural comparison implements <= including both zero and equality boundaries',()=>{
  for(let m=0;m<=7;m++)for(let n=0;n<=7;n++){
    const result=normal('('+N.closedSource+') '+m+' '+n);
    assert.ok(C.equal(result.term,C.parse(m<=n?'λa.λb.a':'λa.λb.b')),`${m} <= ${n}`);
  }
});
test('the public comparison actually calls subtraction and zero-test',()=>{
  assert.equal(N.source,'λm.λn.iszero (sub m n)');
  const terms=L.add(L.add(L.add([],'pred','λn.λf.λx.n (λg.λh.h (g f)) (λu.x) (λu.u)'),'sub','λm.λn.n pred m'),'iszero','λn.n (λx.(λa.λb.b)) (λa.λb.a)');
  const shared=L.expand(C.parse(N.source),terms);assert.ok(C.equal(shared,C.parse(N.closedSource)));
});
test('basic comparison, division, inverse search and sequences expose one identical leq definition',()=>{
  const docs=P.examples.map(example=>({example,doc:G.lesson(example)})),comparisons=docs.filter(({doc})=>doc.symbols.some(fn=>fn.name==='leq'));
  assert.ok(comparisons.some(({example})=>example.name.startsWith('比较')));assert.ok(comparisons.some(({example})=>example.name.startsWith('序对除法')));assert.ok(comparisons.some(({example})=>example.name.startsWith('对数')));assert.ok(comparisons.some(({example})=>example.sequenceId==='A000040'));
  const source=comparisons[0].doc.symbols.find(fn=>fn.name==='leq').source;
  for(const {example,doc}of docs)for(const fn of doc.symbols){assert.ok(!/^atmost\d*$|^leq\d+$/.test(fn.name),example.name+': '+fn.name);if(fn.name==='leq')assert.equal(fn.source,source,example.name);}
  const definitions=G.lesson(P.examples.find(example=>example.name.startsWith('比较'))).symbols,functions=L.importDefinitions([],definitions,null,{exact:true}).functions;
  for(const [m,n]of [[0,0],[0,4],[4,0],[2,3],[3,2],[3,3]])assert.ok(C.equal(C.normalize(L.expand(C.parse(`leq ${m} ${n}`),functions),10000).term,C.parse(m<=n?'λa.λb.a':'λa.λb.b')));
});
