const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),Custom=require('../src/custom-reduction.js'),S=require('../src/snapshot.js'),Default=require('../src/default-state.js');
const off={unfoldFunctions:false,dataAsFunctions:false},on={unfoldFunctions:true,dataAsFunctions:false};
test('manual choices match alpha-equivalent complete states and do not infer unseen choices',()=>{
  const recorder=Custom.create(),term=C.parse('(λx.x) ((λy.y) z)');assert.equal(recorder.find(term,[],off),null);
  recorder.record(term,[],off,{kind:'beta',path:['arg']});assert.deepEqual(recorder.find(C.parse('(λa.a) ((λb.b) z)'),[],off).path,['arg']);assert.equal(recorder.find(C.parse('(λa.a) ((λb.b) other)'),[],off),null);
  recorder.record(term,[],off,{kind:'beta',path:[]});assert.equal(recorder.size,1);assert.deepEqual(recorder.find(term,[],off).path,[]);assert.throws(()=>recorder.record(term,[],off,{kind:'beta',path:['arg','arg']}),/不能归约/);
});
test('expansion settings and the actually referenced function definitions distinguish recordings',()=>{
  const recorder=Custom.create(),term=C.parse('id ((λx.x) z)'),defs=[{name:'id',term:C.parse('λx.x')}];recorder.record(term,defs,on,{kind:'unfold',path:['fn']});assert.equal(recorder.find(term,defs,off),null);assert.equal(recorder.find(term,defs,{...on,dataAsFunctions:true}),null);
  const unrelated=[...defs,{name:'unused',term:C.parse('λa.λb.a')}];assert.equal(recorder.find(term,unrelated,on).kind,'unfold');assert.equal(recorder.find(term,[{name:'id',term:C.parse('λa.λb.a')}],on),null);
  recorder.record(term,defs,{...on,dataAsFunctions:true},{kind:'beta',path:['arg']});assert.deepEqual(recorder.find(term,defs,on).path,['fn']);assert.deepEqual(recorder.find(term,defs,{...on,dataAsFunctions:true}).path,['arg']);assert.equal(recorder.size,2);
});
test('bound names are not unfoldable and analysis never evaluates the program',()=>{
  const recorder=Custom.create(),defs=[{name:'id',term:C.parse('λx.x')}];assert.throws(()=>recorder.record(C.parse('λid.id'),defs,on,{kind:'unfold',path:['body']}),/不能归约/);
  const step=C.step,normalize=C.normalize;try{C.step=C.normalize=()=>{throw Error('must not evaluate');};recorder.record(C.parse('(λx.x) z'),[],off,{kind:'beta',path:[]});assert.ok(recorder.find(C.parse('(λy.y) z'),[],off));}finally{C.step=step;C.normalize=normalize;}
});
test('custom mode, recorded choices and real manual history survive archives',()=>{
  const term=C.parse('(λx.x) ((λy.y) z)'),recorder=Custom.create();recorder.record(term,[],off,{kind:'beta',path:['arg']});const state=Default.create();state.draft=C.format(term);state.session={original:term,steps:1,dirty:false,halt:'',choices:[[0,['arg']]]};state.view.customReduction=true;state.customReductions=recorder.capture();const restored=S.decode(S.encode(state));assert.equal(restored.view.customReduction,true);assert.ok(C.equal(restored.term,C.parse('(λx.x) z')));assert.deepEqual(Custom.create(restored.customReductions).find(term,[],off).path,['arg']);
  const bad=structuredClone(state);bad.customReductions[0].choice.path=['invalid'];assert.throws(()=>S.encode(bad),/自定义归约/);
});
test('deep states are keyed iteratively instead of overflowing the JavaScript call stack',()=>{
  let term=C.A(C.L('x',C.V('x')),C.V('z'));for(let i=0;i<12000;i++)term=C.L('a'+i,term);assert.ok(Custom.key(term,[],off).length>12000);
});
