const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),P=require('../src/presets.js'),G=require('../src/guide.js'),L=require('../src/library.js'),E=require('../src/data-encoding.js');
const removed=['picksecond','incmap','notgate','andgate','orgate','xorgate','skkid','twostep','swappick','square','headzero','binomsum','reciprocal','sumlist','productlist','prodlist'];
test('one-off format wrappers are absent from every generated tutorial and sample definition',()=>{
  const aliases=new Set(G.catalog().entries().flatMap(entry=>entry.aliases));for(const name of removed)assert.ok(!aliases.has(name),name);
  for(const example of P.examples){const doc=G.lesson(example);for(const definition of doc.symbols)assert.ok(!removed.includes(definition.name),example.name+': '+definition.name);}
});
test('examples call their existing shared functions and still produce the same results',()=>{
  for(const [prefix,call,want]of [['有序对','snd (pair 3 5)','5'],['丘奇列表 · 映射','map succ [1,2,3]','[2,3,4]'],['S K K','s true true','λx.x'],['组合子 C','c true 2 3','3'],['组合子 W','w mul 3','9'],['丘奇列表 · 首项','pick [1,2,3] 0_church','1'],['丘奇列表 · 折叠求和','[1,2,3] add 0','6'],['丘奇列表 · 折叠乘积','[1,2,3] mul 1','6']]){
    const doc=G.lesson(P.examples.find(example=>example.name.startsWith(prefix)));assert.equal(doc.compact,call,prefix);
    const functions=L.importDefinitions([],doc.symbols,G.libraryNames(doc)).functions,result=C.normalize(L.expand(E.parse(call).term,functions),30000);assert.equal(result.status,'normal');assert.ok(C.equal(result.term,C.parse(want)),prefix);
  }
});
test('compositions that other functions call retain their named definitions',()=>{
  const all=new Map();for(const example of P.examples)for(const definition of G.lesson(example).symbols)all.set(definition.name,definition);
  for(const name of ['mul','succ','map','mux','memorystep','s','c','w'])assert.ok(all.has(name),name);
  for(const [caller,dependency]of [['memorystep','mux'],['memory','memorystep'],['memoryout','memorystep'],['memoryvalue','memorystep']])assert.ok(C.freeVars(C.parse(all.get(caller).source)).has(dependency),caller+' -> '+dependency);
});
test('user functions using old wrapper names remain editable and callable',()=>{
  const original=L.add([],'incmap','λx.x'),next=L.importDefinitions(original,G.lesson(P.examples.find(example=>example.name.startsWith('丘奇列表 · 映射'))).symbols,null,{exact:true});assert.equal(next.functions.find(fn=>fn.name==='incmap'),original[0]);assert.equal(C.format(C.normalize(L.expand(C.parse('incmap z'),next.functions),100).term),'z');
});
