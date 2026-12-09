const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { generateKeyPairSync } = require('node:crypto');
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
process.env.JWT_SECRET = 'provider-tests-only-signing-key-at-least-32-bytes';
process.env.GOOGLE_CLIENT_ID = 'fixture.apps.googleusercontent.com';
const User = require('../src/models/User');
const routes = require('../src/routes/auth.routes');
const limiter = require('../src/middlewares/auth-rate-limit.middleware');
const mail = require('../src/services/password-mail.service');
const authEvents = require('../src/services/auth-events.service');
const { createAccessToken, verifyAccessToken } = require('../src/config/jwt');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const cert = publicKey.export({ type: 'spki', format: 'pem' });
const OWNER = '507f1f77bcf86cd799439011';
const EMAIL = 'listener@gmail.com';
function credential(changes = {}, signingKey = privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ sub: 'google-fixture-sub', email: EMAIL, email_verified: true,
    name: 'Listener', aud: process.env.GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com',
    iat: now, exp: now + 3600, ...changes }, signingKey, { algorithm: 'RS256', keyid: 'fixture' });
}
function doc(values = {}) {
  return new User({ _id: OWNER, username: 'Listener', email: EMAIL, ...values });
}
function matches(user, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (value instanceof RegExp) return value.test(user[key]);
    if (key === '$or') return value.some(item => matches(user, item));
    if (value && typeof value === 'object' && !(value instanceof mongoose.Types.ObjectId)) {
      if ('$type' in value) return typeof user[key] === value.$type;
      if ('$gt' in value) return user[key] > value.$gt;
      if ('$exists' in value) return (user[key] !== undefined) === value.$exists;
    }
    return String(user[key]) === String(value);
  });
}
async function server(t, users = []) {
  limiter.resetKey('127.0.0.1');
  routes.recoveryLimiter.resetKey('127.0.0.1');
  const sent = [];
  const calls = [];
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args));
  t.mock.method(OAuth2Client.prototype, 'getFederatedSignonCertsAsync', async () => ({ certs: { fixture: cert }, format: 'PEM' }));
  t.mock.method(User, 'init', async () => {});
  t.mock.method(User.collection, 'listIndexes', () => ({ toArray: async () => [] }));
  t.mock.method(User, 'find', filter => ({ select: () => ({ limit: async limit => users.filter(user => matches(user, filter)).slice(0, limit) }) }));
  t.mock.method(User, 'findOne', filter => ({ select: async () => users.find(user => matches(user, filter)) || null }));
  t.mock.method(User, 'findById', id => {
    const user = users.find(item => String(item._id) === String(id)) || null;
    return { then: (resolve, reject) => Promise.resolve(user).then(resolve, reject), select: async () => user };
  });
  t.mock.method(User, 'exists', async filter => users.some(user => matches(user, filter)));
  t.mock.method(User, 'create', async values => {
    if (users.some(user => (values.email && user.email === values.email) || (values.googleSub && user.googleSub === values.googleSub) || (values.usernameKey && user.usernameKey === values.usernameKey))) {
      throw Object.assign(new Error('Fixture duplicate'), { code: 11000 });
    }
    const user = doc({ ...values, email: values.email, _id: new mongoose.Types.ObjectId() });
    await user.validate(); users.push(user); return user;
  });
  function update(filter, change) {
    calls.push({ filter, change });
    const user = users.find(item => matches(item, filter));
    if (!user) return null;
    Object.assign(user, change.$set);
    for (const [key, increment] of Object.entries(change.$inc || {})) user[key] = (user[key] || 0) + increment;
    for (const key of Object.keys(change.$unset || {})) user[key] = undefined;
    return user;
  }
  t.mock.method(User, 'updateOne', async (filter, change) => ({ modifiedCount: update(filter, change) ? 1 : 0 }));
  t.mock.method(User, 'findOneAndUpdate', async (filter, change) => update(filter, change));
  t.mock.method(mail, 'isConfigured', () => true);
  t.mock.method(mail, 'sendReset', async (email, token) => { sent.push({ email, token }); });
  const app = express(); app.use(express.json()); app.use('/api/auth', routes);
  const listener = app.listen(0, '127.0.0.1'); await once(listener, 'listening');
  t.after(async () => {
    listener.closeAllConnections();
    await new Promise(resolve => listener.close(resolve));
    limiter.resetKey('127.0.0.1');
    routes.recoveryLimiter.resetKey('127.0.0.1');
  });
  async function send(path, body, options = {}) {
    const response = await fetch('http://127.0.0.1:' + listener.address().port + '/api/auth/' + path, {
      method: options.method || 'POST',
      headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json', ...options.headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json(), headers: response.headers };
  }
  return { send, users, sent, calls, logs, listener, url: 'http://127.0.0.1:' + listener.address().port };
}

test('Google verifies a real RSA token and creates one passwordless account with a safe response', async t => {
  const f = await server(t);
  const first = await f.send('google', { credential: credential() });
  assert.equal(first.status, 200);
  assert.equal(f.users.length, 1);
  assert.equal(f.users[0].passwordHash, undefined);
  assert.equal(first.body.data.user.googleSub, undefined);
  assert.equal(first.body.data.user.sessionVersion, undefined);
  assert.equal(first.body.data.user.passwordResetHash, undefined);
  assert.equal(verifyAccessToken(first.body.data.accessToken).sub, String(f.users[0]._id));
  const second = await f.send('google', { credential: credential() });
  assert.equal(second.body.data.user._id, first.body.data.user._id);
  assert.equal(f.users.length, 1);
});
for (const [name, changes] of [
  ['audience', { aud: 'another-client' }], ['issuer', { iss: 'https://attacker.invalid' }],
  ['expiry', { iat: 1, exp: 2 }], ['unverified email', { email_verified: false }],
]) test('Google rejects invalid ' + name, async t => {
  const f = await server(t);
  assert.ok([401, 403].includes((await f.send('google', { credential: credential(changes) })).status));
  assert.equal(f.users.length, 0);
});
test('Google rejects a forged signature', async t => {
  const f = await server(t);
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  assert.equal((await f.send('google', { credential: credential({}, other.privateKey) })).status, 401);
});
test('Google rejects untrusted/missing origins and form content types before verification', async t => {
  const f = await server(t);
  for (const origin of ['https://untrusted.invalid', 'null', '']) {
    assert.equal((await f.send('google', { credential: credential() }, { headers: { Origin: origin } })).status, 403);
  }
  assert.equal((await f.send('google', { credential: credential() }, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
});
test('Google disabled configuration and invalid inputs have explicit errors', async t => {
  const f = await server(t);
  assert.equal((await f.send('google', {})).status, 400);
  assert.equal((await f.send('google', { credential: {} })).status, 400);
  const previous = process.env.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_ID = '';
  t.after(() => { process.env.GOOGLE_CLIENT_ID = previous; });
  assert.equal((await f.send('google', { credential: credential() })).status, 503);
});
test('Google email collision requires authenticated linking and keeps the original User ID', async t => {
  const existing = doc({ passwordHash: await bcrypt.hash('fixture-password', 12) });
  const f = await server(t, [existing]);
  const result = await f.send('google', { credential: credential() });
  assert.equal(result.status, 409);
  assert.equal(result.body.code, 'GOOGLE_LINK_REQUIRED');
  assert.equal(existing.googleSub, undefined);
  assert.equal((await f.send('google/link', { credential: credential() })).status, 401);
  const linked = await f.send('google/link', { credential: credential() },
    { headers: { Authorization: 'Bearer ' + createAccessToken(OWNER) } });
  assert.equal(linked.status, 200);
  assert.equal(linked.body.data.user._id, OWNER);
  assert.equal(f.users.length, 1);
  assert.equal(existing.googleSub, 'google-fixture-sub');
});
test('Google linking cannot use a different email or an identity linked to another user', async t => {
  const f = await server(t, [doc({ passwordHash: 'fixture-hash' }),
    doc({ _id: new mongoose.Types.ObjectId(), email: 'other@gmail.com', googleSub: 'taken' })]);
  const headers = { Authorization: 'Bearer ' + createAccessToken(OWNER) };
  assert.equal((await f.send('google/link', { credential: credential({ email: 'other@gmail.com' }) }, { headers })).status, 409);
  assert.equal((await f.send('google/link', { credential: credential({ sub: 'taken' }) }, { headers })).status, 409);
});
test('Google third-party email must register first, while an existing linked subject survives email changes', async t => {
  const f = await server(t);
  assert.equal((await f.send('google', { credential: credential({ email: 'someone@example.org' }) })).status, 403);
  const original = doc({ googleSub: 'google-fixture-sub' }); f.users.push(original);
  assert.equal((await f.send('google', { credential: credential({ email: 'changed@example.org' }) })).body.data.user._id, OWNER);
});
test('Concurrent Google first sign-in creates only one identity and never links by duplicate email', async t => {
  const f = await server(t);
  const results = await Promise.all(Array.from({ length: 3 }, () => f.send('google', { credential: credential() })));
  assert.ok(results.every(result => result.status === 200));
  assert.equal(new Set(results.map(result => result.body.data.user._id)).size, 1);
  assert.equal(f.users.length, 1);
});
test('Password login for a Google-only account gives the normal generic 401', async t => {
  const f = await server(t, [doc({ googleSub: 'fixture-sub' })]);
  assert.equal((await f.send('login', { email: EMAIL, password: 'fixture-password' })).status, 401);
});
test('Account methods returns flags without private provider fields', async t => {
  const f = await server(t, [doc({ googleSub: 'fixture-sub' })]);
  assert.equal((await f.send('methods', undefined, { method: 'GET' })).status, 401);
  const result = await f.send('methods', undefined, { method: 'GET', headers: { Authorization: 'Bearer ' + createAccessToken(OWNER) } });
  assert.deepEqual(result.body, { data: { googleLinked: true, hasPassword: false } });
});
test('Recovery stores a hash, sends the raw token only to mail, consumes it once and revokes legacy tokens', async t => {
  const user = doc({ passwordHash: await bcrypt.hash('old-fixture-password', 12) });
  const f = await server(t, [user]);
  const before = createAccessToken(OWNER);
  assert.equal((await f.send('forgot-password', { email: ' LISTENER@GMAIL.COM ' })).status, 202);
  assert.equal(f.sent.length, 1);
  assert.match(user.passwordResetHash, /^[a-f0-9]{64}$/);
  assert.notEqual(user.passwordResetHash, f.sent[0].token);
  assert.ok(user.passwordResetExpiresAt > Date.now() + 14 * 60 * 1000);
  let resetEvents = 0;
  const off = authEvents.onPasswordReset(() => resetEvents++); t.after(off);
  const body = { token: f.sent[0].token, password: 'new-fixture-password' };
  const results = await Promise.all([f.send('reset-password', body), f.send('reset-password', body)]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
  assert.equal(resetEvents, 1);
  assert.equal(user.passwordResetHash, undefined);
  assert.equal(user.sessionVersion, 1);
  assert.ok(await bcrypt.compare(body.password, user.passwordHash));
  assert.equal((await f.send('me', undefined, { method: 'GET', headers: { Authorization: 'Bearer ' + before } })).status, 401);
  const login = await f.send('login', { email: EMAIL, password: body.password });
  assert.equal(login.status, 200);
  assert.equal(verifyAccessToken(login.body.data.accessToken).ver, 1);
});
test('Recovery response is the same for missing and Google-only accounts', async t => {
  const f = await server(t, [doc({ googleSub: 'fixture-sub' })]);
  const first = await f.send('forgot-password', { email: EMAIL });
  const second = await f.send('forgot-password', { email: 'missing@example.invalid' });
  assert.equal(first.status, 202); assert.deepEqual(first.body, second.body);
  assert.equal(f.sent.length, 0);
});
test('Recovery rejects expired, malformed, consumed tokens and invalid passwords', async t => {
  const f = await server(t);
  assert.equal((await f.send('forgot-password', { email: {} })).status, 400);
  assert.equal((await f.send('reset-password', { token: 'a'.repeat(64), password: 'short' })).status, 400);
  assert.equal((await f.send('reset-password', { token: {}, password: 'fixture-password' })).status, 400);
  assert.equal((await f.send('reset-password', { token: 'a'.repeat(64), password: 'fixture-password' })).status, 400);
});
test('Recovery mail failure clears only the matching token and does not disclose account existence', async t => {
  const user = doc({ passwordHash: 'fixture-hash' });
  const f = await server(t, [user]);
  t.mock.method(mail, 'sendReset', async () => { throw new Error('Private SMTP diagnostic'); });
  const response = await f.send('forgot-password', { email: EMAIL });
  assert.equal(response.status, 202);
  assert.equal(user.passwordResetHash, undefined);
  assert.ok(!JSON.stringify(response.body).includes('SMTP'));
});
test('Recovery unavailable configuration returns a service error and has its own quota', async t => {
  const f = await server(t);
  t.mock.method(mail, 'isConfigured', () => false);
  assert.equal((await f.send('forgot-password', { email: EMAIL })).status, 503);
  for (let i = 0; i < 4; i++) await f.send('forgot-password', { email: EMAIL });
  const limited = await f.send('forgot-password', { email: EMAIL });
  assert.equal(limited.status, 429); assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal((await f.send('login', { email: EMAIL, password: 'fixture-password' })).status, 401);
});

test('Password reset disconnects an existing socket and rejects its old token on reconnect', async t => {
  const { io: connect } = require('socket.io-client');
  const { attachTrackRealtime } = require('../src/realtime/track-realtime');
  const user = doc({ passwordHash: 'fixture-hash' });
  const f = await server(t, [user]);
  const realtime = attachTrackRealtime(f.listener, {
    loadUser: async () => user,
    loadTrack: async id => ({ _id: id, isPublic: true, likesCount: 0 }),
  });
  const token = createAccessToken(OWNER);
  const socket = connect(f.url, { auth: { token }, transports: ['websocket'], reconnection: false });
  try {
    await once(socket, 'connect');
    await f.send('forgot-password', { email: EMAIL });
    const expired = once(socket, 'auth:expired');
    const disconnected = once(socket, 'disconnect');
    assert.equal((await f.send('reset-password', { token: f.sent[0].token, password: 'updated-fixture-password' })).status, 200);
    await expired; await disconnected;
    const old = connect(f.url, { auth: { token }, transports: ['websocket'], reconnection: false });
    try {
      const [error] = await once(old, 'connect_error');
      assert.equal(error.data.code, 'UNAUTHENTICATED');
    } finally { old.close(); }
  } finally { socket.close(); await realtime.close(); }
});

test('Username-only registration requires no email and login ignores username letter case', async t => {
  const f = await server(t);
  const created = await f.send('register', { username: 'New.Listener', password: 'fixture-password' });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.user.email, undefined);
  assert.equal(created.body.data.user.usernameKey, undefined);
  assert.equal(f.users[0].usernameKey, 'new.listener');
  const login = await f.send('login', { username: ' NEW.LISTENER ', password: 'fixture-password' });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.user._id, created.body.data.user._id);
  assert.equal((await f.send('login', { username: 'missing-listener', password: 'fixture-password' })).status, 401);
  assert.equal((await f.send('login', { username: 'New.Listener', password: 'wrong-fixture-password' })).status, 401);
});
test('Username is reserved across case variants and legacy password names', async t => {
  const f = await server(t, [doc({ username: 'Old.Name', passwordHash: 'fixture-hash' })]);
  assert.equal((await f.send('register', { username: 'OLD.NAME', password: 'fixture-password' })).status, 409);
  assert.equal((await f.send('register', { username: 'invalid name', password: 'fixture-password' })).status, 400);
  assert.equal((await f.send('register', { username: { $gt: '' }, password: 'fixture-password' })).status, 400);
});
test('Unique legacy names still log in, while ambiguous display names never select an arbitrary account', async t => {
  const hash = await bcrypt.hash('fixture-password', 12);
  const f = await server(t, [doc({ username: 'Legacy listener', passwordHash: hash })]);
  assert.equal((await f.send('login', { username: 'LEGACY LISTENER', password: 'fixture-password' })).status, 200);
  f.users.push(doc({ _id: new mongoose.Types.ObjectId(), username: 'legacy listener', email: 'other@example.invalid', passwordHash: hash }));
  assert.equal((await f.send('login', { username: 'Legacy listener', password: 'fixture-password' })).status, 409);
});
test('Google display names alone never become local password identities', async t => {
  const f = await server(t, [doc({ username: 'OnlyGoogle', googleSub: 'fixture-sub' })]);
  assert.equal((await f.send('login', { username: 'OnlyGoogle', password: 'fixture-password' })).status, 401);
});
test('Linking Google to a username-only account requires its password and keeps User ID', async t => {
  const local = doc({ username: 'localname', email: undefined, usernameKey: 'localname', passwordHash: await bcrypt.hash('fixture-password', 12) });
  const f = await server(t, [local]);
  const headers = { Authorization: 'Bearer ' + createAccessToken(OWNER) };
  assert.equal((await f.send('google/link', { credential: credential() }, { headers })).status, 403);
  const linked = await f.send('google/link', { credential: credential(), password: 'fixture-password' }, { headers });
  assert.equal(linked.status, 200);
  assert.equal(linked.body.data.user._id, OWNER);
  assert.equal(local.email, EMAIL);
  assert.equal(local.usernameKey, 'localname');
  assert.equal(f.users.length, 1);
});
test('Linking cannot claim a Google email already belonging to another User', async t => {
  const local = doc({ username: 'localname', email: undefined, passwordHash: await bcrypt.hash('fixture-password', 12) });
  const f = await server(t, [local, doc({ _id: new mongoose.Types.ObjectId(), email: EMAIL })]);
  const result = await f.send('google/link', { credential: credential(), password: 'fixture-password' },
    { headers: { Authorization: 'Bearer ' + createAccessToken(OWNER) } });
  assert.equal(result.status, 409);
  assert.equal(local.email, undefined);
  assert.equal(local.googleSub, undefined);
});
test('Username recovery sends only to a linked email and does not reveal unlinked or unknown accounts', async t => {
  const f = await server(t, [
    doc({ username: 'unlinked', email: undefined, usernameKey: 'unlinked', passwordHash: 'fixture-hash' }),
    doc({ _id: new mongoose.Types.ObjectId(), username: 'linked', email: EMAIL, usernameKey: 'linked', passwordHash: 'fixture-hash' }),
  ]);
  const unlinked = await f.send('forgot-password', { username: 'unlinked' });
  const missing = await f.send('forgot-password', { username: 'missing' });
  assert.deepEqual(unlinked.body, missing.body);
  assert.equal(f.sent.length, 0);
  assert.equal((await f.send('forgot-password', { username: 'linked' })).status, 202);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].email, EMAIL);
});


test('Username-only registration refuses to write while the legacy full email index remains', async t => {
  const f = await server(t);
  t.mock.method(User.collection, 'listIndexes', () => ({ toArray: async () => [{ name: 'email_1', key: { email: 1 }, unique: true }] }));
  assert.equal((await f.send('register', { username: 'newname', password: 'fixture-password' })).status, 503);
  assert.equal(f.users.length, 0);
});
test('Adding a recovery email requires an authoritative Google Gmail or Workspace identity', async t => {
  const f = await server(t, [doc({ email: undefined, passwordHash: 'fixture-hash' })]);
  const result = await f.send('google/link', { credential: credential({ email: 'someone@example.org' }), password: 'fixture-password' },
    { headers: { Authorization: 'Bearer ' + createAccessToken(OWNER) } });
  assert.equal(result.status, 403);
  assert.equal(f.users[0].email, undefined);
});


test('Username login rejects control characters before identity lookup', async t => {
  const f = await server(t);
  assert.equal((await f.send('login', { username: 'bad\u0000name', password: 'fixture-password' })).status, 400);
});
test('Username recovery rejects control characters before identity lookup', async t => {
  const f = await server(t);
  assert.equal((await f.send('forgot-password', { username: 'bad\u0000name' })).status, 400);
});
