const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const auth = require('../middlewares/auth.middleware');
const optionalAuth = require('../middlewares/optional-auth.middleware');
const controller = require('../controllers/profile.controller');
const writes = rateLimit({ windowMs: 60000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
  keyGenerator: req => String(req.user._id), message: { message: 'Too many profile changes. Try again shortly.' } });
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.patch('/me', auth, writes, controller.update);
router.get('/:userId/tracks', optionalAuth, controller.tracks);
router.get('/:userId', optionalAuth, controller.get);
module.exports = router;

/**
 * @openapi
 * {
 *   "components": {
 *     "schemas": {
 *       "PublicProfile": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "required": [
 *           "_id",
 *           "username",
 *           "displayName",
 *           "bio",
 *           "avatarUrl",
 *           "createdAt",
 *           "isOwner"
 *         ],
 *         "properties": {
 *           "_id": {
 *             "type": "string",
 *             "pattern": "^[a-f0-9]{24}$"
 *           },
 *           "username": {
 *             "type": "string",
 *             "description": "Sign-in identity is not editable here."
 *           },
 *           "displayName": {
 *             "type": "string",
 *             "maxLength": 80
 *           },
 *           "bio": {
 *             "type": "string",
 *             "maxLength": 280
 *           },
 *           "avatarUrl": {
 *             "type": "string",
 *             "nullable": true,
 *             "format": "uri"
 *           },
 *           "createdAt": {
 *             "type": "string",
 *             "format": "date-time"
 *           },
 *           "isOwner": {
 *             "type": "boolean"
 *           },
 *           "revision": {
 *             "type": "integer",
 *             "minimum": 0,
 *             "description": "Returned only to the owner; legacy profiles start at zero."
 *           }
 *         }
 *       }
 *     }
 *   },
 *   "/api/users/{userId}": {
 *     "get": {
 *       "tags": [
 *         "Profiles"
 *       ],
 *       "summary": "Read a public creator profile",
 *       "description": "Optional Bearer authentication; invalid provided token is 401. Only the current owner receives revision/isOwner=true. No query parameters.",
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "userId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         }
 *       ],
 *       "responses": {
 *         "200": {
 *           "description": "Profile public allowlist; no-store. No email, roles, authentication methods or private account fields.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "properties": {
 *                   "data": {
 *                     "$ref": "#/components/schemas/PublicProfile"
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
 *           "description": "Provided token rejected.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "404": {
 *           "description": "Profile not found.",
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
 *   "/api/users/{userId}/tracks": {
 *     "get": {
 *       "tags": [
 *         "Profiles"
 *       ],
 *       "summary": "Read a creator's visible Tracks",
 *       "description": "Only page/limit. Owner sees own public/private Tracks; guests/other accounts see public only. Visibility/artist filter is shared by data and total before pagination. Newest createdAt then _id. Track artist/likedByMe response context and no-store preserved.",
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "userId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         },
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
 *           "description": "Existing {data, pagination} Track response; private rows/counts are not exposed outside owner scope."
 *         },
 *         "400": {
 *           "description": "Unsupported/repeated/operator/invalid pagination query.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "401": {
 *           "description": "Provided token rejected.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "404": {
 *           "description": "Profile not found.",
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
 *   "/api/users/me": {
 *     "patch": {
 *       "tags": [
 *         "Profiles"
 *       ],
 *       "security": [
 *         {
 *           "bearerAuth": []
 *         }
 *       ],
 *       "summary": "Update only the current account's public profile",
 *       "description": "Strict allowlist; no query. Username, role, email, Google/password/session fields cannot be changed. Empty name resets display to username; empty/null avatar resets to initial. No image upload/proxy. Atomic revision check prevents stale overwrites; no new indexes required.",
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
 *                   "minimum": 0
 *                 },
 *                 "displayName": {
 *                   "type": "string",
 *                   "maxLength": 80
 *                 },
 *                 "bio": {
 *                   "type": "string",
 *                   "maxLength": 280
 *                 },
 *                 "avatarUrl": {
 *                   "type": "string",
 *                   "format": "uri",
 *                   "nullable": true,
 *                   "maxLength": 2048,
 *                   "description": "Credential-free HTTPS image URL, empty or null."
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "responses": {
 *         "200": {
 *           "description": "Profile public allowlist; no-store. No email, roles, authentication methods or private account fields.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "properties": {
 *                   "data": {
 *                     "$ref": "#/components/schemas/PublicProfile"
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "400": {
 *           "description": "Invalid body; include at least one profile field.",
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
 *         "409": {
 *           "description": "Stale profile revision. Reload before editing.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "429": {
 *           "description": "At most 30 changes/minute/account on this instance.",
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/ErrorResponse"
 *               }
 *             }
 *           }
 *         },
 *         "500": {
 *           "description": "Unexpected failure; read current profile before retrying an uncertain update.",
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
