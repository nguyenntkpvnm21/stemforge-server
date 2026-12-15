const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { listComments, createComment, deleteComment, getReactions, reactToComment } = require('../controllers/track-comment.controller');

const {
  listTracks,
  listMyTracks,
  listLikedTracks,
  getTrack,
  createTrack,
  updateTrack,
  deleteTrack,
} = require('../controllers/track.controller');

const authenticate = require('../middlewares/auth.middleware');

const optionalAuthenticate = require('../middlewares/optional-auth.middleware');

const {
  getTrackLike,
  likeTrack,
  unlikeTrack,
} = require('../controllers/track-like.controller');

const { getStemDownload } = require('../controllers/stem-download.controller');
const { getTrackFilterOptions } = require('../controllers/track-filter-options.controller');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

/**
 * @openapi
 * components:
 *   schemas:
 *     Stem:
 *       type: object
 *       required: [stemId, name, audioUrl, duration, fileSize]
 *       properties:
 *         stemId:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *           description: Stable mixer channel identifier.
 *           example: '507f1f77bcf86cd799439013'
 *         name:
 *           type: string
 *           minLength: 1
 *           example: Drums
 *         audioUrl:
 *           type: string
 *           format: uri
 *           description: HTTPS URL for audio playback.
 *         duration:
 *           type: number
 *           minimum: 0
 *           exclusiveMinimum: true
 *           description: Duration in seconds; decimals are allowed.
 *           example: 30.125
 *         fileSize:
 *           type: integer
 *           minimum: 1
 *           maximum: 9007199254740991
 *           description: File size in bytes.
 *           example: 480000
 *     Track:
 *       type: object
 *       required:
 *         - _id
 *         - title
 *         - artistId
 *         - artist
 *         - likedByMe
 *         - genre
 *         - bpm
 *         - key
 *         - tags
 *         - coverImageUrl
 *         - description
 *         - isPublic
 *         - isDownloadable
 *         - stems
 *         - likesCount
 *         - createdAt
 *       properties:
 *         _id:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *           example: '507f1f77bcf86cd799439011'
 *         title:
 *           type: string
 *           minLength: 1
 *           example: StemForge Demo
 *         artistId:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *           description: Owner ID, not a populated user object.
 *           example: '507f1f77bcf86cd799439012'
 *         artist:
 *           type: object
 *           nullable: true
 *           readOnly: true
 *           additionalProperties: false
 *           required: [_id, username, displayName, avatarUrl]
 *           description: Public author fields only; null if the owner User no longer exists. artistId is preserved.
 *           properties:
 *             _id:
 *               type: string
 *               pattern: '^[a-fA-F0-9]{24}$'
 *             username:
 *               type: string
 *             displayName:
 *               type: string
 *               description: Current profile display name, falling back to username. Presentation only; username remains the sign-in identity.
 *             avatarUrl:
 *               type: string
 *               nullable: true
 *         likedByMe:
 *           type: boolean
 *           readOnly: true
 *           description: Whether the current account likes this Track. Always false for guests; not stored in Track.
 *           example: false
 *         genre:
 *           type: string
 *           minLength: 1
 *           example: Electronic
 *         bpm:
 *           type: number
 *           minimum: 0
 *           exclusiveMinimum: true
 *           example: 128
 *         key:
 *           type: string
 *           minLength: 1
 *           example: Am
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *             minLength: 1
 *           example: [electronic, demo]
 *         coverImageUrl:
 *           type: string
 *           format: uri
 *           nullable: true
 *           description: HTTPS cover image URL, or null when absent.
 *           example: null
 *         description:
 *           type: string
 *           example: Sample track metadata.
 *         isPublic:
 *           type: boolean
 *           example: true
 *         isDownloadable:
 *           type: boolean
 *           description: Whether authenticated viewers may request original-stem download links.
 *           example: true
 *         stems:
 *           type: array
 *           minItems: 1
 *           maxItems: 4
 *           description: Ordered stems with unique stemId values.
 *           items:
 *             $ref: '#/components/schemas/Stem'
 *         likesCount:
 *           type: integer
 *           minimum: 0
 *           maximum: 9007199254740991
 *           example: 0
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: '2026-10-08T11:00:00.000Z'
 *     TrackListResponse:
 *       type: object
 *       required: [data, pagination]
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Track'
 *         pagination:
 *           type: object
 *           required: [page, limit, total, totalPages]
 *           properties:
 *             page:
 *               type: integer
 *               minimum: 1
 *               example: 1
 *             limit:
 *               type: integer
 *               minimum: 1
 *               maximum: 100
 *               example: 12
 *             total:
 *               type: integer
 *               minimum: 0
 *               description: Total number of tracks matching this endpoint's access scope and supplied filters.
 *               example: 0
 *             totalPages:
 *               type: integer
 *               minimum: 0
 *               description: Zero when no tracks match this endpoint's access scope and supplied filters.
 *               example: 0
 */

/**
 * @openapi
 * /api/tracks/mine:
 *   get:
 *     tags: [Tracks]
 *     summary: List the authenticated account's tracks
 *     description: >-
 *       Requires Bearer authentication. Includes both public and private Tracks
 *       whose artistId is the current account's ID, ordered by createdAt DESC,
 *       then _id DESC. Clients cannot select another owner. Only page and limit
 *       are supported; artistId, isPublic, search/filter and sort parameters are
 *       rejected with 400. Data and total use the same owner condition.
 *       Each Track includes public artist information and likedByMe for the
 *       authenticated account. Empty results have total=0 and totalPages=0;
 *       beyond-last pages are empty and retain total. Cache-Control is no-store.
 *       This is an owned-Track list, not a Like-derived collection.
 *       The Track/Stem contract remains Draft.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Positive integer page number; the pagination offset must be a safe integer.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 9007199254740991
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of owned tracks per page.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 12
 *     responses:
 *       '200':
 *         description: Current account's public and private Tracks and owner-scoped pagination.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackListResponse'
 *       '400':
 *         description: Invalid, repeated, nested/operator, or unsupported query parameters; unsafe pagination offset.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Authentication is missing, malformed, expired, invalid, or identifies a missing account.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Database, response enrichment, or authentication service error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/mine', authenticate, listMyTracks);

/**
 * @openapi
 * /api/tracks/filters:
 *   get:
 *     tags: [Tracks]
 *     summary: Get genre and musical-key suggestions from all public Tracks
 *     description: >-
 *       No query parameters. Public-only for every viewer; private metadata is
 *       excluded even for its owner. Genres are split on commas/slashes and
 *       trimmed. Recognized keys are displayed as A minor, B major, etc.; custom
 *       keys remain available. Lists are deduplicated ignoring case and sorted.
 *       No pagination, Track IDs, author data or counts are returned. Supplied
 *       Bearer authentication must be valid, as for the public Track list.
 *       Cache-Control is no-store. The overall contract remains Draft.
 *     security:
 *       - {}
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Genre and key suggestions, or empty arrays.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data:
 *                   type: object
 *                   required: [genres, keys]
 *                   properties:
 *                     genres:
 *                       type: array
 *                       items: { type: string }
 *                     keys:
 *                       type: array
 *                       items: { type: string }
 *       '400':
 *         description: Query parameters are not supported.
 *       '401':
 *         description: Supplied token is invalid or expired.
 *       '500':
 *         description: Database or authentication service failed.
 */
router.get('/filters', optionalAuthenticate, getTrackFilterOptions);

/**
 * @openapi
 * /api/tracks/liked:
 *   get:
 *     tags: [Tracks]
 *     summary: List the current account's liked and accessible Tracks (My Collection)
 *     description: >-
 *       Requires Bearer authentication. This MVP is a Like-derived saved list,
 *       not independently named collections or the owner's My Tracks list.
 *       Includes only Tracks liked by the current account that are public or
 *       owned by that account. Missing/deleted and inaccessible private Tracks
 *       are excluded before pagination and total; no hidden Track or Like
 *       metadata is returned. Visibility changes do not delete Like membership.
 *       Order is Like createdAt DESC, then Like _id DESC (most recently liked first).
 *       Only page and limit are supported; client owner/scope/filter/sort fields
 *       and repeated or nested parameters return 400. One aggregation facet
 *       derives data and total from the same accessible liked-Track input.
 *       Returns the existing Track response with public artist fields and
 *       current-account likedByMe. Like state may change concurrently; refresh
 *       after mutations. Empty total means totalPages=0; beyond-last data is empty
 *       while total remains unchanged. Cache-Control is no-store.
 *       The overall Track/Stem contract remains Draft.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Positive integer; the pagination offset must remain a safe integer.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 9007199254740991
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 12
 *     responses:
 *       '200':
 *         description: Accessible liked Tracks and access-scoped pagination.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackListResponse'
 *       '400':
 *         description: Invalid, repeated, nested/operator, unsupported query or unsafe offset.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Missing, malformed, expired or invalid token, or missing account.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Authentication, database or response-enrichment failure.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/liked', authenticate, listLikedTracks);


/**
 * @openapi
 * /api/tracks:
 *   get:
 *     tags: [Tracks]
 *     summary: List public tracks
 *     description: >-
 *       No authentication is required. Returns public tracks ordered by
 *       createdAt descending, then _id descending. A page beyond the
 *       available results returns an empty data array. Authentication is
 *       optional; a supplied header must be a valid Bearer token. Each Track
 *       includes public artist information and personalized likedByMe (false
 *       for guests). The list remains public-only for authenticated users.
 *       Optional q, genre, key, bpmMin, bpmMax, and tag combine with AND. q is a
 *       literal title substring; genre matches a whole comma/slash-separated
 *       component (Pop matches Pop, R&B, but not Disco-Pop). A complete compound
 *       genre value also remains usable. Key recognizes major/minor aliases:
 *       Am, A min and A minor match each other; B, Bmaj and B major match each
 *       other. ASCII/Unicode sharp and flat signs are equivalent; enharmonically
 *       named notes are not converted. Unrecognized key names match literally.
 *       tag matches one full element of tags literally, ignoring case.
 *       Text matches ignore case, preserve accent distinctions, and trim query
 *       whitespace. Text values must be nonempty and at most 100 characters
 *       before trimming. U+0000 (NUL) in q, genre, key, or tag returns 400;
 *       it is never silently removed. BPM bounds are inclusive positive finite decimals;
 *       either bound may be omitted, and bpmMin must not exceed bpmMax.
 *       Data and total use the same filters. sort=newest is the default ordering
 *       described above; sort=mostLiked orders by likesCount descending, then
 *       createdAt descending, then _id descending. sort affects only order,
 *       never the filter or total. Sort values are exact and case-sensitive.
 *       Each parameter accepts one scalar value. Repeated, nested/operator,
 *       empty, or unsupported parameters return 400. Use singular tag, not tags.
 *       The Track/Stem contract is currently a draft.
 *     security:
 *       - {}
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Positive integer page number.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 9007199254740991
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of tracks per page.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 12
 *       - in: query
 *         name: q
 *         required: false
 *         description: Case-insensitive literal substring of title; regex metacharacters have no special meaning. Trimmed, nonempty.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *           example: demo
 *       - in: query
 *         name: genre
 *         required: false
 *         description: Case-insensitive literal whole genre component, delimited by comma or slash. Trimmed, nonempty; no fixed enum. Suggestions at /api/tracks/filters.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *           example: Electronic
 *       - in: query
 *         name: key
 *         required: false
 *         description: Case-insensitive musical key with major/minor spelling aliases; unrecognized keys match literally. No enharmonic pitch conversion or fixed enum. Suggestions at /api/tracks/filters.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *           example: Am
 *       - in: query
 *         name: bpmMin
 *         required: false
 *         description: Inclusive minimum BPM, greater than zero. Plain finite decimal string, maximum 32 characters; no exponent, sign, hex, or whitespace. Fractions require digits on both sides of the decimal point. Cannot exceed bpmMax.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 32
 *           pattern: '^\d+(\.\d+)?$'
 *           example: '120.5'
 *       - in: query
 *         name: bpmMax
 *         required: false
 *         description: Inclusive maximum BPM, greater than zero. Same plain finite decimal syntax and 32-character limit as bpmMin; may be used alone.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 32
 *           pattern: '^\d+(\.\d+)?$'
 *           example: '140'
 *       - in: query
 *         name: tag
 *         required: false
 *         description: Case-insensitive full-value literal match against one tags array element. Trimmed, nonempty; regex metacharacters are literal. No cross-element or substring matching.
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *           example: electronic
 *       - in: query
 *         name: sort
 *         required: false
 *         description: newest uses createdAt DESC then _id DESC. mostLiked uses likesCount DESC then createdAt DESC then _id DESC. Exact case-sensitive values; changes order only, not total.
 *         schema:
 *           type: string
 *           enum: [newest, mostLiked]
 *           default: newest
 *     responses:
 *       '200':
 *         description: Public track list and pagination.
 *         headers:
 *           Cache-Control:
 *             description: Prevents caching of the response.
 *             schema:
 *               type: string
 *               enum: [no-store]
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackListResponse'
 *             example:
 *               data: []
 *               pagination:
 *                 page: 1
 *                 limit: 12
 *                 total: 0
 *                 totalPages: 0
 *       '400':
 *         description: Invalid, empty, repeated, nested/operator, unsupported, or NUL-containing text query parameters; inverted BPM range or unsafe pagination offset.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               invalidPage:
 *                 value:
 *                   message: page must be a positive integer.
 *               invalidLimit:
 *                 value:
 *                   message: limit must be an integer between 1 and 100.
 *               unsafeOffset:
 *                 value:
 *                   message: The requested page is too large.
 *               invertedBpmRange:
 *                 value:
 *                   message: bpmMin must be less than or equal to bpmMax.
 *               unsupportedQuery:
 *                 value:
 *                   message: Query contains unsupported Track list parameters.
 *               invalidSort:
 *                 value:
 *                   message: sort must be newest or mostLiked.
 *       '401':
 *         description: A supplied Authorization header or token is invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Database, response enrichment, or authentication service error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/', optionalAuthenticate, listTracks);

/**
 * @openapi
 * components:
 *   schemas:
 *     CreateStemInput:
 *       type: object
 *       additionalProperties: false
 *       required: [name, audioUrl, duration, fileSize]
 *       properties:
 *         name:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *           example: Drums
 *         audioUrl:
 *           type: string
 *           format: uri
 *           description: HTTPS URL for an existing audio file.
 *           example: 'https://example.invalid/audio/demo.mp3'
 *         duration:
 *           type: number
 *           minimum: 0
 *           exclusiveMinimum: true
 *           description: Positive finite duration in seconds.
 *           example: 30.125
 *         fileSize:
 *           type: integer
 *           minimum: 1
 *           maximum: 9007199254740991
 *           description: File size in bytes.
 *           example: 480000
 *     CreateTrackRequest:
 *       type: object
 *       additionalProperties: false
 *       required:
 *         - title
 *         - genre
 *         - bpm
 *         - key
 *         - isPublic
 *         - isDownloadable
 *         - stems
 *       properties:
 *         title:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *           example: Private demo
 *         genre:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *           example: Electronic
 *         bpm:
 *           type: number
 *           minimum: 0
 *           exclusiveMinimum: true
 *           description: Positive finite tempo in beats per minute.
 *           example: 128
 *         key:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *           example: Am
 *         tags:
 *           type: array
 *           default: []
 *           items:
 *             type: string
 *             minLength: 1
 *             pattern: '\S'
 *         coverImageUrl:
 *           type: string
 *           format: uri
 *           nullable: true
 *           default: null
 *           description: HTTPS cover URL, or null.
 *         description:
 *           type: string
 *           default: ''
 *         isPublic:
 *           type: boolean
 *           example: false
 *         isDownloadable:
 *           type: boolean
 *           example: false
 *         stems:
 *           type: array
 *           minItems: 1
 *           maxItems: 4
 *           items:
 *             $ref: '#/components/schemas/CreateStemInput'
 * /api/tracks:
 *   post:
 *     tags: [Tracks]
 *     summary: Create a track
 *     description: >-
 *       Requires authentication. The backend assigns the owner from the
 *       authenticated account, sets likesCount to zero, and generates IDs.
 *       Unsupported fields are rejected, including client-supplied owner,
 *       IDs, creation time, likes count, artist, and likedByMe.
 *       The response includes artist and likedByMe without storing them.
 *       Creation and response enrichment share one transaction. Enrichment
 *       failure rolls back the new Track; success is sent only after commit.
 *       Numbers and booleans must use
 *       their actual JSON types. This endpoint stores supplied metadata;
 *       audio upload is a separate endpoint, and supplied URLs are not verified.
 *       The example audio URL is a placeholder and cannot play audio.
 *       Optional Idempotency-Key is scoped to this account and case-sensitive.
 *       Same key and parsed payload replay the original 201 JSON receipt for
 *       24 hours, without extending expiry, even after PATCH/Like/DELETE.
 *       Object property order is ignored; string whitespace, omitted defaults
 *       and array order matter. Different valid payloads conflict. Invalid
 *       input/auth does not consume a key. After expiry the same key can create
 *       a new Track. Retry unresolved requests with the same key and payload.
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: false
 *         description: One opaque operation key, preferably a UUID; repeated headers are rejected.
 *         schema:
 *           type: string
 *           minLength: 16
 *           maxLength: 128
 *           pattern: '^[A-Za-z0-9._:-]{16,128}$'
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTrackRequest'
 *           example:
 *             title: Private demo
 *             genre: Electronic
 *             bpm: 128
 *             key: Am
 *             isPublic: false
 *             isDownloadable: false
 *             stems:
 *               - name: Drums
 *                 audioUrl: 'https://example.invalid/audio/demo.mp3'
 *                 duration: 30.125
 *                 fileSize: 480000
 *     responses:
 *       '201':
 *         description: Track created successfully.
 *         headers:
 *           Idempotency-Replayed:
 *             description: Present only for keyed requests; true replays the original creation receipt.
 *             schema:
 *               type: string
 *               enum: ['true', 'false']
 *           Idempotency-Key-Expires-At:
 *             description: Key retention boundary; replay does not extend it.
 *             schema:
 *               type: string
 *               format: date-time
 *           Cache-Control:
 *             schema:
 *               type: string
 *               enum: [no-store]
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackResponse'
 *       '400':
 *         description: Invalid JSON, metadata, or unsupported fields.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               invalidBpm:
 *                 value:
 *                   message: bpm must be a positive number.
 *               unsupportedFields:
 *                 value:
 *                   message: Request contains unsupported Track fields.
 *               invalidJson:
 *                 value:
 *                   message: Request body must contain valid JSON.
 *               modelValidation:
 *                 value:
 *                   message: Track data failed validation.
 *       '409':
 *         description: Key/payload conflict, or unresolved same-key contention. Only contention includes Retry-After.
 *         headers:
 *           Retry-After:
 *             schema:
 *               type: integer
 *               minimum: 1
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               mismatch:
 *                 value:
 *                   message: Idempotency-Key was already used with a different Track payload.
 *               resolving:
 *                 value:
 *                   message: Track creation for this key is still being resolved. Retry with the same key and payload.
 *       '503':
 *         description: Unable to determine the keyed operation outcome; retry with the same key and payload.
 *         headers:
 *           Retry-After:
 *             schema:
 *               type: integer
 *               minimum: 1
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Unable to confirm Track creation. Retry with the same Idempotency-Key and payload.
 *       '401':
 *         description: Missing, invalid, or expired credentials.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               missingCredentials:
 *                 value:
 *                   message: Authentication required.
 *               invalidToken:
 *                 value:
 *                   message: Invalid or expired access token.
 *       '413':
 *         description: JSON request body exceeds the allowed size.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Request body exceeds the allowed size.
 *       '500':
 *         description: Server or authentication service error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               internalError:
 *                 value:
 *                   message: Internal server error.
 *               authenticationError:
 *                 value:
 *                   message: Unable to authenticate. Please try again later.
 */
router.post('/', authenticate, createTrack);

/**
 * @openapi
 * components:
 *   schemas:
 *     TrackResponse:
 *       type: object
 *       required: [data]
 *       properties:
 *         data:
 *           $ref: '#/components/schemas/Track'
 * /api/tracks/{trackId}:
 *   get:
 *     tags: [Tracks]
 *     summary: Get an accessible track
 *     description: >-
 *       Guests can view public tracks. Authenticated users can also view
 *       their own private tracks. Missing and inaccessible tracks both
 *       return 404. If an Authorization header is supplied, it must
 *       contain a valid Bearer access token.
 *       The response includes public artist information (null for a missing
 *       author) and likedByMe for the current account, or false for guests.
 *       The Track/Stem contract is currently a draft.
 *     security:
 *       - {}
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackId
 *         required: true
 *         description: Track ID represented as a MongoDB ObjectId string.
 *         schema:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *           example: '507f1f77bcf86cd799439011'
 *     responses:
 *       '200':
 *         description: Accessible Track object.
 *         headers:
 *           Cache-Control:
 *             description: Prevents caching of the response.
 *             schema:
 *               type: string
 *               enum: [no-store]
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackResponse'
 *       '400':
 *         description: Invalid Track ID format.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: trackId must be a valid MongoDB ObjectId.
 *       '401':
 *         description: A supplied Authorization header or token is invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               invalidHeader:
 *                 value:
 *                   message: Authentication required.
 *               invalidToken:
 *                 value:
 *                   message: Invalid or expired access token.
 *       '404':
 *         description: Track does not exist or is not accessible.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Track not found
 *       '500':
 *         description: Database, response enrichment, or authentication service error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/:trackId', optionalAuthenticate, getTrack);

/**
 * @openapi
 * components:
 *   schemas:
 *     UpdateTrackRequest:
 *       type: object
 *       minProperties: 1
 *       additionalProperties: false
 *       properties:
 *         stemNames:
 *           type: array
 *           minItems: 1
 *           maxItems: 4
 *           description: Rename existing stems by distinct stemId without changing their audio or order.
 *           items:
 *             type: object
 *             additionalProperties: false
 *             required: [stemId, name]
 *             properties:
 *               stemId:
 *                 type: string
 *                 pattern: '^[a-fA-F0-9]{24}$'
 *               name:
 *                 type: string
 *                 description: 1 to 100 characters after trimming.
 *                 minLength: 1
 *                 pattern: '\S'
 *         title:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *         genre:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *         bpm:
 *           type: number
 *           minimum: 0
 *           exclusiveMinimum: true
 *           description: Positive finite tempo in beats per minute.
 *         key:
 *           type: string
 *           minLength: 1
 *           pattern: '\S'
 *         tags:
 *           type: array
 *           description: Use an empty array to clear tags.
 *           items:
 *             type: string
 *             minLength: 1
 *             pattern: '\S'
 *         coverImageUrl:
 *           type: string
 *           format: uri
 *           nullable: true
 *           description: HTTPS cover URL, or null to remove it.
 *         description:
 *           type: string
 *           description: Use an empty string to clear the description.
 *         isPublic:
 *           type: boolean
 *         isDownloadable:
 *           type: boolean
 * /api/tracks/{trackId}:
 *   patch:
 *     tags: [Tracks]
 *     summary: Update owned Track metadata
 *     description: >-
 *       Requires authentication and ownership. Only supplied metadata
 *       fields are updated. Omitted fields remain unchanged.
 *       Use stemNames to update names of existing stems in the same transaction.
 *       Track ID, owner, stem audio, stem order, likes count, creation time, and internal
 *       version fields cannot be changed through this endpoint.
 *       Response-only artist and likedByMe are also rejected as inputs.
 *       The response includes both derived fields without storing them.
 *       Metadata changes and response enrichment share one transaction;
 *       enrichment failure rolls back the update. Success follows commit.
 *       Missing Tracks, Tracks belonging to another owner, and unmatched stem IDs
 *       return 404 without applying any part of the patch.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackId
 *         required: true
 *         description: Track ID represented as a MongoDB ObjectId string.
 *         schema:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *           example: '507f1f77bcf86cd799439011'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateTrackRequest'
 *           examples:
 *             renameOnly:
 *               summary: Update only the title
 *               value:
 *                 title: Updated title
 *             renameStem:
 *               summary: Rename one existing mixer channel
 *               value:
 *                 stemNames:
 *                   - stemId: '507f1f77bcf86cd799439013'
 *                     name: Lead vocals
 *             clearOptionalMetadata:
 *               summary: Clear optional metadata and disable downloads
 *               value:
 *                 coverImageUrl: null
 *                 description: ''
 *                 tags: []
 *                 isDownloadable: false
 *     responses:
 *       '200':
 *         description: Track after applying the supplied changes.
 *         headers:
 *           Cache-Control:
 *             schema:
 *               type: string
 *               enum: [no-store]
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackResponse'
 *       '400':
 *         description: Invalid ID, JSON, update metadata, or unsupported fields.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               invalidId:
 *                 value:
 *                   message: trackId must be a valid MongoDB ObjectId.
 *               emptyUpdate:
 *                 value:
 *                   message: At least one Track field must be provided.
 *               invalidBpm:
 *                 value:
 *                   message: bpm must be a positive number.
 *               unsupportedFields:
 *                 value:
 *                   message: Request contains unsupported Track fields.
 *       '401':
 *         description: Missing, invalid, or expired credentials.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               missingCredentials:
 *                 value:
 *                   message: Authentication required.
 *               invalidToken:
 *                 value:
 *                   message: Invalid or expired access token.
 *       '404':
 *         description: Track does not exist or belongs to another owner.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Track not found
 *       '413':
 *         description: JSON request body exceeds the allowed size.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Request body exceeds the allowed size.
 *       '500':
 *         description: Database or authentication service error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               internalError:
 *                 value:
 *                   message: Internal server error.
 *               authenticationError:
 *                 value:
 *                   message: Unable to authenticate. Please try again later.
 */
router.patch('/:trackId', authenticate, updateTrack);

/**
 * @openapi
 * /api/tracks/{trackId}:
 *   delete:
 *     tags: [Tracks]
 *     summary: Delete an owned Track
 *     description: |
 *       Requires authentication. Only the Track owner can delete it,
 *       whether the Track is public or private.
 *
 *       Deletes the Track document and its embedded stem metadata.
 *       Cascades all related Likes from every account in the same transaction.
 *       Track and Like deletion commit together; failure rolls back both.
 *       Files stored in Cloudinary are not removed.
 *
 *       A successful response has no body.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackId
 *         required: true
 *         description: MongoDB ObjectId of the Track.
 *         schema:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *           example: '507f1f77bcf86cd799439011'
 *     responses:
 *       '204':
 *         description: Track deleted successfully. No response body.
 *         headers:
 *           Cache-Control:
 *             schema:
 *               type: string
 *               example: no-store
 *       '400':
 *         description: Invalid Track ID.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: trackId must be a valid MongoDB ObjectId.
 *       '401':
 *         description: Missing, invalid, or expired access token.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               missingToken:
 *                 value:
 *                   message: Authentication required.
 *               invalidToken:
 *                 value:
 *                   message: Invalid or expired access token.
 *       '404':
 *         description: Track does not exist or belongs to another user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Track not found
 *       '500':
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               message: Internal server error.
 */
router.delete('/:trackId', authenticate, deleteTrack);

/**
 * @openapi
 * components:
 *   schemas:
 *     TrackLikeResponse:
 *       type: object
 *       required:
 *         - data
 *       properties:
 *         data:
 *           type: object
 *           required:
 *             - trackId
 *             - isLiked
 *             - likesCount
 *           properties:
 *             trackId:
 *               type: string
 *               pattern: '^[a-fA-F0-9]{24}$'
 *               example: '507f1f77bcf86cd799439011'
 *             isLiked:
 *               type: boolean
 *               description: Whether the authenticated account likes this Track.
 *             likesCount:
 *               type: integer
 *               minimum: 0
 *               description: Total number of likes across all accounts.
 *   parameters:
 *     TrackLikeTrackId:
 *       name: trackId
 *       in: path
 *       required: true
 *       description: MongoDB ObjectId of the Track.
 *       schema:
 *         type: string
 *         pattern: '^[a-fA-F0-9]{24}$'
 *   responses:
 *     TrackLikeBadRequest:
 *       description: The Track ID is invalid.
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *           example:
 *             message: trackId must be a valid MongoDB ObjectId.
 *     TrackLikeUnauthorized:
 *       description: Authentication is missing, invalid, or expired.
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *           example:
 *             message: Authentication required.
 *     TrackLikeNotFound:
 *       description: The Track does not exist or is private and owned by another account.
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *           example:
 *             message: Track not found
 *     TrackLikeServerError:
 *       description: An internal error prevented the operation.
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ErrorResponse'
 *           example:
 *             message: Internal server error.
 *
 * /api/tracks/{trackId}/like:
 *   parameters:
 *     - $ref: '#/components/parameters/TrackLikeTrackId'
 *   get:
 *     tags:
 *       - Tracks
 *     summary: Get the current account's Like state
 *     description: |
 *       Requires authentication. Available for public Tracks and private
 *       Tracks owned by the authenticated account.
 *       Returns the account's Like state and the total likes count
 *       from one transaction snapshot.
 *       Responses use Cache-Control no-store.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: The current Like state.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackLikeResponse'
 *             example:
 *               data:
 *                 trackId: '507f1f77bcf86cd799439011'
 *                 isLiked: false
 *                 likesCount: 2
 *       '400':
 *         $ref: '#/components/responses/TrackLikeBadRequest'
 *       '401':
 *         $ref: '#/components/responses/TrackLikeUnauthorized'
 *       '404':
 *         $ref: '#/components/responses/TrackLikeNotFound'
 *       '500':
 *         $ref: '#/components/responses/TrackLikeServerError'
 *   put:
 *     tags:
 *       - Tracks
 *     summary: Like a Track
 *     description: |
 *       Requires authentication. Available for public Tracks and private
 *       Tracks owned by the authenticated account.
 *       No request body is required.
 *       Repeated requests from the same account do not add more likes.
 *       The Like record and total count are updated in one transaction.
 *       Responses use Cache-Control no-store.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: The account likes the Track, including when it already did.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackLikeResponse'
 *             example:
 *               data:
 *                 trackId: '507f1f77bcf86cd799439011'
 *                 isLiked: true
 *                 likesCount: 3
 *       '400':
 *         $ref: '#/components/responses/TrackLikeBadRequest'
 *       '401':
 *         $ref: '#/components/responses/TrackLikeUnauthorized'
 *       '404':
 *         $ref: '#/components/responses/TrackLikeNotFound'
 *       '500':
 *         $ref: '#/components/responses/TrackLikeServerError'
 *   delete:
 *     tags:
 *       - Tracks
 *     summary: Unlike a Track
 *     description: |
 *       Requires authentication. Available for public Tracks and private
 *       Tracks owned by the authenticated account.
 *       No request body is required.
 *       Removes only the authenticated account's Like.
 *       Repeated requests do not decrease the count again.
 *       The Like record and total count are updated in one transaction.
 *       Returns HTTP 200 with the resulting Like state.
 *       Responses use Cache-Control no-store.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: The account does not like the Track, including when it already did not.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TrackLikeResponse'
 *             example:
 *               data:
 *                 trackId: '507f1f77bcf86cd799439011'
 *                 isLiked: false
 *                 likesCount: 2
 *       '400':
 *         $ref: '#/components/responses/TrackLikeBadRequest'
 *       '401':
 *         $ref: '#/components/responses/TrackLikeUnauthorized'
 *       '404':
 *         $ref: '#/components/responses/TrackLikeNotFound'
 *       '500':
 *         $ref: '#/components/responses/TrackLikeServerError'
 */
router.get('/:trackId/like', authenticate, getTrackLike);
router.put('/:trackId/like', authenticate, likeTrack);
router.delete('/:trackId/like', authenticate, unlikeTrack);

/**
 * @openapi
 * /api/tracks/{trackId}/stems/{stemId}/download:
 *   get:
 *     tags: [Tracks]
 *     summary: Get a short-lived link to download one original stem
 *     description: |
 *       Requires authentication, Track visibility (public or own private) and
 *       isDownloadable=true, including for the owner. No query parameters.
 *       Returns JSON, not file bytes or a redirect. Open downloadUrl separately
 *       without an API Bearer token. The signed Cloudinary attachment link expires
 *       after five minutes; no transcoding, ZIP or mix export is requested.
 *       Only original URLs produced by this application's Cloudinary upload
 *       namespace are supported. Arbitrary/legacy external URLs return 422.
 *       Cache-Control is no-store. Previously issued links remain usable until
 *       expiry even after permission changes or DELETE. Public playback URLs
 *       remain accessible: this is an application gate, not copy protection.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: trackId
 *         required: true
 *         schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' }
 *       - in: path
 *         name: stemId
 *         required: true
 *         schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' }
 *     responses:
 *       '200':
 *         description: Authorized original-stem download descriptor.
 *         headers:
 *           Cache-Control:
 *             schema: { type: string, enum: [no-store] }
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data:
 *                   type: object
 *                   required: [trackId, stemId, downloadUrl, expiresAt]
 *                   properties:
 *                     trackId: { type: string }
 *                     stemId: { type: string }
 *                     downloadUrl:
 *                       type: string
 *                       format: uri
 *                       description: Sensitive short-lived signed link; do not log or persist.
 *                     expiresAt: { type: string, format: date-time }
 *       '400':
 *         description: Invalid Track/stem ID or unexpected query parameters.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       '401':
 *         description: Missing, invalid, expired token or missing account.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       '403':
 *         description: Downloads disabled for a visible Track, including its owner.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       '404':
 *         description: Track missing/inaccessible, or stem absent from the accessible Track.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       '422':
 *         description: Stored audio URL is not a supported original upload in the configured cloud.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 *       '500':
 *         description: Internal authentication, database or signing failure (no internal details).
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ErrorResponse' }
 */
router.get('/:trackId/stems/:stemId/download', authenticate, getStemDownload);

const commentRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  identifier: 'track-comment',
  keyGenerator: (req) => String(req.user._id),
  handler: (_req, res) => res.status(429).json({ message: 'Too many comments. Try again in a minute.' }),
});

/**
 * @openapi
 * components:
 *   schemas:
 *     TrackComment:
 *       type: object
 *       required: [id, author, body, atSeconds, createdAt]
 *       properties:
 *         id: { type: string }
 *         author:
 *           type: object
 *           required: [id, username, displayName, avatarUrl]
 *           properties:
 *             id: { type: string }
 *             username: { type: string }
 *             displayName: { type: string, description: Current profile name with username or historical author-name fallback. }
 *             avatarUrl: { type: string, nullable: true }
 *         body: { type: string }
 *         atSeconds: { type: integer, nullable: true }
 *         createdAt: { type: string, format: date-time }
 * /api/tracks/{trackId}/comments:
 *   parameters:
 *     - { in: path, name: trackId, required: true, schema: { type: string } }
 *   get:
 *     tags: [Tracks]
 *     summary: Read a public Track's comments
 *     parameters:
 *       - in: query
 *         name: before
 *         description: The nextCursor from the previous response.
 *         schema: { type: string }
 *     responses:
 *       '200':
 *         description: Up to 20 comments with id, author, body, atSeconds and createdAt, plus a nullable nextCursor. Author includes id, username, current displayName and current avatarUrl (null for an unset avatar or missing User). Only public author fields are returned.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/TrackComment' }
 *                 nextCursor: { type: string, nullable: true }
 *       '400': { description: Invalid Track ID or cursor. }
 *       '404': { description: Track is missing or private. }
 *   post:
 *     tags: [Tracks]
 *     summary: Post a comment or one-level reply with an optional playback time
 *     description: Optional replyTo is an ObjectId of an original comment on the same public Track. A missing/deleted parent returns 409; nested replies return 400. requestId replay also checks replyTo. Replies quote the current parent; deleted parents never expose their former body.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [body, requestId]
 *             properties:
 *               body: { type: string, minLength: 1, maxLength: 500 }
 *               atSeconds: { type: integer, minimum: 0, nullable: true }
 *               replyTo: { type: string, nullable: true, description: Optional ID of an original comment on this public Track. }
 *               requestId: { type: string, format: uuid, description: Reuse the same UUID when retrying this post. }
 *     responses:
 *       '200':
 *         description: Existing comment replayed with the author's current avatar.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/TrackComment' }
 *       '201':
 *         description: Comment posted with public author details.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/TrackComment' }
 *       '400': { description: Invalid Track ID, comment or timestamp. }
 *       '401': { description: Authentication required. }
 *       '404': { description: Track is missing or private. }
 *       '409': { description: Request ID was already used with different comment content. }
 *       '429': { description: Comment rate limit reached. }
 * /api/tracks/{trackId}/comments/{commentId}:
 *   delete:
 *     tags: [Tracks]
 *     summary: Delete a comment as its author
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: trackId, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     responses:
 *       '204': { description: Comment deleted. }
 *       '400': { description: Invalid Track or comment ID. }
 *       '401': { description: Authentication required. }
 *       '404': { description: Public Track or own comment not found. }
 */
router.get('/:trackId/comments', optionalAuthenticate, listComments);
router.get('/:trackId/comments/:commentId/reactions', optionalAuthenticate, getReactions);
const reactionRateLimit=rateLimit({windowMs:60000,limit:60,standardHeaders:'draft-8',legacyHeaders:false,identifier:'comment-reaction',keyGenerator:req=>String(req.user._id),message:{message:'Too many reaction changes. Try again shortly.'}});
router.put('/:trackId/comments/:commentId/reactions', authenticate, reactionRateLimit, reactToComment);
router.post('/:trackId/comments', authenticate, commentRateLimit, createComment);
router.delete('/:trackId/comments/:commentId', authenticate, deleteComment);

module.exports = router;
