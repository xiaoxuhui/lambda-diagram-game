const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),Compiler=require('../src/combinator-compiler.js'),Guide=require('../src/combinator-guide.js'),D=require('../src/definitions.js');
const sources=['λx.x','λa.λb.a','λa.λb.b','λx.f (g x)','λx.f x a','λx.f x (g x)','λx.f x x','λx.f x','λx.λx.x','λx.(λy.x y)','(λx.λy.x) y','λx.λy.h (f x y) (g x y)','0','1','2','3'];
for(const [basis,allowed] of [['ski',['s','k','i']],['bcski',['b','c','s','k','i']],['bckwi',['b','c','k','w','i']]])for(const specialize of [false,true])test(`${basis}, special ${specialize}: target basis, beta normal forms, hygiene and paste program`,async()=>{
 for(const source of sources){
  const term=C.parse(source),result=await Compiler.compileTerm(term,{basis,specialize,explain:!specialize});
  assert.ok(result.used.every(name=>allowed.includes(name)),source);assert.ok(!result.source.includes('λ'));
  const expanded=L.expand(result.term,result.definitions),normal=C.normalize(expanded,100000),before=C.normalize(term,10000);
  assert.equal(normal.status,'normal',source);assert.ok(C.equal(normal.term,before.term),source);
  assert.deepEqual([...C.freeVars(expanded)].sort(),[...C.freeVars(term)].sort(),source);
  const paste=await D.prepare(Guide.bundle(result),[]),decoded=L.expand(paste.compiled.term,paste.functions);assert.ok(C.equal(decoded,expanded));
 }
 assert.equal((await Compiler.compileTerm(C.parse('λx.x'),{basis,specialize})).source,'i');
});
test('each recorded abstraction step is valid and matches the actual compiler result',async()=>{
 for(const method of Guide.methods.filter(m=>!['parameters','interpreter'].includes(m.id))){
  const term=C.parse('λx.p (f x) (g x)'),result=await Compiler.compileTerm(term,{basis:method.id,specialize:false,explain:true});
  assert.ok(result.steps.length,method.id);
  const catalog=Compiler.catalog().map(d=>({name:method.id==='turner'?({phi:"s'",e:"b'",cp:"c'"}[d.key]??d.name):d.name,term:C.parse(d.source)}));
  for(const event of result.steps){
   const from=C.parse(event.body),before=event.kind==='abstract'?C.L(event.param,from):from;
   const actual=C.normalize(L.expand(C.parse(event.result),catalog),20000),expected=C.normalize(L.expand(before,catalog),20000);
   assert.equal(actual.status,'normal');assert.ok(C.equal(actual.term,expected.term),method.id+' '+event.rule+' '+event.body);
  }
 }
});
test('tutorial basis recipes and iota calculation preserve behavior',()=>{
 const functions=Compiler.catalog().map(d=>({name:d.name,term:C.parse(d.source)}));
 for(const [key,source] of [['i','s k k'],['i','w k'],['b','s (k s) k'],['c','s (b b s) (k k)'],['w','s s (s k)'],['s','b (b w) (b c (b b))'],['i','iota iota'],['k','iota (iota (iota iota))'],['s','iota (iota (iota (iota iota)))']]){
  const result=C.normalize(L.expand(C.parse(source),functions),10000);assert.equal(result.status,'normal');assert.ok(C.equal(result.term,functions.find(f=>f.name===key).term),key+' '+source);
 }
});
test('I bases support cancellation and all collision policies without evaluating the program',async()=>{
 for(const basis of ['ski','bcski','bckwi']){
  const funcs=L.add([],'i','λx.λy.x');await assert.rejects(Compiler.compileTerm(C.parse('λx.x'),{basis,functions:funcs}),/重名/);
  for(const collision of ['rename','replace','reuse']){const result=await Compiler.compileTerm(C.parse('λx.x'),{basis,functions:funcs,collision});assert.equal(result.source,collision==='rename'?'i2':'i');}
  const abort=new AbortController();abort.abort();await assert.rejects(Compiler.compileTerm(C.parse('λx.x'),{basis,signal:abort.signal}),{name:'AbortError'});
  const normalize=C.normalize,step=C.step;try{C.normalize=C.step=()=>{throw Error('do not run');};assert.ok((await Compiler.compileTerm(C.parse('(λx.x x) (λx.x x)'),{basis})).source);}finally{C.normalize=normalize;C.step=step;}
 }
});
test('K and iota use ordinary combinator names, independent of boolean names',async()=>{
 assert.equal((await Compiler.compileTerm(C.parse('λa.λb.a'))).source,'k');
 assert.equal((await Compiler.compileTerm(C.parse('λa.λb.a'),{functions:L.add([],'true','λa.λb.a')})).source,'k');
 assert.equal(Compiler.catalog().find(d=>d.key==='iota').name,'iota');
 const old=L.add([],'ι',Compiler.catalog().find(d=>d.key==='iota').source),result=await Compiler.compileTerm(C.parse('λx.x'),{basis:'iota',functions:old});
 assert.ok(result.used.includes('iota'));assert.ok(C.equal(old[0].term,C.parse(Compiler.catalog().find(d=>d.key==='iota').source)));
});
test('alternating I bases reuses the same recipes and definitions',async()=>{
 for(const source of ['λx.x','λa.λb.b','λx.f x x','λx.f (g x)']){
  let term=C.parse(source),functions=[];const emitted=new Map();
  for(let round=0;round<12;round++){const basis=['ski','bcski','bckwi'][round%3],result=await Compiler.compileTerm(term,{basis,functions});if(emitted.has(basis))assert.equal(result.source,emitted.get(basis));emitted.set(basis,result.source);functions.push(...result.definitions);term=L.expand(result.term,functions);}
 }
});
test('guide rules belong to the selected target basis, including each iota recipe',()=>{
 const known=new Set(['b','c','k','w','s','i','iota','a']),functions=Compiler.catalog().map(d=>({name:d.name,term:C.parse(d.source)}));
 for(const basis of ['sk','ski','bcsk','bcski','bckw','bckwi','iota']){
  const method=Guide.methods.find(m=>m.id===basis),entries=Guide.rulesForBasis(basis);assert.ok(entries.length>1);
  for(const entry of entries){if(entry.id==='primitive')continue;for(const side of ['before','after']){const names=[...C.freeVars(C.parse(entry[side]))].filter(name=>known.has(name));assert.ok(names.every(name=>method.keys.includes(name)),basis+' '+entry.id+' '+side+' '+entry[side]);}}
  const recipe=entries.find(entry=>entry.id==='iota-'+basis+'-recipe');if(!recipe)continue;
  const value=C.normalize(L.expand(C.parse(recipe.after),functions),100000);assert.equal(value.status,'normal');assert.ok(C.equal(value.term,C.parse(recipe.before)),basis+' iota formula');
 }
 assert.equal(Guide.rulesForBasis('sk').some(entry=>entry.id==='basis-successor'),false);
 assert.equal(Guide.rulesForBasis('ski').some(entry=>entry.id==='w-apply'),false);
 assert.ok(Guide.rulesForBasis('turner').length>=16);for(const basis of ['parameters','interpreter'])assert.deepEqual(Guide.rulesForBasis(basis),[]);
});
