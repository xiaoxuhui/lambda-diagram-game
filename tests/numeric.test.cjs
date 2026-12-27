const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),N=require('../src/numeric.js'),E=require('../src/data-encoding.js'),D=require('../src/decimal.js'),Lazy=require('../src/lazy-eval.js'),P=require('../src/presets.js'),G=require('../src/guide.js'),L=require('../src/library.js'),S=require('../src/snapshot.js'),Default=require('../src/default-state.js');
const normal=term=>Lazy.normalize(typeof term==='string'?C.parse(term):term,{waitWindowMs:10000,workLimit:4000000,growthWindowMs:0});
function answer(term,kind){return kind==='int'?String(N.integerValue(term)):kind==='rational'?N.formatRational(N.rationalValue(term)):kind==='decimal'?D.format(D.read(term)):kind==='error'?N.readError(term):C.equal(term,C.parse(P.TRUE))?'true':C.equal(term,C.parse(P.FALSE))?'false':null;}
for(const example of N.examples)test('pure Lambda numeric example: '+example.name,async()=>{
 const {kind,answer:expected}=example.numericOperation,result=await normal(example.term);assert.equal(C.freeVars(C.parse(example.term)).size,0);
 assert.equal(answer(result,kind),kind==='error'?expected==='0'?'除数不能为0':'阶乘只接受非负整数':expected);
 const doc=G.lesson(example),functions=L.importDefinitions([],doc.symbols,null,{exact:true}).functions,term=E.parse(doc.compact,[],Infinity,example.encoding).term;
 assert.deepEqual([...C.freeVars(term)].filter(name=>!functions.some(fn=>fn.name===name)),[],doc.compact);assert.equal(answer(await Lazy.normalize(term,{functions,waitWindowMs:10000,workLimit:4000000,growthWindowMs:0}),kind),answer(result,kind));
 assert.ok(doc.steps.length>=5);assert.ok(doc.boundaries.length>=4);assert.ok(doc.walkthrough.length>10);
});
test('rational input, signs, custom notation and archives preserve actual encoded values',()=>{
 for(const [source,encoding,want]of [['-3/4_q','church','-3/4'],['1/2_rational','decimal','1/2'],['-3/-4_q','int','3/4'],['0.125','rational','1/8'],['+3','rational','3'],['1/2','rational','1/2']])assert.equal(N.formatRational(N.rationalValue(E.parse(source,[],Infinity,encoding).term)),want,source);
 const unreduced=E.parse('6/8_q').term;assert.deepEqual(N.rationalValue(unreduced),[6n,8n],'literal construction must not pre-run qreduce');
 assert.throws(()=>E.parse('1/0_q'),/分母不能为0/);assert.throws(()=>E.parse('2.5_int'),/只接受整数/);
 const formats={rational:'Q{n}'};assert.equal(N.formatRational(N.rationalValue(E.parse('Q-3/4',[],Infinity,'church',formats).term)),'-3/4');
 const state=Default.create();state.draft='-3/4';state.view.numberEncoding='rational';state.view.numberFormats=formats;state.session={original:unreduced,steps:0,dirty:false,halt:'',encodings:['rational']};const saved=S.decode(S.encode(state));assert.equal(saved.view.numberEncoding,'rational');assert.equal(E.readBuiltin(saved.term,'rational'),'有理数 3/4');
});
test('integer signs, division identity and rational rounding cover the difficult negative boundaries',async()=>{
 for(const [a,b,q,r]of [[-7,3,-2,-1],[7,-3,-2,1],[-7,-3,2,-1],[0,3,0,0]]){
  assert.equal(answer(await normal(N.program('idiv',[a+'_int',b+'_int'])),'int'),String(q));assert.equal(answer(await normal(N.program('imod',[a+'_int',b+'_int'])),'int'),String(r));assert.equal(a,q*b+r);
 }
 for(const [op,x,want]of [['qfloor','7/3','2'],['qceil','7/3','3'],['qfloor','-6/3','-2'],['qceil','-6/3','-2'],['qtrunc','-1/3','0']])assert.equal(answer(await normal(N.program(op,[x+'_q'])),'int'),want);
 assert.equal(N.readError(await normal(N.program('qpow',['0_q','-1_int']))),'除数不能为0');assert.equal(answer(await normal(N.program('qpow',['0_q','0_int'])),'rational'),'1');
});
test('decimal comparisons handle leading zeros, unequal scales and negative zero without whole-number expansion',async()=>{
 const a=C.parse('λk.k (λa.λb.b) [0,0] 1'),b=D.encodeLiteral('0');assert.ok(C.equal(await normal(C.A(C.A(N.value('deq'),a),b)),C.parse(P.TRUE)));
 for(const [left,right,want]of [['0.001','0.01',true],['-0.01','-0.001',true],['10','9.9',false],['1.2','1.20',true]])assert.equal(answer(await normal(N.program('dle',[left+'_decimal',right+'_decimal'])),'bool'),String(want));
 const huge='9'.repeat(110)+'.995',result=await normal(N.program('dround',['2_church',huge+'_decimal']));assert.equal(answer(result,'decimal'),'1'+'0'.repeat(110));
 const small='0.'+'0'.repeat(105)+'125';assert.equal(answer(await normal(N.program('dcut',['106_church',small+'_decimal'])),'decimal'),'0.'+'0'.repeat(105)+'1');
});
test('long division generates requested digits rather than constructing an exponential Church iterator',async()=>{
 const result=await normal(N.program('qdecimal',['55_church','1/3_q']));assert.equal(answer(result,'decimal'),'0.'+'3'.repeat(55));assert.equal(answer(await normal(N.program('qdecimal',['0_church','-1/8_q'])),'decimal'),'0');
 const normalize=C.normalize,step=C.step;try{C.normalize=C.step=()=>{throw Error('assembling is not evaluating');};assert.ok(N.program('qadd',['1/2_q','1/3_q']));assert.deepEqual(N.rationalValue(E.parse('6/8_q').term),[6n,8n]);}finally{C.normalize=normalize;C.step=step;}
});
