const { test } = require('node:test');
const assert = require('node:assert/strict'), express = require('express'), { once } = require('node:events');
process.env.JWT_SECRET = 'profile-only-test-secret-at-least-32-bytes';
const User = require('../src/models/User'), Track = require('../src/models/Track'), Like = require('../src/models/TrackLike');
const { createAccessToken } = require('../src/config/jwt');
const errorHandler = require('../src/middlewares/error.middleware');
const { validatePatch } = require('../src/validators/profile.validator');
const id = n => n.toString(16).padStart(24, '0'), A = id(1), B = id(2);
async function fixture(t) {
  const users = [{ _id: A, username: 'Creator', avatarUrl: null, email: 'hidden@example.invalid', passwordHash: 'hidden', sessionVersion: 0, createdAt: new Date('2026-01-01') },
    { _id: B, username: 'Other', avatarUrl: null, sessionVersion: 0 }];
  const tracks = Array.from({ length: 13 }, (_, i) => ({ _id: id(100 + i), artistId: A, title: i ? 'Public ' + i : 'Private secret',
    isPublic: i !== 0, coverImageUrl: null, stems: [], likesCount: 0, createdAt: '2026-01-01' }));
  tracks.push({ _id: id(200), artistId: B, title: 'Other private', isPublic: false, stems: [] });
  let seenFilters = [], writes = 0;
  function query(fn) {
    let skip = 0, limit = Infinity, sort = false;
    const q = { select() { return q; }, lean() { return q; }, sort() { sort = true; return q; }, skip(n) { skip = n; return q; }, limit(n) { limit = n; return q; },
      async exec() { let v = fn(); if (Array.isArray(v)) { v = v.slice(); if (sort) v.sort((a,b) => b._id.localeCompare(a._id)); v = v.slice(skip, skip + limit); } return v; },
      then(a,b) { return q.exec().then(a,b); } };
    return q;
  }
  t.mock.method(User, 'findById', key => query(() => users.find(u => u._id === String(key)) ?? null));
  t.mock.method(User, 'find', () => query(() => users));
  t.mock.method(Like, 'find', filter => query(() => String(filter.userId) === B ? [{ trackId: id(101) }] : []));
  const match = (row, f) => Object.entries(f).every(([k,v]) => row[k] === v);
  t.mock.method(Track, 'find', f => { seenFilters.push(structuredClone(f)); return query(() => tracks.filter(row => match(row, f))); });
  t.mock.method(Track, 'countDocuments', f => { seenFilters.push(structuredClone(f)); return query(() => tracks.filter(row => match(row, f)).length); });
  t.mock.method(User, 'findOneAndUpdate', (filter, update, opts) => {
    assert.equal(opts.runValidators, true); assert.equal(opts.returnDocument, 'after');
    return query(() => {
      const row = users.find(u => u._id === String(filter._id)); if (!row) return null;
      const expected = filter.profileRevision ?? 0;
      if ((row.profileRevision ?? 0) !== expected) return null;
      Object.assign(row, update.$set); row.profileRevision = (row.profileRevision ?? 0) + 1; writes++; return row;
    });
  });
  delete require.cache[require.resolve('../src/routes/profile.routes')];
  const app = express(); app.use(express.json()); app.use('/api/users', require('../src/routes/profile.routes')); app.use(errorHandler);
  const server = app.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});
  return { users, tracks, seenFilters, writes:()=>writes, async send(method, route, owner, body, authorization) {
    const r = await fetch('http://127.0.0.1:'+server.address().port+'/api/users'+route, {
      method, headers:{...(owner?{Authorization:'Bearer '+createAccessToken(owner)}:{}),...(body?{'Content-Type':'application/json'}:{}),...(authorization?{Authorization:authorization}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(5000) });
    return {status:r.status,body:await r.json(),headers:r.headers};
  }};
}
test('public profile is a strict allowlist; legacy fallback and owner-only revision', async t=>{
 const f=await fixture(t),guest=await f.send('GET','/'+A);
 assert.equal(guest.status,200);assert.equal(guest.headers.get('cache-control'),'no-store');
 assert.deepEqual(Object.keys(guest.body.data).sort(),['_id','avatarUrl','bio','createdAt','displayName','isOwner','username']);
 assert.equal(guest.body.data.displayName,'Creator');assert.equal(guest.body.data.bio,'');assert.equal(guest.body.data.isOwner,false);
 assert.equal((await f.send('GET','/'+A,A)).body.data.revision,0);
 for(const secret of ['email','passwordHash','sessionVersion','profileRevision'])assert.equal(JSON.stringify(guest.body).includes(secret),false);
});
test('owner sees public/private, everyone else sees public data and totals only, using the same filter',async t=>{
 const f=await fixture(t),guest=await f.send('GET','/'+A+'/tracks?page=1&limit=12');
 assert.equal(guest.body.pagination.total,12);assert.equal(guest.body.data.length,12);assert.equal(JSON.stringify(guest.body).includes('Private secret'),false);
 assert.deepEqual(f.seenFilters[0],f.seenFilters[1]);assert.deepEqual(f.seenFilters[0],{artistId:A,isPublic:true});
 const own=await f.send('GET','/'+A+'/tracks?page=2&limit=12',A);
 assert.equal(own.body.pagination.total,13);assert.equal(own.body.data.length,1);assert.equal(own.body.data[0].title,'Private secret');
 assert.deepEqual(f.seenFilters[2],f.seenFilters[3]);assert.deepEqual(f.seenFilters[2],{artistId:A});
 const other=await f.send('GET','/'+A+'/tracks',B);assert.equal(other.body.pagination.total,12);
 assert.equal(other.body.data.find(row=>row._id===id(101)).likedByMe,true);
 assert.deepEqual(Object.keys(other.body.data[0].artist).sort(),['_id','avatarUrl','displayName','username']);
});
test('empty and beyond-last lists preserve scoped totals; no Tracks from other artists',async t=>{
 const f=await fixture(t);
 assert.deepEqual((await f.send('GET','/'+B+'/tracks')).body,{data:[],pagination:{page:1,limit:12,total:0,totalPages:0}});
 const beyond=(await f.send('GET','/'+A+'/tracks?page=99')).body;assert.equal(beyond.data.length,0);assert.equal(beyond.pagination.total,12);
});
test('bad token is 401, invalid/missing profile IDs are 400/404, even for public reads',async t=>{
 const f=await fixture(t);
 assert.equal((await f.send('GET','/'+A,null,null,'Bearer wrong')).status,401);
 assert.equal((await f.send('GET','/bad')).status,400);assert.equal((await f.send('GET','/'+id(999))).status,404);
 assert.equal((await f.send('PATCH','/me',null,{bio:'x',revision:0})).status,401);
});
for(const q of ['artistId='+B,'page=0','limit=101','page=1&page=2','page[$gt]=1','isPublic=false','limit=1.5'])test('profile track queries reject '+q,async t=>{
 const f=await fixture(t);assert.equal((await f.send('GET','/'+A+'/tracks?'+q)).status,400);assert.equal(f.seenFilters.length,0);
});
test('profile writes update only current owner, keep sign-in identity and use revision conflicts',async t=>{
 const f=await fixture(t);
 const first=await f.send('PATCH','/me',A,{displayName:'  A musician  ',bio:'  Short bio  ',avatarUrl:'https://images.example.invalid/avatar.png',revision:0});
 assert.equal(first.status,200);assert.equal(first.body.data.revision,1);assert.equal(first.body.data.displayName,'A musician');assert.equal(first.body.data.username,'Creator');
 assert.equal(first.body.data.bio,'Short bio');assert.equal(f.users[1].bio,undefined);
 assert.equal((await f.send('PATCH','/me',A,{bio:'stale',revision:0})).status,409);
 const reset=await f.send('PATCH','/me',A,{displayName:'',avatarUrl:'',revision:1});
 assert.equal(reset.status,200);assert.equal(reset.body.data.displayName,'Creator');assert.equal(reset.body.data.avatarUrl,null);
});
for(const [label,body] of [
 ['owner injection',{ownerId:B,bio:'x',revision:0}],['username change',{username:'changed',revision:0}],['role change',{role:'admin',revision:0}],
 ['missing revision',{bio:'x'}],['no fields',{revision:0}],['bad display name',{displayName:'x'.repeat(81),revision:0}],
 ['bio too long',{bio:'x'.repeat(281),revision:0}],['NUL',{bio:'a\0b',revision:0}],
 ['http avatar',{avatarUrl:'http://example.invalid/image',revision:0}],['credential URL',{avatarUrl:'https://name:password@example.invalid/img',revision:0}],
 ['array URL',{avatarUrl:['https://example.invalid/a'],revision:0}],['Mongo operator',{bio:{$gt:''},revision:0}],
])test('profile patch validation: '+label,async t=>{const f=await fixture(t);assert.equal((await f.send('PATCH','/me',A,body)).status,400);assert.equal(f.writes(),0)});
test('database errors remain generic and do not disclose diagnostics',async t=>{
 const f=await fixture(t);t.mock.method(Track,'find',()=>{throw new Error('INTERNAL_PRIVATE_DIAGNOSTIC')});
 const r=await f.send('GET','/'+A+'/tracks');assert.equal(r.status,500);assert.equal(JSON.stringify(r.body).includes('INTERNAL_PRIVATE'),false);
});
test('profile model keeps new fields out of existing Auth JSON; no new indexes',()=>{
 const value=new User({_id:A,username:'Creator',passwordHash:'hidden',displayName:'Public name',bio:'Biography',profileRevision:2}).toJSON();
 for(const key of ['displayName','bio','profileRevision','passwordHash'])assert.equal(key in value,false);
 assert.equal(User.schema.indexes().length,3);assert.equal(validatePatch({bio:'ok',revision:0}).patch.bio,'ok');
});
