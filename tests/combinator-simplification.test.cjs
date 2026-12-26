const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),P=require('../src/combinator-compiler.js');
const functions=P.catalog().map(d=>({name:d.name,term:C.parse(d.source)}));
const sources=['λx.x','λa.λb.a','λa.λb.b','λf.λx.f x','λx.f (g x)','λx.f x a','λx.f x (g x)','λx.f x x','λx.f x','λx.λx.x','λx.(λy.x y)','(λx.λy.x) y','λx.λy.h (f x y) (g x y)','0','1','2','3',P.catalog().find(d=>d.key==='iota').source];
for(const basis of ['optimized','sk','ski','bcsk','bcski','bckw','bckwi','iota'])test(basis+': optimized and ordinary forms agree; every optimization trace has a documented rule',async()=>{
 const ids=new Set(P.simplificationRules().map(rule=>rule.id));
 for(const source of sources){const term=C.parse(source),ordinary=await P.compileTerm(term,{basis,specialize:false,explain:true}),optimized=await P.compileTerm(term,{basis,specialize:true,simplify:basis==='sk',explain:true});
  const normal=C.normalize(L.expand(optimized.term,optimized.definitions),300000),expected=C.normalize(term,10000);assert.equal(normal.status,'normal',basis+' '+source);assert.ok(C.equal(normal.term,expected.term),basis+' '+source);
  assert.deepEqual([...C.freeVars(L.expand(optimized.term,optimized.definitions))].sort(),[...C.freeVars(term)].sort());
  assert.equal(ordinary.optimization.rewrites+ordinary.optimization.recognitions,0);
  assert.equal(optimized.optimization.rewrites,optimized.steps.filter(s=>s.kind==='simplify').length);
  assert.equal(optimized.optimization.recognitions,optimized.steps.filter(s=>s.kind==='recognize').length);
  for(const step of optimized.steps.filter(s=>['simplify','recognize'].includes(s.kind))){assert.ok(ids.has(step.rule),step.rule);const before=C.normalize(L.expand(C.parse(step.body),functions),300000),after=C.normalize(L.expand(C.parse(step.result),functions),300000);assert.equal(before.status,'normal');assert.equal(after.status,'normal');assert.ok(C.equal(before.term,after.term),basis+' '+step.rule+' '+step.body+' → '+step.result);}
 }
});
test('I bases perform output cleanup and iota has a genuinely shorter SKI recipe',async()=>{
 const one=await P.compileTerm(C.parse('λf.λx.f x'),{basis:'ski',explain:true});assert.equal(one.source,'s (k i)');assert.ok(one.steps.some(s=>s.rule==='ski-one'));
 const source=P.catalog().find(d=>d.key==='iota').source,term=C.parse(source),plain=await P.compileTerm(term,{basis:'ski',specialize:false}),short=await P.compileTerm(term,{basis:'ski',explain:true});assert.equal(short.source,'s (s i (k s)) (k k)');assert.equal(C.inspect(short.term).nodes,13);assert.equal(C.inspect(plain.term).nodes,79);assert.ok(short.steps.some(s=>s.rule==='iota-ski-recipe'));assert.deepEqual(short.used.sort(),['i','k','s']);
 const iotaOne=await P.compileTerm(C.parse('λf.λx.f x'),{basis:'iota'});assert.equal(C.inspect(iotaOne.term).nodes,21);
});
test('all alias rules are actual equivalent recipes, not prose-only examples',()=>{
 const rules=P.simplificationRules();assert.ok(rules.length>50);assert.equal(new Set(rules.map(r=>r.id)).size,rules.length);
 for(const rule of rules){for(const field of ['title','before','after','condition','proof'])assert.ok(rule[field],rule.id+' '+field);if(!rule.id.startsWith('alias-'))continue;const a=C.normalize(L.expand(C.parse(rule.before),functions),300000),b=C.normalize(L.expand(C.parse(rule.after),functions),300000);assert.equal(a.status,'normal');assert.equal(b.status,'normal');assert.ok(C.equal(a.term,b.term),rule.id);}
});
test('I output cleanup keeps unknown-function lambdas and does not evaluate divergent input',async()=>{
 for(const basis of ['ski','bcski','bckwi','iota']){
  const result=await P.compileTerm(C.parse('λx.unknown x'),{basis});assert.notEqual(result.source,'unknown');assert.ok(C.equal(C.normalize(L.expand(result.term,result.definitions),20000).term,C.parse('λx.unknown x')));
  const saved={normalize:C.normalize,step:C.step,stepAt:C.stepAt};try{for(const key of Object.keys(saved))C[key]=()=>{throw Error('no evaluator during conversion');};assert.ok((await P.compileTerm(C.parse('(λx.x x) (λx.x x)'),{basis})).source);}finally{Object.assign(C,saved);}
 }
});
test('s (k k) i has one explicit rewrite to k and does not match arbitrary user names',async()=>{
 const term=L.expand(C.parse('s (k k) i'),functions);
 for(const basis of ['optimized','sk','ski','bcsk','bcski','bckw','bckwi','iota']){
  const result=await P.compileTerm(term,{basis,simplify:basis==='sk',explain:true});assert.equal(result.steps.filter(step=>step.rule==='s-k-k-i').length,1,basis);assert.equal(result.optimization.rewrites,1,basis);assert.ok(C.equal(C.normalize(L.expand(result.term,result.definitions),1000).term,C.parse('λa.λb.a')));if(basis!=='iota')assert.equal(result.source,'k');
 }
 const plain=await P.compileTerm(term,{basis:'ski',specialize:false,explain:true});assert.notEqual(plain.source,'k');assert.equal(plain.steps.some(step=>step.rule==='s-k-k-i'),false);
 const unknown=await P.compileTerm(C.parse('s (k k) i'),{basis:'ski',explain:true});assert.equal(unknown.source,'s (k k) i');assert.equal(unknown.steps.some(step=>step.rule==='s-k-k-i'),false);
 const other=L.expand(C.parse('s (k k) i'),functions.map(entry=>entry.name==='s'?{...entry,term:C.parse('λa.λb.a')}:entry)),result=await P.compileTerm(other,{basis:'ski',explain:true});assert.equal(result.steps.some(step=>step.rule==='s-k-k-i'),false);assert.ok(C.equal(C.normalize(L.expand(result.term,result.definitions),1000).term,C.normalize(other,1000).term));
});
