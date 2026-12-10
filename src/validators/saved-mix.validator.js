const ID = /^[a-f0-9]{24}$/i;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const keys = (value, allowed) => object(value) && Object.keys(value).every(key => allowed.includes(key));
const exact = (value, names) => keys(value, names) && Object.keys(value).length === names.length;
const volume = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const time = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const title = value => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 100 && !value.includes('\0');
function validSnapshot(value) {
  if (!exact(value, ['version', 'masterVolume', 'stems', 'loop']) || value.version !== 1 || !volume(value.masterVolume) ||
      !Array.isArray(value.stems) || !value.stems.length || value.stems.length > 4) return false;
  const ids = new Set();
  for (const stem of value.stems) {
    if (!exact(stem, ['stemId', 'volume', 'muted', 'solo']) || typeof stem.stemId !== 'string' || !ID.test(stem.stemId) ||
        ids.has(stem.stemId.toLowerCase()) || !volume(stem.volume) || typeof stem.muted !== 'boolean' || typeof stem.solo !== 'boolean') return false;
    ids.add(stem.stemId.toLowerCase());
  }
  const loop = value.loop;
  if (!exact(loop, ['start', 'end', 'enabled']) || typeof loop.enabled !== 'boolean') return false;
  if (loop.start === null) return loop.end === null && !loop.enabled;
  return time(loop.start) && (loop.end === null ? !loop.enabled : time(loop.end) && loop.end > loop.start);
}
function normalizeSnapshot(value) {
  return { version: 1, masterVolume: value.masterVolume,
    stems: value.stems.map(s => ({ stemId: s.stemId.toLowerCase(), volume: s.volume, muted: s.muted, solo: s.solo }))
      .sort((a, b) => a.stemId.localeCompare(b.stemId)),
    loop: { start: value.loop.start, end: value.loop.end, enabled: value.loop.enabled } };
}
function validateBody(body, operation) {
  const fields = operation === 'create' ? ['title', 'trackId', 'snapshot', 'requestId']
    : operation === 'update' ? ['title', 'snapshot', 'revision'] : ['revision'];
  if (!keys(body, fields)) return 'Use only the supported saved mix fields.';
  if (operation === 'create') {
    if (!exact(body, fields) || typeof body.trackId !== 'string' || !ID.test(body.trackId) ||
        typeof body.requestId !== 'string' || !UUID.test(body.requestId)) return 'A valid Track ID and request UUID v4 are required.';
  } else if (!Number.isSafeInteger(body.revision) || body.revision < 1) return 'A positive saved mix revision is required.';
  if ((operation === 'create' || Object.hasOwn(body, 'title')) && !title(body.title)) return 'Enter a mix name with 1-100 characters.';
  if ((operation === 'create' || Object.hasOwn(body, 'snapshot')) && !validSnapshot(body.snapshot)) return 'Use valid version 1 mixer settings.';
  if (operation === 'update' && !Object.hasOwn(body, 'title') && !Object.hasOwn(body, 'snapshot')) return 'Provide a mix name or mixer settings to update.';
  return null;
}
function parsePage(query) {
  if (!keys(query, ['page', 'limit'])) return { error: 'My Mixes accepts only page and limit.' };
  const result = {};
  for (const [key, fallback, max] of [['page', 1, 1_000_000], ['limit', 12, 100]]) {
    const value = query[key];
    if (value === undefined) { result[key] = fallback; continue; }
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) {
      return { error: 'Use a valid positive ' + key + (key === 'limit' ? ' (maximum 100).' : '.') };
    }
    result[key] = Number(value);
  }
  return result;
}
module.exports = { ID, UUID, validSnapshot, normalizeSnapshot, validateBody, parsePage };
