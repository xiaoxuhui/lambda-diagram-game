const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),P=require('../src/presets.js'),G=require('../src/guide.js'),S=require('../src/snapshot.js'),Default=require('../src/default-state.js');
const doc=()=>G.lesson(P.examples.find(example=>example.listOperation?.name==='nth'));
function binders(term){const result=[],stack=[term];while(stack.length){const node=stack.pop();if(node.type==='abs'){result.push(node.param);stack.push(node.body);}else if(node.type==='app')stack.push(node.fn,node.arg);}return result;}

test('named and bundled imports both substitute nth dependencies without initialization parameters',()=>{
 for(const exact of [false,true]){
  const lesson=doc(),functions=L.importDefinitions([],lesson.symbols,G.libraryNames(lesson),{exact}).functions,source=C.parse('nth [4,7,2] 1'),expanded=P.preparePlain(L.expand(source,functions));
  for(const name of ['iszero','pred','true','false','id'])assert.ok(!binders(expanded).includes(name),name+' is not a synthetic lambda parameter');
  assert.equal(expanded.fn.fn.param,'l');assert.equal(expanded.fn.fn.body.param,'n');assert.ok(C.equal(expanded.fn.arg,C.parse('[4,7,2]')));assert.ok(C.equal(expanded.arg,C.parse('1')));
  const first=C.step(expanded);assert.equal(first.param,'l');assert.equal(first.term.fn.param,'n');assert.equal(C.churchNumber(C.normalize(expanded,10000).term),4);
 }
});

test('the exact reported term keeps its answer while new expansion removes both extra helper beta steps',()=>{
 const reported=C.parse('(λl.λn.(λiszero.(λpred.iszero n (λf.λx.x) (l (λh.λr.λk.iszero k h (r (pred k))) (λk.λf.λx.x) (pred n))) (λn.λf.λx.n (λg.λh.h (g f)) (λu.x) (λx.x))) (λn.n (λx.λa.λb.b) (λa.λb.a))) (λc.λn.c (λf.λx.f (f (f (f x)))) (c (λf.λx.f (f (f (f (f (f (f x))))))) (c (λf.λx.f (f x)) n))) (λf.λx.f (f x))');
 const lesson=doc(),functions=L.importDefinitions([],lesson.symbols,null,{exact:true}).functions,actual=L.expand(C.parse('nth [4,7,2] 2'),functions),before=C.normalize(reported,10000),after=C.normalize(actual,10000);
 assert.equal(C.churchNumber(after.term),7);assert.ok(C.equal(after.term,before.term));assert.equal(before.steps-after.steps,2);
});

test('shared helpers, free variables and shadowing use ordinary capture-avoiding substitution without evaluating source beta terms',()=>{
 const definitions=[{name:'force',source:'λx.x'},{name:'pair',source:'λa.λb.λk.k a b'},{name:'main',source:'λx.pair (force x) (force x)'},{name:'own',source:'λx.(λhelper.helper helper) (λz.z)'}];
 for(const exact of [false,true]){
  const functions=L.importDefinitions([],definitions,['main','own'],{exact}).functions;
  const step=C.step,normalize=C.normalize;let term;
  try{C.step=C.normalize=()=>{throw Error('conversion cannot evaluate');};term=P.preparePlain(L.expand(C.parse('main value'),functions));assert.ok(C.equal(L.expand(C.V('own'),functions),C.parse(definitions[3].source)));}finally{C.step=step;C.normalize=normalize;}
  assert.ok(!binders(term).includes('force'));assert.ok(!binders(term).includes('pair'));assert.ok(C.equal(C.normalize(term,1000).term,C.parse('λk.k value value')));
 }
 const functions=L.importDefinitions([],[{name:'id',source:'λx.free'},{name:'helper',source:'λx.id x'},{name:'main',source:'λid.λfree.helper id'}],null,{exact:true}).functions;
 const term=L.expand(C.parse('main 4 9'),functions);assert.deepEqual([...C.freeVars(term)],['free']);assert.equal(C.format(C.normalize(term,1000).term),'free');
});

test('raw named definitions stay byte exact through archives and new expansions follow library edits',()=>{
 const lesson=doc(),functions=L.importDefinitions([],lesson.symbols,null,{exact:true}).functions,state=Default.create();state.functions=functions;
 const restored=S.decode(S.encode(state));for(const entry of lesson.symbols)assert.equal(restored.functions.find(fn=>fn.name===entry.name).source,entry.source);
 const first=L.expand(C.parse('nth [4,7,2] 1'),restored.functions);assert.ok(!binders(first).includes('iszero'));
 const changed=L.update(restored.functions,'nth','nth','λl.λn.9');assert.equal(C.churchNumber(C.normalize(L.expand(C.parse('nth [4,7,2] 1'),changed),1000).term),9);assert.equal(C.churchNumber(C.normalize(first,1000).term),4);
 const cyclic=L.importDefinitions([],[{name:'a',source:'λx.x'},{name:'b',source:'a'}],null,{exact:true}).functions;cyclic[0]={...cyclic[0],term:C.V('b')};assert.throws(()=>L.functionValue(cyclic[0],cyclic),/循环引用/);
});
