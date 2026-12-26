const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),L=require('../src/library.js'),S=require('../src/snapshot.js');
function sample(){return {version:2,savedAt:'2026-10-09T00:00:00.000Z',draft:'(λx.x)(λy.y)',functions:L.add([],'ID','λx.x'),completed:[1,3],mode:'challenge',level:2,
  session:{original:C.parse('(λx.x)(λy.y)'),steps:1,dirty:false,halt:''},view:{speed:180,scale:1.5,autoFit:false,historyOpen:true,helpOpen:false,hintOpen:true},selection:{start:2,end:3},error:''};}

test('page scroll and historical viewport dimensions roundtrip without inventing data for old saves',()=>{
 const old=S.decode(S.encode(sample()));assert.equal(old.view.pageY,undefined);assert.equal(old.view.windowWidth,undefined);
 const raw=sample();Object.assign(raw.view,{pageX:12.5,pageY:4200.25,windowWidth:390,windowHeight:950});const restored=S.decode(S.encode(raw));for(const key of ['pageX','pageY','windowWidth','windowHeight'])assert.equal(restored.view[key],raw.view[key]);
 for(const [key,value] of [['pageY',-1],['pageX','0'],['windowWidth',0],['windowHeight',1.5]]){const bad=sample();bad.view[key]=value;assert.throws(()=>S.encode(bad),/页面滚动/);}
});

test('reduction animation defaults on for old archives and preserves an explicit off setting',()=>{
  assert.equal(S.decode(S.encode(sample())).view.reductionAnimation,true);
  for(const enabled of [false,true]){const raw=sample();raw.view.reductionAnimation=enabled;const restored=S.decode(S.encode(raw));assert.equal(restored.view.reductionAnimation,enabled);assert.equal(restored.session.steps,1);assert.ok(C.equal(restored.term,C.parse('λy.y')));}
  for(const value of [0,'false',null]){const raw=sample();raw.view.reductionAnimation=value;if(value!==null)assert.throws(()=>S.encode(raw),/归约动画/);}
});

test('growth-protection settings survive saves and older snapshots enable the default protection',()=>{
  assert.equal(S.decode(S.encode(sample())).view.growthWindowMs,1000);
  for(const duration of [0,1000,3000,10000,30000]){const s=sample();s.view.growthWindowMs=duration;assert.equal(S.decode(S.encode(s)).view.growthWindowMs,duration);}
  for(const duration of [-1,'1000',2,Infinity]){const s=sample();s.view.growthWindowMs=duration;assert.throws(()=>S.encode(s),/观察窗口/);}
});

test('archives from the removed math input mode keep compiled functions and calculations usable',()=>{
  const s=sample(),term=C.parse('λx.(λm n f z.m f (n f z)) x 1');
  s.view.inputSyntax='math';s.draft='ADDONE(4)';s.functions=[{name:'ADDONE',source:'x -> x+1',sourceSyntax:'math',term,sourceFree:[]}];
  s.session={original:C.A(term,C.parse('4')),steps:0,dirty:false,halt:''};
  s.functionDraft={name:'ADDONE',source:'x -> x+1',syntax:'math',editing:'ADDONE'};
  const restored=S.decode(JSON.stringify(s));
  assert.ok(C.equal(C.parse(restored.draft),s.session.original));
  assert.ok(C.equal(C.parse(restored.functions[0].source),term));
  assert.equal(restored.functionDraft.source,C.format(term));
  assert.equal(C.churchNumber(C.normalize(restored.term).term),5);
  assert.equal(restored.view.inputSyntax,undefined);assert.equal(restored.functions[0].sourceSyntax,undefined);
  assert.equal(C.churchNumber(C.normalize(S.decode(S.encode(restored)).term).term),5);
});

test('unconverted drafts from the removed input mode are retained as text',()=>{
  const s=sample();s.view.inputSyntax='math';s.draft='x -> x^2+3*x';s.session.dirty=true;
  const restored=S.decode(JSON.stringify(s));assert.equal(restored.draft,s.draft);assert.match(restored.error,/原草稿已保留/);
});

test('function original source survives snapshots and independent backup checkpoints',()=>{
  const s=sample();s.functions=L.add(s.functions,'N','  ID 3\n');const restored=S.decode(S.encodeBackup(s,S.encode(s)));
  assert.equal(restored.functions[1].source,'  ID 3\n');assert.deepEqual(restored.functions,s.functions);
  assert.equal(S.decode(restored.checkpointText).functions[1].source,'  ID 3\n');
});
test('legacy functions without source remain compatible and malformed source is rejected',()=>{
  const s=sample();delete s.functions[0].source;assert.ok(!('source' in S.decode(S.encode(s)).functions[0]));
  for(const source of [null,42,[],{}]){s.functions[0].source=source;assert.throws(()=>S.decode(JSON.stringify(s)),/原始定义/);}
});
test('large function libraries save and restore every definition',()=>{const s=sample();s.functions=Array.from({length:100},(_,i)=>({name:`F${i}`,term:C.parse('λx.x')}));const r=S.decode(S.encode(s));assert.equal(r.functions.length,100);assert.deepEqual(r.functions,s.functions);});
test('complete snapshot restores current term and full history',()=>{const s=S.decode(S.encode(sample()));assert.equal(C.format(s.term),'λy.y');assert.equal(s.history.length,2);assert.equal(s.history[1].change.param,'x');assert.deepEqual(s.completed,[1,3]);assert.equal(s.functions[0].name,'ID');assert.equal(s.view.scale,1.5);assert.equal(s.hasSession,true);});

test('thirty-level progress and the final selected level survive export and checkpoints',()=>{
  const s=sample();s.completed=Array.from({length:30},(_,i)=>i+1);s.level=29;
  const restored=S.decode(S.encodeBackup(s,S.encode(s)));
  assert.deepEqual(restored.completed,s.completed);assert.equal(restored.level,29);
  assert.deepEqual(S.decode(restored.checkpointText).completed,s.completed);
});
test('old v2 five-level progress retains ids and current selection',()=>{
  const s=sample();s.completed=[1,2,3,4,5];s.level=4;
  const restored=S.decode(JSON.stringify(s));assert.deepEqual(restored.completed,s.completed);assert.equal(restored.level,4);
});

test('drafts and function sources longer than old character quotas survive save and v1 migration',()=>{
  const s=sample(),source='λx.'+' '.repeat(20000)+'x';s.draft=source;s.functions=L.add(s.functions,'LONG',source);
  s.functionDraft={name:'NEXT',source};s.selection={start:source.length,end:source.length};
  const restored=S.decode(S.encode(s));assert.equal(restored.draft,source);assert.equal(restored.functions[1].source,source);assert.equal(restored.functionDraft.source,source);
  assert.equal(S.decode(JSON.stringify({version:1,draft:source})).draft,source);
});
test('restoration supports expanded AST longer than input budget',()=>{
  const s=sample();let t=C.V('variable'.repeat(50));for(let i=0;i<3;i++)t=C.A(t,t);s.session={original:t,steps:0,dirty:false,halt:''};
  assert.ok(C.format(t).length>1500);assert.deepEqual(S.decode(S.encode(s)).term,t);
});
test('edited draft preserves old run frame and dirty flag',()=>{const s=sample();s.draft='λz.';s.session.dirty=true;const r=S.decode(S.encode(s));assert.equal(r.draft,'λz.');assert.equal(r.session.dirty,true);assert.equal(C.format(r.term),'λy.y');});
test('empty error state roundtrips',()=>{const s=sample();s.session={original:null,steps:0,dirty:true,halt:''};s.error='第 4 个字符：这里需要表达式。';const r=S.decode(S.encode(s));assert.equal(r.term,null);assert.equal(r.history.length,0);assert.equal(r.error,s.error);});
test('repeated-state snapshots can restore manual subsequent steps',()=>{const s=sample();s.session={original:C.parse('(λx.x x)(λx.x x)'),steps:3,dirty:false,halt:'重复'};const r=S.decode(S.encode(s));assert.equal(r.history.length,4);assert.equal(r.session.halt,'重复');});
test('legacy v1 migrates progress and draft without pretending to have history',()=>{
  const r=S.decode(JSON.stringify({version:1,draft:'λq.q',mode:'challenge',level:3,completed:[1,2,2,9,'x']}));
  assert.equal(r.hasSession,false);assert.equal(r.draft,'λq.q');assert.deepEqual(r.completed,[1,2]);assert.equal(r.level,3);
});
test('bad JSON and unknown version are rejected',()=>{assert.throws(()=>S.decode('{'),/JSON/);assert.throws(()=>S.decode('{"version":99}'),/版本/);});
test('oversized file is rejected before parsing',()=>assert.throws(()=>S.decode(' '.repeat(S.MAX_BYTES+1)),/2 MiB/));
test('multibyte text obeys byte budget, not just character count',()=>assert.throws(()=>S.decode('汉'.repeat(800000)),/2 MiB/));
test('malformed AST and syntax delimiters in names are rejected',()=>{for(const term of [{type:'eval',code:'alert(1)'},{type:'abs',param:'x'},{type:'var',name:'a(b)'}]){const s=sample();s.session.original=term;assert.throws(()=>S.decode(JSON.stringify(s)),/存档无效/);}});

test('new name forms survive archive roundtrips in functions, terms and encodings',()=>{
  const E=require('../src/data-encoding.js'),s=sample();
  s.functions=L.add([],'1号函数','λ_值._值',Infinity,'church',6,[]);
  s.dataEncodings=E.define([],'+编码','λn.n');
  s.session={original:C.parse('λ_值.+编码 _值'),steps:0,dirty:false,halt:'',encodings:['+编码']};
  const restored=S.decode(S.encode(s));assert.deepEqual(restored.functions,s.functions);
  assert.deepEqual(restored.dataEncodings,s.dataEncodings);assert.deepEqual(restored.term,s.session.original);
});
test('deep AST roundtrips without the old depth quota',()=>{let t=C.V('x');for(let i=0;i<301;i++)t=C.L('x',t);const s=sample();s.session={original:t,steps:0,dirty:false,halt:''};assert.equal(C.inspect(S.decode(S.encode(s)).term).depth,302);});
test('all AST occurrences survive beyond the old node quota',()=>{let t=C.V('x');for(let i=0;i<12;i++)t=C.A(t,t);const s=sample();s.session={original:t,steps:0,dirty:false,halt:''};assert.equal(C.inspect(S.decode(S.encode(s)).term).nodes,8191);});
test('impossible replay steps are rejected',()=>{const s=sample();s.session.steps=2;assert.throws(()=>S.decode(JSON.stringify(s)),/步数/);});
test('negative, fractional or inexact step counts are rejected',()=>{for(const steps of [-1,Number.MAX_SAFE_INTEGER+1,1.5]){const s=sample();s.session.steps=steps;assert.throws(()=>S.decode(JSON.stringify(s)),/归约状态/);}});
test('more than 200 actual steps restore without a fixed cutoff',()=>{const s=sample();s.session={original:C.parse('(λx.x x)(λx.x x)'),steps:250,dirty:false,halt:''};assert.equal(S.decode(S.encode(s)).history.length,251);});
test('invalid progress, mode, selection and view are rejected',()=>{
  for(const mutate of [s=>s.completed=[31],s=>s.completed=[0],s=>s.completed=['1'],s=>s.mode='other',s=>s.level=30,s=>s.level=-1,s=>s.selection.end=100,s=>s.view.scale=100,s=>s.view.speed=0,s=>s.view.autoFit='yes']){const s=sample();mutate(s);assert.throws(()=>S.decode(JSON.stringify(s)),/存档无效/);}
});
test('duplicate function names cannot enter a snapshot',()=>{const s=sample();s.functions.push(s.functions[0]);assert.throws(()=>S.decode(JSON.stringify(s)),/已存在/);});
test('AST is copied without arbitrary properties',()=>{const s=sample();s.session.original.injected='ignored';const r=S.decode(JSON.stringify(s));assert.ok(!('injected' in r.term));});
test('unfinished function editor draft is preserved',()=>{const s=sample();s.functionDraft={name:'NEW',source:'λx.'};assert.deepEqual(S.decode(S.encode(s)).functionDraft,s.functionDraft);});
test('editing target and changed name survive a snapshot roundtrip',()=>{const s=sample();s.functionDraft={name:'RENAMED',source:'λx.',editing:'ID'};assert.deepEqual(S.decode(S.encode(s)).functionDraft,s.functionDraft);});
test('unknown or malformed editing target cannot enter a snapshot',()=>{for(const editing of ['MISSING',42,'<bad>']){const s=sample();s.functionDraft={name:'NEW',source:'λx.x',editing};assert.throws(()=>S.decode(JSON.stringify(s)),/正在编辑/);}});
test('valid generated names are governed by AST budget rather than input budget',()=>{const s=sample();s.session={original:C.V('x'.repeat(1501)),steps:0,dirty:false,halt:''};assert.equal(S.decode(S.encode(s)).term.name.length,1501);});
test('custom speeds and turbo interval survive snapshot roundtrip',()=>{for(const speed of [1,10,35,60000]){const s=sample();s.view.speed=speed;assert.equal(S.decode(S.encode(s)).view.speed,speed);}});
test('invalid custom speeds are rejected by snapshot validation',()=>{for(const speed of [-1,0,1.5,60001,'10']){const s=sample();s.view.speed=speed;assert.throws(()=>S.decode(JSON.stringify(s)),/视图设置/);}});
test('enlarged diagram and pan position roundtrip',()=>{const s=sample();s.view.scale=16;s.view.panX=920;s.view.panY=420;const r=S.decode(S.encode(s));assert.equal(r.view.scale,16);assert.equal(r.view.panX,920);assert.equal(r.view.panY,420);});
test('old snapshots default pan to origin',()=>{const r=S.decode(S.encode(sample()));assert.equal(r.view.panX,0);assert.equal(r.view.panY,0);});
test('invalid diagram offsets are rejected',()=>{for(const x of [-1,5000001,'20']){const s=sample();s.view.panX=x;assert.throws(()=>S.decode(JSON.stringify(s)),/图示位置/);}});
test('full backup restores current frame and an independent manual checkpoint',()=>{
  const current=sample(),checkpoint=sample();checkpoint.draft='λq.q';checkpoint.session={original:C.parse('λq.q'),steps:0,dirty:false,halt:''};
  const restored=S.decode(S.encodeBackup(current,S.encode(checkpoint)));
  assert.equal(C.format(restored.term),'λy.y');assert.equal(restored.history.length,2);
  assert.equal(S.decode(restored.checkpointText).draft,'λq.q');assert.deepEqual(restored.functions,current.functions);
});
test('backup distinguishes missing checkpoint from an ordinary snapshot',()=>{
  assert.equal(S.decode(S.encodeBackup(sample(),null)).checkpointText,null);
  assert.ok(!Object.prototype.hasOwnProperty.call(S.decode(S.encode(sample())),'checkpointText'));
});
test('invalid checkpoint is rejected before any backup can be applied',()=>{
  const backup=JSON.parse(S.encodeBackup(sample(),S.encode(sample())));backup.checkpoint.session.steps=9;
  assert.throws(()=>S.decode(JSON.stringify(backup)),/步数/);
  assert.throws(()=>S.encodeBackup(sample(),'{'),SyntaxError);
});
test('full backup applies the file byte budget to current state plus checkpoint',()=>{
  const current=sample();current.functionDraft={name:'NEXT',source:'x'.repeat(1100000)};
  const text=S.encode(current);assert.ok(text.length<S.MAX_BYTES);assert.throws(()=>S.encodeBackup(current,text),/2 MiB/);
});
