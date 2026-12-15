const router=require('express').Router();
const {rateLimit}=require('express-rate-limit');
const authenticate=require('../middlewares/auth.middleware');
const optionalAuth=require('../middlewares/optional-auth.middleware');
const c=require('../controllers/follow.controller');
const writes=rateLimit({windowMs:60000,limit:60,standardHeaders:'draft-8',legacyHeaders:false,
  keyGenerator:req=>String(req.user._id),message:{message:'Too many follow changes. Try again shortly.'}});
const noStore=(_req,res,next)=>{res.set('Cache-Control','no-store');next();};
router.get('/tracks/following',noStore,authenticate,c.feed);
router.get('/users/:userId/social',noStore,optionalAuth,c.social);
router.get('/users/:userId/followers',noStore,optionalAuth,c.people);
router.get('/users/:userId/following',noStore,optionalAuth,c.people);
router.put('/users/:userId/follow',noStore,authenticate,writes,c.change);
router.delete('/users/:userId/follow',noStore,authenticate,writes,c.change);
module.exports=router;

/**
 * @openapi
 * {
 *   "paths": {
 *     "/api/users/{userId}/social": {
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
 *       "get": {
 *         "tags": [
 *           "Profiles"
 *         ],
 *         "summary": "Read public follower/following counts and viewer membership",
 *         "parameters": [],
 *         "responses": {
 *           "200": {
 *             "description": "Public data with no-store. Lists use {data,pagination}; social uses {data:{followers,following,isFollowing}}."
 *           },
 *           "400": {
 *             "description": "Invalid ID or unsupported/invalid pagination"
 *           },
 *           "404": {
 *             "description": "Profile not found"
 *           }
 *         }
 *       }
 *     },
 *     "/api/users/{userId}/followers": {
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
 *       "get": {
 *         "tags": [
 *           "Profiles"
 *         ],
 *         "summary": "List followers using public profile fields only",
 *         "parameters": [
 *           {
 *             "in": "query",
 *             "name": "page",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "default": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "limit",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100,
 *               "default": 12
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Public data with no-store. Lists use {data,pagination}; social uses {data:{followers,following,isFollowing}}."
 *           },
 *           "400": {
 *             "description": "Invalid ID or unsupported/invalid pagination"
 *           },
 *           "404": {
 *             "description": "Profile not found"
 *           }
 *         }
 *       }
 *     },
 *     "/api/users/{userId}/following": {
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
 *       "get": {
 *         "tags": [
 *           "Profiles"
 *         ],
 *         "summary": "List followed creators using public profile fields only",
 *         "parameters": [
 *           {
 *             "in": "query",
 *             "name": "page",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "default": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "limit",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100,
 *               "default": 12
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Public data with no-store. Lists use {data,pagination}; social uses {data:{followers,following,isFollowing}}."
 *           },
 *           "400": {
 *             "description": "Invalid ID or unsupported/invalid pagination"
 *           },
 *           "404": {
 *             "description": "Profile not found"
 *           }
 *         }
 *       }
 *     },
 *     "/api/users/{userId}/follow": {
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
 *       "put": {
 *         "tags": [
 *           "Profiles"
 *         ],
 *         "summary": "Follow a creator",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "description": "Idempotent membership change. No request body or query. Self-follow is forbidden. Following never grants private Track access.",
 *         "responses": {
 *           "200": {
 *             "description": "{data:{followers,following,isFollowing}}"
 *           },
 *           "400": {
 *             "description": "Invalid input or self-follow"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "404": {
 *             "description": "Profile not found"
 *           },
 *           "429": {
 *             "description": "Rate limited"
 *           }
 *         }
 *       },
 *       "delete": {
 *         "tags": [
 *           "Profiles"
 *         ],
 *         "summary": "Unfollow a creator",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "description": "Idempotent membership change. No request body or query. Self-follow is forbidden. Following never grants private Track access.",
 *         "responses": {
 *           "200": {
 *             "description": "{data:{followers,following,isFollowing}}"
 *           },
 *           "400": {
 *             "description": "Invalid input or self-follow"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "404": {
 *             "description": "Profile not found"
 *           },
 *           "429": {
 *             "description": "Rate limited"
 *           }
 *         }
 *       }
 *     },
 *     "/api/tracks/following": {
 *       "get": {
 *         "tags": [
 *           "Tracks"
 *         ],
 *         "summary": "Read public Tracks by followed creators",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "in": "query",
 *             "name": "page",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "default": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "limit",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100,
 *               "default": 12
 *             }
 *           }
 *         ],
 *         "description": "Only page/limit are accepted. Newest then _id descending. Data and total share the public-only filter. Response context includes artist/likedByMe; no-store.",
 *         "responses": {
 *           "200": {
 *             "description": "{data,pagination}"
 *           },
 *           "400": {
 *             "description": "Invalid query"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           }
 *         }
 *       }
 *     },
 *     "/api/tracks/{trackId}/comments/{commentId}/reactions": {
 *       "parameters": [
 *         {
 *           "in": "path",
 *           "name": "trackId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         },
 *         {
 *           "in": "path",
 *           "name": "commentId",
 *           "required": true,
 *           "schema": {
 *             "type": "string",
 *             "pattern": "^[a-fA-F0-9]{24}$"
 *           }
 *         }
 *       ],
 *       "get": {
 *         "tags": [
 *           "Tracks"
 *         ],
 *         "summary": "Read public comment reaction counts and current viewer selection",
 *         "responses": {
 *           "200": {
 *             "description": "{data:{counts,mine}}; mine is null for guests"
 *           },
 *           "404": {
 *             "description": "Public Track/comment not found"
 *           }
 *         }
 *       },
 *       "put": {
 *         "tags": [
 *           "Tracks"
 *         ],
 *         "summary": "Set or remove your single reaction",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "additionalProperties": false,
 *                 "required": [
 *                   "reaction"
 *                 ],
 *                 "properties": {
 *                   "reaction": {
 *                     "type": "string",
 *                     "nullable": true,
 *                     "enum": [
 *                       "heart",
 *                       "fire",
 *                       "clap",
 *                       "surprise",
 *                       null
 *                     ]
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "responses": {
 *           "200": {
 *             "description": "{data:{counts,mine}} after transaction commit"
 *           },
 *           "400": {
 *             "description": "Invalid reaction"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "404": {
 *             "description": "Public Track/comment not found"
 *           },
 *           "429": {
 *             "description": "Rate limited"
 *           }
 *         }
 *       }
 *     }
 *   },
 *   "components": {
 *     "schemas": {
 *       "TrackComment": {
 *         "properties": {
 *           "reactions": {
 *             "type": "object",
 *             "properties": {
 *               "counts": {
 *                 "type": "object",
 *                 "additionalProperties": {
 *                   "type": "integer",
 *                   "minimum": 0
 *                 }
 *               },
 *               "mine": {
 *                 "type": "string",
 *                 "nullable": true
 *               }
 *             }
 *           },
 *           "replyTo": {
 *             "type": "object",
 *             "description": "Optional one-level parent quote with id, authorName and body; a deleted parent returns only id and deleted=true."
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
