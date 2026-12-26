const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),Trace=require('../src/trace.js'),F=require('../src/function-reduction.js'),V=require('../src/history-video.js'),S=require('../src/snapshot.js'),Default=require('../src/default-state.js');
const snapshot=(original,choices,definitions=[])=>({session:{original,steps:choices.length,choices:choices.map((c,i)=>[i,c]),functionDefinitions:definitions},view:{}});
test('recording replays every actual path including manual, right-first and function expansion',async()=>{
 const original=C.parse('(λx.x) ((λa.a) z)'),s=snapshot(original,[['arg'],[]]),h=V.history(s);
 assert.equal(h.total,2);assert.ok(C.equal((await h.frame(0)).term,original));assert.equal(C.format((await h.frame(1)).term),'(λx.x) z');assert.equal(C.format((await h.frame(2)).term),'z');assert.equal(C.format((await h.frame(0)).term),C.format(original));assert.equal(C.format((await h.frame(2)).term),'z');
 const expanded=V.history(snapshot(C.parse('mine q'),[{unfold:['fn']},[]],[{name:'mine',term:C.parse('λx.x')}]));
 assert.equal((await expanded.frame(1)).change.kind,'unfold');assert.equal(C.format((await expanded.frame(2)).term),'q');
 const right=V.history(snapshot(C.parse('((λa.a) x) ((λb.b) y)'),['normal:right','normal:right']));assert.equal(C.format((await right.frame(1)).term),'(λa.a) x y');assert.equal(C.format((await right.frame(2)).term),'x y');
});
test('recording owns its choices, does not change a save, and rejects missing or impossible history',async()=>{
 const s=snapshot(C.parse('(λx.x) z'),[[]]),before=JSON.stringify(s),h=V.history(s);s.session.choices[0][1].push('arg');assert.equal(C.format((await h.frame(1)).term),'z');s.session.choices[0][1].pop();assert.equal(JSON.stringify(s),before);
 await assert.rejects(h.frame(2),/超出/);const controller=new AbortController();controller.abort();await assert.rejects(h.frame(0,{signal:controller.signal}),{name:'AbortError'});
 assert.throws(()=>V.history({session:{original:null}}),/图示历史/);await assert.rejects(V.history(snapshot(C.parse('x'),[null])).frame(1),/无法重放/);
});
test('long recordings walk forward once and read JSON without replaying or replacing the current save',async()=>{
 let term=C.V('z');for(let i=0;i<80;i++)term=C.A(C.parse('λx.x'),term);
 const h=V.history(snapshot(term,Array(80).fill(null))),step=C.step;let calls=0;C.step=(...args)=>{calls++;return step(...args);};
 try{for(let i=0;i<=80;i++)await h.frame(i);assert.equal(calls,80);}finally{C.step=step;}
 const state=Default.create();state.session={original:C.parse('(λx.x) z'),steps:1,dirty:false,halt:''};const archive=S.encode(state),decoded=S.readArchive(archive);assert.equal(decoded.session.steps,1);assert.equal(C.format((await V.history(decoded).frame(1)).term),'z');assert.throws(()=>S.readArchive('not json'),/JSON/);
});
test('recording types use actual codec detection and gracefully report unsupported devices',()=>{
 assert.equal(V.recordingType({isTypeSupported:t=>t==='video/mp4'}),'video/mp4');assert.equal(V.recordingType({isTypeSupported:()=>false}),null);assert.equal(V.recordingType(null),null);
});
test('WebM duration is stored in ticks without changing video frame bytes',async()=>{
 const header=[0x1a,0x45,0xdf,0xa3,0x80],segment=[0x18,0x53,0x80,0x67,0xff],info=[0x15,0x49,0xa9,0x66,0x87,0x2a,0xd7,0xb1,0x83,0x0f,0x42,0x40],cluster=[0x1f,0x43,0xb6,0x75,0x83,1,2,3];
 const blob=await V.withDuration(new Blob([new Uint8Array([...header,...segment,...info,...cluster])],{type:'video/webm'}),2500),bytes=new Uint8Array(await blob.arrayBuffer());
 assert.deepEqual([...bytes.slice(-8)],cluster);const start=bytes.findIndex((n,i)=>n===0x44&&bytes[i+1]===0x89&&bytes[i+2]===0x88);assert.ok(start>0);assert.equal(new DataView(bytes.buffer).getFloat64(start+3),2500);
 const bad=new Blob(['not a webm'],{type:'video/webm'});assert.equal(await V.withDuration(bad,1),bad);
 const mp4=new Blob(['mp4'],{type:'video/mp4'});assert.equal(await V.withDuration(mp4,1),mp4);
});
