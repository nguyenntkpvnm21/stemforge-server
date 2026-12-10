async function main(args = process.argv.slice(2)) {
  const mongoose = require('mongoose');
  try {
    if (args.length > 1 || (args.length && !['--dry-run', '--apply'].includes(args[0]))) {
      throw new Error('Use --dry-run or --apply.');
    }
    require('dotenv').config({ quiet: true });
    mongoose.set('autoCreate', false);
    mongoose.set('autoIndex', false);
    if (process.env.DNS_SERVERS) require('node:dns').setServers(process.env.DNS_SERVERS.split(',').map(s => s.trim()).filter(Boolean));
    for (const key of ['MONGO_URI', 'MONGO_USERNAME', 'MONGO_PASSWORD']) if (!process.env[key]) throw new Error('Missing database configuration.');
    const database = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(process.env.MONGO_URI)?.[1];
    if (!database) throw new Error('An explicit configured database is required.');
    await mongoose.connect(process.env.MONGO_URI, { user: process.env.MONGO_USERNAME, pass: process.env.MONGO_PASSWORD,
      autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000 });
    const db = mongoose.connection.db;
    if (db.databaseName !== decodeURIComponent(database)) throw new Error('Database mismatch.');
    const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map(row => row.name);
    if (!['users', 'tracks', 'tracklikes'].every(name => names.includes(name))) throw new Error('Project collections not found.');
    const apply = args[0] === '--apply';
    const result = await require('../src/services/saved-mix-index.service').ensureIndexes(db, { apply, requireReady: apply });
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', configuredDatabaseMatched: true, ...result }));
    if (!result.ready) process.exitCode = 2;
  } catch {
    console.error('Saved Mix index preparation failed; check configuration and index compatibility. Details suppressed.');
    process.exitCode = 1;
  } finally { await mongoose.disconnect(); }
}
module.exports = { main };
if (require.main === module) void main();
