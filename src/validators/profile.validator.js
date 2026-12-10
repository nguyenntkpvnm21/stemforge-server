const ID = /^[a-f0-9]{24}$/i;
const text = (value, max) => typeof value === 'string' && value.trim().length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
function validatePatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !['displayName', 'bio', 'avatarUrl', 'revision'].includes(key)) ||
      !Number.isSafeInteger(body.revision) || body.revision < 0 ||
      !['displayName', 'bio', 'avatarUrl'].some(key => Object.hasOwn(body, key))) return { error: 'Provide profile fields and a non-negative revision.' };
  const patch = {};
  if (Object.hasOwn(body, 'displayName')) {
    if (!text(body.displayName, 80) || /[\r\n\t]/.test(body.displayName)) return { error: 'Display name must be at most 80 characters on one line.' };
    patch.displayName = body.displayName.trim();
  }
  if (Object.hasOwn(body, 'bio')) {
    if (!text(body.bio, 280)) return { error: 'Bio must be at most 280 characters.' };
    patch.bio = body.bio.trim();
  }
  if (Object.hasOwn(body, 'avatarUrl')) {
    const value = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : body.avatarUrl;
    if (value === null || value === '') patch.avatarUrl = null;
    else {
      try {
        const url = new URL(value);
        if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value) || url.protocol !== 'https:' ||
            !url.hostname || url.username || url.password) throw new Error('Invalid URL');
        patch.avatarUrl = value;
      } catch { return { error: 'Avatar must be a credential-free HTTPS image URL, or empty to remove it.' }; }
    }
  }
  return { patch };
}
function pagination(query) {
  if (Object.keys(query).some(key => !['page', 'limit'].includes(key))) return { error: 'Profile Tracks accepts only page and limit.' };
  const result = {};
  for (const [name, defaultValue, max] of [['page', 1, 1000000], ['limit', 12, 100]]) {
    const value = query[name];
    if (value === undefined) result[name] = defaultValue;
    else if (typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(+value) && +value <= max) result[name] = +value;
    else return { error: 'Use a positive page and limit (maximum limit 100).' };
  }
  return result;
}
module.exports = { ID, validatePatch, pagination };
