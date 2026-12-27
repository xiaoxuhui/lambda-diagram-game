const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),Compiler=require('../src/parameter-compiler.js');
const normal=t=>{const result=C.normalize(t,20000);assert.equal(result.status,'normal');return result.term;};
test('named functions and dependencies become explicit parameters, once per function',()=>{
 const functions=L.importDefinitions([],[{name:'inc',source:'λn.λf.λx.f (n f x)'},{name:'twice',source:'λn.inc (inc n)'}],null,{exact:true}).functions;
 const input=C.parse('twice (twice 1)'),result=Compiler.compileTerm(input,{functions});
 assert.deepEqual(result.used,['inc','twice']);assert.equal(result.term.fn.param,'inc');assert.equal(result.term.fn.body.fn.param,'twice');
 assert.ok(C.equal(normal(result.term),C.parse('5')));assert.ok(C.equal(normal(result.term),normal(L.expand(input,functions))));
 assert.deepEqual(Compiler.compileTerm(result.term,{functions}).used,[]);
});
test('frozen definitions retain their original free names even if a later library entry uses that name',()=>{
 const original=L.add([],'f','λx.g'),input=C.parse('f external'),result=Compiler.compileTerm(input,{functions:original});
 assert.deepEqual([...C.freeVars(result.term)].sort(),['external','g']);assert.ok(C.equal(normal(result.term),normal(L.expand(input,original))));
 const functions=L.add(original,'g','λx.x');assert.throws(()=>Compiler.compileTerm(C.parse('f g'),{functions}),/保留的自由变量.*同名/);
});
test('lexical shadowing and external variables are preserved without calculating during compilation',()=>{
 const functions=L.importDefinitions([],[{name:'helper',source:'λx.external'}],null,{exact:true}).functions,input=C.parse('λexternal.helper external');
 const step=C.step,normalize=C.normalize;let result;try{C.step=C.normalize=()=>{throw Error('compilation is not evaluation');};result=Compiler.compileTerm(input,{functions});}finally{C.step=step;C.normalize=normalize;}
 assert.ok(C.equal(normal(result.term),normal(L.expand(input,functions))));assert.deepEqual([...C.freeVars(result.term)],['external']);
 assert.deepEqual(Compiler.compileTerm(C.parse('λhelper.helper'),{functions}).used,[]);
});
test('unknown references and explicit recursion remain untouched; cancellation and dependency cycles are reported',()=>{
 const term=C.parse('(λx.x x) (λx.x x)'),result=Compiler.compileTerm(term);assert.equal(result.term,term);assert.deepEqual(result.used,[]);
 const controller=new AbortController();controller.abort();assert.throws(()=>Compiler.compileTerm(C.V('f'),{functions:[{name:'f',term:C.parse('λx.x')}],signal:controller.signal}),/abort/i);
 const functions=[{name:'a',named:true,term:C.V('b')},{name:'b',named:true,term:C.V('a')}];assert.throws(()=>Compiler.compileTerm(C.V('a'),{functions}),/循环引用/);
});
test('long dependency chains are collected without a recursion depth or function-count limit',()=>{
 const functions=[{name:'f0',named:true,term:C.parse('λx.x')}];for(let index=1;index<1500;index++)functions.push({name:'f'+index,named:true,term:C.V('f'+(index-1))});
 const result=Compiler.compileTerm(C.V('f1499'),{functions});assert.equal(result.used.length,1500);assert.equal(result.used[0],'f0');assert.equal(result.used.at(-1),'f1499');assert.equal(C.freeVars(result.term).size,0);
});
