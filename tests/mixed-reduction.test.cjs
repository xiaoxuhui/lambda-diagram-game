const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),M=require('../src/mixed-reduction.js'),T=require('../src/trace.js'),F=require('../src/function-reduction.js'),S=require('../src/snapshot.js');
const source='((λr.z) (((λx.p x x) (a b c d)) ((λy.y) w))) ((λt.t) v)';
function advance(history,direction='left'){const previous=history.peek(history.length-1).term,strategy=M.order(history),result=C.step(previous,strategy,direction);assert.ok(result);history.append(result,strategy==='normal'&&direction==='left'?null:strategy+':'+direction);return {previous,strategy,...result};}
test('mixed order starts applicative, switches only after actual growth and returns after a non-growing step',()=>{
 const history=T.create(C.parse(source));assert.equal(M.order(history),'applicative');
 const first=advance(history);assert.equal(first.strategy,'applicative');assert.ok(C.inspect(first.term).nodes>C.inspect(first.previous).nodes);assert.equal(M.order(history),'normal');assert.deepEqual(C.findRedex(first.term).path,['fn']);assert.notDeepEqual(C.findRedex(first.term,[],'applicative').path,['fn']);
 const second=advance(history);assert.equal(second.strategy,'normal');assert.equal(M.order(history),'applicative');
 advance(history);assert.equal(C.format(history.peek(history.length-1).term),'z v');assert.deepEqual(history.choices,[[0,'applicative:left'],[1,null],[2,'applicative:left']]);
});
test('equal-sized replacements use applicative order and no lookahead is evaluated',()=>{
 const history=T.create(C.parse('(λx.x) z'));history.append({term:C.V('z'),before:C.V('x'),replacement:C.V('z')},null);assert.equal(M.order(history),'applicative');
 const step=C.step;try{C.step=()=>{throw Error('a preview cannot evaluate');};assert.equal(M.order(history),'applicative');}finally{C.step=step;}
});
test('right direction, replay, undo and saved mixed selection preserve actual choices',async()=>{
 for(const direction of ['left','right']){
  const history=T.create(C.parse(source));while(C.hasRedex(history.peek(history.length-1).term))advance(history,direction);assert.equal(C.format(history.peek(history.length-1).term),'z v');assert.equal(C.format((await history.replay(history.length-1)).term),'z v');
  while(history.length>2)history.rewind(await history.replay(history.length-2,{keepRecent:true}));assert.equal(M.order(history),direction==='left'?'normal':'applicative');
 }
 const history=T.create(C.parse(source));advance(history);
 const raw={version:2,draft:source,functions:[],completed:[],mode:'free',level:0,session:{original:C.parse(source),steps:1,choices:history.choices,dirty:false,halt:''},view:{strategy:'mixed',speed:10,scale:1,autoFit:true,historyOpen:false,helpOpen:false,hintOpen:false},selection:{start:0,end:0},error:''};
 const restored=S.decode(S.encode(raw),{compact:true});assert.equal(restored.view.strategy,'mixed');assert.equal(M.order(restored.trace),'normal');assert.equal(advance(restored.trace).strategy,'normal');
});
test('function expansion growth participates in the same next-step rule',()=>{
 const original=C.parse('(λr.z) fn'),reducer=F.create([{name:'fn',term:C.parse('λx.x x')}]),history=T.create(original);
 const selected=reducer.find(original,M.order(history));assert.equal(selected.kind,'unfold');const result=reducer.unfoldAt(original,selected.path);history.append(result,{unfold:selected.path});assert.equal(M.order(history),'normal');assert.equal(C.format(reducer.step(result.term,M.order(history)).term),'z');
});
test('mixed cycle detection distinguishes the next order and still detects repeated states',()=>{
 let strategy='applicative';const original=C.V('a'),check=M.cycleCheck(original,()=>strategy);strategy='normal';assert.equal(check(original),false);assert.equal(check(original),true);assert.equal(check.reason,'cycle');strategy='applicative';assert.equal(check(original),true);
});
test('growth can trigger the first fallback, while unbounded self-expansion in the same order remains protected',()=>{
 const history=T.create(C.parse('(λx.x x x) (λx.x x x)')),check=M.cycleCheck(history.peek(0).term,()=>M.order(history));
 const first=advance(history);assert.equal(M.order(history),'normal');assert.equal(check(first.term,first),false);
 const second=advance(history);assert.equal(M.order(history),'normal');assert.equal(check(second.term,second),true);assert.equal(check.reason,'growth');
});
