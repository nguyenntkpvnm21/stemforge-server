const User = require('../models/User');

const USERNAME = /^[A-Za-z0-9_.-]{2,50}$/;
function exactName(value) {
  return new RegExp('^' + value.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&') + '$', 'i');
}
async function findLocalUser(username) {
  const key = username.trim().toLowerCase();
  const current = await User.findOne({ usernameKey: key }).select('+passwordHash');
  if (current) return current;
  // Older display names were not unique. Never select an arbitrary match.
  const legacy = await User.find({
    usernameKey: { $exists: false }, username: exactName(username.trim()),
    passwordHash: { $type: 'string' },
  }).select('+passwordHash').limit(2);
  if (legacy.length > 1) {
    throw Object.assign(new Error('This older username is shared by multiple accounts. Contact support to confirm your account ID and assign a unique login name.'), { status: 409 });
  }
  return legacy[0] || null;
}
module.exports = { USERNAME, exactName, findLocalUser };
