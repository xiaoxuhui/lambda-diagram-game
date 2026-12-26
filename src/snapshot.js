(function(root) {
  'use strict';
  const C=root.LambdaCore||require('./core.js'),L=root.LambdaLibrary||require('./library.js'),P=root.LambdaPresets||require('./presets.js'),E=root.LambdaDataEncoding||require('./data-encoding.js');
  const Palette=root.LambdaPalette||require('./palette.js');
  const Trace=root.LambdaTrace||require('./trace.js');
  const F=root.LambdaFunctionReduction||require('./function-reduction.js');
  const Custom=root.LambdaCustomReduction||require('./custom-reduction.js');
  const Guard=root.LambdaRunGuard||require('./run-guard.js');
  const LEVEL_IDS=new Set(P.levels.map(l=>l.id));
  const MAX_BYTES=2*1024*1024;
  const fail=message=>{throw new C.LambdaError(`存档无效：${message}`);};
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  function ast(raw) {
    let count=0;
    function walk(t,depth) {
      ++count;
      if(!object(t))fail('表达式结构不完整。');
      const name=n=>{if(!C.validName(n))fail('变量名不合法。');return n;};
      if(t.type==='var')return C.V(name(t.name));
      if(t.type==='abs')return C.L(name(t.param),walk(t.body,depth+1));
      if(t.type==='app')return C.A(walk(t.fn,depth+1),walk(t.arg,depth+1));
      fail('未知表达式类型。');
    }
    const term=walk(raw,1);C.inspect(term);return term;
  }
  function validate(raw) {
    if(!object(raw)||![2,3,4,5,6].includes(raw.version))fail('不支持这个存档版本。');
    if(typeof raw.draft!=='string')fail('草稿缺失或不是文本。');
    if(!Array.isArray(raw.functions))fail('函数库不合法。');
    const functions=raw.functions.map(f=>{
      if(!object(f))fail('函数定义不完整。');
      if(f.source!==undefined&&typeof f.source!=='string')fail('函数原始定义需为文本。');
      const term=ast(f.term),retired=f.sourceSyntax==='math';
      // Keep functions saved by the removed input mode usable without its parser.
      return {name:f.name,term,...(f.named===undefined?{}:{named:f.named}),...(f.body===undefined?{}:{body:ast(f.body)}),...(retired?{source:C.format(term)}:f.source===undefined?{}:{source:f.source}),...(f.encodings===undefined?{}:{encodings:f.encodings}),...(retired?{sourceFree:[...C.freeVars(term)]}:f.sourceFree===undefined?{}:{sourceFree:f.sourceFree})};
    });L.validate(functions);
    if(raw.dataEncodings!==undefined&&!Array.isArray(raw.dataEncodings))fail('数据编码列表不合法。');
    const dataEncodings=(raw.dataEncodings??[]).map(entry=>{
      if(!object(entry))fail('数据转换函数不完整。');
      if(entry.table!==undefined&&!Array.isArray(entry.table))fail('数字表达式对照表不合法。');
      const table=entry.table?.map(row=>{if(!object(row))fail('对照项不完整。');return {number:row.number,term:ast(row.term)};});
      return {name:entry.name,source:entry.source,term:ast(entry.term),...(entry.reductionSteps===undefined?{}:{reductionSteps:entry.reductionSteps}),...(entry.reduceInput===undefined?{}:{reduceInput:entry.reduceInput}),...(entry.inputFormat===undefined?{}:{inputFormat:entry.inputFormat}),...(table===undefined?{}:{table})};
    });E.validate(dataEncodings);
    const encodingDraft=raw.encodingDraft??{name:'',source:''};
    if(!object(encodingDraft)||typeof encodingDraft.name!=='string'||typeof encodingDraft.source!=='string')fail('数据编码草稿不合法。');
    if(encodingDraft.reduceInput!==undefined&&typeof encodingDraft.reduceInput!=='boolean')fail('编码草稿自动归约开关不合法。');
    if(encodingDraft.reductionSteps!==undefined&&typeof encodingDraft.reductionSteps!=='string')fail('编码草稿归约步数不合法。');
    const encodingEditing=encodingDraft.editing??null;
    if(encodingEditing!==null&&!dataEncodings.some(entry=>entry.name===encodingEditing))fail('正在编辑的数据编码不存在。');
    if(!Array.isArray(raw.completed)||raw.completed.length>P.levels.length||raw.completed.some(i=>!LEVEL_IDS.has(i)))fail('通关进度不合法。');
    if(!['free','challenge','guide','library','combinators'].includes(raw.mode))fail('游戏模式不合法。');
    if(!Number.isInteger(raw.level)||raw.level<0||raw.level>=P.levels.length)fail('关卡编号不合法。');
    const s=raw.session;if(!object(s)||!Number.isSafeInteger(s.steps)||s.steps<0||typeof s.dirty!=='boolean')fail('归约状态不合法。');
    const original=s.original===null?null:ast(s.original);if(!original&&s.steps!==0)fail('没有起始表达式，无法恢复归约。');
    const functionDefinitions=s.functionDefinitions===undefined?undefined:(Array.isArray(s.functionDefinitions)?s.functionDefinitions.map(fn=>{
      if(!object(fn))fail('会话函数定义不合法。');return {name:fn.name,term:ast(fn.term)};
    }):fail('会话函数库不合法。'));
    if(functionDefinitions)L.validate(functionDefinitions);
    const encodings=s.encodings??[];
    if(!Array.isArray(encodings)||encodings.some(name=>!C.validName(name)))fail('表达式编码标记不合法。');
    const getChoice=(choice,allowOrder)=>{
      if(choice===null||allowOrder&&Trace.isOrder(choice))return choice;
      if(allowOrder&&object(choice)&&Object.keys(choice).length===1&&Array.isArray(choice.unfold)&&functionDefinitions){
        if(choice.unfold.some(part=>!['body','fn','arg'].includes(part)))fail('函数展开路径不合法。');return {unfold:choice.unfold.slice()};
      }
      if(!Array.isArray(choice)||choice.some(part=>!['body','fn','arg'].includes(part)))fail('归约路径不合法。');
      return choice.slice();
    };
    let paths,choices,version=raw.version;
    if(s.paths!==undefined){
      if(!Array.isArray(s.paths)||s.paths.length!==s.steps)fail('归约路径数量与步数不一致。');
      paths=s.paths.map(path=>getChoice(path,false));
      if(version===2)version=3;
    }
    if(s.choices!==undefined){
      if(paths||!Array.isArray(s.choices))fail('归约记录不合法。');
      let last=-1;
      choices=s.choices.map(entry=>{
        if(!Array.isArray(entry)||entry.length!==2||!Number.isSafeInteger(entry[0])||entry[0]<=last||entry[0]>=s.steps)fail('归约记录步号不合法。');
        last=entry[0];
        return [last,getChoice(entry[1],true)];
      });
      version=4;
    }
    if(functionDefinitions!==undefined)version=5;
    if(functions.some(fn=>fn.named))version=6;
    if(typeof s.halt!=='string'||s.halt.length>500)fail('暂停信息不合法。');
    const v=raw.view;if(!object(v)||!Number.isInteger(v.speed)||v.speed<1||v.speed>60000||!Number.isFinite(v.scale)||v.scale<.02||v.scale>16)fail('视图设置不合法。');
    const pageView={};for(const key of ['pageX','pageY','windowWidth','windowHeight']){if(v[key]===undefined)continue;const value=v[key],size=key.startsWith('window');if(!Number.isFinite(value)||value<0||size&&(!Number.isSafeInteger(value)||value<1))fail('页面滚动位置或窗口大小不合法。');pageView[key]=value;}
    const growthWindowMs=v.growthWindowMs??Guard.DEFAULT_MS;if(![0,1000,3000,10000,30000].includes(growthWindowMs))fail('运行增长观察窗口不合法。');
    const strategy=v.strategy===undefined?'normal':v.strategy;if(![...C.STRATEGIES,'mixed','random'].includes(strategy))fail('归约顺序不合法。');
    const direction=v.direction===undefined?'left':v.direction;if(!C.DIRECTIONS.includes(direction))fail('归约方向不合法。');
    const unfoldFunctions=v.unfoldFunctions??false;if(typeof unfoldFunctions!=='boolean')fail('函数展开开关不合法。');
    const reductionAnimation=v.reductionAnimation??true;if(typeof reductionAnimation!=='boolean')fail('归约动画开关不合法。');
    const dataAsFunctions=v.dataAsFunctions??true;if(typeof dataAsFunctions!=='boolean')fail('数字和列表函数开关不合法。');
    const customReduction=v.customReduction??false;if(typeof customReduction!=='boolean')fail('自定义归约开关不合法。');
    const customReductions=Custom.validate(raw.customReductions??[]);
    const compilerSpecial=v.compilerSpecial===undefined?true:v.compilerSpecial;if(typeof compilerSpecial!=='boolean')fail('特殊化简开关不合法。');
    const functionCollision=v.functionCollision===undefined?'skip':v.functionCollision;if(!L.COLLISIONS.includes(functionCollision))fail('函数重名处理方式不合法。');
    const numberEncoding=v.numberEncoding===undefined?'decimal':v.numberEncoding;if(!E.isBuiltin(numberEncoding)&&!dataEncodings.some(entry=>numberEncoding===`custom:${entry.name}`))fail('数字编码不合法。');
    const numberFormats=v.numberFormats??{};E.validateFormats(dataEncodings,numberFormats);
    const inputFormatDraft=v.inputFormatDraft;
    const recurrenceDraft=v.recurrenceDraft;
    if(recurrenceDraft!==undefined&&(!object(recurrenceDraft)||!['collatz','goodstein','gijs'].includes(recurrenceDraft.kind)||!['church','binary','digits','list'].includes(recurrenceDraft.encoding)||!['full','prefix'].includes(recurrenceDraft.mode)||['start','base','count'].some(key=>typeof recurrenceDraft[key]!=='string')||typeof recurrenceDraft.open!=='boolean'))fail('递推数列草稿不合法。');
    const sequenceDraft=v.sequenceDraft;
    if(sequenceDraft!==undefined&&(!object(sequenceDraft)||['id','start','count','source'].some(key=>typeof sequenceDraft[key]!=='string')||typeof sequenceDraft.open!=='boolean'))fail('数列生成规则草稿不合法。');
    if(v.guideExample!==undefined&&typeof v.guideExample!=='string')fail('讲解示例不合法。');
    if(inputFormatDraft!==undefined&&(!object(inputFormatDraft)||typeof inputFormatDraft.encoding!=='string'||typeof inputFormatDraft.text!=='string'))fail('输入形式草稿不合法。');
    const decimalPlaces=v.decimalPlaces===undefined?6:v.decimalPlaces;if(!Number.isSafeInteger(decimalPlaces)||decimalPlaces<0)fail('小数位数不合法。');
    const decimalDigitsOrder=v.decimalDigitsOrder??'reverse';if(!['forward','reverse'].includes(decimalDigitsOrder))fail('小数数位顺序不合法。');
    const panX=v.panX??0,panY=v.panY??0;
    const palette=v.palette===undefined?undefined:Palette.validate(v.palette);
    if(palette===null)fail('图示颜色不合法。');
    if(!Number.isFinite(panX)||!Number.isFinite(panY)||panX<0||panY<0||panX>5000000||panY>5000000)fail('图示位置不合法。');
    for(const field of ['autoFit','historyOpen','helpOpen','hintOpen'])if(typeof v[field]!=='boolean')fail('视图开关不合法。');
    const selection=raw.selection;if(!object(selection)||!Number.isInteger(selection.start)||!Number.isInteger(selection.end)||selection.start<0||selection.start>selection.end||selection.end>raw.draft.length)fail('光标位置不合法。');
    if(typeof raw.error!=='string'||raw.error.length>2000)fail('错误信息不合法。');
    const functionDraft=raw.functionDraft??{name:'',source:''};
    if(!object(functionDraft)||typeof functionDraft.name!=='string'||functionDraft.name.length>32||typeof functionDraft.source!=='string')fail('函数编辑草稿不合法。');
    const editing=functionDraft.editing??null;
    if(editing!==null&&(!L.validName(editing)||!functions.some(fn=>fn.name===editing)))fail('正在编辑的函数不存在或不合法。');
    const retiredDraft=v.inputSyntax==='math',draft=retiredDraft&&original&&!s.dirty?C.format(original):raw.draft;
    const unconverted=retiredDraft&&(!original||s.dirty);
    const draftFunction=raw.functions.find(fn=>fn.name===editing);
    const functionSource=functionDraft.syntax==='math'&&draftFunction?.sourceSyntax==='math'&&functionDraft.source===draftFunction.source?C.format(functions.find(fn=>fn.name===editing).term):functionDraft.source;
    return {version,savedAt:typeof raw.savedAt==='string'&&Number.isFinite(Date.parse(raw.savedAt))?raw.savedAt:new Date().toISOString(),draft,
      functions,dataEncodings,...(customReductions.length?{customReductions}:{}),encodingDraft:{name:encodingDraft.name,source:encodingDraft.source,...(encodingDraft.reductionSteps===undefined?{}:{reductionSteps:encodingDraft.reductionSteps}),...(encodingDraft.reduceInput===undefined?{}:{reduceInput:encodingDraft.reduceInput}),...(encodingEditing===null?{}:{editing:encodingEditing})},completed:[...new Set(raw.completed)],mode:raw.mode,level:raw.level,
      session:{original,...(functionDefinitions===undefined?{}:{functionDefinitions}),steps:s.steps,dirty:s.dirty,halt:s.halt,...(s.encodings===undefined?{}:{encodings:[...new Set(encodings)]}),...(paths===undefined?{}:{paths}),...(choices===undefined?{}:{choices})},view:{...pageView,...(recurrenceDraft===undefined?{}:{recurrenceDraft:{kind:recurrenceDraft.kind,encoding:recurrenceDraft.encoding,mode:recurrenceDraft.mode,start:recurrenceDraft.start,base:recurrenceDraft.base,count:recurrenceDraft.count,open:recurrenceDraft.open}}),...(sequenceDraft===undefined?{}:{sequenceDraft:{id:sequenceDraft.id,start:sequenceDraft.start,count:sequenceDraft.count,source:sequenceDraft.source,open:sequenceDraft.open}}),growthWindowMs,speed:v.speed,strategy,direction,unfoldFunctions,dataAsFunctions,reductionAnimation,customReduction,compilerSpecial,functionCollision,numberEncoding,decimalPlaces,decimalDigitsOrder,...(v.guideExample===undefined?{}:{guideExample:v.guideExample}),...(v.numberFormats===undefined?{}:{numberFormats:{...numberFormats}}),...(inputFormatDraft===undefined?{}:{inputFormatDraft:{encoding:inputFormatDraft.encoding,text:inputFormatDraft.text}}),...(palette===undefined?{}:{palette}),scale:v.scale,autoFit:v.autoFit,panX,panY,historyOpen:v.historyOpen,helpOpen:v.helpOpen,hintOpen:v.hintOpen},
      selection:{start:Math.min(selection.start,draft.length),end:Math.min(selection.end,draft.length)},error:raw.error||(unconverted?'数学写法已移除。原草稿已保留，请改写为 λ 表达式。':''),functionDraft:{name:functionDraft.name,source:functionSource,...(editing===null?{}:{editing})}};
  }
  function* replay(s,compact) {
    let term=s.session.original,choice=null,next=0;
    const definitions=s.session.functionDefinitions??[],reducer=F.create(definitions);
    const trace=compact?Trace.create(term,definitions):null;
    const history=!compact&&term?[{term,change:null}]:[];
    for(let i=0;i<s.session.steps;i++){
      if(s.session.paths)choice=s.session.paths[i];
      else if(s.session.choices?.[next]?.[0]===i)choice=s.session.choices[next++][1];
      const result=Trace.step(term,choice,reducer);
      if(!result)fail(Array.isArray(choice)?'归约路径未指向可归约项。':'步数超过实际可归约次数。');
      term=result.term;
      if(trace)trace.append(result,choice);else history.push({term,change:result});
      yield i+1;
    }
    return {...s,term,...(trace?{trace}:{history}),hasSession:true};
  }
  function encode(raw) {
    const text=JSON.stringify(validate(raw));
    if(new TextEncoder().encode(text).length>MAX_BYTES)fail('文件超过 2 MiB 上限。');return text;
  }
  function encodeBackup(raw,checkpointText) {
    const backup={...JSON.parse(encode(raw)),checkpoint:checkpointText===null?null:JSON.parse(encode(JSON.parse(checkpointText)))};
    const text=JSON.stringify(backup);
    if(new TextEncoder().encode(text).length>MAX_BYTES)fail('文件超过 2 MiB 上限。');
    return text;
  }
  function parseArchive(text) {
    if(typeof text!=='string')fail('不是有效的 JSON 文件。');
    let raw;try{raw=JSON.parse(text);}catch{if(new TextEncoder().encode(text).length>MAX_BYTES)fail('文件超过 2 MiB 上限。');fail('不是有效的 JSON 文件。');}
    if(object(raw)&&raw.version===1) {
      const draft=typeof raw.draft==='string'?raw.draft:'(λx.x) (λy.y)';
      const migrated={version:2,savedAt:new Date().toISOString(),draft,functions:[],completed:Array.isArray(raw.completed)?[...new Set(raw.completed.filter(i=>Number.isInteger(i)&&i>0&&i<6))]:[],
        mode:raw.mode==='challenge'?'challenge':'free',level:Number.isInteger(raw.level)&&raw.level>=0&&raw.level<5?raw.level:0,
        session:{original:null,steps:0,dirty:true,halt:''},view:{numberEncoding:'church',speed:600,scale:1,autoFit:true,historyOpen:false,helpOpen:false,hintOpen:false},selection:{start:0,end:0},error:''};
      return {snapshot:validate(migrated),legacy:true};
    }
    if(!object(raw))fail('存档内容不完整。');
    const {recordingTimeline,...base}=raw;
    if(recordingTimeline===undefined&&new TextEncoder().encode(text).length>MAX_BYTES)fail('文件超过 2 MiB 上限。');
    if(new TextEncoder().encode(JSON.stringify(base)).length>MAX_BYTES)fail('当前状态超过 2 MiB 上限。');
    const snapshot=validate(raw),archive={snapshot,legacy:false};
    if(recordingTimeline!==undefined)snapshot.recordingTimeline=(root.LambdaSaveTimeline||require('./save-timeline.js')).validate(recordingTimeline);
    if(Object.prototype.hasOwnProperty.call(raw,'checkpoint')) {
      archive.checkpoint=raw.checkpoint===null?null:validate(raw.checkpoint);
    }
    return archive;
  }
  function finish(iterator){
    let next=iterator.next();while(!next.done)next=iterator.next();return next.value;
  }
  function decode(text,{compact=false}={}) {
    const {snapshot,legacy,checkpoint}=parseArchive(text);
    if(legacy)return {...snapshot,history:[],term:null,hasSession:false};
    const result=finish(replay(snapshot,compact));
    if(checkpoint!==undefined)result.checkpointText=checkpoint===null?null:encode(finish(replay(checkpoint,true)));
    return result;
  }
  async function decodeAsync(text,{signal,onProgress}={}){
    const {snapshot,legacy,checkpoint}=parseArchive(text);
    if(legacy)return {...snapshot,history:[],term:null,hasSession:false};
    const total=snapshot.session.steps+(checkpoint?.session.steps??0);
    const result=await replayAsync(replay(snapshot,true),signal,step=>onProgress?.(step,total));
    if(checkpoint!==undefined){
      result.checkpointText=checkpoint===null?null:encode(await replayAsync(replay(checkpoint,true),signal,
        step=>onProgress?.(snapshot.session.steps+step,total)));
    }
    return result;
  }
  async function replayAsync(iterator,signal,onProgress){
    let started=performance.now();
    try{
      for(;;){
        signal?.throwIfAborted();
        const next=iterator.next();
        if(next.done)return next.value;
        if(performance.now()-started>=8){
          onProgress(next.value);
          await new Promise(resolve=>setTimeout(resolve,12));
          started=performance.now();
        }
      }
    }finally{iterator.return();}
  }
  function decodeStartingState(text,{draftOnly=false}={}){
    const {snapshot,legacy}=parseArchive(text),{original,encodings,functionDefinitions}=snapshot.session;
    const term=draftOnly?null:original;
    return {...snapshot,session:{original:term,encodings,...(functionDefinitions===undefined?{}:{functionDefinitions}),steps:0,dirty:draftOnly||snapshot.session.dirty,halt:''},
      term,trace:Trace.create(term,functionDefinitions),hasSession:draftOnly||!legacy};
  }
  function legacyMirror(snapshot){
    const projected=JSON.parse(encode(snapshot));
    if(projected.version!==5)return projected;
    const definitions=snapshot.session.functionDefinitions??[],names=new Set(definitions.map(fn=>fn.name));
    let term=snapshot.term??snapshot.session.original;
    const pending=()=>term&&[...C.freeVars(term)].some(name=>names.has(name));
    for(let i=0;i<definitions.length&&pending();i++)term=L.expand(term,definitions);
    const unresolved=!!pending();
    projected.version=3;
    projected.session={original:term,steps:0,dirty:snapshot.session.dirty||unresolved,halt:snapshot.session.halt,...(snapshot.session.encodings===undefined?{}:{encodings:snapshot.session.encodings})};
    projected.view.unfoldFunctions=false;
    if(unresolved)projected.error='这个会话含有尚未展开的函数，请在支持 v5 存档的新版中继续。';
    return projected;
  }
  const API={MAX_BYTES,ast,validate,encode,encodeBackup,decode,decodeAsync,decodeStartingState,readArchive:text=>parseArchive(text).snapshot,legacyMirror};root.LambdaSnapshot=API;
  if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
