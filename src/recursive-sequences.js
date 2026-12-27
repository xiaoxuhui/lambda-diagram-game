(function(root){
 'use strict';
 const C=root.LambdaCore||require('./core.js'),N=root.LambdaDigitNumbers||require('./digit-numbers.js');
 const definitions=[];
 function define(name,source,meaning){const term=C.parse(source);definitions.push({name,source:C.format(term),meaning,term});}
 for(const [name,source,meaning]of [
  ['true','λa.λb.a','真选择第一项。'],['false','λa.λb.b','假选择第二项。'],['id','λx.x','恒等函数。'],['fix','λf.(λx.f (x x)) (λx.f (x x))','显式不动点递归。'],
  ['pair','λa.λb.λk.k a b','序对。'],['nil','λc.λn.n','丘奇空列表。'],['cons','λh.λt.λc.λn.c h (t c n)','丘奇列表头插。'],['reverse','λl.l (λh.λr.λa.r (cons h a)) id nil','反转丘奇列表。'],['map','λf.λl.l (λh.λt.cons (f h) t) nil','逐元素变换列表。'],
  ['snil','λc.λn.n','Scott空列表；也是内部二进制零。'],['scons','λh.λt.λc.λn.c h t','Scott非空列表，可以直接读取尾部。'],
  ['not','λb.b false true','布尔取反。'],['and','λa.λb.a b false','布尔与。'],['or','λa.λb.a true b','布尔或。'],['xor','λa.λb.a (not b) b','布尔异或。'],
  ['bnzero','λn.n (λh.λt.false) true','内部数为低位在前的Scott布尔位列表；空表表示零。'],
  ['bnmake','λh.λt.h (scons true t) (bnzero t snil (scons false t))','写入低位，去掉最高端的多余零。'],
  ['bninc','fix (λr.λn.n (λh.λt.h (scons false (r t)) (scons true t)) (scons true snil))','二进制逐位进位加一。'],
  ['bndec','fix (λr.λn.n (λh.λt.h (bnmake false t) (scons true (r t))) snil)','二进制逐位借位减一，零保持零。'],
  ['bnaddcarry','fix (λr.λa.λb.λcarry.a (λh.λt.b (λj.λu.bnmake (xor (xor h j) carry) (r t u (or (and h j) (and carry (xor h j))))) (bnmake (xor h carry) (r t snil (and h carry)))) (b (λj.λu.bnmake (xor j carry) (r snil u (and j carry))) (carry (scons true snil) snil)))','从低位运行全加器，最高进位保留。'],
  ['bnadd','λa.λb.bnaddcarry a b false','任意有限位宽二进制加法。'],
  ['bnless','λl.λe.λg.l','小于比较标记。'],['bnequal','λl.λe.λg.e','相等比较标记。'],['bngreater','λl.λe.λg.g','大于比较标记。'],
  ['bncompare','fix (λr.λa.λb.a (λh.λt.b (λj.λu.(r t u) bnless (h (j bnequal bngreater) (j bnless bnequal)) bngreater) bngreater) (b (λj.λu.bnless) bnequal))','先比较高位，只有高位相同才比较当前低位。'],
  ['bnle','λa.λb.bncompare a b true true false','二进制小于或等于。'],['bneq','λa.λb.bncompare a b false true false','二进制数值相等。'],
  ['bnsubtract','fix (λr.λa.λb.λborrow.a (λh.λt.b (λj.λu.bnmake (xor (xor h j) borrow) (r t u (or (and (not h) (or j borrow)) (and j borrow)))) (bnmake (xor h borrow) (r t snil (and (not h) borrow)))) snil)','逐位借位；调用前确保被减数不小于减数。'],
  ['bnsub','λa.λb.bnle b a (bnsubtract a b false) snil','截断在零的二进制减法。'],
  ['bnmul','fix (λr.λa.λb.a (λh.λt.bnadd (h b snil) (bnmake false (r t b))) snil)','二进制移位加法乘法，不转成丘奇自然数。'],
  ['bnpow','fix (λr.λb.λe.e (λh.λt.(λp.h (bnmul b p) p) (r (bnmul b b) t)) (scons true snil))','按指数二进制位反复平方。'],
  ['bndivmod','fix (λr.λn.λd.n (λh.λt.(r t d) (λrem.λquot.(λnext.bnle d next (pair (bnsub next d) (bnmake true quot)) (pair next (bnmake false quot))) (bnmake h rem))) (pair snil snil))','从最高位开始长除，返回（余数，商）；除数需大于零。'],
  ['bnfromchurch','λn.n bninc snil','丘奇自然数转内部二进制，仅丘奇输入版本需要。'],
  ['bntochurch','fix (λr.λn.n (λh.λt.λf.λx.(r t) f ((r t) f (h (f x) x))) (λf.λx.x))','内部二进制转丘奇自然数，仅显式丘奇输出版本需要。'],
  ['bnfrombinary','λl.l (λh.λr.λa.r (bnmake h a)) id snil','高位在前的布尔位列表转内部二进制；数位原样保留。'],
  ['bntobinaryrev','fix (λr.λn.n (λh.λt.cons h (r t)) nil)','内部二进制转低位在前的布尔位列表。'],
  ['bntobinary','λn.bnzero n (cons false nil) (reverse (bntobinaryrev n))','输出高位在前二进制布尔列表，零表示为[false]。'],
  ['seqerror','λcode.λk.k (λa.λb.λc.λd.λe.e) code','错误记录：0为无效底数，1为无效考拉兹起始值。']
 ])define(name,source,meaning);
 function internal(value){const bits=[];for(let n=BigInt(value);n;n>>=1n)bits.push(Boolean(n&1n));let result=C.parse('λc.λn.n');for(let i=bits.length-1;i>=0;i--)result=C.L('c',C.L('n',C.A(C.A(C.V('c'),C.parse(bits[i]?'λa.λb.a':'λa.λb.b')),result)));return result;}
 for(let value=0;value<=10;value++)define('bn'+value,C.format(internal(value)),'固定的内部二进制常量'+value+'，不按数值构造一元迭代。');
 for(let value=0;value<=9;value++)define('digit'+value,C.format(N.digits[value]),'十选一数位'+value+'，保留十层λ选择器。');
 define('bnfromdigits','λl.l (λh.λr.λa.r (bnadd (bnmul a bn10) (h '+Array.from({length:10},(_,n)=>'bn'+n).join(' ')+'))) id snil','逐位乘10并加数位；十选一选择器直接选择二进制常量，不换成丘奇数。');
 let branches='x9';for(let n=8;n>=0;n--)branches='bneq n bn'+n+' x'+n+' ('+branches+')';
 define('bntodigit','λn.'+Array.from({length:10},(_,n)=>'λx'+n+'.').join('')+branches,'把0到9的二进制数转换为十选一选择器。');
 define('bntodigitsrev','fix (λr.λn.bnzero n nil ((bndivmod n bn10) (λrem.λquot.cons (bntodigit rem) (r quot))))','反复除10读取余数，每个余数生成十选一数位。');
 define('bntodigits','λn.bnzero n (cons digit0 nil) (reverse (bntodigitsrev n))','输出高位在前的十选一数位列表，零为只装着digit0的列表。');
 define('bnfromchurchdigits','λl.l (λh.λr.λa.r (bnadd (bnmul a bn10) (bnfromchurch h))) id snil','每位小丘奇数转二进制，逐位乘10加数位，不展开整个数的一元编码。');
 define('bntochurchdigitsrev','fix (λr.λn.bnzero n nil ((bndivmod n bn10) (λrem.λquot.cons (bntochurch rem) (r quot))))','余数只在0到9之间，把每位余数编码为小丘奇数。');
 define('bntochurchdigits','λn.bnzero n (cons 0 nil) (reverse (bntochurchdigitsrev n))','输出每位为小丘奇数的十进制数位列表。');
 define('collatznext','λn.n (λh.λt.h (bninc (bnadd n (bnmake false n))) t) snil','奇数3n+1，偶数直接移去最低零位。');
 define('collatzall','fix (λr.λn.cons n (bneq n bn1 nil (r (collatznext n))))','包含起始值，真正到1时结束。');
 define('collatzprefix','fix (λr.λcount.λn.bnzero count nil (cons n (bneq n bn1 nil (r (bndec count) (collatznext n)))))','最多读取指定项数，到1时提前结束。');
 define('goodsteinchange','fix (λchange.λn.λb.(fix (λwalk.λrest.λexponent.bnzero rest snil ((bndivmod rest b) (λcoefficient.λquot.bnzero coefficient (walk quot (bninc exponent)) (bnadd (bnmul coefficient (bnpow (bninc b) (change exponent b))) (walk quot (bninc exponent))))))) n bn0)','遍历底b的各位；指数也递归改底，然后用b+1求幂，属于完全遗传记数法。');
 define('goodsteinnext','λn.λb.bndec (goodsteinchange n b)','遗传表达式改底后减一。');
 define('goodsteinall','fix (λr.λn.λb.cons n (bnzero n nil (r (goodsteinnext n b) (bninc b))))','输出起始值和全部后继值，遇到0才结束，最后保留0。');
 define('goodsteinprefix','fix (λr.λcount.λn.λb.bnzero count nil (cons n (bnzero n nil (r (bndec count) (goodsteinnext n b) (bninc b)))))','只查看前若干项，到0时提前结束；不把前缀冒充完整序列。');
 define('stake','fix (λr.λcount.λlist.bnzero count snil (list (λh.λt.scons h (r (bndec count) t)) snil))','用二进制计数取Scott列表前缀。');
 define('blockmatch','fix (λr.λpattern.λdata.pattern (λh.λt.data (λj.λu.bneq h j (r t u) (pair false data)) (pair false data)) (pair true data))','比较一个非空重复块，返回（是否完全相同，未读取的后缀）。');
 define('blockrepeat','fix (λr.λpattern.λdata.(blockmatch pattern data) (λsame.λrest.same (bninc (r pattern rest)) bn0))','统计起始位置连续出现多少份同一非空块。');
 define('curling','λhistory.λlength.(fix (λr.λsize.λbest.bnle size (bndivmod length bn2 false) ((λk.r (bninc size) (bnle best k k best)) (blockrepeat (stake size history) history)) best)) bn1 bn1','历史逆序保存，枚举可能重复块的长度并取最大重复次数；单次出现的下界为1。');
 define('gijsstream','fix (λr.λhistory.λlength.(λnext.pair next (r (scons next history) (bninc length))) (bnzero length bn1 (curling history length)))','真正的无限流：每项后接新的历史和下一流节点，没有预填答案表。');
 define('streamtake','fix (λr.λcount.λstream.bnzero count nil (stream (λh.λt.cons h (r (bndec count) t))))','先检查需要的项数，只消费有限的流前缀。');
 define('gijsprefix','λcount.streamtake count (gijsstream snil bn0)','从1开始读取指定项数的吉思维杰特序列。');
 const encodings={church:{input:'bnfromchurch',output:'bntochurch',label:'丘奇自然数'},binary:{input:'bnfrombinary',output:'bntobinary',label:'二进制数位列表'},digits:{input:'bnfromdigits',output:'bntodigits',label:'十进制数位列表'},list:{input:'bnfromchurchdigits',output:'bntochurchdigits',label:'丘奇十进制数位列表'}};
 for(const [encoding,{input,output}]of Object.entries(encodings)){
  for(const [kind,mode,params,call]of [
   ['collatz','full',['n'],'collatzall ('+input+' n)'],['collatz','prefix',['count','n'],'collatzprefix ('+input+' count) ('+input+' n)'],
   ['goodstein','full',['n','base'],'goodsteinall ('+input+' n) ('+input+' base)'],['goodstein','prefix',['count','n','base'],'goodsteinprefix ('+input+' count) ('+input+' n) ('+input+' base)'],
   ['gijs','prefix',['count'],'gijsprefix ('+input+' count)']
  ]){
   const name=kind+(mode==='prefix'?'prefix':'')+(encoding==='binary'?'bits':encoding==='digits'?'digits':encoding==='list'?'list':'church');let body='map '+output+' ('+call+')';
   if(kind==='collatz')body='bnzero ('+input+' n) (seqerror 1) ('+body+')';
   if(kind==='goodstein')body='bnle bn2 ('+input+' base) ('+body+') (seqerror 0)';
   define(name,params.map(param=>'λ'+param+'.').join('')+body,'公开入口：'+kind+'，'+mode+'，'+encodings[encoding].label+'。');
  }
 }
 define('binarytodigits','λn.bntodigits (bnfrombinary n)','二进制数位列表转十选一十进制数位列表。');
 define('digitstobinary','λn.bntobinary (bnfromdigits n)','十选一十进制数位列表转二进制数位列表。');
 define('digitstochurchlist','λl.map (λd.d 0 1 2 3 4 5 6 7 8 9) l','明确调用时，把每个十选一数位转换为0到9的小丘奇数。');
 define('churchlisttodigits','λl.map (λd.bntodigit (bnfromchurch d)) l','把每个0到9的小丘奇数转换为十选一数位。');
 const registry=new Map(definitions.map(entry=>[entry.name,entry])),expanded=new Map();
 function reachable(name){const seen=new Set(),out=[];function visit(key){if(seen.has(key)||!registry.has(key))return;seen.add(key);const entry=registry.get(key);for(const dep of C.freeVars(entry.term))visit(dep);out.push(entry);}visit(name);return out;}
 function value(name){for(const entry of reachable(name)){if(expanded.has(entry.name))continue;let term=entry.term;for(const dep of C.freeVars(term))if(expanded.has(dep))term=C.substitute(term,dep,expanded.get(dep));expanded.set(entry.name,term);}return expanded.get(name);}
 function encode(value,encoding){return encoding==='digits'?N.encodeDigits(value):encoding==='binary'?N.encodeBinary(value):encoding==='list'?N.encodeChurchDigits(value):C.parse(N.natural(value));}
 function program(kind,{encoding='digits',mode=kind==='gijs'?'prefix':'full',start='3',base='2',count='9'}={}){
  if(!encodings[encoding])throw new C.LambdaError('请选择丘奇、二进制列表或十进制数位列表。');
  if(!['collatz','goodstein','gijs'].includes(kind))throw new C.LambdaError('未知数列。');if(kind==='gijs')mode='prefix';if(!['prefix','full'].includes(mode))throw new C.LambdaError('请选择完整序列或前缀。');
  start=kind==='gijs'?String(start):N.natural(start);base=kind==='goodstein'?N.natural(base):String(base);count=mode==='prefix'?N.natural(count):String(count);if(kind==='collatz'&&BigInt(start)===0n)throw new C.LambdaError('考拉兹起始数必须大于0。');if(kind==='goodstein'&&BigInt(base)<2n)throw new C.LambdaError('初始底数必须大于或等于2。');
  const name=kind+(mode==='prefix'?'prefix':'')+(encoding==='binary'?'bits':encoding==='digits'?'digits':encoding==='list'?'list':'church'),args=kind==='gijs'?[count]:mode==='prefix'?[count,start,...(kind==='goodstein'?[base]:[])]:[start,...(kind==='goodstein'?[base]:[])];
  return {name,kind,encoding,mode,start,base,count,args,source:C.format(args.reduce((term,arg)=>C.A(term,encode(arg,encoding)),value(name)))};
 }
 define('digitsidentity','λn.n','保留十选一数位列表原式，不转换每位的编码。');define('binaryidentity','λn.n','保留二进制数位列表。');
 define('churchdigitsidentity','λn.n','保留每位为小丘奇数的十进制数位列表。');
 // Identity entries are added after the shared registry was created.
 for(const entry of definitions.slice(-3))registry.set(entry.name,entry);
 const titles={collatz:'考拉兹',goodstein:'古德斯坦',gijs:'吉思维杰特'};
 const specs=[
  ['collatz',{start:'3'},[3,10,5,16,8,4,2,1],'到1结束'],
  ['collatz',{start:'7',mode:'prefix',count:'6'},[7,22,11,34,17,52],'查看前6项'],
  ['gijs',{count:'9'},[1,1,2,1,1,2,2,2,3],'前9项'],
  ['goodstein',{start:'3',base:'2'},[3,3,3,2,1,0],'从3到0'],
  ['goodstein',{start:'2',base:'2'},[2,2,1,0],'从2到0'],
  ['goodstein',{start:'4',base:'2',mode:'prefix',count:'4'},[4,26,41,60],'遗传改底前4项'],
  ['goodstein',{start:'3',base:'3'},[3,3,2,1,0],'自定义初始底数3']
 ];
 const examples=[];
 for(const [kind,options,samples,title]of specs)for(const encoding of Object.keys(encodings)){
  const p=program(kind,{...options,encoding});examples.push({name:titles[kind]+' · '+title+' · '+encodings[encoding].label,category:'递推数列',encoding,recursiveSequence:p,term:p.source,expected:C.format(C.churchList(samples.map(n=>encode(String(n),encoding)))),expectedLabel:'['+samples.join(', ')+']',description:kind==='collatz'?'偶数除2，奇数乘3加1，实际到1才结束；也可只读取前缀。':kind==='goodstein'?'将所有指数递归写成当前底数，底数增加1后减1，真正遇到0才停止。':'从1开始，每次寻找已有前缀末尾可重复最多次数的非空块，并追加其重复次数。'});
 }
 for(const [title,name,input,inputEncoding,output,encoding]of [
  ['1304保留十选一数位','digitsidentity','1304','digits','1304','digits'],['零也有一个十选一数位','digitsidentity','0','digits','0','digits'],['13的二进制列表','binaryidentity','13','binary','13','binary'],['二进制转十选一十进制','binarytodigits','13','binary','13','digits'],['十选一十进制转二进制','digitstobinary','1304','digits','1304','binary'],
  ['1304的丘奇十进制列表','churchdigitsidentity','1304','list','1304','list'],['十选一数位转丘奇数位','digitstochurchlist','1304','digits','1304','list'],['丘奇数位转十选一','churchlisttodigits','1304','list','1304','digits']
 ])examples.push({name:'数位编码 · '+title,category:'数位编码',encoding,digitOperation:{name,input,inputEncoding,output},term:C.format(C.A(value(name),encode(input,inputEncoding))),expected:C.format(encode(output,encoding)),expectedLabel:output,description:'高位在前；十选一版本保留十层λ，丘奇十进制版本每位只用0到9的小丘奇数，只有明确调用转换函数才变换每位。'});
 function lesson(example){
  const p=example.recursiveSequence,encoding=example.encoding,label=encodings[encoding].label,op=example.digitOperation,name=p?.name??op.name;
  const args=p?p.args:[op.input],argumentEncoding=p?encoding:op.inputEncoding,compact=name+' '+args.map(arg=>arg+'_'+argumentEncoding).join(' '),symbols=reachable(name).map(({name,source,meaning})=>({name,source,meaning}));
  const good=p?.kind==='goodstein',gijs=p?.kind==='gijs';
  const rule=good?'先用当前底数写出系数与幂；每个指数继续递归进行同样处理。把底数和指数里的底数都增加1，用新底数求值，然后减1。':gijs?'把已有前缀写成X后接Y重复k次，Y必须非空；枚举可行Y，选最大的k作为下一项。':'偶数直接右移一位，奇数由原值加上左移一位的值，再加1。';
  const trace=good?'底2的4是2^(2^1)，指数2也包含底2。换成底3得到3^(3^1)=27，减1为26；不是只把外层2²变成3²。\n从3、底2开始：3→3→3→2→1→0；每一步底数依次为2、3、4、5、6。':gijs?'已有[1]，最大重复次数1，追加1；[1,1]末尾[1]重复2次，追加2。\n[1,1,2]不能分成重复两次的尾块，追加1；随后尾块[1,1,2]重复2次，得到2，最后三个连续2得到3。\n前9项：[1,1,2,1,1,2,2,2,3]。':'从3开始：3→10（3×3+1）→5（10÷2）→16→8→4→2→1。\n前缀请求只控制读取项数，不把剩余项假装已经生成。';
  const fields=p?(p.kind==='gijs'?[['count',p.count,'生成项数']]:[...(p.mode==='prefix'?[['count',p.count,'最多读取的项数']]:[]),['n',p.start,'起始数'],...(good?[['base',p.base,'初始底数，至少2']]:[])]):[['n',op.input,'待转换的数']];
  return {core:name+' = '+registry.get(name).source,compact,libraryEntries:[name],symbols,featured:[name,...(good?['goodsteinchange']:gijs?['gijsstream','curling']:p?['collatznext']:[])],purpose:example.description,
   inputs:fields.map(([name,value,role])=>({name,value:value+'_'+argumentEncoding,encoding:encodings[argumentEncoding].label,role})),
   basics:['十选一十进制数位d使用λx0.λx1.…λx9.xd；丘奇十进制列表则每位用小丘奇数。两者都高位在前，1304分别是[d1,d3,d0,d4]与[1,3,0,4]，不是丘奇数1304。','二进制列表的数位直接是布尔true或false；计算内部使用低位在前的Scott布尔位列表，数值大小不会展开成同样次数的一元迭代。','生成器只拼接定义与实际参数，运行后才通过λ归约计算。所有辅助定义都列在下方，加入函数库会保留原文。'],
   foundation:'digit1 = '+C.format(N.digits[1])+'\ncons = λh.λt.λc.λn.c h (t c n)\nscons = λh.λt.λc.λn.c h t',
   principle:op?['十选一版本每位有十个分支，丘奇十进制版本每位只迭代0到9次。只有明确调用互转函数才改变数位编码，原输入和已存函数保持不变。','十选一转丘奇数位时，用选择器选择对应的小丘奇常量；反向转换按数位转换成对应十选一选择器。二进制与十进制互转使用逐位乘加或反复除10。']: [rule,'各数值版本共用真正的二进制位运算。只有明确选择丘奇自然数版本时才在入口／出口转换；二进制和十进制列表版本不构造巨大的丘奇数。',good?'改底使用完整遗传表示，指数的指数也递归改底。相应的ε₀以下序数严格下降，保证最终到0；这不提供实际设备可承受的运行时间上界。':gijs?'无限流节点保存本项与未求值的后续流；按输入项数有限消费，没有固定答案表。':'以真正出现1作为结束条件，不预先断言给定起点要经过多少步。'],
   overview:op?'保留数位结构，通过λ函数转换编码。':rule,
   flow:{columns:['阶段','内容','作用'],rows:[['输入',compact,'只有列出的实际参数'],['内部',good?'遗传改底→减一':gijs?'比较尾部重复块':'奇偶分支','使用二进制位列表计算'],['输出',example.expectedLabel,label]]},
   steps:[['先确认参数',fields.map(([name,value,role])=>name+'='+value+'：'+role).join('；'),compact],['确认数位编码',encoding==='list'?'本版本每位使用小丘奇数，1304的四位是1、3、0、4。':'十选一版本保留每位的十个分支，二进制版本每位是布尔true或false。',C.format(encode('1304',encoding))],['执行真实规则',op?'按数位进行编码转换。':rule,name+' = '+registry.get(name).source],['核对递推过程',op?'1304的位序是1、3、0、4；中间零保留。':trace,op?compact:trace],['检查停止条件',p?.mode==='prefix'?'计数归零就停止读取，结果只承诺是前缀。':good?'只有当前数为0才输出最后一项并结束。':gijs?'只读取指定项数，后续流继续保持未求值。':'考拉兹遇到1停止；编码转换只产生对应数位列表。',compact+'\n→ '+example.expectedLabel]],
   walkthrough:op?compact+'\n→ '+example.expectedLabel:trace,encodingText:label+'；十选一选择器保持十层λ，丘奇十进制每位只使用0到9的小丘奇数，列表计算不经过整值丘奇数。',parameterNote:'所有数字参数使用本例明确的编码后缀；默认不补底数或项数。完整古德斯坦输出包括初始值与最终0。',
   boundaries:['位数没有人为上限，但实际结果与全部历史仍需要设备内存和计算时间。','生成项数为0时返回空表；完整古德斯坦从0开始只返回[0]。','考拉兹起始值必须大于0；古德斯坦初始底数至少2。','正规序适合递归生成器；裸无限流没有有限正规形，应搭配有限消费者。','看到前缀不等于已经生成完整序列；大起点可先查看前几项，暂停后能继续。'],exercise:good?'把起始值设为4、底数2，只读取前4项，检查第二项是否26；再改底数观察差别。':gijs?'读取12项，再检查末尾的重复块，不要只统计最后一个数字的连续次数。':'改变起始值或编码，比较数值结果与数位结构。'};
 }
 function init(api){
  const panel=document.createElement('details');panel.id='recursive-sequences-panel';panel.className='input-format-panel';
  panel.innerHTML='<summary>递推数列 · 考拉兹 / 吉思维杰特 / 古德斯坦</summary><form id="recursive-sequence-form"><label>数列<select id="recursive-kind"><option value="collatz">考拉兹 · 到1</option><option value="gijs">吉思维杰特 · 指定项数</option><option value="goodstein" selected>古德斯坦 · 到0</option></select></label><label>数值编码<select id="recursive-encoding"><option value="digits" selected>十进制数位列表（十选一）</option><option value="list">丘奇十进制数位列表</option><option value="binary">二进制数位列表</option><option value="church">丘奇自然数</option></select></label><label id="recursive-start-field">起始数<input id="recursive-start" inputmode="numeric" value="3"></label><label id="recursive-base-field">初始底数（默认2）<input id="recursive-base" inputmode="numeric" value="2"></label><label id="recursive-mode-field">生成方式<select id="recursive-mode"><option value="full">完整生成到终点</option><option value="prefix">查看前若干项</option></select></label><label id="recursive-count-field">生成项数<input id="recursive-count" inputmode="numeric" value="9"></label><div class="encoding-actions"><button id="recursive-load" class="button" type="submit">载入表达式</button><button id="recursive-guide" class="button" type="button">查看原理</button></div><p class="syntax-note">只载入，不自动转换或运行。递归建议用正规序，也可转换后快速求值。古德斯坦完整模式真正到0才结束；查看前缀不代表已完成。</p><p id="recursive-feedback" class="syntax-note" role="status" hidden></p></form>';
  document.getElementById('sequences-panel').after(panel);const $=id=>panel.querySelector('#'+id);
  function render(){const kind=$('recursive-kind').value,gijs=kind==='gijs';$('recursive-start-field').hidden=gijs;$('recursive-base-field').hidden=kind!=='goodstein';$('recursive-mode-field').hidden=gijs;$('recursive-count-field').hidden=!gijs&&$('recursive-mode').value!=='prefix';}
  function capture(){return {kind:$('recursive-kind').value,encoding:$('recursive-encoding').value,start:$('recursive-start').value,base:$('recursive-base').value,count:$('recursive-count').value,mode:$('recursive-mode').value,open:panel.open};}
  function message(text,error=false){$('recursive-feedback').hidden=false;$('recursive-feedback').className=error?'error-message':'syntax-note';$('recursive-feedback').textContent=text;}
  panel.addEventListener('input',()=>{render();api.queueSave();});panel.addEventListener('change',()=>{render();api.queueSave();});panel.addEventListener('toggle',()=>api.queueSave());
  $('recursive-sequence-form').addEventListener('submit',event=>{event.preventDefault();try{const draft=capture(),p=program(draft.kind,draft);api.load(p);message('已载入'+titles[p.kind]+'表达式；'+encodings[p.encoding].label+'；'+(p.mode==='full'?'完整生成到'+(p.kind==='goodstein'?'0':'1'):'最多读取'+p.count+'项')+'。尚未运行。');api.queueSave();}catch(error){message(error.message,true);}});
  $('recursive-guide').addEventListener('click',()=>api.guide($('recursive-kind').value,$('recursive-encoding').value));render();
  return {capture,restore(draft){draft??={kind:'goodstein',encoding:'digits',start:'3',base:'2',count:'9',mode:'full',open:false};for(const key of ['kind','encoding','start','base','count','mode'])$('recursive-'+key).value=draft[key];panel.open=draft.open;render();}};
 }
 const API={definitions,encodings,internal,encode,reachable,value,program,examples,lesson,init};root.LambdaRecursiveSequences=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
