// Public presentation only; never replace the immutable sign-in username.
module.exports = function publicName(user, fallback = 'Unknown author') {
  const name = typeof user?.displayName === 'string' ? user.displayName.trim() : '';
  return name || user?.username || fallback;
};
