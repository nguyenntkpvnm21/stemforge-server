const { test } = require('node:test');
const assert = require('node:assert/strict');
const { prepareUserIndexes, EXPECTED } = require('../scripts/prepare-auth-indexes');
function catalog() {
  let indexes = [{ name: '_id_', key: { _id: 1 }, v: 2 },
    { name: 'email_1', key: { email: 1 }, unique: true, v: 2 }];
  const calls = [];
  return {
    calls, get indexes() { return indexes; },
    listIndexes: () => ({ toArray: async () => structuredClone(indexes) }),
    async createIndex(key, options) { calls.push('create:' + options.name); indexes.push({ key, ...options, v: 2 }); },
    async dropIndex(name) {
      assert.ok(indexes.some(index => index.name === 'user_email_present_unique'), 'Replacement must exist first.');
      calls.push('drop:' + name); indexes = indexes.filter(index => index.name !== name);
    },
  };
}
test('Auth index dry-run preserves the full legacy email index and makes no DDL calls', async () => {
  const c = catalog();
  const result = await prepareUserIndexes(c);
  assert.equal(result.ready, false); assert.equal(result.legacyEmailIndexPresent, true);
  assert.equal(c.calls.length, 0);
});
test('Auth index apply creates the partial replacement before removing the known full index and safely reruns', async () => {
  const c = catalog();
  const result = await prepareUserIndexes(c, true);
  assert.equal(result.ready, true);
  assert.equal(c.calls.at(-1), 'drop:email_1');
  const before = structuredClone(c.indexes), count = c.calls.length;
  assert.equal((await prepareUserIndexes(c, true)).ready, true);
  assert.equal(c.calls.length, count); assert.deepEqual(c.indexes, before);
  assert.equal(EXPECTED.length, 3);
});
test('Conflicting legacy index options stop before any DDL', async () => {
  const c = catalog(); c.indexes[1].unique = false;
  await assert.rejects(prepareUserIndexes(c, true));
  assert.equal(c.calls.length, 0);
});
test('A replacement creation failure preserves the original uniqueness constraint', async () => {
  const c = catalog();
  c.createIndex = async () => { throw new Error('Fixture index build failure'); };
  await assert.rejects(prepareUserIndexes(c, true));
  assert.ok(c.indexes.some(index => index.name === 'email_1'));
  assert.equal(c.calls.length, 0);
});
test('Unexpected full email index names require operator assessment', async () => {
  const c = catalog(); c.indexes[1].name = 'custom_full_email_unique';
  await assert.rejects(prepareUserIndexes(c, true));
  assert.equal(c.calls.length, 0);
});
