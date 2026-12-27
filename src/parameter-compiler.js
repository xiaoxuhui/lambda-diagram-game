(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js');
  // Reify library lookup as explicit lambda parameters, outside evaluation.
  // Frozen user definitions keep their free variables; named definitions use
  // exactly the same dependency lookup as LambdaLibrary.functionValue.
  function compileTerm(term,{functions=[],signal}={}){
    const registry=new Map(functions.map(fn=>[fn.name,fn])),ordered=[],active=new Set(),done=new Set();
    const canceled=()=>signal?.throwIfAborted();
    function visit(name){
      const stack=[{name}];while(stack.length){
        canceled();const frame=stack.pop();if(done.has(frame.name))continue;const fn=registry.get(frame.name);
        if(frame.exit){active.delete(frame.name);done.add(frame.name);ordered.push(fn);continue;}
        if(active.has(frame.name))throw new C.LambdaError('函数定义存在循环引用：'+frame.name+'；递归请使用显式不动点组合子。');
        active.add(frame.name);stack.push({name:frame.name,exit:true});
        if(fn.named)for(const dependency of [...C.freeVars(fn.term)].reverse())if(registry.has(dependency))stack.push({name:dependency});
      }
    }
    canceled();
    for(const name of C.freeVars(term))if(registry.has(name))visit(name);
    const occupied=new Set([...C.freeVars(term)].filter(name=>!registry.has(name))),aliases=new Map();
    for(const fn of ordered)for(const name of C.freeVars(fn.term))if(!fn.named||!registry.has(name)){
      // Serialized output will later pass through ordinary library lookup.
      // Exposing a frozen free variable that now has a library definition
      // would change its meaning at that point, even with fresh binder names.
      if(!fn.named&&registry.has(name))throw new C.LambdaError('函数「'+fn.name+'」保留的自由变量「'+name+'」与当前函数库同名，无法安全写成传参原式。请先处理该同名变量；原表达式未更改。');
      occupied.add(name);
    }
    for(const fn of ordered){let name=fn.name;while(occupied.has(name))name+="'";occupied.add(name);aliases.set(fn.name,name);}
    // Substitute simultaneously, so an alias cannot accidentally become another
    // function reference during the next substitution.
    function rename(node,names){
      const replacements=[];let result=node,index=0;
      const reserved=new Set([...C.freeVars(node),...occupied,...aliases.keys()]);
      for(const name of C.freeVars(node))if(names.has(name)){
        const alias=aliases.get(name);if(alias===name)continue;
        let placeholder;do{placeholder='parameterCompiler'+(++index);}while(reserved.has(placeholder));reserved.add(placeholder);
        result=C.substitute(result,name,C.V(placeholder));replacements.push([placeholder,alias]);
      }
      for(const [placeholder,alias] of replacements)result=C.substitute(result,placeholder,C.V(alias));return result;
    }
    let result=rename(term,new Set(ordered.map(fn=>fn.name)));
    const libraryNames=new Set(registry.keys());
    for(const fn of ordered.slice().reverse()){
      canceled();const value=fn.named?rename(fn.term,libraryNames):fn.term;
      result=C.A(C.L(aliases.get(fn.name),result),value);
    }
    return {term:result,source:C.format(result),used:ordered.map(fn=>fn.name),bindings:ordered.map(fn=>({name:fn.name,parameter:aliases.get(fn.name)})),definitions:[],ready:[],reused:[]};
  }
  const API={compileTerm};root.LambdaParameterCompiler=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
