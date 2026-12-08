const Track = require('../models/Track');
const { filterOptions } = require('../services/track-discovery.service');

async function getTrackFilterOptions(req, res, next) {
  if (Object.keys(req.query).length) {
    return res.status(400).json({ message: 'Track filter options do not accept query parameters.' });
  }
  try {
    // Never include private metadata, even for the owner. No Track/User rows are returned.
    const [genres, keys] = await Promise.all([
      Track.distinct('genre', { isPublic: true }).exec(),
      Track.distinct('key', { isPublic: true }).exec(),
    ]);
    return res.status(200).json({ data: filterOptions(genres, keys) });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getTrackFilterOptions };
