const assert = require('node:assert/strict');

const EXPECTED = [
  [{ usernameKey: 1 }, { name: 'local_username_unique', unique: true, partialFilterExpression: { usernameKey: { $type: 'string' } } }],
  [{ email: 1 }, { name: 'user_email_present_unique', unique: true, partialFilterExpression: { email: { $type: 'string' } } }],
  [{ googleSub: 1 }, { name: 'googleSub_1', unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } }],
];
function sameKey(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function verify(index, key, options) {
  assert.ok(index, 'Required auth index is missing.');
  assert.ok(sameKey(index.key, key), 'Unexpected index keys.');
  assert.equal(index.unique, true, 'Unique index required.');
  assert.deepEqual(index.partialFilterExpression, options.partialFilterExpression, 'Unexpected partial filter.');
  assert.ok(!index.sparse && !index.hidden && (!index.collation || index.collation.locale === 'simple'), 'Unexpected index options.');
}
async function prepareUserIndexes(collection, apply = false) {
  const before = await collection.listIndexes().toArray();
  assert.ok(!before.some(index => sameKey(index.key, { email: 1 }) &&
    index.unique && !index.partialFilterExpression && !index.sparse && index.name !== 'email_1'),
  'An unexpected full email index requires manual assessment.');
  const legacy = before.find(index => index.name === 'email_1');
  if (legacy) {
    assert.ok(sameKey(legacy.key, { email: 1 }) && legacy.unique === true &&
      !legacy.partialFilterExpression && !legacy.sparse && !legacy.hidden &&
      (!legacy.collation || legacy.collation.locale === 'simple'),
    'The legacy email index requires manual assessment.');
  }
  const needed = [];
  for (const [key, options] of EXPECTED) {
    const current = before.find(index => index.name === options.name);
    if (current) verify(current, key, options);
    else needed.push(options.name);
  }
  if (apply) {
    for (const [key, options] of EXPECTED) {
      if (needed.includes(options.name)) await collection.createIndex(key, options);
    }
    const provisioned = await collection.listIndexes().toArray();
    for (const [key, options] of EXPECTED) verify(provisioned.find(index => index.name === options.name), key, options);
    // The replacement partial index is already enforcing uniqueness before the old
    // full index is removed. Never remove an index by a caller-supplied name.
    if (legacy) {
      const current = provisioned.find(index => index.name === 'email_1');
      assert.deepEqual(current, legacy, 'The legacy index changed during provisioning.');
      await collection.dropIndex('email_1');
    }
  }
  const after = await collection.listIndexes().toArray();
  if (apply) {
    for (const [key, options] of EXPECTED) verify(after.find(index => index.name === options.name), key, options);
    assert.ok(!after.some(index => index.unique && sameKey(index.key, { email: 1 }) &&
      !index.partialFilterExpression && !index.sparse), 'A full email index still blocks username-only signup.');
  }
  for (const index of before.filter(index => index.name !== 'email_1')) {
    assert.deepEqual(after.find(item => item.name === index.name), index, 'An unrelated index changed.');
  }
  return { apply, missing: needed, legacyEmailIndexPresent: after.some(index => index.name === 'email_1'),
    ready: EXPECTED.every(([, options]) => after.some(index => index.name === options.name)) &&
      !after.some(index => index.name === 'email_1') };
}
async function main(args = process.argv.slice(2)) {
  let mongoose;
  try {
    assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--apply'),
      'Usage: node scripts/prepare-auth-indexes.js [--apply]');
    require('dotenv').config({ quiet: true });
    mongoose = require('mongoose');
    if (process.env.DNS_SERVERS) require('node:dns').setServers(process.env.DNS_SERVERS.split(',').map(value => value.trim()).filter(Boolean));
    const expectedDatabase = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(process.env.MONGO_URI || '')?.[1];
    assert.ok(expectedDatabase, 'An explicit project database is required.');
    mongoose.set('autoIndex', false); mongoose.set('autoCreate', false);
    await mongoose.connect(process.env.MONGO_URI, {
      user: process.env.MONGO_USERNAME, pass: process.env.MONGO_PASSWORD,
      autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000,
    });
    assert.equal(mongoose.connection.name, decodeURIComponent(expectedDatabase), 'Configured database mismatch.');
    const collection = mongoose.connection.db.collection('users');
    const beforeCount = await collection.countDocuments();
    const report = await prepareUserIndexes(collection, args.includes('--apply'));
    assert.equal(await collection.countDocuments(), beforeCount, 'User count changed; inspect concurrent activity.');
    console.log(JSON.stringify(report));
  } catch (error) {
    console.error(error.name === 'AssertionError' ? error.message : 'Auth index preparation failed; details suppressed.');
    process.exitCode = 1;
  } finally { if (mongoose) await mongoose.disconnect(); }
}
if (require.main === module) main();
module.exports = { prepareUserIndexes, EXPECTED };
