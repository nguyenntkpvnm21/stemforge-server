const mongoose = require('mongoose');

const COMMENT_MAX_LENGTH = 500;

const trackCommentSchema = new mongoose.Schema({
  trackId: { type: mongoose.Schema.Types.ObjectId, ref: 'Track', required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true },
  requestId: { type: String, required: true },
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'TrackComment' },
  reactions: { type: Map, of: { type: String, enum: ['heart', 'fire', 'clap', 'surprise'] } },
  body: { type: String, trim: true, required: true, maxlength: COMMENT_MAX_LENGTH },
  atSeconds: { type: Number, default: null, validate: {
    validator: (value) => value === null || (Number.isSafeInteger(value) && value >= 0),
    message: 'Comment time must be a non-negative whole number of seconds.',
  } },
}, { timestamps: { createdAt: true, updatedAt: false } });

trackCommentSchema.index({ trackId: 1, _id: -1 });
trackCommentSchema.index({ trackId: 1, authorId: 1, requestId: 1 }, { unique: true });

module.exports = mongoose.model('TrackComment', trackCommentSchema);
module.exports.COMMENT_MAX_LENGTH = COMMENT_MAX_LENGTH;
