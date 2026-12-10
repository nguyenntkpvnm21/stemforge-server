const User = require('../models/User');
const Track = require('../models/Track');
const { enrichTracks } = require('../services/track-response.service');
const { ID, validatePatch, pagination } = require('../validators/profile.validator');
const fields = '_id username avatarUrl displayName bio profileRevision createdAt';
const isOwner = (user, viewer) => String(user._id) === String(viewer?._id);
function profile(user, viewer) {
  const own = isOwner(user, viewer);
  return { _id: String(user._id), username: user.username, displayName: user.displayName || user.username,
    bio: user.bio || '', avatarUrl: user.avatarUrl ?? null, createdAt: user.createdAt, isOwner: own,
    ...(own ? { revision: user.profileRevision ?? 0 } : {}) };
}
const wrap = handler => async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try {
    if (req.params.userId && !ID.test(req.params.userId)) return res.status(400).json({ message: 'Use a valid profile ID.' });
    return await handler(req, res);
  } catch (error) { return next(error); }
};
async function readUser(req, res) {
  const user = await User.findById(req.params.userId).select(fields).lean().exec();
  if (!user) { res.status(404).json({ message: 'Profile not found.' }); return null; }
  return user;
}
const get = wrap(async (req, res) => {
  if (Object.keys(req.query).length) return res.status(400).json({ message: 'Profile accepts no query parameters.' });
  const user = await readUser(req, res);
  if (user) return res.json({ data: profile(user, req.user) });
});
const tracks = wrap(async (req, res) => {
  const page = pagination(req.query);
  if (page.error) return res.status(400).json({ message: page.error });
  const user = await readUser(req, res);
  if (!user) return;
  const filter = { artistId: user._id, ...(isOwner(user, req.user) ? {} : { isPublic: true }) };
  const [rows, total] = await Promise.all([
    Track.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page.page - 1) * page.limit).limit(page.limit).exec(),
    Track.countDocuments(filter).exec(),
  ]);
  return res.json({ data: await enrichTracks(rows, req.user?._id),
    pagination: { ...page, total, totalPages: Math.ceil(total / page.limit) } });
});
const update = wrap(async (req, res) => {
  if (Object.keys(req.query).length) return res.status(400).json({ message: 'Profile update accepts no query parameters.' });
  const { patch, error } = validatePatch(req.body);
  if (error) return res.status(400).json({ message: error });
  const revision = req.body.revision;
  const filter = { _id: req.user._id, ...(revision === 0 ?
    { $or: [{ profileRevision: 0 }, { profileRevision: { $exists: false } }] } : { profileRevision: revision }) };
  const user = await User.findOneAndUpdate(filter, { $set: patch, $inc: { profileRevision: 1 } },
    { returnDocument: 'after', runValidators: true }).select(fields).lean().exec();
  if (!user) return res.status(409).json({ message: 'Your profile changed in another tab. Reload before saving.' });
  return res.json({ data: profile(user, req.user) });
});
module.exports = { get, tracks, update, profile };
