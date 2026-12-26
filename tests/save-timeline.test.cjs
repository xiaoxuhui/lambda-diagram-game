const {test}=require('node:test'),assert=require('node:assert/strict'),T=require('../src/save-timeline.js'),S=require('../src/snapshot.js'),D=require('../src/default-state.js'),C=require('../src/core.js'),V=require('../src/history-video.js');
const state=()=>({...D.create(),savedAt:'2026-12-07T00:00:00.000Z'});
function log(snapshots){let previous=null;return {version:1,entries:snapshots.map((snapshot,i)=>{const flat=T.fields(snapshot),entry={writer:'page',time:1796601600000+i*1000,reset:previous===null,...T.patch(previous,flat)};previous=flat;return entry;})};}
test('timeline retains drafts, functions, different sessions, backwards states, removals and timestamps',()=>{
 const a=state(),b=structuredClone(a);b.draft='first';b.functions=[{name:'mine',term:C.parse('λx.x'),source:'λx.x'}];const c=structuredClone(b);c.draft='second';c.functions=[];delete c.view.palette;
 const archive=T.validate(log([a,b,c])),items=[...T.snapshots(archive)];assert.equal(items[1].snapshot.draft,'first');assert.equal(items[1].snapshot.functions[0].name,'mine');assert.equal(items[2].snapshot.draft,'second');assert.equal(items[2].snapshot.functions.length,0);assert.equal(items[1].time-items[0].time,1000);
 assert.ok(!('session.original' in archive.entries[1].set));assert.equal(archive.entries[1].set.draft,'"first"');
});
test('the video covers all saved sessions and intermediate recorded steps, and never runs past a saved time',async()=>{
 const a=state();a.draft='editing before converting';a.session={original:null,steps:0,dirty:true,halt:''};
 const b=structuredClone(a);b.draft='(λx.x) ((λy.y) q)';b.session={original:C.parse(b.draft),steps:0,dirty:false,halt:''};
 const c=structuredClone(b);c.session.steps=2;
 const d=structuredClone(c);d.draft='(λz.z) r';d.session={original:C.parse(d.draft),steps:0,dirty:false,halt:''};
 const history=V.timelineHistory(log([a,b,c,d]));assert.equal(history.timePoints,4);assert.equal(history.total,4);
 assert.equal((await history.frame(0)).term,null);assert.equal((await history.frame(0)).workspace.draft,a.draft);
 assert.equal(C.format((await history.frame(2)).term),'(λy.y) q');assert.equal(C.format((await history.frame(3)).term),'q');assert.equal(C.format((await history.frame(4)).term),'(λz.z) r');assert.equal((await history.frame(4)).step,0);assert.ok(C.findRedex((await history.frame(4)).term));
 assert.equal((await history.frame(0)).workspace.draft,a.draft);assert.equal(C.format((await history.frame(4)).term),'(λz.z) r');
});
test('page writers remain independent when their chronological events interleave',()=>{
 const first=log([state(),{...state(),draft:'left'}]),second=log([{...state(),draft:'right'}]);second.entries[0].writer='another';const archive={version:1,entries:[first.entries[0],second.entries[0],first.entries[1]]};assert.deepEqual([...T.snapshots(T.validate(archive))].map(point=>point.snapshot.draft),[state().draft,'right','left']);
 assert.notEqual(T.scopeKey('http://localhost/?recover={1+1}'),T.scopeKey('http://localhost/?recover=2'));assert.equal(T.scopeKey('http://localhost/?recover=3'),T.scopeKey('http://localhost/dist/lambda-lab.html?recover=3'));
});
test('JSON archives carry an unbounded event timeline while preserving the existing per-state validation',()=>{
 const base=state(),large=Array.from({length:8},(_,n)=>({...base,draft:String(n)+'x'.repeat(300000)}));const recordingTimeline=log(large),text=JSON.stringify({...JSON.parse(S.encode(base)),recordingTimeline});assert.ok(Buffer.byteLength(text)>S.MAX_BYTES);const restored=S.readArchive(text);assert.equal(restored.recordingTimeline.entries.length,8);assert.equal([...T.snapshots(restored.recordingTimeline)].at(-1).snapshot.draft,large.at(-1).draft);
 const poison=log([base]);poison.entries[0].set['__proto__.polluted']='true';assert.throws(()=>T.validate(poison),/字段不合法/);assert.equal({}.polluted,undefined);
 assert.throws(()=>T.validate({version:1,entries:[{...log([base]).entries[0],reset:false}]}),/起始状态/);
});
test('storage failures retain page-local history, imports remap writers, and deletion removes all events',async()=>{
 const messages=[],journal=T.create({href:'http://localhost/?recover=test',status:message=>messages.push(message)});await journal.record(state());await journal.record({...state(),draft:'next'});assert.equal((await journal.list()).entries.length,2);await journal.importTimeline(log([{...state(),draft:'imported'}]));const all=await journal.list();assert.equal(all.entries.length,3);assert.equal([...T.snapshots(all)].at(-1).snapshot.draft,'imported');await journal.clear();assert.equal((await journal.list()).entries.length,0);assert.ok(messages.length);
});
test('records queued during a timeline clear start a new independently readable history',async()=>{
 const journal=T.create({href:'http://localhost/?recover=clear-race'});
 await journal.record(state());
 const clearing=journal.clear();
 const saving=journal.record({...state(),draft:'after reset'});
 await Promise.all([clearing,saving]);
 const log=T.validate(await journal.list());
 assert.equal(log.entries.length,1);
 assert.equal(log.entries[0].reset,true);
 assert.equal([...T.snapshots(log)][0].snapshot.draft,'after reset');
});
