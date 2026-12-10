const mongoose = require('mongoose');
const { validSnapshot, UUID } = require('../validators/saved-mix.validator');
const savedMixSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  trackId: { type: mongoose.Schema.Types.ObjectId, ref: 'Track', required: true },
  title: { type: String, trim: true, maxlength: 100, required: function () { return !this.deletedAt; } },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: function () { return !this.deletedAt; },
    validate: { validator: value => value === undefined || validSnapshot(value), message: 'Invalid saved mixer settings.' } },
  requestId: { type: String, required: true, match: UUID, select: false },
  requestHash: { type: String, required: true, match: /^[a-f0-9]{64}$/, select: false },
  revision: { type: Number, default: 1, validate: value => Number.isSafeInteger(value) && value > 0 },
  deletedAt: { type: Date, default: null, select: false },
  purgeAt: { type: Date, select: false },
}, { timestamps: true, autoCreate: false, autoIndex: false });
savedMixSchema.index({ ownerId: 1, requestId: 1 }, { unique: true, name: 'saved_mix_owner_request' });
savedMixSchema.index({ ownerId: 1, deletedAt: 1, createdAt: -1, _id: -1 }, { name: 'saved_mix_owner_newest' });
savedMixSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0, name: 'saved_mix_deleted_receipt_expiry' });
module.exports = mongoose.model('SavedMix', savedMixSchema);
