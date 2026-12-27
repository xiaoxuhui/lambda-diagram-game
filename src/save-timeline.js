(function(root){
 'use strict';
 const DB='lambda-save-timeline-v1',STORE='events',bad=new Set(['__proto__','prototype','constructor']);
 const token=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random();
 function fields(snapshot,cache=new WeakMap()){
  const out={};function encode(value,key){if(value&&typeof value==='object'&&(value.type||key==='functions')){if(!cache.has(value))cache.set(value,JSON.stringify(value));return cache.get(value);}return JSON.stringify(value);}
  for(const [key,value]of Object.entries(snapshot)){if(['savedAt','session','view','recordingTimeline','term','trace','history','checkpointText','hasSession'].includes(key))continue;const text=encode(value,key);if(text!==undefined)out[key]=text;}
  for(const group of ['session','view'])for(const [key,value]of Object.entries(snapshot[group]??{})){const text=encode(value,key);if(text!==undefined)out[group+'.'+key]=text;}
  return out;
 }
 function patch(previous,current){return {set:Object.fromEntries(Object.entries(current).filter(([key,value])=>previous?.[key]!==value)),remove:previous?Object.keys(previous).filter(key=>!(key in current)):[]};}
 function apply(previous,entry){const result={...(entry.reset?{}:previous)};for(const key of entry.remove)delete result[key];Object.assign(result,entry.set);return result;}
 function inflate(flat,time){const result={session:{},view:{},savedAt:new Date(time).toISOString()};for(const [path,value]of Object.entries(flat)){const parts=path.split('.'),target=parts.length===2?result[parts[0]]:result;Object.defineProperty(target,parts.at(-1),{value:JSON.parse(value),enumerable:true,writable:true,configurable:true});}return result;}
 function validate(raw){
  if(!raw||raw.version!==1||!Array.isArray(raw.entries))throw Error('存档时间线格式不正确。');
  const writers=new Set();for(const entry of raw.entries){
   if(!entry||typeof entry.writer!=='string'||!Number.isFinite(entry.time)||Math.abs(entry.time)>8640000000000000||typeof entry.reset!=='boolean'||!entry.set||typeof entry.set!=='object'||Array.isArray(entry.set)||!Array.isArray(entry.remove))throw Error('存档时间点不完整。');
   if(!writers.has(entry.writer)&&!entry.reset)throw Error('存档时间线缺少起始状态。');writers.add(entry.writer);
   for(const key of [...Object.keys(entry.set),...entry.remove]){if(typeof key!=='string')throw Error('时间线字段不合法。');const parts=key.split('.');if(parts.some(part=>bad.has(part))||parts.length>2||parts.length===2&&!['session','view'].includes(parts[0])||parts.length===1&&['session','view'].includes(parts[0]))throw Error('时间线字段不合法。');}
   for(const text of Object.values(entry.set)){if(typeof text!=='string')throw Error('时间线数据不合法。');try{JSON.parse(text);}catch{throw Error('时间线数据不是JSON。');}}
  }
  return {version:1,entries:raw.entries.map(({writer,time,reset,set,remove,label})=>({writer,time,reset,set:{...set},remove:remove.slice(),...(typeof label==='string'?{label}:{})}))};
 }
 function* snapshots(raw){const states=new Map();for(const entry of raw.entries){const next=apply(states.get(entry.writer),entry);states.set(entry.writer,next);yield {snapshot:inflate(next,entry.time),time:entry.time,label:entry.label??''};}}
 function scopeKey(href){const url=new URL(href);return JSON.stringify([url.pathname.includes('/versions/')?url.pathname:'main',url.searchParams.get('recover')??null]);}
 function create({href=root.location.href,status=()=>{}}={}){
  const scope=scopeKey(href),writer=token(),cache=new WeakMap(),memory=[];let previous=null,queue=Promise.resolve(),db=null,failed=false;
  const ready=new Promise(resolve=>{try{const request=root.indexedDB.open(DB,1);request.onupgradeneeded=()=>{const store=request.result.createObjectStore(STORE,{keyPath:'id',autoIncrement:true});store.createIndex('scope','scope');};request.onsuccess=()=>{db=request.result;db.onversionchange=()=>db.close();resolve();};request.onerror=()=>{failed=true;status('时间线暂不能持久保存，本页记录仍可导出。',true);resolve();};}catch{failed=true;status('时间线暂不能持久保存，本页记录仍可导出。',true);resolve();}});
  function write(entries){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');for(const entry of entries)tx.objectStore(STORE).add({...entry,scope});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error??Error('时间线写入失败。'));tx.onabort=tx.onerror;});}
  function enqueue(entries){queue=queue.then(async()=>{await ready;if(!db||failed){memory.push(...entries);return;}try{await write(entries);}catch{failed=true;memory.push(...entries);status('时间线写入失败，后续记录暂留本页，请导出存档。',true);}});return queue;}
  function record(snapshot,{time=Date.now(),label=''}={}){const current=fields(snapshot,cache),change=patch(previous,current);if(previous&&!Object.keys(change.set).length&&!change.remove.length)return queue;const entry={writer,time,reset:previous===null,...change,label};previous=current;return enqueue([entry]);}
  async function list(){await ready;await queue;let saved=[];if(db)try{saved=await new Promise((resolve,reject)=>{const request=db.transaction(STORE).objectStore(STORE).index('scope').getAll(scope);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}catch{status('无法读取持久时间线，本页记录仍保留。',true);throw Error('无法读取全部持久时间线，已停止导出，原记录未改动。');}return {version:1,entries:[...saved,...memory].map(({writer,time,reset,set,remove,label})=>({writer,time,reset,set,remove,label}))};}
  async function seed(candidates){await ready;const existing=await list();if(existing.entries.length)return;const seen=new Set();for(const item of candidates.filter(Boolean).sort((a,b)=>(Date.parse(a.savedAt)||0)-(Date.parse(b.savedAt)||0))){const key=JSON.stringify(fields(item));if(seen.has(key))continue;seen.add(key);await record(item,{time:Date.parse(item.savedAt)||Date.now(),label:'升级前保留的保存点（中间时段未记录）'});}}
  function importTimeline(raw,stage=()=>{}){
   const archive=validate(raw),names=new Map();
   const entries=archive.entries.map(entry=>({...entry,writer:names.get(entry.writer)??(names.set(entry.writer,token()),names.get(entry.writer))}));
   const importing=queue.then(async()=>{
    await ready;
    if(!db||failed||!entries.length){
     const length=memory.length;
     try{for(const entry of entries)memory.push(entry);stage();}
     catch(error){memory.length=length;throw error;}
    }else await new Promise((resolve,reject)=>{
     const tx=db.transaction(STORE,'readwrite');
     let failure;
     tx.oncomplete=resolve;
     tx.onabort=()=>reject(failure??Error('导入时间线失败。'+(tx.error?.message??'')));
     // Stage the workspace only after all additions succeed, while they can still abort.
     const abort=error=>{failure=error;tx.abort();};
     try{
      const store=tx.objectStore(STORE);
      let last;
      for(const entry of entries)last=store.add({...entry,scope});
      last.onsuccess=()=>{try{stage();}catch(error){abort(error);}};
     }catch(error){abort(error);}
    });
    previous=null;
   });
   queue=importing.catch(()=>{});
   return importing;
  }
  function clear(stage=()=>{}){
   // The next record must be a full snapshot, even if it arrives during the IndexedDB transaction.
   previous=null;
   const clearing=queue.then(async()=>{
    await ready;
    if(db)await new Promise((resolve,reject)=>{
     const tx=db.transaction(STORE,'readwrite');
     // Stage localStorage only after the last cursor, while this transaction
     // can still abort. A failed stage must not commit any cursor deletions.
     let failure;
     tx.oncomplete=resolve;
     tx.onabort=()=>reject(failure??Error('时间线重置失败。'+(tx.error?.message??'')));
     const request=tx.objectStore(STORE).index('scope').openCursor(scope);
     request.onsuccess=()=>{
       try{
         const cursor=request.result;
         if(cursor){cursor.delete();cursor.continue();}
         else stage();
       }catch(error){failure=error;tx.abort();}
     };
    });
    else stage();
    memory.length=0;
   });
   // Report a reset error to the caller without blocking subsequent saves.
   queue=clearing.catch(()=>{});
   return clearing;
  }
  return {ready,record,list,seed,importTimeline,clear};
 }
 const API={fields,patch,apply,inflate,validate,snapshots,scopeKey,create};root.LambdaSaveTimeline=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
