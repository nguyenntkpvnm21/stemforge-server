const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    displayName: { type: String, trim: true, maxlength: 80, select: false },
    bio: { type: String, trim: true, maxlength: 280, select: false },
    profileRevision: { type: Number, select: false, validate: value => value === undefined || (Number.isSafeInteger(value) && value >= 0) },
    email: {
      type: String,
      required: function () { return Boolean(this.googleSub); },
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: {
      type: String,
      required: function () { return !this.googleSub; },
      select: false,
    },
    usernameKey: { type: String, select: false },
    googleSub: { type: String, select: false },
    sessionVersion: { type: Number, default: 0 },
    passwordResetHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    avatarUrl: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, result) {
        delete result.displayName;
        delete result.bio;
        delete result.profileRevision;
        delete result.passwordHash;
        delete result.__v;
        delete result.googleSub;
        delete result.usernameKey;
        delete result.sessionVersion;
        delete result.passwordResetHash;
        delete result.passwordResetExpiresAt;
        return result;
      },
    },
  }
);

userSchema.index({ usernameKey: 1 }, {
  name: 'local_username_unique', unique: true,
  partialFilterExpression: { usernameKey: { $type: 'string' } },
});
userSchema.index({ email: 1 }, {
  name: 'user_email_present_unique', unique: true,
  partialFilterExpression: { email: { $type: 'string' } },
});
userSchema.index({ googleSub: 1 }, { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } });

module.exports = mongoose.model('User', userSchema);