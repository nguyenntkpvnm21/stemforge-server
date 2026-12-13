const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  trackId: { type: mongoose.Schema.Types.ObjectId, required: true },
  day: { type: String, required: true },
  qualifiedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { autoIndex: false, autoCreate: false });
schema.index({ userId: 1, trackId: 1, day: 1 }, { unique: true, name: 'track_listener_day' });
schema.index({ trackId: 1, qualifiedAt: -1 }, { name: 'track_listen_history' });
schema.index({ qualifiedAt: -1, trackId: 1 }, { name: 'recent_track_listens' });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'track_listen_expiry' });
module.exports = mongoose.model('TrackListen', schema);
