const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),D=require('../src/decimal.js'),P=require('../src/presets.js'),G=require('../src/guide.js'),A=require('../src/guide-advanced.js');
const yes=C.parse('λa.λb.a'),no=C.parse('λa.λb.b');
function fields(term){assert.equal(term.type,'abs');const out=[];let body=term.body;while(body.type==='app'){out.unshift(body.arg);body=body.fn;}assert.equal(body.name,term.param);return out;}
function record(sign,digits,places){return C.L('k',[sign,C.churchList([...digits].map(n=>C.parse(n))),C.parse(String(places))].reduce((t,arg)=>C.A(t,arg),C.V('k')));}

test('decimal negate and absolute value operate on the public record with no legacy bindings',()=>{
 for(const op of ['NEG','ABS']){
  const program=D.program(op),unpacked=A.unpack(program);assert.equal(unpacked.bindings.length,0);assert.equal(C.freeVars(program).size,0);assert.ok(C.inspect(program).nodes<50);
  for(const [value,want]of op==='NEG'?[['1.25','-1.25'],['-1.25','1.25'],['0','0']]:[['1.25','1.25'],['-1.25','1.25'],['0','0']]){
   const output=C.normalize(C.A(program,D.encodeLiteral(value)),1000);assert.equal(output.status,'normal');assert.equal(D.format(D.read(output.term)),want);assert.equal(fields(output.term).length,3);assert.ok(output.steps<20);
  }
 }
});

test('unary operations preserve long digit lists, leading zeros, trailing zeros and the exact scale',()=>{
 for(const digits of ['0012500','0'.repeat(200)+'12500','1234567890'.repeat(40),'00000'])for(const sign of [yes,no])for(const op of ['NEG','ABS']){
  const input=record(sign,digits,4),before=fields(input),output=C.normalize(C.A(D.program(op),input),10000);assert.equal(output.status,'normal');const after=fields(output.term);
  assert.equal(after.length,3);assert.ok(C.equal(before[1],after[1]));assert.ok(C.equal(before[2],after[2]));assert.ok(C.equal(after[0],op==='ABS'||/^0+$/.test(digits)?yes:C.equal(sign,yes)?no:yes));
  if(op==='ABS')assert.equal(output.steps,5);
 }
});

test('the current negate and absolute value lessons teach their real direct algorithm',()=>{
 for(const op of ['NEG','ABS']){
  const doc=G.lesson(P.examples.find(example=>example.decimalOperation===op)),text=JSON.stringify(doc);
  assert.ok(!/fromexternal|toexternal|forwarddigits|churchdigits|Scott/.test(text));
  assert.equal(doc.steps.length,5);assert.ok(doc.principle.some(line=>line.includes('三字段')));
 }
});
