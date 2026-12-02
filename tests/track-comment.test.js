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
  const query = (result) => ({
    select() { return this; },
    session(value) { assert.equal(value, session); return this; },
    lean() { return this; },
    async exec() { return result; },
  });
  const isPublic = ({ _id, isPublic }) => _id === TRACK && isPublic === true;

  t.mock.method(User, 'findById', async (id) => ({ _id: id, username: users[id] }));
  t.mock.method(mongoose.connection, 'transaction', async (operation) => operation(session));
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
    id: comments[0]._id, author: { id: ALICE, username: 'Alice' },
    body: 'Solo here', atSeconds: 30, createdAt: comments[0].createdAt.toISOString(),
  });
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
  assert.equal((await call(TRACK, { method: 'DELETE', user: BOB, suffix: `/${saved.id}` })).status, 404);
  assert.equal((await call(TRACK, { method: 'DELETE', user: ALICE, suffix: `/${saved.id}` })).status, 204);
  assert.equal(comments.some((comment) => comment._id === saved.id), false);
});
