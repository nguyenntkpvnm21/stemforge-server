const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { setImmediate: tick } = require('node:timers/promises');

function deferred() {
  let resolve; let reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
function bootstrap(t) {
  const database = deferred();
  const index = deferred();
  const idempotency = deferred();
  const savedMix = deferred();
  const listening = deferred();
  const calls = [];
  const process = new EventEmitter();
  process.env = {};
  process.exit = code => calls.push(`exit:${code}`);
  const dependencies = {
    dotenv: { config() {} },
    'node:dns': {},
    'node:http': { createServer: () => ({
      listen() { calls.push('listen'); this.listening = true; },
      close(callback) { calls.push('http.close'); callback(); },
    }) },
    './app': {},
    './config/database': () => database.promise,
    './models/TrackLike': { init: () => { calls.push('index'); return index.promise; } },
    mongoose: { connection: { db: {} }, disconnect: async () => { calls.push('db.disconnect'); } },
    './services/track-idempotency-index.service': { verifyReady: () => {
      calls.push('idempotency'); return idempotency.promise;
    } },
    './services/saved-mix-index.service': { verifyReady: () => { calls.push('savedMix'); return savedMix.promise; } },
    './services/listening-index.service': { verifyReady: () => { calls.push('listening'); return listening.promise; } },
    './realtime/track-realtime': { attachTrackRealtime: () => {
      calls.push('attach');
      return { close: async () => { calls.push('realtime.close'); } };
    } },
  };
  const timers = new Set();
  t.after(() => { for (const timer of timers) clearTimeout(timer); });
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/server'), 'utf8'), {
    require(name) { assert.ok(name in dependencies, name); return dependencies[name]; },
    process, console: { log() {}, error() {} },
    setTimeout(fn, ms) { const timer = setTimeout(fn, ms); timers.add(timer); return timer; },
    clearTimeout,
  });
  return { calls, database, index, idempotency, savedMix, listening, process };
}

test('bootstrap attaches Socket.IO only after DB/index readiness; shutdown drains before DB disconnect once', async t => {
  const f = bootstrap(t);
  assert.deepEqual(f.calls, []);
  f.database.resolve(); await tick();
  assert.deepEqual(f.calls, ['index']);
  f.index.resolve(); await tick();
  assert.deepEqual(f.calls, ['index', 'idempotency']);
  f.idempotency.resolve(); await tick();
  assert.deepEqual(f.calls, ['index', 'idempotency', 'savedMix']);
  f.savedMix.resolve(); await tick();
  assert.deepEqual(f.calls, ['index', 'idempotency', 'savedMix', 'listening']);
  f.listening.resolve(); await tick();
  assert.deepEqual(f.calls, ['index', 'idempotency', 'savedMix', 'listening', 'attach', 'listen']);
  f.process.emit('SIGTERM'); f.process.emit('SIGINT'); await tick();
  assert.deepEqual(f.calls, ['index', 'idempotency', 'savedMix', 'listening', 'attach', 'listen', 'realtime.close', 'db.disconnect']);
});

for (const stage of ['database', 'index', 'idempotency', 'savedMix', 'listening']) test(`shutdown during ${stage} startup cannot start a late HTTP listener`, async t => {
  const f = bootstrap(t);
  if (stage !== 'database') { f.database.resolve(); await tick(); }
  if (['idempotency', 'savedMix', 'listening'].includes(stage)) { f.index.resolve(); await tick(); }
  if (['savedMix','listening'].includes(stage)) { f.idempotency.resolve(); await tick(); }
  if (stage === 'listening') { f.savedMix.resolve(); await tick(); }
  f.process.emit('SIGTERM'); await tick();
  f.database.resolve(); f.index.resolve(); f.idempotency.resolve(); f.savedMix.resolve(); f.listening.resolve(); await tick();
  assert.equal(f.calls.includes('listen'), false);
  assert.equal(f.calls.includes('attach'), false);
  assert.equal(f.calls.filter(call => call === 'db.disconnect').length, 1);
});

test('missing/incompatible idempotency indexes fail startup before attach/listen and disconnect DB', async t => {
  const f = bootstrap(t);
  f.database.resolve(); f.index.resolve(); await tick();
  f.idempotency.reject(new Error('Indexes not provisioned')); await tick();
  assert.equal(f.calls.includes('listen'), false);
  assert.equal(f.calls.includes('attach'), false);
  assert.ok(f.calls.includes('db.disconnect'));
  assert.ok(f.calls.includes('exit:1'));
});

test('readiness rejection after shutdown does not listen, disconnect twice or report a new startup failure', async t => {
  const f = bootstrap(t);
  f.database.resolve(); f.index.resolve(); await tick();
  f.process.emit('SIGTERM'); await tick();
  f.idempotency.reject(new Error('Connection closed during shutdown')); await tick();
  assert.equal(f.calls.includes('listen'), false);
  assert.equal(f.calls.filter(call => call === 'db.disconnect').length, 1);
  assert.equal(f.calls.includes('exit:1'), false);
});

test('missing Saved Mix indexes fail startup before HTTP/Socket.IO accepts requests', async t => {
  const f = bootstrap(t);
  f.database.resolve(); f.index.resolve(); f.idempotency.resolve(); await tick();
  f.savedMix.reject(new Error('Saved Mix indexes missing')); await tick();
  assert.equal(f.calls.includes('listen'), false); assert.equal(f.calls.includes('attach'), false);
  assert.ok(f.calls.includes('db.disconnect')); assert.ok(f.calls.includes('exit:1'));
});


test('missing Listening indexes fail startup before HTTP/Socket.IO accepts requests', async t => {
  const f = bootstrap(t);
  f.database.resolve(); f.index.resolve(); f.idempotency.resolve(); f.savedMix.resolve(); await tick();
  f.listening.reject(new Error('Listening indexes missing')); await tick();
  assert.equal(f.calls.includes('listen'), false); assert.equal(f.calls.includes('attach'), false);
  assert.ok(f.calls.includes('db.disconnect')); assert.ok(f.calls.includes('exit:1'));
});
