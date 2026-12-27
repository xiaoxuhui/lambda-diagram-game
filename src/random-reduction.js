(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js');
  function create(functions=[],{random=()=>Math.random()}={}){
    const names=new Set(functions.map(fn=>fn.name)),available=new WeakMap();
    function canUnfold(term){
      if(!names.size)return false;
      if(!available.has(term))available.set(term,[...C.freeVars(term)].some(name=>names.has(name)));
      return available.get(term);
    }
    function find(term){
      const pending=[{term,route:null}],bound=new Map();let chosen=null,count=0;
      function consider(entry,kind){count++;if(count===1||random()<1/count)chosen={term:entry.term,route:entry.route,kind};}
      while(pending.length){
        const entry=pending.pop();
        if(entry.exit!==undefined){const depth=bound.get(entry.exit)-1;if(depth)bound.set(entry.exit,depth);else bound.delete(entry.exit);continue;}
        const node=entry.term;if(!C.hasRedex(node)&&!canUnfold(node))continue;
        if(node.type==='var'){
          if(names.has(node.name)&&!bound.has(node.name))consider(entry,'unfold');
        }else if(node.type==='abs'){
          bound.set(node.param,(bound.get(node.param)??0)+1);
          pending.push({exit:node.param},{term:node.body,route:{part:'body',parent:entry.route}});
        }else{
          if(node.fn.type==='abs')consider(entry,'beta');
          pending.push({term:node.arg,route:{part:'arg',parent:entry.route}},{term:node.fn,route:{part:'fn',parent:entry.route}});
        }
      }
      if(!chosen)return null;
      const path=[];for(let route=chosen.route;route;route=route.parent)path.push(route.part);
      return {term:chosen.term,path:path.reverse(),kind:chosen.kind,candidates:count};
    }
    return {find};
  }
  const API={create};root.LambdaRandomReduction=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
