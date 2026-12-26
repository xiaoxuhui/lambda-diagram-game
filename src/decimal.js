(function(root){
 'use strict';
 const C=root.LambdaCore||require('./core.js');
 // Decimal arithmetic is performed by these Lambda programs on decimal digits.
 const definitions=[
  ['t','λx y.x'],['f','λx y.y'],['i','λx.x'],['not','λp.p f t'],['and','λp q.p q f'],['or','λp q.p t q'],['xor','λp q.p (not q) q'],
  ['pair','λa b k.k a b'],['fst','λp.p t'],['snd','λp.p f'],['nil','λc n.n'],['cons','λh r c n.c h r'],['head','λa.a (λh r.h) 0'],['tail','λa.a (λh r.r) nil'],['empty','λa.a (λh r.f) t'],
  ['add','λm n g x.m g (n g x)'],['mul','λm n g.m (n g)'],['succ','λn g x.g (n g x)'],['pred','λn g x.n (λa b.b (a g)) (λu.x) (λu.u)'],['sub','λm n.n pred m'],['zero','λn.n (λx.f) t'],['lt','λa b.not (zero (sub b a))'],['eq','λa b.and (zero (sub a b)) (zero (sub b a))'],
  ['y','λg.(λx.g (x x)) (λx.g (x x))'],
  ['trim','y (λr a.a (λh xs.(λys.and (zero h) (empty ys) nil (cons h ys)) (r xs)) nil)'],
  ['reverse','λa.(y (λr xs acc.xs (λh rest.r rest (cons h acc)) acc)) a nil'],
  ['pad','λa n.n (cons 0) a'],
  ['cmp','y (λr a b.a (λh xs.b (λz zs.(λv.zero v (lt h z 1 (lt z h 2 0)) v) (r xs zs)) 2) (b (λz zs.1) 0))'],
  ['plus','y (λr a b carry.and (empty a) (empty b) (zero carry nil (cons carry nil)) ((λv.lt v 10 (cons v (r (tail a) (tail b) 0)) (cons (sub v 10) (r (tail a) (tail b) 1))) (add (add (head a) (head b)) carry)))'],
  ['minus','y (λr a b carry.a (λh xs.(λv.lt h v (cons (sub (add h 10) v) (r xs (tail b) 1)) (cons (sub h v) (r xs (tail b) 0))) (add (head b) carry)) nil)'],
  ['table','cons 0 (cons 1 (cons 2 (cons 3 (cons 4 (cons 5 (cons 6 (cons 7 (cons 8 (cons 9 nil)))))))))'],
  ['forceDigit','λn k.n tail table (λh r.k h) (k 0)'],
  ['forceList','y (λr xs k.xs (λh rest.forceDigit h (λv.r rest (λzs.k (cons v zs)))) (k nil))'],
  ['split','y (λr n.lt n 10 (pair 0 n) (r (sub n 10) (λq rem.pair (succ q) rem)))'],
  ['timesdigit','y (λr a b carry.a (λh xs.split (add (mul h b) carry) (λq rem.cons rem (r xs b q))) (zero carry nil (cons carry nil)))'],
  ['times','y (λr a b.b (λh xs.plus (timesdigit a h 0) (cons 0 (r a xs)) 0) nil)'],
  ['divstep','y (λr a b.eq (cmp a b) 1 (pair 0 a) (forceList (trim (minus a b 0)) (λnext.r next b (λq rem.pair (succ q) rem))))'],
  ['longdiv','y (λr xs b q rem.xs (λh rest.divstep (trim (cons h rem)) b (λdigit remainder.forceDigit digit (λd.forceList remainder (λrr.r rest b (cons d q) rr)))) (pair (trim q) rem))'],
  ['sign','λv.v (λtag s d p e.s)'],['digits','λv.v (λtag s d p e.d)'],['scale','λv.v (λtag s d p e.p)'],['approx','λv.v (λtag s d p e.e)'],
  ['make','λs ds p e.(λd.λk.k i (and s (not (empty d))) d p e) (trim ds)'],
  ['compose','λf g x.f (g x)'],
  ['maxScale','λa b.lt a b b a'],
  ['alignAt','λa b p k.k (pad (digits a) (sub p (scale a))) (pad (digits b) (sub p (scale b))) p'],
  ['align','λa b.compose (alignAt a b) (maxScale (scale a)) (scale b)'],
  ['negate','λa.make (not (sign a)) (digits a) (scale a) (approx a)'],
  ['sumAligned',`λsa sb e x z p.
    (λemit.xor sa sb
      (eq (cmp x z) 1 (emit sb (minus z x 0)) (emit sa (minus x z 0)))
      (emit sa (plus x z 0)))
    (λs ds.make s ds p e)`],
  ['dadd','λa b.align a b (sumAligned (sign a) (sign b) (or (approx a) (approx b)))'],
  ['dsub','λa b.dadd a (negate b)'],
  ['dmul','λa b.make (xor (sign a) (sign b)) (times (digits a) (digits b)) (add (scale a) (scale b)) (or (approx a) (approx b))'],
  ['error','λk.k (λa b c.a) 0'],
  ['ddiv','λprecision a b.empty (digits b) error (align a b (λx z p.longdiv (reverse (pad x precision)) z nil nil (λq rem.make (xor (sign a) (sign b)) q precision (or (or (approx a) (approx b)) (not (empty rem))))))']
 ];
 // Public unary operations act on the three-field record itself. The digit
 // list and decimal-place value pass through unchanged, including written zeros.
 const directUnary={
  NEG:'λa.a (λs.λd.λp.λk.k ((d (λn.λr.n (λx.λu.λv.v) r) (λu.λv.u)) (λu.λv.u) (s (λu.λv.v) (λu.λv.u))) d p)',
  ABS:'λa.a (λs.λd.λp.λk.k (λu.λv.u) d p)'
 };
 const nativeBodies={
  ADD:'λa b.alignplaces a b (λsa sb x z p.samesign sa sb (makedecimal sa (adddigits x z) p) (ledigits z x (makedecimal sa (subdigits x z) p) (makedecimal sb (subdigits z x) p)))',
  SUB:'λa b.sumdecimal a (flipdecimal b)',
  MUL:'λa b.a (λsa x pa.b (λsb z pb.makedecimal (samesign sa sb) (timesdigits x z) (add pa pb)))',
  DIV:'λa b.alignplaces a b (λsa sb x z p.(λden.listempty den error (makedecimal (samesign sa sb) (quotdigits (appenddigits x (requested (node 0) nil)) den) requested)) (trimdigits z))',
  POW:'λa n.n (productdecimal a) (λk.k t (node 1 nil) 0)',
  SHL:'λa.a (λs ds p.makedecimal s (adddigits (trimdigits ds) (trimdigits ds)) p)',
  SHR:'λa.a (λs ds p.makedecimal s (digitproduct (trimdigits ds) 5) (succ p))'
 };
 const cache=new Map();
 const precisionOperations=new Set(['DIV','SQRT','SIN','COS','TAN','SINH','COSH','TANH']);
 function genericProgram(operation,internal=false){
  if(!operations.has(operation))throw new C.LambdaError('未知小数运算。');
  const key=operation+(internal?':internal':':public');if(cache.has(key))return cache.get(key);
  if(!internal&&directUnary[operation]){const term=C.parse(directUnary[operation]);cache.set(key,term);return term;}
  const native=!internal&&Object.hasOwn(nativeBodies,operation);
  let body=native?nativeBodies[operation]:operation==='DIV'?'ddiv requested':`d${operation.toLowerCase()}`;
  if(!internal&&!native){
   if(['ADD','SUB','MUL','DIV'].includes(operation))body=`λa b.toexternal ((${body}) (fromexternal a) (fromexternal b))`;
   else if(operation==='POW')body=`λa n.toexternal ((${body}) (fromexternal a) n)`;
   else body=`λa.toexternal ((${body}) (fromexternal a))`;
  }
  const needed=new Set(C.freeVars(C.parse(body,Infinity)));
  for(let j=bindings.length-1;j>=0;j--){const d=bindings[j];if(!needed.has(d.name))continue;body=`(λ${d.name}.${body}) (${d.source})`;needed.delete(d.name);for(const name of d.free)needed.add(name);}
  const parameterized=precisionOperations.has(operation);if(parameterized)needed.delete('requested');
  if(needed.size)throw new Error('Unbound decimal program: '+[...needed]);
  let term=C.parse(body,Infinity);if(parameterized)term=C.L('requested',term);cache.set(key,term);return term;
 }
 function program(operation,precision=6,internal=false){
  if(!Number.isSafeInteger(precision)||precision<0)throw new C.LambdaError('输出小数位数需为非负整数。');
  const term=genericProgram(operation,internal);return precisionOperations.has(operation)?C.A(term,C.parse(String(precision))):term;
 }
 const digitTerms=Array.from({length:10},(_,n)=>C.parse(String(n))),nil=C.parse('λc n.n'),identity=C.parse('λx.x'),truth=C.parse('λx y.x'),falsity=C.parse('λx y.y');
 function encodeInternal(text){
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(String(text));if(!match)throw new C.LambdaError('请填写整数或小数，例如 -12.375。');
  let fraction=(match[3]||'').replace(/0+$/,''),raw=(match[2]+fraction).replace(/^0+/,'');
  let list=nil;for(const digit of raw)list=C.L('c',C.L('n',C.A(C.A(C.V('c'),digitTerms[Number(digit)]),list)));
  const sign=raw&&match[1]?truth:falsity,scale=C.parse(String(fraction.length));
  return C.L('k',[identity,sign,list,scale,falsity].reduce((a,b)=>C.A(a,b),C.V('k')));
 }
 function encodeLiteral(text){
  const match=/^(-?)(\d+)(?:\.(\d+))?$/.exec(String(text));if(!match)throw new C.LambdaError('请填写整数或小数，例如 -12.375。');
  const integer=match[2].replace(/^0+(?=\d)/,''),fraction=(match[3]||'').replace(/0+$/,''),raw=integer+fraction;
  const positive=match[1]&&/[1-9]/.test(raw)?falsity:truth;
  return C.L('k',[positive,C.churchList([...raw].map(digit=>digitTerms[Number(digit)])),C.parse(String(fraction.length))].reduce((a,b)=>C.A(a,b),C.V('k')));
 }
 const isVar=(t,name)=>t?.type==='var'&&t.name===name;
 function nat(t){const n=C.churchNumber(t);return n!==null?n:t?.type==='abs'&&t.body.type==='abs'&&C.equal(t,digitTerms[0])?0:null;}
 function read(term,{legacyOnly=false,digitsOrder='forward'}={}){
  if(term?.type!=='abs')return null;const args=[];let body=term.body;
  while(body.type==='app'){args.unshift(body.arg);body=body.fn;}
  if(!isVar(body,term.param))return null;
  if(args.length===2&&C.equal(args[0],C.parse('λa b c.a'))){
   const error=['除数不能为0','实数平方根要求输入非负','双曲示例的输入范围是 −1 到 1','三角示例的角度范围是 −1000 到 1000 弧度'][nat(args[1])];
   if(error)return {error};
  }
  if(args.length===3&&!legacyOnly){
   const positive=C.equal(args[0],truth),negative=C.equal(args[0],falsity),places=nat(args[2]);
   if((!positive&&!negative)||places===null)return null;
   const list=args[1];if(list.type!=='abs'||list.body.type!=='abs'||list.param===list.body.param)return null;
   const digits=[];let current=list.body.body;
   while(!isVar(current,list.body.param)){
    if(current.type!=='app'||current.fn.type!=='app'||!isVar(current.fn.fn,list.param))return null;
    const digit=nat(current.fn.arg);if(digit===null||digit>9)return null;digits.push(digit);current=current.arg;
   }
   return {negative:negative&&digits.some(digit=>digit!==0),digits:digitsOrder==='reverse'?digits:digits.reverse(),places,approximate:false};
  }
  if(args.length!==5||!C.equal(args[0],identity))return null;
  const negative=C.equal(args[1],truth),positive=C.equal(args[1],falsity),approximate=C.equal(args[4],truth),exact=C.equal(args[4],falsity),places=nat(args[3]);
  if((!negative&&!positive)||(!approximate&&!exact)||places===null)return null;
  const digits=[];let list=args[2];
  while(true){
   if(list.type!=='abs'||list.body.type!=='abs'||list.param===list.body.param)return null;
   const c=list.param,n=list.body.param,b=list.body.body;if(isVar(b,n))break;
   if(b.type!=='app'||b.fn.type!=='app'||!isVar(b.fn.fn,c))return null;
   const digit=nat(b.fn.arg);if(digit===null||digit>9)return null;digits.push(digit);list=b.arg;
  }
  return {negative,digits,places,approximate};
 }
 function format(value){
  if(!value)return null;if(value.error)return value.error;
  let digits=[...value.digits].reverse().join('')||'0';digits=digits.padStart(value.places+1,'0');
  let text=value.places?digits.slice(0,-value.places)+'.'+digits.slice(-value.places):digits;
  text=text.replace(/^0+(?=\d)/,'').replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
  return (value.approximate?'≈ ':'')+(value.negative&&!/^0(?:\.0*)?$/.test(text)?'-':'')+text;
 }
 function expression(operation,args=[],precision=6){
  if(!Number.isSafeInteger(precision)||precision<0)throw new C.LambdaError('输出小数位数需为非负整数。');
  const explicit=args.some(arg=>/-?[0-9](?:_[^\s()]+)/.test(String(arg)));
  const places=explicit?`${precision}_church`:C.format(C.parse(String(precision)));
  return `(${C.format(genericProgram(operation))})`+(precisionOperations.has(operation)?` (${places})`:'')+args.map(arg=>` (${arg})`).join('');
 }
 const shiftExpressions=new WeakMap();
 function isShiftExpression(term){
  if(term?.type!=='app')return false;
  if(shiftExpressions.has(term))return shiftExpressions.get(term);
  const fn=term.fn;
  const shift=fn.type==='app'&&C.churchNumber(fn.fn)!==null?fn.arg:fn;
  const result=C.equal(shift,program('SHL'))||C.equal(shift,program('SHR'));
  shiftExpressions.set(term,result);
  return result;
 }
 // Fixed decimal coefficients and working precision are part of the Lambda algorithms.
 const literal=text=>`(${C.format(encodeInternal(text))})`;
 const series=(odd,alternating)=>{
  const initial=odd?'x':'one',factor=odd?'mul (mul 2 k) (succ (mul 2 k))':'mul (pred (mul 2 k)) (mul 2 k)';
  return `λx.work (dmul x x) (λz.(add requested 3)
    (λstate.state (λindex term total.empty (digits term) state ((λk.work (ddiv workplaces (dmul term z) (fromnat (${factor})))
      (λnext.(λvalue.work (dadd total value) (λsum.λemit.emit k value sum)) (${alternating?'negate next':'next'}))) (succ index))))
    (λemit.emit 0 ${initial} ${initial}) (λindex term total.total))`;
 };
 definitions.push(
  ['workplaces','add requested 6'],
  ['digitnext','y (λr ds.ds (λh rest.eq h 9 (cons 0 (r rest)) (cons (succ h) rest)) (cons 1 nil))'],
  ['fromnat','λn.make f (n digitnext nil) 0 f'],
  ['dneg','negate'],
  ['one',literal('1')],
  ['half',literal('0.5')],
  ['cut','λplaces a.(λcount.make (sign a) (count tail (digits a)) (sub (scale a) count) (approx a)) (sub (scale a) places)'],
  ['forceNat','λn k.n (λstep value.step (λf x.f (value f x))) k 0'],
  ['force','λa k.a (λtag s ds p e.s (λnext.next t) (λnext.next f) (λsg.forceList ds (λdigitsNorm.forceNat p (λplaces.e (k (λresult.result i sg digitsNorm places t)) (k (λresult.result i sg digitsNorm places f))))))'],
  ['dshl','λa.a (λtag s ds p e.make s (plus ds ds 0) p e)'],
  // Dividing a finite decimal by 2 multiplies its digits by 5 and adds one place.
  ['dshr','λa.a (λtag s ds p e.make s (timesdigit ds 5 0) (succ p) e)'],
  ['work','λa k.force a (λvalue.force (cut workplaces value) k)'],
  ['estimate','λa.(cut requested a) (λtag s ds p e.λk.k tag s ds p t)'],
  ['powerBy','y (λr a n acc.zero n acc (force (dmul a acc) (λnext.r a (pred n) next)))'],
  ['dpow','λa n.powerBy a n one'],
  ['dabs','λa.make f (digits a) (scale a) (approx a)'],
  ['domain','λk.k (λa b c.a) 1'],
  ['rangeError','λk.k (λa b c.a) 2'],
  ['angleError','λk.k (λa b c.a) 3'],
  ['nonnegativeLess','λa b.align a b (λx z p.eq (cmp x z) 1)'],
  ['dsqrt','λa.sign a domain (empty (digits a) a (estimate ((y (λr current.force (ddiv workplaces a current) (λratio.work (dmul half (dadd current ratio)) (λnext.empty (digits next) next (nonnegativeLess next current (r next) current))))) (nonnegativeLess a one one a))))'],
  ['sinSeries',series(true,true)],
  ['cosSeries',series(false,true)],
  ['sinhSeries',series(true,false)],
  ['coshSeries',series(false,false)],
  ['withinRange','λop x.nonnegativeLess one (dabs x) rangeError (op x)'],
  ['atanSmall',`λx.work (dmul x x) (λz.workplaces (λstate.state (λindex power total.empty (digits power) state ((λk.work (dmul power z)
    (λnext.work (ddiv workplaces next (fromnat (succ (mul 2 k))))
      (λpart.work (dsub total part) (λsum.λemit.emit k (negate next) sum)))) (succ index))))
    (λemit.emit 0 x x) (λindex power total.total))`],
  ['pi',`dsub (dmul ${literal('16')} (atanSmall ${literal('0.2')})) (dmul ${literal('4')} (atanSmall (ddiv workplaces one ${literal('239')})))`],
  ['halfPi',`ddiv workplaces pi ${literal('2')}`],
  ['quarterPi',`ddiv workplaces pi ${literal('4')}`],
  ['period',`dmul pi ${literal('2')}`],
  ['smallSin','λx.nonnegativeLess quarterPi x (cosSeries (dsub halfPi x)) (sinSeries x)'],
  ['halfWave','λx.nonnegativeLess halfPi x (smallSin (dsub pi x)) (smallSin x)'],
  ['fullWave','λx.nonnegativeLess pi x (negate (halfWave (dsub x pi))) (halfWave x)'],
  ['sinAngle',`λx.(λa.(λvalue.sign x (negate value) value)
    (nonnegativeLess a ${literal('0.75')} (sinSeries a)
      (nonnegativeLess a period (fullWave a)
        (force (ddiv 0 a period) (λturns.force (dmul turns period) (λcycles.fullWave (dsub a cycles))))))) (dabs x)`],
  ['cosAngle',`λx.nonnegativeLess (dabs x) ${literal('0.75')} (cosSeries x) (force (dadd x halfPi) sinAngle)`],
  ['withinAngle',`λop x.nonnegativeLess ${literal('1000')} (dabs x) angleError (op x)`],
  ['dsin','withinAngle (λx.estimate (sinAngle x))'],
  ['dcos','withinAngle (λx.estimate (cosAngle x))'],
  ['dsinh','withinRange (λx.estimate (sinhSeries x))'],
  ['dcosh','withinRange (λx.estimate (coshSeries x))'],
  ['dtan','withinAngle (λx.force (sinAngle x) (λs.force (cosAngle x) (λc.(λvalue.empty (digits value) error (estimate (ddiv workplaces s c))) (cut workplaces c))))'],
  ['dtanh','withinRange (λx.force (sinhSeries x) (λs.force (coshSeries x) (λc.estimate (ddiv workplaces s c))))']
 );
 definitions.push(
  ['churchdigits','λds c n.(y (λr xs.xs (λh rest.c h (r rest)) n)) ds'],
  ['forwarddigits',`λds p.
    (y (λwalk xs marks acc.xs
      (λh rest.walk rest (marks (λtail.tail) (λc n.n)) (cons h acc))
      ((y (λpad need zs.need (λtail.pad tail (cons 0 zs)) (churchdigits zs))) marks acc)))
    ds ((succ p) (λtail c n.c tail) (λc n.n)) nil`],
  ['fromexternal',`λa.a (λfirst second.(first t t i)
    ((first t f i) (λk.k first second) (λds p e.make second ds p e))
    (λp.make (not first) (reverse (second cons nil)) p f))`],
  ['toexternal',`λa.a (λtag value.(tag t f i)
    (λk.k tag value)
    (λds p e.λk.k (not value) (forwarddigits ds p) p))`]
 );
 // Native public arithmetic keeps Church digit lists and the positive-sign
 // convention throughout. Carries/borrows fold from the right; division reads
 // digits from the left. Small natural counters never encode a whole operand.
 definitions.push(
  ['node','λh r c n.c h (r c n)'],
  ['listempty','λds.ds (λh r.f) t'],['listhead','λds.ds (λh r.h) 0'],
  ['listtail','λds.ds (λh state.state (λwhole rest.pair (node h whole) whole)) (pair nil nil) f'],
  ['listlength','λds.ds (λh n.succ n) 0'],
  ['appenddigits','λa b c n.a c (b c n)'],
  ['leftpad','λn ds.n (node 0) ds'],
  ['trimdigits','λds.ds (λh next started.or started (not (zero h)) (node h (next t)) (next f)) (λstarted.nil) f'],
  ['maxplaces','λa b.lt a b b a'],
  ['canonicaldigit','λn emit.n (λs a b c d e f g h i j.s b c d e f g h i j a) (λa b c d e f g h i j.a) (emit 0) (emit 1) (emit 2) (emit 3) (emit 4) (emit 5) (emit 6) (emit 7) (emit 8) (emit 9)'],
  ['forcedigits','λds emit.ds (λh rest k.rest (λtail.k (node h tail))) (λk.k nil) emit'],
  ['zipdigits','λa b.(λwidth.forcedigits (leftpad (sub width (listlength a)) a) (λx.forcedigits (leftpad (sub width (listlength b)) b) (λz.x (λh next rest.canonicaldigit (listhead rest) (λj.forcedigits (listtail rest) (λtail.node (pair h j) (next tail)))) (λrest.nil) z))) (maxplaces (listlength a) (listlength b))'],
  ['adddigits','λa b.listempty a b (listempty b a ((zipdigits a b) (λentry state.state (λcarry ds.entry (λh j.(λv.lt v 10 (canonicaldigit v (λd.pair 0 (node d ds))) (canonicaldigit (sub v 10) (λd.pair 1 (node d ds)))) (add (add h j) carry)))) (pair 0 nil) (λcarry ds.zero carry ds (node carry ds))))'],
  ['subdigits','λa b.listempty b a ((zipdigits a b) (λentry state.state (λborrow ds.entry (λh j.(λv.lt h v (canonicaldigit (sub (add h 10) v) (λd.pair 1 (node d ds))) (canonicaldigit (sub h v) (λd.pair 0 (node d ds)))) (add j borrow)))) (pair 0 nil) f)'],
  ['ledigits','λa b.listempty a t (listempty b f ((zipdigits a b) (λentry rest.entry (λh j.eq h j rest (lt h j))) t))'],
  ['digitproduct','λa digit.digit (λnext acc.forcedigits (adddigits acc a) next) (λacc.acc) nil'],
  ['folddigits','λstep initial ds.ds (λh next state.next (step state h)) (λstate.state) initial'],
  ['timesdigits','λa b.forcedigits (trimdigits a) (λx.forcedigits (trimdigits b) (λz.listempty x nil (listempty z nil (z (λdigit next acc.forcedigits (digitproduct x digit) (λproduct.forcedigits (trimdigits (adddigits (appenddigits acc (node 0 nil)) product)) next)) (λacc.acc) nil))))'],
  ['quotdigit','λa b.9 (λstate.state (λactive q rem.active (ledigits b rem (forcedigits (trimdigits (subdigits rem b)) (λrest.canonicaldigit (succ q) (λdigit.λemit.emit t digit rest))) (λemit.emit f q rem)) (λemit.emit f q rem))) (λemit.emit t 0 a) (λactive q rem.pair q rem)'],
  ['quotdigits','λa b.folddigits (λstate h.state (λrem ds.(quotdigit (trimdigits (appenddigits rem (node h nil))) b) (λdigit rest.pair rest (appenddigits ds (node digit nil))))) (pair nil nil) a f'],
  ['samesign','λa b.a b (not b)'],
  ['makedecimal','λs ds p.forcedigits (trimdigits ds) (λd.λk.k (listempty d t s) (leftpad (sub (succ p) (listlength d)) d) p)'],
  ['alignplaces','λa b emit.a (λsa ds pa.b (λsb es pb.(λp.forcedigits (trimdigits (appenddigits ds ((sub p pa) (node 0) nil))) (λx.forcedigits (trimdigits (appenddigits es ((sub p pb) (node 0) nil))) (λz.emit sa sb x z p))) (maxplaces pa pb)))'],
  ['flipdecimal',directUnary.NEG],['sumdecimal',nativeBodies.ADD],['productdecimal',nativeBodies.MUL]
 );
 const bindings=definitions.map(([name,source])=>{try{return {name,source,free:C.freeVars(C.parse(source))};}catch(error){error.message=name+': '+error.message;throw error;}});
 const operations=new Set(['ADD','SUB','MUL','DIV','NEG','ABS','POW','SQRT','SHL','SHR','SIN','COS','TAN','SINH','COSH','TANH']);
 const nativeOperations=new Set([...Object.keys(nativeBodies),...Object.keys(directUnary)]);
 const API={encodeLiteral,encodeInternal,read,format,program,genericProgram,precisionOperations,nativeOperations,internalProgram:(operation,precision)=>program(operation,precision,true),expression,isShiftExpression};root.LambdaDecimal=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
