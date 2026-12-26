const {test}=require('node:test'),assert=require('node:assert/strict'),Scope=require('../src/storage-scope.js');
const fake=entries=>{const data=new Map(entries);return {data,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};};
test('numbered save keys isolate every persisted record without numeric limits',()=>{
  const all=new Set();for(const id of ['1','2','3','5','0','01','123456789012345678901234567890']){
    const scope=Scope.create('http://localhost/?recover='+id);assert.equal(scope.id,id);
    for(const key of Object.values(scope.keys)){assert.ok(!all.has(key));all.add(key);}
    assert.deepEqual(Scope.create('http://localhost/?other=x&recover='+id).keys,scope.keys);
  }
  assert.equal(Scope.create('http://localhost/').keys.auto,'lambda-lab-v2');assert.equal(Scope.create('http://localhost/?draft=1').draftOnly,true);
});
test('slot 1 copies the original shared save and checkpoint once and retains all originals',()=>{
  const data=fake([['lambda-lab-v2','exact original'],['lambda-lab-checkpoint-v2','checkpoint'],['lambda-lab-v1','legacy'],['lambda-lab-previous-v2','previous']]),scope=Scope.create('http://localhost/?recover=1');
  assert.equal(scope.migrate(data),true);for(const name of ['auto','checkpoint','legacy','previous'])assert.ok(data.getItem(scope.keys[name]));assert.equal(data.getItem('lambda-lab-v2'),'exact original');assert.equal(data.getItem(scope.keys.auto),'exact original');
  data.setItem(scope.keys.auto,'intentionally empty workspace');data.setItem('lambda-lab-v2','new shared state');assert.equal(scope.migrate(data),false);assert.equal(data.getItem(scope.keys.auto),'intentionally empty workspace');
});
test('new numbered workspaces never fall back to another save, including corrupt originals',()=>{
  const data=fake([['lambda-lab-v2','{ invalid save']]);for(const id of ['2','3','5']){const scope=Scope.create('http://localhost/?recover='+id);assert.equal(scope.migrate(data),false);assert.equal(data.getItem(scope.keys.auto),null);}
  const one=Scope.create('http://localhost/?recover=1');one.migrate(data);assert.equal(data.getItem(one.keys.auto),'{ invalid save');assert.equal(data.getItem('lambda-lab-v2'),'{ invalid save');
});
test('failed migration rolls back only new numbered keys and preserves shared originals',()=>{
  const data=fake([['lambda-lab-v2','original'],['lambda-lab-checkpoint-v2','checkpoint']]),scope=Scope.create('http://localhost/?recover=1'),set=data.setItem;data.setItem=(key,value)=>{if(key===scope.keys.checkpoint)throw Error('quota');set(key,value);};
  assert.throws(()=>scope.migrate(data),/quota/);assert.equal(data.getItem(scope.keys.auto),null);assert.equal(data.getItem('lambda-lab-v2'),'original');assert.equal(data.getItem('lambda-lab-checkpoint-v2'),'checkpoint');
});
