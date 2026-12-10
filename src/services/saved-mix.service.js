const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const SavedMix = require('../models/SavedMix');
const Track = require('../models/Track');
const { enrichTracks } = require('./track-response.service');
const { normalizeSnapshot } = require('../validators/saved-mix.validator');
class SavedMixError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const notFound = () => new SavedMixError(404, 'Saved mix not found.');
const access = (ownerId, ids) => ({ _id: { $in: ids }, $or: [{ isPublic: true }, { artistId: ownerId }] });
const active = ownerId => ({ ownerId, deletedAt: null });
const options = { readPreference: 'primary', readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, timeoutMS: 10000 };
function checkSource(snapshot, track) {
  const ids = track.stems.map(stem => String(stem.stemId));
  if (snapshot.stems.length !== ids.length || snapshot.stems.some(stem => !ids.includes(stem.stemId))) {
    throw new SavedMixError(409, 'The Track stems changed. Reload the mixer before saving.');
  }
  const duration = Math.max(...track.stems.map(stem => stem.duration));
  const { start, end } = snapshot.loop;
  if ((start !== null && start >= duration) || (end !== null && end > duration + 0.05)) {
    throw new SavedMixError(400, 'Loop markers must be inside the Track duration.');
  }
}
async function describe(rows, ownerId, session) {
  if (!rows.length) return [];
  const query = Track.find(access(ownerId, [...new Set(rows.map(row => String(row.trackId)))]));
  if (session) query.session(session);
  const tracks = await query.exec();
  const enriched = await enrichTracks(tracks, ownerId, session);
  const byId = new Map(enriched.map(track => [String(track._id), track]));
  return rows.map(row => {
    const track = byId.get(String(row.trackId));
    const idsMatch = track && row.snapshot.stems.length === track.stems.length &&
      row.snapshot.stems.every(stem => track.stems.some(source => String(source.stemId) === stem.stemId));
    return { _id: String(row._id), trackId: String(row.trackId), title: row.title, snapshot: row.snapshot,
      revision: row.revision, createdAt: row.createdAt, updatedAt: row.updatedAt,
      source: track ? { available: Boolean(idsMatch), title: track.title, coverImageUrl: track.coverImageUrl,
        artist: track.artist, reason: idsMatch ? null : 'STEMS_CHANGED' } : { available: false, reason: 'UNAVAILABLE' } };
  });
}
async function list(ownerId, { page, limit }) {
  const filter = active(ownerId);
  const [rows, total] = await Promise.all([
    SavedMix.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
    SavedMix.countDocuments(filter).exec(),
  ]);
  return { data: await describe(rows, ownerId), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
async function get(ownerId, mixId) {
  const row = await SavedMix.findOne({ ...active(ownerId), _id: mixId }).lean().exec();
  if (!row) throw notFound();
  return (await describe([row], ownerId))[0];
}
function isRequestDuplicate(error) {
  const key = error?.keyPattern ?? error?.errorResponse?.keyPattern;
  return error?.code === 11000 && key?.ownerId === 1 && key?.requestId === 1;
}
async function create(ownerId, input) {
  const snapshot = normalizeSnapshot(input.snapshot);
  const intent = { trackId: input.trackId.toLowerCase(), title: input.title.trim(), snapshot };
  const hash = createHash('sha256').update(JSON.stringify(intent)).digest('hex');
  const key = { ownerId, requestId: input.requestId.toLowerCase() };
  // The unique index resolves concurrent retries across processes; other duplicates remain errors.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await mongoose.connection.transaction(async session => {
        const existing = await SavedMix.findOne(key).select('+requestHash +deletedAt').session(session).lean().exec();
        if (existing) {
          if (existing.requestHash !== hash) throw new SavedMixError(409, 'This save request belongs to different settings. Check My Mixes.');
          if (existing.deletedAt) throw new SavedMixError(410, 'This saved mix was deleted. Check My Mixes before saving again.');
          return { data: (await describe([existing], ownerId, session))[0], replayed: true };
        }
        // Conflict with concurrent source privacy changes/deletion, including another process.
        const track = await Track.findOneAndUpdate(access(ownerId, [intent.trackId]), { $inc: { __v: 1 } }, { session })
          .exec();
        if (!track) throw new SavedMixError(404, 'Track not found or no longer accessible.');
        checkSource(snapshot, track);
        const [row] = await SavedMix.create([{ ...key, ...intent, requestHash: hash }], { session });
        return { data: (await describe([row.toObject()], ownerId, session))[0], replayed: false };
      }, options);
    } catch (error) {
      if (!isRequestDuplicate(error) || attempt === 2) throw error;
    }
  }
}
async function update(ownerId, mixId, input) {
  return mongoose.connection.transaction(async session => {
    const row = await SavedMix.findOne({ ...active(ownerId), _id: mixId }).session(session).lean().exec();
    if (!row) throw notFound();
    if (row.revision !== input.revision) throw new SavedMixError(409, 'This mix changed in another tab. Reload before updating.');
    const patch = {};
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.snapshot !== undefined) {
      patch.snapshot = normalizeSnapshot(input.snapshot);
      const track = await Track.findOneAndUpdate(access(ownerId, [row.trackId]), { $inc: { __v: 1 } }, { session }).exec();
      if (!track) throw new SavedMixError(404, 'Track not found or no longer accessible.');
      checkSource(patch.snapshot, track);
    }
    const updated = await SavedMix.findOneAndUpdate({ ...active(ownerId), _id: mixId, revision: input.revision },
      { $set: patch, $inc: { revision: 1 } }, { session, returnDocument: 'after', runValidators: true }).lean().exec();
    if (!updated) throw new SavedMixError(409, 'This mix changed. Reload before updating.');
    return (await describe([updated], ownerId, session))[0];
  }, options);
}
async function remove(ownerId, mixId, revision) {
  const deletedAt = new Date();
  // Erase private content, retaining only a 24-hour deduplication tombstone.
  const row = await SavedMix.findOneAndUpdate({ ...active(ownerId), _id: mixId, revision },
    { $set: { deletedAt, purgeAt: new Date(+deletedAt + 86400000) },
      $unset: { title: '', snapshot: '' }, $inc: { revision: 1 } }, { returnDocument: 'after' }).lean().exec();
  if (row) return;
  const exists = await SavedMix.exists({ ...active(ownerId), _id: mixId });
  if (exists) throw new SavedMixError(409, 'This mix changed. Reload before deleting.');
  throw notFound();
}
module.exports = { list, get, create, update, remove, describe, checkSource, isRequestDuplicate, SavedMixError };
