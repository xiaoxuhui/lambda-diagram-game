const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),P=require('../src/presets.js'),G=require('../src/guide.js'),E=require('../src/data-encoding.js'),L=require('../src/library.js'),Lazy=require('../src/lazy-eval.js');
test('every temporary function shows concrete inputs and a verified result without evaluating on page open',()=>{
 const documents=P.examples.map(example=>({example,doc:G.lesson(example)})),step=C.step,normalize=C.normalize;let count=0;
 try{C.step=C.normalize=()=>{throw Error('displaying examples must not evaluate');};
  for(const {example,doc}of documents){const samples=G.functionExamples(doc),known=new Set(doc.symbols.map(symbol=>symbol.name));assert.equal(samples.size,doc.symbols.length,example.name);
   for(const symbol of doc.symbols){const sample=samples.get(symbol.name);assert.equal(sample.kind,'concrete');assert.ok(sample.call&&sample.result&&sample.context);assert.ok(!/示例参数|字段[0-9]|未给定|展开这一层/.test(sample.call));for(const name of C.freeVars(E.parse(sample.call).term))assert.ok(known.has(name),example.name+': unknown '+name);count++;}
   assert.equal(G.functionExamples(doc),samples);
  }
 }finally{C.step=step;C.normalize=normalize;}
 assert.equal(count,4182);
});
test('each distinct helper example actually reduces to its displayed final result',async()=>{
 const verified=new Set();
 for(const example of P.examples){const doc=G.lesson(example),samples=G.functionExamples(doc),needed=[...samples.values()].filter(sample=>!verified.has(sample.call+'\0'+sample.result));if(!needed.length)continue;
  const functions=[];for(const symbol of doc.symbols)functions.push({name:symbol.name,term:L.expand(C.parse(symbol.source),functions)});
  for(const sample of needed){const key=sample.call+'\0'+sample.result;verified.add(key);const result=await Lazy.normalize(L.expand(E.parse(sample.call).term,functions),{signal:AbortSignal.timeout(10000),growthWindowMs:0,workLimit:12000000});const expected=E.parse(sample.result).term;assert.ok(!C.hasRedex(expected));assert.ok(C.equal(result,expected),example.name+': '+sample.name);}
 }
 assert.ok(verified.size>=430);console.log('Verified concrete helper calls:',verified.size);
});
test('no symbolic or guessed example is fabricated for an unknown or changed definition',()=>{
 const unknown={symbols:[{name:'not_a_tutorial_function',source:'λx.x',meaning:'用户函数。'}]};assert.equal(G.functionExamples(unknown).size,0);
 const changed={symbols:[{name:'add',source:'λx.changed',meaning:'定义已经改变。'}]};assert.equal(G.functionExamples(changed).size,0);
 const listDoc=G.lesson(P.examples.find(example=>example.name.includes('丘奇列表 · 空表'))),empty=G.functionExamples(listDoc).get('false');assert.ok(empty.call.includes('0_church'));
});
test('examples are independent small calls without copied lesson continuations',()=>{
 const fixtures=require('../scripts/guide-function-fixtures.json'),data=require('../src/guide-function-samples.json');
 for(const fixture of fixtures){assert.ok(fixture.call.length<=250,fixture.name);assert.ok(!/取自|使用“/.test(fixture.context),fixture.name);}
 const call=E.parse(data.bnmul.call).term,args=[];let head=call;while(head.type==='app'){args.unshift(head.arg);head=head.fn;}
 assert.equal(head.name,'bnmul');assert.equal(args.length,2);const R=require('../src/recursive-sequences.js');assert.ok(C.equal(args[0],R.internal(2)));assert.ok(C.equal(args[1],R.internal(3)));
 assert.equal(data.maxnat.call,'maxnat 2_church 3_church');assert.equal(data.divmod.call,'divmod 7_church 3_church (λq.λr.λk.k q r)');
 for(const sample of Object.values(data))assert.ok(sample.standaloneCall.length<500,sample.call);
});

test('all helper fixtures use direct calls and finite inputs, with independent answers for corrected examples',async()=>{
 const fixtures=require('../scripts/guide-function-fixtures.json'),data=require('../src/guide-function-samples.json');let checked=0;
 for(const fixture of fixtures){
  const sample=fixture.domain==='list'?data[fixture.name].listExample:data[fixture.name];
  assert.equal(sample.call,fixture.call,fixture.name);assert.equal(sample.context,fixture.context,fixture.name);
  assert.ok(!/将读取函数传给这个值/.test(sample.context),fixture.name);
  if(fixture.name!=='omega'){
   let head=E.parse(fixture.call).term;const args=[];while(head.type==='app'){args.unshift(head.arg);head=head.fn;}
   assert.equal(head.type,'var',fixture.name);assert.equal(head.name,fixture.name);
   for(const arg of args)assert.ok(!C.hasRedex(arg),fixture.name+': inputs must not contain a copied running computation');
  }
  if(fixture.expected){
   const expected=E.parse(fixture.expected).term;assert.equal(C.freeVars(expected).size,0,fixture.name);
   const normal=await Lazy.normalize(expected,{signal:AbortSignal.timeout(10000),growthWindowMs:0,workLimit:12000000});
   assert.ok(C.equal(E.parse(sample.result).term,normal),fixture.name+': independent expected value');checked++;
  }
 }
 assert.equal(checked,52);
 for(const name of ['ineg','iabs','natfac','ifac','digitsnat','last','init','tail','reverse','bits','allbits','anybits','parity','frombits','diff','integ','decimaltoint','delay','delayi','delayat','delaycollect','memory','memoryout','memoryvalue','addbit'])assert.ok(fixtures.find(f=>f.name===name).expected,name);
});
