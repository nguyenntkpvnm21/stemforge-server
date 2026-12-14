const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
process.env.JWT_SECRET = 'isolated-listening-tests-not-a-real-secret';
const Session = require('../src/models/ListeningSession'), Listen = require('../src/models/TrackListen'), Track = require('../src/models/Track'), User = require('../src/models/User');
const service = require('../src/services/listening.service');
const insights = require('../src/services/insights.service');
const A = '507f1f77bcf86cd799439011', B = '507f1f77bcf86cd799439012', T = '507f1f77bcf86cd799439013';
const initial = new Date('2026-12-13T12:00:00Z');
const clone = value => structuredClone(value);
function fixture(t) {
  let rows = [], events = [], currentSession; const config = { visible:true, owner:A, duration:40, fail:false, duplicate:false, saves:0 };
  const query = op => ({ select(){return this;}, lean(){return this;}, session(s){assert.equal(s,currentSession);return this;}, exec:async()=>op() });
  t.mock.method(Track,'findOne',()=>query(()=>config.visible?{artistId:config.owner,stems:[{duration:config.duration}]}:null));
  t.mock.method(Track,'findOneAndUpdate',(filter,_patch,{session})=>{config.parentFilter=filter;assert.equal(session,currentSession);return query(()=>config.visible?{_id:T}:null);});
  const document = row => ({...clone(row), async save({session}) { assert.equal(session,currentSession);config.saves++;const i=rows.findIndex(r=>r._id===this._id);const plain={...this};delete plain.save;rows[i]=clone(plain); } });
  t.mock.method(Session,'findOne',filter=>query(()=>{const row=rows.find(r=>(!filter._id||r._id===String(filter._id))&&r.userId===String(filter.userId)&&(!filter.requestId||r.requestId===filter.requestId));return row?document(row):null;}));
  t.mock.method(Session,'create',async values=>{const row={...values,userId:String(values.userId),trackId:String(values.trackId),_id:new mongoose.Types.ObjectId().toString(),progressMs:0,reportedMs:0,seq:0,qualifiedAt:null,counted:false};rows.push(clone(row));return document(row);});
  t.mock.method(Listen,'updateOne',async(filter,update,{session})=>{assert.equal(session,currentSession);if(config.fail)throw new Error('fixture DB failure');if(config.duplicate){config.duplicate=false;throw Object.assign(new Error('track_listener_day duplicate'),{code:11000});}const found=events.find(r=>Object.keys(filter).every(k=>String(r[k])===String(filter[k])));if(!found)events.push(clone({...filter,...update.$setOnInsert}));return{upsertedCount:found?0:1};});
  t.mock.method(mongoose.connection,'transaction',async action=>{const before=clone(rows),prior=clone(events);currentSession={isolated:true};try{return await action(currentSession);}catch(e){rows=before;events=prior;throw e;}finally{currentSession=null;}});
  return { config, rows:()=>rows, events:()=>events,
    start:(user=B,id=randomUUID(),now=initial)=>service.start(user,{trackId:T,requestId:id},now),
    beat:(id,seq,playedMs,ms,user=B)=>service.heartbeat(user,id,{seq,playedMs},new Date(+initial+ms)) };
}
for (const [duration,expected] of [[40,30000],[30,30000],[20,16000],[5,4000],[.25,200]]) test('qualification threshold for '+duration+' seconds',()=>assert.equal(service.threshold(duration),expected));
test('session start/retry is account-scoped, owner playback is eligible, private access is denied',async t=>{
 const f=fixture(t),key=randomUUID(),first=await f.start(B,key);assert.equal(first.thresholdMs,30000);assert.equal((await f.start(B,key)).sessionId,first.sessionId);assert.equal(f.rows().length,1);
 assert.equal((await f.start(A)).eligible,true);assert.equal(f.rows().length,2);
 const other=await f.start(T,key);assert.notEqual(other.sessionId,first.sessionId);
 f.config.visible=false;await assert.rejects(f.start(),{status:404});
});
test('elapsed server time and 10s cap prevent immediate or unbounded client credit',async t=>{
 const f=fixture(t),s=await f.start();let row=await f.beat(s.sessionId,1,30000,0);assert.equal(row.progressMs,0);
 row=await f.beat(s.sessionId,2,60000,60000);assert.equal(row.progressMs,10000);assert.equal(row.qualified,false);assert.equal(f.events().length,0);
});
test('qualified listening creates one daily receipt; exact retries and later heartbeats never increment it',async t=>{
 const f=fixture(t),s=await f.start();await f.beat(s.sessionId,1,10000,10000);await f.beat(s.sessionId,2,20000,20000);
 const row=await f.beat(s.sessionId,3,30000,30000);assert.equal(row.qualified,true);assert.equal(row.counted,true);assert.equal(f.events().length,1);
 assert.deepEqual(await f.beat(s.sessionId,3,30000,31000),row);await f.beat(s.sessionId,4,40000,40000);assert.equal(f.events().length,1);
});
test('new sessions/other tabs for the same account and UTC day do not inflate ranking',async t=>{
 const f=fixture(t);
 for(let i=0;i<2;i++){const s=await f.start();for(let n=1;n<=3;n++)await f.beat(s.sessionId,n,n*10000,n*10000);}
 assert.equal(f.events().length,1);assert.equal(f.rows()[1].counted,false);
 const s=await f.start(T);for(let n=1;n<=3;n++)await f.beat(s.sessionId,n,n*10000,n*10000,T);assert.equal(f.events().length,2);
});
test('account isolation, sequence gaps, decreasing cumulative time and expiry are rejected',async t=>{
 const f=fixture(t),s=await f.start();await assert.rejects(f.beat(s.sessionId,1,10000,10000,A),{status:404});
 await assert.rejects(f.beat(s.sessionId,2,10000,10000),{status:409});await f.beat(s.sessionId,1,10000,10000);
 await assert.rejects(f.beat(s.sessionId,2,9000,20000),{status:409});await assert.rejects(f.beat(s.sessionId,2,20000,31*60000),{status:410});
});
test('rollback preserves progress and prevents a receipt if qualification fails; retry resolves only the known daily duplicate',async t=>{
 const f=fixture(t),s=await f.start();await f.beat(s.sessionId,1,10000,10000);await f.beat(s.sessionId,2,20000,20000);
 f.config.fail=true;await assert.rejects(f.beat(s.sessionId,3,30000,30000));assert.equal(f.rows()[0].progressMs,20000);assert.equal(f.events().length,0);
 f.config.fail=false;f.config.duplicate=true;assert.equal((await f.beat(s.sessionId,3,30000,30000)).qualified,true);assert.equal(f.events().length,1);
 assert.equal(service.ownDuplicate({code:11000,message:'other_index'},'track_listener_day'),false);
});
test('private/deleted Track is rechecked before every heartbeat and never receives a qualified receipt',async t=>{
 const f=fixture(t),s=await f.start();f.config.visible=false;await assert.rejects(f.beat(s.sessionId,1,10000,10000),{status:404});assert.equal(f.events().length,0);
});
test('UTC chart window includes exactly seven calendar dates',()=>{
 const period=insights.period(7,new Date('2026-12-13T00:00:01Z'));assert.equal(period.start.toISOString(),'2026-12-07T00:00:00.000Z');assert.equal(period.timezone,'UTC');
});
test('dashboard binds ownership in Mongo aggregation, fills zeros and compares previous period',async t=>{
 let pipeline;t.mock.method(Track,'aggregate',value=>{pipeline=value;return{exec:async()=>[{summary:[{tracks:2,publicTracks:1,likes:3,listens:2}],daily:[{_id:'2026-12-12',value:2},{_id:'2026-12-01',value:4}],topTracks:[]}]} });
 const r=await insights.dashboard(A,7,initial);assert.equal(String(pipeline[0].$match.artistId),A);assert.equal(r.data.daily.length,7);assert.equal(r.data.daily[0].listens,0);assert.equal(r.data.summary.previousListens,4);assert.equal(r.data.summary.privateTracks,1);
});
test('empty charts filter visibility before both data and total and never query response authors',async t=>{
 let pipeline;t.mock.method(Listen,'aggregate',value=>{pipeline=value;return{exec:async()=>[{rows:[],total:[]}]}});
 const r=await insights.charts({page:2,limit:12},null,initial);const visibility=pipeline.findIndex(stage=>stage.$match?.['track.isPublic']===true),facet=pipeline.findIndex(stage=>stage.$facet);assert.ok(visibility>=0&&facet>visibility);assert.deepEqual(r.data,[]);assert.equal(r.pagination.total,0);
});
async function http(t) {
 const express=require('express'),app=express();app.use(express.json());t.mock.method(User,'findById',async id=>String(id)===B?{_id:B,sessionVersion:0}:null);
 let calls=0;const chartInputs=[];t.mock.method(service,'start',async()=>{calls++;return{eligible:true,sessionId:T,thresholdMs:30000,progressMs:0,seq:0,qualified:false,counted:false};});t.mock.method(service,'heartbeat',async()=>{calls++;return{qualified:false};});
 t.mock.method(insights,'dashboard',async()=>{calls++;return{data:{}};});t.mock.method(insights,'charts',async(...args)=>{calls++;chartInputs.push(args);return{data:[],pagination:{total:0}};});
 delete require.cache[require.resolve('../src/routes/insights.routes')];app.use('/api/insights',require('../src/routes/insights.routes'));app.use(require('../src/middlewares/error.middleware'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));});
 return { chartInputs, calls:()=>calls, async send(method,path,body,auth=true) {const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/insights'+path,{method,headers:{...(auth?{Authorization:'Bearer '+require('../src/config/jwt').createAccessToken(B)}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,headers:r.headers,body:await r.json()};} };
}
test('HTTP routes require auth for writes/dashboard; guest charts stay public with no-store',async t=>{
 const f=await http(t);for(const path of ['/mine','/sessions'])assert.equal((await f.send(path==='/mine'?'GET':'POST',path,undefined,false)).status,401);
 const chart=await f.send('GET','/charts',undefined,false);assert.equal(chart.status,200);assert.equal(chart.headers.get('cache-control'),'no-store');
});
for(const path of ['/mine?days=14','/mine?days=7&days=30','/mine?ownerId='+A,'/mine?days[$ne]=7','/charts?limit=101','/charts?page=1&page=2','/charts?sort=likes'])test('HTTP rejects unsupported/malformed query '+path,async t=>{
 const f=await http(t);assert.equal((await f.send('GET',path)).status,400);assert.equal(f.calls(),0);
});
for(const body of [{trackId:T,requestId:'bad'},{trackId:'wrong',requestId:randomUUID()},{trackId:T,requestId:randomUUID(),userId:A}])test('HTTP rejects invalid session input '+Object.keys(body).join('/'),async t=>{const f=await http(t);assert.equal((await f.send('POST','/sessions',body)).status,400);assert.equal(f.calls(),0);});
for(const body of [{seq:0,playedMs:1},{seq:1,playedMs:-1},{seq:'1',playedMs:10},{seq:1,playedMs:10,trackId:T}])test('HTTP rejects invalid heartbeat input '+JSON.stringify(body),async t=>{const f=await http(t);assert.equal((await f.send('POST','/sessions/'+T+'/heartbeat',body)).status,400);assert.equal(f.calls(),0);});
test('HTTP valid payloads reach the real route/middleware and sanitized errors never expose DB diagnostics',async t=>{
 const f=await http(t);assert.equal((await f.send('POST','/sessions',{trackId:T,requestId:randomUUID()})).status,200);assert.equal((await f.send('POST','/sessions/'+T+'/heartbeat',{seq:1,playedMs:5000})).status,200);
 service.start.mock.mockImplementation(async()=>{throw new Error('fixture-private-db-diagnostic');});const r=await f.send('POST','/sessions',{trackId:T,requestId:randomUUID()});assert.equal(r.status,500);assert.equal(JSON.stringify(r.body).includes('fixture-private-db-diagnostic'),false);
});

for(const path of ['/charts?view=other','/charts?view=popular&view=rising','/charts?q=%00','/charts?genre=%00','/charts?q[$ne]=x','/charts?genre=a&genre=b','/mine?trackId=bad','/mine?trackId='+T+'&trackId='+T])test('HTTP rejects malformed analysis filter before querying '+path,async t=>{const f=await http(t);assert.equal((await f.send('GET',path)).status,400);assert.equal(f.calls(),0);});
test('HTTP forwards literal chart filters and owner Track scope without accepting an owner from client',async t=>{const f=await http(t);let input,account,scope;insights.charts.mock.mockImplementation(async(value,user)=>{input=value;account=String(user);return{data:[]};});insights.dashboard.mock.mockImplementation(async(user,days,now,track)=>{scope={user:String(user),days,track};return{data:{}};});assert.equal((await f.send('GET','/charts?q=%5Bmix%5D&genre=Electronic&view=rising&page=2')).status,200);assert.equal(input.view,'rising');assert.equal(input.page,2);assert.equal(input.filter.isPublic,true);assert.equal(account,B);assert.ok(input.filter.title.$regex.includes('\\['));assert.equal((await f.send('GET','/mine?trackId='+T+'&days=30')).status,200);assert.deepEqual(scope,{user:B,days:30,track:T});});
test('foreign Track analysis is sanitized 404 and does not expose metadata',async t=>{const f=await http(t);insights.dashboard.mock.mockImplementation(async()=>{throw new insights.InsightsError(404,'Track not found.');});const r=await f.send('GET','/mine?trackId='+T);assert.equal(r.status,404);assert.deepEqual(r.body,{message:'Track not found.'});});
test('dashboard aligns previous dates and never sums daily distinct counts as period uniques',async t=>{t.mock.method(Track,'aggregate',()=>({exec:async()=>[{summary:[{tracks:2,publicTracks:1,likes:4,listens:7}],metrics:[{listens:7,previousListens:3,likes:4,listeners:2,previousListeners:1,returningListeners:1}],daily:[{_id:'2026-12-13',value:4,listeners:2},{_id:'2026-12-12',value:3,listeners:2},{_id:'2026-12-06',value:3,listeners:1}],topTracks:[],trackPerformance:[],selection:[]}]}));const r=(await insights.dashboard(A,7,initial)).data;assert.equal(r.summary.listeners,2);assert.equal(r.summary.returningListeners,1);assert.equal(r.summary.privateTracks,1);assert.equal(r.daily.at(-1).previousDay,'2026-12-06');assert.equal(r.daily.at(-1).previousListens,3);assert.equal(r.daily.reduce((n,d)=>n+d.listeners,0),4);});
test('rising applies activity thresholds before pagination and retains public filters',async t=>{let pipeline;t.mock.method(Listen,'aggregate',value=>{pipeline=value;return{exec:async()=>[{rows:[],total:[]}]};});await insights.charts({page:1,limit:12,view:'rising',filter:{isPublic:true,title:{$regex:'literal', $options:'i'}}},null,initial);assert.ok(pipeline.some(s=>s.$match?.listeners?.$gte===2&&s.$match.listens.$gte===3));assert.ok(pipeline.findIndex(s=>s.$match?.delta)<pipeline.findIndex(s=>s.$facet));assert.ok(pipeline.some(s=>s.$match?.['track.title']));});


test('owner self-listening qualifies with the same daily uniqueness and UTC rollover rules',async t=>{
 const f=fixture(t);
 for(let attempt=0;attempt<2;attempt++){
  const start=await f.start(A);
  let row;
  for(let seq=1;seq<=3;seq++)row=await f.beat(start.sessionId,seq,seq*10000,seq*10000,A);
  assert.equal(row.qualified,true);assert.equal(row.counted,attempt===0);
 }
 assert.equal(f.events().length,1);
 assert.equal(f.config.parentFilter.isPublic,true);
 assert.equal(Object.hasOwn(f.config.parentFilter,'artistId'),false);
 const nextDay=86400000,start=await f.start(A,randomUUID(),new Date(+initial+nextDay));
 for(let seq=1;seq<=3;seq++)await f.beat(start.sessionId,seq,seq*10000,nextDay+seq*10000,A);
 assert.equal(f.events().length,2);
 f.config.visible=false;
 await assert.rejects(f.start(A),{status:404});
});


test('charts default to 30 UTC dates with an aligned 30-date comparison',async t=>{
 let pipeline;t.mock.method(Listen,'aggregate',value=>{pipeline=value;return{exec:async()=>[{rows:[],total:[]}]};});
 const r=await insights.charts({page:1,limit:12},null,new Date('2026-12-13T12:00:00Z'));
 assert.equal(r.period.days,30);assert.equal(r.period.start.toISOString(),'2026-11-14T00:00:00.000Z');
 assert.equal(r.comparisonPeriod.start.toISOString(),'2026-10-15T00:00:00.000Z');assert.equal(r.comparisonPeriod.end.toISOString(),'2026-11-13T23:59:59.999Z');
 assert.equal(pipeline[0].$match.qualifiedAt.$gte.toISOString(),r.comparisonPeriod.start.toISOString());
 const sum=pipeline.find(v=>v.$group).$group;assert.equal(sum.listens.$sum.$cond[0].$gte[1].toISOString(),r.period.start.toISOString());
});
test('explicit weekly charts retain seven-date boundaries',async t=>{t.mock.method(Listen,'aggregate',()=>({exec:async()=>[{rows:[],total:[]}]}));const r=await insights.charts({page:1,limit:12,days:7},null,new Date('2026-12-13T12:00:00Z'));assert.equal(r.period.days,7);assert.equal(r.period.start.toISOString(),'2026-12-07T00:00:00.000Z');assert.equal(r.comparisonPeriod.start.toISOString(),'2026-11-30T00:00:00.000Z');});
test('rolling monthly period crosses leap February instead of using a calendar month',()=>{const r=insights.period(30,new Date('2028-03-01T12:00:00Z'));assert.equal(r.start.toISOString(),'2028-02-01T00:00:00.000Z');const normal=insights.period(30,new Date('2026-03-01T12:00:00Z'));assert.equal(normal.start.toISOString(),'2026-01-31T00:00:00.000Z');});
test('unsupported internal chart period is rejected before aggregation',async t=>{let calls=0;t.mock.method(Listen,'aggregate',()=>{calls++;throw Error('must not query');});await assert.rejects(insights.charts({page:1,limit:12,days:14},null,initial),{status:400});assert.equal(calls,0);});
test('HTTP defaults to monthly and forwards explicit weekly/monthly periods without changing public filters',async t=>{const f=await http(t);for(const [query,days] of [['',30],['?days=7',7],['?days=30&page=2&view=rising&genre=Electronic',30]]){const r=await f.send('GET','/charts'+query,undefined,false);assert.equal(r.status,200);const [input,user]=f.chartInputs.at(-1);assert.equal(input.days,days);assert.equal(input.filter.isPublic,true);assert.equal(user,undefined);}});
for(const query of ['days=14','days=0','days=','days=030','days=7.0','days=7&days=30','days[$ne]=7','days[]=30','days=%00'])test('HTTP rejects invalid chart period before DB: '+query,async t=>{const f=await http(t);assert.equal((await f.send('GET','/charts?'+query)).status,400);assert.equal(f.calls(),0);});
