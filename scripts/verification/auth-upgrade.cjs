// Optional isolated MongoDB proof. Never loads dotenv or accepts a database URI.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { randomBytes, generateKeyPairSync } = require('node:crypto');
const { once } = require('node:events');
const { MongoMemoryReplSet } = require('./track-idempotency/node_modules/mongodb-memory-server');
const root = path.resolve(__dirname, '../..');
const source = createRequire(path.join(root, 'package.json'));
const mongoose = source('mongoose');
const express = source('express');
const jwt = source('jsonwebtoken');
const { OAuth2Client } = source('google-auth-library');
const { io: connect } = source('socket.io-client');
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.GOOGLE_CLIENT_ID = 'isolated-fixture.apps.googleusercontent.com';
const User = source('./src/models/User');
const authRoutes = source('./src/routes/auth.routes');
const { attachTrackRealtime } = source('./src/realtime/track-realtime');
const mail = source('./src/services/password-mail.service');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const originalCerts = OAuth2Client.prototype.getFederatedSignonCertsAsync;
const originalMail = { ...mail };
let repl, listener, realtime;
const sockets = [];
const database = 'sf_auth_' + randomBytes(8).toString('hex');
const sent = [];
const checks = [];
async function group(name, check) { await check(); checks.push(name); console.log('PASS ' + name); }
function credential(email = 'fixture@gmail.com', sub = 'google-fixture-1') {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ sub, email, email_verified: true, name: 'Isolated fixture',
    aud: process.env.GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', iat: now, exp: now + 3600 },
    privateKey, { algorithm: 'RS256', keyid: 'fixture' });
}
async function main() {
  try {
    const binary = { version: '8.0.34' };
    // Optional binary path only. No database address can be provided from the environment.
    if (process.env.MONGOMS_SYSTEM_BINARY) binary.systemBinary = process.env.MONGOMS_SYSTEM_BINARY;
    repl = await MongoMemoryReplSet.create({ binary, replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' } });
    const uri = repl.getUri(database);
    const parsed = new URL(uri);
    assert.equal(parsed.hostname, '127.0.0.1');
    assert.equal(parsed.pathname, '/' + database);
    assert.ok(parsed.searchParams.get('replicaSet'));
    assert.ok(parsed.port);
    await mongoose.connect(uri, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
    await User.createCollection();
    const { prepareUserIndexes } = source('./scripts/prepare-auth-indexes');
    await User.collection.createIndex({ email: 1 }, { name: 'email_1', unique: true });
    await group('auth index migration dry-run, safe replacement and repeat apply', async () => {
      const dry = await prepareUserIndexes(User.collection, false);
      assert.equal(dry.ready, false);
      assert.equal(dry.legacyEmailIndexPresent, true);
      assert.equal((await prepareUserIndexes(User.collection, true)).ready, true);
      const before = await User.collection.listIndexes().toArray();
      assert.equal((await prepareUserIndexes(User.collection, true)).ready, true);
      assert.deepEqual(await User.collection.listIndexes().toArray(), before);
    });
    OAuth2Client.prototype.getFederatedSignonCertsAsync = async () => ({
      certs: { fixture: publicKey.export({ type: 'spki', format: 'pem' }) }, format: 'PEM',
    });
    mail.isConfigured = () => true;
    mail.sendReset = async (email, token) => { sent.push({ email, token }); };
    const app = express(); app.use(express.json()); app.use('/api/auth', authRoutes);
    listener = app.listen(0, '127.0.0.1'); await once(listener, 'listening');
    realtime = attachTrackRealtime(listener, { loadTrack: async id => ({ _id: id, isPublic: true, likesCount: 0 }) });
    const url = 'http://127.0.0.1:' + listener.address().port;
    async function send(route, body, token) {
      const result = await fetch(url + '/api/auth/' + route, {
        method: route === 'me' ? 'GET' : 'POST',
        headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
      });
      return { status: result.status, body: await result.json() };
    }
    let googleId;
    await group('real unique partial index, concurrent first Google sign-in', async () => {
      const results = await Promise.all(Array.from({ length: 4 }, () => send('google', { credential: credential() })));
      assert.ok(results.every(result => result.status === 200));
      assert.equal(new Set(results.map(result => result.body.data.user._id)).size, 1);
      googleId = results[0].body.data.user._id;
      assert.equal(await User.countDocuments({ googleSub: 'google-fixture-1' }), 1);
      const index = (await User.collection.listIndexes().toArray()).find(item => item.key.googleSub === 1);
      assert.equal(index.unique, true);
      assert.deepEqual(index.partialFilterExpression, { googleSub: { $type: 'string' } });
      const namesBefore = (await User.collection.listIndexes().toArray()).map(item => item.name).sort();
      await User.createIndexes();
      assert.deepEqual((await User.collection.listIndexes().toArray()).map(item => item.name).sort(), namesBefore);
    });
    let oldToken, ownerId;
    await group('password accounts coexist without a Google identity; explicit link retains User ID', async () => {
      const first = await send('register', { username: 'Password_fixture', email: 'password@gmail.com', password: 'fixture-only-password' });
      const second = await send('register', { username: 'Other_fixture', email: 'other@example.invalid', password: 'fixture-only-password' });
      assert.equal(first.status, 201); assert.equal(second.status, 201);
      oldToken = first.body.data.accessToken; ownerId = first.body.data.user._id;
      const clash = await send('google', { credential: credential('password@gmail.com', 'google-password-fixture') });
      assert.equal(clash.status, 409);
      const linked = await send('google/link', { credential: credential('password@gmail.com', 'google-password-fixture') }, oldToken);
      assert.equal(linked.status, 200); assert.equal(linked.body.data.user._id, ownerId);
      assert.equal(await User.countDocuments({}), 3);
    });
    let resetToken;
    const socket = connect(url, { auth: { token: oldToken }, transports: ['websocket'], reconnection: false });
    sockets.push(socket); await once(socket, 'connect');
    await group('reset stores only hash and parallel consumption succeeds once, revoking REST and socket sessions', async () => {
      assert.equal((await send('forgot-password', { email: 'password@gmail.com' })).status, 202);
      resetToken = sent.at(-1).token;
      const stored = await User.findById(ownerId).select('+passwordResetHash +passwordResetExpiresAt');
      assert.notEqual(stored.passwordResetHash, resetToken);
      assert.ok(stored.passwordResetExpiresAt > Date.now());
      const expired = once(socket, 'auth:expired'); const disconnected = once(socket, 'disconnect');
      const results = await Promise.all([1, 2].map(() => send('reset-password', { token: resetToken, password: 'new-fixture-password' })));
      assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
      await expired; await disconnected;
      assert.equal((await send('me', undefined, oldToken)).status, 401);
      const fresh = await send('login', { email: 'password@gmail.com', password: 'new-fixture-password' });
      assert.equal(fresh.status, 200);
      assert.equal((await send('me', undefined, fresh.body.data.accessToken)).status, 200);
      const user = await User.findById(ownerId);
      assert.equal(user.sessionVersion, 1);
      assert.equal(String(user._id), ownerId);
      assert.equal(await User.countDocuments({ _id: googleId }), 1);
    });
    await group('expired reset link is rejected and a consumed link stays invalid', async () => {
      const { createHash } = require('node:crypto');
      const expired = randomBytes(32).toString('hex');
      await User.updateOne({ _id: ownerId }, { $set: {
        passwordResetHash: createHash('sha256').update(expired).digest('hex'),
        passwordResetExpiresAt: new Date(Date.now() - 1000),
      } });
      assert.equal((await send('reset-password', { token: expired, password: 'another-fixture-password' })).status, 400);
      assert.equal((await send('reset-password', { token: resetToken, password: 'another-fixture-password' })).status, 400);
    });
    authRoutes.recoveryLimiter.resetKey('127.0.0.1');
    source('./src/middlewares/auth-rate-limit.middleware').resetKey('127.0.0.1');
    await group('multiple email-free accounts, duplicate username race and username login', async () => {
      const first = await send('register', { username: 'NoEmail.One', password: 'fixture-only-password' });
      const second = await send('register', { username: 'NoEmail.Two', password: 'fixture-only-password' });
      assert.equal(first.status, 201); assert.equal(second.status, 201);
      assert.equal(first.body.data.user.email, undefined);
      const results = await Promise.all([1, 2, 3].map(() => send('register', {
        username: 'Concurrent.Name', password: 'fixture-only-password',
      })));
      assert.equal(results.filter(result => result.status === 201).length, 1);
      assert.equal(results.filter(result => result.status === 409).length, 2);
      assert.equal(await User.countDocuments({ usernameKey: 'concurrent.name' }), 1);
      const login = await send('login', { username: 'NOEMAIL.ONE', password: 'fixture-only-password' });
      assert.equal(login.status, 200);
      assert.equal(login.body.data.user._id, first.body.data.user._id);
    });
    console.log(JSON.stringify({ groupsPassed: checks.length, mongodb: (await mongoose.connection.db.admin().command({ buildInfo: 1 })).version }));
  } finally {
    OAuth2Client.prototype.getFederatedSignonCertsAsync = originalCerts;
    Object.assign(mail, originalMail);
    for (const socket of sockets) socket.close();
    if (realtime) await realtime.close();
    else if (listener) { listener.closeAllConnections(); await new Promise(resolve => listener.close(resolve)); }
    try {
      if (mongoose.connection.readyState === 1) {
        assert.equal(mongoose.connection.name, database);
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
      if (repl) await repl.stop({ doCleanup: true, force: true });
    }
    console.log('Cleanup complete: HTTP/sockets closed, isolated database removed, Mongoose disconnected, replica set stopped.');
  }
}
main().catch(error => { console.error(error.name, error.code || '', 'Isolated Auth proof failed.'); process.exitCode = 1; });
