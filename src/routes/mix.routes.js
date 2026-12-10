const router = require('express').Router();
const authenticate = require('../middlewares/auth.middleware');
const controller = require('../controllers/saved-mix.controller');
const { rateLimit } = require('express-rate-limit');
const writes = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
  keyGenerator: req => String(req.user._id), message: { message: 'Too many mix changes. Try again shortly.' } });
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use(authenticate);
router.get('/mine', controller.list);
router.post('/', writes, controller.create);
router.get('/:mixId', controller.get);
router.patch('/:mixId', writes, controller.update);
router.delete('/:mixId', writes, controller.remove);
module.exports = router;

/**
 * @openapi
 * {
 *   "components": {
 *     "schemas": {
 *       "SavedMixSnapshot": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "required": [
 *           "version",
 *           "masterVolume",
 *           "stems",
 *           "loop"
 *         ],
 *         "properties": {
 *           "version": {
 *             "type": "integer",
 *             "enum": [
 *               1
 *             ]
 *           },
 *           "masterVolume": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 1
 *           },
 *           "stems": {
 *             "type": "array",
 *             "minItems": 1,
 *             "maxItems": 4,
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "stemId",
 *                 "volume",
 *                 "muted",
 *                 "solo"
 *               ],
 *               "properties": {
 *                 "stemId": {
 *                   "type": "string",
 *                   "pattern": "^[a-fA-F0-9]{24}$"
 *                 },
 *                 "volume": {
 *                   "type": "number",
 *                   "minimum": 0,
 *                   "maximum": 1
 *                 },
 *                 "muted": {
 *                   "type": "boolean"
 *                 },
 *                 "solo": {
 *                   "type": "boolean"
 *                 }
 *               }
 *             }
 *           },
 *           "loop": {
 *             "type": "object",
 *             "additionalProperties": false,
 *             "required": [
 *               "start",
 *               "end",
 *               "enabled"
 *             ],
 *             "properties": {
 *               "start": {
 *                 "type": "number",
 *                 "nullable": true,
 *                 "minimum": 0
 *               },
 *               "end": {
 *                 "type": "number",
 *                 "nullable": true,
 *                 "minimum": 0
 *               },
 *               "enabled": {
 *                 "type": "boolean"
 *               }
 *             },
 *             "description": "Null/null/false, start/null/false, or 0 <= start < end <= source duration (+0.05 s tolerance). Enabled requires both markers."
 *           }
 *         }
 *       },
 *       "SavedMix": {
 *         "type": "object",
 *         "required": [
 *           "_id",
 *           "trackId",
 *           "title",
 *           "snapshot",
 *           "revision",
 *           "source",
 *           "createdAt",
 *           "updatedAt"
 *         ],
 *         "properties": {
 *           "_id": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           },
 *           "trackId": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           },
 *           "title": {
 *             "type": "string",
 *             "minLength": 1,
 *             "maxLength": 100,
 *             "description": "Trimmed, nonblank; U+0000 is rejected."
 *           },
 *           "snapshot": {
 *             "$ref": "#/components/schemas/SavedMixSnapshot"
 *           },
 *           "revision": {
 *             "type": "integer",
 *             "minimum": 1
 *           },
 *           "createdAt": {
 *             "type": "string",
 *             "format": "date-time"
 *           },
 *           "updatedAt": {
 *             "type": "string",
 *             "format": "date-time"
 *           },
 *           "source": {
 *             "type": "object",
 *             "description": "Current accessible Track summary: available,title,coverImageUrl,artist(_id,username,avatarUrl),reason. No audio URLs. Inaccessible/deleted source returns only available:false and reason:UNAVAILABLE. STEMS_CHANGED disables reopening while retaining currently accessible metadata.",
 *             "properties": {
 *               "available": {
 *                 "type": "boolean"
 *               },
 *               "reason": {
 *                 "type": "string",
 *                 "nullable": true,
 *                 "enum": [
 *                   null,
 *                   "UNAVAILABLE",
 *                   "STEMS_CHANGED"
 *                 ]
 *               },
 *               "title": {
 *                 "type": "string"
 *               },
 *               "coverImageUrl": {
 *                 "type": "string",
 *                 "nullable": true
 *               },
 *               "artist": {
 *                 "type": "object",
 *                 "nullable": true
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   },
 *   "/api/mixes": {
 *     "post": {
 *       "tags": [
 *         "Saved Mixes"
 *       ],
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "summary": "Save private mixer settings",
 *       "description": "UUID v4 requestId is scoped to the signed-in account. Same canonical Track/title/settings and requestId returns the same current saved mix (200), not an immutable receipt. Different payload is 409. Track/source access and all stem IDs are checked inside the write transaction. No audio upload or export. Deleted request tombstones refuse recreation with 410 for at least 24 hours; TTL removal is asynchronous.",
 *       "requestBody": {
 *         "required": true,
 *         "content": {
 *           "application/json": {
 *             "schema": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "title",
 *                 "trackId",
 *                 "snapshot",
 *                 "requestId"
 *               ],
 *               "properties": {
 *                 "title": {
 *                   "type": "string",
 *                   "minLength": 1,
 *                   "maxLength": 100,
 *                   "description": "Trimmed, nonblank; U+0000 is rejected."
 *                 },
 *                 "trackId": {
 *                   "type": "string",
 *                   "pattern": "^[a-fA-F0-9]{24}$"
 *                 },
 *                 "snapshot": {
 *                   "$ref": "#/components/schemas/SavedMixSnapshot"
 *                 },
 *                 "requestId": {
 *                   "type": "string",
 *                   "format": "uuid",
 *                   "description": "UUID v4, case-normalized."
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "responses": {
 *         "200": {
 *           "description": "Private saved mix; Cache-Control: no-store.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "required": [
 *                   "data"
 *                 ],
 *                 "properties": {
 *                   "data": {
 *                     "$ref": "#/components/schemas/SavedMix"
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "headers": {
 *             "Idempotency-Replayed": {
 *               "schema": {
 *                 "type": "string",
 *                 "enum": [
 *                   "true"
 *                 ]
 *               }
 *             }
 *           }
 *         },
 *         "201": {
 *           "description": "Private saved mix; Cache-Control: no-store.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "required": [
 *                   "data"
 *                 ],
 *                 "properties": {
 *                   "data": {
 *                     "$ref": "#/components/schemas/SavedMix"
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "headers": {
 *             "Idempotency-Replayed": {
 *               "schema": {
 *                 "type": "string",
 *                 "enum": [
 *                   "false"
 *                 ]
 *               }
 *             }
 *           }
 *         },
 *         "400": {
 *           "description": "Invalid body/query; no saved mix is created.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "401": {
 *           "description": "Authentication required.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "404": {
 *           "description": "Source not found or not accessible.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "409": {
 *           "description": "Payload conflict or source stems changed.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "410": {
 *           "description": "The original saved mix was deleted; check My Mixes.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "429": {
 *           "description": "30 writes/minute per account on this instance.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "500": {
 *           "description": "Unexpected failure; result may be unknown. Retry only the exact original requestId/body or check My Mixes.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   },
 *   "/api/mixes/mine": {
 *     "get": {
 *       "tags": [
 *         "Saved Mixes"
 *       ],
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "summary": "List the current account's private saved mixes",
 *       "description": "Only page and limit. Newest createdAt then _id descending; deleted entries excluded before pagination/count. Source metadata is checked against current visibility on every read; unavailable saved mixes remain only in their owner's list.",
 *       "parameters": [
 *         {
 *           "in": "query",
 *           "name": "page",
 *           "schema": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 1000000,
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
 *         }
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Owner-scoped data and pagination; no-store.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "properties": {
 *                   "data": {
 *                     "type": "array",
 *                     "items": {
 *                       "$ref": "#/components/schemas/SavedMix"
 *                     }
 *                   },
 *                   "pagination": {
 *                     "type": "object",
 *                     "properties": {
 *                       "page": {
 *                         "type": "integer"
 *                       },
 *                       "limit": {
 *                         "type": "integer"
 *                       },
 *                       "total": {
 *                         "type": "integer"
 *                       },
 *                       "totalPages": {
 *                         "type": "integer"
 *                       }
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "400": {
 *           "description": "Unsupported, repeated, noninteger or object query.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "401": {
 *           "description": "Authentication required.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   },
 *   "/api/mixes/{mixId}": {
 *     "get": {
 *       "tags": [
 *         "Saved Mixes"
 *       ],
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "summary": "Read an owner-only saved mix",
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "mixId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         }
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Private saved mix; Cache-Control: no-store.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "required": [
 *                   "data"
 *                 ],
 *                 "properties": {
 *                   "data": {
 *                     "$ref": "#/components/schemas/SavedMix"
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "400": {
 *           "description": "Invalid ID or query.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "401": {
 *           "description": "Authentication required.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "404": {
 *           "description": "Saved mix not found or foreign owner.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "patch": {
 *       "tags": [
 *         "Saved Mixes"
 *       ],
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "summary": "Rename or replace saved settings with revision protection",
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "mixId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         }
 *       ],
 *       "description": "Only title, snapshot, revision. At least title or snapshot is required. Revision must match; updates increment revision. Title-only rename is allowed even if source is unavailable. Snapshot changes recheck source access and stem IDs. Successful mutations commit before responding.",
 *       "requestBody": {
 *         "required": true,
 *         "content": {
 *           "application/json": {
 *             "schema": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "revision"
 *               ],
 *               "properties": {
 *                 "title": {
 *                   "type": "string",
 *                   "minLength": 1,
 *                   "maxLength": 100,
 *                   "description": "Trimmed, nonblank; U+0000 is rejected."
 *                 },
 *                 "snapshot": {
 *                   "$ref": "#/components/schemas/SavedMixSnapshot"
 *                 },
 *                 "revision": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "responses": {
 *         "200": {
 *           "description": "Private saved mix; Cache-Control: no-store.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "required": [
 *                   "data"
 *                 ],
 *                 "properties": {
 *                   "data": {
 *                     "$ref": "#/components/schemas/SavedMix"
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "400": {
 *           "description": "Invalid input.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "401": {
 *           "description": "Authentication required.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "404": {
 *           "description": "Saved mix/source unavailable or foreign owner.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "409": {
 *           "description": "Stale revision or source stem mismatch.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "429": {
 *           "description": "Write rate limit.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "500": {
 *           "description": "Unexpected failure; reconcile with GET before retrying a revision.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "delete": {
 *       "tags": [
 *         "Saved Mixes"
 *       ],
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "summary": "Delete own saved mix without touching Track/audio",
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "mixId",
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
 *                 "revision"
 *               ],
 *               "properties": {
 *                 "revision": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "description": "Erases title/snapshot; excludes the mix from owner reads. Retains only identifiers, request hash and deletion timestamps for a 24-hour deduplication tombstone; TTL cleanup can be delayed. Track/audio/Like untouched.",
 *       "responses": {
 *         "204": {
 *           "description": "Deleted; empty body, no-store."
 *         },
 *         "400": {
 *           "description": "Invalid input.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "401": {
 *           "description": "Authentication required.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "404": {
 *           "description": "Not found or foreign owner.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "409": {
 *           "description": "Stale revision.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "429": {
 *           "description": "Write rate limit.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
