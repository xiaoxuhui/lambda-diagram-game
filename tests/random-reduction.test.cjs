const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),R=require('../src/random-reduction.js'),F=require('../src/function-reduction.js'),T=require('../src/trace.js'),S=require('../src/snapshot.js');
const expression='(λa.(λb.b) a) ((λc.c) z)';
test('random lookup covers every nested beta redex, including lambda bodies and arguments',()=>{
 const term=C.parse(expression),first=R.create([],{random:()=>.999}).find(term),last=R.create([],{random:()=>0}).find(term);
 assert.equal(first.candidates,3);assert.deepEqual(first.path,[]);assert.deepEqual(last.path,['arg']);assert.ok(C.stepAt(term,first.path));assert.ok(C.stepAt(term,last.path));
 const paths=new Set();for(const a of [.25,.75])for(const b of [1/6,.5,5/6]){const draws=[a,b],selection=R.create([],{random:()=>draws.shift()}).find(term);paths.add(selection.path.join('/'));}assert.deepEqual(paths,new Set(['','fn/body','arg']));
});
test('reservoir selection gives equal probability to positions rather than choosing just between orders',()=>{
 const counts=new Map();for(const a of [.25,.75])for(const b of [1/6,.5,5/6]){const draws=[a,b],selection=R.create([],{random:()=>draws.shift()}).find(C.parse(expression)),key=selection.path.join('/');counts.set(key,(counts.get(key)||0)+1);}
 assert.deepEqual([...counts.values()],[2,2,2]);
});
test('shared AST nodes are distinct candidate positions and normal forms remain unchanged',()=>{
 const shared=C.parse('(λx.x) z'),term=C.A(shared,shared);assert.equal(R.create().find(C.parse('λx.x')),null);
 assert.equal(R.create([],{random:()=>0}).find(term).candidates,2);assert.deepEqual(R.create([],{random:()=>0}).find(term).path,['arg']);assert.deepEqual(R.create([],{random:()=>.99}).find(term).path,['fn']);
});
test('function unfolding participates only at free function references, with correct shadowing and scopes',()=>{
 const functions=[{name:'fn',term:C.parse('λx.x')}],term=C.parse('pair (λfn.fn) (fn ((λx.x) z))'),selector=R.create(functions,{random:()=>.99}),selection=selector.find(term);
 assert.equal(selection.kind,'unfold');assert.deepEqual(selection.path,['arg','fn']);assert.equal(selection.candidates,2);assert.ok(F.create(functions).unfoldAt(term,selection.path));
 assert.equal(R.create(functions).find(C.parse('λfn.fn')),null);assert.equal(R.create().find(C.V('fn')),null);
 const last=R.create(functions,{random:()=>0}).find(term);assert.equal(last.kind,'beta');assert.deepEqual(last.path,['arg','arg']);
 const scoped=C.parse('pair (λfn.fn ((λx.x) y)) fn'),inner=R.create(functions,{random:()=>.999}).find(scoped),outer=R.create(functions,{random:()=>0}).find(scoped);
 assert.equal(inner.candidates,2);assert.equal(inner.kind,'beta');assert.equal(outer.kind,'unfold');assert.deepEqual(outer.path,['arg']);
});
test('lookup stays iterative under ten thousand binders, does not evaluate, and only draws as candidates are found',()=>{
 let term=C.parse('(λx.x) z');for(let n=0;n<10000;n++)term=C.L('x',term);
 const step=C.step,normalize=C.normalize;let selection;try{C.step=C.normalize=()=>{throw Error('selection must not evaluate');};selection=R.create([],{random:()=>{throw Error('one candidate needs no random draw');}}).find(term);}finally{C.step=step;C.normalize=normalize;}
 assert.equal(selection.path.length,10000);assert.equal(selection.candidates,1);
});
test('selected paths replay and save exactly, without requesting random choices during restoration',async()=>{
 const original=C.parse(expression),trace=T.create(original),selector=R.create([],{random:()=>0});let term=original;
 while(C.hasRedex(term)){const selected=selector.find(term),result=C.stepAt(term,selected.path);trace.append(result,result.path);term=result.term;}
 assert.equal(C.format(term),'z');assert.deepEqual(trace.choices,[[0,['arg']],[1,['fn','body']],[2,[]]]);assert.ok(C.equal((await trace.replay(trace.length-1)).term,term));
 const raw={version:2,draft:expression,functions:[],completed:[],mode:'free',level:0,session:{original,steps:trace.length-1,choices:trace.choices,dirty:false,halt:''},view:{strategy:'random',speed:600,scale:1,autoFit:true,historyOpen:false,helpOpen:false,hintOpen:false},selection:{start:0,end:0},error:''};
 const random=Math.random;try{Math.random=()=>{throw Error('restoration cannot re-randomize');};const restored=S.decode(S.encode(raw),{compact:true});assert.equal(restored.view.strategy,'random');assert.ok(C.equal(restored.term,term));assert.ok(C.equal((await restored.trace.replay(restored.session.steps-1)).term,trace.peek(trace.length-2).term));}finally{Math.random=random;}
});
