const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),Names=require('../src/guide-names.js'),P=require('../src/presets.js'),E=require('../src/data-encoding.js'),Lazy=require('../src/lazy-eval.js');
const document=symbols=>({key:'sample',doc:{symbols,core:'',foundation:'',walkthrough:'',steps:[]}});
test('example generation links only declared initializer bindings and keeps actual beta applications',()=>{
 const catalog=Names.create([document([{name:'helper',source:'λx.x',meaning:''}])]);
 const step=C.step,normalize=C.normalize;let loaded;
 try{C.step=C.normalize=()=>{throw Error('loading must not calculate');};loaded=catalog.program('(λhelper.λn.helper n) (λx.x) 3','sample').source;}finally{C.step=step;C.normalize=normalize;}
 assert.ok(C.equal(C.parse(loaded),C.parse('(λn.(λx.x) n) 3')));
 assert.equal(C.normalize(C.parse(loaded),100).steps,2);
 for(const source of ['(λx.x) (λa.λb.a)','(λhelper.helper) (λx.other)','λhelper.helper'])assert.ok(C.equal(C.parse(catalog.program(source,'sample').source),C.parse(source)),source);
});
test('initializer substitution avoids capturing free names or changing existing outer data parameters',()=>{
 const catalog=Names.create([document([{name:'helper',source:'λx.external',meaning:''}])]);
 const source='(λhelper.λexternal.helper external) (λx.external)',loaded=C.parse(catalog.program(source,'sample').source);
 assert.deepEqual([...C.freeVars(loaded)],['external']);assert.ok(C.equal(C.normalize(loaded,100).term,C.normalize(C.parse(source),100).term));
});
test('the pair-division loader removes its helper setup but still receives dividend and divisor',async()=>{
 const example=P.examples.find(e=>e.name.startsWith('序对除法')),source=P.inputSourceFor(example),term=E.parse(source).term;
 const names=[],pending=[term];while(pending.length){const n=pending.pop();if(n.type==='abs'){names.push(n.param);pending.push(n.body);}else if(n.type==='app')pending.push(n.fn,n.arg);}
 for(const name of ['true','false','pair','succ','pred','sub','iszero','leq'])assert.ok(!names.includes(name),name);
 assert.ok(C.equal(term.arg,C.parse('2')));assert.ok(C.equal(term.fn.arg,C.parse('7')));
 const normal=t=>Lazy.normalize(t,{waitWindowMs:5000,growthWindowMs:0});assert.ok(C.equal(await normal(term),await normal(E.parse(P.rawInputSourceFor(example)).term)));
});
