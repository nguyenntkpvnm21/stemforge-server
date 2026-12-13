const mongoose = require('mongoose');
const Track = require('../models/Track');
const Session = require('../models/ListeningSession');
const Listen = require('../models/TrackListen');
class ListeningError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new ListeningError(status, message); };
const dayKey = date => date.toISOString().slice(0, 10);
const snapshot = row => ({ eligible: true, sessionId: String(row._id), thresholdMs: row.thresholdMs,
  progressMs: row.progressMs, seq: row.seq, qualified: Boolean(row.qualifiedAt), counted: row.counted,
  expiresAt: row.expiresAt });
const threshold = duration => Math.ceil((duration < 30 ? duration * .8 : 30) * 1000);
const ownDuplicate = (error, name) => error.code === 11000 &&
  (String(error.message).includes(name) || (name === 'track_listener_day' && error.keyPattern?.day === 1) ||
   (name === 'listening_session_request' && error.keyPattern?.requestId === 1));
async function accessible(trackId, userId, session) {
  const query = Track.findOne({ _id: trackId, isPublic: true }).select('artistId stems.duration').lean();
  if (session) query.session(session);
  const track = await query.exec();
  if (!track) fail(404, 'Track not found.');
  return track;
}
async function start(userId, { trackId, requestId }, now = new Date()) {
  const track = await accessible(trackId, userId);
  if (String(track.artistId) === String(userId)) return { eligible: false, reason: 'OWNER_PLAYBACK' };
  const existing = await Session.findOne({ userId, requestId }).lean().exec();
  if (existing) {
    if (String(existing.trackId) !== String(trackId)) fail(409, 'This listening request belongs to another Track.');
    if (+existing.expiresAt <= +now) fail(410, 'Listening session expired.');
    return snapshot(existing);
  }
  const duration = Math.max(...track.stems.map(stem => stem.duration));
  const values = { userId, trackId, requestId, thresholdMs: threshold(duration), lastHeartbeatAt: now,
    expiresAt: new Date(+now + 30 * 60000) };
  try { return snapshot(await Session.create(values)); }
  catch (error) {
    if (!ownDuplicate(error, 'listening_session_request')) throw error;
    const row = await Session.findOne({ userId, requestId }).lean().exec();
    if (!row || +row.expiresAt <= +now) fail(409, 'Listening session is being resolved. Retry the same request.');
    if (String(row.trackId) !== String(trackId)) fail(409, 'This listening request belongs to another Track.');
    return snapshot(row);
  }
}
async function heartbeat(userId, sessionId, body, now = new Date()) {
  // The DB transaction and daily unique index work across processes, without a local mutex.
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await mongoose.connection.transaction(async session => {
      const row = await Session.findOne({ _id: sessionId, userId }).session(session).exec();
      if (!row) fail(404, 'Listening session not found.');
      if (+row.expiresAt <= +now) fail(410, 'Listening session expired.');
      const track = await accessible(row.trackId, userId, session);
      if (String(track.artistId) === String(userId)) fail(404, 'Listening session not found.');
      if (body.seq <= row.seq || row.qualifiedAt) return snapshot(row);
      if (body.seq !== row.seq + 1 || body.playedMs < row.reportedMs) fail(409, 'Retry the current heartbeat in order.');
      const credit = Math.min(body.playedMs - row.reportedMs, Math.max(0, +now - +row.lastHeartbeatAt), 10000);
      row.progressMs = Math.min(row.thresholdMs, row.progressMs + credit);
      row.reportedMs = body.playedMs; row.seq = body.seq; row.lastHeartbeatAt = now;
      if (row.progressMs >= row.thresholdMs) {
        // Conflict with a concurrent privacy change/delete at the qualification boundary.
        const parent = await Track.findOneAndUpdate({ _id: row.trackId, isPublic: true, artistId: { $ne: userId } },
          { $inc: { __v: 1 } }, { session }).select('_id').lean().exec();
        if (!parent) fail(404, 'Track not found.');
        const result = await Listen.updateOne({ userId, trackId: row.trackId, day: dayKey(now) },
          { $setOnInsert: { qualifiedAt: now, expiresAt: new Date(+now + 180 * 86400000) } },
          { upsert: true, session, runValidators: true });
        row.qualifiedAt = now; row.counted = result.upsertedCount === 1;
      }
      await row.save({ session });
      return snapshot(row);
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' }); }
    catch (error) { if (attempt === 2 || !ownDuplicate(error, 'track_listener_day')) throw error; }
  }
}
module.exports = { start, heartbeat, ListeningError, threshold, dayKey, ownDuplicate };
