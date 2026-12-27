(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js');
  // These are ordinary lambda definitions. JavaScript only assembles their
  // private bindings and sample arguments; all list/bit arithmetic is reduced.
  const definitions=[
    ['TRUE','λa.λb.a','真选择第一项。'],['FALSE','λa.λb.b','假选择第二项。'],['I','λx.x','恒等函数。'],
    ['NIL','λc.λn.n','丘奇空表。'],['CONS','λh.λt.λc.λn.c h (t c n)','丘奇列表头插。'],['PAIR','λa.λb.λk.k a b','用序对保存两个状态字段。'],
    ['SUCC','λn.λf.λx.f (n f x)','丘奇后继。'],['PRED','λn.λf.λx.n (λg.λh.h (g f)) (λu.x) (λu.u)','丘奇前驱，零保持零。'],
    ['ISZERO','λn.n (λx.FALSE) TRUE','判断丘奇自然数是否为零。'],['SUB','λa.λb.b PRED a','截断在零的自然数减法。'],
    ['same','λa.λb.ISZERO (SUB a b) (ISZERO (SUB b a)) FALSE','双向减法都为零才相等；比较丘奇自然数，不比较任意函数。'],
    ['REVERSE','λl.l (λh.λr.λa.r (CONS h a)) I NIL','以头插构造反向丘奇列表。'],
    ['nth','λl.λn.ISZERO n 0 (l (λh.λr.λk.ISZERO k h (r (PRED k))) (λk.0) (PRED n))','序号从1开始，计数减到零时返回当前元素；第0项、空表和越界返回0。'],
    ['nandrows','λl.λc.l (λh.λt.c ((nth h 1) ((nth h 2) FALSE TRUE) TRUE) t)','逐行取出两个布尔值，计算与非门，再以原顺序形成丘奇列表；保留列表的空表参数，不预先求值。'],
    ['indexof','λl.λv.l (λh.λr.same h v 1 (ISZERO r 0 (SUCC r))) 0','当前元素命中返回1；否则将后缀命中位置加一，后缀未命中仍返回0。'],
    ['last','λl.l (λh.λr.λd.r h) I 0','把当前元素作为后缀的默认值传递，最后保留最右元素；空表返回0。'],
    ['init','λl.l (λh.λp.p (λseen.λrest.PAIR TRUE (seen (CONS h rest) rest))) (PAIR FALSE NIL) FALSE','从右折叠（是否见过元素，输出表）；只丢弃第一次遇到的元素，也就是末项。'],
    ['take','λl.λn.l (λh.λr.λk.ISZERO k NIL (CONS h (r (PRED k)))) (λk.NIL) n','剩余数量为零就停止，否则保留首项并递减数量。'],
    ['drop','λl.λn.λc.λz.l (λh.λr.λk.ISZERO k (c h (r 0)) (r (PRED k))) (λk.z) n','前n项仅递减计数；降到零后重建剩余列表，一次遍历而非反复取尾。'],
    ['contains','λl.λv.l (λh.λr.same h v TRUE r) FALSE','任何一项命中就返回真，没有命中返回假。'],
    ['positions','λl.λv.l (λh.λr.λi.same h v (CONS i (r (SUCC i))) (r (SUCC i))) (λi.NIL) 1','从1传递当前序号，命中时把序号加入结果，保留所有重复位置。'],
    ['count','λl.λv.l (λh.λr.same h v (SUCC r) r) 0','每次命中使次数加一，否则保留后缀次数。'],
    ['snil','λc.λn.n','内部Scott空表；等待空表分支。'],['scons','λh.λt.λc.λn.c h t','Scott头插，尾部直接交给读取函数。'],
    ['toscott','λl.l scons snil','把丘奇折叠列表转成可逐项拆解的Scott列表。'],['Y','λf.(λx.f (x x)) (λx.f (x x))','不动点组合子，供逐项读取有限Scott列表。'],
    ['fromscott','Y (λr.λl.l (λh.λt.CONS h (r t)) NIL)','把内部Scott列表还原成丘奇列表。'],
    ['bitnot','λa.a FALSE TRUE','交换布尔位的两个分支，直接取反。'],['bitand','λa.λb.a b FALSE','两个布尔位都为真才输出真。'],
    ['bitor','λa.λb.a TRUE b','至少一位为真时输出真。'],['bitxor','λa.λb.a (bitnot b) b','两位不同输出真。'],
    ['bitnand','λa.λb.bitnot (bitand a b)','先与后非。'],['bitnor','λa.λb.bitnot (bitor a b)','先或后非。'],['bitxnor','λa.λb.bitnot (bitxor a b)','先异或后非。'],
    ['zipbits','Y (λr.λop.λa.λb.a (λh.λt.b (λj.λu.CONS (op h j) (r op t u)) (CONS (op h FALSE) (r op t snil))) (b (λj.λu.CONS (op FALSE j) (r op snil u)) NIL))','从低位逐位配对，短列表缺失位按false处理，结果宽度为两表较长者。'],
    ['notbits','λa.λc.λn.a (λh.λr.c (bitnot h) r) n','逐位取非，保留位宽。'],
    ...[['andbits','bitand'],['orbits','bitor'],['xorbits','bitxor'],['nandbits','bitnand'],['norbits','bitnor'],['xnorbits','bitxnor']].map(([name,op])=>[name,`λa.λb.REVERSE (zipbits ${op} (toscott (REVERSE a)) (toscott (REVERSE b)))`,'输入先反转以对齐最低位，逐位运算后反转回高位在前。']),
    ['addbit','λr.λh.λj.λt.λu.λcarry.(λv.CONS (bitxor v carry) (r t u (bitor (bitand h j) (bitand carry v)))) (bitxor h j)','全加器：和位为h异或j异或进位；新进位为(h与j)或(旧进位与(h异或j))。'],
    ['addbitsstep','Y (λr.λa.λb.λcarry.a (λh.λt.b (λj.λu.addbit r h j t u carry) (addbit r h FALSE t snil carry)) (b (λj.λu.addbit r FALSE j snil u carry) (carry (CONS TRUE NIL) NIL)))','逐个低位运行布尔全加器；两表都读完后，进位为真便额外输出true。'],
    ['addbits','λa.λb.REVERSE (addbitsstep (toscott (REVERSE a)) (toscott (REVERSE b)) FALSE)','任意有限位宽的布尔位二进制加法，初始进位false已封装，最高位溢出保留。'],
    ['frombits','λl.l (λh.λr.λa.r (h SUCC I (a SUCC (a SUCC 0)))) I 0','显式转换为丘奇数：旧值×2，再由布尔位选择加一或保持。'],
    ['incbits','Y (λr.λa.a (λh.λt.h (scons FALSE (r t)) (scons TRUE t)) (scons TRUE snil))','内部低位在前：false改true即停止，true改false继续进位。'],
    ['tobits','λn.ISZERO n (CONS FALSE NIL) (REVERSE (fromscott (n incbits snil)))','显式将丘奇输入转成布尔位列表；零表示为[false]。']
  ].map(([name,source,meaning])=>({name,source,meaning}));
  const registry=new Map(definitions.map(entry=>[entry.name,{...entry,term:C.parse(entry.source)}]));
  function reachable(name){const seen=new Set(),out=[];function visit(key){if(seen.has(key)||!registry.has(key))return;seen.add(key);const entry=registry.get(key);for(const dep of C.freeVars(entry.term))visit(dep);out.push(entry);}visit(name);return out;}
  const expanded=new Map();
  function program(name,args=[]){
    for(const entry of reachable(name)){if(expanded.has(entry.name))continue;let term=entry.term;for(const dependency of C.freeVars(term))if(expanded.has(dependency))term=C.substitute(term,dependency,expanded.get(dependency));expanded.set(entry.name,term);}
    if(!expanded.has(name))throw new C.LambdaError('未知列表操作。');
    return '('+C.format(expanded.get(name))+')'+(args.length?' '+args.map(arg=>name==='tobits'?'('+C.format(C.parse(arg))+')':arg).join(' '):'');
  }
  const specs=[
    ['第n项','nth',['[4,7,2]','2'],['原列表','从1开始的序号'],'7','计数依次为1、0，读到第二项7。','nth [4,7,2] 2 → 7\nnth [4,7,2] 0 → 0\nnth [4,7,2] 4 → 0'],
    ['查找位置','indexof',['[4,7,2,7]','7'],['丘奇自然数列表','待查找的丘奇自然数'],'2','从左到右第一次命中的位置是2。','indexof [4,7,2,7] 7 → 2\nindexof [4,7,2,7] 9 → 0'],
    ['末项','last',['[4,7,2]'],['原列表'],'2','当前元素依次作为后缀的默认值传递，最右边的2成为最终结果。','last [4,7,2] → 2\nlast [] → 0'],
    ['去掉末项','init',['[4,7,2]'],['原列表'],'[4,7]','从右边遇到的第一项2被丢弃，之后依次保留7、4。','(假,[]) → (真,[]) → (真,[7]) → (真,[4,7])\ninit [4,7,2] → [4,7]'],
    ['取前n项','take',['[4,7,2]','2'],['原列表','要保留的项数'],'[4,7]','每保留一项数量减一，数量到零后停止。','take [4,7,2] 2 → [4,7]\ntake [4,7,2] 0 → []'],
    ['跳过前n项','drop',['[4,7,2]','2'],['原列表','要跳过的项数'],'[2]','前两项只消耗计数，之后按原顺序构造结果。','drop [4,7,2] 2 → [2]\ndrop [4,7,2] 9 → []'],
    ['是否包含','contains',['[4,7,2]','7'],['丘奇自然数列表','待查找的丘奇自然数'],'λa.λb.a','遇到7时直接选择真，不要求继续判断后缀。','contains [4,7,2] 7 → TRUE\ncontains [] 7 → FALSE'],
    ['全部位置','positions',['[4,7,2,7]','7'],['丘奇自然数列表','待查找的丘奇自然数'],'[2,4]','下标从1开始递增，两次命中对应位置2、4。','positions [4,7,2,7] 7 → [2,4]\npositions [4,7,2] 9 → []'],
    ['出现次数','count',['[4,7,2,7]','7'],['丘奇自然数列表','待统计的丘奇自然数'],'2','每次命中累计次数加一；不是把元素值相加。','count [4,7,2,7] 7 → 2\ncount [] 7 → 0'],
    ['多位非门','notbits',['[1,0,1]'],['二进制数位列表'],'[0,1,0]','每一位取反，三位输入仍然输出三位。','notbits [1,0,1] → [0,1,0]'],
    ['多位与门','andbits',['[1,0,1]','[1,1]'],['第一个二进制列表','第二个二进制列表'],'[0,0,1]','低位对齐，101与011逐位与，得到001。','andbits [1,0,1] [1,1] → [0,0,1]'],
    ['多位或门','orbits',['[1,0,1]','[1,1]'],['第一个二进制列表','第二个二进制列表'],'[1,1,1]','低位对齐后，101或011得到111。','orbits [1,0,1] [1,1] → [1,1,1]'],
    ['多位异或门','xorbits',['[1,0,1]','[1,1]'],['第一个二进制列表','第二个二进制列表'],'[1,1,0]','相同位输出0，不同位输出1；101异或011得到110。','xorbits [1,0,1] [1,1] → [1,1,0]'],
    ['多位与非门','nandbits',['[1,0,1]','[1,1]'],['第一个二进制列表','第二个二进制列表'],'[1,1,0]','先补零对齐再逐位与非，宽度取较长输入的三位。','nandbits [1,0,1] [1,1] → [1,1,0]'],
    ['多位或非门','norbits',['[1,0,1]','[1,1]'],['第一个二进制列表','第二个二进制列表'],'[0,0,0]','101或011为111，逐位取非得到000。','norbits [1,0,1] [1,1] → [0,0,0]'],
    ['多位同或门','xnorbits',['[1,0,1]','[1,1]'],['第一个二进制列表','第二个二进制列表'],'[0,0,1]','相同位输出1，不同位输出0。','xnorbits [1,0,1] [1,1] → [0,0,1]'],
    ['多位加法器','addbits',['[1,1,1]','[1]'],['第一个无符号二进制列表','第二个无符号二进制列表'],'[1,0,0,0]','从最低位开始串联全加器：每一位把进位送到下一位，7+1保留最高进位得到8。','低位到高位：(1,1,0) → (和0,进位1)\n(1,0,1) → (和0,进位1)\n(1,0,1) → (和0,进位1)\n余下进位1 → [1,0,0,0]'],
    ['丘奇数转二进制','tobits',['13'],['丘奇自然数'],'[1,1,0,1]','丘奇数13迭代二进制加一13次，内部使用低位在前的Scott列表，最后反转输出。','0 → [0]\n1 → [1]\n2 → [1,0]\n13 → [1,1,0,1]'],
    ['二进制转丘奇数','frombits',['[1,1,0,1]'],['二进制数位列表'],'13','按高位到低位累计，旧值乘2再加当前位。','0 → 0×2+1=1 → 1×2+1=3\n→ 3×2+0=6 → 6×2+1=13']
  ];
  const extraCases=[
    ['首项为零仍是有效元素','nth',['[0,7,2]','1'],'0','先确定序号，再读取元素。有效元素0与越界的默认0数值相同。'],
    ['读取末尾位置','nth',['[4,7,2]','3'],'2','序号从1开始，第三项位于列表末尾。'],
    ['序号零边界','nth',['[4,7,2]','0'],'0','第0项不对应实际元素，使用定义内部的默认值。'],
    ['序号越界边界','nth',['[4,7,2]','4'],'0','序号超过长度时保留默认值，不补造元素。'],
    ['读取嵌套列表','nth',['[[1,2],[3]]','1'],'[1,2]','取项保留元素原来的类型；这里返回整张子列表。'],
    ['第一次命中零','indexof',['[0,7,0,7]','0'],'1','从左向右遇到的第一个0位于第1项。'],
    ['查找不存在的元素','indexof',['[2,4,6]','3'],'0','读完整张表仍未命中，返回未找到标记0。'],
    ['所有零的位置','positions',['[0,7,0,0]','0'],'[1,3,4]','每次命中都保留当前位置，输出次序不变。'],
    ['没有命中位置','positions',['[2,4,6]','3'],'[]','没有命中时返回空表，而不是含0的表。'],
    ['重复元素计数','count',['[2,2,3,2]','2'],'3','只增加命中次数，不把元素的数值相加。'],
    ['空表成员判断','contains',['[]','0'],'λa.λb.b','空表没有任何元素，包括数值0。'],
    ['末项本身为零','last',['[4,7,0]'],'0','最后一项就是0，仍是正常读取。'],
    ['去掉单元素表的末项','init',['[4]'],'[]','删除唯一的元素后得到空表。'],
    ['空表去末项','init',['[]'],'[]','空表保持为空表。'],
    ['取前零项','take',['[1,2,3]','0'],'[]','需要的数量是0，所以不输出任何元素。'],
    ['取项数超过长度','take',['[1,2,3]','5'],'[1,2,3]','最多保留已有元素，不补0。'],
    ['跳过零项','drop',['[1,2,3]','0'],'[1,2,3]','不跳过任何元素，保留原表。'],
    ['跳过数量超过长度','drop',['[1,2,3]','5'],'[]','所有元素都被跳过，结果为空表。'],
    ['列表中保存函数','nth',['[(λx.x),7]','1'],'λx.x','读取的是函数本身，没有给它补参数或自动调用。'],
    ['保留函数元素的前缀','take',['[(λx.x),7,2]','2'],'[λx.x,7]','截取列表只改变结构，函数元素保持原样。'],
    ['逐位取非与前导零','notbits',['[0,0,1]'],'[1,1,0]','对每一位取非，保留原来的三位宽度。'],
    ['不同位宽的与运算','andbits',['[1,0,1]','[1,1]'],'[0,0,1]','从最低位对齐，较短输入左侧补0。'],
    ['前导零参与或运算','orbits',['[0,0,1]','[1,0]'],'[0,1,1]','输入按高位在前排列，保留较大的位宽。'],
    ['逐位异或比较','xorbits',['[1,1,0]','[1,0,1]'],'[0,1,1]','相同位为0，不同位为1。'],
    ['不同位宽的与非','nandbits',['[1,1]','[1,0,1]'],'[1,1,0]','先补零对齐做与，再逐位取非。'],
    ['或非的全零结果','norbits',['[0,1]','[1,0]'],'[0,0]','两位宽输入做或非，结果仍有两位。'],
    ['同或与位宽','xnorbits',['[1,0]','[1]'],'[0,0]','10与01逐位比较，两个位置都不同。'],
    ['空表参与与运算','andbits',['[]','[1,0,1]'],'[0,0,0]','空表按没有有效位处理，短输入的缺位按0对齐。'],
    ['空表参与或运算','orbits',['[]','[1,0]'],'[1,0]','补齐缺位后，结果保留另一个输入。'],
    ['两张空表异或','xorbits',['[]','[]'],'[]','没有任何有效位置，所以仍返回空表。'],
    ['连续进位','addbits',['[1,1,1,1]','[1]'],'[1,0,0,0,0]','进位穿过四个1，最高位的进位必须保留。'],
    ['前导零加法','addbits',['[0,0,1]','[1]'],'[0,1,0]','保留已有位宽，低位1加1产生进位。'],
    ['空表加二进制数','addbits',['[]','[1,0]'],'[1,0]','空表作为0，结果保留另一张表的位。'],
    ['两张空表相加','addbits',['[]','[]'],'[]','没有输入位也没有进位，返回空表。'],
    ['空表转自然数','frombits',['[]'],'0','初始累积值为0，空表不改变它。'],
    ['带前导零的二进制','frombits',['[0,0,1,0,1]'],'5','从左到右累积，前导零不改变数值。'],
    ['自然数零的二进制','tobits',['0'],'[0]','自然数0使用单独的一位0表示。'],
    ['自然数一的二进制','tobits',['1'],'[1]','一次二进制加一得到单独的一位1。'],
    ['二的幂转二进制','tobits',['16'],'[1,0,0,0,0]','连续进位后得到一个1和四个0。'],
    ['单个二进制位取非','notbits',['[1]'],'[0]','单个位的取非不改变位宽。']
  ];
  for(const [title,name,args,expected,description] of extraCases){const original=specs.find(item=>item[1]===name);specs.push([title,name,args,original[3],expected,description,name+' '+args.join(' ')+' → '+expected]);}
  const listNames=new Set(['nth','indexof','last','init','take','drop','contains','positions','count','nandrows']);
  const booleanBits=source=>source.replace(/\b[01]\b/g,bit=>bit==='1'?'(λa.λb.a)':'(λa.λb.b)');
  for(const spec of specs)if(!listNames.has(spec[1])){
    spec[2]=spec[2].map(arg=>arg.startsWith('[')?booleanBits(arg):arg);
    if(spec[4].startsWith('['))spec[4]=booleanBits(spec[4]);
    spec[6]=spec[6].replace(/\[[01,\s]*\]/g,list=>list.replace(/1/g,'true').replace(/0/g,'false'));
  }
  const yes='(λa.λb.a)',no='(λa.λb.b)';
  specs.push(['二维布尔表 · 与非真值表','nandrows',[`[[${no},${no}],[${yes},${no}],[${no},${yes}],[${yes},${yes}]]`],['每行含两个布尔值的丘奇列表'],`[${yes},${yes},${yes},${no}]`,'用列表遍历、nth和布尔选择器连接四组输入，只有两个输入都为真时输出假。','每行读取第1、2项 → 对第二项取反 → 由第一项选择取反结果或真 → 组成输出表。']);
  const examples=specs.map(([title,name,args,roles,expected,description,walkthrough])=>({name:(listNames.has(name)?'丘奇列表 · ':'二进制列表 · ')+title+' · '+name,category:listNames.has(name)?'丘奇列表':'二进制列表',encoding:name==='nandrows'?'bool':listNames.has(name)||name==='frombits'?'church':'binary',listOperation:{name,args,roles,title,walkthrough},term:program(name,args),expected:C.format(C.parse(expected)),expectedLabel:name==='nandrows'?'布尔输出 [真，真，真，假]':!listNames.has(name)&&expected.startsWith('[')?(root.LambdaDigitNumbers||require('./digit-numbers.js')).describe(C.parse(expected),'binary'):expected.startsWith('[')?'丘奇列表 '+expected.replaceAll(',',', '):undefined,description,parameters:roles.map((role,index)=>role+' '+args[index])}));
  function lesson(example){
    const {name,args,roles,title,walkthrough}=example.listOperation,entries=reachable(name),entry=registry.get(name),isBinary=!listNames.has(name),search=['indexof','contains','positions','count'].includes(name),compact=name+' '+args.map(arg=>name==='tobits'?arg+'_church':arg).join(' ');
    if(name==='nandrows')return {core:name+' = '+entry.source,symbols:entries.map(({name,source,meaning})=>({name,source,meaning})),libraryEntries:[name],compact,
      inputs:[{name:'l',value:args[0],encoding:'丘奇列表中的布尔二元组列表',role:roles[0]}],
      basics:['丘奇布尔把两个候选结果当参数：真选第一个，假选第二个。','外层列表的每个元素仍是一张列表；nth row 1 与 nth row 2 分别读取两个布尔输入。'],
      foundation:'true = λa.λb.a\nfalse = λa.λb.b\n一行：[a,b]\n整个输入：[[false,false],[true,false],[false,true],[true,true]]',
      principle:['每一行先读取a和b。表达式 b false true 对b取反；a (b false true) true 在a为真时选非b，否则直接选真。','外层列表执行右折叠，把每行的结果接到已处理的尾表前；因此输出顺序与输入行顺序相同。','函数只绑定l和c，留下的列表空表参数仍由原丘奇列表接收，不会漏掉结果列表的最后一个参数。'],
      overview:example.description,steps:[['读取一行','通过nth读取两个位置，不把这行本身当作布尔值。','a = nth row 1\nb = nth row 2'],['对第二项取反','把假和真按这个顺序交给b，交换它原先的选择。','b false true'],['计算与非','由a决定返回非b还是真；两项都为真时才返回假。','a (b false true) true'],['构造结果列表','c接收这一行的结果和尾表t；整个过程保持各行原来的次序。','λh.λt.c ((nth h 1) ((nth h 2) false true) true) t'],['核对四组输入','假假、真假、假真、真真依次输出真、真、真、假。','[true,true,true,false]']],
      walkthrough,encodingText:'所有逻辑位都使用丘奇布尔；外层和每一行都是丘奇列表，不把布尔真误写成丘奇数1。',parameterNote:'只输入整张二维列表，函数自己逐行读取；不额外传入行数或默认结果。',boundaries:['外层空表返回空表。','每行应包含两个丘奇布尔；多余元素不参与当前这次与非。','nth缺项时的默认0与false同形，所以不应靠缺少元素来构造合法布尔行。','输出只包含布尔结果，行数与输入相同；不会把行展平成一张数字列表。'],exercise:'修改输入行的顺序，再把结果函数换成与、或或异或，核对相应的真值表。'};
    return {core:name+' = '+entry.source,symbols:entries.map(({name,source,meaning})=>({name,source,meaning})),libraryEntries:[name],compact,
      inputs:args.map((value,index)=>({name:isBinary?(name==='tobits'?'n':index?'b':'a'):index?(search?'v':'n'):'l',value,encoding:value.startsWith('[')?(isBinary?'二进制布尔列表':'丘奇列表'):'丘奇自然数',role:roles[index]})),
      basics:['丘奇列表以 λc.λn.c 第一项 (c 第二项 (... n)) 保存元素，传入组合函数和空表结果后执行右折叠。','丘奇自然数决定重复次数；序对和布尔选择器在普通λ表达式内保存状态与选择分支。'],
      foundation:isBinary?'二进制数位直接使用布尔值：true = λa.λb.a，false = λa.λb.b。\n101₂ = [true,false,true] = λc.λn.c (λa.λb.a) (c (λa.λb.b) (c (λa.λb.a) n))\n高位在前：101₂ = 1×4+0×2+1 = 5':'[4,7,2] = λc.λn.c 4 (c 7 (c 2 n))\n序号从1开始：第一项4，第二项7，第三项2',
      principle:[entry.meaning,example.description],overview:title+'：'+example.description,
      steps:[['先看调用与结果',example.description,compact+'\n→ '+C.format(C.parse(example.expected))],['入口的完整定义','只传上表列出的实际数据，固定初值和辅助操作在内部。',name+' = '+entry.source],['辅助函数如何配合','下列每个名称都有完整定义，加入入口时会按依赖封装。',entries.filter(item=>item.name!==name).map(item=>item.name+' = '+item.source).join('\n')],['追踪实际数据',entry.meaning,walkthrough],['检查边界','把输入改为空表、零或更长的列表，仍使用相同的函数定义。',isBinary?'frombits [] → 0\ntobits 0 → [false]\naddbits [true,true,true] [true] → [true,false,false,false]':search?'indexof [] 7 → 0\npositions [] 7 → []\ncount [] 7 → 0':'nth [] 1 → 0\nlast [] → 0\ninit [] → []\ntake [] 2 → []\ndrop [] 2 → []']],
      walkthrough,encodingText:isBinary?'高位在前的布尔位列表：1对应true，0对应false。13_binary直接生成[true,true,false,true]；手写列表可用[(λa.λb.a),(λa.λb.b)]。frombits才显式转成丘奇数，tobits接收丘奇输入。':'列表中的数字使用丘奇自然数；取项、截取与去末项也可保留函数或嵌套列表等λ元素。',
      parameterNote:'只传实际列表、序号或查找值；所有辅助函数与固定初值一起封装进主入口。',
      boundaries:isBinary?['只接受布尔位列表；true表示1，false表示0。位运算直接选择分支，不把布尔真当作丘奇数1。','双输入逻辑门和加法从最低位对齐，较短输入左侧补0；逻辑门保留较长输入的位宽，非门保留原位宽。','加法保留最终进位；两个空表相加返回空表，作为数值等于零。tobits 0统一返回[false]，frombits []返回0。','tobits通过丘奇迭代加一计算，迭代次数等于输入自然数；大数需要更多归约时间。没有固定机器整数位宽或自动截断。','含递归的位运算建议使用从左到右正规序；应用序展开不动点组合子可能无法终止。']:[
        '第n项和查找位置均从1开始；第0项没有对应元素。nth、last在空表或越界时返回固定默认值0，所以不能仅凭结果0区分缺项与实际元素0。',
        'indexof返回第一次出现的位置，找不到返回0；positions返回全部位置，找不到返回空表。contains和count分别返回布尔值与出现次数。',
        '按值查找和计数比较的是丘奇自然数，不声称能判断任意两个λ函数是否等价。',
        'init空表或单元素表返回空表；take数量超过长度返回原表，drop数量超过长度返回空表，数量0分别返回空表、原表。'],
      exercise:isBinary?'修改两张表的位宽并测试进位；对n先执行tobits，再把结果传给frombits，应还原同一个丘奇数。':'修改列表，加入重复值0；分别核对首项、末项、所有命中位置以及空表行为。'};
  }
  // Empty Church lists, false and zero have identical normal forms.
  // Classify only saturated applications of known list-returning functions.
  function resultEncoding(term){
    if(term?.type!=='app')return null;
    const candidates=[
      ['nandrows',1,'bool'],
      ['init',1,'list'],['positions',2,'list'],['take',2,'list'],['drop',2,'list'],
      ['notbits',1,'binary'],['andbits',2,'binary'],['orbits',2,'binary'],
      ['xorbits',2,'binary'],['nandbits',2,'binary'],['norbits',2,'binary'],
      ['xnorbits',2,'binary'],['addbits',2,'binary']
    ];
    for(const [name,arity,encoding] of candidates){
      let head=term;
      for(let i=0;i<arity&&head;i++)head=head.type==='app'?head.fn:null;
      if(head?.type!=='abs')continue;
      if(!expanded.has(name))program(name);
      if(C.equal(head,expanded.get(name)))return encoding;
    }
    return null;
  }
  const API={definitions,examples,program,lesson,reachable,resultEncoding};root.LambdaListOperations=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
