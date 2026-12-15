const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

for (const key of ['JWT_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
  process.env[key] = randomUUID();
}
const app = require('../src/app');
const { createAccessToken } = require('../src/config/jwt');
const Track = require('../src/models/Track');
const TrackComment = require('../src/models/TrackComment');
const User = require('../src/models/User');

const TRACK = '507f1f77bcf86cd799439011';
const PRIVATE = '507f1f77bcf86cd799439012';
const ALICE = '507f1f77bcf86cd799439013';
const BOB = '507f1f77bcf86cd799439014';

test('comment routes enforce visibility and authorship, page, and replay a retried post', async (t) => {
  const session = {};
  const comments = [];
  const users = { [ALICE]: 'Alice', [BOB]: 'Bob' };
  const profiles = new Map([[ALICE, { _id: ALICE, avatarUrl: 'https://example.invalid/alice.png', email: 'private@example.invalid', passwordHash: 'private-hash' }], [BOB, { _id: BOB, avatarUrl: null }]]);
  const avatarReads = [];
  let avatarFailure = false;
  const query = (result) => ({
    select() { return this; },
    session(value) { assert.equal(value, session); return this; },
    lean() { return this; },
    async exec() { return result; },
  });
  const isPublic = ({ _id, isPublic }) => _id === TRACK && isPublic === true;

  t.mock.method(User, 'findById', async (id) => ({ _id: id, username: users[id] }));
  t.mock.method(User, 'find', (filter) => {
    assert.deepEqual(Object.keys(filter), ['_id']);
    const ids = filter._id.$in;
    assert.equal(new Set(ids).size, ids.length);
    const read = { ids, session: null };
    avatarReads.push(read);
    return {
      select(fields) { assert.equal(fields, '_id username displayName avatarUrl'); return this; },
      lean() { return this; },
      session(value) { assert.equal(value, session); read.session = value; return this; },
      async exec() {
        if (avatarFailure) throw new Error('Private avatar query detail');
        return ids.map(id => profiles.get(id)).filter(Boolean);
      },
    };
  });
  t.mock.method(mongoose.connection, 'transaction', async (operation) => {
    const before = comments.slice();
    try { return await operation(session); }
    catch (error) { comments.splice(0, comments.length, ...before); throw error; }
  });
  t.mock.method(Track, 'findOneAndUpdate', (filter, update, options) => {
    assert.equal(options.session, session);
    assert.deepEqual(update, { $inc: { __v: 1 } });
    return query(isPublic(filter) ? { stems: [{ duration: 30.5 }] } : null);
  });
  t.mock.method(Track, 'exists', async (filter) => isPublic(filter));
  t.mock.method(TrackComment, 'find', (filter) => ({
    sort(spec) { assert.deepEqual(spec, { _id: -1 }); return this; },
    limit(size) { this.size = size; return this; },
    lean() { return this; },
    async exec() {
      return comments.filter((comment) => comment.trackId === filter.trackId &&
        (!filter._id || comment._id < filter._id.$lt)).slice().reverse().slice(0, this.size);
    },
  }));
  t.mock.method(TrackComment, 'findOne', (filter) => query(comments.find((comment) =>
    Object.entries(filter).every(([name, value]) => comment[name] === value))));
  t.mock.method(TrackComment, 'create', async ([data], options) => {
    assert.equal(options.session, session);
    const comment = { ...data, _id: String(new mongoose.Types.ObjectId()), createdAt: new Date() };
    comments.push(comment);
    return [comment];
  });
  t.mock.method(TrackComment, 'deleteOne', (filter) => {
    const index = comments.findIndex((comment) =>
      Object.entries(filter).every(([name, value]) => comment[name] === value));
    if (index >= 0) comments.splice(index, 1);
    return query({ deletedCount: Number(index >= 0) });
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = (trackId, { method = 'GET', user, body, suffix = '' } = {}) => fetch(
    `${origin}/api/tracks/${trackId}/comments${suffix}`, {
      method,
      headers: {
        ...(user && { Authorization: `Bearer ${createAccessToken(user)}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    }
  );
  const data = { body: '  Solo here  ', atSeconds: 30, requestId: randomUUID() };

  assert.equal((await call(PRIVATE)).status, 404);
  assert.equal((await call(TRACK, { suffix: '?before=bad' })).status, 400);
  assert.equal((await call(TRACK, { method: 'POST', body: data })).status, 401);
  assert.equal((await call(PRIVATE, { method: 'POST', user: ALICE, body: data })).status, 404);
  assert.equal((await call(TRACK, { method: 'POST', user: ALICE, body: { ...data, atSeconds: 31 } })).status, 400);
  const post = await call(TRACK, { method: 'POST', user: ALICE, body: data });
  assert.equal(post.status, 201);
  const saved = (await post.json()).data;
  assert.deepEqual(saved, {
    id: comments[0]._id, author: { id: ALICE, username: 'Alice', displayName: 'Alice', avatarUrl: profiles.get(ALICE).avatarUrl },
    body: 'Solo here', atSeconds: 30, createdAt: comments[0].createdAt.toISOString(), reactions: {counts:{},mine:null},
  });
  assert.equal(avatarReads.at(-1).session, session, 'POST enrichment shares the write transaction');
  assert.equal((await call(TRACK, { method: 'POST', user: ALICE, body: data })).status, 200);
  assert.equal(comments.length, 1);
  assert.equal((await call(TRACK, {
    method: 'POST', user: ALICE, body: { ...data, body: 'Changed retry' },
  })).status, 409);
  for (let index = 0; index < 20; index += 1) {
    comments.push({
      ...comments[0], _id: String(new mongoose.Types.ObjectId()), body: `Comment ${index}`, atSeconds: null,
    });
  }
  const firstPage = await call(TRACK);
  assert.equal(firstPage.headers.get('cache-control'), 'no-store');
  const first = await firstPage.json();
  assert.equal(first.data.length, 20);
  assert.equal(first.nextCursor, first.data[19].id);
  const older = await (await call(TRACK, { suffix: `?before=${first.nextCursor}` })).json();
  assert.deepEqual(older, { data: [saved], nextCursor: null });
  await t.test('comment page enriches distinct authors once and exposes only public author fields', async () => {
    const last = comments.at(-1);
    const previous = { authorId: last.authorId, authorName: last.authorName };
    Object.assign(last, { authorId: BOB, authorName: 'Bob' });
    try {
      const count = avatarReads.length;
      const page = await (await call(TRACK)).json();
      assert.equal(avatarReads.length, count + 1);
      assert.deepEqual(new Set(avatarReads.at(-1).ids), new Set([ALICE, BOB]));
      assert.equal(avatarReads.at(-1).session, null);
      assert.equal(page.data[0].author.avatarUrl, null);
      const alice = page.data.find(row => row.author.id === ALICE).author;
      assert.deepEqual(Object.keys(alice).sort(), ['avatarUrl', 'displayName', 'id', 'username']);
      assert.equal(alice.avatarUrl, profiles.get(ALICE).avatarUrl);
    } finally { Object.assign(last, previous); }
  });
  await t.test('existing comments and a replay use the current avatar without changing stored comments', async () => {
    const stored = JSON.stringify(comments);
    profiles.get(ALICE).avatarUrl = 'https://example.invalid/alice-updated.png';
    const page = await (await call(TRACK)).json();
    assert.equal(page.data[0].author.avatarUrl, profiles.get(ALICE).avatarUrl);
    const replay = await call(TRACK, { method: 'POST', user: ALICE, body: data });
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).data.author.avatarUrl, profiles.get(ALICE).avatarUrl);
    assert.equal(avatarReads.at(-1).session, session);
    assert.equal(JSON.stringify(comments), stored);
    assert.equal('avatarUrl' in comments[0], false);
  });
  await t.test('missing author keeps the historical name and ID with a null avatar', async () => {
    const profile = profiles.get(ALICE); profiles.delete(ALICE);
    try {
      const page = await (await call(TRACK)).json();
      assert.deepEqual(page.data[0].author, { id: ALICE, username: 'Alice', displayName: 'Alice', avatarUrl: null });
    } finally { profiles.set(ALICE, profile); }
  });
  await t.test('avatar query errors remain server errors and a POST rolls back', async () => {
    const before = comments.length; avatarFailure = true;
    try {
      for (const options of [{}, { method: 'POST', user: ALICE, body: { body: 'Rollback avatar enrichment', requestId: randomUUID() } }]) {
        const response = await call(TRACK, options);
        assert.equal(response.status, 500);
        const json = await response.json();
        assert.equal(JSON.stringify(json).includes('Private avatar query detail'), false);
        assert.equal(comments.length, before);
      }
    } finally { avatarFailure = false; }
  });
  await t.test('a private thread never queries author metadata', async () => {
    const before = avatarReads.length;
    assert.equal((await call(PRIVATE)).status, 404);
    assert.equal(avatarReads.length, before);
  });
  await t.test('profile display-name edits update old comments and replay while username stays historical', async () => {
    const user = profiles.get(ALICE);
    user.username = 'Alice'; user.displayName = 'New public stage name';
    const page = await (await call(TRACK)).json();
    assert.equal(page.data[0].author.displayName, user.displayName);
    assert.equal(page.data[0].author.username, 'Alice');
    const replay = await call(TRACK, { method: 'POST', user: ALICE, body: data });
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).data.author.displayName, user.displayName);
    const post = await call(TRACK, { method: 'POST', user: ALICE, body: {
      body: 'Current public name', requestId: randomUUID(), author: { displayName: 'Spoofed name' },
    } });
    assert.equal(post.status, 201); const created = (await post.json()).data;
    assert.equal(created.author.displayName, user.displayName);
    assert.equal(created.author.username, 'Alice');
    assert.equal('displayName' in comments.at(-1), false);
  });
  await t.test('clearing display name restores username for existing comments', async () => {
    profiles.get(ALICE).displayName = '';
    const page = await (await call(TRACK)).json();
    assert.equal(page.data[0].author.displayName, 'Alice');
    assert.equal(page.data[0].author.username, 'Alice');
  });
  assert.equal((await call(TRACK, { method: 'DELETE', user: BOB, suffix: `/${saved.id}` })).status, 404);
  assert.equal((await call(TRACK, { method: 'DELETE', user: ALICE, suffix: `/${saved.id}` })).status, 204);
  assert.equal(comments.some((comment) => comment._id === saved.id), false);
});
