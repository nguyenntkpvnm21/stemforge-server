const mongoose = require('mongoose');
const Track = require('../models/Track');
const TrackComment = require('../models/TrackComment');
const User = require('../models/User');
const publicName = require('../services/public-name');

const PAGE_SIZE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class CommentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function notFound() {
  return new CommentError(404, 'Track or comment not found.');
}

function commentResponse(comment, authors) {
  const author = authors.get(String(comment.authorId));
  return {
    id: String(comment._id),
    author: {
      id: String(comment.authorId),
      username: comment.authorName,
      displayName: publicName(author, comment.authorName),
      avatarUrl: author?.avatarUrl ?? null,
    },
    body: comment.body,
    atSeconds: comment.atSeconds,
    createdAt: comment.createdAt,
  };
}

// Read current public names/avatars once per page; never copy profile edits into comments.
async function commentResponses(comments, session) {
  if (comments.length === 0) return [];
  const ids = [...new Set(comments.map(comment => String(comment.authorId)))];
  const query = User.find({ _id: { $in: ids } }).select('_id username displayName avatarUrl').lean();
  if (session) query.session(session);
  const users = await query.exec();
  const authors = new Map(users.map(user => [String(user._id), user]));
  return comments.map(comment => commentResponse(comment, authors));
}

// The write on the parent conflicts with concurrent Track visibility changes and deletes,
// even when they come from another process. Track deletion also removes comments in its transaction.
function withPublicTrack(trackId, action) {
  return mongoose.connection.transaction(async (session) => {
    const track = await Track.findOneAndUpdate(
      { _id: trackId, isPublic: true },
      { $inc: { __v: 1 } },
      { session }
    ).select('stems.duration').lean().exec();
    if (!track) throw notFound();
    return action(track, session);
  });
}

function commentRoute(handler) {
  return async (req, res, next) => {
    const { trackId, commentId } = req.params;
    if (!mongoose.isObjectIdOrHexString(trackId) ||
      (commentId !== undefined && !mongoose.isObjectIdOrHexString(commentId))) {
      return res.status(400).json({ message: 'Use a valid Track or comment ID.' });
    }
    try {
      return await handler(req, res);
    } catch (error) {
      if (error instanceof CommentError) {
        return res.status(error.status).json({ message: error.message });
      }
      return next(error);
    }
  };
}

const listComments = commentRoute(async (req, res) => {
  const { trackId } = req.params;
  const { before } = req.query;
  if (before !== undefined && !mongoose.isObjectIdOrHexString(before)) {
    throw new CommentError(400, 'Use a valid comment cursor.');
  }

  const filter = { trackId };
  if (before) filter._id = { $lt: before };
  const comments = await TrackComment.find(filter).sort({ _id: -1 }).limit(PAGE_SIZE + 1).lean().exec();

  // Verify visibility before delivering anything, including when the thread has no comments.
  if (!await Track.exists({ _id: trackId, isPublic: true })) throw notFound();
  const page = comments.slice(0, PAGE_SIZE);
  return res.json({
    data: await commentResponses(page),
    nextCursor: comments.length > PAGE_SIZE ? String(page.at(-1)._id) : null,
  });
});

const createComment = commentRoute(async (req, res) => {
  const { trackId } = req.params;
  const { body, atSeconds = null, requestId } = req.body ?? {};
  if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > TrackComment.COMMENT_MAX_LENGTH) {
    throw new CommentError(400, `Enter a comment with 1–${TrackComment.COMMENT_MAX_LENGTH} characters.`);
  }
  if (atSeconds !== null && (!Number.isSafeInteger(atSeconds) || atSeconds < 0)) {
    throw new CommentError(400, 'Use a non-negative whole number of seconds.');
  }
  if (typeof requestId !== 'string' || !UUID.test(requestId)) {
    throw new CommentError(400, 'A valid comment request ID is required.');
  }

  const key = { trackId, authorId: req.user._id, requestId: requestId.toLowerCase() };
  const text = body.trim();
  const result = await withPublicTrack(trackId, async (track, session) => {
    const existing = await TrackComment.findOne(key).session(session).lean().exec();
    if (existing) {
      if (existing.body !== text || existing.atSeconds !== atSeconds) {
        throw new CommentError(409, 'This request ID is already used for a different comment.');
      }
      return { data: (await commentResponses([existing], session))[0], status: 200 };
    }

    if (atSeconds !== null && !track.stems.some((stem) => stem.duration >= atSeconds)) {
      throw new CommentError(400, 'The comment time is outside the track.');
    }

    const [comment] = await TrackComment.create([{
      ...key, authorName: req.user.username, body: text, atSeconds,
    }], { session });
    return { data: (await commentResponses([comment], session))[0], status: 201 };
  });

  return res.status(result.status).json({ data: result.data });
});

const deleteComment = commentRoute(async (req, res) => {
  const { trackId, commentId } = req.params;
  await withPublicTrack(trackId, async (_track, session) => {
    const result = await TrackComment.deleteOne({
      _id: commentId, trackId, authorId: req.user._id,
    }).session(session).exec();
    if (!result.deletedCount) throw notFound();
  });

  return res.status(204).end();
});

module.exports = { listComments, createComment, deleteComment };
