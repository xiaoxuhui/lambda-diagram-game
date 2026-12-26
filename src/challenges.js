(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js'),D=root.LambdaDecimal||require('./decimal.js'),M=root.LambdaPolynomial||require('./polynomial.js'),P=root.LambdaPresets||require('./presets.js'),Lazy=root.LambdaLazyEval||require('./lazy-eval.js');
  const DEFAULT_TIMEOUT_MS=1000,yes=C.parse(P.TRUE),no=C.parse(P.FALSE),zero=C.parse('0');
  const call=(fn,...args)=>args.reduce((value,arg)=>C.A(value,arg),fn);
  const nat=C.parse('λn.n (λv.λf.λx.f (v f x)) (λf.λx.x)');
  const bool=C.L('p',call(C.V('p'),yes,no));
  const nil=C.parse('λc.λn.n'),cons=C.parse('λh.λt.λc.λn.c h (t c n)');
  const list=convert=>C.L('xs',call(C.V('xs'),C.L('h',C.L('t',call(cons,C.A(convert,C.V('h')),C.V('t')))),nil));
  const rationalObserver=C.parse('λn.λd.λk.k n d');
  const rational=C.L('r',C.A(C.V('r'),C.L('n',C.L('d',call(rationalObserver,C.A(nat,C.V('n')),C.A(nat,C.V('d')))))));
  const decimalObserver=C.L('s',C.L('ds',C.L('p',C.L('k',call(C.V('k'),C.A(bool,C.V('s')),C.A(list(nat),C.V('ds')),C.A(nat,C.V('p')))))));
  function compile(level){const source=P.sourceFor(level);return level.encoding==='decimal'?C.parseInput(source):C.parse(source);}
  // Compare observations up to eta, allowing a returned function λx.f x.
  // This never rewrites the submitted expression, diagram or reduction history.
  function eta(term,tick){
    const stack=[{node:term}],values=[];
    const free=(term,name)=>{const pending=[term];while(pending.length){tick();const t=pending.pop();if(t.type==='var'){if(t.name===name)return true;}else if(t.type==='app')pending.push(t.fn,t.arg);else if(t.param!==name)pending.push(t.body);}return false;};
    while(stack.length){tick();const {node,done}=stack.pop();if(node.type==='var'){values.push(node);continue;}
      if(!done){stack.push({node,done:true});if(node.type==='abs')stack.push({node:node.body});else stack.push({node:node.arg},{node:node.fn});continue;}
      if(node.type==='app'){const arg=values.pop(),fn=values.pop();values.push(C.A(fn,arg));}
      else{const body=values.pop();values.push(body.type==='app'&&body.arg.type==='var'&&body.arg.name===node.param&&!free(body.fn,node.param)?body.fn:C.L(node.param,body));}
    }return values[0];
  }
  async function check(level,term,{signal,functions=[],timeoutMs=DEFAULT_TIMEOUT_MS,workLimit=200000,spaceLimit=12000,onProgress}={}){
    if(!term)return {status:'fail',passed:0,total:0};
    const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,timeoutMs),started=performance.now();
    if(signal?.aborted)controller.abort();else signal?.addEventListener('abort',abort,{once:true});
    let work=0,passed=0,total=0;
    const tick=()=>{if(controller.signal.aborted||performance.now()-started>=timeoutMs||++work>workLimit){const error=new Error('输入检验未在本次预算内完成。');error.name='EvaluationBudgetError';throw error;}};
    const normalize=async value=>{tick();return Lazy.normalize(value,{signal:controller.signal,functions,growthWindowMs:0,waitWindowMs:timeoutMs,workLimit,spaceLimit,onProgress:()=>tick()});};
    const same=async(actual,expected)=>C.equal(eta(await normalize(actual),tick),eta(await normalize(expected),tick));
    const cases=[];const add=(actual,expected)=>cases.push({actual,expected});
    try{
      // Markers cannot collide with the player's free names or saved functions.
      const names=new Set(C.freeVars(term));for(const fn of functions){names.add(fn.name);for(const name of C.freeVars(fn.term))names.add(name);}
      const marker=()=>{let name='inputcheck'+names.size;while(names.has(name))name+="'";names.add(name);return C.V(name);};
      const a=marker(),b=marker(),c=marker(),target=level.targetType?null:C.parse(level.target);
      const kind=level.behavior??(level.id===10?'free-constant':C.equal(target??zero,yes)||C.equal(target??zero,no)?'boolean':C.equal(target??zero,C.parse(P.I))?'identity':'number');
      const values=[a,b,yes,no,C.parse('3'),C.L('u',C.A(c,C.V('u'))),C.churchList([C.parse('1'),C.parse('2')])];
      if(level.targetType==='decimal'){
        total=1;
        // Observe sign, digits and places through the decimal continuation.
        const value=D.read(await normalize(C.A(term,decimalObserver)));
        let accepted=value&&!value.error&&!value.approximate&&D.format(value)===level.target;
        if(!accepted){const legacy=D.read(await normalize(term));accepted=legacy&&!legacy.error&&!legacy.approximate&&D.format(legacy)===level.target;}
        return {status:accepted?'pass':'fail',passed:accepted?1:0,total};
      }
      if(level.targetType==='polynomial'||level.targetType==='rational'){
        total=1;const observation=level.targetType==='polynomial'?C.A(list(rational),term):C.A(rational,term),value=await normalize(observation);
        const result=level.targetType==='polynomial'?M.formatPolynomial(M.readPolynomial(value)):M.formatRational(M.readRational(value));
        return {status:result===level.target?'pass':'fail',passed:result===level.target?1:0,total};
      }
      if(kind==='iszero'){
        for(const n of [0,1,2,3,5,8,13,32])add(call(term,C.parse(String(n)),a,b),n===0?a:b);
      }else if(kind==='identity')for(const value of values)add(C.A(term,value),value);
      else if(kind==='first'||kind==='boolean'){
        const first=kind==='first'||C.equal(target,yes);
        for(const [left,right] of [[a,b],[b,a],[yes,no],[no,yes],[C.parse('0'),C.parse('3')],[values[5],values[6]]])add(call(term,left,right),first?left:right);
      }else if(kind==='free-constant')for(const value of values)add(C.A(term,value),C.V('y'));
      else{
        const n=C.churchNumber(target);if(n===null)throw new Error('该关卡缺少输入检验规则。');
        for(const [f,x] of [[a,b],[b,a],[C.L('z',C.A(c,C.A(c,C.V('z')))),a]]){let expected=x;for(let i=0;i<n;i++)expected=C.A(f,expected);add(call(term,f,x),expected);}
      }
      total=cases.length;
      for(const test of cases){tick();if(!await same(test.actual,test.expected))return {status:'fail',passed,total};passed++;onProgress?.({passed,total});}
      return {status:'pass',passed,total};
    }catch(error){return {status:signal?.aborted?'cancelled':'inconclusive',passed,total,message:'输入检验未完成，尚未确定是否正确；请检查是否存在循环或过大的计算。'};}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  const API={DEFAULT_TIMEOUT_MS,compile,check,matches:async(level,term,options)=>(await check(level,term,options)).status==='pass'};root.LambdaChallenges=API;
  if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
