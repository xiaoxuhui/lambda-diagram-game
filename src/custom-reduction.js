(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js'),paths=new Set(['body','fn','arg']);
  function canonical(term){
    const out=[],bound=new Map(),stack=[{node:term}];let depth=0;
    while(stack.length){const {node,exit}=stack.pop();if(exit){bound.get(node.param).pop();depth--;continue;}
      if(node.type==='var'){const level=bound.get(node.name)?.at(-1);out.push(level===undefined?'f'+JSON.stringify(node.name):'v'+(depth-level-1)+':');}
      else if(node.type==='abs'){out.push('l');const levels=bound.get(node.param)||[];levels.push(depth++);bound.set(node.param,levels);stack.push({node,exit:true},{node:node.body});}
      else{out.push('a');stack.push({node:node.arg},{node:node.fn});}
    }return out.join('');
  }
  function key(term,definitions,options){
    const registry=new Map(definitions.map(fn=>[fn.name,fn.term])),seen=new Set(),pending=options.unfoldFunctions?[...C.freeVars(term)]:[];
    while(pending.length){const name=pending.pop();if(seen.has(name)||!registry.has(name))continue;seen.add(name);pending.push(...C.freeVars(registry.get(name)));}
    return JSON.stringify([1,!!options.unfoldFunctions,!!options.dataAsFunctions,canonical(term),[...seen].sort().map(name=>[name,canonical(registry.get(name))])]);
  }
  function validate(records){
    if(!Array.isArray(records))throw new C.LambdaError('自定义归约记录需为列表。');const seen=new Set();
    return records.map(entry=>{if(!entry||typeof entry.key!=='string'||seen.has(entry.key)||!entry.choice||!['beta','unfold'].includes(entry.choice.kind)||!Array.isArray(entry.choice.path)||entry.choice.path.some(part=>!paths.has(part)))throw new C.LambdaError('自定义归约记录不合法。');
      let parts;try{parts=JSON.parse(entry.key);}catch{}if(!Array.isArray(parts)||parts.length!==5||parts[0]!==1||typeof parts[1]!=='boolean'||typeof parts[2]!=='boolean'||typeof parts[3]!=='string'||!Array.isArray(parts[4])||parts[4].some(fn=>!Array.isArray(fn)||fn.length!==2||typeof fn[0]!=='string'||typeof fn[1]!=='string'))throw new C.LambdaError('自定义归约匹配条件不合法。');seen.add(entry.key);return {key:entry.key,choice:{kind:entry.choice.kind,path:entry.choice.path.slice()}};
    });
  }
  function selected(term,choice,definitions,options){
    const bound=new Set();let node=term;
    for(const part of choice.path){if(node?.type==='abs'&&part==='body'){bound.add(node.param);node=node.body;}else if(node?.type==='app'&&(part==='fn'||part==='arg'))node=node[part];else return null;}
    if(choice.kind==='beta')return node?.type==='app'&&node.fn.type==='abs'?{term:node,path:choice.path.slice()}:null;
    return options.unfoldFunctions&&node?.type==='var'&&!bound.has(node.name)&&definitions.some(fn=>fn.name===node.name)?{kind:'unfold',term:node,path:choice.path.slice()}:null;
  }
  function create(initial=[]){
    let entries=new Map();const cache=new WeakMap();
    // Prepared terms and frozen session definitions are immutable, so repeated
    // paints reuse the same key instead of rescanning a large expression.
    const stateKey=(term,definitions,options)=>{let values=cache.get(term);if(!values){values=new Map();cache.set(term,values);}const flags=String(!!options.unfoldFunctions)+String(!!options.dataAsFunctions);const old=values.get(flags);if(old?.definitions===definitions)return old.key;const value=key(term,definitions,options);values.set(flags,{definitions,key:value});return value;};
    function restore(records){entries=new Map(validate(records).map(entry=>[entry.key,entry]));}
    restore(initial);
    return {restore,get size(){return entries.size;},capture:()=>[...entries.values()].map(entry=>({key:entry.key,choice:{kind:entry.choice.kind,path:entry.choice.path.slice()}})),
      find(term,definitions,options){if(!entries.size)return null;const entry=entries.get(stateKey(term,definitions,options));return entry?selected(term,entry.choice,definitions,options):null;},
      record(term,definitions,options,choice){if(!selected(term,choice,definitions,options))throw new C.LambdaError('选择的位置不能归约或展开。');const id=stateKey(term,definitions,options);entries.set(id,{key:id,choice:{kind:choice.kind,path:choice.path.slice()}});}
    };
  }
  const API={create,validate,key};root.LambdaCustomReduction=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
