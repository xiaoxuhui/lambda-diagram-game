(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js');
  const definitions=[
    ['i','i','λx.x','原样返回输入。'],['k','k','λa b.a','保留第一项，忽略第二项。'],['b','b','λf g x.f (g x)','复合：先g后f。'],
    ['c','c','λf x y.f y x','交换两个输入。'],['s','s','λf g x.f x (g x)','把同一输入交给两个函数。'],['w','w','λf x.f x x','把一个输入复制为两个参数。'],
    ['m','m','λx.x x','自应用：把输入应用于自身。'],['a','a','λf x.f x','显式函数应用；也与丘奇数1同形。'],
    ['t','t','λx f.f x','把已保存的值交给后来的函数。'],['v','v','λx y f.f x y','保存两个值，再交给读取函数。'],
    ['q','q','λf g x.g (f x)','反向复合：先f后g。'],['f','f','λx y g.g y x','保存两个值，按交换后的顺序读取。'],
    ['r','r','λx f y.f y x','保存一个值作为函数的第二个输入。'],['d','d','λf g x y.f (g x) y','只对第一个输入预处理。'],
    ['e','e','λf g h x.f g (h x)','保留第一个输入，只预处理第二个输入。'],['j','j','λf x y z.f x (f z y)','将同一个函数嵌套调用两次。'],
    ['h','h','λf x y.f x y x','在第一和第三个位置使用同一输入。'],['l','l','λf g.f (g g)','自应用后把结果交给函数。'],
    ['o','o','λf g.g (f g)','把处理结果交回原输入函数。'],['phi','phi','λf g h x.f (g x) (h x)','同一输入经两路处理后合并。'],
    ['psi','psi','λf g x y.f (g x) (g y)','两个输入先经过同一个处理函数再合并。'],
    ['y','y','λf.(λx.f (x x)) (λx.f (x x))','正规序不动点组合子，供递归使用。'],
    ['z','z','λf.(λx.f (λv.x x v)) (λx.f (λv.x x v))','以额外函数延迟递归的应用序不动点组合子。'],
    ['iota','iota','λf.f (λx.λy.λz.x z (y z)) (λx.λy.x)','iota：把s和k交给输入函数；只用iota和应用即可表达任意λ式。'],
    ['cp',"c'",'λp.λq.λr.λx.p (q x) r','Turner扩展交换：只把最后一个输入交给中间函数。']
  ].map(([key,name,source,description],index)=>({key,name,source:C.explicitLambdas(source),term:C.parse(source),description,extended:index>=6}));
  const combinators=new Map(definitions.map(d=>[d.key,{type:'combinator',key:d.key}]));
  const app=(fn,arg)=>({type:'app',fn,arg}),call=(key,...args)=>args.reduce(app,combinators.get(key));
  const SK={s:combinators.get('s'),k:combinators.get('k')};
  const falseLambda=C.parse('λa.λb.b');
  SK.i=call('s',SK.k,SK.k);SK.false=call('s',SK.k);SK.b=call('s',call('k',SK.s),SK.k);
  SK.c=call('s',app(app(SK.b,SK.b),SK.s),call('k',SK.k));SK.w=call('s',SK.s,SK.false);
  const IOTA={iota:combinators.get('iota')};
  IOTA.i=app(IOTA.iota,IOTA.iota);IOTA.false=app(IOTA.iota,IOTA.i);IOTA.k=app(IOTA.iota,IOTA.false);IOTA.s=app(IOTA.iota,IOTA.k);
  IOTA.expanded=call('c',call('c',combinators.get('i'),combinators.get('s')),combinators.get('k'));
  SK.iota=call('s',call('s',SK.i,call('k',SK.s)),call('k',SK.k));
  const SKI={...SK,i:combinators.get('i'),iota:call('s',call('s',combinators.get('i'),call('k',SK.s)),call('k',SK.k))};
  const BCKW={i:call('w',combinators.get('k')),s:call('b',call('b',combinators.get('w')),call('b',combinators.get('c'),call('b',combinators.get('b'))))};
  BCKW.false=call('c',combinators.get('k'));BCKW.one=call('b',BCKW.i);BCKW.two=call('w',combinators.get('b'));
  BCKW.iota=IOTA.expanded;
  const BCSK={i:SK.i,w:SK.w,false:SK.false,iota:IOTA.expanded};
  const selfApply=C.parse('λx.x x');
  const successor=call('s',combinators.get('b'));
  const successorBCKW=call('b',combinators.get('w'),call('c',call('b',combinators.get('b'),combinators.get('b'))));
  const canonicalFalse=call('k',combinators.get('i'));
  const skkIdentity=call('s',call('k',combinators.get('k')),combinators.get('i'));
  // S' and B' already exist as phi and e. Reuse their definitions, exposing
  // conventional names only when linking a Turner result.
  const turnerNames={phi:"s'",e:"b'",cp:"c'"};
  const turnerKeys=new Set(['i','k','s','b','c','phi','e','cp']);
  function* lowerBasis(term,basis,specialize=true,preserveIota=false,report=null){
    const recipes=basis==='ski'?SKI:basis.startsWith('sk')?SK:basis.startsWith('bcsk')?BCSK:BCKW;
    const keepI=['ski','bcski','bckwi'].includes(basis);
    const pending=[{term}],values=[];
    while(pending.length){yield;const entry=pending.pop(),t=entry.term;
      if(entry.finish){const right=values.pop(),left=values.pop();values.push(entry.finish==='b'?call('s',call('k',left),right):app(left,right));}
      else if(specialize&&same(t,canonicalFalse))values.push(rewritten(report,'basis-false',t,recipes.false));
      else if(specialize&&basis==='bckw'&&same(t,successor))values.push(rewritten(report,'basis-successor',t,successorBCKW));
      else if(specialize&&basis==='sk'&&t.type==='app'&&t.fn.type==='app'&&isKey(t.fn.fn,'b'))pending.push({finish:'b'},{term:t.arg},{term:t.fn.arg});
      else if(t.type==='app')pending.push({term:t,finish:true},{term:t.arg},{term:t.fn});
      else{
        const replacement=t.type==='combinator'&&!(preserveIota&&t.key==='iota')&&!(keepI&&t.key==='i')?recipes[t.key]:null;
        if(replacement&&replacement!==t){report?.({kind:specialize&&basis==='ski'&&t.key==='iota'?'simplify':'basis',body:t,result:replacement,rule:specialize&&basis==='ski'&&t.key==='iota'?'iota-ski-recipe':'basis'});pending.push({term:replacement});}else values.push(t);
      }
    }return values[0];
  }
  function* lowerIota(term,specialize,report=null){
    const pending=[{term}],values=[];
    while(pending.length){yield;const entry=pending.pop(),t=entry.term;
      if(entry.finish){const arg=values.pop();values.push(app(values.pop(),arg));}
      else if(specialize&&same(t,SK.i))values.push(rewritten(report,'iota-i',t,IOTA.i));
      else if(specialize&&same(t,SK.false))values.push(rewritten(report,'iota-false',t,IOTA.false));
      else if(t.type==='app')pending.push({term:t,finish:true},{term:t.arg},{term:t.fn});
      else {const result=t.type==='combinator'?IOTA[t.key]??t:t;values.push(result);if(result!==t)report?.({kind:'basis',body:t,result,rule:'basis'});}
    }return values[0];
  }
  const isKey=(term,key)=>term?.type==='combinator'&&term.key===key;
  function same(a,b){
    const pending=[[a,b]];while(pending.length){const [x,y]=pending.pop();if(x===y)continue;if(!x||!y||x.type!==y.type)return false;
      if(x.type==='app')pending.push([x.fn,y.fn],[x.arg,y.arg]);else if(x.type==='combinator'?x.key!==y.key:x.name!==y.name)return false;
    }return true;
  }
  function rewritten(report,rule,body,result){if(!same(body,result))report?.({kind:'simplify',rule,body,result});return result;}
  function internalSource(term,basis='optimized'){
    const work=[{term}],values=[];
    while(work.length){const {term:t,finish}=work.pop();if(finish==='abs')values.push(C.L(t.param,values.pop()));else if(finish){const arg=values.pop();values.push(C.A(values.pop(),arg));}else if(t.type==='app')work.push({term:t,finish:true},{term:t.arg},{term:t.fn});else if(t.type==='abs')work.push({term:t,finish:'abs'},{term:t.body});else values.push(C.V(t.type==='combinator'?(basis==='turner'?turnerNames[t.key]:null)??definitions.find(d=>d.key===t.key).name:t.name));}
    return C.format(values[0]);
  }
  // Both terms beta-reduce to λf.λx.λy.f x y. Retain all three
  // lambdas: this is not the identity on an arbitrary free variable.
  const eta2=call('b',call('b',combinators.get('i')));
  const eta2Long=call('c',call('b',combinators.get('c'),call('b',call('b',combinators.get('b')),call('c',combinators.get('b'),combinators.get('i')))),combinators.get('i'));
  const constant=term=>term?.type==='app'&&isKey(term.fn,'k')?term.arg:same(term,SK.false)?SK.i:null;
  // These rules preserve beta normal forms, including the number of lambdas.
  // In particular S(K f)I is NOT shortened to an unknown free variable f.
  function shrink(term,sk=true,report=null){
    if(term.type!=='app')return term;
    const change=(rule,result)=>rewritten(report,rule,term,result);
    const left=term.fn,right=term.arg;
    if(same(term,eta2Long))return change('eta-two',eta2);
    // S B is Church successor; it consumes its input with two arguments.
    // B (S B) (λf x y.f x y) therefore beta-reduces back to S B.
    if(left.type==='app'&&isKey(left.fn,'b')&&same(right,eta2)&&left.arg.type==='app'&&isKey(left.arg.fn,'s')&&isKey(left.arg.arg,'b'))return change('successor-eta',left.arg);
    if(left.type==='app'&&isKey(left.fn,'b')&&isKey(left.arg,'b')&&isKey(right,'i'))return change('b-b-i',combinators.get('b'));
    if(!sk)return term;
    if(left.type==='app'&&same(left.fn,SK.b)&&same(left.arg,SK.b)&&same(right,SK.i))return change('sk-b-b-i',SK.b);
    if(left.type==='app'&&isKey(left.fn,'k'))return change('discard',left.arg);
    if(isKey(left,'k')&&same(right,SK.i))return change('sk-false',SK.false);
    if(left.type==='app'&&isKey(left.fn,'s')){
      const first=left.arg;
      if(isKey(first,'k')&&!isKey(right,'k'))return change('sk-identity',SK.i);
      const p=constant(first),q=constant(right);
      if(p!==null&&q!==null)return change('s-two-constants',call('k',app(p,q)));
      if(p!==null&&same(right,SK.i)&&Object.values(SK).some(value=>same(p,value)))return change('s-known-eta',p);
    }
    return term;
  }
  const identityBCKW=term=>isKey(term,'i')||same(term,BCKW.i);
  const bckwArities=[[canonicalFalse,2],[BCKW.i,1],[BCKW.s,3],[BCKW.false,2],[BCKW.one,2],[BCKW.two,2]];
  // A conservative count of leading lambdas, without evaluating the input.
  // Partly applied primitives are functions too; arbitrary free names are not.
  function arityBCKW(term){
    let applied=0,node=term;
    while(node){
      const known=bckwArities.find(([value])=>same(node,value));
      if(known)return Math.max(0,known[1]-applied);
      if(node.type==='combinator')return Math.max(0,({i:1,b:3,c:3,k:2,w:2,s:3}[node.key]??0)-applied);
      if(node.type!=='app')return 0;
      applied++;node=node.fn;
    }return 0;
  }
  const functionBCKW=term=>arityBCKW(term)>=1;
  const function2BCKW=term=>arityBCKW(term)>=2;
  const etaBCKW=term=>term?.type==='app'&&term.fn.type==='app'&&isKey(term.fn.fn,'b')&&identityBCKW(term.arg)?term.fn.arg:null;
  function shrinkBCKW(term,report=null){
    if(term.type!=='app')return term;
    const change=(rule,result)=>rewritten(report,rule,term,result);
    const left=term.fn,right=term.arg;
    if(left.type==='app'&&isKey(left.fn,'k'))return change('discard',left.arg);
    if(left.type==='app'&&left.fn.type==='app'){
      const head=left.fn.fn,p=left.fn.arg,q=left.arg;
      if(isKey(head,'b'))return change('b-apply',app(p,app(q,right)));
      if(isKey(head,'c'))return change('c-apply',app(app(p,right),q));
    }
    if(left.type==='app'&&isKey(left.fn,'w')){
      if(isKey(left.arg,'k'))return change('w-k-apply',right);
      // Duplicating a W argument can itself be a loop (W W W). Keep that
      // expression for the normal evaluator instead of running it here.
      if(right.type!=='app'&&!isKey(right,'w'))return change('w-apply',app(app(left.arg,right),right));
    }
    if(left.type==='app'&&isKey(left.fn,'b')){
      const p=left.arg;
      if((p.type==='app'&&isKey(p.fn,'k'))||same(p,BCKW.false))return change('b-constant-left',p);
      if(right.type==='app'&&isKey(right.fn,'k'))return change('b-constant-right',call('k',app(p,right.arg)));
      if(identityBCKW(p)&&functionBCKW(right))return change('b-identity-left',right);
      if(identityBCKW(right)&&functionBCKW(p))return change('b-identity-right',p);
      const first=etaBCKW(p),second=etaBCKW(right);
      if(first!==null)return change('b-eta-left',call('b',first,right));
      if(second!==null)return change('b-eta-right',call('b',p,second));
      // Right associate composition, exposing constants and identities inside.
      if(p.type==='app'&&p.fn.type==='app'&&isKey(p.fn.fn,'b'))return change('b-associate',call('b',p.fn.arg,call('b',p.arg,right)));
    }
    if(left.type==='app'&&isKey(left.fn,'c')){
      const p=left.arg;if(isKey(p,'k'))return change('c-k',combinators.get('i'));
      if(isKey(p,'b')&&identityBCKW(right))return change('c-b-i',call('b',combinators.get('i')));
      if(same(p,BCKW.false))return change('c-false',call('k',right));
      const value=p.type==='app'&&isKey(p.fn,'k')?p.arg:null;
      if(value!==null)return change('c-constant',call('k',app(value,right)));
      const expanded=etaBCKW(p);if(expanded!==null)return change('c-eta',call('c',expanded,right));
    }
    if(isKey(left,'c')&&right.type==='app'&&isKey(right.fn,'c')&&function2BCKW(right.arg))return change('c-double',right.arg);
    if(isKey(left,'w')){
      if(same(right,BCKW.false))return change('w-false',combinators.get('i'));
      if(right.type==='app'&&isKey(right.fn,'k')&&functionBCKW(right.arg))return change('w-constant',right.arg);
      const expanded=etaBCKW(right);if(expanded!==null)return change('w-eta',call('w',expanded));
    }
    return term;
  }
  // Recognize the inverse of both emitters before introducing another basis.
  // The shared representation keeps I/B/C/S/W as primitives; generated basis
  // recipes never become fresh Lambda abstractions on the next conversion.
  const recipeAliases=[
    [IOTA.i,combinators.get('i')],[IOTA.false,canonicalFalse],[IOTA.k,combinators.get('k')],[IOTA.s,combinators.get('s')],[IOTA.expanded,combinators.get('iota')],
    [SK.i,combinators.get('i')],[SK.false,canonicalFalse],[SK.b,combinators.get('b')],
    [app(app(combinators.get('s'),call('b',combinators.get('b'),combinators.get('s'))),call('k',combinators.get('k'))),combinators.get('c')],
    [call('s',combinators.get('s'),canonicalFalse),combinators.get('w')],
    [BCKW.i,combinators.get('i')],[BCKW.false,canonicalFalse],[BCKW.s,combinators.get('s')],
    [successorBCKW,successor],
    [eta2Long,eta2],
    [call('c',call('b',combinators.get('c'),call('b',call('b',combinators.get('b')),call('b',combinators.get('i')))),combinators.get('i')),eta2],
    [SK.iota,combinators.get('iota')],[SKI.iota,combinators.get('iota')]
  ];
  function canonicalRewrite(term,report){
    if(term.type==='app'&&isKey(term.arg,'i')&&same(term,skkIdentity))return rewritten(report,'s-k-k-i',term,combinators.get('k'));
    for(let index=0;index<recipeAliases.length;index++){const [recipe,value]=recipeAliases[index];if(same(term,recipe))return rewritten(report,'alias-'+index,term,value);}
    if(term.type==='app'&&isKey(term.fn,'i'))return rewritten(report,'identity',term,term.arg);
    if(term.type==='app'&&isKey(term.fn,'iota')){
      if(isKey(term.arg,'k'))return rewritten(report,'iota-k',term,combinators.get('s'));
      if(isKey(term.arg,'i'))return rewritten(report,'iota-identity-input',term,canonicalFalse);
      if(term.arg.type==='app'&&isKey(term.arg.fn,'k'))return rewritten(report,'iota-constant-input',term,app(term.arg.arg,combinators.get('k')));
    }
    if(term.type==='app'&&term.fn.type==='app'&&isKey(term.fn.fn,'s')&&term.fn.arg.type==='app'&&isKey(term.fn.arg.fn,'k'))return rewritten(report,'s-constant-left',term,call('b',term.fn.arg.arg,term.arg));
    const shorter=shrink(term,false,report);
    return shorter!==term?shorter:shrinkBCKW(term,report);
  }
  // These rewrites use I only in a target basis that actually contains I.
  // Every recursive replacement decreases syntax size, so output cleanup
  // cannot run a diverging Lambda program or grow an infinite rewrite chain.
  function shortenI(term,basis,report){
    const change=(rule,result)=>rewritten(report,rule,term,result);
    if(same(term,SK.i)||same(term,BCKW.i))return change('keep-i',combinators.get('i'));
    if(term.type!=='app')return term;
    const left=term.fn,right=term.arg;
    if(isKey(right,'i')&&same(term,skkIdentity))return change('s-k-k-i',combinators.get('k'));
    if(isKey(left,'i'))return change('identity',right);
    if(left.type==='app'&&isKey(left.fn,'k'))return change('discard',left.arg);
    if(left.type==='app'&&isKey(left.fn,'s')){
      if(isKey(left.arg,'k'))return change('s-k-any',combinators.get('i'));
      const p=left.arg.type==='app'&&isKey(left.arg.fn,'k')?left.arg.arg:null;
      const q=right.type==='app'&&isKey(right.fn,'k')?right.arg:null;
      if(p&&q)return change('s-two-constants',call('k',app(p,q)));
      if(p&&isKey(right,'i')&&arityBCKW(p)>=1)return change('s-known-eta',p);
    }
    if(basis==='ski'&&isKey(right,'i')&&same(left,SK.b))return change('ski-one',call('s',call('k',combinators.get('i'))));
    return term;
  }
  function* simplifySteps(term,sk=true,rewrite=null,report=null){
    const work=[{term}],values=[];
    while(work.length){
      yield;const entry=work.pop(),t=entry.term;
      if(entry.finish){const right=values.pop(),left=values.pop(),joined=left===t.fn&&right===t.arg?t:app(left,right),shorter=rewrite?rewrite(joined,report):shrink(joined,sk,report);
        if(shorter!==joined)work.push({term:shorter});else values.push(joined);
      }else if(t.type==='app')work.push({term:t,finish:true},{term:t.arg},{term:t.fn});else values.push(t);
    }return values[0];
  }
  function* numeral(value){
    if(value===0)return SK.false;if(value===1)return app(SK.b,SK.i);
    let result=app(SK.w,SK.b);for(let n=2;n<value;n++){yield;result=call('s',SK.b,result);}return result;
  }
  function* numeralBCKW(value){
    if(value===0)return BCKW.false;
    const bits=[];while(value>2){yield;bits.push(value%2);value=Math.floor(value/2);}
    let result=value===1?BCKW.one:BCKW.two;
    while(bits.length){yield;result=call('b',BCKW.two,result);if(bits.pop())result=app(app(BCKW.s,combinators.get('b')),result);}
    return result;
  }
  function* occurs(name,term){
    const pending=[term];
    while(pending.length){yield;const t=pending.pop();if(t.type==='var'&&t.name===name)return true;if(t.type==='app')pending.push(t.fn,t.arg);}
    return false;
  }
  // JavaScript bracket abstraction; the compiler is never a Lambda program.
  // B/C handle linear branches; S/W handle repeated parameters. Avoid eta
  // contraction so even open functions retain their original beta normal form.
  function* abstract(name,term,basis,report=null){
    const pending=[{term}],values=[];
    const emit=(body,result,rule)=>{values.push(result);report?.({kind:'abstract',param:name,body,result,rule});};
    // B f I is λx.f x. It can be replaced by f only in a position that
    // the surrounding combinator is guaranteed to apply. This is beta-safe
    // even for unknown f; a standalone B f I keeps its outer lambda.
    const applied=value=>basis==='turner'&&value.type==='app'&&isKey(value.arg,'i')&&value.fn.type==='app'&&isKey(value.fn.fn,'b')?value.fn.arg:value;
    while(pending.length){
      yield;const entry=pending.pop(),t=entry.term;
      if(entry.finish==='s'){const right=values.pop(),left=values.pop();emit(t,call('s',applied(left),applied(right)),'s');continue;}
      if(entry.finish==='b'){emit(t,call('b',applied(t.fn),applied(values.pop())),'b');continue;}
      if(entry.finish==='c'){emit(t,call('c',applied(values.pop()),t.arg),'c');continue;}
      if(entry.finish==='ts'){const right=values.pop(),left=values.pop();emit(t,call('phi',applied(t.fn.fn),applied(left),applied(right)),"s'");continue;}
      if(entry.finish==='tb'){emit(t,call('e',applied(t.fn.fn),t.fn.arg,applied(values.pop())),"b'");continue;}
      if(entry.finish==='tc'){emit(t,call('cp',applied(t.fn.fn),applied(values.pop()),t.arg),"c'");continue;}
      if(!(yield* occurs(name,t))){emit(t,call('k',t),'k');continue;}
      if(t.type==='var'){emit(t,basis==='sk'?call('s',combinators.get('k'),combinators.get('k')):combinators.get('i'),'i');continue;}
      if(['sk','ski'].includes(basis)){pending.push({term:t,finish:'s'},{term:t.arg},{term:t.fn});continue;}
      if(basis==='turner'&&t.fn.type==='app'&&!(yield* occurs(name,t.fn.fn))){
        const middle=yield* occurs(name,t.fn.arg),right=yield* occurs(name,t.arg);
        if(middle&&right)pending.push({term:t,finish:'ts'},{term:t.arg},{term:t.fn.arg});
        else if(right)pending.push({term:t,finish:'tb'},{term:t.arg});
        else pending.push({term:t,finish:'tc'},{term:t.fn.arg});
        continue;
      }
      if(basis!=='turner'&&t.arg.type==='var'&&t.arg.name===name&&t.fn.type==='app'&&t.fn.arg.type==='var'&&t.fn.arg.name===name&&!(yield* occurs(name,t.fn.fn))){emit(t,call('w',t.fn.fn),'w');continue;}
      const left=yield* occurs(name,t.fn),right=yield* occurs(name,t.arg);
      if(!left)pending.push({term:t,finish:'b'},{term:t.arg});
      else if(!right)pending.push({term:t,finish:'c'},{term:t.fn});
      else pending.push({term:t,finish:'s'},{term:t.arg},{term:t.fn});
    }
    return values[0];
  }
  function* compileSteps(term,basis,simplify,recognize=true,extended=false,report=null){
    const pending=[{term}],values=[];
    while(pending.length){
      yield;const entry=pending.pop(),t=entry.term;
      if(entry.finish==='app'){const arg=values.pop();values.push(app(values.pop(),arg));continue;}
      if(entry.finish==='abs'){const body=yield* abstract(t.param,values.pop(),basis,report);values.push(simplify?yield* simplifySteps(body):body);continue;}
      if(t.type==='var'){values.push({type:'var',name:t.name});continue;}
      if(t.type==='abs'){
        if(recognize&&basis==='bckw'){
          const value=C.churchNumber(t);if(value!==null){const result=yield* numeralBCKW(value);values.push(result);report?.({kind:'recognize',rule:'number-bckw',body:t,result});continue;}
          if(C.equal(t,falseLambda)){values.push(BCKW.false);report?.({kind:'recognize',rule:'false-bckw',body:t,result:BCKW.false});continue;}
          if(C.equal(t,selfApply)){const result=call('w',BCKW.i);values.push(result);report?.({kind:'recognize',rule:'self-apply',body:t,result});continue;}
        }
        if(simplify){const value=C.churchNumber(t);if(value!==null){const result=yield* numeral(value);values.push(result);report?.({kind:'recognize',rule:'number-sk',body:t,result});continue;}if(C.equal(t,falseLambda)){values.push(SK.false);report?.({kind:'recognize',rule:'false-sk',body:t,result:SK.false});continue;}}
        const known=!recognize||basis==='sk'&&!simplify?null:definitions.find(d=>(basis==='turner'?turnerKeys.has(d.key):extended||!d.extended||d.key==='iota')&&C.equal(t,d.term));
        if(known){const result=simplify?SK[known.key]:combinators.get(known.key);values.push(result);report?.({kind:'recognize',rule:'primitive',body:t,result});}
        else pending.push({term:t,finish:'abs'},{term:t.body});
      }else if(t.type==='app')pending.push({term:t,finish:'app'},{term:t.arg},{term:t.fn});
      else throw new C.LambdaError('待编译的表达式结构不合法。');
    }
    return values[0];
  }
  function* compilePipeline(term,basis,simplify,specialize=true,report=null){
    // General bracket abstraction with the eight Turner primitives. Recognize
    // only the primitive definitions themselves; no numeral/boolean/example
    // lookup, beta evaluation, eta contraction, or post-compilation shortcuts.
    if(basis==='turner')return yield* compileSteps(term,'turner',false,true,false,report);
    if(!specialize){
      // General bracket abstraction only: no numeral/boolean recognition,
      // canonical rewrites, beta simplification or special output recipes.
      const raw=yield* compileSteps(term,basis==='sk'||basis==='iota'?'sk':basis==='ski'?'ski':'optimized',false,false,false,report);
      if(basis==='iota')return yield* lowerIota(yield* lowerBasis(raw,'sk',false,true,report),false,report);
      return ['ski','bckw','bcsk','bcski','bckwi'].includes(basis)?yield* lowerBasis(raw,basis,false,false,report):raw;
    }
    // Preserve the explicitly unsimplified SK API. UI conversions share the
    // same structural representation, then emit only the requested primitives.
    if(basis==='sk'&&!simplify)return yield* compileSteps(term,basis,false,true,false,report);
    const compiled=yield* compileSteps(term,['bckw','bcsk','iota'].includes(basis)?basis:'optimized',false,true,basis==='optimized',report);
    const canonical=yield* simplifySteps(compiled,false,canonicalRewrite,report);
    if(basis==='iota'){
      const ski=yield* lowerBasis(canonical,'ski',true,true,report);
      const shorter=yield* simplifySteps(ski,false,term=>shortenI(term,'ski',report),report);
      return yield* lowerIota(shorter,true,report);
    }
    if(basis==='optimized')return yield* simplifySteps(canonical,false,term=>term.type==='app'&&isKey(term.fn,'b')&&isKey(term.arg,'i')?rewritten(report,'b-i-a',term,combinators.get('a')):term,report);
    const lowered=yield* lowerBasis(canonical,basis,true,false,report);
    return ['ski','bcski','bckwi'].includes(basis)?yield* simplifySteps(lowered,false,(term)=>shortenI(term,basis,report),report):lowered;
  }
  function link(term,original,functions,basis,collision){
    const free=C.freeVars(original),occupied=new Set([...free,...functions.map(f=>f.name)]),required=new Set(),pending=[term];
    while(pending.length){const t=pending.pop();if(t.type==='combinator')required.add(t.key);else if(t.type==='app')pending.push(t.fn,t.arg);}
    const names=new Map(),added=[],duplicates=[],ready=[],reused=[];
    const bases={ski:['s','k','i'],bcski:['b','c','s','k','i'],bckwi:['b','c','k','w','i'],sk:['s','k'],bcsk:['b','c','s','k'],bckw:['b','c','k','w'],iota:['iota'],turner:[...turnerKeys]};
    const available=basis==='optimized'?definitions:definitions.filter(d=>bases[basis].includes(d.key)).map(d=>({...d,name:basis==='turner'?(turnerNames[d.key]??d.key):d.key}));
    for(const d of available){
      if(!required.has(d.key))continue;
      const canonical=basis!=='optimized'||['b','i','k','iota'].includes(d.key);
      const direct=collision==='reuse'?functions.find(f=>f.name===d.name&&!free.has(f.name)):null;
      const existing=direct??functions.find(f=>!free.has(f.name)&&(!canonical||f.name===d.name||collision==='rename'&&f.name.startsWith(d.name)&&/^[0-9]+$/.test(f.name.slice(d.name.length)))&&C.equal(f.term,d.term));
      let name=existing?.name??d.name;
      if(!existing){
        if(occupied.has(name)){
          if(collision==='rename'){let index=2n;while(occupied.has(name))name=d.name+(index++);}
          else if(collision!=='replace'||free.has(name)||!functions.some(fn=>fn.name===name)){duplicates.push(name);continue;}
        }
        occupied.add(name);added.push({name,source:d.source,term:d.term});
      }else (direct?reused:ready).push(name);
      names.set(d.key,name);
    }
    if(duplicates.length){const error=new C.LambdaError('重名已跳过：'+duplicates.join('、')+'。已有函数和原算式保持不变，请处理重名后再转换。');error.duplicates=duplicates;throw error;}
    if([...required].some(key=>!names.has(key)))throw new C.LambdaError('转换结果含有目标组合子库以外的基元。');
    const work=[{term}],values=[];
    while(work.length){const {term:t,finish}=work.pop();if(finish){const arg=values.pop();values.push(C.A(values.pop(),arg));}else if(t.type==='app')work.push({term:t,finish:true},{term:t.arg},{term:t.fn});else values.push(C.V(t.type==='combinator'?names.get(t.key):t.name));}
    const compiled=values[0];return {term:compiled,source:C.format(compiled),definitions:added,used:[...names.values()],ready,reused};
  }
  async function compileTerm(term,{functions=[],signal,onProgress,basis='optimized',simplify=false,specialize=true,collision='skip',explain=false}={}){
    if(!['skip','replace','rename','reuse'].includes(collision))throw new C.LambdaError('函数重名处理方式不合法。');
    if(!['optimized','sk','ski','bckw','bckwi','bcsk','bcski','iota','turner'].includes(basis))throw new C.LambdaError('不支持的组合子类型。');
    if(simplify&&!['sk','ski','bckw','bckwi','bcsk','bcski','iota','turner'].includes(basis))throw new C.LambdaError('结构简化用于指定基元的组合子转换。');
    if(typeof specialize!=='boolean')throw new C.LambdaError('特殊化简选项必须是开关。');
    const steps=[],optimization={enabled:specialize&&basis!=='turner'&&(basis!=='sk'||simplify),rewrites:0,recognitions:0},report=event=>{if(event.kind==='simplify')optimization.rewrites++;if(event.kind==='recognize'&&basis!=='turner')optimization.recognitions++;if(explain)steps.push(event);};
    const iterator=compilePipeline(term,basis,simplify&&basis==='sk',specialize,report);let next,operations=0,start=Date.now();
    do{
      if(signal?.aborted){const error=new Error('编译已取消。');error.name='AbortError';throw error;}
      next=iterator.next();operations++;
      if(operations%256===0&&Date.now()-start>=8){onProgress?.(operations);await new Promise(resolve=>setTimeout(resolve,0));start=Date.now();}
    }while(!next.done);
    const result=link(next.value,term,functions,basis,collision);
    result.optimization=optimization;
    if(explain){
      result.steps=steps.map(event=>({...event,body:internalSource(event.body,basis),result:internalSource(event.result,basis)}));
    }
    return result;
  }
  // This is the rule inventory shown by the tutorial. Runtime trace IDs refer
  // to these same entries; aliases are generated from the actual recipes.
  const ruleNotes=[
    ['identity','恒等应用','i p','p','任意 p。','i p = (λx.x) p → p。'],
    ['discard','丢弃参数','k p q','p','任意 p、q；不计算 q。','k p q → (λb.p) q → p。'],
    ['s-constant-left','S 左支路为常量','s (k p) q','b p q','任意 p、q；中间形式可用 b，输出时会换成目标库。','两边接收 x 后都得到 p (q x)。'],
    ['s-two-constants','S 两支路为常量','s (k p) (k q)','k (p q)','任意 p、q。','左侧接收 x 后得到 (k p x) (k q x) → p q；x 被忽略。'],
    ['s-k-k-i','常量选择器的显式短式','s (k k) i','k','s、k、i 按各自完整定义识别；开启特殊化简时应用。','s (k k) i → λx.(k k x) (i x) → λx.k x → λx.λy.x = k。'],
    ['s-known-eta','已知函数的应用包装','s (k p) i','p','仅能证明 p 至少还有一个 λ 参数时；未知自由变量不适用。','左侧为 λx.p x；已知 p 自身是 λ 函数时，两边 β 正规形相同。'],
    ['sk-identity','SK 身份短式','s k p','s k k','SK 模式；p 不是 k，避免对同式反复重写。','s k p x → k x (p x) → x。'],
    ['s-k-any','带 I 的身份短式','s k p','i','目标库含 i；任意 p。','s k p x → k x (p x) → x。'],
    ['keep-i','保留身份基元','s k k 或 w k','i','仅 SKI、BCSKI、BCKWI 的输出收短阶段。','两式接收 x 后都返回 x。'],
    ['sk-false','SK 假值','k (s k k)','s k','仅 SK 形式。','两边都是 λa.λb.b。'],
    ['b-b-i','复合自身与身份','b b i','b','按实际定义匹配 b、i。','b b i f g x → b (i f) g x → f (g x)。'],
    ['sk-b-b-i','SK 编码的复合自身','b b i（均为 SK 配方）','b 的 SK 配方','仅已识别的完整配方；变量名相同不等于定义相同。','与 b b i → b 相同，输出仍仅含 s、k。'],
    ['b-apply','复合已经收齐输入','b p q x','p (q x)','任意 p、q、x；不执行 p 或 q。','直接代入 b = λf.λg.λx.f (g x)。'],
    ['c-apply','交换已经收齐输入','c p q x','p x q','任意 p、q、x。','直接代入 c = λf.λx.λy.f y x。'],
    ['w-k-apply','复制后立即丢弃','w k x','x','任意 x。','w k x → k x x → x。'],
    ['w-apply','复制单个基元或变量','w p x','p x x','x 是非应用节点且不是 w；不展开 w w w。','按 w 的定义代入；限制形状以免编译时反复复制大项或陷入循环。'],
    ['b-constant-left','复合的外层忽略输入','b (k p) q；b (c k) q','k p；c k','外层匹配常量函数或假值。','λx.(k p) (q x) → λx.p；λx.(c k) (q x) → λx.λy.y。'],
    ['b-constant-right','复合的内层为常量','b p (k q)','k (p q)','任意 p、q。','接收 x 后得到 p (k q x) → p q。'],
    ['b-identity-left','身份放在复合外层','b i p','p','能证明 p 至少还接收一个参数；i 也可用 w k 表示。','左侧是 λx.p x；条件保证它与 p 的 β 正规形相同。'],
    ['b-identity-right','身份放在复合内层','b p i','p','能证明 p 至少还接收一个参数。','b p i x → p (i x) → p x；未知 p 保留外层 λ。'],
    ['b-eta-left','复合外层的应用包装','b (b p i) q','b p q','i 是身份函数；p、q 任意。','两边接收 x 后都得到 p (q x)，此位置保证 p 被应用。'],
    ['b-eta-right','复合内层的应用包装','b p (b q i)','b p q','i 是身份函数；p、q 任意。','两边接收 x 后都得到 p (q x)。'],
    ['b-associate','复合改成右结合','b (b p q) r','b p (b q r)','任意 p、q、r；不保证此一步字符变少，用于暴露后续常量／身份规则。','两边接收 x 后都是 p (q (r x))。'],
    ['c-k','交换常量函数','c k p','i','任意 p；BCKW 输出把 i 写成 w k。','c k p x → k x p → x。'],
    ['c-b-i','交换复合与身份','c b i','b i','i 也可用 w k 表示。','两边接收 f、x 后都得到 f x，保留两个 λ。'],
    ['c-false','交换假值','c (c k) p','k p','任意 p。','接收 x 后得到 c k x p → p。'],
    ['c-constant','交换常量支路','c (k p) q','k (p q)','任意 p、q。','接收 x 后得到 (k p) x q → p q。'],
    ['c-eta','交换中的应用包装','c (b p i) q','c p q','任意 p、q。','两边接收 x 后都是 p x q。'],
    ['c-double','连续交换两次','c (c p)','p','能证明 p 至少还接收两个参数。','两边接收 x、y 后都得到 p x y；条件保留 β 正规形中的 λ 层数。'],
    ['w-false','复制给假值','w (c k)','i','BCKW 输出把 i 写成 w k。','接收 x 后得到 c k x x → x。'],
    ['w-constant','复制给常量函数','w (k p)','p','能证明 p 至少还接收一个参数。','左侧是 λx.k p x x → λx.p x。'],
    ['w-eta','复制中的应用包装','w (b p i)','w p','任意 p。','两边接收 x 后都是 p x x。'],
    ['eta-two','保留两层应用包装',internalSource(eta2Long),internalSource(eta2),'仅此完整结构，不能简化成 i。','两边均 β 归约为 λf.λx.λy.f x y。'],
    ['successor-eta','后继吸收应用包装','b (s b) (b (b i))','s b','只匹配实际丘奇后继 s b，不能推广到任意函数。','后继会把参数用在两个输入上；两边展开后均为 λn.λf.λx.f (n f x)。'],
    ['basis-false','按目标库输出假值','k i','SK/BCSK 系列：s k；BCKW 系列：c k','输出基元替换阶段。','k i、s k、c k 的 β 正规形都是 λa.λb.b。'],
    ['basis-successor','BCKW 后继配方','s b',internalSource(successorBCKW),'BCKW 输出，按完整后继结构匹配。','两边均 β 归约为 λn.λf.λx.f (n f x)。'],
    ['iota-i','iota 身份短配方','s k k','iota iota','内部 SK 身份已经识别，目标为 iota。','iota iota x → iota s k x → s s k k x → s k (k k) x → x。'],
    ['iota-false','iota 假值短配方','s k','iota (iota iota)','内部 SK 假值已经识别，目标为 iota。','iota i x → i s k x → s k x，其 β 正规形为 λa.λb.b。'],
    ['iota-k','iota 接收常量选择器','iota k','s','按 iota、k 的实际完整定义匹配。','iota k → k s k → s。'],
    ['iota-identity-input','iota 接收身份函数','iota i','k i','i 是已识别的身份函数。','iota i → i s k → s k，与 k i 同为假值。'],
    ['iota-constant-input','iota 接收常量函数','iota (k p)','p k','任意 p。','iota (k p) → (k p) s k → p k。'],
    ['ski-one','SKI 应用函数短式','s (k s) k i','s (k i)','内部 b i 的 SKI 输出；不对自由函数做 η 删除。','s (k s) k i → (k s i) (k i) → s (k i)；正规形为 λf.λx.f x。'],
    ['iota-ski-recipe','iota 的紧凑 SKI 配方','iota','s (s i (k s)) (k k)','识别 iota 的完整定义后，输出目标为 SKI；只使用实际需要的 s、k、i。','右侧接收 f 后：s i (k s) f (k k f) → i f (k s f) k → f s k，与 λf.f s k 相同。'],
    ['b-i-a','全组合子库的应用基元','b i','a','仅全组合子库；a 的定义为 λf.λx.f x，不是 i。','b i f x → i (f x) → f x。'],
    ['primitive','识别完整组合子定义','目录中任一完整 λ 定义','对应的组合子名称','仅按定义与绑定关系匹配；允许 α 改名，不按变量名字猜测。','目录给出每个闭合定义；目标不包含该组合子时继续转换其基元配方。'],
    ['number-bckw','BCKW 丘奇数配方','丘奇自然数 n','0：c k；1：b (w k)；2：w b；更大数按倍增与后继构造','仅已识别的有限丘奇自然数，不解释未知自由变量。','b (w b) p 把 p 的迭代次数加倍；s b 是后继，奇数再加一。'],
    ['number-sk','SK 丘奇数配方','丘奇自然数 n','0：s k；1：b i；2：w b；更大数反复应用 s b，再换成 s/k','SK 配方识别分支；b/i/w 最后继续换成目标基元。','w b f x → f (f x)，s b n f x → f (n f x)。'],
    ['false-bckw','BCKW 布尔假值','λa.λb.b','c k','完整定义匹配。','c k a b → k b a → b。'],
    ['false-sk','SK 布尔假值','λa.λb.b','s k','完整定义匹配。','s k a b → k b (a b) → b。'],
    ['self-apply','BCKW 自应用','λx.x x','w (w k)','完整定义匹配；不执行自应用。','w (w k) x → w k x x → x x。']
  ];
  function simplificationRules(){return ruleNotes.map(([id,title,before,after,condition,proof])=>({id,title,before,after,condition,proof})).concat(recipeAliases.map(([before,after],index)=>({id:'alias-'+index,title:'回收 '+internalSource(after)+' 的已知配方',before:internalSource(before),after:internalSource(after),condition:'只匹配完整内部基元结构，常用于反复切换组合子库时避免持续拉长。',proof:'将两边的组合子代入本页的完整 λ 定义，β 正规形相同；不会按同名的未知变量进行替换。'})));}
  const catalog=()=>definitions.map(({key,name,source,description,extended})=>({key,name,source,description,extended}));
  function initCatalog(mount){
    if(!mount)return;const summary=document.createElement('summary');summary.textContent='可用的组合子（'+definitions.length+'种）';
    const note=document.createElement('p');note.textContent='“编译成组合子”在开启特殊化简时识别以下结构，按需要加入完整定义。SK仅用s、k，BCSK仅用b、c、s、k，BCKW仅用b、c、k、w；SKI、BCSKI、BCKWI保留i。iota库仅用英文名称iota。Turner八基元转换始终按通用结构规则工作，s′、b′分别复用phi、e的定义。关闭特殊化简时其他转换使用通用括号抽象。';
    const list=document.createElement('div');list.className='combinator-catalog-list';
    for(const entry of definitions){const row=document.createElement('div'),label=document.createElement('strong'),description=document.createElement('span'),code=document.createElement('code');label.textContent=entry.name;description.textContent=entry.description;code.textContent=entry.source;row.append(label,description,code);list.append(row);}
    mount.replaceChildren(summary,note,list);
  }
  const API={compileTerm,catalog,initCatalog,simplificationRules};root.LambdaCombinatorCompiler=API;
  if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
