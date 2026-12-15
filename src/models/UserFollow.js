const mongoose = require('mongoose');
// The deterministic primary key is the cross-process uniqueness constraint.
// No new secondary index or shared-database provisioning is required for this MVP.
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  followerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  followingId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, versionKey: false });
module.exports = mongoose.model('UserFollow', schema);
