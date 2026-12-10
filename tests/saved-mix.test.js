const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'saved-mix-test-only-key-at-least-32-bytes';
const { createAccessToken } = require('../src/config/jwt');
const SavedMix = require('../src/models/SavedMix');
const Track = require('../src/models/Track');
const User = require('../src/models/User');
const TrackLike = require('../src/models/TrackLike');
const service = require('../src/services/saved-mix.service');
const validator = require('../src/validators/saved-mix.validator');
const errorHandler = require('../src/middlewares/error.middleware');
const id = n => n.toString(16).padStart(24, '0');
const A = id(1), B = id(2), PUBLIC = id(10), PRIVATE = id(11), FOREIGN = id(12), STEM = id(21), STEM2 = id(22);
const snapshot = () => ({ version: 1, masterVolume: .6, stems: [
  { stemId: STEM, volume: .3, muted: true, solo: false }, { stemId: STEM2, volume: .7, muted: false, solo: true },
], loop: { start: 2, end: 8, enabled: true } });
const body = (extra = {}) => ({ title: 'My private mix', trackId: PUBLIC, snapshot: snapshot(),
  requestId: '12345678-1234-4234-8234-123456789abc', ...extra });
function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(child => matches(row, child));
    if (value?.$in) return value.$in.map(String).includes(String(row[key]));
    return value === null ? row[key] == null : String(row[key]) === String(value);
  });
}
async function fixture(t, config = {}) {
  let rows = [];
  const calls = { creates: 0, source: 0, authors: 0, sessions: [] };
  const tracks = [
    { _id: PUBLIC, artistId: B, isPublic: true, title: 'Public source', coverImageUrl: null, stems: [{ stemId: STEM, duration: 20 }, { stemId: STEM2, duration: 12 }] },
    { _id: PRIVATE, artistId: A, isPublic: false, title: 'Own private source', stems: [{ stemId: STEM, duration: 20 }, { stemId: STEM2, duration: 12 }] },
    { _id: FOREIGN, artistId: B, isPublic: false, title: 'Must not leak', stems: [{ stemId: STEM, duration: 20 }, { stemId: STEM2, duration: 12 }] },
  ];
  const clone = value => JSON.parse(JSON.stringify(value));
  let currentSession = null;
  // Mock only database boundaries. HTTP routes, JWT middleware, validation and service run unchanged.
  const query = operation => {
    let skip = 0, limit = Infinity, sort = false, session;
    const q = { select() { return q; }, lean() { return q; }, sort() { sort = true; return q; },
      skip(n) { skip = n; return q; }, limit(n) { limit = n; return q; },
      session(value) { session = value; calls.sessions.push(value); return q; },
      async exec() {
        if (currentSession) assert.equal(session, currentSession, 'All transaction queries share the session');
        let value = await operation();
        if (Array.isArray(value)) {
          value = clone(value);
          if (sort) value.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b._id).localeCompare(String(a._id)));
          return value.slice(skip, skip + limit);
        }
        return value == null ? value : clone(value);
      },
      then(resolve, reject) { return q.exec().then(resolve, reject); },
    };
    return q;
  };
  t.mock.method(User, 'findById', async owner => [A, B].includes(String(owner)) ? { _id: String(owner), username: 'Fixture user' } : null);
  t.mock.method(User, 'find', () => { calls.authors++; return query(() => [{ _id: A, username: 'A', avatarUrl: null, email: 'hidden', passwordHash: 'hidden' }, { _id: B, username: 'B', displayName: 'Mix Creator B', avatarUrl: null }]); });
  t.mock.method(TrackLike, 'find', () => query(() => []));
  t.mock.method(Track, 'find', filter => { calls.source++; return query(() => {
    if (config.failEnrich) throw new Error('Internal enrichment diagnostic');
    return tracks.filter(row => matches(row, filter));
  }); });
  t.mock.method(Track, 'findOneAndUpdate', (filter, _patch, options) => {
    const q = query(() => tracks.find(row => matches(row, filter)) ?? null); q.session(options.session); return q;
  });
  t.mock.method(SavedMix, 'find', filter => query(() => rows.filter(row => matches(row, filter))));
  t.mock.method(SavedMix, 'findOne', filter => query(() => rows.find(row => matches(row, filter)) ?? null));
  t.mock.method(SavedMix, 'countDocuments', filter => query(() => rows.filter(row => matches(row, filter)).length));
  t.mock.method(SavedMix, 'exists', filter => query(() => rows.find(row => matches(row, filter)) ? { _id: 'exists' } : null));
  t.mock.method(SavedMix, 'create', async (values, { session }) => {
    assert.equal(session, currentSession);
    calls.creates++;
    const row = { ...clone(values[0]), _id: id(100 + calls.creates), revision: 1, deletedAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    rows.push(row);
    return [{ toObject: () => clone(row) }];
  });
  t.mock.method(SavedMix, 'findOneAndUpdate', (filter, patch, options = {}) => {
    const q = query(() => {
      const row = rows.find(row => matches(row, filter));
      if (!row) return null;
      Object.assign(row, clone(patch.$set ?? {}));
      for (const [key, value] of Object.entries(patch.$inc ?? {})) row[key] += value;
      for (const key of Object.keys(patch.$unset ?? {})) delete row[key];
      return row;
    });
    if (options.session) q.session(options.session);
    return q;
  });
  t.mock.method(mongoose.connection, 'transaction', async operation => {
    const before = clone(rows); currentSession = { testSession: true };
    try { return await operation(currentSession); } catch (error) { rows = before; throw error; }
    finally { currentSession = null; }
  });
  delete require.cache[require.resolve('../src/routes/mix.routes')];
  const routes = require('../src/routes/mix.routes'); // Fresh limiter store per isolated HTTP fixture.
  const app = express(); app.use(express.json()); app.use('/api/mixes', routes); app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  return { calls, tracks, config, rows: () => rows, async send(method, path = '', owner = A, data, authorization) {
    const headers = { ...(owner ? { Authorization: 'Bearer ' + createAccessToken(owner) } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) };
    if (authorization) headers.Authorization = authorization;
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/mixes' + path,
      { method, headers, body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(5000) });
    return { status: response.status, body: response.status === 204 ? null : await response.json(), headers: response.headers };
  } };
}
for (const [name, owner, auth] of [['guest', null], ['invalid token', A, 'Bearer wrong'], ['missing User', id(999)]]) {
  test('Saved Mix authentication: ' + name, async t => {
    const f = await fixture(t); const r = await f.send('GET', '/mine', owner, undefined, auth);
    assert.equal(r.status, 401); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(f.calls.source, 0);
  });
}
test('POST stores only settings, returns public author fields and replays the same owner/request', async t => {
  const f = await fixture(t);
  const first = await f.send('POST', '', A, body());
  assert.equal(first.status, 201); assert.equal(first.headers.get('idempotency-replayed'), 'false');
  assert.equal(first.body.data.revision, 1); assert.equal(first.body.data.source.artist.username, 'B'); assert.equal(first.body.data.source.artist.displayName, 'Mix Creator B');
  const serialized = JSON.stringify(first.body);
  for (const field of ['passwordHash', 'email', 'requestHash', 'requestId', 'audioUrl', 'ownerId']) assert.equal(serialized.includes(field), false);
  const retry = await f.send('POST', '', A, body({ title: ' My private mix ', snapshot: { ...snapshot(), stems: snapshot().stems.reverse() } }));
  assert.equal(retry.status, 200); assert.equal(retry.headers.get('idempotency-replayed'), 'true');
  assert.equal(retry.body.data._id, first.body.data._id); assert.equal(f.rows().length, 1);
  assert.equal((await f.send('POST', '', B, body())).status, 201); assert.equal(f.rows().length, 2);
  assert.equal((await f.send('POST', '', A, body({ title: 'Different' }))).status, 409);
});
test('private source access follows current owner, and invalid source saves consume no request', async t => {
  const f = await fixture(t);
  assert.equal((await f.send('POST', '', A, body({ trackId: FOREIGN }))).status, 404);
  assert.equal(f.rows().length, 0);
  f.tracks.find(t => t._id === FOREIGN).isPublic = true;
  assert.equal((await f.send('POST', '', A, body({ trackId: FOREIGN }))).status, 201);
  assert.equal((await f.send('POST', '', B, body({ trackId: PRIVATE }))).status, 404);
  assert.equal((await f.send('POST', '', A, body({ trackId: PRIVATE, requestId: '22345678-1234-4234-8234-123456789abc' }))).status, 201);
});
test('owner-only detail/update/delete do not disclose another account saved mix', async t => {
  const f = await fixture(t); const created = (await f.send('POST', '', A, body())).body.data;
  for (const [method, data] of [['GET'], ['PATCH', { title: 'attack', revision: 1 }], ['DELETE', { revision: 1 }]]) {
    assert.equal((await f.send(method, '/' + created._id, B, data)).status, 404);
  }
  assert.equal((await f.send('GET', '/mine', B)).body.pagination.total, 0);
});
test('unavailable sources are redacted; saved settings remain owner-visible and can be renamed/deleted', async t => {
  const f = await fixture(t); const created = (await f.send('POST', '', A, body())).body.data;
  f.tracks[0].isPublic = false; f.tracks[0].title = 'Secret source title';
  const result = await f.send('GET', '/mine');
  assert.equal(result.body.pagination.total, 1); assert.deepEqual(result.body.data[0].source, { available: false, reason: 'UNAVAILABLE' });
  assert.equal(JSON.stringify(result.body).includes('Secret source title'), false);
  const renamed = await f.send('PATCH', '/' + created._id, A, { title: 'Renamed', revision: 1 });
  assert.equal(renamed.status, 200); assert.equal(renamed.body.data.revision, 2);
  assert.equal((await f.send('PATCH', '/' + created._id, A, { snapshot: snapshot(), revision: 2 })).status, 404);
  assert.equal((await f.send('DELETE', '/' + created._id, A, { revision: 2 })).status, 204);
});
test('revision guards prevent stale metadata/settings updates and stale deletes', async t => {
  const f = await fixture(t); const row = (await f.send('POST', '', A, body())).body.data;
  const settings = { ...snapshot(), masterVolume: .2 };
  assert.equal((await f.send('PATCH', '/' + row._id, A, { snapshot: settings, revision: 1 })).status, 200);
  assert.equal((await f.send('PATCH', '/' + row._id, A, { title: 'stale', revision: 1 })).status, 409);
  assert.equal((await f.send('DELETE', '/' + row._id, A, { revision: 1 })).status, 409);
  assert.equal((await f.send('GET', '/' + row._id)).body.data.snapshot.masterVolume, .2);
});
test('DELETE erases private content, returns 204 and retains only a 24-hour deduplication tombstone', async t => {
  const f = await fixture(t); const row = (await f.send('POST', '', A, body())).body.data;
  assert.equal((await f.send('DELETE', '/' + row._id, A, { revision: 1 })).status, 204);
  assert.equal((await f.send('GET', '/' + row._id)).status, 404);
  assert.equal((await f.send('GET', '/mine')).body.pagination.total, 0);
  assert.equal((await f.send('POST', '', A, body())).status, 410);
  const tombstone = f.rows()[0]; assert.equal(tombstone.snapshot, undefined); assert.equal(tombstone.title, undefined);
  assert.equal(new Date(tombstone.purgeAt) - new Date(tombstone.deletedAt), 86400000);
});
test('list pagination/total share the owner filter, stable ordering and batched context queries', async t => {
  const f = await fixture(t);
  for (let i = 0; i < 13; i++) await f.send('POST', '', A, body({ title: 'Mix ' + i, requestId: i.toString(16).padStart(8, '0') + '-1234-4234-8234-123456789abc' }));
  const count = f.calls.authors;
  const first = await f.send('GET', '/mine?page=1&limit=12'); const second = await f.send('GET', '/mine?page=2&limit=12');
  assert.equal(first.body.data.length, 12); assert.equal(second.body.data.length, 1); assert.equal(first.body.pagination.total, 13);
  assert.equal(f.calls.authors - count, 2); assert.equal(new Set([...first.body.data, ...second.body.data].map(x => x._id)).size, 13);
  assert.equal((await f.send('GET', '/mine?page=99')).body.data.length, 0);
});
for (const query of ['?ownerId=' + B, '?page=0', '?limit=101', '?page=1&page=2', '?page[x]=1', '?limit[$gt]=0']) {
  test('reject unsupported/repeated/operator list query ' + query, async t => {
    const f = await fixture(t); assert.equal((await f.send('GET', '/mine' + query)).status, 400);
  });
}
for (const [label, patch] of [
  ['foreign input', { ownerId: B }], ['public flag', { isPublic: true }], ['bad request', { requestId: 'bad' }],
  ['invalid version', { snapshot: { ...snapshot(), version: 2 } }],
  ['bad volume', { snapshot: { ...snapshot(), masterVolume: 2 } }],
  ['extra URL', { snapshot: { ...snapshot(), audioUrl: 'https://outside.invalid/a' } }],
  ['duplicate stem', { snapshot: { ...snapshot(), stems: [snapshot().stems[0], snapshot().stems[0]] } }],
  ['empty title', { title: ' ' }], ['long title', { title: 'x'.repeat(101) }], ['NUL title', { title: 'a\0b' }],
]) test('reject invalid create before DB: ' + label, async t => {
  const f = await fixture(t); assert.equal((await f.send('POST', '', A, body(patch))).status, 400); assert.equal(f.calls.creates, 0);
});
test('source-specific validation rejects foreign stems and out-of-duration Loop', async t => {
  const f = await fixture(t);
  assert.equal((await f.send('POST', '', A, body({ snapshot: { ...snapshot(), stems: [{ ...snapshot().stems[0], stemId: id(777) }, snapshot().stems[1]] } }))).status, 409);
  assert.equal((await f.send('POST', '', A, body({ snapshot: { ...snapshot(), loop: { start: 2, end: 25, enabled: true } } }))).status, 400);
  assert.equal(f.rows().length, 0);
});
test('enrichment errors roll back create and update before success', async t => {
  const f = await fixture(t, { failEnrich: true });
  assert.equal((await f.send('POST', '', A, body())).status, 500); assert.equal(f.rows().length, 0);
  f.config.failEnrich = false;
  const row = (await f.send('POST', '', A, body())).body.data;
  f.config.failEnrich = true;
  assert.equal((await f.send('PATCH', '/' + row._id, A, { title: 'must rollback', revision: 1 })).status, 500);
  assert.equal(f.rows()[0].title, 'My private mix'); assert.equal(f.rows()[0].revision, 1);
});
test('model validates settings and declares only additive indexes; other duplicate keys are not reclassified', async () => {
  const good = new SavedMix({ ownerId: A, trackId: PUBLIC, title: 'Good', snapshot: snapshot(), requestId: body().requestId, requestHash: 'a'.repeat(64) });
  await good.validate();
  good.snapshot = { ...snapshot(), stems: [] }; await assert.rejects(good.validate(), /Invalid saved mixer settings/);
  assert.equal(SavedMix.schema.indexes().length, 3);
  assert.equal(service.isRequestDuplicate({ code: 11000, keyPattern: { other: 1 } }), false);
  assert.equal(service.isRequestDuplicate({ code: 11000, keyPattern: { ownerId: 1, requestId: 1 } }), true);
  assert.equal(validator.validSnapshot({ ...snapshot(), loop: { start: null, end: 2, enabled: false } }), false);
});
