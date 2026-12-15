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

function commentResponse(comment, authors, viewerId, parents) {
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
    reactions: reactionResponse(comment, viewerId),
    ...(comment.replyTo ? { replyTo: parents.has(String(comment.replyTo)) ? {
      id: String(comment.replyTo), authorName: publicName(authors.get(String(parents.get(String(comment.replyTo)).authorId)), parents.get(String(comment.replyTo)).authorName),
      body: parents.get(String(comment.replyTo)).body,
    } : { id: String(comment.replyTo), deleted: true } } : {}),
  };
}

// Read current public names/avatars once per page; never copy profile edits into comments.
async function commentResponses(comments, session, viewerId) {
  if (comments.length === 0) return [];
  const parentIds=[...new Set(comments.filter(c=>c.replyTo).map(c=>String(c.replyTo)))];
  let parentRows=[];
  if(parentIds.length){const q=TrackComment.find({_id:{$in:parentIds},trackId:{$in:comments.map(c=>c.trackId)}}).lean();if(session)q.session(session);parentRows=await q.exec();}
  const parents=new Map(parentRows.map(c=>[String(c._id),c]));
  const ids = [...new Set([...comments,...parentRows].map(comment => String(comment.authorId)))];
  const query = User.find({ _id: { $in: ids } }).select('_id username displayName avatarUrl').lean();
  if (session) query.session(session);
  const users = await query.exec();
  const authors = new Map(users.map(user => [String(user._id), user]));
  return comments.map(comment => commentResponse(comment, authors, viewerId, parents));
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
    data: await commentResponses(page, undefined, req.user?._id),
    nextCursor: comments.length > PAGE_SIZE ? String(page.at(-1)._id) : null,
  });
});

const createComment = commentRoute(async (req, res) => {
  const { trackId } = req.params;
  const { body, atSeconds = null, requestId, replyTo: replyInput = null } = req.body ?? {};
  if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > TrackComment.COMMENT_MAX_LENGTH) {
    throw new CommentError(400, `Enter a comment with 1–${TrackComment.COMMENT_MAX_LENGTH} characters.`);
  }
  if (atSeconds !== null && (!Number.isSafeInteger(atSeconds) || atSeconds < 0)) {
    throw new CommentError(400, 'Use a non-negative whole number of seconds.');
  }
  if (typeof requestId !== 'string' || !UUID.test(requestId)) {
    throw new CommentError(400, 'A valid comment request ID is required.');
  }

  const replyTo=typeof replyInput==='string'?replyInput.toLowerCase():replyInput;
  if(replyTo!==null && !mongoose.isObjectIdOrHexString(replyTo))throw new CommentError(400,'Use a valid reply comment ID.');
  const key = { trackId, authorId: req.user._id, requestId: requestId.toLowerCase() };
  const text = body.trim();
  const result = await withPublicTrack(trackId, async (track, session) => {
    const existing = await TrackComment.findOne(key).session(session).lean().exec();
    if (existing) {
      if (existing.body !== text || existing.atSeconds !== atSeconds || String(existing.replyTo??'')!==String(replyTo??'')) {
        throw new CommentError(409, 'This request ID is already used for a different comment.');
      }
      return { data: (await commentResponses([existing], session, req.user._id))[0], status: 200 };
    }

    if (atSeconds !== null && !track.stems.some((stem) => stem.duration >= atSeconds)) {
      throw new CommentError(400, 'The comment time is outside the track.');
    }

    if(replyTo){
      const parent=await TrackComment.findOne({_id:replyTo,trackId}).session(session).lean().exec();
      if(!parent)throw new CommentError(409,'Original comment is no longer available.');
      if(parent.replyTo)throw new CommentError(400,'Reply to the original comment rather than another reply.');
    }
    const [comment] = await TrackComment.create([{
      ...key, authorName: req.user.username, body: text, atSeconds, ...(replyTo?{replyTo}:{}),
    }], { session });
    return { data: (await commentResponses([comment], session, req.user._id))[0], status: 201 };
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

function reactionResponse(comment, viewerId){
  const rows=comment.reactions instanceof Map?Object.fromEntries(comment.reactions):comment.reactions??{};
  const counts={};for(const value of Object.values(rows))if(['heart','fire','clap','surprise'].includes(value))counts[value]=(counts[value]??0)+1;
  return {counts,mine:viewerId?rows[String(viewerId)]??null:null};
}
const getReactions=commentRoute(async(req,res)=>{
  if(Object.keys(req.query).length)throw new CommentError(400,'Reactions accept no query parameters.');
  const comment=await TrackComment.findOne({_id:req.params.commentId,trackId:req.params.trackId}).lean().exec();
  if(!comment || !await Track.exists({_id:req.params.trackId,isPublic:true}))throw notFound();
  return res.json({data:reactionResponse(comment,req.user?._id)});
});
const reactToComment=commentRoute(async(req,res)=>{
  if(Object.keys(req.query).length || !req.body || Array.isArray(req.body) || Object.keys(req.body).length!==1 ||
    !Object.hasOwn(req.body,'reaction') || (req.body.reaction!==null && !['heart','fire','clap','surprise'].includes(req.body.reaction)))throw new CommentError(400,'Choose heart, fire, clap, surprise, or null to remove a reaction.');
  const result=await withPublicTrack(req.params.trackId,async(_track,session)=>{
    const key='reactions.'+String(req.user._id);
    const update=req.body.reaction===null?{$unset:{[key]:1}}:{$set:{[key]:req.body.reaction}};
    const comment=await TrackComment.findOneAndUpdate({_id:req.params.commentId,trackId:req.params.trackId},update,{session,returnDocument:'after',runValidators:true}).lean().exec();
    if(!comment)throw notFound();return reactionResponse(comment,req.user._id);
  });
  return res.json({data:result});
});
module.exports = { listComments, createComment, deleteComment, getReactions, reactToComment };
