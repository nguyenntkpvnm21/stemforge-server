const mongoose = require('mongoose');
const Track = require('../models/Track');
const Listen = require('../models/TrackListen');
const { enrichTracks } = require('./track-response.service');
const DAY = 86400000;
class InsightsError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function period(days, now = new Date()) {
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { days, start: new Date(+midnight - (days - 1) * DAY), end: now, timezone: 'UTC' };
}
const union = input => ({ $reduce: { input, initialValue: [], in: { $setUnion: ['$$value', '$$this'] } } });
const key = date => date.toISOString().slice(0, 10);
const change = (current, previous) => ({ delta: current - previous, percent: previous ? Math.round((current - previous) / previous * 100) : null });

async function charts({ page, limit, filter = { isPublic: true }, view = 'popular', days = 30 }, userId, now = new Date()) {
  if (![7,30].includes(days)) throw new InsightsError(400, 'Charts accepts days=7 or 30.');
  const range = period(days, now), previousStart = new Date(+range.start - days * DAY);
  const trackFilter = Object.fromEntries(Object.entries(filter).map(([field, value]) => ['track.' + field, value]));
  const [result] = await Listen.aggregate([
    { $match: { qualifiedAt: { $gte: previousStart, $lte: now } } },
    { $group: {
      _id: '$trackId',
      listens: { $sum: { $cond: [{ $gte: ['$qualifiedAt', range.start] }, 1, 0] } },
      previousListens: { $sum: { $cond: [{ $lt: ['$qualifiedAt', range.start] }, 1, 0] } },
      currentUsers: { $addToSet: { $cond: [{ $gte: ['$qualifiedAt', range.start] }, '$userId', null] } },
    } },
    { $lookup: { from: Track.collection.name, localField: '_id', foreignField: '_id', as: 'track' } },
    { $unwind: '$track' },
    // Apply identical current visibility and literal metadata filters before every rank/total.
    { $match: { ...trackFilter, 'track.isPublic': true } },
    { $set: { listeners: { $size: { $setDifference: ['$currentUsers', [null]] } },
      delta: { $subtract: ['$listens', '$previousListens'] }, createdAt: '$track.createdAt',
      previousSortKey: { count: '$previousListens', createdAt: '$track.createdAt', id: '$_id' },
      currentSortKey: { count: '$listens', createdAt: '$track.createdAt', id: '$_id' } } },
    // $documentNumber accepts one sort field. BSON objects compare their same-ordered
    // count/date/ID components lexicographically, retaining deterministic ties.
    { $setWindowFields: { sortBy: { previousSortKey: -1 }, output: { previousPosition: { $documentNumber: {} } } } },
    { $match: { listens: { $gt: 0 } } },
    { $setWindowFields: { sortBy: { currentSortKey: -1 }, output: { popularRank: { $documentNumber: {} } } } },
    ...(view === 'rising' ? [{ $match: { listens: { $gte: 3 }, listeners: { $gte: 2 }, delta: { $gt: 0 } } }] : []),
    { $sort: view === 'rising' ? { delta: -1, listens: -1, createdAt: -1, _id: -1 } : { popularRank: 1 } },
    { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: 'value' }] } },
  ]).exec();
  const rows = result?.rows ?? [], total = result?.total[0]?.value ?? 0;
  const tracks = await enrichTracks(rows.map(row => Track.hydrate(row.track)), userId);
  return {
    data: rows.map((row, i) => ({ rank: (page - 1) * limit + i + 1, listens: row.listens,
      previousListens: row.previousListens ?? 0, listeners: row.listeners ?? 0,
      popularRank: row.popularRank, previousRank: row.previousListens > 0 ? row.previousPosition : null,
      ...change(row.listens, row.previousListens ?? 0), track: tracks[i] })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    period: range, comparisonPeriod: { start: previousStart, end: new Date(+range.start - 1), timezone: 'UTC' }, view,
  };
}

async function dashboard(ownerId, days, now = new Date(), trackId = null) {
  const range = period(days, now), previous = new Date(+range.start - days * DAY);
  const selected = trackId ? [{ $match: { _id: new mongoose.Types.ObjectId(trackId) } }] : [];
  const currentDays = { $filter: { input: '$activity', as: 'day', cond: { $gte: ['$$day._id', key(range.start)] } } };
  const priorDays = { $filter: { input: '$activity', as: 'day', cond: { $lt: ['$$day._id', key(range.start)] } } };
  const performanceFields = { _id: 1, title: 1, coverImageUrl: 1, isPublic: 1, likesCount: 1,
    listens: 1, previousListens: 1, listeners: 1, previousListeners: 1 };
  const [result] = await Track.aggregate([
    { $match: { artistId: new mongoose.Types.ObjectId(String(ownerId)) } },
    { $lookup: { from: Listen.collection.name, let: { track: '$_id' }, pipeline: [
      { $match: { qualifiedAt: { $gte: previous, $lte: now }, $expr: { $eq: ['$trackId', '$$track'] } } },
      { $group: { _id: { $dateToString: { date: '$qualifiedAt', format: '%Y-%m-%d', timezone: 'UTC' } },
        value: { $sum: 1 }, users: { $addToSet: '$userId' } } },
    ], as: 'activity' } },
    { $set: { currentDays, priorDays } },
    { $set: {
      listens: { $sum: '$currentDays.value' }, previousListens: { $sum: '$priorDays.value' },
      currentUsers: union('$currentDays.users'), previousUsers: union('$priorDays.users'),
    } },
    { $set: { listeners: { $size: '$currentUsers' }, previousListeners: { $size: '$previousUsers' } } },
    { $facet: {
      summary: [{ $group: { _id: null, tracks: { $sum: 1 }, publicTracks: { $sum: { $cond: ['$isPublic', 1, 0] } },
        likes: { $sum: '$likesCount' }, listens: { $sum: '$listens' } } }],
      metrics: [...selected, { $group: { _id: null, listens: { $sum: '$listens' }, previousListens: { $sum: '$previousListens' },
        likes: { $sum: '$likesCount' }, currentSets: { $push: '$currentUsers' }, priorSets: { $push: '$previousUsers' } } },
        { $project: { _id: 0, listens: 1, previousListens: 1, likes: 1,
          listeners: { $size: union('$currentSets') }, previousListeners: { $size: union('$priorSets') },
          returningListeners: { $size: { $setIntersection: [union('$currentSets'), union('$priorSets')] } } } }],
      daily: [...selected, { $unwind: '$activity' }, { $group: { _id: '$activity._id', value: { $sum: '$activity.value' }, sets: { $push: '$activity.users' } } },
        { $project: { _id: 1, value: 1, listeners: { $size: union('$sets') } } }],
      topTracks: [{ $sort: { listens: -1, likesCount: -1, createdAt: -1, _id: -1 } }, { $limit: 10 }, { $project: performanceFields }],
      trackPerformance: [{ $sort: { listens: -1, createdAt: -1, _id: -1 } }, { $limit: 1000 }, { $project: performanceFields }],
      selection: [{ $match: { _id: trackId ? new mongoose.Types.ObjectId(trackId) : null } }, { $project: { _id: 1, title: 1, isPublic: 1 } }],
    } },
  ]).exec();
  if (trackId && !result?.selection?.length) throw new InsightsError(404, 'Track not found.');
  const catalogue = result?.summary[0] ?? { tracks: 0, publicTracks: 0, likes: 0, listens: 0 };
  const activity = new Map((result?.daily ?? []).map(row => [row._id, row]));
  const daily = Array.from({ length: days }, (_, i) => {
    const day = key(new Date(+range.start + i * DAY)), previousDay = key(new Date(+previous + i * DAY));
    return { day, listens: activity.get(day)?.value ?? 0, listeners: activity.get(day)?.listeners ?? 0,
      previousDay, previousListens: activity.get(previousDay)?.value ?? 0, previousListeners: activity.get(previousDay)?.listeners ?? 0 };
  });
  const metrics = result?.metrics?.[0] ?? { listens: catalogue.listens,
    previousListens: daily.reduce((sum, row) => sum + row.previousListens, 0), likes: catalogue.likes, listeners: 0, previousListeners: 0, returningListeners: 0 };
  const summary = { ...catalogue, ...metrics, privateTracks: catalogue.tracks - catalogue.publicTracks,
    catalogueListens: catalogue.listens, catalogueLikes: catalogue.likes };
  delete summary._id;
  const performance = (result?.trackPerformance ?? result?.topTracks ?? []).map(row => ({ ...row,
    previousListens: row.previousListens ?? 0, listeners: row.listeners ?? 0,
    ...change(row.listens, row.previousListens ?? 0) }));
  return { data: { period: range, comparisonPeriod: { start: previous, end: new Date(+range.start - 1), timezone: 'UTC' },
    scope: trackId ? result.selection[0] : null, summary, daily,
    topTracks: result?.topTracks ?? [], trackPerformance: performance,
    selectionOptionsTruncated: catalogue.tracks > 1000 } };
}
module.exports = { period, charts, dashboard, InsightsError, change };
