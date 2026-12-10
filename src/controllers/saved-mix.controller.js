const service = require('../services/saved-mix.service');
const { ID, validateBody, parsePage } = require('../validators/saved-mix.validator');
const wrap = handler => async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try {
    if (req.params.mixId && !ID.test(req.params.mixId)) return res.status(400).json({ message: 'Use a valid saved mix ID.' });
    return await handler(req, res);
  } catch (error) {
    if (error instanceof service.SavedMixError) return res.status(error.status).json({ message: error.message });
    return next(error);
  }
};
const noQuery = req => Object.keys(req.query).length === 0;
const list = wrap(async (req, res) => {
  const page = parsePage(req.query);
  if (page.error) return res.status(400).json({ message: page.error });
  return res.json(await service.list(req.user._id, page));
});
const get = wrap(async (req, res) => {
  if (!noQuery(req)) return res.status(400).json({ message: 'This endpoint accepts no query parameters.' });
  return res.json({ data: await service.get(req.user._id, req.params.mixId) });
});
const write = operation => wrap(async (req, res) => {
  const error = !noQuery(req) ? 'This endpoint accepts no query parameters.' : validateBody(req.body, operation);
  if (error) return res.status(400).json({ message: error });
  if (operation === 'create') {
    const result = await service.create(req.user._id, req.body);
    return res.set('Idempotency-Replayed', String(result.replayed)).status(result.replayed ? 200 : 201).json({ data: result.data });
  }
  if (operation === 'update') return res.json({ data: await service.update(req.user._id, req.params.mixId, req.body) });
  await service.remove(req.user._id, req.params.mixId, req.body.revision);
  return res.status(204).end();
});
module.exports = { list, get, create: write('create'), update: write('update'), remove: write('delete') };
