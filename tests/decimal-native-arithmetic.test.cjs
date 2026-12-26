const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),D=require('../src/decimal.js'),Lazy=require('../src/lazy-eval.js'),A=require('../src/guide-advanced.js'),P=require('../src/presets.js'),G=require('../src/guide.js');
const operations=['ADD','SUB','MUL','DIV','POW','SHL','SHR'];
const run=(op,a,b,precision=3)=>Lazy.normalize([D.encodeLiteral(a),...(b===undefined?[]:[op==='POW'?C.parse(b):D.encodeLiteral(b)])].reduce((fn,arg)=>C.A(fn,arg),D.program(op,precision)),{signal:AbortSignal.timeout(15000),onPause:()=>true});
const format=(n,p)=>{let s=(n<0n?-n:n).toString().padStart(p+1,'0');if(p)s=s.slice(0,-p)+'.'+s.slice(-p);s=s.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');return (n<0n?'-':'')+s;};
function fields(term){assert.equal(term.type,'abs');let body=term.body,out=[];while(body.type==='app'){out.unshift(body.arg);body=body.fn;}assert.equal(body.name,term.param);return out;}

test('native arithmetic has no old record adapters, Scott digit constructors or recursion',()=>{
 for(const op of operations){
  const bindings=A.unpack(D.genericProgram(op).type==='abs'&&D.precisionOperations.has(op)?D.genericProgram(op).body:D.genericProgram(op)).bindings;
  const names=bindings.map(binding=>binding.name);
  for(const old of ['fromexternal','toexternal','forwarddigits','churchdigits','cons','sign','digits','scale','approx','make','dadd','dsub','dmul','ddiv','y'])assert.ok(!names.includes(old),op+' '+old);
  assert.equal(C.freeVars(D.program(op)).size,0,op);
 }
});

test('signed current-record arithmetic agrees with an independent exact fixed-point oracle',async()=>{
 const values=[-125n,-100n,-5n,0n,5n,50n,125n];
 for(const a of values)for(const b of values)for(const op of ['ADD','SUB','MUL','DIV']){
  const value=await run(op,format(a,2),format(b,2));
  if(op==='DIV'&&b===0n){assert.equal(D.format(D.read(value)),'除数不能为0');continue;}
  const n=op==='ADD'?a+b:op==='SUB'?a-b:op==='MUL'?a*b:a*1000n/b,p=op==='MUL'?4:op==='DIV'?3:2;
  assert.equal(D.format(D.read(value)),format(n,p),op+' '+a+' '+b);assert.equal(fields(value).length,3);
 }
});

test('ordinary beta reduction computes the same native programs without a special evaluator',()=>{
 for(const [op,a,b,want]of [['ADD','0.1','0.2','0.3'],['SUB','1','2','-1'],['MUL','0.2','0.3','0.06'],['DIV','1','8','0.125']]){
  const result=C.normalize(C.A(C.A(D.program(op,3),D.encodeLiteral(a)),D.encodeLiteral(b)),50000);assert.equal(result.status,'normal');assert.equal(D.format(D.read(result.term)),want);assert.equal(fields(result.term).length,3);
 }
});

test('long decimal digits, signed zeros, powers and shifts retain the current encoding',async()=>{
 for(const [op,a,b,want]of [['ADD','9'.repeat(80),'1','1'+'0'.repeat(80)],['SUB','1'+'0'.repeat(80),'1','9'.repeat(80)],['MUL','-0.0000001','0.0000001','-0.00000000000001'],['POW','-0.5','3','-0.125'],['POW','-0.5','0','1'],['SHL','-1.25',undefined,'-2.5'],['SHR','1.25',undefined,'0.625'],['SUB','-1','-1','0']]){
  const result=await run(op,a,b);assert.equal(D.format(D.read(result)),want);const parts=fields(result);assert.equal(parts.length,3);if(want==='0')assert.ok(C.equal(parts[0],C.parse('λx.λy.x')));
 }
});

test('native examples and lessons expose the actual current-record algorithms',()=>{
 for(const op of operations){const example=P.examples.find(example=>example.decimalOperation===op),doc=G.lesson(example);assert.ok(!/fromexternal|toexternal|Scott|λtag/.test(JSON.stringify(doc)),op);assert.ok(doc.steps.length>=5);assert.ok(doc.symbols.every(symbol=>symbol.meaning));}
});
