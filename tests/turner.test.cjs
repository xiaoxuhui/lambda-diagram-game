const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js'),L=require('../src/library.js'),P=require('../src/combinator-compiler.js');
const allowed=['i','k','s','b','c',"s'","b'","c'"],expand=result=>L.expand(result.term,result.definitions);
const samples=['λx.x','λa.λb.a','λa.λb.b','λx.p (f x) (g x)','λx.p q (g x)','λx.p (f x) q','λx.f (g x)','λx.f x a','λx.f x','λx.x x','λx.λx.x','λx.(λy.x y)','λx.λy.x (λx.x y)','(λx.λy.x) y','λx.λy.λz.h (f x y z) (g x y z)','0','1','2','3'];
for(const source of samples)test('Turner preserves beta normal form and scope: '+source,async()=>{
 const term=C.parse(source),result=await P.compileTerm(term,{basis:'turner'});assert.ok(result.used.every(name=>allowed.includes(name)));assert.ok(!result.source.includes('λ'));assert.deepEqual([...C.freeVars(expand(result))].sort(),[...C.freeVars(term)].sort());
 const expected=C.normalize(term,100000),actual=C.normalize(expand(result),300000);assert.equal(actual.status,'normal');assert.ok(C.equal(expected.term,actual.term),source);
 assert.equal((await P.compileTerm(term,{basis:'turner',specialize:false})).source,result.source,'the special-case switch never changes this structural algorithm');
});
test('all three extended rules apply to arbitrary open subexpressions and save real syntax nodes',async()=>{
 for(const [source,want]of [['λx.p (f x) (g x)',"s' p f g"],['λx.p q (g x)',"b' p q g"],['λx.p (f x) q',"c' p f q"],['λx.p (f (t x)) (g (u x))',"s' p (b f t) (b g u)"]]){
  const term=C.parse(source),result=await P.compileTerm(term,{basis:'turner'}),ordinary=await P.compileTerm(term,{basis:'sk',specialize:false});assert.equal(result.source,want);assert.ok(C.inspect(result.term).nodes<C.inspect(ordinary.term).nodes);
 }
 const source='λx.p (f x) (g x)',term=C.parse(source),turner=await P.compileTerm(term,{basis:'turner'}),sk=await P.compileTerm(term,{basis:'sk',specialize:false});assert.equal(C.inspect(turner.term).nodes,7);assert.equal(C.inspect(sk.term).nodes,31);
 assert.equal((await P.compileTerm(C.parse('λx.f x'),{basis:'turner'})).source,'b f i','unknown f keeps its outer lambda');
});
test('Turner recognizes exactly its eight primitive definitions and does not grow on repeat conversion',async()=>{
 const definitions=[['i','λx.x'],['k','λx.λy.x'],['s','λf.λg.λx.f x (g x)'],['b','λf.λg.λx.f (g x)'],['c','λf.λx.λy.f y x'],["s'",'λp.λq.λr.λx.p (q x) (r x)'],["b'",'λp.λq.λr.λx.p q (r x)'],["c'",'λp.λq.λr.λx.p (q x) r']];
 for(const [name,source]of definitions){const result=await P.compileTerm(C.parse(source),{basis:'turner'});assert.equal(result.source,name);assert.equal(result.definitions.length,1);}
 for(const source of samples){let result=await P.compileTerm(C.parse(source),{basis:'turner'}),functions=result.definitions;for(let n=0;n<3;n++){const next=await P.compileTerm(L.expand(result.term,functions),{basis:'turner',functions});assert.equal(next.source,result.source,source);assert.equal(next.definitions.length,0);result=next;}}
});
test('Turner uses no evaluator or number recognizer, even for nontermination',async()=>{
 const original={step:C.step,stepAt:C.stepAt,normalize:C.normalize,churchNumber:C.churchNumber};try{for(const key of Object.keys(original))C[key]=()=>{throw Error('special-case evaluator called');};for(const source of ['(λx.x x) (λx.x x)','λx.p (f x) (g x)','3'])assert.ok((await P.compileTerm(C.parse(source),{basis:'turner'})).source);}finally{Object.assign(C,original);}
 const controller=new AbortController();controller.abort();await assert.rejects(P.compileTerm(C.parse('λx.x'),{basis:'turner',signal:controller.signal}),{name:'AbortError'});
});
test('prime names honor existing conflicts and cannot capture free variables',async()=>{
 const term=C.parse('λx.p (f x) (g x)'),functions=L.add([],"s'",'λx.x');await assert.rejects(P.compileTerm(term,{basis:'turner',functions}),/重名/);assert.equal(functions[0].source,'λx.x');
 for(const collision of ['rename','replace','reuse']){const result=await P.compileTerm(term,{basis:'turner',functions,collision});if(collision==='rename')assert.match(result.source,/s'2/);if(collision==='replace')assert.equal(result.definitions[0].name,"s'");if(collision==='reuse')assert.deepEqual(result.reused,["s'"]);}
 const open=C.parse("λx.s' (f x) (g x)");await assert.rejects(P.compileTerm(open,{basis:'turner'}),/重名/);const safe=await P.compileTerm(open,{basis:'turner',collision:'rename'});assert.ok(C.freeVars(expand(safe)).has("s'"));assert.ok(C.equal(C.normalize(expand(safe),10000).term,C.normalize(open,10000).term));
});
