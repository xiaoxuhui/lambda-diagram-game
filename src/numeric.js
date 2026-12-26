(function(root){
 'use strict';
 const C=root.LambdaCore||require('./core.js'),D=root.LambdaDecimal||require('./decimal.js');
 // Numeric operations below are ordinary Lambda programs. JavaScript assembles
 // definitions and literal encodings, and reads completed values for display.
 const definitions=[
  ['TRUE','λa.λb.a','真，选择第一项。'],['FALSE','λa.λb.b','假，选择第二项。'],['I','λx.x','恒等函数。'],['PAIR','λa.λb.λk.k a b','构造序对。'],
  ['SUCC','λn.λf.λx.f (n f x)','丘奇后继。'],['ADD','λm.λn.λf.λx.m f (n f x)','自然数加法。'],['MULT','λm.λn.λf.m (n f)','自然数乘法。'],
  ['PRED','λn.λf.λx.n (λg.λh.h (g f)) (λu.x) I','自然数前驱，零保持零。'],['SUB','λm.λn.n PRED m','截断在零的自然数减法。'],['ISZERO','λn.n (λx.FALSE) TRUE','自然数判零。'],['LE','λm.λn.ISZERO (SUB m n)','自然数小于等于。'],
  ['not','λb.b FALSE TRUE','布尔取反。'],['sameSign','λa.λb.a b (not b)','两个正负标记相同返回真。'],['Y','λf.(λx.f (x x)) (λx.f (x x))','显式不动点组合子。'],
  ['natdivstate','λm.λn.(λreset.m (λstate.state (λleft.λr.λq.left (λtail.λk.k tail (SUCC r) q) (λk.k reset 0 (SUCC q)))) (λk.k reset 0 0) (λleft.λr.λq.PAIR r q)) ((PRED n) (λtail.λnext.λdone.next tail) (λnext.λdone.done))','逐个消耗被除数，用可直接读取尾部的倒计数记录距离下一次进位还剩几步，同时保存余数和商。只在除数非零时调用。'],
  ['natquot','λm.λn.natdivstate m n FALSE','读取自然数商。'],['natmod','λm.λn.natdivstate m n TRUE','读取自然数余数。'],
  ['natgcd','Y (λg.λa.λb.ISZERO b a (g b (natmod a b)))','欧几里得算法：第二项为零时停止，否则递归到（除数，余数）。'],
  ['natpow','λa.λn.n (MULT a) 1','从1开始重复乘底数，指数必须是丘奇自然数。'],
  ['numerror','λcode.λk.k (λa.λb.λc.c) code','数值错误记录；0表示除零，1表示负数阶乘。'],
  ['imake','λs.λm.λk.k (ISZERO m TRUE s) m','整数是（正负标记，丘奇绝对值）；零统一为正。'],
  ['ineg','λa.a (λs.λm.imake (not s) m)','翻转整数符号，零仍统一为正。'],['iabs','λa.a (λs.λm.imake TRUE m)','保留绝对值，设置正号。'],
  ['iadd','λa.λb.a (λs.λm.b (λt.λn.sameSign s t (imake s (ADD m n)) (LE n m (imake s (SUB m n)) (imake t (SUB n m)))))','同号加绝对值；异号以较大绝对值减较小值，沿用较大者的符号。'],
  ['isub','λa.λb.iadd a (ineg b)','减法等于加上相反数。'],
  ['imul','λa.λb.a (λs.λm.b (λt.λn.imake (sameSign s t) (MULT m n)))','绝对值相乘；同号为正，异号为负。'],
  ['idiv','λa.λb.a (λs.λm.b (λt.λn.ISZERO n (numerror 0) (imake (sameSign s t) (natquot m n))))','整数除法向零截断；先除绝对值，再恢复符号。'],
  ['imod','λa.λb.a (λs.λm.b (λt.λn.ISZERO n (numerror 0) (imake s (natmod m n))))','余数与被除数同号，满足a=商×b+余数，余数绝对值小于除数绝对值。'],
  ['ile','λa.λb.a (λs.λm.b (λt.λn.sameSign s t (s (LE m n) (LE n m)) (not s)))','异号时负数小；同为负数时反向比较绝对值。'],
  ['ieq','λa.λb.ile a b (ile b a) FALSE','两个方向都小于等于，说明数值相等。'],['imin','λa.λb.ile a b a b','读取较小的整数。'],['imax','λa.λb.ile a b b a','读取较大的整数。'],
  ['iinc','λa.iadd a (imake TRUE 1)','整数后继，支持越过零。'],['idec','λa.isub a (imake TRUE 1)','整数前驱，允许负数。'],
  ['ipow','λa.λn.a (λs.λm.imake (s TRUE (ISZERO (natmod n 2))) (natpow m n))','整数底数、自然数指数；负底数按指数奇偶决定符号，0次方为1。'],
  ['igcd','λa.λb.a (λs.λm.b (λt.λn.imake TRUE (natgcd m n)))','取两个绝对值的最大公约数，结果非负；gcd(0,0)=0。'],
  ['ilcm','λa.λb.a (λs.λm.b (λt.λn.ISZERO m (imake TRUE 0) (ISZERO n (imake TRUE 0) (imake TRUE (natquot (MULT m n) (natgcd m n))))))','非零时绝对值乘积除以最大公约数；任一输入为0则返回0。'],
  ['natfac','λn.(n (λp.p (λi.λa.PAIR (SUCC i) (MULT (SUCC i) a)))) (PAIR 0 1) FALSE','用（当前数，累积乘积）重复更新，计算自然数阶乘。'],
  ['ifac','λa.a (λs.λm.s (imake TRUE (natfac m)) (numerror 1))','非负整数阶乘，负数返回明确的定义域错误。'],
  ['qmake','λs.λn.λd.ISZERO d (numerror 0) (ISZERO n (PAIR (imake TRUE 0) 1) ((λg.PAIR (imake s (natquot n g)) (natquot d g)) (natgcd n d)))','有理数是（带符号整数分子，正自然数分母）；用gcd同时约分，零统一为0/1。'],
  ['qread','λq.λemit.q (λa.λd.a (λs.λn.emit s n d))','一次读取有理数的符号、分子绝对值和分母。'],
  ['qreduce','λa.qread a qmake','通过构造器约分并统一零与符号。'],['qneg','λa.qread a (λs.λn.λd.qmake (not s) n d)','取有理数相反数。'],['qabs','λa.qread a (λs.λn.λd.qmake TRUE n d)','取有理数绝对值。'],
  ['qadd','λa.λb.qread a (λs.λm.λd.qread b (λt.λn.λe.(iadd (imake s (MULT m e)) (imake t (MULT n d))) (λu.λv.qmake u v (MULT d e))))','交叉相乘得到同分母分子，用整数加法合并符号，最后约分。'],
  ['qsub','λa.λb.qadd a (qneg b)','有理数减法：加上相反数。'],
  ['qmul','λa.λb.qread a (λs.λm.λd.qread b (λt.λn.λe.qmake (sameSign s t) (MULT m n) (MULT d e)))','分子、分母分别相乘，最后恢复符号并约分。'],
  ['qdiv','λa.λb.qread a (λs.λm.λd.qread b (λt.λn.λe.qmake (sameSign s t) (MULT m e) (MULT d n)))','除以有理数等于乘倒数；除数分子为0时构造器报告除零。'],
  ['qrecip','λa.qread a (λs.λn.λd.qmake s d n)','交换分子分母，零的倒数报除零。'],
  ['qle','λa.λb.qread a (λs.λm.λd.qread b (λt.λn.λe.ile (imake s (MULT m e)) (imake t (MULT n d))))','正分母保证交叉相乘不翻转大小关系，再按带符号整数比较。'],
  ['qeq','λa.λb.qle a b (qle b a) FALSE','双向比较数值相等，不要求分数字面形式相同。'],['qmin','λa.λb.qle a b a b','选择较小的有理数。'],['qmax','λa.λb.qle a b b a','选择较大的有理数。'],
  ['itoq','λa.a (λs.λm.qmake s m 1)','整数转换为分母为1的有理数。'],['qtrunc','λa.qread a (λs.λn.λd.imake s (natquot n d))','有理数向零取整。'],
  ['qfloor','λa.qread a (λs.λn.λd.(natdivstate n d) (λr.λq.imake s (s q (ISZERO r q (SUCC q)))))','向下取整：负数有余数时，绝对值再增加1。'],
  ['qceil','λa.qread a (λs.λn.λd.(natdivstate n d) (λr.λq.imake s (s (ISZERO r q (SUCC q)) q)))','向上取整：正数有余数时加1，负数直接向零截断。'],
  ['qpow','λa.λe.qread a (λs.λn.λd.e (λt.λm.qmake (s TRUE (ISZERO (natmod m 2))) (natpow (t n d) m) (natpow (t d n) m)))','指数为带符号整数；负指数交换分子分母，零的负次方报除零，0次方为1。'],
  ['NIL','λc.λn.n','丘奇空表。'],['CONS','λh.λt.λc.λn.c h (t c n)','丘奇列表头插。'],['APPEND','λa.λb.λc.λn.a c (b c n)','列表拼接。'],['LENGTH','λl.l (λh.λn.SUCC n) 0','列表长度。'],
  ['ndigits','Y (λdigits.λn.ISZERO n NIL ((natdivstate n 10) (λr.λq.APPEND (digits q) (CONS r NIL))))','非零自然数按除10的商和余数递归生成书写顺序的数位列表；内部0返回空表。'],
  ['decimaldigits','λn.ISZERO n (CONS 0 NIL) (ndigits n)','对外把零写成一位0，非零保留所有数位。'],
  ['paddecimal','λp.λds.(SUB (SUCC p) (LENGTH ds)) (CONS 0) ds','在左侧补足整数位和小数位，不丢弃任何已有数位。'],
  ['dmake','λs.λn.λp.λk.k (ISZERO n TRUE s) (paddecimal p (decimaldigits n)) p','生成列表小数：正负标记、书写顺序的数位表、小数位数；规范化负零。'],
  ['itodecimal','λa.a (λs.λm.dmake s m 0)','把整数的绝对值逐位拆解成列表，小数位数为0。'],
  ['qdecimal','λp.λa.qread a (λs.λn.λd.(natdivstate n d) (λr.λq.p (λstate.state (λrem.λds.λseen.(natdivstate (MULT rem 10) d) (λrr.λdigit.λemit.emit rr (APPEND ds (CONS digit NIL)) (seen TRUE (not (ISZERO digit)))))) (λemit.emit r (decimaldigits q) (not (ISZERO q))) (λrem.λds.λseen.λk.k (seen s TRUE) ds p)))','先求整数部分，再重复p次把余数乘10、取下一位，逐位追加；不构造10的p次方规模的丘奇数。截断方向为向零，零统一为正。'],
  ['digitsnat','λds.ds (λh.λr.λa.r (ADD (MULT a 10) h)) I 0','按书写顺序把数位折叠成自然数：新值=旧值×10+当前位。'],
  ['decimaltoq','λa.a (λs.λds.λp.qmake s (digitsnat ds) (natpow 10 p))','有限小数精确转换为有理数，再约分；不使用浮点数。'],
  ['decimaltoint','λa.a (λs.λds.λp.dtrimparts 0 ds p (λrev.λdigit.imake s (digitsnat (REVERSE rev))))','先截去数位列表的小数部分，再把保留的整数位转成丘奇绝对值；不构造分母、不经过分数约分。'],
  ['deq','λa.λb.dle a b (dle b a) FALSE','通过两个方向的逐位比较判断数值相等，不受尾部零影响。'],['dle','λa.λb.a (λsa.λda.λpa.b (λsb.λdb.λpb.(λs.λt.sameSign s t (s (dmagle da pa db pb) (dmagle db pb da pa)) (not s)) (dsignnorm sa da) (dsignnorm sb db)))','对齐小数位和总位宽后直接比较数字列表；负数反向比较绝对值，负零视为零。'],
  ['dmin','λa.λb.dle a b a b','读取较小的小数，保留所选输入的精确编码。'],['dmax','λa.λb.dle a b b a','读取较大的小数。'],
  ['dcut','λp.λa.a (λs.λds.λplaces.LE places p (dmakeDigits s ds places) (dtrimparts p ds places (λrev.λdigit.dmakeDigits s (REVERSE rev) p)))','直接移除数位列表末尾的多余小数位，向零截断；请求位数不短于原精度时保留精确值。'],
  ['dfloor','λa.a (λs.λds.λp.dtrimparts 0 ds p (λrev.λdigit.dmakeDigits s (REVERSE (s rev ((fractionAny ds p) (incrementRev rev) rev))) 0))','直接截取整数位；负数有非零小数部分时对绝对值加一。输出仍是列表小数。'],
  ['dceil','λa.a (λs.λds.λp.dtrimparts 0 ds p (λrev.λdigit.dmakeDigits s (REVERSE (s ((fractionAny ds p) (incrementRev rev) rev) rev)) 0))','正数有非零小数部分时对整数部分加一，负数直接向零截断。'],
  ['dround','λp.λa.a (λs.λds.λplaces.LE places p (dmakeDigits s ds places) (dtrimparts p ds places (λrev.λdigit.dmakeDigits s (REVERSE (LE 5 digit (incrementRev rev) rev)) p)))','读取第一位被丢弃的数字，达到5时对保留部分做逐位进位；负数的半数也远离零舍入，不把整段数字变成丘奇大数。'],
  ['REVERSE','λl.l (λh.λr.λa.r (CONS h a)) I NIL','以头插构造反向列表。'],
  ['digitdrop','λl.λn.λc.λz.l (λh.λr.λk.ISZERO k (c h (r 0)) (r (PRED k))) (λk.z) n','跳过前n个数位，其他数位保持原序。'],
  ['digitnth','λl.λn.ISZERO n 0 (l (λh.λr.λk.ISZERO k h (r (PRED k))) (λk.0) (PRED n))','读取从1开始的数位位置，越界返回0。'],
  ['digitsAny','λds.ds (λdigit.λrest.ISZERO digit rest TRUE) FALSE','数位表中有任意非零数字时返回真。'],
  ['dsignnorm','λs.λds.(digitsAny ds) s TRUE','所有数位为零时统一为正号。'],
  ['dmakeDigits','λs.λds.λp.λk.k (dsignnorm s ds) (ds (λh.λr.ds) (CONS 0 NIL)) p','保留既有数位表，空表用一位0补齐，并消除负零。'],
  ['dtrimparts','λp.λds.λplaces.λemit.(λrev.emit (digitdrop rev (SUB places p)) (digitnth rev (SUB places p))) (REVERSE ds)','一次反转后提供保留部分的逆序列表和第一位被丢弃数字，供截断与舍入共用。'],
  ['incrementRev','λds.ds (λh.λr.λcarry.ISZERO carry (CONS h (r 0)) (LE h 8 (CONS (SUCC h) (r 0)) (CONS 0 (r 1)))) (λcarry.ISZERO carry NIL (CONS 1 NIL)) 1','对低位在前的十进制列表加一，逐位传递进位并保留最高位溢出。'],
  ['fractionAny','λds.λp.(REVERSE ds) (λh.λr.λk.ISZERO k FALSE (ISZERO h (r (PRED k)) TRUE)) (λk.FALSE) p','只检查原数位表末尾的p位，判断小数部分是否有非零位。'],
  ['padrightDigits','λn.λds.n (λl.APPEND l (CONS 0 NIL)) ds','向数位表右边补n个零。'],['padleftDigits','λn.λds.n (CONS 0) ds','向数位表左边补n个零。'],
  ['maxNat','λa.λb.LE a b b a','返回较大的自然数。'],['nateq','λa.λb.LE a b (LE b a) FALSE','自然数值相等。'],
  ['scottnil','λc.λn.n','Scott空表。'],['scottcons','λh.λt.λc.λn.c h t','Scott非空节点，直接提供尾部。'],['toscott','λl.l scottcons scottnil','将丘奇列表折叠为可逐项读取的Scott表。'],
  ['slexle','Y (λr.λa.λb.a (λh.λta.b (λk.λtb.nateq h k (r ta tb) (LE h k)) FALSE) TRUE)','比较相同位宽的两张数位表；遇到首个不同数字就决定顺序。'],
  ['dcompareAligned','λa.λb.(λn.slexle (toscott (padleftDigits (SUB n (LENGTH a)) a)) (toscott (padleftDigits (SUB n (LENGTH b)) b))) (maxNat (LENGTH a) (LENGTH b))','左侧补零对齐总位宽，再按高位到低位比较。'],
  ['dmagle','λa.λpa.λb.λpb.(λp.dcompareAligned (padrightDigits (SUB p pa) a) (padrightDigits (SUB p pb) b)) (maxNat pa pb)','先向右补零对齐小数位，再比较绝对值，支持不同精度与前导零。']
 ].map(([name,source,meaning])=>{try{return {name,source,meaning,term:C.parse(source)};}catch(error){error.message=name+'：'+error.message;throw error;}});
 const registry=new Map(definitions.map(entry=>[entry.name,entry])),expanded=new Map();
 function reachable(name){const seen=new Set(),out=[];function visit(name){if(seen.has(name))return;const entry=registry.get(name);if(!entry)throw new C.LambdaError('缺少数值函数：'+name);seen.add(name);for(const child of C.freeVars(entry.term))visit(child);out.push(entry);}visit(name);return out;}
 function value(name){for(const entry of reachable(name)){if(expanded.has(entry.name))continue;let term=entry.term;for(const child of C.freeVars(term))term=C.substitute(term,child,expanded.get(child));expanded.set(entry.name,term);}return expanded.get(name);}
 const positive=C.parse('λa.λb.a'),negative=C.parse('λa.λb.b');
 function encodeInteger(text){if(!/^[+-]?\d+$/.test(String(text)))throw new C.LambdaError('整数只接受完整的正负整数。');const n=BigInt(text),m=n<0n?-n:n;return C.L('k',C.A(C.A(C.V('k'),n<0n?negative:positive),C.parse(String(m))));}
 function fraction(text){
  const value=String(text);let n,d;
  if(/^[+-]?\d+\/[+-]?\d+$/.test(value)){const parts=value.split('/');n=BigInt(parts[0]);d=BigInt(parts[1]);}
  else{const match=/^([+-]?)(\d+)(?:\.(\d+))?$/.exec(value);if(!match)throw new C.LambdaError('有理数可写成 -3/4、2 或 0.125。');d=10n**BigInt((match[3]||'').length);n=BigInt(match[2]+(match[3]||''))*(match[1]==='-'?-1n:1n);}
  if(d===0n)throw new C.LambdaError('有理数分母不能为0。');if(d<0n){n=-n;d=-d;}return [n,d];
 }
 function encodeRational(text){const [n,d]=fraction(text);return C.L('k',C.A(C.A(C.V('k'),encodeInteger(n)),C.parse(String(d))));}
 function fields(term,count){if(term?.type!=='abs')return null;const args=[];let body=term.body;while(body.type==='app'){args.unshift(body.arg);body=body.fn;}return body.type==='var'&&body.name===term.param&&args.length===count?args:null;}
 function integerValue(term){const parts=fields(term,2);if(!parts)return null;const n=C.churchNumber(parts[1]);if(n===null)return null;return C.equal(parts[0],positive)?BigInt(n):C.equal(parts[0],negative)?-BigInt(n):null;}
 function rationalValue(term){const parts=fields(term,2);if(!parts)return null;const n=integerValue(parts[0]),d=C.churchNumber(parts[1]);return n===null||d===null||d===0?null:[n,BigInt(d)];}
 function formatRational(parts){if(!parts)return null;let [n,d]=parts,a=n<0n?-n:n,b=d;while(b){const r=a%b;a=b;b=r;}n/=a;d/=a;return d===1n?String(n):n+'/'+d;}
 function readError(term){const parts=fields(term,2);if(!parts||!C.equal(parts[0],C.parse('λa.λb.λc.c')))return null;return ['除数不能为0','阶乘只接受非负整数'][C.churchNumber(parts[1])]??'数值输入不适用';}
 function literal(source){const match=/^(.+)_(int|q|rational|decimal|church)$/.exec(source);if(!match)return C.parse(source);return match[2]==='int'?encodeInteger(match[1]):['q','rational'].includes(match[2])?encodeRational(match[1]):match[2]==='decimal'?D.encodeLiteral(match[1]):C.parse(match[1]);}
 function program(name,args=[]){return C.format(args.reduce((term,source)=>C.A(term,literal(source)),value(name)));}
 const specs=[
  ['相反数','ineg',['-3_int'],'int','3',['整数'],'翻转负号，保留绝对值3 → 3'],
  ['绝对值','iabs',['-7_int'],'int','7',['整数'],'读取绝对值7，设置正号 → 7'],
  ['异号相加','iadd',['-3_int','5_int'],'int','2',['第一个整数','第二个整数'],'异号 → 比较3与5 → 5−3=2 → 采用5的正号'],
  ['减到负数','isub',['2_int','5_int'],'int','-3',['被减数','减数'],'2−5 → 2+(−5) → 5−2=3 → 负号'],
  ['负负相乘','imul',['-3_int','-2_int'],'int','6',['第一个整数','第二个整数'],'同为负号 → 结果为正 → 3×2=6'],
  ['除法向零截断','idiv',['-7_int','3_int'],'int','-2',['被除数','非零除数'],'7=2×3+1 → 绝对值商2 → 恢复负号 → −2'],
  ['负数余数','imod',['-7_int','3_int'],'int','-1',['被除数','非零除数'],'7=2×3+1 → 余数绝对值1 → 沿用被除数负号 → −1\n−7=(−2)×3+(−1)'],
  ['正负零比较','ieq',['-0_int','0_int'],'bool','true',['第一个整数','第二个整数'],'输入编码先把−0规范为正零 → 双向比较均为真'],
  ['负数大小比较','ile',['-5_int','-2_int'],'bool','true',['左整数','右整数'],'同为负数 → 反向比较绝对值 → 2≤5为真，所以−5≤−2'],
  ['最小整数','imin',['-2_int','3_int'],'int','-2',['第一个整数','第二个整数'],'异号 → 负数较小 → 选择−2'],
  ['最大负整数','imax',['-2_int','-1_int'],'int','-1',['第一个整数','第二个整数'],'负数中绝对值小的较大 → 选择−1'],
  ['后继跨过零','iinc',['-1_int'],'int','0',['原整数'],'−1+1 → 两个绝对值相消 → 正零'],
  ['前驱进入负数','idec',['0_int'],'int','-1',['原整数'],'0−1 → 加上−1 → −1'],
  ['负底数乘方','ipow',['-2_int','3_church'],'int','-8',['整数底数','丘奇自然数指数'],'3为奇数 → 结果为负 → 2×2×2=8 → −8'],
  ['零次方','ipow',['-2_int','0_church'],'int','1',['整数底数','丘奇自然数指数'],'从1开始重复乘0次 → 1'],
  ['最大公约数','igcd',['-12_int','8_int'],'int','4',['第一个整数','第二个整数'],'取绝对值 → 12除8余4 → 8除4余0 → gcd=4'],
  ['最小公倍数','ilcm',['-6_int','4_int'],'int','12',['第一个整数','第二个整数'],'绝对值6与4 → gcd=2 → (6×4)÷2=12'],
  ['非负整数阶乘','ifac',['4_int'],'int','24',['非负整数'],'状态(0,1) → (1,1) → (2,2) → (3,6) → (4,24)'],
  ['整数除零检查','idiv',['3_int','0_int'],'error','0',['被除数','除数'],'先判断除数绝对值 → 0 → 返回除零错误，不进入除法迭代'],
  ['负数阶乘检查','ifac',['-1_int'],'error','1',['整数'],'读取负号 → 不进入自然数阶乘 → 返回定义域错误'],
  ['异号归零','iadd',['-5_int','5_int'],'int','0',['第一个整数','第二个整数'],'绝对值相等 → 差为0 → 构造器清除负号'],
  ['分数约分','qreduce',['6/8_q'],'rational','3/4',['有理数'],'gcd(6,8)=2 → 分子6÷2=3，分母8÷2=4 → 3/4'],
  ['异分母加法','qadd',['1/2_q','1/3_q'],'rational','5/6',['第一个有理数','第二个有理数'],'分母2×3=6 → 分子1×3+1×2=5 → gcd(5,6)=1 → 5/6'],
  ['异分母减法','qsub',['1/3_q','1/2_q'],'rational','-1/6',['被减数','减数'],'分母6 → 分子2−3=−1 → −1/6'],
  ['带符号分数乘法','qmul',['-2/3_q','3/4_q'],'rational','-1/2',['第一个有理数','第二个有理数'],'异号 → 负号 → 分子6、分母12 → 同除6 → −1/2'],
  ['带符号分数除法','qdiv',['-2/3_q','4/5_q'],'rational','-5/6',['被除数','非零除数'],'乘以倒数5/4 → −10/12 → 约分为−5/6'],
  ['分数相反数','qneg',['-3/4_q'],'rational','3/4',['有理数'],'翻转负号，分子分母仍为3和4 → 3/4'],
  ['分数绝对值','qabs',['-3/4_q'],'rational','3/4',['有理数'],'将符号设为正，再保持规范分数3/4'],
  ['负分数倒数','qrecip',['-2/3_q'],'rational','-3/2',['非零有理数'],'保留负号，交换2与3 → −3/2'],
  ['不同分式数值相等','qeq',['2/4_q','1/2_q'],'bool','true',['第一个有理数','第二个有理数'],'交叉相乘：2×2=4，1×4=4 → 两个方向比较均成立'],
  ['负分数大小比较','qle',['-2/3_q','-1/2_q'],'bool','true',['左有理数','右有理数'],'通分为−4/6与−3/6 → −4≤−3 → 真'],
  ['最小有理数','qmin',['-3/4_q','1/2_q'],'rational','-3/4',['第一个有理数','第二个有理数'],'一负一正 → 选择−3/4'],
  ['最大有理数','qmax',['-3/4_q','-1/2_q'],'rational','-1/2',['第一个有理数','第二个有理数'],'通分为−3/4与−2/4 → 选择−1/2'],
  ['分数向零取整','qtrunc',['-7/3_q'],'int','-2',['有理数'],'7除3商2余1 → 不增加绝对值 → −2'],
  ['分数向下取整','qfloor',['-7/3_q'],'int','-3',['有理数'],'7除3商2余1 → 负数且有余数 → 绝对值加1 → −3'],
  ['分数向上取整','qceil',['-7/3_q'],'int','-2',['有理数'],'负数向上取整采用向零的商 → −2'],
  ['分数负指数','qpow',['-2/3_q','-2_int'],'rational','9/4',['有理数底数','带符号整数指数'],'指数为负 → 交换分子分母 → (−3/2)² → 9/4'],
  ['分数奇数次幂','qpow',['-2/3_q','3_int'],'rational','-8/27',['有理数底数','带符号整数指数'],'指数3为奇数 → 负号 → 分子2³=8，分母3³=27'],
  ['有理数除零检查','qdiv',['1/2_q','0_q'],'error','0',['被除数','除数'],'除数分子为0 → 新分母为0 → 返回除零错误'],
  ['零的倒数检查','qrecip',['0_q'],'error','0',['有理数'],'交换分子分母会产生零分母 → 明确报错'],
  ['分数相消为零','qadd',['-1/2_q','1/2_q'],'rational','0',['第一个有理数','第二个有理数'],'交叉分子相消 → 分子0 → 规范化为正的0/1'],
  ['小数按位截断','dcut',['2_church','-1.239_decimal'],'decimal','-1.23',['保留的小数位数','列表小数'],'倒序读取数位 → 移除最末一位9 → 保留1.23及负号'],
  ['小数截断为零','dcut',['0_church','-0.9_decimal'],'decimal','0',['保留的小数位数','列表小数'],'丢弃全部小数位 → 整数部分0 → 清除负号'],
  ['小数舍入连续进位','dround',['2_church','9.995_decimal'],'decimal','10',['保留的小数位数','列表小数'],'第一位丢弃数字5 → 9.99增加0.01 → 连续进位为10'],
  ['负数四舍五入','dround',['1_church','-1.25_decimal'],'decimal','-1.3',['保留的小数位数','列表小数'],'第一位丢弃数字5 → 对绝对值1.2进位 → 恢复负号为−1.3'],
  ['小数向下取整','dfloor',['-1.25_decimal'],'decimal','-2',['列表小数'],'负数且小数部分非零 → 整数绝对值1再加1 → −2'],
  ['小数向上取整','dceil',['-1.25_decimal'],'decimal','-1',['列表小数'],'负数向上取整 → 保留向零的整数部分−1'],
  ['不同精度小数比较','dle',['-0.1_decimal','0.01_decimal'],'bool','true',['左小数','右小数'],'先比较正负号 → 负数小于正数 → 真'],
  ['小数尾部零不影响相等','deq',['0.1000_decimal','0.1_decimal'],'bool','true',['第一个小数','第二个小数'],'读取数位与精度后对齐比较 → 两者数值都是0.1'],
  ['最小小数','dmin',['-1.2_decimal','-1.1_decimal'],'decimal','-1.2',['第一个小数','第二个小数'],'同为负数 → 绝对值较大的数反而较小 → −1.2'],
  ['最大小数','dmax',['-1.2_decimal','-1.1_decimal'],'decimal','-1.1',['第一个小数','第二个小数'],'同为负数 → 绝对值较小的数较大 → −1.1'],
  ['负半数舍入到整数','dround',['0_church','-2.5_decimal'],'decimal','-3',['保留的小数位数','列表小数'],'采用半数远离零规则 → 绝对值2进位到3 → −3'],
  ['整数转有理数','itoq',['-3_int'],'rational','-3',['带符号整数'],'保留分子−3，分母设为1 → −3/1'],
  ['有理数转有限小数','qdecimal',['3_church','1/8_q'],'decimal','0.125',['输出小数位数','有理数'],'1÷8整数商0余1 → 10÷8得1余2 → 20÷8得2余4 → 40÷8得5余0'],
  ['循环分数按位输出','qdecimal',['6_church','1/3_q'],'decimal','0.333333',['输出小数位数','有理数'],'余数每轮仍为1 → 每轮输出3 → 取6位后停止，不声称循环小数已经变成精确有限值'],
  ['有限小数精确转分数','decimaltoq',['-0.125_decimal'],'rational','-1/8',['列表小数'],'按数位得到分子−125与分母1000 → gcd=125 → −1/8'],
  ['小数向零转整数','decimaltoint',['-1.99_decimal'],'int','-1',['列表小数'],'先丢弃小数位9、9 → 保留整数位1 → 转成丘奇绝对值并恢复负号 → −1'],
  ['整数转列表小数','itodecimal',['-12_int'],'decimal','-12',['带符号整数'],'按除10的商和余数得到数字1、2，保留负号，小数位数为0']
 ];
 const errorTerm=code=>C.L('k',C.A(C.A(C.V('k'),C.parse('λa.λb.λc.c')),C.parse(String(code))));
 const expectedTerm=(kind,text)=>kind==='int'?encodeInteger(text):kind==='rational'?encodeRational(text):kind==='error'?errorTerm(text):C.parse(text==='true'?'λa.λb.a':'λa.λb.b');
 const examples=specs.map(([title,name,args,kind,answer,roles,trace])=>{
  const category=name.startsWith('q')||name==='decimaltoq'||name==='itoq'?'有理数运算':name.startsWith('d')||name==='itodecimal'?'小数进阶':'整数运算';
  const encoding=category==='有理数运算'?'rational':category==='小数进阶'?'decimal':'int';
  return {name:category+' · '+title+' · '+name,category,encoding,numericOperation:{name,args,kind,answer,roles,trace},term:program(name,args),expected:kind==='decimal'?answer:C.format(expectedTerm(kind,answer)),expectedType:kind==='decimal'?'decimal':kind==='int'?'integer':kind==='rational'?'signedRational':kind==='error'?'numericError':undefined,expectedLabel:kind==='error'?readError(errorTerm(answer)):kind==='bool'?(answer==='true'?'真':'假'):(kind==='int'?'整数 ':kind==='rational'?'有理数 ':'小数 ')+answer,description:registry.get(name).meaning,parameters:roles.map((role,index)=>role+'：'+args[index])};
 });
 function lesson(example){
  const {name,args,kind,answer,roles,trace}=example.numericOperation,entry=registry.get(name),entries=reachable(name),rational=example.category==='有理数运算',decimal=example.category==='小数进阶';
  const encodingText='整数：λk.k 正负标记 丘奇绝对值；真表示正，假表示负。\n有理数：λk.k 带符号整数分子 正自然数分母；qmake负责约分。\n列表小数：λk.k 正负标记 数位列表 小数位数；数位按书写顺序。';
  return {core:name+' = '+entry.source,symbols:entries.map(({name,source,meaning})=>({name,source,meaning})),libraryEntries:[name],compact:name+' '+args.join(' '),
   inputs:args.map((source,index)=>({name:'p'+(index+1),value:source,encoding:source.endsWith('_int')?'带符号整数':source.endsWith('_q')?'带符号有理数':source.endsWith('_decimal')?'列表小数':'丘奇自然数',role:roles[index]})),
   basics:['数值的编码与运算不同：输入时构造λ数据；运行时由λ函数读取、比较和计算，不用JavaScript代算结果。',rational?'有理数外层是序对，分子本身是带符号整数，分母必须为正自然数。':decimal?'小数位数决定小数点位置，同一段数字在不同位数下代表不同数值。':'整数的符号与绝对值分开保存；减法不会在零处截断，因为结果可以改变符号。'],
   foundation:encodingText,principle:[entry.meaning,trace,'所有中间值由函数参数、序对或列表传递。查看本篇函数依赖树，可沿实际引用找到每个辅助函数的定义。'],overview:example.description,
   steps:[['辨认实际输入',roles.map((role,index)=>role+'='+args[index]).join('；')+'。后缀明确指定各参数的编码，别把精度或指数误编码成带符号数据。',name+' '+args.join(' ')],['入口函数读取什么',entry.meaning,entry.source],['追踪这次计算',trace,trace],['辅助函数各自负责什么',entries.filter(item=>item.name!==name).map(item=>item.name+'：'+item.meaning).join('\n'),entries.filter(item=>item.name!==name).map(item=>item.name+' = '+item.source).join('\n')],['读取输出数据',kind==='error'?'错误记录有单独标记，不伪装为0或普通数值。':kind==='bool'?'将两个不同标记交给结果，检查它实际选中哪个。':'按输出编码读取数值；不要把符号位、分子或精度误当成另一个操作参数。',example.expectedLabel]],
   walkthrough:trace,encodingText,parameterNote:'只传输入表里的实际参数；符号、默认零、进位和辅助定义由函数自己处理。qdecimal、dcut、dround的第一个参数是自然数位数。',
   boundaries:rational?['分母必须大于0；输入负分母会把负号移到分子，0分母直接拒绝。','qmake和运算结果会约分，零统一为正的0/1；输入的6/8仍可保留到运行时再约分。','除以0、求0的倒数或0的负次方会返回明确的除零错误。','qfloor、qceil、qtrunc方向不同；负指数使用带符号整数编码。','转小数必须指定有限的输出位数；非终止小数按位截断，有理数本身仍能保持精确。']:decimal?['小数运算直接读取数位列表，不把整个数先变成宿主语言浮点数。','截断向零；floor向负无穷，ceil向正无穷；round在半数处远离零。','请求保留位数为0也合法；位数不短于原精度时保留原精确值。','前导零和尾部零不改变比较结果，零的符号统一为正。','小数转到丘奇整数或有理数后，数值大小会影响计算量；很长的数可继续使用列表小数运算。']:['零的符号统一为正；整数后继、前驱都能跨过零。','idiv向零截断；imod与被除数同号，始终满足a=商×b+余数。','除数为0报告错误，不进入不会结束的除法迭代。','ipow的指数是丘奇自然数；需要负指数时使用有理数qpow。','阶乘只对非负整数定义，最大公约数和最小公倍数返回非负结果。'],
   exercise:'改变一个输入的符号或精度，先按本篇规则预测结果，再运行并检查中间状态。不要只比较最终表达式的写法。'};
 }
 const API={definitions,examples,lesson,reachable,value,program,encodeInteger,encodeRational,integerValue,rationalValue,formatRational,readError};root.LambdaNumeric=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
