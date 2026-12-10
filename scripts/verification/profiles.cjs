const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),net=require('node:net');
const {randomBytes,randomUUID}=require('node:crypto'),{once}=require('node:events');
assert.ok(process.argv.length===2||(process.argv.length===3&&process.argv[2]==='--serve'));
for(const k of Object.keys(process.env))if(/^(MONGO|MONGODB|MONGOMS|CLOUDINARY|JWT)_/.test(k))delete process.env[k];
Object.assign(process.env,{NODE_ENV:'test',JWT_SECRET:randomBytes(32).toString('hex'),CLOUDINARY_CLOUD_NAME:'fixture-only',CLOUDINARY_API_KEY:'fixture-only',CLOUDINARY_API_SECRET:'fixture-only',FRONTEND_URL:'http://localhost:5173',ADDITIONAL_FRONTEND_ORIGINS:'',TRUST_PROXY_HOPS:'0',MONGOMS_DOWNLOAD_MIRROR:'https://fastdl.mongodb.org'});
if(process.env.DNS_SERVERS)require('node:dns').setServers(process.env.DNS_SERVERS.split(',').map(x=>x.trim()).filter(Boolean));
const {MongoMemoryReplSet}=require('./track-idempotency/node_modules/mongodb-memory-server'),mongoose=require('mongoose');
mongoose.set('autoIndex',false);mongoose.set('autoCreate',false);
const User=require('../../src/models/User'),Track=require('../../src/models/Track'),Like=require('../../src/models/TrackLike'),Comment=require('../../src/models/TrackComment'),app=require('../../src/app');
const marker=randomBytes(7).toString('hex'),dbName='sf_profiles_'+marker,setName='sf_profiles_rs_'+marker,root=fs.mkdtempSync(path.join(os.tmpdir(),'stemforge-profile-proof-')),dataPath=fs.mkdtempSync(path.join(root,'data-'));
const report={marker,expectedGroups:6,checks:[],cleanup:{},tooling:require('./track-idempotency/node_modules/mongodb-memory-server/package.json').version,requestedMongo:'8.0.34'};
let repl,server,uri,port,hold,watch,a,b,publicTrack,privateTrack;const secrets=[process.env.JWT_SECRET];
async function owned(){
 const u=new URL(uri);assert.equal(u.hostname,'127.0.0.1');assert.equal(u.port,String(port));assert.equal(u.pathname,'/'+dbName);assert.equal(u.searchParams.get('replicaSet'),setName);assert.equal(u.username,'');assert.equal(u.password,'');assert.equal(mongoose.connection.name,dbName);
 const h=await mongoose.connection.db.admin().command({hello:1});assert.equal(h.setName,setName);assert.deepEqual(h.hosts,['127.0.0.1:'+port]);
}
async function send(method,route,account,body){
 const r=await fetch('http://127.0.0.1:'+server.address().port+route,{method,headers:{...(account?{Authorization:'Bearer '+account.token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 return {status:r.status,body:r.status===204?null:await r.json(),headers:r.headers};
}
async function group(name,fn){await fn();report.checks.push({name,status:'passed'});console.log('PASS '+name)}
async function list(account,query=''){const r=await send('GET','/api/users/'+a._id+'/tracks'+query,account);assert.equal(r.status,200);return r.body}
function payload(owner,isPublic,i=0){return {artistId:owner._id,title:'Profile fixture '+i,genre:'Electronic',bpm:96,key:'Am',tags:[marker],isPublic,isDownloadable:false,stems:Array.from({length:4},(_,j)=>({name:['Drums','Bass','Chords','Vocals'][j],audioUrl:'https://profile-fixture.invalid/'+j+'.wav',duration:20,fileSize:320044}))}}
(async()=>{
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));port=sock.address().port;await new Promise(r=>sock.close(r));
 repl=new MongoMemoryReplSet({binary:{version:'8.0.34',checkMD5:true,downloadDir:path.join(os.tmpdir(),'stemforge-mongodb-binary-cache')},replSet:{count:1,name:setName,storageEngine:'wiredTiger',ip:'127.0.0.1'},instanceOpts:[{ip:'127.0.0.1',port,dbPath:dataPath}]});
 await repl.start();await repl.waitUntilRunning();uri=repl.getUri(dbName);
 const u=new URL(uri);assert.equal(u.hostname,'127.0.0.1');assert.equal(u.port,String(port));assert.equal(u.pathname,'/'+dbName);
 await mongoose.connect(uri,{autoIndex:false,autoCreate:false});await owned();
 report.mongoVersion=(await mongoose.connection.db.admin().command({buildInfo:1})).version;
 for(const model of [User,Track,Like,Comment]){await owned();await model.createCollection()}
 for(const model of [User,Like])for(const [keys,opts]of model.schema.indexes())await model.collection.createIndex(keys,opts);
 await require('../../src/services/saved-mix-index.service').ensureIndexes(mongoose.connection.db,{apply:true,requireReady:true});
 server=app.listen(0,'127.0.0.1');await once(server,'listening');
 for(const label of ['a','b']){
  const password=randomBytes(20).toString('hex');secrets.push(password);
  const r=await send('POST','/api/auth/register',null,{username:'profile_'+label+'_'+marker,password});assert.equal(r.status,201);const acc=r.body.data.user;acc.token=r.body.data.accessToken;secrets.push(acc.token);if(label==='a')a=acc;else b=acc;
 }
 for(let i=0;i<13;i++){const t=await Track.create(payload(a,i!==0,i));if(i===0)privateTrack=t;else publicTrack=t}
 await Track.create(payload(b,false,99));
 await group('legacy profile fallback, strict public DTO and current-owner revision through real HTTP',async()=>{
  const guest=await send('GET','/api/users/'+a._id);assert.equal(guest.status,200);assert.equal(guest.body.data.displayName,a.username);assert.equal(guest.body.data.bio,'');assert.equal('revision'in guest.body.data,false);
  assert.equal(guest.headers.get('cache-control'),'no-store');assert.equal((await send('GET','/api/users/'+a._id,a)).body.data.revision,0);
  for(const field of ['email','passwordHash','role','sessionVersion','googleSub'])assert.equal(field in guest.body.data,false);
 });
 await group('owner 12+1 pagination vs public-only totals and private metadata isolation',async()=>{
  const first=await list(a,'?limit=12'),last=await list(a,'?page=2&limit=12'),guest=await list(null);
  assert.equal(first.data.length,12);assert.equal(last.data.length,1);assert.equal(first.pagination.total,13);assert.equal(guest.pagination.total,12);assert.ok(guest.data.every(t=>t.isPublic));
  assert.equal((await list(b)).pagination.total,12);assert.equal((await send('GET','/api/tracks/'+privateTrack._id,b)).status,404);
 });
 await group('real owner PATCH, select:false public fields, avatar context and unchanged Auth contract',async()=>{
  const posted=await send('POST','/api/tracks/'+publicTrack._id+'/comments',a,{body:'Profile name fixture '+marker,requestId:randomUUID()});assert.equal(posted.status,201);assert.equal(posted.body.data.author.displayName,a.username);
  const original=await User.findById(a._id).select('+passwordHash +sessionVersion').lean();
  const r=await send('PATCH','/api/users/me',a,{displayName:'Fixture musician',bio:'Small public bio',avatarUrl:'https://images.example.invalid/avatar.png',revision:0});
  assert.equal(r.status,200);assert.equal(r.body.data.displayName,'Fixture musician');assert.equal(r.body.data.bio,'Small public bio');assert.equal(r.body.data.revision,1);
  const guest=await send('GET','/api/users/'+a._id);assert.equal(guest.body.data.displayName,'Fixture musician');assert.equal(guest.body.data.bio,'Small public bio');
  const me=await send('GET','/api/auth/me',a);assert.equal(me.body.data.user.username,a.username);assert.equal('bio'in me.body.data.user,false);assert.equal('profileRevision'in me.body.data.user,false);
  const stored=await User.findById(a._id).select('+passwordHash +sessionVersion').lean();assert.ok(stored.passwordHash===original.passwordHash,'Password hash must remain unchanged');assert.equal(stored.sessionVersion,original.sessionVersion);
  const detail=await send('GET','/api/tracks/'+publicTrack._id);assert.deepEqual(Object.keys(detail.body.data.artist).sort(),['_id','avatarUrl','displayName','username']);assert.equal(detail.body.data.artist.avatarUrl,r.body.data.avatarUrl);assert.equal(detail.body.data.artist.displayName,'Fixture musician');assert.equal(detail.body.data.artist.username,a.username);
  const thread=await send('GET','/api/tracks/'+publicTrack._id+'/comments');assert.equal(thread.body.data.find(c=>c.id===posted.body.data.id).author.displayName,'Fixture musician');assert.equal((await Track.findById(publicTrack._id).lean()).displayName,undefined);
 });
 await group('concurrent profile updates use one atomic revision; stale or injected writes rejected',async()=>{
  const r=await Promise.all(['one','two'].map(bio=>send('PATCH','/api/users/me',a,{bio,revision:1})));assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);
  assert.equal((await send('PATCH','/api/users/me',a,{ownerId:b._id,bio:'attack',revision:2})).status,400);
  const other=await send('GET','/api/users/'+b._id,b);assert.equal(other.body.data.bio,'');assert.equal(other.body.data.revision,0);
 });
 await group('real Like membership is viewer-specific on profile Track responses',async()=>{
  assert.equal((await send('PUT','/api/tracks/'+publicTrack._id+'/like',b)).status,200);
  assert.equal((await list(b)).data.find(t=>t._id===String(publicTrack._id)).likedByMe,true);
  assert.equal((await list(a)).data.find(t=>t._id===String(publicTrack._id)).likedByMe,false);
 });
 await group('privacy/deletion changes affect public data and total immediately; unrelated indexes preserved',async()=>{
  const before=await User.collection.listIndexes().toArray();
  assert.equal((await send('PATCH','/api/tracks/'+publicTrack._id,a,{isPublic:false})).status,200);assert.equal((await list(null)).pagination.total,11);
  assert.equal((await list(a)).pagination.total,13);assert.equal((await send('DELETE','/api/tracks/'+publicTrack._id,a)).status,204);assert.equal((await list(a)).pagination.total,12);
  assert.equal((await send('GET','/api/users/000000000000000000000099')).status,404);
  assert.deepEqual(await User.collection.listIndexes().toArray(),before);
 });
 assert.equal(report.checks.length,report.expectedGroups);report.verification='passed';
 if(process.argv[2]==='--serve'){
  const stopFile=path.join(root,'stop');
  console.log(JSON.stringify({localApi:'http://127.0.0.1:'+server.address().port,profileId:a._id,publicTrack:String((await Track.findOne({artistId:a._id,isPublic:true}))._id),stopFile,report:path.join(root,'result.local.json')}));
  await new Promise(resolve=>{hold=setTimeout(resolve,20*60000);watch=setInterval(()=>{if(fs.existsSync(stopFile))resolve()},250);process.once('SIGTERM',resolve);process.once('SIGINT',resolve)});
 }
})().catch(e=>{let message=String(e.message).replace(/mongodb:\/\/\S+/g,'[isolated-uri]');for(const v of secrets)message=message.replaceAll(v,'[redacted]');report.error={name:e.name,message};report.verification='failed';process.exitCode=1}).finally(async()=>{
 clearTimeout(hold);clearInterval(watch);const failures=[];
 async function step(name,op,valid){try{await op();report.cleanup[name]=valid()}catch(e){report.cleanup[name]=false;failures.push({step:name,name:e.name})}}
 await step('httpClosed',async()=>{if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}},()=>!server?.listening);
 await step('disconnected',()=>mongoose.disconnect(),()=>mongoose.connection.readyState===0);
 await step('replicaSetStopped',async()=>{if(repl)await repl.stop({doCleanup:true,force:true})},()=>!repl||repl.state==='stopped');
 await step('dataDirectoryRemoved',async()=>{assert.ok(report.cleanup.replicaSetStopped);if(fs.existsSync(dataPath)){const r=fs.realpathSync(root),d=fs.realpathSync(dataPath);assert.ok(d.startsWith(r+path.sep));assert.equal(fs.lstatSync(dataPath).isSymbolicLink(),false);fs.rmSync(d,{recursive:true,force:true})}},()=>!fs.existsSync(dataPath));
 report.cleanup.passed=Object.values(report.cleanup).every(x=>x===true);if(failures.length)report.cleanup.errors=failures;
 fs.writeFileSync(path.join(root,'result.local.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({report:path.join(root,'result.local.json'),...report}));if(!report.cleanup.passed)process.exitCode=1;
});
