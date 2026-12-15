# Community API handoff

December 15, 2026. Scope: Follow/Following feed, public comment reactions and one-level replies. Backend base: `0092dee0db790d715a91d09090ae9029e3ce1d75`. This records implementation behavior; it does not approve the overall Draft Track/Stem/realtime contract.

## Follow

- `GET /api/users/:userId/social`: `{data:{followers,following,isFollowing}}`. Public; guest membership is false.
- `PUT` / `DELETE /api/users/:userId/follow`: authenticated, no payload or query, idempotent. Self-follow returns 400. Missing profile returns 404. Rate limit: 60 changes/account/minute. Response is the same summary.
- `GET /api/users/:userId/followers` and `/following`: public `{data,pagination}`, only page/limit (defaults 1/12; max limit 100). Public allowlist: `_id,username,displayName,avatarUrl`.
- `GET /api/tracks/following`: authenticated page/limit. Only public Tracks by followed creators, newest then `_id` descending, shared data/total filter with a single aggregate facet. Response includes existing artist/likedByMe context.
- Follow grants no private permissions. Deterministic membership `_id=followerId:followingId` prevents duplicate edges across concurrent processes. No manual index migration is needed: uniqueness uses MongoDB's built-in `_id` index. No shared index is dropped or synchronized. Counts/reverse lists may scan the small membership collection; secondary-index provisioning and scale measurements remain separate work.

## Comments

Existing create payload gains optional `replyTo` (original comment ObjectId on the same public Track). Nested replies return 400, absent/deleted parent returns 409. Existing requestId replay compares trimmed body, timestamp and normalized parent ID. Parent deletion does not delete replies; reads return `{id,deleted:true}` instead of exposing deleted quote text.

Comment responses add `reactions:{counts,mine}` and an optional `replyTo:{id,authorName,body}`. Current names/avatars and quoted parents are resolved in batches. No reactor IDs are exposed.

- `GET /api/tracks/:trackId/comments/:commentId/reactions`: public; optional auth, guest mine=null.
- `PUT` on the same path: authenticated `{reaction:"heart"|"fire"|"clap"|"surprise"|null}`. Exactly one choice per account/comment; null removes it. Repeating a set/remove is idempotent. Reaction changes have a separate limit of 60/account/minute; posting retains its existing 10/account/minute quota. Unsupported fields/operators are rejected.

Reaction membership is an embedded Map on the comment, so Track DELETE's existing transactional comment cascade also removes reactions. Reply/reaction writes use the existing sequential public-Track transaction fence. Track visibility/DELETE conflicts are retried by the driver; failed transactions do not partially update the Track or comment. All successful mutations respond only after commit. Private Tracks have no comment/reaction API, including for their owner. All new responses use no-store.

## Evidence

- Final backend `npm.cmd run test:ci`: 974 tests passed, including 16 new HTTP/DB-mock tests. Existing suites were retained; Mongo probes are not added to that count.
- Separate real MongoDB 8.0.34 / MongoMemoryReplSet 11.3.0 / WiredTiger loopback proof: 11 groups passed, including 8 simultaneous same-edge writes, two independent reaction sessions, public-only 25+3 Track pagination, replay, parent deletion redaction and transactional rollback. Single-node topology only.
- HTTP listener closed, owned isolated database dropped after ownership checks, Mongoose disconnected and replica stopped. No Atlas/Cloudinary or existing user/Track/assets were accessed by the probe.

Reproduce the isolated proof (optional tooling, not app dependencies):

```powershell
npm.cmd ci
npm.cmd ci --prefix scripts/verification/track-idempotency --ignore-scripts
node scripts/verification/community.cjs
```

The proof reuses the official MongoDB 8.0.34 binary cache or downloads that pinned binary from fastdl.mongodb.org with MD5 checking. Never substitute a shared MONGO_URI. Raw reports are local-only.

Deploy backend before frontend. Verify health, public social counts/people, guest rejection on Following, and updated Swagger before publishing frontend. No index CLI, env/CORS change or Cloudinary operation is required. Authenticated UI smoke after release remains distinct from the isolated proof. No Render Live revision is claimed solely from a GitHub merge.

A combined local Chrome + real-MongoDB check additionally verified compact profile cards, icon-only reaction persistence without per-row GETs, reply quotes, retained mixer playback and logout cleanup. This re-ran the 11 DB groups and added four UI groups; those 15 groups are a separate integration run, not 15 additional automated tests.
