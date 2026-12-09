const Track = require('../models/Track');
const {
  validateCreateTrackInput,
  validateUpdateTrackInput,
} = require('../validators/track.validator');
const mongoose = require('mongoose');
const TrackLike = require('../models/TrackLike');
const TrackComment = require('../models/TrackComment');
const trackResponseService = require('../services/track-response.service');
const trackCollectionService = require('../services/track-collection.service');
const trackEvents = require('../services/track-events.service');
const idempotency = require('../services/track-create-idempotency.service');
const { parseTrackListFilters } = require('../validators/track-list-query.validator');
const trackWriteOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
};

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const number = Number(value);

  return Number.isSafeInteger(number) ? number : null;
}

async function listTracks(req, res, next) {
  const { filter, sort, error } = parseTrackListFilters(req.query);
  if (error) {
    return res.status(400).json({ message: error });
  }

  return sendTrackList(req, res, next, filter, sort);
}

async function listMyTracks(req, res, next) {
  if (!req.user?._id) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  if (!req.query || typeof req.query !== 'object' || Array.isArray(req.query) ||
    Object.keys(req.query).some(name => !['page', 'limit'].includes(name))) {
    return res.status(400).json({ message: 'Query contains unsupported My Tracks parameters.' });
  }

  return sendTrackList(req, res, next, { artistId: req.user._id }, { createdAt: -1, _id: -1 });
}

async function listLikedTracks(req, res, next) {
  if (!req.user?._id) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  if (!req.query || typeof req.query !== 'object' || Array.isArray(req.query) ||
    Object.keys(req.query).some(name => !['page', 'limit'].includes(name))) {
    return res.status(400).json({ message: 'Query contains unsupported My Collection parameters.' });
  }

  const pagination = parseTrackPagination(req.query);
  if (pagination.error) return res.status(400).json({ message: pagination.error });

  try {
    const { tracks, total } = await trackCollectionService.listLikedTracks(req.user._id, pagination);
    return await sendTrackPage(req, res, tracks, total, pagination);
  } catch (error) {
    return next(error);
  }
}

function parseTrackPagination(query) {
  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 12);
  if (page === null) return { error: 'page must be a positive integer.' };
  if (limit === null || limit > 100) return { error: 'limit must be an integer between 1 and 100.' };
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) return { error: 'The requested page is too large.' };
  return { page, limit, skip };
}

async function sendTrackPage(req, res, tracks, total, { page, limit }) {
  const data = await trackResponseService.enrichTracks(tracks, req.user?._id);
  return res.status(200).json({
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

async function sendTrackList(req, res, next, filter, sort) {
  const pagination = parseTrackPagination(req.query);
  if (pagination.error) return res.status(400).json({ message: pagination.error });
  const { skip, limit } = pagination;

  try {
    const [tracks, total] = await Promise.all([
      Track.find(filter).sort(sort).skip(skip).limit(limit).exec(),
      Track.countDocuments(filter).exec(),
    ]);
    return await sendTrackPage(req, res, tracks, total, pagination);
  } catch (error) {
    return next(error);
  }
}

async function getTrack(req, res, next) {
  const { trackId } = req.params;

  if (
    typeof trackId !== 'string' ||
    !/^[a-fA-F0-9]{24}$/.test(trackId)
  ) {
    return res.status(400).json({
      message: 'trackId must be a valid MongoDB ObjectId.',
    });
  }

  try {
    const accessFilter = req.user?._id
      ? {
          $or: [
            { isPublic: true },
            { artistId: req.user._id },
          ],
        }
      : { isPublic: true };

    const track = await Track.findOne({
      _id: trackId,
      ...accessFilter,
    }).exec();

    if (!track) {
      return res.status(404).json({
        message: 'Track not found',
      });
    }

    const [data] = await trackResponseService.enrichTracks([track], req.user?._id);

    return res.status(200).json({ data });
  } catch (error) {
    return next(error);
  }
}

async function createTrack(req, res, next) {
  if (!req.user?._id) {
    return res.status(401).json({
      message: 'Authentication required.',
    });
  }

  let key;
  try { key = idempotency.parseKey(req); } catch (error) {
    if (error instanceof idempotency.IdempotencyError) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
  const validationMessage = validateCreateTrackInput(req.body);

  if (validationMessage) {
    return res.status(400).json({
      message: validationMessage,
    });
  }

  try {
    if (key !== undefined) {
      const receipt = await idempotency.createTrackWithKey({ ownerId: req.user._id, key, payload: req.body });
      res.set({
        'Idempotency-Replayed': String(receipt.replayed),
        'Idempotency-Key-Expires-At': receipt.expiresAt.toISOString(),
      });
      return res.status(201).json(receipt.body);
    }
    const data = await mongoose.connection.transaction(async (session) => {
      const [track] = await Track.create([{
        ...req.body,
        artistId: req.user._id,
        likesCount: 0,
      }], { session });
      const [response] = await trackResponseService.enrichTracks([track], req.user._id, session);
      return response;
    }, trackWriteOptions);

    return res.status(201).json({ data });
  } catch (error) {
    if (error instanceof idempotency.IdempotencyError) {
      if (error.retryAfter) res.set('Retry-After', String(error.retryAfter));
      return res.status(error.status).json({ message: error.message });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: 'Track data failed validation.',
      });
    }

    return next(error);
  }
}

async function updateTrack(req, res, next) {
  if (!req.user?._id) {
    return res.status(401).json({
      message: 'Authentication required.',
    });
  }

  const { trackId } = req.params;

  if (
    typeof trackId !== 'string' ||
    !/^[a-fA-F0-9]{24}$/.test(trackId)
  ) {
    return res.status(400).json({
      message: 'trackId must be a valid MongoDB ObjectId.',
    });
  }

  const validationMessage = validateUpdateTrackInput(req.body);

  if (validationMessage) {
    return res.status(400).json({
      message: validationMessage,
    });
  }

  try {
    const data = await trackEvents.coordinator.run(trackId, async () => {
      const committed = await mongoose.connection.transaction(async (session) => {
        const { stemNames, ...metadata } = req.body;
        const filter = { _id: trackId, artistId: req.user._id };
        const changes = { ...metadata };
        const options = { session, returnDocument: 'after', runValidators: true, upsert: false };
        if (stemNames) {
          const ids = stemNames.map(({ stemId }) => new mongoose.Types.ObjectId(stemId));
          // Require every requested ID before applying any metadata or name changes.
          filter['stems.stemId'] = { $all: ids };
          options.arrayFilters = stemNames.map(({ name }, index) => {
            const alias = 'stem' + index;
            changes['stems.$[' + alias + '].name'] = name.trim();
            return { [alias + '.stemId']: ids[index] };
          });
        }
        const track = await Track.findOneAndUpdate(
          filter,
          { $set: changes },
          options
        ).exec();
        if (!track) return null;
        const [response] = await trackResponseService.enrichTracks([track], req.user._id, session);
        return response;
      }, trackWriteOptions);
      if (committed && req.body.isPublic === false) {
        await trackEvents.afterCommit('visibility', trackId, committed);
      }
      return committed;
    });

    if (!data) {
      return res.status(404).json({
        message: 'Track not found',
      });
    }

    return res.status(200).json({ data });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: 'Track data failed validation.',
      });
    }

    return next(error);
  }
}

async function deleteTrack(req, res, next) {
  if (!req.user?._id) {
    return res.status(401).json({
      message: 'Authentication required.',
    });
  }

  const { trackId } = req.params;

  if (
    typeof trackId !== 'string' ||
    !/^[a-fA-F0-9]{24}$/.test(trackId)
  ) {
    return res.status(400).json({
      message: 'trackId must be a valid MongoDB ObjectId.',
    });
  }

  try {
    const track = await trackEvents.coordinator.run(trackId, async () => {
      const committed = await mongoose.connection.transaction(
        async (session) => {
          const deletedTrack = await Track.findOneAndDelete({
            _id: trackId,
            artistId: req.user._id,
          })
            .session(session)
            .exec();

          if (!deletedTrack) {
            return null;
          }

          await TrackLike.deleteMany({
            trackId: deletedTrack._id,
          })
            .session(session)
            .exec();

          await TrackComment.deleteMany({ trackId: deletedTrack._id })
            .session(session)
            .exec();

          return deletedTrack;
        },
        {
          readPreference: 'primary',
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        }
      );
      if (committed) await trackEvents.afterCommit('deleted', trackId);
      return committed;
    });

    if (!track) {
      return res.status(404).json({
        message: 'Track not found',
      });
    }

    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listTracks,
  listMyTracks,
  listLikedTracks,
  getTrack,
  createTrack,
  updateTrack,
  deleteTrack,
};
