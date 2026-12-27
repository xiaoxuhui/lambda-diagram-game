const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),Compiler=require('../src/combinator-compiler.js');
const expand=result=>L.expand(result.term,result.definitions);
const sources=['λx.x','λa.λb.a','λa.λb.b','λf.λg.λx.f x (g x)','λx.f (g x)','λx.f x a','λx.f x (g x)','λx.f x x','λx.f x','λx.λx.x','λx.(λy.x y)','(λx.λy.x) y','λx.u x (v x)','0','1','2','3'];
for(const basis of ['iota','bcsk'])for(const specialize of [true,false])test(`${basis}, special rules ${specialize}: only target primitives, same beta normal form and free variables`,async()=>{
 for(const source of sources){
  const term=C.parse(source),result=await Compiler.compileTerm(term,{basis,specialize,simplify:true}),allowed=basis==='iota'?['iota']:['b','c','s','k'];
  assert.ok(result.definitions.every(fn=>allowed.includes(fn.name)),source);assert.ok(!result.source.includes('λ'));
  assert.ok([...C.freeVars(result.term)].every(name=>allowed.includes(name)||C.freeVars(term).has(name)),source);
  const actual=C.normalize(expand(result),100000),expected=C.normalize(term,10000);assert.equal(actual.status,'normal',source);assert.ok(C.equal(actual.term,expected.term),source);assert.deepEqual([...C.freeVars(expand(result))].sort(),[...C.freeVars(term)].sort(),source);
 }
});
test('iota is a single closed primitive with short identity, false, K and S recipes',async()=>{
 const iota=Compiler.catalog().find(entry=>entry.name==='iota');assert.ok(iota);assert.equal(C.freeVars(C.parse(iota.source)).size,0);
 for(const [source,want] of [['λx.x','iota iota'],['λa.λb.a','iota (iota (iota iota))'],['λa.λb.b','iota (iota iota)'],['λf.λg.λx.f x (g x)','iota (iota (iota (iota iota)))'],[iota.source,'iota']]){const result=await Compiler.compileTerm(C.parse(source),{basis:'iota'});assert.equal(result.source,want);assert.deepEqual(result.used,['iota']);assert.equal(result.definitions.length,1);}
});
test('BCSK optimizes linear composition and exchange without introducing I or W',async()=>{
 for(const [source,want] of [['λx.f (g x)','b f g'],['λx.f x a','c f a'],['λx.x','s k k']]){
  const result=await Compiler.compileTerm(C.parse(source),{basis:'bcsk'});assert.equal(result.source,want);
  if(source!=='λx.x'){const sk=await Compiler.compileTerm(C.parse(source),{basis:'sk',simplify:true});assert.ok(C.inspect(result.term).nodes<C.inspect(sk.term).nodes);}
 }
});
test('new bases preserve conflicts, reuse exact definitions and honor all collision policies',async()=>{
 for(const [basis,name,source] of [['iota','iota','λx.x'],['bcsk','b','λx.f (g x)']]){
  const original=L.add([],name,'λx.x');await assert.rejects(Compiler.compileTerm(C.parse(source),{basis,functions:original}),/重名/);assert.equal(original[0].source,'λx.x');
  const renamed=await Compiler.compileTerm(C.parse(source),{basis,functions:original,collision:'rename'});assert.ok(renamed.used.includes(name+'2'));
  const replaced=await Compiler.compileTerm(C.parse(source),{basis,functions:original,collision:'replace'});assert.ok(replaced.definitions.some(fn=>fn.name===name));
  const reused=await Compiler.compileTerm(C.parse(source),{basis,functions:original,collision:'reuse'});assert.ok(reused.reused.includes(name));
  const first=await Compiler.compileTerm(C.parse(source),{basis}),again=await Compiler.compileTerm(C.parse(source),{basis,functions:first.definitions});assert.equal(again.definitions.length,0);assert.equal(again.source,first.source);
 }
 const occupied=C.parse('λx.iota x');await assert.rejects(Compiler.compileTerm(occupied,{basis:'iota'}),/重名/);const safe=await Compiler.compileTerm(occupied,{basis:'iota',collision:'rename'});assert.ok(C.freeVars(expand(safe)).has('iota'));
});
test('alternating all four restricted bases does not lengthen already emitted recipes',async()=>{
 for(const source of ['λx.x','λa.λb.b','λx.f (g x)','λx.f x a','λx.f x x']){
  let term=C.parse(source),functions=[];const previous=new Map();
  for(let round=0;round<16;round++){const basis=['iota','bcsk','sk','bckw'][round%4],result=await Compiler.compileTerm(term,{basis,simplify:true,functions});if(previous.has(basis))assert.equal(result.source,previous.get(basis),source+' '+basis);previous.set(basis,result.source);functions.push(...result.definitions);term=L.expand(result.term,functions);}
 }
});
test('both new bases compile divergent input without evaluation and support cancellation',async()=>{
 const normalize=C.normalize,step=C.step;try{C.normalize=C.step=()=>{throw Error('compilation must not run');};for(const basis of ['iota','bcsk'])assert.ok((await Compiler.compileTerm(C.parse('(λx.x x) (λx.x x)'),{basis,signal:AbortSignal.timeout(3000)})).source);}finally{C.normalize=normalize;C.step=step;}
 for(const basis of ['iota','bcsk']){const controller=new AbortController();controller.abort();await assert.rejects(Compiler.compileTerm(C.parse('λx.x'),{basis,signal:controller.signal}),{name:'AbortError'});}
});
