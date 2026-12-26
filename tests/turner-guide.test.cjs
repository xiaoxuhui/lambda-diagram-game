const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),P=require('../src/combinator-compiler.js'),G=require('../src/combinator-guide.js');
const entries=G.rulesForBasis('turner'),definitionEntries=entries.filter(entry=>entry.kind==='definition');
const names=['i','k','s','b','c',"s'","b'","c'"],definitions=definitionEntries.map((entry,index)=>({name:names[index],term:C.parse(entry.definitionSource)}));
test('all eight Turner primitives have full definitions, input roles and every beta step',()=>{
 assert.equal(definitionEntries.length,8);
 for(const entry of definitionEntries){assert.equal(C.freeVars(C.parse(entry.definitionSource)).size,0);assert.ok(entry.parameterRoles);assert.ok(entry.proof);const lines=entry.walkthrough.split('\n').map(line=>C.parse(line.replace(/^→ /,'')));assert.ok(lines.length>=2);for(let i=1;i<lines.length;i++){const step=C.step(lines[i-1]);assert.ok(step);assert.ok(C.equal(step.term,lines[i]),entry.id+' step '+i);}assert.equal(C.step(lines.at(-1)),null);const result=C.normalize(L.expand(C.parse(entry.before),definitions),1000);assert.ok(C.equal(result.term,C.parse(entry.after)),entry.id);}
});
test('all eight abstraction branches have examples matching the actual Turner converter',async()=>{
 const cases=entries.filter(entry=>entry.kind==='abstraction');assert.equal(cases.length,8);
 for(const entry of cases){const source=C.parse(entry.exampleSource),actual=await P.compileTerm(source,{basis:'turner'});assert.equal(actual.source,entry.exampleResult,entry.id);assert.ok(C.equal(C.normalize(L.expand(actual.term,definitions),10000).term,C.normalize(source,10000).term));}
});
test('every documented application-position shortening preserves beta normal form',()=>{
 const cases=entries.filter(entry=>entry.kind==='shorten');assert.equal(cases.length,12);
 for(const entry of cases){const left=C.normalize(L.expand(C.parse(entry.before),definitions),10000),right=C.normalize(L.expand(C.parse(entry.after),definitions),10000);assert.equal(left.status,'normal');assert.equal(right.status,'normal');assert.ok(C.equal(left.term,right.term),entry.before+' → '+entry.after);}
 const boundary=entries.find(entry=>entry.kind==='boundary');const result=C.normalize(L.expand(C.parse(boundary.after),definitions),1000);assert.ok(C.equal(result.term,C.parse('λx.f x')));assert.ok(!C.equal(result.term,C.parse('f')));
});
