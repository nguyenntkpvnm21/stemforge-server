const assert = require('node:assert/strict');

const sameKeys = (a, b) => JSON.stringify(Object.entries(a)) === JSON.stringify(Object.entries(b));
function verify(index, [key, options]) {
  assert.ok(sameKeys(index.key, key), 'Listening index keys/order mismatch.');
  assert.equal(index.unique === true, options.unique === true, 'Listening uniqueness mismatch.');
  assert.equal(index.expireAfterSeconds, options.expireAfterSeconds, 'Listening TTL mismatch.');
  assert.ok(!index.partialFilterExpression && !index.sparse && !index.hidden, 'Incompatible Listening index options.');
  assert.ok(!index.collation || index.collation.locale === 'simple', 'Listening index collation mismatch.');
}
async function ensureModel(db, model, { apply = false, requireReady = false } = {}) {
  const COLLECTION = model.collection.name, DECLARATIONS = model.schema.indexes();
  let info = await db.listCollections({ name: COLLECTION }).toArray();
  if (!info.length && apply) {
    try { await db.createCollection(COLLECTION); } catch (error) { if (error.code !== 48) throw error; }
    info = await db.listCollections({ name: COLLECTION }).toArray();
  }
  if (!info.length) {
    assert.ok(!requireReady, 'Listening collection missing. Run the provisioning CLI before deployment.');
    return { ready: false, missing: DECLARATIONS.map(([, opts]) => opts.name), createdIndexes: [] };
  }
  assert.equal(info[0].type, 'collection');
  assert.ok(!info[0].options?.collation || info[0].options.collation.locale === 'simple', 'Listening collection collation mismatch.');
  assert.ok(!info[0].options?.capped && !info[0].options?.timeseries, 'Incompatible Listening collection.');
  const collection = db.collection(COLLECTION);
  const before = await collection.listIndexes().toArray();
  for (const declaration of DECLARATIONS) {
    const named = before.find(index => index.name === declaration[1].name);
    if (named) verify(named, declaration);
    assert.ok(!before.some(index => index.name !== declaration[1].name && sameKeys(index.key, declaration[0])),
      'Equivalent Listening index exists with another name.');
  }
  const createdIndexes = [];
  if (apply) for (const [key, opts] of DECLARATIONS) {
    if (!before.some(index => index.name === opts.name)) {
      await collection.createIndex(key, opts);
      createdIndexes.push(opts.name);
    }
  }
  const after = await collection.listIndexes().toArray();
  for (const index of before) assert.deepEqual(after.find(value => value.name === index.name), index);
  assert.equal(after.length, before.length + createdIndexes.length);
  const missing = [];
  for (const declaration of DECLARATIONS) {
    const index = after.find(value => value.name === declaration[1].name);
    if (index) verify(index, declaration); else missing.push(declaration[1].name);
  }
  assert.ok(!requireReady || !missing.length, 'Listening indexes missing. Run the provisioning CLI before deployment.');
  return { ready: missing.length === 0, missing, createdIndexes };
}
async function ensureIndexes(db, options = {}) {
  const results = [];
  for (const model of [require('../models/ListeningSession'), require('../models/TrackListen')]) {
    results.push({ collection: model.collection.name, ...await ensureModel(db, model, options) });
  }
  return { ready: results.every(row => row.ready), collections: results };
}
module.exports = { ensureIndexes, verifyReady: db => ensureIndexes(db, { requireReady: true }) };
