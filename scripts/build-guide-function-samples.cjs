const fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),E=require('../src/data-encoding.js'),L=require('../src/library.js'),Lazy=require('../src/lazy-eval.js'),P=require('../src/presets.js'),G=require('../src/guide.js');
const symbols=new Map(),functions=[];
for(const example of P.examples)for(const symbol of G.lesson(example).symbols)if(!symbols.has(symbol.name)){symbols.set(symbol.name,symbol);functions.push({name:symbol.name,term:L.expand(C.parse(symbol.source),functions)});}
function pretty(term){
 const literals=new Map();let next=0;
 function walk(t){const number=C.churchNumber(t);if(number!==null&&number>0){const key='__number_'+(++next)+'__';literals.set(key,number+'_church');return C.V(key);}return t.type==='abs'?C.L(t.param,walk(t.body)):t.type==='app'?C.A(walk(t.fn),walk(t.arg)):t;}
 return C.format(walk(term)).replace(/__number_[0-9]+__/g,key=>literals.get(key));
}
async function main(){
 const fixtures=JSON.parse(fs.readFileSync(path.join(__dirname,'guide-function-fixtures.json'),'utf8')),samples={};
 for(const fixture of fixtures){
  const symbol=symbols.get(fixture.name);if(!symbol)throw Error('Unknown fixture function: '+fixture.name);
  const term=E.parse(fixture.call).term;
  const result=await Lazy.normalize(L.expand(term,functions),{signal:AbortSignal.timeout(10000),growthWindowMs:0,workLimit:12000000});
  if(fixture.expected){
   const expected=E.parse(fixture.expected).term;
   if(C.freeVars(expected).size)throw Error('Expected results must be closed data: '+fixture.name);
   const normal=await Lazy.normalize(expected,{signal:AbortSignal.timeout(10000),growthWindowMs:0,workLimit:12000000});
   if(!C.equal(result,normal))throw Error('Wrong example result for '+fixture.name+': '+pretty(result)+'; expected '+pretty(normal));
  }
  const requires=[...C.freeVars(term)].filter(name=>name!==fixture.name),standaloneCall=pretty(L.expand(term,functions.filter(fn=>fn.name!==fixture.name)));
  const sample={source:symbol.source,call:fixture.call,result:pretty(result),context:fixture.context,requires,standaloneCall};
  if(fixture.domain==='list'){if(!samples[fixture.name])throw Error('Put the main case before its list variant.');samples[fixture.name].listExample=sample;}
  else{if(samples[fixture.name])throw Error('Duplicate fixture: '+fixture.name);samples[fixture.name]=sample;}
 }
 for(const name of symbols.keys())if(!samples[name])throw Error('Missing a standalone fixture: '+name);
 fs.writeFileSync(path.join(__dirname,'../src/guide-function-samples.json'),JSON.stringify(samples,null,2)+'\n');
 console.log('Verified standalone function examples:',Object.keys(samples).length);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
