const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const authenticate = require('../middlewares/auth.middleware');
const optionalAuth = require('../middlewares/optional-auth.middleware');
const listening = require('../services/listening.service');
const insights = require('../services/insights.service');
const { parseTrackListFilters } = require('../validators/track-list-query.validator');
const { ID, pagination } = require('../validators/profile.validator');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const wrap = fn => async (req,res,next) => { try { await fn(req,res); } catch(e) {
  if(e instanceof listening.ListeningError || e instanceof insights.InsightsError) return res.status(e.status).json({message:e.message});
  return next(e);
} };
const limited = limit => rateLimit({ windowMs:60000, limit, standardHeaders:'draft-8', legacyHeaders:false,
  keyGenerator:req=>String(req.user._id), message:{message:'Too many listening updates. Try again shortly.'} });
router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const noQuery = req => Object.keys(req.query).length === 0;
const shape = (body, keys) => body && typeof body === 'object' && !Array.isArray(body) &&
  Object.keys(body).length === keys.length && Object.keys(body).every(key=>keys.includes(key));
router.post('/sessions', authenticate, limited(30), wrap(async(req,res)=>{
  if(!noQuery(req)||!shape(req.body,['trackId','requestId'])||typeof req.body.trackId!=='string'||!ID.test(req.body.trackId)||typeof req.body.requestId!=='string'||!UUID.test(req.body.requestId))return res.status(400).json({message:'Provide a valid Track ID and UUID v4 requestId.'});
  return res.status(200).json({data:await listening.start(req.user._id,{...req.body,requestId:req.body.requestId.toLowerCase()})});
}));
router.post('/sessions/:sessionId/heartbeat', authenticate, limited(120), wrap(async(req,res)=>{
  if(!noQuery(req)||!ID.test(req.params.sessionId)||!shape(req.body,['seq','playedMs'])||!Number.isSafeInteger(req.body.seq)||req.body.seq<1||!Number.isSafeInteger(req.body.playedMs)||req.body.playedMs<0||req.body.playedMs>86400000)return res.status(400).json({message:'Provide a positive sequence and cumulative playedMs (0-86400000).'});
  return res.json({data:await listening.heartbeat(req.user._id,req.params.sessionId,req.body)});
}));
router.get('/charts',optionalAuth,wrap(async(req,res)=>{
  if(Object.keys(req.query).some(key=>!['page','limit','q','genre','view','days'].includes(key)) ||
    (req.query.days!==undefined&&!['7','30'].includes(req.query.days)) ||
    (req.query.view!==undefined&&!['popular','rising'].includes(req.query.view)))return res.status(400).json({message:'Charts accepts page, limit, literal q/genre, days=7 or 30 and view=popular or rising.'});
  const page=pagination(Object.fromEntries(Object.entries(req.query).filter(([key])=>['page','limit'].includes(key))));
  if(page.error)return res.status(400).json({message:page.error});
  const filters=parseTrackListFilters(Object.fromEntries(Object.entries(req.query).filter(([key])=>['q','genre'].includes(key))));
  if(filters.error)return res.status(400).json({message:filters.error});
  return res.json(await insights.charts({...page,filter:filters.filter,view:req.query.view??'popular',days:+(req.query.days??30)},req.user?._id));
}));
router.get('/mine',authenticate,wrap(async(req,res)=>{
  if(Object.keys(req.query).some(key=>!['days','trackId'].includes(key)) ||
    (req.query.days!==undefined&&!['7','30'].includes(req.query.days)) ||
    (req.query.trackId!==undefined&&(typeof req.query.trackId!=='string'||!ID.test(req.query.trackId))))return res.status(400).json({message:'Dashboard accepts days=7 or 30 and an optional own Track ID.'});
  return res.json(await insights.dashboard(req.user._id,+(req.query.days??7),new Date(),req.query.trackId??null));
}));
module.exports=router;

/**
 * @openapi
 * {
 *   "/api/insights/sessions": {
 *     "post": {
 *       "summary": "Start or replay an eligible mixer-listening session",
 *       "description": "Authenticated public-Track listening only. Owner plays on public Tracks are eligible under the same daily limit. Reuse requestId after a lost response. No audio playback is started by this endpoint. Session expires after 30 minutes.",
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "requestBody": {
 *         "required": true,
 *         "content": {
 *           "application/json": {
 *             "schema": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "trackId",
 *                 "requestId"
 *               ],
 *               "properties": {
 *                 "trackId": {
 *                   "type": "string",
 *                   "pattern": "^[a-fA-F0-9]{24}$"
 *                 },
 *                 "requestId": {
 *                   "type": "string",
 *                   "format": "uuid",
 *                   "description": "UUID v4; scoped to account and bound to Track."
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "tags": [
 *         "Listening insights"
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Result; Cache-Control: no-store."
 *         },
 *         "400": {
 *           "description": "Malformed, repeated or unsupported input."
 *         },
 *         "401": {
 *           "description": "Authentication required or supplied token invalid."
 *         },
 *         "404": {
 *           "description": "Track/session not found or not accessible."
 *         },
 *         "409": {
 *           "description": "Intent mismatch or heartbeat sequence conflict; do not invent a new intent after an unknown result."
 *         },
 *         "410": {
 *           "description": "Listening session expired."
 *         },
 *         "429": {
 *           "description": "Rate limited. Honor Retry-After."
 *         },
 *         "500": {
 *           "description": "Sanitized server error; playback remains independent."
 *         }
 *       }
 *     }
 *   },
 *   "/api/insights/sessions/{sessionId}/heartbeat": {
 *     "post": {
 *       "summary": "Submit an ordered, idempotent mixer heartbeat",
 *       "description": "Cumulative audible playedMs, excluding pause/mute and seeks. Credit is capped by server elapsed time and 10 seconds per heartbeat. Qualifies at 30 seconds, or 80% for shorter Tracks. One count per authenticated listener/Track/UTC day, including the Track owner. Daily uniqueness and session progress commit atomically. Best-effort client telemetry, not proof of human listening.",
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "sessionId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         }
 *       ],
 *       "requestBody": {
 *         "required": true,
 *         "content": {
 *           "application/json": {
 *             "schema": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "seq",
 *                 "playedMs"
 *               ],
 *               "properties": {
 *                 "seq": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "playedMs": {
 *                   "type": "integer",
 *                   "minimum": 0,
 *                   "maximum": 86400000
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "tags": [
 *         "Listening insights"
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Result; Cache-Control: no-store."
 *         },
 *         "400": {
 *           "description": "Malformed, repeated or unsupported input."
 *         },
 *         "401": {
 *           "description": "Authentication required or supplied token invalid."
 *         },
 *         "404": {
 *           "description": "Track/session not found or not accessible."
 *         },
 *         "409": {
 *           "description": "Intent mismatch or heartbeat sequence conflict; do not invent a new intent after an unknown result."
 *         },
 *         "410": {
 *           "description": "Listening session expired."
 *         },
 *         "429": {
 *           "description": "Rate limited. Honor Retry-After."
 *         },
 *         "500": {
 *           "description": "Sanitized server error; playback remains independent."
 *         }
 *       }
 *     }
 *   },
 *   "/api/insights/charts": {
 *     "get": {
 *       "summary": "Public Tracks ranked by qualified listens over 30 UTC dates by default",
 *       "description": "Current public Tracks over 30 UTC dates by default. Optional days=7 or 30 selects a rolling UTC-date window and an equally long previous comparison window; this is not a calendar month. Optional literal title/genre filters apply to data, total and both popularity ranks. view=rising requires at least 3 listens, 2 distinct accounts and positive absolute growth. Movement compares popularity ranks, not Rising positions. Returns {data:[{rank,listens,previousListens,listeners,popularRank,previousRank,delta,percent,track}],pagination,period,comparisonPeriod,view}; percent is null when the prior value is zero. Track retains artist/likedByMe.",
 *       "security": [
 *         {},
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "parameters": [
 *         {
 *           "in": "query",
 *           "name": "page",
 *           "schema": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "default": 1
 *           }
 *         },
 *         {
 *           "in": "query",
 *           "name": "limit",
 *           "schema": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 100,
 *             "default": 12
 *           }
 *         },
 *         {
 *           "in": "query",
 *           "name": "days",
 *           "schema": {
 *             "type": "integer",
 *             "enum": [
 *               7,
 *               30
 *             ],
 *             "default": 30
 *           },
 *           "description": "Rolling UTC dates, including today. Default 30; both ranking views, filters, total and previous-period comparison use this period."
 *         },
 *         {
 *           "in": "query",
 *           "name": "q",
 *           "schema": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "description": "Trimmed, case-insensitive literal title substring; no NUL."
 *         },
 *         {
 *           "in": "query",
 *           "name": "genre",
 *           "schema": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "description": "Existing discovery genre-component matching; case-insensitive literal, no NUL."
 *         },
 *         {
 *           "in": "query",
 *           "name": "view",
 *           "schema": {
 *             "type": "string",
 *             "enum": [
 *               "popular",
 *               "rising"
 *             ],
 *             "default": "popular"
 *           }
 *         }
 *       ],
 *       "tags": [
 *         "Listening insights"
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Result; Cache-Control: no-store."
 *         },
 *         "400": {
 *           "description": "Malformed, repeated or unsupported input."
 *         },
 *         "401": {
 *           "description": "Authentication required or supplied token invalid."
 *         },
 *         "404": {
 *           "description": "Track/session not found or not accessible."
 *         },
 *         "409": {
 *           "description": "Intent mismatch or heartbeat sequence conflict; do not invent a new intent after an unknown result."
 *         },
 *         "410": {
 *           "description": "Listening session expired."
 *         },
 *         "429": {
 *           "description": "Rate limited. Honor Retry-After."
 *         },
 *         "500": {
 *           "description": "Sanitized server error; playback remains independent."
 *         }
 *       }
 *     }
 *   },
 *   "/api/insights/mine": {
 *     "get": {
 *       "summary": "Private creator dashboard for the authenticated account",
 *       "description": "Owner-only {data:{period,comparisonPeriod,scope,summary,daily,topTracks,trackPerformance,selectionOptionsTruncated}}. Optional own trackId scopes activity/likes, never catalogue totals. Foreign/missing ID is 404. Summary listeners are distinct accounts across the period; returningListeners are present in both periods. Daily values have listens/listeners and aligned previousDay/previousListens/previousListeners. Track performance has up to 1,000 rows with counts, delta and percent (null when previous zero); catalogue totals still include all own Tracks. Today is partial. Current likes are a snapshot. No listener identities are exposed.",
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "parameters": [
 *         {
 *           "in": "query",
 *           "name": "days",
 *           "schema": {
 *             "type": "string",
 *             "enum": [
 *               "7",
 *               "30"
 *             ],
 *             "default": "7"
 *           }
 *         },
 *         {
 *           "in": "query",
 *           "name": "trackId",
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           },
 *           "description": "Own Track only, including own private. Omit for entire catalogue."
 *         }
 *       ],
 *       "tags": [
 *         "Listening insights"
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Result; Cache-Control: no-store."
 *         },
 *         "400": {
 *           "description": "Malformed, repeated or unsupported input."
 *         },
 *         "401": {
 *           "description": "Authentication required or supplied token invalid."
 *         },
 *         "404": {
 *           "description": "Track/session not found or not accessible."
 *         },
 *         "409": {
 *           "description": "Intent mismatch or heartbeat sequence conflict; do not invent a new intent after an unknown result."
 *         },
 *         "410": {
 *           "description": "Listening session expired."
 *         },
 *         "429": {
 *           "description": "Rate limited. Honor Retry-After."
 *         },
 *         "500": {
 *           "description": "Sanitized server error; playback remains independent."
 *         }
 *       }
 *     }
 *   }
 * }
 */
