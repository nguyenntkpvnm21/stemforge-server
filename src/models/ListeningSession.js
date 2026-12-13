const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  trackId: { type: mongoose.Schema.Types.ObjectId, required: true },
  requestId: { type: String, required: true },
  thresholdMs: { type: Number, required: true },
  progressMs: { type: Number, default: 0 },
  reportedMs: { type: Number, default: 0 },
  seq: { type: Number, default: 0 },
  lastHeartbeatAt: { type: Date, required: true },
  qualifiedAt: { type: Date, default: null },
  counted: { type: Boolean, default: false },
  expiresAt: { type: Date, required: true },
}, { autoIndex: false, autoCreate: false });
schema.index({ userId: 1, requestId: 1 }, { unique: true, name: 'listening_session_request' });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'listening_session_expiry' });
module.exports = mongoose.model('ListeningSession', schema);
