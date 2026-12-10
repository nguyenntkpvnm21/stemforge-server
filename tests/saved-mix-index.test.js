const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ensureIndexes, verifyReady, DECLARATIONS, COLLECTION } = require('../src/services/saved-mix-index.service');
function fixture({ exists = true, indexes = [], options = {} } = {}) {
  const state = { exists, indexes: [{ name: '_id_', key: { _id: 1 }, v: 2 }, ...structuredClone(indexes)], created: [] };
  const db = {
    listCollections: () => ({ toArray: async () => state.exists ? [{ name: COLLECTION, type: 'collection', options }] : [] }),
    async createCollection(name) { assert.equal(name, COLLECTION); state.exists = true; },
    collection(name) { assert.equal(name, COLLECTION); return {
      listIndexes: () => ({ toArray: async () => structuredClone(state.indexes) }),
      async createIndex(key, opts) { state.created.push(opts.name); state.indexes.push({ key, ...opts }); },
    }; },
  };
  return { db, state };
}
const valid = () => DECLARATIONS.map(([key, opts]) => ({ key, ...opts }));
test('Saved Mix provisioning defaults to read-only and startup fails closed until ready', async () => {
  const f = fixture({ exists: false });
  const result = await ensureIndexes(f.db);
  assert.equal(result.ready, false); assert.equal(result.missing.length, 3);
  assert.equal(f.state.exists, false); assert.equal(f.state.created.length, 0);
  await assert.rejects(verifyReady(f.db), /collection missing/);
});
test('Saved Mix apply is additive, verifies exactly three indexes and is repeatable', async () => {
  const f = fixture({ exists: false });
  const original = structuredClone(f.state.indexes[0]);
  assert.equal((await ensureIndexes(f.db, { apply: true, requireReady: true })).ready, true);
  assert.equal(f.state.created.length, 3); assert.deepEqual(f.state.indexes[0], original);
  assert.deepEqual((await ensureIndexes(f.db, { apply: true })).createdIndexes, []);
  await verifyReady(f.db);
});
for (const patch of [{ unique: false }, { sparse: true }, { hidden: true }, { key: { requestId: 1, ownerId: 1 } },
  { collation: { locale: 'en' } }, { partialFilterExpression: { ownerId: { $exists: true } } }]) {
  test('Saved Mix refuses incompatible uniqueness/options without DDL: ' + JSON.stringify(patch), async () => {
    const indexes = valid(); Object.assign(indexes[0], patch); const f = fixture({ indexes });
    await assert.rejects(ensureIndexes(f.db, { apply: true })); assert.deepEqual(f.state.created, []);
  });
}
test('Saved Mix refuses wrong TTL, equivalent renamed indexes and unsafe collection options', async () => {
  const indexes = valid(); indexes[2].expireAfterSeconds = 86400;
  await assert.rejects(verifyReady(fixture({ indexes }).db), /TTL/);
  const renamed = valid(); renamed[0].name = 'wrong_name';
  await assert.rejects(ensureIndexes(fixture({ indexes: renamed }).db, { apply: true }), /another name/);
  for (const options of [{ capped: true }, { timeseries: {} }, { collation: { locale: 'en' } }])
    await assert.rejects(verifyReady(fixture({ indexes: valid(), options }).db));
});
test('Saved Mix Swagger describes auth, strict settings, all methods and revision protection', () => {
  const spec = require('../src/config/swagger');
  for (const path of ['/api/mixes', '/api/mixes/mine', '/api/mixes/{mixId}']) assert.ok(spec.paths[path]);
  assert.equal(spec.paths['/api/mixes'].post.security[0].bearerAuth.length, 0);
  assert.equal(spec.components.schemas.SavedMixSnapshot.additionalProperties, false);
  assert.ok(spec.paths['/api/mixes/{mixId}'].delete.requestBody);
});
