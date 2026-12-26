const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),P=require('../src/presets.js'),G=require('../src/guide.js');
test('dependency collection visits used functions, includes leaves once, and ignores unrelated branches',()=>{
  const definitions=[{name:'main',source:'λx.left x (right x)'},{name:'left',source:'λx.shared x'},{name:'right',source:'λx.shared x'},{name:'shared',source:'λx.x'},{name:'unused',source:'unused'}],before=JSON.stringify(definitions);
  const graph=L.dependencies(definitions,['main']);assert.deepEqual(graph.definitions.map(fn=>fn.name),['shared','left','right','main']);assert.deepEqual(graph.nodes.find(node=>node.name==='shared').children,[]);assert.deepEqual(graph.nodes.find(node=>node.name==='main').children,['left','right']);assert.equal(JSON.stringify(definitions),before);
});
test('local parameters and unknown external variables do not become dependency nodes; analysis never runs code',()=>{
  const definitions=[{name:'main',source:'λhelper.λx.helper x external'},{name:'helper',source:'λx.x'}],step=C.step,normalize=C.normalize;
  try{C.step=C.normalize=()=>{throw Error('must not evaluate');};assert.deepEqual(L.dependencies(definitions,['main']).definitions.map(fn=>fn.name),['main']);}finally{C.step=step;C.normalize=normalize;}
  assert.throws(()=>L.dependencies([{name:'a',source:'b'},{name:'b',source:'a'}],['a']),/依赖循环/);
  assert.throws(()=>L.dependencies([],['missing']),/缺少函数/);
});
test('long dependency chains use an explicit traversal stack',()=>{
  const definitions=[{name:'f0',source:'λx.x'}];for(let i=1;i<=3000;i++)definitions.push({name:'f'+i,source:`λx.f${i-1} x`});const graph=L.dependencies(definitions,['f3000']);assert.equal(graph.definitions.length,3001);assert.equal(graph.definitions[0].name,'f0');
});
test('comparison lessons and imports include only the leq subtree and ignore unused-name conflicts',()=>{
  const doc=G.lesson(P.examples.find(example=>example.name.startsWith('比较'))),names=doc.symbols.map(symbol=>symbol.name);
  assert.deepEqual(new Set(names),new Set(['leq','iszero','sub','pred','id','true','false']));assert.ok(!doc.foundation.includes('mul ='));assert.ok(!doc.foundation.includes('pair ='));
  const before=L.add([],'mul','λx.other'),result=L.importDefinitions(before,doc.symbols,null,{exact:true});assert.equal(result.functions.find(fn=>fn.name==='mul').source,'λx.other');assert.equal(result.added.length,7);
});
test('every displayed definition is reachable from the sample roots, including function-valued arguments',()=>{
  for(const example of P.examples){const doc=G.lesson(example),graph=L.dependencies(doc.symbols,doc.dependencies.roots);assert.deepEqual(graph.definitions.map(fn=>fn.name),doc.symbols.map(fn=>fn.name),example.name);
    const introduced=new Set();for(const symbol of doc.symbols){for(const dependency of C.freeVars(C.parse(symbol.source)))if(doc.symbols.some(entry=>entry.name===dependency))assert.ok(introduced.has(dependency),example.name+': '+symbol.name+' uses '+dependency+' before definition');introduced.add(symbol.name);}
    for(const name of doc.argumentFunctions??[])if(doc.symbols.some(fn=>fn.name===name))assert.ok(doc.dependencies.roots.includes(name),example.name+': '+name);
    for(const node of doc.dependencies.nodes)for(const name of node.children)assert.ok(doc.symbols.some(fn=>fn.name===name),example.name+': '+name);
  }
});
