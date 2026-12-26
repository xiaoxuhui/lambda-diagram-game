const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),P=require('../src/presets.js'),H=require('../src/challenges.js'),D=require('../src/decimal.js');
test('six stages cover thirty unique levels in stable order',()=>{
  assert.equal(P.levels.length,30);assert.equal(P.stages.length,6);
  assert.deepEqual(P.levels.map(l=>l.id),Array.from({length:30},(_,i)=>i+1));
  assert.deepEqual(P.stages.flatMap(s=>s.levelIds),P.levels.map(l=>l.id));
  for(const stage of P.stages)assert.equal(stage.levelIds.length,5);
});
test('challenge guidance explains methods without spelling out final results',()=>{
 for(const [id,spoiler] of [[5,/归约成 5/],[9,/得到 λz.z/],[10,/结果可以是/],[21,/0\.3/],[23,/2 × 3 = 6/],[24,/0\.125|1、2、5/],[27,/\(3,6\)/],[28,/2x \+ 3/],[29,/1\/2|½/],[30,/9 − 0|得到 x²/]]){
  const level=P.levels.find(l=>l.id===id);assert.doesNotMatch(level.description+' '+level.hint,spoiler,`level ${id} gives away its answer`);
 }
});
for(const level of P.levels)test(`challenge ${level.id} actually reduces to ${level.targetLabel}`,async()=>{
  for(const key of ['name','topic','description','hint','target','targetLabel'])assert.ok(level[key],key);
  let term=H.compile(level),steps=0;assert.ok(C.findRedex(term),'reference expression still needs reduction');
  while(steps<100000){const next=C.step(term);if(!next)break;term=next.term;steps++;}
  assert.equal(C.findRedex(term),null,`test budget reached at level ${level.id}`);assert.ok(steps>0);
  assert.equal((await H.check(level,term)).status,'pass',`wrong result at level ${level.id}`);
  assert.ok(!await H.matches(level,C.parse('λx.λy.λz.z')),'unrelated result must fail');
  console.log(`Level ${level.id}: ${steps} beta steps`);
});
test('behavioral tests accept alpha and eta variants and protect free variables',async()=>{
  assert.ok(await H.matches(P.levels[0],C.parse('λq.q')));
  assert.ok(await H.matches(P.levels[0],C.parse('λx.λy.x y')));
  assert.ok(await H.matches(P.levels[9],C.parse('λq.y')));
  assert.ok(!await H.matches(P.levels[9],C.parse('λy.y')));
  assert.ok(await H.matches(P.levels[0],C.parse('(λx.x) (λq.q)')),'test applications evaluate on a copy, without requiring a particular normal form');
});

test('first two construction challenges judge the requested function rather than an old demonstration result',async()=>{
 const identity=P.levels[0],first=P.levels[1];
 for(const source of ['λx.x','λa.a'])assert.ok(await H.matches(identity,C.parse(source)),source);
 for(const source of ['λx.λy.x','λa.λb.a','λa.λb.λx.a x']){assert.ok(await H.matches(first,C.parse(source)),source);assert.ok(!await H.matches(identity,C.parse(source)),source);}
 for(const source of ['λx.x','λa.λb.b','λa.λb.c'])assert.ok(!await H.matches(first,C.parse(source)),source);
 assert.ok(await H.matches(first,C.parse('(λp.p) (λa.λb.a)')));
});
test('decimal targets require exact values, reject approximation and accept trailing zeros',async()=>{
  const level=P.levels[23];assert.ok(await H.matches(level,D.encodeLiteral('0.125000')));
  assert.ok(!await H.matches(level,D.encodeLiteral('0.12')));
  const value=D.encodeLiteral('0.125');
  // Change the encoded approximation flag while retaining the exact same digits.
  const mark=t=>t.type==='abs'?C.L(t.param,mark(t.body)):C.A(t.fn,C.parse('λt f.t'));
  assert.ok(!await H.matches(level,mark(value)));
  assert.ok(!await H.matches(level,C.parse('λx.x')));
  let digits=C.parse('λc.λn.n');for(const digit of [0,1,2,5])digits=C.L('c',C.L('n',C.A(C.A(C.V('c'),C.parse(String(digit))),digits)));
  const legacy=approximate=>C.L('k',[C.parse(P.I),C.parse(P.FALSE),digits,C.parse('3'),C.parse(approximate?P.TRUE:P.FALSE)].reduce(C.A,C.V('k')));
  assert.equal(D.read(legacy(true)).approximate,true);assert.ok(!await H.matches(level,legacy(true)));assert.ok(await H.matches(level,legacy(false)));
});

test('zero predicate is exercised on zero and positive inputs, accepting different implementations',async()=>{
 const level=P.levels[19],variants=['λn.n (λx.λa.λb.b) (λa.λb.a)','λn.λa.λb.n (λz.b) a'];
 assert.ok(!C.equal(C.parse(variants[0]),C.parse(variants[1])));
 for(const source of variants){const result=await H.check(level,C.parse(source));assert.deepEqual(result,{status:'pass',passed:8,total:8});}
 for(const source of ['λn.λa.λb.a','λn.λa.λb.b','λn.n (λb.λt.λf.b f t) (λt.λf.t)'])assert.equal((await H.check(level,C.parse(source))).status,'fail',source);
});

test('data observations canonicalize alternative digit and rational implementations',async()=>{
 const decimal=C.parse('λk.k (λa.λb.λx.a x) [0,3] (λf.f)');assert.equal(D.read(decimal),null);assert.ok(await H.matches(P.levels[20],decimal));
 const polynomial=C.parse('λc.λn.c (λk.k (λf.λx.f (f x)) (λf.f)) (c (λk.k (λf.λx.f (f (f x))) (λf.f)) n)');assert.ok(await H.matches(P.levels[27],polynomial));
});

test('loops, unbounded output, exhausted budgets and cancellation never become wrong-answer verdicts',async()=>{
 assert.equal(H.DEFAULT_TIMEOUT_MS,1000);
 for(const source of ['(λx.x x) (λx.x x)','λa.(λx.x x) (λx.f (x x))']){
  const start=performance.now(),result=await H.check(P.levels[0],C.parse(source),{workLimit:3000,timeoutMs:250});assert.equal(result.status,'inconclusive');assert.ok(performance.now()-start<1500);
 }
 assert.equal((await H.check(P.levels[0],C.parse('λx.x'),{workLimit:1})).status,'inconclusive');
 const controller=new AbortController();controller.abort();assert.equal((await H.check(P.levels[0],C.parse('λx.x'),{signal:controller.signal})).status,'cancelled');
});

test('function environments and fresh markers cannot mask a wrong submission',async()=>{
 assert.ok(await H.matches(P.levels[0],C.V('mine'),{functions:[{name:'mine',term:C.parse('λx.λy.x y')}]}));
 assert.ok(!await H.matches(P.levels[0],C.parse('λx.inputcheck1')));
});
