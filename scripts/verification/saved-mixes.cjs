// Disposable real MongoDB/HTTP proof; never reads .env or accepts an external URI.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID } = require('node:crypto');
assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--serve'));
for (const key of Object.keys(process.env)) if (/^(MONGO|MONGODB|MONGOMS|CLOUDINARY|JWT)_/.test(key)) delete process.env[key];
process.env.MONGOMS_DOWNLOAD_MIRROR = 'https://fastdl.mongodb.org';
Object.assign(process.env, { NODE_ENV: 'test', JWT_SECRET: randomBytes(32).toString('hex'),
  CLOUDINARY_CLOUD_NAME: 'fixture-only', CLOUDINARY_API_KEY: 'fixture-only', CLOUDINARY_API_SECRET: 'fixture-only',
  FRONTEND_URL: 'http://localhost:5173', ADDITIONAL_FRONTEND_ORIGINS: '', TRUST_PROXY_HOPS: '0' });
if (process.env.DNS_SERVERS) require('node:dns').setServers(process.env.DNS_SERVERS.split(',').map(s => s.trim()).filter(Boolean));
const { MongoMemoryReplSet } = require('./track-idempotency/node_modules/mongodb-memory-server');
const mongoose = require('mongoose');
mongoose.set('autoIndex', false); mongoose.set('autoCreate', false);
const User = require('../../src/models/User'), Track = require('../../src/models/Track');
const TrackLike = require('../../src/models/TrackLike'), SavedMix = require('../../src/models/SavedMix');
const TrackComment = require('../../src/models/TrackComment');
const indexes = require('../../src/services/saved-mix-index.service');
const app = require('../../src/app');
const marker = randomBytes(8).toString('hex'), setName = 'sf_mix_rs_' + marker, dbName = 'sf_mix_' + marker;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stemforge-saved-mix-proof-'));
const dataPath = fs.mkdtempSync(path.join(root, 'data-'));
const report = { marker, expectedGroups: 10, verification: 'incomplete', checks: [], cleanup: {},
  tooling: require('./track-idempotency/node_modules/mongodb-memory-server/package.json').version, requestedMongo: '8.0.34' };
let repl, uri, port, server, otherServer, a, b, track, privateTrack, holdTimer;
const secrets = [process.env.JWT_SECRET];
async function owned() {
  const u = new URL(uri);
  assert.equal(u.protocol, 'mongodb:'); assert.equal(u.hostname, '127.0.0.1'); assert.equal(u.port, String(port));
  assert.equal(u.pathname, '/' + dbName); assert.equal(u.searchParams.get('replicaSet'), setName);
  assert.equal(u.username, ''); assert.equal(u.password, ''); assert.equal(mongoose.connection.name, dbName);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.equal(hello.setName, setName); assert.deepEqual(hello.hosts, ['127.0.0.1:' + port]);
}
async function send(method, route, account, body, second = false) {
  const response = await fetch('http://127.0.0.1:' + (second ? otherServer : server).address().port + route, {
    method, headers: { ...(account ? { Authorization: 'Bearer ' + account.token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
  });
  return { status: response.status, data: response.status === 204 ? null : await response.json(), headers: response.headers };
}
async function group(name, fn) { await fn(); report.checks.push({ name, status: 'passed' }); console.log('PASS ' + name); }
const snapshot = source => ({ version: 1, masterVolume: .65,
  stems: source.stems.map((s, i) => ({ stemId: String(s.stemId), volume: .2 + i * .1, muted: i === 0, solo: i === 1 })),
  loop: { start: 3, end: 9, enabled: true } });
const body = (source = track) => ({ title: 'Saved fixture ' + marker, trackId: String(source._id), requestId: randomUUID(), snapshot: snapshot(source) });
async function create(account = a, input = body()) {
  const r = await send('POST', '/api/mixes', account, input); assert.equal(r.status, 201, r.data?.message); return r.data.data;
}
async function main() {
  const net = require('node:net'), listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve)); port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  repl = new MongoMemoryReplSet({ binary: { version: '8.0.34', checkMD5: true, downloadDir: path.join(os.tmpdir(), 'stemforge-mongodb-binary-cache') },
    replSet: { count: 1, name: setName, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
    instanceOpts: [{ ip: '127.0.0.1', port, dbPath: dataPath }] });
  await repl.start(); await repl.waitUntilRunning(); uri = repl.getUri(dbName);
  const parsed = new URL(uri); assert.equal(parsed.hostname, '127.0.0.1'); assert.equal(parsed.port, String(port));
  assert.equal(parsed.pathname, '/' + dbName); assert.equal(parsed.searchParams.get('replicaSet'), setName);
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false }); await owned();
  report.mongoVersion = (await mongoose.connection.db.admin().command({ buildInfo: 1 })).version;
  await group('index dry-run/apply/reapply/readiness; old indexes preserved', async () => {
    assert.equal((await indexes.ensureIndexes(mongoose.connection.db)).ready, false);
    await assert.rejects(indexes.verifyReady(mongoose.connection.db));
    await owned(); assert.equal((await indexes.ensureIndexes(mongoose.connection.db, { apply: true })).createdIndexes.length, 3);
    assert.deepEqual((await indexes.ensureIndexes(mongoose.connection.db, { apply: true })).createdIndexes, []);
    await indexes.verifyReady(mongoose.connection.db);
    const catalog = await SavedMix.collection.listIndexes().toArray(); assert.equal(catalog.length, 4);
  });
  for (const model of [User, Track, TrackLike, TrackComment]) { await owned(); await model.createCollection(); }
  for (const [keys, opts] of User.schema.indexes()) await User.collection.createIndex(keys, opts);
  for (const [keys, opts] of TrackLike.schema.indexes()) await TrackLike.collection.createIndex(keys, opts);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  otherServer = app.listen(0, '127.0.0.1'); await once(otherServer, 'listening');
  for (const label of ['a', 'b']) {
    const password = randomBytes(20).toString('hex'); secrets.push(password);
    const response = await send('POST', '/api/auth/register', null, { username: 'mix_' + label + '_' + marker, password });
    assert.equal(response.status, 201); const account = response.data.data.user;
    account.token = response.data.data.accessToken; secrets.push(account.token);
    if (label === 'a') a = account; else b = account;
  }
  const payload = (owner, count, isPublic) => ({ artistId: owner._id, title: 'Local mix source ' + marker, genre: 'Electronic', bpm: 96, key: 'Am',
    isPublic, isDownloadable: false, tags: [marker], stems: Array.from({ length: count }, (_, i) => ({
      name: ['Drums', 'Bass', 'Chords', 'Vocals'][i], audioUrl: 'https://saved-mix-fixture.invalid/' + i + '.wav', duration: 20, fileSize: 320044,
    })) });
  track = await Track.create(payload(b, 4, true)); privateTrack = await Track.create(payload(a, 1, false));
  await group('real HTTP auth, one/four stems, snapshot round-trip and account scope', async () => {
    assert.equal((await send('GET', '/api/mixes/mine')).status, 401);
    const own = await create(a, body(privateTrack)); assert.equal(own.snapshot.stems.length, 1);
    assert.equal((await send('POST', '/api/mixes', b, body(privateTrack))).status, 404);
    const four = await create(); assert.equal(four.snapshot.stems.length, 4);
    const detail = await send('GET', '/api/mixes/' + four._id, a); assert.deepEqual(detail.data.data, four);
    assert.equal((await send('GET', '/api/mixes/' + four._id, b)).status, 404);
    assert.deepEqual(Object.keys(four.source.artist).sort(), ['_id', 'avatarUrl', 'username']);
  });
  await group('independent transactions through two HTTP listeners deduplicate simultaneous create/replay', async () => {
    const input = body();
    const results = await Promise.all(Array.from({ length: 4 }, (_, i) => send('POST', '/api/mixes', a, input, Boolean(i % 2))));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 200, 200, 201]);
    assert.equal(new Set(results.map(r => r.data.data._id)).size, 1);
    assert.equal(await SavedMix.countDocuments({ ownerId: a._id, requestId: input.requestId }), 1);
    assert.equal((await send('POST', '/api/mixes', a, { ...input, title: 'Mismatch' })).status, 409);
    const other = await create(b, input); assert.notEqual(other._id, results[0].data.data._id);
  });
  await group('lost response recovery, optimistic update and rename retain stable saved ID', async () => {
    const input = body(); const committed = await send('POST', '/api/mixes', a, input);
    // Simulate only loss of the client-visible result, not a database rollback.
    const recovered = await send('POST', '/api/mixes', a, input);
    assert.equal(recovered.status, 200); assert.equal(recovered.data.data._id, committed.data.data._id);
    const id = recovered.data.data._id;
    const results = await Promise.all(['Name A', 'Name B'].map(title => send('PATCH', '/api/mixes/' + id, a, { title, revision: 1 })));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    assert.equal((await send('DELETE', '/api/mixes/' + id, a, { revision: 1 })).status, 409);
    const current = (await send('GET', '/api/mixes/' + id, a)).data.data;
    assert.equal(current.revision, 2);
    const replay = await send('POST', '/api/mixes', a, input); assert.equal(replay.data.data.title, current.title);
  });
  await group('real MongoDB rollback when enrichment fails during create or update', async () => {
    const original = User.find; const before = await SavedMix.countDocuments();
    try {
      User.find = () => { throw new Error('Isolated probe enrichment failure'); };
      assert.equal((await send('POST', '/api/mixes', a, body())).status, 500);
    } finally { User.find = original; }
    assert.equal(await SavedMix.countDocuments(), before);
    const row = await create();
    try {
      User.find = () => { throw new Error('Isolated probe enrichment failure'); };
      assert.equal((await send('PATCH', '/api/mixes/' + row._id, a, { title: 'Must rollback', revision: 1 })).status, 500);
    } finally { User.find = original; }
    const stored = await SavedMix.findById(row._id).lean(); assert.equal(stored.title, row.title); assert.equal(stored.revision, 1);
  });
  await group('current source privacy redacts metadata, own settings remain manageable', async () => {
    const changing = await Track.create(payload(b, 1, true)), input = body(changing), saved = await create(a, input);
    assert.equal((await send('PATCH', '/api/tracks/' + changing._id, b, { isPublic: false })).status, 200);
    const hidden = (await send('GET', '/api/mixes/' + saved._id, a)).data.data;
    assert.deepEqual(hidden.source, { available: false, reason: 'UNAVAILABLE' });
    assert.equal((await send('PATCH', '/api/mixes/' + saved._id, a, { snapshot: input.snapshot, revision: 1 })).status, 404);
    assert.equal((await send('PATCH', '/api/mixes/' + saved._id, a, { title: 'Own name retained', revision: 1 })).status, 200);
    assert.equal((await send('DELETE', '/api/tracks/' + changing._id, b)).status, 204);
    assert.deepEqual((await send('GET', '/api/mixes/' + saved._id, a)).data.data.source, hidden.source);
  });
  await group('delete erases configuration, keeps tombstone, replay cannot resurrect it', async () => {
    const input = body(), mix = await create(a, input);
    const before = await Track.countDocuments();
    assert.equal((await send('DELETE', '/api/mixes/' + mix._id, a, { revision: 1 })).status, 204);
    assert.equal((await send('GET', '/api/mixes/' + mix._id, a)).status, 404);
    assert.equal((await send('POST', '/api/mixes', a, input)).status, 410);
    const tombstone = await SavedMix.findById(mix._id).select('+deletedAt +purgeAt +requestHash').lean();
    assert.equal(tombstone.snapshot, undefined); assert.equal(tombstone.title, undefined);
    assert.equal(+tombstone.purgeAt - +tombstone.deletedAt, 86400000); assert.equal(await Track.countDocuments(), before);
  });
  await group('real pagination 12+1, owner total and stable newest tie ordering', async () => {
    const owner = await User.create({ username: 'pagination_' + marker, passwordHash: 'test-only-not-used-for-login' });
    for (let i = 0; i < 13; i++) await SavedMix.create({ ...body(), ownerId: owner._id, requestHash: 'a'.repeat(64), createdAt: new Date('2026-01-01') });
    owner.token = require('../../src/config/jwt').createAccessToken(owner._id); secrets.push(owner.token);
    const first = (await send('GET', '/api/mixes/mine?page=1&limit=12', owner)).data;
    const second = (await send('GET', '/api/mixes/mine?page=2&limit=12', owner)).data;
    assert.equal(first.data.length, 12); assert.equal(second.data.length, 1); assert.equal(first.pagination.total, 13);
    assert.equal(new Set([...first.data, ...second.data].map(row => row._id)).size, 13);
    assert.deepEqual([...first.data, ...second.data].map(row => row._id), [...first.data, ...second.data].map(row => row._id).sort().reverse());
  });
  await group('changed source stem IDs disable reopening without losing the owner settings', async () => {
    const changing = await Track.create(payload(a, 1, true)), saved = await create(a, body(changing));
    await owned(); await Track.updateOne({ _id: changing._id }, { $set: { 'stems.0.stemId': new mongoose.Types.ObjectId() } });
    const row = (await send('GET', '/api/mixes/' + saved._id, a)).data.data;
    assert.equal(row.source.available, false); assert.equal(row.source.reason, 'STEMS_CHANGED');
    assert.equal(row.snapshot.stems[0].stemId, saved.snapshot.stems[0].stemId);
  });
  await group('readiness rejects a missing index and additive apply repairs only that declaration', async () => {
    await owned(); await SavedMix.collection.dropIndex('saved_mix_owner_newest');
    await assert.rejects(indexes.verifyReady(mongoose.connection.db));
    const applied = await indexes.ensureIndexes(mongoose.connection.db, { apply: true });
    assert.deepEqual(applied.createdIndexes, ['saved_mix_owner_newest']); await indexes.verifyReady(mongoose.connection.db);
  });
  assert.equal(report.checks.length, report.expectedGroups); report.verification = 'passed';
  if (process.argv[2] === '--serve') {
    console.log(JSON.stringify({ localApi: 'http://127.0.0.1:' + server.address().port, publicTrack: String(track._id), stems: track.stems.map(s => String(s.stemId)), report: path.join(root, 'result.local.json') }));
    await new Promise(resolve => {
      holdTimer = setTimeout(resolve, 12 * 60 * 1000);
      process.once('SIGTERM', resolve); process.once('SIGINT', resolve);
      process.stdin.resume(); process.stdin.once('data', resolve);
    });
  }
}
main().catch(error => {
  let message = String(error.message).replace(/mongodb:\/\/\S+/g, '[isolated-uri]');
  for (const secret of secrets) message = message.replaceAll(secret, '[redacted]');
  report.error = { name: error.name, message }; process.exitCode = 1;
}).finally(async () => {
  clearTimeout(holdTimer); process.stdin.pause();
  const errors = [];
  const step = async (name, op, valid) => { try { await op(); report.cleanup[name] = valid(); } catch (e) { report.cleanup[name] = false; errors.push({ step: name, name: e.name }); } };
  await step('httpClosed', async () => { for (const listener of [server, otherServer]) if (listener) { listener.closeAllConnections(); await new Promise(resolve => listener.close(resolve)); } }, () => !server?.listening && !otherServer?.listening);
  await step('connectionClosed', () => mongoose.disconnect(), () => mongoose.connection.readyState === 0);
  await step('replicaSetStopped', async () => { if (repl) await repl.stop({ doCleanup: true, force: true }); }, () => !repl || repl.state === 'stopped');
  await step('dataDirectoryRemoved', async () => {
    assert.ok(report.cleanup.replicaSetStopped);
    if (fs.existsSync(dataPath)) { const r = fs.realpathSync(root), d = fs.realpathSync(dataPath);
      assert.ok(d.startsWith(r + path.sep)); assert.equal(fs.lstatSync(dataPath).isSymbolicLink(), false); fs.rmSync(d, { recursive: true, force: true }); }
  }, () => !fs.existsSync(dataPath));
  report.cleanup.passed = Object.values(report.cleanup).every(value => value === true);
  if (errors.length) report.cleanup.errors = errors;
  fs.writeFileSync(path.join(root, 'result.local.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ report: path.join(root, 'result.local.json'), ...report }));
  if (!report.cleanup.passed) process.exitCode = 1;
});
