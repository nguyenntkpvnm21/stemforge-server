const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const Track = require('../src/models/Track');
const User = require('../src/models/User');
const { parseTrackListFilters } = require('../src/validators/track-list-query.validator');
const { filterOptions } = require('../src/services/track-discovery.service');

process.env.JWT_SECRET = 'discovery-local-tests-only-signing-key-32-bytes';
const { createAccessToken } = require('../src/config/jwt');
const routes = require('../src/routes/track.routes');
const errorHandler = require('../src/middlewares/error.middleware');

function matches(parameter, query, value) {
  const filter = parseTrackListFilters({ [parameter]: query }).filter[parameter];
  return new RegExp(filter.$regex, filter.$options).test(value);
}

test('genre matches complete comma/slash components and complete compound strings', () => {
  for (const value of ['Pop', 'pop', 'Pop, R&B', 'Soul / Pop / R&B', ' Pop ']) assert.ok(matches('genre', 'Pop', value), value);
  for (const value of ['Disco-Pop', 'Popcorn', 'Britpop']) assert.equal(matches('genre', 'Pop', value), false, value);
  assert.ok(matches('genre', 'R&B', 'Pop, R&B'));
  assert.ok(matches('genre', 'Hip-Hop', 'Hip-Hop / Rap'));
  assert.ok(matches('genre', 'Pop, R&B', 'Pop, R&B'));
});

test('genre metacharacters remain literal inside components', () => {
  assert.ok(matches('genre', 'R&B [Live]+', 'Pop / R&B [Live]+'));
  assert.equal(matches('genre', 'R&B [Live]+', 'R&B Liveee'), false);
  assert.equal(matches('genre', '.*', 'Pop'), false);
  assert.ok(matches('genre', '.*', 'Pop, .*'));
});

for (const aliases of [
  ['Am', 'A min', 'a MINOR'], ['B', 'Bmaj', 'b major'],
  ['C#m', 'C\u266f min', 'c# minor'], ['Bb', 'B\u266d maj', 'bb major'],
]) {
  test('musical key spellings are equivalent: ' + aliases.join(', '), () => {
    for (const query of aliases) for (const value of aliases) assert.ok(matches('key', query, value), query + ' / ' + value);
  });
}

test('keys do not conflate major/minor, accidentals or differently named enharmonic notes', () => {
  for (const [query, value] of [['Am', 'A major'], ['A', 'Am'], ['C# minor', 'C minor'], ['C# major', 'Db major']]) {
    assert.equal(matches('key', query, value), false);
  }
  assert.ok(matches('key', 'Custom [A]+', 'custom [a]+'));
  assert.equal(matches('key', 'Custom [A]+', 'Custom AAA'), false);
});

test('suggestions split genres, normalize key spelling, deduplicate, sort and retain custom names', () => {
  assert.deepEqual(filterOptions(['Pop, R&B', 'pop', 'Hip-Hop / Rap', null, ''], ['Am', 'A minor', 'Bmaj', 'B major', 'Custom [A]+']), {
    genres: ['Hip-Hop', 'Pop', 'R&B', 'Rap'], keys: ['A minor', 'B major', 'Custom [A]+'],
  });
  assert.deepEqual(filterOptions([], []), { genres: [], keys: [] });
});

async function start(t, { records = [], fail = false } = {}) {
  const calls = [];
  t.mock.method(Track, 'distinct', (field, filter) => {
    calls.push({ field, filter });
    assert.deepEqual(filter, { isPublic: true });
    return { async exec() {
      if (fail) throw new Error('Private database diagnostic must not escape');
      return [...new Set(records.filter(row => row.isPublic).map(row => row[field]))];
    } };
  });
  t.mock.method(User, 'findById', async id => ({ _id: id }));
  t.mock.method(console, 'error', () => {});
  const app = express();
  app.use('/api/tracks', routes);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  await once(server, 'listening');
  return { calls, async get(query = '', token) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/tracks/filters${query}`, {
      headers: token ? { Authorization: 'Bearer ' + token } : {}, signal: AbortSignal.timeout(5000),
    });
    return { status: res.status, json: await res.json(), cache: res.headers.get('cache-control') };
  } };
}

test('real HTTP filters route precedes Track IDs and excludes private-only metadata for guest and owner', async t => {
  const records = [
    { genre: 'Pop, R&B', key: 'Bmaj', isPublic: true },
    { genre: 'Secret genre', key: 'Secret key', isPublic: false },
    ...Array.from({ length: 25 }, () => ({ genre: 'Electronic', key: 'Am', isPublic: true })),
  ];
  const server = await start(t, { records });
  for (const token of [undefined, createAccessToken('507f1f77bcf86cd799439012')]) {
    const res = await server.get('', token);
    assert.equal(res.status, 200);
    assert.equal(res.cache, 'no-store');
    assert.deepEqual(res.json, { data: { genres: ['Electronic', 'Pop', 'R&B'], keys: ['A minor', 'B major'] } });
  }
  assert.equal(server.calls.length, 4);
});

test('empty discovery suggestions return two empty arrays', async t => {
  assert.deepEqual((await (await start(t)).get()).json, { data: { genres: [], keys: [] } });
});

test('filter suggestions reject invalid auth before database access', async t => {
  const server = await start(t);
  assert.equal((await server.get('', 'invalid-token')).status, 401);
  assert.equal(server.calls.length, 0);
});

test('filter suggestions reject unsupported/repeated/operator query parameters before DB access', async t => {
  const server = await start(t);
  for (const query of ['?page=1', '?genre=Pop', '?key=a&key=b', '?genre[$ne]=secret']) assert.equal((await server.get(query)).status, 400);
  assert.equal(server.calls.length, 0);
});

test('filter suggestion errors are generic and never disguised as empty success', async t => {
  const server = await start(t, { fail: true });
  const res = await server.get();
  assert.equal(res.status, 500);
  assert.deepEqual(res.json, { message: 'Internal server error.' });
});

test('Swagger documents public-only suggestions and discovery matching rules', () => {
  const paths = require('../src/config/swagger').paths;
  assert.match(paths['/api/tracks/filters'].get.description, /private metadata/i);
  assert.match(paths['/api/tracks'].get.description, /comma\/slash/);
  assert.match(paths['/api/tracks'].get.description, /major\/minor aliases/);
});
