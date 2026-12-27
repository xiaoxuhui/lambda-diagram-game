(function(root){
 'use strict';
 const C=root.LambdaCore||require('./core.js'),Trace=root.LambdaTrace||require('./trace.js'),F=root.LambdaFunctionReduction||require('./function-reduction.js'),D=root.LambdaDiagram||require('./diagram.js');
 // Only the initial expression, recorded choices and the current cursor are kept.
 // Walking a recording is linear in its history, rather than replaying step zero
 // again for every frame. ASTs are immutable throughout the application.
 function history(snapshot){
  if(snapshot.recordingTimeline)return timelineHistory(snapshot.recordingTimeline);
  const session=snapshot.session;
  if(!session.original)throw new C.LambdaError('这个存档还没有图示历史，请先转换一个表达式。');
  const total=session.steps,original=session.original,choices=structuredClone(session.choices??[]),paths=structuredClone(session.paths??null),reducer=F.create(session.functionDefinitions??[]);
  const palette=snapshot.view?.palette??(root.LambdaPalette||require('./palette.js')).defaults;
  const names=(session.functionDefinitions??[]).map(fn=>fn.name);
  let index=0,nextChoice=0,choice=null,current={index:0,term:original,change:null};
  function reset(){index=0;nextChoice=0;choice=null;current={index:0,term:original,change:null};}
  async function frame(target,{signal}={}){
   if(!Number.isSafeInteger(target)||target<0||target>total)throw new C.LambdaError('录像步数超出历史范围。');
   signal?.throwIfAborted();if(target<index)reset();let started=performance.now();
   while(index<target){
    signal?.throwIfAborted();if(choices[nextChoice]?.[0]===index)choice=choices[nextChoice++][1];
    const change=Trace.step(current.term,paths?paths[index]:choice,reducer);
    if(!change)throw new C.LambdaError('无法重放第'+(index+1)+'步，录像未导出。');
    index++;current={index,term:change.term,change};
    if(performance.now()-started>=8){await new Promise(resolve=>setTimeout(resolve,0));started=performance.now();}
   }
   signal?.throwIfAborted();return current;
  }
  return {total,palette,names,frame};
 }
 function timelineHistory(raw){
  const T=root.LambdaSaveTimeline||require('./save-timeline.js'),S=root.LambdaSnapshot||require('./snapshot.js'),archive=T.validate(raw),states=new Map(),segments=[];
  let previous=null,total=0;
  function prefix(a,b,steps){const get=(flat,key)=>JSON.parse(flat['session.'+key]??'null');const ap=get(a,'paths'),bp=get(b,'paths');if(ap||bp)return !!ap&&!!bp&&JSON.stringify(ap.slice(0,steps))===JSON.stringify(bp.slice(0,steps));return JSON.stringify((get(a,'choices')??[]).filter(x=>x[0]<steps))===JSON.stringify((get(b,'choices')??[]).filter(x=>x[0]<steps));}
  for(let i=0;i<archive.entries.length;i++){
   const entry=archive.entries[i],flat=T.apply(states.get(entry.writer),entry);states.set(entry.writer,flat);
   const steps=JSON.parse(flat['session.steps']??'0'),oldSteps=previous?JSON.parse(previous['session.steps']??'0'):0;
   const continuous=previous&&flat['session.original']&&flat['session.original']!=='null'&&flat['session.original']===previous['session.original']&&flat['session.functionDefinitions']===previous['session.functionDefinitions']&&steps>oldSteps&&prefix(previous,flat,oldSteps);
   const count=continuous?steps-oldSteps:1;segments.push({event:i,start:total,count,firstStep:continuous?oldSteps+1:steps,continuous:!!continuous});total+=count;previous=flat;
  }
  if(!segments.length)throw new C.LambdaError('这个存档尚未记录时间线。');
  let iterator=T.snapshots(archive),event=-1,point=null,activeHistory=null,activeEvent=-1,currentWorkspace=null,lastFrame=null;
  async function frame(target,{signal}={}){
   if(!Number.isSafeInteger(target)||target<0||target>=total)throw new C.LambdaError('时间点超出存档时间线。');signal?.throwIfAborted();
   let low=0,high=segments.length-1;while(low<high){const mid=Math.floor((low+high+1)/2);if(segments[mid].start<=target)low=mid;else high=mid-1;}const segment=segments[low];
   if(segment.event<event){iterator=T.snapshots(archive);event=-1;activeHistory=null;}
   while(event<segment.event){signal?.throwIfAborted();point=iterator.next().value;event++;if(event%30===0)await new Promise(resolve=>setTimeout(resolve,0));}
   signal?.throwIfAborted();
   if(activeEvent!==event||!currentWorkspace){currentWorkspace=S.validate(point.snapshot);activeHistory=currentWorkspace.session.original?history(currentWorkspace):null;activeEvent=event;}
   const step=segment.firstStep+target-segment.start,record=activeHistory?await activeHistory.frame(step,{signal}):{term:null,change:null};
   const contiguous=lastFrame&&lastFrame.index+1===target&&lastFrame.step+1===step&&(segment.continuous||lastFrame.event===event);
   const result={index:target,term:record.term,change:contiguous?record.change:null,workspace:currentWorkspace,time:point.time,event,step,note:point.label};lastFrame=result;return result;
  }
  return {total:total-1,timePoints:archive.entries.length,frame,get palette(){return currentWorkspace?.view.palette??(root.LambdaPalette||require('./palette.js')).defaults;},get names(){return (currentWorkspace?.session.functionDefinitions??[]).map(fn=>fn.name);}};
 }
 const mix=(a,b,t)=>a+(b-a)*t;
 function tracks(before,after,origins){const matched=new Set(origins),out=after.map((to,i)=>({from:before[origins[i]],to}));for(let i=0;i<before.length;i++)if(!matched.has(i))out.push({from:before[i],to:null});return out;}
 function scene(before,after,change){
  const origins=D.reductionOrigins(before,after,change);
  return {before,after,wires:tracks(before.lines,after.lines,origins.lineOrigins),labels:tracks(before.labels,after.labels,origins.labelOrigins)};
 }
 function draw(canvas,model,index,total,{transition=null,progress=1,text='',workspace=null,time=null,step=0}={}){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,p=progress;
  ctx.globalAlpha=1;ctx.fillStyle='#131c2d';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#eef3ff';ctx.font='22px sans-serif';ctx.textAlign='left';ctx.fillText(workspace?'λ 存档时间线':'λ 归约录像',28,38);
  ctx.font='18px sans-serif';ctx.textAlign='right';ctx.fillText((workspace?'时间帧 ':'第 ')+index+' / '+total+(workspace?'':' 步'),w-28,38);
  const sidebar=workspace?390:0;
  const placement=m=>{const scale=Math.min((w-sidebar-56)/m.width,(h-170)/m.height);return {scale,x:sidebar+(w-sidebar-m.width*scale)/2,y:70+(h-170-m.height*scale)/2};};
  if(workspace){
   ctx.fillStyle='#1c2940';ctx.fillRect(16,65,sidebar-20,h-95);ctx.textAlign='left';ctx.fillStyle='#9fc9ff';ctx.font='16px sans-serif';ctx.fillText(new Date(time).toLocaleString('zh-CN'),30,92);ctx.fillText('本次计算：第'+step+'步 · '+workspace.functions.length+'个函数',30,120);
   function block(label,content,y,rows){ctx.fillStyle='#64d8bd';ctx.font='16px sans-serif';ctx.fillText(label,30,y);ctx.fillStyle='#e4ebf8';ctx.font='15px monospace';let line='',row=0;for(const char of content){if(char==='\n'||ctx.measureText(line+char).width>sidebar-65){ctx.fillText(line,30,y+25+row*21);line='';if(++row===rows)return;}if(char!=='\n')line+=char;}if(row<rows)ctx.fillText(line,30,y+25+row*21);}
   block('表达式输入',workspace.draft,153,8);block('函数库',workspace.functions.map(fn=>fn.name).join(' · ')||'暂无函数',365,3);block('函数编辑',workspace.functionDraft.name+' = '+workspace.functionDraft.source,480,6);
  }
  const after=placement(model),before=transition?placement(transition.before):after;
  ctx.save();ctx.translate(mix(before.x,after.x,p),mix(before.y,after.y,p));ctx.scale(mix(before.scale,after.scale,p),mix(before.scale,after.scale,p));ctx.lineCap='square';
  function stroke(line,opacity){if(!opacity)return;ctx.globalAlpha=opacity;ctx.strokeStyle=D.lineStroke(line);ctx.setLineDash(line.free?[5,5]:[]);ctx.stroke();}
  for(const {from,to} of transition?.wires??model.lines.map(line=>({from:line,to:line}))){const a=from??to,b=to??from;ctx.beginPath();ctx.moveTo(mix(a.x1,b.x1,p),mix(a.y1,b.y1,p));ctx.lineTo(mix(a.x2,b.x2,p),mix(a.y2,b.y2,p));ctx.lineWidth=mix(a.active?5:3,b.active?5:3,p);if(from&&to&&D.lineStroke(from)===D.lineStroke(to)&&from.free===to.free)stroke(to,1);else{if(from)stroke(from,1-p);if(to)stroke(to,p);}}
  ctx.font='10px monospace';ctx.textAlign='center';ctx.fillStyle='#bac5d8';
  for(const {from,to}of transition?.labels??model.labels.map(label=>({from:label,to:label}))){const a=from??to,b=to??from,x=mix(a.x,b.x,p),y=mix(a.y,b.y,p);if(from&&to&&from.text===to.text){ctx.globalAlpha=1;ctx.fillText(to.text,x,y);}else{if(from){ctx.globalAlpha=1-p;ctx.fillText(from.text,x,y);}if(to){ctx.globalAlpha=p;ctx.fillText(to.text,x,y);}}}
  ctx.restore();ctx.globalAlpha=1;ctx.setLineDash([]);ctx.fillStyle='#bac5d8';ctx.font='16px monospace';ctx.textAlign='left';
  // The full expression remains available in the frame inspector. The video
  // caption wraps to the two lines that fit beneath the complete diagram.
  const width=w-56;let line='',row=0;for(const char of text){if(ctx.measureText(line+char).width>width){ctx.fillText(line,28,h-53+row*23);line='';if(++row===2)break;}line+=char;}if(row<2)ctx.fillText(line,28,h-53+row*23);
 }
 function recordingType(Recorder=root.MediaRecorder){if(!Recorder)return null;return ['video/webm;codecs=vp8','video/webm','video/mp4'].find(type=>Recorder.isTypeSupported(type))??null;}
 // Chromium's MediaRecorder omits WebM duration. Add it to the existing Info
 // element so ordinary players can show a finite timeline and seek the video.
 // Recorder streams have no seek offsets; files that do are left untouched.
 async function withDuration(blob,milliseconds){
  if(!blob.type.includes('webm'))return blob;const data=new Uint8Array(await blob.arrayBuffer());
  function vint(offset,id=false){let length=1,mask=128;while(length<=8&&!(data[offset]&mask)){length++;mask>>=1;}if(length>8||offset+length>data.length)throw Error('EBML');let value=id?data[offset]:data[offset]&(mask-1),unknown=!id&&value===mask-1;for(let n=1;n<length;n++){value=value*256+data[offset+n];unknown=unknown&&data[offset+n]===255;}return {length,value,unknown};}
  function element(offset){const id=vint(offset,true),size=vint(offset+id.length);const start=offset+id.length+size.length;return {id:id.value,offset,start,end:size.unknown?data.length:start+size.value,sizeOffset:offset+id.length,sizeLength:size.length};}
  function size(value){let length=1;while(value>=2**(length*7)-1)length++;const out=new Uint8Array(length);for(let n=length-1;n>=0;n--){out[n]=value%256;value=Math.floor(value/256);}out[0]|=1<<(8-length);return out;}
  try{
   let segment,offset=0;while(offset<data.length){const item=element(offset);if(item.id===0x18538067){segment=item;break;}if(item.end<=offset)break;offset=item.end;}if(!segment)return blob;
   let info;offset=segment.start;while(offset<segment.end){const item=element(offset);if(item.id===0x114d9b74||item.id===0x1c53bb6b)return blob;if(item.id===0x1549a966)info=item;if(item.end<=offset)break;offset=item.end;}if(!info)return blob;
   let timeScale=1000000,duration;offset=info.start;while(offset<info.end){const item=element(offset);if(item.id===0x2ad7b1){timeScale=0;for(let n=item.start;n<item.end;n++)timeScale=timeScale*256+data[n];}if(item.id===0x4489)duration=item;offset=item.end;}
   const value=milliseconds*1000000/timeScale;
   if(duration&&(duration.end-duration.start===8||duration.end-duration.start===4)){const view=new DataView(data.buffer);if(duration.end-duration.start===8)view.setFloat64(duration.start,value);else view.setFloat32(duration.start,value);return new Blob([data],{type:blob.type});}
   const field=new Uint8Array(11);field.set([0x44,0x89,0x88]);new DataView(field.buffer).setFloat64(3,value);
   const header=new Uint8Array([0x15,0x49,0xa9,0x66]),payload=data.slice(info.start,info.end),prefix=data.slice(0,info.offset);
   // The segment size may have been finite; preserve its header width using an
   // unknown-size marker, as produced by MediaRecorder itself.
   for(let n=0;n<segment.sizeLength;n++)prefix[segment.sizeOffset+n]=n===0?(1<<(9-segment.sizeLength))-1:255;
   return new Blob([prefix,header,size(payload.length+field.length),payload,field,data.slice(info.end)],{type:blob.type});
  }catch{return blob;}
 }
 function init({capture}){
  const dialog=document.createElement('dialog');dialog.id='recording-dialog';dialog.setAttribute('aria-labelledby','recording-title');
  dialog.innerHTML='<div class="recording-heading"><h2 id="recording-title">录像与播放</h2><button id="recording-close" class="button" type="button">关闭</button></div><p class="syntax-note">按存档时间线回放并导出游戏界面，包括编辑区、函数库和图示。使用隔离的只读界面，不修改当前存档，不继续计算。旧时段仅按保留状态重建，未记录的屏幕画面无法补回；旧时段缺少滚动位置时按默认工作区展示。</p><div class="recording-actions"><button id="recording-current" class="button" type="button">使用当前存档历史</button><button id="recording-import" class="button" type="button">选择JSON存档录像</button><input id="recording-archive" type="file" accept=".json,application/json" hidden></div><label>录像内容<select id="recording-content"><option value="timeline" selected>整个存档时间线（所有已记录时段）</option><option value="history">仅此计算的归约轨迹（原功能）</option></select></label><p id="recording-source" class="syntax-note"></p><section aria-label="历史实时预览"><div id="recording-interface-mount"></div><canvas id="recording-canvas" width="1280" height="720" aria-label="录像输出画布" hidden></canvas><div class="recording-actions"><button id="recording-play" class="button" type="button">播放历史</button><button id="recording-previous" class="button" type="button">上一帧</button><button id="recording-next" class="button" type="button">下一帧</button><label>每步时长<select id="recording-speed"><option value="100">0.1秒</option><option value="250">0.25秒</option><option value="500" selected>0.5秒</option><option value="1000">1秒</option><option value="2000">2秒</option></select></label><button id="recording-export" class="button primary" type="button">导出完整录像 ↓</button><button id="recording-cancel" class="button danger" type="button" hidden>取消录制</button></div><label class="recording-timeline">时间定位 · <output id="recording-step">0 / 0</output><span id="recording-time"></span><input id="recording-seek" type="range" min="0" max="0" step="1" value="0"></label><details><summary>查看该帧完整表达式</summary><pre id="recording-expression"></pre></details><details id="recording-workspace-details"><summary>查看该时间点完整存档内容</summary><pre id="recording-workspace"></pre></details></section><p id="recording-status" role="status"></p><section class="recording-player" aria-label="视频播放"><h3>视频播放</h3><div class="recording-actions"><button id="recording-open-video" class="button" type="button">打开视频</button><button id="recording-save-video" class="button" type="button" disabled>保存刚生成的视频 ↓</button><label>播放倍速<select id="recording-rate"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label><input id="recording-video-file" type="file" accept="video/*,.webm,.mp4,.ogv" hidden></div><p id="recording-video-name" class="syntax-note">可打开刚导出的录像，也可选择本地视频。</p><video id="recording-video" controls playsinline preload="metadata"></video></section>';
  document.body.append(dialog);const $=id=>dialog.querySelector('#recording-'+id),canvas=$('canvas'),video=$('video'),interfaceView=root.LambdaInterfaceVideo.create($('interface-mount'));
  let selectedArchive=null,shownFrame=null,source=null,cursor=0,model=null,playing=false,job=null,recording=false,activeStream=null,videoURL=null,generated=null,generationName='';
  function status(text){$('status').textContent=text;}
  function controls(){for(const id of ['current','import','speed','content'])$(id).disabled=!!job;for(const id of ['previous','next','export'])$(id).disabled=!source||!!job;$('seek').disabled=!source||recording;$('play').disabled=!source||recording||!!job&&!playing;$('play').textContent=playing?'暂停历史':'播放历史';$('cancel').hidden=!recording;$('save-video').disabled=!generated;}
  function update(frame){shownFrame=frame;cursor=frame.index;$('step').textContent=cursor+' / '+source.total;$('seek').value=cursor;$('expression').textContent=frame.term?C.format(frame.term):'尚未转换成图示';$('time').textContent=frame.time?' · '+new Date(frame.time).toLocaleString('zh-CN')+(frame.note?' · '+frame.note:''):'';if($('workspace-details').open)inspectWorkspace();}
  function inspectWorkspace(){const frame=shownFrame;if(!frame)return;$('workspace').textContent=frame.workspace?JSON.stringify({...frame.workspace,savedAt:new Date(frame.time).toISOString()},null,2):'此来源只有单次归约轨迹，没有存档时间线。';}
  function layout(frame){return frame.term?D.layout(frame.term,null,source.palette,source.names):{lines:[],labels:[],width:140,height:140};}
  function caption(frame){return {text:$('expression').textContent,workspace:frame.workspace,time:frame.time,step:frame.step};}
  async function paint(frame,signal){update(frame);await interfaceView.render(frame,selectedArchive,0,signal);await interfaceView.capture(canvas,signal);}
  function cancel(){playing=false;job?.abort();activeStream?.getTracks().forEach(track=>track.stop());controls();}
  async function seek(target){cancel();if(!source)return;const controller=new AbortController();job=controller;controls();try{await paint(await source.frame(target,{signal:controller.signal}),controller.signal);}catch(error){if(!controller.signal.aborted)status(error.message);}finally{if(job===controller){job=null;controls();}}}
  async function use(snapshot,label){cancel();const controller=new AbortController();job=controller;controls();try{snapshot=await snapshot;controller.signal.throwIfAborted();selectedArchive=snapshot;const {recordingTimeline,...single}=snapshot;const next=history($('content').value==='timeline'?snapshot:single);source=next;model=null;interfaceView.resetOutput();$('seek').max=source.total;await paint(await source.frame(0,{signal:controller.signal}),controller.signal);$('source').textContent=label+' · '+(source.timePoints?'整个存档：'+source.timePoints+'个已记录时间点、'+(source.total+1)+'帧':'仅此计算：'+source.total+'步（旧时段未记录）');status('可按时间定位、回放或导出；不自动归约或生成未来状态。录制期间请保持页面在前台。');}catch(error){if(!controller.signal.aborted)status(error.message);}finally{if(job===controller){job=null;controls();}}}
  const wait=(ms,signal)=>new Promise((resolve,reject)=>{signal.throwIfAborted();const timer=setTimeout(done,ms);function done(){signal.removeEventListener('abort',abort);resolve();}function abort(){clearTimeout(timer);reject(signal.reason);}signal.addEventListener('abort',abort,{once:true});});
  async function animate(frame,ms,signal){
    update(frame);await interfaceView.render(frame,selectedArchive,ms,signal);const started=performance.now();
    if(recording){do{await interfaceView.capture(canvas,signal);if(performance.now()-started>=ms)break;await wait(1000/15,signal);}while(true);}
    else await wait(ms,signal);
    await interfaceView.capture(canvas,signal);
  }
  function openVideo(blob,name){video.pause();video.removeAttribute('src');video.load();if(videoURL)URL.revokeObjectURL(videoURL);videoURL=URL.createObjectURL(blob);video.src=videoURL;video.playbackRate=Number($('rate').value);$('video-name').textContent=name;video.load();}
  async function saveGenerated(){if(!generated)return;await root.LambdaDownload.saveBlob(generationName,generated);}
  async function run(exporting){
   if(playing){cancel();return;}if(!source||job)return;
   const type=exporting?recordingType():null;if(exporting&&(!type||!canvas.captureStream)){status('当前浏览器不支持视频录制，仍可播放历史；请用支持画布录制的浏览器导出。');return;}
   const controller=new AbortController(),signal=controller.signal;job=controller;playing=true;recording=exporting;controls();let recorder,stream,chunks=[],stopped,started=0,failure=null,ending=null;
   try{
    if(exporting||cursor===source.total)await paint(await source.frame(0,{signal}),signal);
    const ms=Number($('speed').value);
    if(exporting){
     stream=canvas.captureStream(30);activeStream=stream;recorder=new root.MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4000000});
     stopped=new Promise(resolve=>{recorder.onstop=resolve;});recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};recorder.onerror=event=>{failure=event.error??Error('视频编码失败。');controller.abort(failure);};recorder.start(1000);started=performance.now();
     status('正在录制第0 / '+source.total+'步，可在上方实时查看。');await wait(ms,signal);
    }
    for(let i=cursor+1;i<=source.total;i++){
     const frame=await source.frame(i,{signal});await animate(frame,ms,signal);status((exporting?'正在录制':'正在播放')+'第'+i+' / '+source.total+'步');
    }
    if(exporting){await wait(ms,signal);recorder.stop();await stopped;signal.throwIfAborted();const blob=await withDuration(new Blob(chunks,{type:recorder.mimeType}),performance.now()-started);signal.throwIfAborted();if(!blob.size)throw Error('视频没有生成有效内容，请重试。');generated=blob;generationName='lambda-history-'+new Date().toISOString().replace(/[:.]/g,'-')+(blob.type.includes('mp4')?'.mp4':'.webm');openVideo(generated,generationName);status('全部'+(source.total+1)+'帧已录制，正在保存视频。');await saveGenerated();status('完整录像已生成并请求保存，可在下方播放或再次保存。');}
    else status('历史播放完毕。');
   }catch(error){ending=failure?'录像失败：'+failure.message:signal.aborted?(exporting?'录制已取消，未导出不完整视频。':'已暂停，可继续播放或拖动查看。'):'操作失败：'+error.message;}
   finally{if(recorder&&started){if(recorder.state!=='inactive')recorder.stop();await stopped;}stream?.getTracks().forEach(track=>track.stop());if(activeStream===stream)activeStream=null;chunks=[];if(job===controller){if(signal.aborted&&dialog.open)await paint(await source.frame(cursor));if(job===controller){job=null;playing=false;recording=false;controls();if(ending)status(ending);}}}
  }
  function show(mode){dialog.showModal();if(mode!=='video'){try{use(capture(),'当前存档（打开时的历史）');}catch(error){status(error.message);}}else{controls();$('open-video').focus();}}
  $('close').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{cancel();video.pause();});
  document.getElementById('export-recording').addEventListener('click',()=>show('history'));document.getElementById('play-recording').addEventListener('click',()=>show('video'));
  $('current').addEventListener('click',()=>use(capture(),'当前存档（重新读取的历史）'));
  $('import').addEventListener('click',()=>$('archive').click());
  $('archive').addEventListener('change',async()=>{const file=$('archive').files[0];if(!file)return;try{const snapshot=root.LambdaSnapshot.readArchive(await file.text());await use(snapshot,file.name);}catch(error){status(error.message);}finally{$('archive').value='';}});
  $('workspace-details').addEventListener('toggle',()=>{if($('workspace-details').open)inspectWorkspace();});
  $('content').addEventListener('change',()=>{if(selectedArchive)use(selectedArchive,'所选存档');});
  $('play').addEventListener('click',()=>{if(playing)cancel();else run(false);});$('export').addEventListener('click',()=>run(true));$('cancel').addEventListener('click',cancel);
  $('previous').addEventListener('click',()=>seek(Math.max(0,cursor-1)));$('next').addEventListener('click',()=>seek(Math.min(source.total,cursor+1)));$('seek').addEventListener('input',()=>seek(Number($('seek').value)));
  $('open-video').addEventListener('click',()=>$('video-file').click());$('video-file').addEventListener('change',()=>{const file=$('video-file').files[0];if(file){openVideo(file,file.name);$('video-file').value='';}});
  $('save-video').addEventListener('click',()=>saveGenerated().catch(error=>status(error.message)));$('rate').addEventListener('change',()=>{video.playbackRate=Number($('rate').value);});
  video.addEventListener('error',()=>{$('video-name').textContent='视频无法播放：文件损坏，或此浏览器不支持该视频编码。请选择其他视频。';});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)cancel();});root.addEventListener('pagehide',()=>{cancel();video.pause();if(videoURL)URL.revokeObjectURL(videoURL);});
  controls();return {show};
 }
 const API={history,timelineHistory,tracks,scene,draw,recordingType,withDuration,init};root.LambdaHistoryVideo=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
