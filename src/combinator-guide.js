(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js'),Compiler=root.LambdaCombinatorCompiler||require('./combinator-compiler.js');
  const rules={
    i:['取回输入','[x]x = i；没有 i 的 SK 库用 s k k。把任意 a 交进去，i a → a，而 s k k a → k a (k a) → a。'],
    k:['忽略输入','当 x 不在 m 中自由出现时，[x]m = k m。检验：(k m) a → m，a 没有参与结果。'],
    s:['向两边分发输入','[x](m n) = s ([x]m) ([x]n)。检验：s p q a → p a (q a)，两边分别取得同一个 a，再把左边的结果应用于右边。SK/SKI 对一般应用统一用这条规则。'],
    b:['只有右边需要输入','x 不在 m 中自由出现时，[x](m n) = b m ([x]n)。检验：b m q a → m (q a)。不复制 a，也不用 k 包住 m。'],
    c:['只有左边需要输入','x 不在 n 中自由出现时，[x](m n) = c ([x]m) n。检验：c p n a → p a n。固定的 n 始终留在第二个位置。'],
    w:['连续使用两次输入','x 不在 f 中自由出现时，[x](f x x) = w f。检验：w f a → f a a。SK、BCSK 会继续把 w 改写为目标库允许的组合子。'],
    "s'":['Turner：一起处理两条支路',"x 不在 p 中自由出现时，[x](p q r) = s' p ([x]q) ([x]r)。s' p f g a → p (f a) (g a)，不必先把两个应用拆成两层 s。"],
    "b'":['Turner：只处理最后一项',"x 不在 p、q 中自由出现时，[x](p q r) = b' p q ([x]r)。b' p q g a → p q (g a)。"],
    "c'":['Turner：只处理中间一项',"x 不在 p、r 中自由出现时，[x](p q r) = c' p ([x]q) r。c' p f r a → p (f a) r。"],
    basis:['换成目标库的基元','这一步不执行原算式：把中间组合子替换成由目标库基元构成、行为相同的表达式；替换后的表达式仍需继续消除不允许的基元。']
  };
  const methods=[
    {id:'optimized',name:'全组合子库',text:'从最内层 λ 开始向外消去绑定。忽略输入用 k，原样返回用 i；只有一侧需要变量用 b/c，两侧需要用 s，连续重复用 w。实验画面开启“特殊化简”后，还会按完整定义识别目录中的闭合组合子，并使用保留 β 正规形的结构规则。下方可切换同一个特殊化简开关，直接比较普通转换与化简结果。',keys:['i','k','b','c','s','w'],recipe:'基础结构：i、k、b、c、s、w。开启特殊化简可使用目录中的其他闭合组合子。'},
    {id:'sk',name:'SK',text:'最终只允许 s、k。变量自身转成 s k k；不使用变量转成 k m；应用的两部分分别抽象，再用 s 连接。中间的 b、c、w 继续替换。优点是只需两个定义；代价是固定分支也常要额外包一层 k。',keys:['s','k'],recipe:'i = s k k\nb = s (k s) k\nc = s (b b s) (k k)\nw = s s (s k)\n上式出现的 b 还要继续替换，最终只留下 s、k。'},
    {id:'ski',name:'SKI',text:'在 SK 上直接保留 i。通用模式仍按 s 分发、k 忽略的规则抽象应用；遇到 λx.x 就生成 i，避免反复写 s k k。额外增加 i 是为了缩短结果，不是声称三个基元缺一不可。',keys:['s','k','i'],recipe:'与 SK 相同，但 i 不替换成 s k k。\nλx.x → i\nλx.f x → s (k f) i'},
    {id:'bcsk',name:'BCSK',text:'保留 b、c 处理单侧依赖，s 处理双侧依赖，k 处理无依赖。因为库中没有 i、w，最后仍要替换这两个中间基元。常见的线性分支比 SK 短。',keys:['b','c','s','k'],recipe:'i = s k k\nw = s s (s k)\nλx.f (g x) 的通用结果是 b f (b g (s k k))；特殊化简可缩短已知应用位置。'},
    {id:'bcski',name:'BCSKI',text:'BCSK 加上直接可用的 i。保留 b/c 的单侧结构和 s 的双侧结构；只需把 w 换成 s s (s k)，身份函数可直接写 i。',keys:['b','c','s','k','i'],recipe:'w = s s (s k)\ni 保留为 i。\nλx.x → i'},
    {id:'bckw',name:'BCKW',text:'b 负责复合，c 负责交换，k 负责丢弃，w 负责复制。中间抽象可用 s/i，输出前再把它们换掉。因此变量使用零次、一次、多次都能表示。',keys:['b','c','k','w'],recipe:'i = w k\ns = b (b w) (b c (b b))\n检验：b (b w) (b c (b b)) f g x → f x (g x)'},
    {id:'bckwi',name:'BCKWI',text:'BCKW 加上 i。i 直接保留，其余规则不变；遇到双侧依赖时产生的 s 仍通过通用配方转换为 b、c、w。这样身份函数不再需要写 w k。',keys:['b','c','k','w','i'],recipe:'s = b (b w) (b c (b b))\ni 保留为 i。\nλx.f x x → w f'},
    {id:'iota',name:'iota（普通字母）',text:'键入 iota 即可，不需要复制希腊符号。定义可简写为 iota = λf.f s k：f 是接收的输入，s、k 的完整定义封在内部，没有额外的 i 参数。i = iota iota 是推导出的身份函数，不需要预先定义或传入 i。普通转换先按 SK 规则消去 λ；开启化简时先保留并收短 SKI 中的 i，再替换成下面的 iota 配方，因此不会先把 i 拉长成 s k k。最终只留下 iota 与应用。自由变量仍是自由变量，不会变成组合子。',keys:['iota'],recipe:'i = iota iota\nk = iota (iota (iota iota))\ns = iota (iota (iota (iota iota)))\n每个 s/k 都用相应配方替换，括号保持不变。身份配方的完整计算见本页末尾。'},
    {id:'turner',name:'Turner 八组合子',text:'先处理最内层λ。函数体不使用当前变量时选k，函数体就是变量自身时选i；再检查p q r的三段结构，符合条件就选s′、b′、c′；其余按左右两侧是否使用变量选择s、b、c。在 i、k、s、b、c 上增加三个有固定定义的基元 s\'、b\'、c\'。直接对 p q r 的三段结构抽象，减少重复遍历和嵌套应用。始终使用通用结构规则，只直接识别八种基元自身，不识别数字、布尔或示例。',keys:['i','k','s','b','c','phi','e','cp'],recipe:"s' p q r x → p (q x) (r x)\nb' p q r x → p q (r x)\nc' p q r x → p (q x) r\n注意：s'、b'、c' 是带英文单引号的名字。"},
    {id:'parameters',name:'转换为传参',text:'这不是消除 λ 的组合子转换。先查找算式实际引用的函数和逐级依赖，再按依赖顺序把名称提成 λ 参数，完整定义放到对应参数位置。同一函数只传一次；原先绑定的同名局部变量不会被当作函数库引用。',keys:[],recipe:'add x y → (λadd.add x y) (λm.λn.λf.λx.m f (n f x))\n同一个 add 使用多次，只在外层传入一次。若 add 依赖其他函数，先绑定依赖。'},
    {id:'interpreter',name:'转换为 λ 解释器',text:'先把变量、λ 绑定和应用编码成可由 λ 程序读取的数据。主函数在环境中查找变量、为函数保存闭包、执行应用，最后把结果重新编码为表达式数据，再由外层显示器解码。它保留解释器本身，因此远长于组合子转换；不是把源代码提前求值。',keys:[],recipe:'源表达式 → 变量/绑定/应用数据 → 解释器主函数 → 结果表达式数据 → 显示表达式\n绑定变量用层数索引，避免直接替换名字引起捕获；自由变量由独立环境保留。'}
  ];
  const turnerCombinators=[
    {name:'i',source:'λx.x',args:['x'],result:'x',purpose:'原样返回输入，不复制也不丢弃。',roles:'x 是要返回的值。',why:'消去 λx.x 时直接生成 i。'},
    {name:'k',source:'λa.λb.a',args:['a','b'],result:'a',purpose:'保存第一个输入，忽略第二个输入。',roles:'a 是保留的值；b 是不参与结果的输入。',why:'如果函数体完全不使用 x，λx.t 就表示无论给什么都返回 t，因此生成 k t。'},
    {name:'s',source:'λf.λg.λx.f x (g x)',args:['f','g','x'],result:'f x (g x)',purpose:'把同一个 x 交给两条支路，再应用左边的结果。',roles:'f、g 都接收 x；f x 再接收 g x。x 被使用两次。',why:'处理应用的两边都需要当前输入、且不符合三段扩展规则的情况。'},
    {name:'b',source:'λf.λg.λx.f (g x)',args:['f','g','x'],result:'f (g x)',purpose:'先用 g 处理输入，再把处理结果交给 f。',roles:'只有 g 直接接收 x，f 接收的是 g x。x 只使用一次。',why:'应用的左边不使用当前输入时，不需要用 s 给左边再分发一次，直接用 b 复合。'},
    {name:'c',source:'λf.λx.λy.f y x',args:['f','x','y'],result:'f y x',purpose:'把后来的输入送到前面，保留固定的另一个参数。',roles:'f 是函数；x 是先保存的参数；y 是后来的输入。调用顺序改成 f y x。',why:'应用的右边固定、只有左边需要当前输入时，用 c 把当前输入送入左边。'},
    {name:"s'",source:'λp.λq.λr.λx.p (q x) (r x)',args:['p','q','r','x'],result:'p (q x) (r x)',purpose:'两条支路分别处理同一个 x，再由固定的 p 合并。',roles:'p 不直接接收 x；q、r 各接收一次 x。p 接收 q x、r x 两个结果。',why:"基础写法 s (b p q) r 有9个语法节点；抽象时直接生成 s' p q r 只有7个，省去一层 b。"},
    {name:"b'",source:'λp.λq.λr.λx.p q (r x)',args:['p','q','r','x'],result:'p q (r x)',purpose:'固定 p 和第一个参数 q，只对最后一项使用输入。',roles:'p、q 不依赖 x；r 接收 x，结果作为 p 的第二个参数。x 只使用一次。',why:"对应基础写法 b (p q) r。两种写法都是7个节点，不能声称这一步一定更短；它把固定的三段结构保留下来，供外层抽象使用。"},
    {name:"c'",source:'λp.λq.λr.λx.p (q x) r',args:['p','q','r','x'],result:'p (q x) r',purpose:'只处理中间一项，把固定的 r 留在最后。',roles:'p、r 不依赖 x；q 接收 x，q x 作为 p 的第一个参数。',why:"基础写法 c (b p q) r 有9个节点；直接生成 c' p q r 只有7个。最后的 r 没有被应用，不能随意删掉它的函数包装。"}
  ];
  const turnerAbstractions=[
    ['i','[x]x','i','函数体就是当前变量 x。','λx.x','i','输入是什么，结果就是什么。'],
    ['k','[x]t','k t','x 不在 t 中自由出现；同名但被内部 λ 绑定的变量不算。','λx.u','k u','(k t) a → t，所以丢掉 a 与原函数一致。'],
    ['s','[x](u v)','s ([x]u) ([x]v)','u、v 都使用 x，且不满足下面三段扩展的条件。','λx.x (g x)','s i g','接收 a 后得到 ([x]u a) ([x]v a)，两边都取得 a。'],
    ['b','[x](u v)','b u ([x]v)','u 不使用 x，只有 v 使用 x。','λx.f (g x)','b f g','接收 a 后得到 u (([x]v) a)，固定的 u 不需要复制输入。'],
    ['c','[x](u v)','c ([x]u) v','u 使用 x，v 不使用 x。','λx.x u','c i u','接收 a 后得到 (([x]u) a) v，固定的 v 留在第二个位置。'],
    ["s'",'[x](p q r)',"s' p ([x]q) ([x]r)",'p 不使用 x；q、r 都使用 x。','λx.p (q x) (r x)',"s' p q r",'接收 a 后得到 p (([x]q) a) (([x]r) a)，与原来的两条支路一致。'],
    ["b'",'[x](p q r)',"b' p q ([x]r)",'p、q 不使用 x，只有 r 使用 x。','λx.p q (r x)',"b' p q r",'接收 a 后得到 p q (([x]r) a)，只处理最后一项。'],
    ["c'",'[x](p q r)',"c' p ([x]q) r",'p、r 不使用 x，只有 q 使用 x。','λx.p (q x) r',"c' p q r",'接收 a 后得到 p (([x]q) a) r，只处理中间一项。']
  ];
  let turnerRuleCache;
  function turnerRules(){
    if(turnerRuleCache)return turnerRuleCache;
    const definitions=turnerCombinators.map((entry,index)=>{
      // Only these fixed teaching definitions are reduced here, never user input.
      let term=C.parse('('+entry.source+') '+entry.args.join(' '));const lines=[C.format(term)];
      for(let n=0;n<entry.args.length;n++){term=C.step(term).term;lines.push('→ '+C.format(term));}
      return {id:'turner-definition-'+index,kind:'definition',title:entry.name+'：'+entry.purpose,before:entry.name+' '+entry.args.join(' '),after:entry.result,condition:'按顺序接收 '+entry.args.length+' 个输入；每次应用先接收最左边的一个。',proof:entry.why,definitionSource:entry.source,parameterRoles:entry.roles,walkthrough:lines.join('\n')};
    });
    const abstractions=turnerAbstractions.map(([name,before,after,condition,exampleSource,exampleResult,proof],index)=>({id:'turner-abstract-'+index,kind:'abstraction',title:'消去 λ 绑定：选择 '+name,before,after,condition,proof,exampleSource,exampleResult}));
    const contexts=[
      ['s (b f i) g','s f g','s 的第一条支路会接收当前输入。'],['s f (b g i)','s f g','s 的第二条支路会接收当前输入。'],
      ['b (b f i) g','b f g','外层 b 一定会应用其第一个函数。'],['b f (b g i)','b f g','外层 b 一定会把当前输入交给第二个函数。'],
      ['c (b f i) q','c f q','c 的第一个函数会接收输入；固定的 q 不作此处理。'],
      ["s' (b p i) q r","s' p q r","s' 一定会应用 p。"],["s' p (b q i) r","s' p q r","s' 一定会把输入交给 q。"],["s' p q (b r i)","s' p q r","s' 一定会把输入交给 r。"],
      ["b' (b p i) q r","b' p q r","b' 会应用 p。固定的 q 不作此处理。"],["b' p q (b r i)","b' p q r","b' 会把输入交给 r。"],
      ["c' (b p i) q r","c' p q r","c' 会应用 p。固定的 r 不作此处理。"],["c' p (b q i) r","c' p q r","c' 会把输入交给 q。"]
    ].map(([before,after,condition],index)=>({id:'turner-applied-'+index,kind:'shorten',title:'在确定被应用的位置收短包装',before,after,condition,proof:'b f i = λx.f x。这个位置必定给它传入参数，因此包装随后就会消去；直接使用 f 保持相同的 β 正规形。只有上述函数位置可这样做。'}));
    turnerRuleCache=[...definitions,...abstractions,...contexts,{id:'turner-keep-lambda',kind:'boundary',title:'单独出现的函数包装必须保留',before:'λx.f x',after:'b f i',condition:'f 是未知自由变量，整个函数没有处在保证被应用的位置。',proof:'不能把 λx.f x 直接当成 f：前者保留一个 λ，后者是自由变量；本实现保留它们的 β 正规形差异。',exampleSource:'λx.f x',exampleResult:'b f i'}];
    return turnerRuleCache;
  }
  function rulesForBasis(basis){
    const method=methods.find(entry=>entry.id===basis);if(!method)throw Error('未知转换方法。');
    if(['parameters','interpreter'].includes(basis))return [];
    if(basis==='turner')return turnerRules();
    const allowed=new Set(basis==='optimized'?Compiler.catalog().map(entry=>entry.name):method.keys);
    const identity={sk:'(s k k)',bcsk:'(s k k)',bckw:'(w k)',iota:'(iota iota)'}[basis]??'i';
    const core=new Set(['s','k','i','b','c','w','iota','a',"s'","b'","c'"]);
    const native=text=>[...text.matchAll(/\b[a-z]+\b/g)].every(([name])=>!core.has(name)||allowed.has(name));
    const replaceI=text=>text.replace(/\bi\b/g,identity);
    const nativeIota={sk:'s (s (s k k) (k s)) (k k)',ski:'s (s i (k s)) (k k)',bcsk:'c (c (s k k) s) k',bcski:'c (c i s) k',bckw:'c (c (w k) (b (b w) (b c (b b)))) k',bckwi:'c (c i (b (b w) (b c (b b)))) k'};
    const result=[];
    for(const source of Compiler.simplificationRules()){
      let rule={...source};if(rule.id==='iota-ski-recipe')continue;
      if(['number-bckw','false-bckw','self-apply','basis-successor'].includes(rule.id)&&basis!=='bckw')continue;
      if(['number-sk','sk-identity','sk-b-b-i'].includes(rule.id)&&basis!=='sk')continue;
      if(rule.id==='sk-false'&&!['sk','bcsk'].includes(basis))continue;
      if(['keep-i','s-k-any','ski-one'].includes(rule.id)&&!['ski','bcski','bckwi'].includes(basis))continue;
      if(rule.id==='ski-one'&&basis!=='ski')continue;if(rule.id==='b-i-a'&&basis!=='optimized')continue;
      if(rule.id==='primitive'){rule.before='所选库基元的完整 λ 定义';rule.after=[...allowed].join('、');rule.condition='只识别所选库的基元定义，允许绑定变量改名；不会把其他库的写法当成本库的输出。';rule.proof='下方定义表列出本库的每个完整 λ 定义；相同定义可用对应基元表示。';result.push(rule);continue;}
      if(rule.id==='basis-false'){if(['optimized','iota'].includes(basis))continue;rule.after=basis.startsWith('bckw')?'c k':'s k';rule.condition=method.name+' 输出阶段。';rule.proof='两边的 β 正规形均为 λa.λb.b。';}
      if(rule.id==='keep-i'){rule.before=basis==='bckwi'?'w k':'s k k';rule.condition=method.name+' 输出收短阶段。';}
      if(rule.id==='ski-one')rule.condition='已知应用函数的 SKI 配方；不删除未知自由函数的 λ。';
      if(rule.id==='number-sk'){rule.after='0：s k；1：(s (k s) k) (s k k)；2：(s s (s k)) (s (k s) k)；其余按后继配方构造。';rule.proof='各固定配方的 λ 正规形分别执行0、1、2次输入函数；后继在前一个迭代上再增加一次调用。';rule.condition='已识别的丘奇自然数；所有固定配方均只含 s、k。';}
      if(rule.id==='basis-successor')rule.before='λn.λf.λx.f (n f x)';
      if(basis==='iota'){if(!['identity','iota-i','iota-false'].includes(rule.id))continue;if(rule.id!=='identity'){const k='(iota (iota (iota iota)))',s='(iota (iota (iota (iota iota))))';rule.before=rule.before.replace(/\bs\b/g,s).replace(/\bk\b/g,k);rule.condition='把内部身份／假值配方输出为仅含 iota 的短式。';}}
      else if(rule.id.startsWith('iota-')&&basis!=='optimized')continue;
      rule.before=replaceI(rule.before);rule.after=replaceI(rule.after);if(!native(rule.before)||!native(rule.after)||rule.before===rule.after)continue;
      if(rule.id.startsWith('alias-')){const before=C.parse(rule.before),after=C.parse(rule.after);if(C.equal(before,after)||C.inspect(after).nodes>=C.inspect(before).nodes)continue;}
      if(!basis.startsWith('bckw'))rule.condition=rule.condition.replace(/；?i 也可用 w k 表示。|；?i 也可用 w k 表示|BCKW 输出把 i 写成 w k。|；?BCKW 输出把 i 写成 w k/g,'');if(identity!=='i')rule.proof=replaceI(rule.proof);result.push(rule);
    }
    if(nativeIota[basis])result.push({id:'iota-'+basis+'-recipe',title:'iota 转换为 '+method.name+' 的配方',before:Compiler.catalog().find(entry=>entry.key==='iota').source,after:nativeIota[basis],condition:'输入是 iota 的完整定义；右侧只使用 '+[...allowed].join('、')+'。',proof:'将右侧基元代入各自完整 λ 定义，其 β 正规形与左侧相同；不会使用其他组合子库的输出配方。'});
    const canonical=text=>{try{return C.format(C.parse(text));}catch{return text;}};const seen=new Set();return result.filter(rule=>{const signature=canonical(rule.before)+'→'+canonical(rule.after);if(seen.has(signature))return false;seen.add(signature);return true;});
  }
  function bundle(result,functions=[]){
    const library=new Map([...functions,...result.definitions].map(fn=>[fn.name,fn]));
    const free=C.freeVars(result.term),needed=new Set(result.used.filter(name=>free.has(name))),pending=[...needed];
    while(pending.length){const fn=library.get(pending.pop());if(fn?.named)for(const name of C.freeVars(fn.term))if(library.has(name)&&!needed.has(name)){needed.add(name);pending.push(name);}}
    // Include closed expanded definitions, so the paste block has no hidden library dependency.
    const L=root.LambdaLibrary||require('./library.js');
    return [...needed].map(name=>{const fn=library.get(name);if(!fn)throw Error('缺少定义：'+name);return C.formatName(name)+' = '+C.explicitLambdas(C.format(L.functionValue(fn,[...library.values()])));}).concat(result.source).join('\n');
  }
  function init(api){
    const mount=document.getElementById('combinator-guide');
    mount.innerHTML=`<div class="guide-controls"><label>转换方法<select id="combo-method"></select></label><button id="combo-current" class="button" type="button">读取当前表达式</button></div>
      <label class="combo-special-option"><input id="combo-special" type="checkbox" checked> 使用特殊化简（与实验画面同步）</label><p id="combo-special-note"></p><section id="combo-definitions-section"><h2>所选库的完整组合子定义</h2><div id="combo-definitions"></div></section><p id="combo-method-description"></p><pre id="combo-method-recipe"></pre>
      <p>应用按左结合读取：<code>f x y = (f x) y</code>。[x]m 表示消去 <code>λx.m</code> 中的绑定；先处理内部 λ，再处理外部 λ。这里的 x、m、n 是规则中的占位记号。</p>
      <label for="combo-input">要拆解的表达式（可写等号定义）</label><div class="encoding-actions"><button id="combo-lambda" class="button" type="button">λ</button><select id="combo-example" aria-label="教程练习"><option value="">选择练习</option><option value="(λx.λy.x) left right">忽略输入并计算</option><option value="λx.x">身份函数</option><option value="λx.f (g x)">单侧依赖</option><option value="λx.f x a">交换位置</option><option value="λx.f x (g x)">两侧依赖</option><option value="λx.f x x">复制输入</option><option value="λx.p (f x) (g x)">Turner 三段结构</option><option value="twice = λf.λx.f (f x)&#10;twice (λx.x) z">等号定义与传参</option></select></div>
      <textarea id="combo-input" rows="4" spellcheck="false">(λx.λy.x) left right</textarea>
      <div class="encoding-actions"><button id="combo-convert" class="button primary" type="button">拆开转换</button><button id="combo-cancel" class="button" type="button" hidden>取消转换</button></div><p id="combo-status" role="status"></p>
      <section id="combo-result-section" hidden><h2>转换结果</h2><pre id="combo-result"></pre><p id="combo-result-note"></p><p id="combo-comparison"></p><details><summary>普通转换结果与逐项抽象过程</summary><pre id="combo-baseline"></pre><ol id="combo-ordinary-steps"></ol></details><h3>本次实际命中的化简／识别规则</h3><ol id="combo-steps"></ol>
      <h3>等号函数粘贴板</h3><p>前面每行是“名称 = 完整 λ 定义”，最后一行是算式。整块复制到自由实验的输入框后，点击“转换成图示”即可使用；需要时也可先点击“保存等号定义”。这里的 k 是组合子名称，不写成 true。</p>
      <textarea id="combo-clipboard" rows="8" spellcheck="false" aria-label="完整等号函数与表达式"></textarea><div class="encoding-actions"><button id="combo-copy" class="button" type="button">复制全部</button><button id="combo-paste" class="button" type="button">从剪贴板粘贴</button><button id="combo-load" class="button" type="button">载入自由实验</button><button id="combo-start" class="button" type="button">用粘贴板开始计算讲解</button></div>
      <h3>拆开计算</h3><p>开始时仅展开等号名称；随后每次点击只做一次 β 归约。会指出被应用的 λ、实际输入和替换后的子式，保留每一步的完整表达式；不会自动运行递归。</p><button id="combo-step" class="button" type="button" disabled>计算下一步</button><ol id="combo-calculation"></ol></section>
      <section id="combo-simplification-section"><h2 id="combo-rule-title">所选库的化简规则</h2><p>这里列出所选组合子库的完整规则，不要求当前例子已经命中。配方的输出只使用所选库的基元。</p><label>查找规则<input id="combo-rule-search" type="search" placeholder="例如 iota、SKI、身份、常量、后继"></label><p id="combo-rule-count" role="status"></p><div id="combo-simplification-rules"></div></section>
      <section id="combo-theory-section"><h2>所选方法的抽象原理</h2><p>先消去 λ 绑定，再把中间基元写成所选库的配方；最终结果只使用该库的基元。每条规则接收同一输入后保持相同计算结果。</p><dl id="combo-rules"></dl><p>不要把 <code>λx.f x</code> 随意删成未知的 <code>f</code>：本程序保留其外层函数结构。<span id="combo-turner-eta" hidden>Turner 在保证某个位置一定被应用时才消掉对应的应用包装。</span></p><div id="combo-iota-explanation" hidden><h3>iota 的身份函数为什么有效</h3><pre>iota iota a
→ iota s k a
→ s s k k a
→ s k (k k) a
→ k a (k k a)
→ a</pre><p>左侧每次只用 <code>iota f = f s k</code>、<code>s f g x = f x (g x)</code>、<code>k x y = x</code>。iota 只是四个普通字母；λ 可以点输入框旁的按钮插入。</p></div><p id="combo-turner-source" hidden>Turner 规则来源：<a href="https://www.cl.cam.ac.uk/archive/mjcg/Lectures/FuncProg/Lectures/Lecture12.pdf" target="_blank" rel="noopener">Cambridge 函数式编程讲义</a>。</p></section>`;
    const $=id=>document.getElementById('combo-'+id),L=root.LambdaLibrary,inventory=Compiler.simplificationRules(),ruleMap=new Map(inventory.map(rule=>[rule.id,rule]));
    for(const method of methods){const option=document.createElement('option');option.value=method.id;option.textContent=method.name;$('method').append(option);}
    let job=null,current=null,calculation=0;
    function ruleInventory(){
      const basis=$('method').value,method=methods.find(m=>m.id===basis),available=rulesForBasis(basis),query=$('rule-search').value.trim().toLowerCase(),list=$('simplification-rules');list.replaceChildren();let count=0;
      for(const rule of available){if(query&&!Object.values(rule).join(' ').toLowerCase().includes(query))continue;count++;const detail=document.createElement('details'),title=document.createElement('summary'),code=document.createElement('pre'),condition=document.createElement('p'),proof=document.createElement('p');detail.dataset.rule=rule.id;detail.dataset.kind=rule.kind??'rewrite';title.textContent=rule.title;code.textContent=rule.before+'\n→ '+rule.after;condition.textContent='适用条件：'+rule.condition;proof.textContent='计算依据：'+rule.proof;detail.append(title,code,condition,proof);if(rule.definitionSource){const source=document.createElement('pre'),roles=document.createElement('p');source.className='combo-turner-definition';source.textContent=rule.definitionSource;roles.textContent='每个输入的作用：'+rule.parameterRoles;detail.append(source,roles);}if(rule.walkthrough){const walk=document.createElement('pre');walk.className='combo-turner-walkthrough';walk.textContent=rule.walkthrough;detail.append(walk);}if(rule.exampleSource){const example=document.createElement('pre');example.className='combo-turner-example';example.textContent='例：'+rule.exampleSource+'\n→ '+rule.exampleResult;detail.append(example);}list.append(detail);}
      $('rule-title').textContent=basis==='turner'?'Turner 八组合子：定义、转换与收短':method.name+' 的化简规则';$('rule-count').textContent=available.length?count+' / '+available.length+(basis==='turner'?' 条讲解：8个定义、8种抽象分支、12个应用位置收短规则和1个边界。':' 条本库规则。'):'此方法使用独立转换过程，不应用组合子特殊化简。';
    }
    $('rule-search').addEventListener('input',ruleInventory);
    function describe(){
      const method=methods.find(m=>m.id===$('method').value);$('special').checked=api.special?.()??true;$('special').disabled=['turner','parameters','interpreter'].includes(method.id);$('special-note').textContent=$('special').disabled?(method.id==='turner'?'Turner 的收短来自通用抽象规则和确定被应用的位置，不匹配数字或布尔；该开关不控制这个入口。下方完整列出八个组合子和每个处理分支。':method.name+'使用独立转换过程，不启用组合子特殊化简。'):'开启：完整定义识别＋结构化简＋目标库输出收短；关闭：只进行普通转换。结果相同时会说明，不把开关状态冒充命中化简。';$('method-description').textContent=method.text;$('method-recipe').textContent=method.id==='turner'?turnerCombinators.map(entry=>entry.name+' = '+entry.source).join('\n'):method.recipe;
      const list=$('definitions');list.replaceChildren();for(const entry of Compiler.catalog().filter(entry=>method.id==='optimized'||method.keys.includes(entry.key))){const block=document.createElement('div'),code=document.createElement('pre'),p=document.createElement('p'),name=method.id==='turner'?({phi:"s'",e:"b'",cp:"c'"}[entry.key]??entry.name):entry.name;block.dataset.name=name;code.textContent=name+' = '+entry.source;p.textContent=entry.description;block.append(code,p);list.append(block);}
      $('definitions-section').hidden=!list.childElementCount;$('theory-section').hidden=['parameters','interpreter'].includes(method.id);$('iota-explanation').hidden=method.id!=='iota';$('turner-source').hidden=method.id!=='turner';$('turner-eta').hidden=method.id!=='turner';
      const abstractIds=method.id==='turner'?['i','k','b','c','s',"s'","b'","c'"]:['sk','ski'].includes(method.id)?['i','k','s']:['i','k','b','c','s','w','basis'];$('rules').replaceChildren();for(const id of abstractIds){const [title,text]=rules[id],dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=title;dd.textContent=id==='i'?'[x]x = '+({sk:'s k k',bcsk:'s k k',bckw:'w k',iota:'iota iota'}[method.id]??'i')+'；接收任意输入后都返回该输入。':text;$('rules').append(dt,dd);}
      ruleInventory();
    }
    function status(text){$('status').textContent=text;}
    function invalidate(){job?.abort();$('result-section').hidden=true;$('step').disabled=true;current=null;status('已修改输入或方法，请重新点击“拆开转换”。');}
    $('method').addEventListener('change',()=>{invalidate();describe();});$('special').addEventListener('change',()=>{api.setSpecial?.($('special').checked);invalidate();});$('input').addEventListener('input',invalidate);
    $('example').addEventListener('change',()=>{if($('example').value){$('input').value=$('example').value;invalidate();}});
    $('current').addEventListener('click',()=>{$('input').value=api.current();invalidate();});
    $('lambda').addEventListener('click',()=>{const field=$('input'),start=field.selectionStart,end=field.selectionEnd;field.setRangeText('λ',start,end,'end');field.focus();invalidate();});
    $('cancel').addEventListener('click',()=>job?.abort());
    $('convert').addEventListener('click',async()=>{
      job?.abort();const controller=new AbortController();job=controller;$('convert').disabled=true;$('cancel').hidden=false;status('正在按结构拆开转换…');
      try{
        const source=$('input').value,basis=$('method').value,staged=await api.prepare(source,controller.signal);controller.signal.throwIfAborted();
        if(!staged.compiled)throw Error('请在定义后加一行要转换的算式。');
        const input=staged.compiled.term,expanded=L.expand(input,staged.functions),specialize=$('special').checked&&!$('special').disabled;
        let result,ordinary;
        if(basis==='parameters'){result=root.LambdaParameterCompiler.compileTerm(input,{functions:staged.functions,signal:controller.signal});result.steps=result.bindings.map(binding=>({kind:'parameter',body:'参数 '+binding.parameter+'（来自函数 '+binding.name+'）',result:C.format(L.functionValue(staged.functions.find(fn=>fn.name===binding.name),staged.functions)),rule:'parameter'}));}
        else if(basis==='interpreter'){const stages=root.LambdaMeta.stages(expanded);result={term:stages.expression,source:C.format(stages.expression),used:[],definitions:[],steps:[{kind:'encode',body:C.format(expanded),result:C.format(stages.encoded),rule:'encode'},{kind:'environment',body:'自由变量环境',result:C.format(stages.freeEnvironment),rule:'environment'}]};}
        else{ordinary=await Compiler.compileTerm(expanded,{basis,specialize:false,explain:true,signal:controller.signal});result=specialize?await Compiler.compileTerm(expanded,{basis,specialize:true,simplify:basis==='sk',explain:true,signal:controller.signal}):ordinary;}
        if(job!==controller||controller.signal.aborted)return;
        $('result').textContent=result.source;$('clipboard').value=bundle(result,staged.functions);$('steps').replaceChildren();$('ordinary-steps').replaceChildren();
        function showStep(event,mount){const li=document.createElement('li'),text=document.createElement('p'),code=document.createElement('pre'),rule=ruleMap.get(event.rule);li.dataset.kind=event.kind;li.dataset.rule=event.rule;text.textContent=rule?rule.title+'。适用条件：'+rule.condition+' 计算依据：'+rule.proof:event.kind==='parameter'?'提取函数，只绑定一次。':rules[event.rule]?.join('：')??(event.kind==='encode'?'把表达式编码成变量、绑定、应用数据。':'保存自由变量的环境。');code.textContent=(event.kind==='abstract'?'['+event.param+']('+event.body+')':event.body)+'\n→ '+event.result;li.append(text,code);mount.append(li);}
        for(const event of ordinary?.steps??[])showStep(event,$('ordinary-steps'));
        const actual=result.steps.filter(event=>['simplify','recognize','parameter','encode','environment'].includes(event.kind));
        for(const event of actual)showStep(event,$('steps'));
        if(!actual.length){const li=document.createElement('li');li.textContent=specialize?'本次没有命中适用的特殊化简／识别规则。':basis==='turner'?'Turner 使用独立通用规则，本次不启用特殊化简。':'特殊化简已关闭；请查看普通转换过程。';$('steps').append(li);}
        $('baseline').textContent=ordinary?.source??'此入口不做组合子普通／特殊化简比较。';
        const before=ordinary?C.inspect(ordinary.term).nodes:0,after=C.inspect(result.term).nodes,stats=result.optimization;
        $('comparison').textContent=ordinary?'普通转换 '+before+' 个节点 → 当前结果 '+after+' 个节点；'+(after<before?'减少 '+(before-after)+' 个节点。':after===before?'本次长度相同。':'本次结果更长，不保证此规则组合最短。')+(stats?.enabled?' 命中 '+stats.rewrites+' 次结构／配方化简、'+stats.recognitions+' 次完整定义识别。':' 特殊化简未启用。'):'按该入口的独立转换过程生成。';
        $('result-note').textContent='使用 '+methods.find(m=>m.id===basis).name+'。所需定义与算式已放在下面的同一个粘贴板；只包含实际引用的函数。';
        $('result-section').hidden=false;$('calculation').replaceChildren();$('step').disabled=true;current=null;status('转换完成。可复制整块内容，或逐步查看实际 β 归约。');
      }catch(error){if(!controller.signal.aborted)status(error.message);else status('转换已取消。');}
      finally{if(job===controller){job=null;$('convert').disabled=false;$('cancel').hidden=true;}}
    });
    $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('clipboard').value);status('已复制全部定义和算式。');}catch{const field=$('clipboard');field.focus();field.select();status(document.execCommand('copy')?'已复制全部定义和算式。':'已选中全部内容，可使用系统复制。');}});
    $('paste').addEventListener('click',async()=>{try{$('clipboard').value=await navigator.clipboard.readText();status('已粘贴，点击“用粘贴板开始计算讲解”读取。');}catch{const field=$('clipboard');field.focus();status('请直接在粘贴板文本框使用系统粘贴。');}});
    $('load').addEventListener('click',()=>api.load($('clipboard').value));
    $('start').addEventListener('click',async()=>{try{const staged=await api.prepare($('clipboard').value);if(!staged.compiled)throw Error('最后一行需要计算算式。');current=L.expand(staged.compiled.term,staged.functions);calculation=0;$('calculation').replaceChildren();appendCalculation('第0步：按完整定义展开名称。',current);$('step').disabled=false;status('已展开等号名称；点击下一步才执行 β 归约。');}catch(error){status(error.message);}});
    function appendCalculation(text,term){const li=document.createElement('li'),p=document.createElement('p'),code=document.createElement('pre');p.textContent=text;code.textContent=C.format(term);li.append(p,code);$('calculation').append(li);}
    $('step').addEventListener('click',()=>{try{const change=C.step(current,'normal','left');if(!change){$('step').disabled=true;status('已到正规形，共 '+calculation+' 次 β 归约。');return;}let redex=current;for(const part of change.path??[])redex=redex[part];const detail=redex?.fn?.type==='abs'?'将 '+C.format(redex.arg)+' 代入 λ'+redex.fn.param+' 的自由出现处（必要时避免变量捕获）。':'按正规序归约当前可归约项。';current=change.term;appendCalculation('第'+(++calculation)+'步：'+detail,current);status('已完成 '+calculation+' 次 β 归约。');}catch(error){status(error.message);}});
    describe();return {methods,refresh:describe};
  }
  const API={methods,rules,bundle,init,rulesForBasis};root.LambdaCombinatorGuide=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
