const test=require('node:test'),assert=require('node:assert/strict');
const models=[require('../src/models/ListeningSession'),require('../src/models/TrackListen')];
const {ensureIndexes,verifyReady}=require('../src/services/listening-index.service');
function fixture(){const state=new Map();return{state,db:{listCollections({name}){return{toArray:async()=>state.has(name)?[{name,type:'collection',options:{}}]:[]};},async createCollection(name){state.set(name,[{name:'_id_',key:{_id:1},v:2}]);},collection(name){return{listIndexes:()=>({toArray:async()=>structuredClone(state.get(name))}),createIndex:async(key,options)=>{state.get(name).push({key,...options});}};}}};}
test('listening readiness is dry-run by default, additive, and creates exactly six declared indexes',async()=>{
 const f=fixture();assert.equal((await ensureIndexes(f.db)).ready,false);assert.equal(f.state.size,0);await assert.rejects(verifyReady(f.db));
 const first=await ensureIndexes(f.db,{apply:true,requireReady:true});assert.equal(first.ready,true);assert.equal(first.collections.flatMap(r=>r.createdIndexes).length,6);
 const before=structuredClone([...f.state]);const repeat=await ensureIndexes(f.db,{apply:true});assert.equal(repeat.collections.flatMap(r=>r.createdIndexes).length,0);assert.deepEqual([...f.state],before);await verifyReady(f.db);
});
for(const [label,patch]of[['unique',{unique:false}],['TTL',{expireAfterSeconds:99}],['hidden',{hidden:true}],['collation',{collation:{locale:'en'}}]])test('listening provisioning rejects incompatible '+label+' without replacing indexes',async()=>{
 const f=fixture();await ensureIndexes(f.db,{apply:true});const name=models[0].collection.name,index=f.state.get(name)[label==='TTL'?2:1];Object.assign(index,patch);const before=structuredClone([...f.state]);await assert.rejects(ensureIndexes(f.db,{apply:true}));assert.deepEqual([...f.state],before);
});
test('listening indexes enforce cross-process daily/account scope and expire raw analytics separately',()=>{
 const sessions=models[0].schema.indexes(),listens=models[1].schema.indexes();assert.deepEqual(sessions[0][0],{userId:1,requestId:1});assert.equal(sessions[0][1].unique,true);assert.deepEqual(listens[0][0],{userId:1,trackId:1,day:1});assert.equal(listens[0][1].unique,true);assert.equal(listens.at(-1)[1].expireAfterSeconds,0);
});
test('Swagger documents separate authenticated session/dashboard endpoints and optional-auth charts',()=>{
 const spec=require('../src/config/swagger');for(const name of ['/api/insights/sessions','/api/insights/sessions/{sessionId}/heartbeat','/api/insights/mine','/api/insights/charts'])assert.ok(spec.paths[name]);assert.ok(spec.paths['/api/insights/mine'].get.security[0].bearerAuth);assert.equal(spec.paths['/api/insights/sessions'].post.requestBody.content['application/json'].schema.additionalProperties,false);const chart=spec.paths['/api/insights/charts'].get;assert.match(chart.summary,/30 UTC/);const days=chart.parameters.find(p=>p.name==='days');assert.deepEqual(days.schema.enum,[7,30]);assert.equal(days.schema.default,30);
});
