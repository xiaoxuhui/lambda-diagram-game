const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),N=require('../src/digit-numbers.js'),R=require('../src/recursive-sequences.js'),E=require('../src/data-encoding.js'),F=require('../src/function-reduction.js'),L=require('../src/library.js'),S=require('../src/snapshot.js'),Lazy=require('../src/lazy-eval.js'),Default=require('../src/default-state.js');
const normalize=term=>Lazy.normalize(typeof term==='string'?C.parse(term):term,{waitWindowMs:10000,growthWindowMs:0,workLimit:16000000});
function number(term){let node=term,result=0n,power=1n;while(true){assert.equal(node.type,'abs');assert.equal(node.body.type,'abs');const body=node.body.body;if(body.type==='var')return result;assert.equal(body.type,'app');assert.equal(body.fn.type,'app');if(C.equal(body.fn.arg,C.parse('λa.λb.a')))result+=power;else assert.ok(C.equal(body.fn.arg,C.parse('λa.λb.b')));power*=2n;node=body.arg;}}
const call=(name,...args)=>args.reduce((term,arg)=>C.A(term,R.internal(arg)),R.value(name));

test('binary literals contain boolean selectors and binary adapters preserve those bits',async()=>{
 const yes=C.parse('λa.λb.a'),no=C.parse('λa.λb.b');
 assert.ok(C.equal(E.parse('13_binary').term,C.churchList([yes,yes,no,yes])));
 assert.ok(C.equal(E.parse('0_binary').term,C.churchList([no])));
 assert.equal(N.readValue(C.parse('[1,0,1]'),'binary'),null);
 for(const value of ['0','1','13','9007199254740993']){
  const bits=N.encodeBinary(value),internal=await normalize(C.A(R.value('bnfrombinary'),bits));
  assert.equal(number(internal),BigInt(value));
  assert.ok(C.equal(await normalize(C.A(R.value('bntobinary'),internal)),bits));
 }
 for(const name of ['bnfrombinary','bntobinary']){
  assert.ok(!R.reachable(name).some(fn=>['bnfromchurch','bntochurch'].includes(fn.name)));
 }
});
test('1304 has exactly the requested four ten-way selectors and survives library, data aliases and archives',async()=>{
 const source='λc.λn.c (λx0.λx1.λx2.λx3.λx4.λx5.λx6.λx7.λx8.λx9.x1) (c (λx0.λx1.λx2.λx3.λx4.λx5.λx6.λx7.λx8.λx9.x3) (c (λx0.λx1.λx2.λx3.λx4.λx5.λx6.λx7.λx8.λx9.x0) (c (λx0.λx1.λx2.λx3.λx4.λx5.λx6.λx7.λx8.λx9.x4) n)))',expected=C.parse(source),parsed=E.parse('1304_digits');
 assert.equal(C.format(parsed.term),C.format(expected));assert.deepEqual(N.items(parsed.term).map(N.digitValue),[1,3,0,4]);assert.ok(N.items(parsed.term).every(term=>C.churchNumber(term)===null));assert.equal(C.inspect(parsed.term).nodes,59);
 const prepared=F.prepare(parsed.term,[],parsed.dataTerms);assert.equal(prepared.definitions.length,1);assert.ok(C.equal(prepared.definitions[0].term,expected));assert.ok(prepared.definitions.every(fn=>!/^n\d/.test(fn.name)));
 const functions=L.add([],'mine',source),state=Default.create();state.functions=functions;state.draft='1304_digits';state.view.numberEncoding='digits';state.session={original:parsed.term,steps:0,dirty:false,halt:'',encodings:['digits']};const restored=S.decode(S.encode(state));assert.equal(restored.functions[0].source,source);assert.ok(C.equal(restored.term,expected));assert.equal(E.readBuiltin(restored.term,'digits'),'十进制数位列表 1304');
 for(const literal of ['1304_d10','1304_十进制数位列表'])assert.ok(C.equal(E.parse(literal).term,expected));const compiled=await E.compile('1304',[],'digits');assert.ok(C.equal(compiled.term,expected));
});
test('Church decimal digits are explicit and convert both ways without rewriting ten-way input',async()=>{
 const original=N.encodeDigits('1304'),expected=C.parse('[1,3,0,4]');
 assert.ok(C.equal(E.parse('1304_churchdigits').term,expected));
 assert.ok(C.equal(await normalize(C.A(R.value('digitstochurchlist'),original)),expected));
 assert.ok(C.equal(await normalize(C.A(R.value('churchlisttodigits'),expected)),original));
 assert.deepEqual(N.items(original).map(N.digitValue),[1,3,0,4]);
 const large=N.encodeChurchDigits('90071992547409931234567890');
 assert.equal(N.readValue(large,'list').value,'90071992547409931234567890');
 assert.ok(N.items(large).every(term=>C.churchNumber(term)<=9));
});
test('large literals are encoded by digit count, with no whole-value Church expansion',()=>{
 const input='90071992547409931234567890',decimal=E.parse(input,[],Infinity,'digits').term,binary=E.parse(input+'_binary').term;assert.equal(N.readValue(decimal,'digits').value,input);assert.equal(N.readValue(binary,'binary').value,input);assert.ok(C.inspect(decimal).nodes<input.length*15);assert.ok(C.inspect(binary).nodes<1000);
 assert.equal(N.readValue(E.parse('0_digits').term,'digits').value,'0');assert.equal(N.items(E.parse('0_digits').term).length,1);assert.equal(N.readValue(E.parse('0001304_digits').term,'digits').written,'0001304');assert.throws(()=>E.parse('-3_digits'),/非负整数/);assert.throws(()=>E.parse('1.5_digits'),/非负整数/);
});
test('binary arithmetic agrees with independent integers over carry, borrow, division and power cases',async()=>{
 for(const [a,b]of [[0,0],[1,1],[7,1],[15,17],[63,65],[129,7]])for(const [name,want]of [['bnadd',BigInt(a+b)],['bnsub',BigInt(Math.max(0,a-b))],['bnmul',BigInt(a)*BigInt(b)]])assert.equal(number(await normalize(call(name,a,b))),want,name+' '+a+' '+b);
 for(const [a,b]of [[0,2],[1,2],[13,3],[128,7],[199,10]]){const value=await normalize(call('bndivmod',a,b)),parts=value.body;assert.equal(number(parts.fn.arg),BigInt(a%b));assert.equal(number(parts.arg),BigInt(Math.floor(a/b)));}
 for(const [a,b]of [[0,0],[3,3],[2,10],[7,2]])assert.equal(number(await normalize(call('bnpow',a,b))),BigInt(a)**BigInt(b));
});
function bump(n,b){if(n===0n)return 0n;let result=0n,exponent=0n;while(n){const coefficient=n%b;n/=b;if(coefficient)result+=coefficient*((b+1n)**bump(exponent,b));exponent++;}return result;}
test('Goodstein applies hereditary change recursively to exponents, including a custom initial base',async()=>{
 for(const base of [2n,3n,5n])for(const n of [0n,1n,2n,3n,4n,7n,15n])assert.equal(number(await normalize(call('goodsteinchange',n,base))),bump(n,base),n+' base '+base);
 assert.equal(number(await normalize(call('goodsteinnext',4,2))),26n);
 for(const encoding of ['church','binary','digits']){const zero=R.program('goodstein',{start:'0',base:'2',encoding}),result=await normalize(zero.source);assert.ok(C.equal(result,C.churchList([R.encode('0',encoding)])));}
});
for(const example of R.examples)test('real Lambda example: '+example.name,async()=>{
 const result=await normalize(example.term);assert.ok(C.equal(result,C.parse(example.expected)),example.name);assert.equal(C.freeVars(C.parse(example.term)).size,0);
 const G=require('../src/guide.js'),doc=G.lesson(example),functions=L.importDefinitions([],doc.symbols,G.libraryNames(doc),{exact:true}).functions,call=E.parse(doc.compact).term;
 const restored=await Lazy.normalize(call,{functions,waitWindowMs:10000,growthWindowMs:0,workLimit:16000000});assert.ok(C.equal(restored,result),example.name+' imported definitions');
});
function gijs(count){const out=[];while(out.length<count){let best=1;for(let length=1;length<=Math.floor(out.length/2);length++){let copies=1;outer:while((copies+1)*length<=out.length){for(let p=0;p<length;p++)if(out[out.length-1-p]!==out[out.length-1-copies*length-p])break outer;copies++;}best=Math.max(best,copies);}out.push(best);}return out;}
test('Gijswijt computes changing suffix blocks rather than consulting a prefilled prefix',async()=>{
 for(const count of [0,1,2,4,12,20]){const p=R.program('gijs',{count:String(count),encoding:'digits'}),result=await normalize(p.source);assert.deepEqual(N.items(result).map(term=>Number(N.readValue(term,'digits').value)),gijs(count));}
});
test('three encodings agree, conversions stay exact past safe integers, and list versions omit unary conversion helpers',async()=>{
 const input='9007199254740993',toBits=await normalize(C.A(R.value('digitstobinary'),N.encodeDigits(input))),back=await normalize(C.A(R.value('binarytodigits'),toBits));assert.equal(N.readValue(toBits,'binary').value,input);assert.equal(N.readValue(back,'digits').value,input);
 for(const encoding of ['binary','digits']){const p=R.program('goodstein',{encoding,start:'3'}),names=R.reachable(p.name).map(fn=>fn.name);assert.ok(!names.includes('bnfromchurch'));assert.ok(!names.includes('bntochurch'));}
 const p=R.program('gijs',{count:'0',base:'',start:''});assert.equal(N.items(await normalize(p.source)).length,0);assert.ok(R.program('goodstein',{start:'0',count:''}).source);assert.throws(()=>R.program('goodstein',{base:'1'}),/底数/);assert.throws(()=>R.program('collatz',{start:'0'}),/大于0/);
 for(const [name,args,want]of [['goodsteindigits',['3','1'],'初始底数必须大于或等于2'],['collatzdigits',['0'],'考拉兹起始数必须大于0']]){const result=await normalize(args.reduce((term,arg)=>C.A(term,N.encodeDigits(arg)),R.value(name)));assert.equal(N.error(result),want);}
});
test('assembly never pre-evaluates sequence terms or substitutes ten-way digits with Church values',()=>{
 const step=C.step,normalize=C.normalize;try{C.step=C.normalize=()=>{throw Error('assembling is not evaluating');};assert.ok(R.program('goodstein',{start:'1304',encoding:'digits'}).source);assert.ok(R.program('gijs',{count:'30',encoding:'binary'}).source);assert.ok(C.equal(N.encodeDigits('1304'),E.parse('1304_digits').term));}finally{C.step=step;C.normalize=normalize;}
});
