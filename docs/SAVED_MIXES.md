# Saved Mixes — private MVP

Status: implemented and verified locally on December 10, 2026. Not deployed or accepted on Render/Vercel. The overall Track/Stem contract remains Draft.

## User flow

Sign in, open an accessible Track, wait for all stems to decode, adjust master/channel
volume, mute, solo and optional A–B loop, then choose **Save mix** and a name.
**My mixes** in the account header lists the account's saved configurations, 12 per
page. Open a mix to load the current source audio with those settings, paused at
zero or loop A. Playback position and playing state are not saved.

A loaded or newly saved mix can be updated, or saved as another mix by unchecking
"Update this saved mix". Rename and Delete are also available in My mixes.
Deletion affects only the saved configuration; source Track, Likes, comments and
audio assets are unchanged. Existing Share this mix and Continue listening retain
their separate behavior. Saved Mixes are private; no public publishing, audio
export, remix provenance, feed or collaboration is included.

## HTTP contract

All endpoints require the current Bearer session and return Cache-Control: no-store.
Owner ID always comes from authentication. Foreign or deleted Mix IDs return 404.

| Method and route | Input | Result |
| --- | --- | --- |
| GET /api/mixes/mine | page=1, limit=12 (max 100) only | {data, pagination}; newest createdAt then _id descending |
| POST /api/mixes | title, trackId, requestId, snapshot | 201 new; 200 deduplicated retry; {data} |
| GET /api/mixes/:mixId | No query/body | {data} |
| PATCH /api/mixes/:mixId | revision; title and/or snapshot | {data}, revision incremented |
| DELETE /api/mixes/:mixId | {revision} JSON body | 204, empty body |

Title: trimmed, nonblank, at most 100 characters, no U+0000.
Track and stem IDs: 24 hexadecimal characters.
requestId: UUID v4, normalized to lowercase, scoped to the account.
Unknown fields, query operators/repeated parameters, public flags, audio URLs and
client-selected owners are rejected. There is a per-instance write limit of
30 requests/minute/account (including retries and invalid writes).

Snapshot example (replace IDs with all actual stem IDs of the source Track):

~~~json
{
  "version": 1,
  "masterVolume": 0.65,
  "stems": [
    {
      "stemId": "507f1f77bcf86cd799439011",
      "volume": 0.2,
      "muted": true,
      "solo": false
    }
  ],
  "loop": {"start": 3, "end": 9, "enabled": true}
}
~~~

There must be 1–4 unique stems, exactly matching the source. Volume is a finite
number from 0 through 1. Mute and solo remain independent booleans. Loop supports
null/null/false, start/null/false, or start < end; enabled requires both markers.
Markers must lie within the longest stem, allowing 0.05 s end rounding. Version 1
hashing uses the trimmed title, lowercase Track/stem IDs, ID-sorted channel
settings, master gain and loop. JSON property order and source-array order do not
change identity. Restore uses stemId rather than array position.

Response data contains only _id, trackId, title, snapshot, revision, createdAt,
updatedAt and source. Current accessible source summary includes available,
title, coverImageUrl, artist {_id,username,avatarUrl} (or null), and reason.
Inaccessible/deleted sources return only {available:false,reason:"UNAVAILABLE"}.
Own saved settings remain in My mixes and can be renamed/deleted, but cannot be
opened or have their settings replaced against an inaccessible source.
Changed source stem IDs produce STEMS_CHANGED and disable reopening.
Audio is obtained through the existing Track detail/playback flow.

## Concurrency, retry and deletion

Track access check/write fence, SavedMix write and response enrichment share one
transaction/session; operations are sequential, success is sent after commit.
A source __v increment provides a write conflict with concurrent privacy/delete
operations; it does not change Track metadata or audio. Membership/author lookup
uses the existing batched response context allowlist.

The unique ownerId/requestId index deduplicates concurrent creates across
transactions. Only that index's duplicate key is retried; other duplicate errors
remain errors. A same-key, different valid payload is 409. Active requests remain
deduplicated for the lifetime of the saved mix. A replay returns the **current**
saved mix and current source permissions, not the immutable initial JSON receipt
used by POST /api/tracks. Idempotency-Replayed is false/true and is already
exposed by the existing CORS policy.

Updates and deletion require the last read revision: stale revisions return 409.
The UI never silently overwrites another tab. An uncertain PATCH is reconciled by
GET, requiring the same target, exact intended name/settings and a newer revision.
A network/5xx/unreadable create result preserves the original requestId/body;
the UI retries that exact intent even after the dialog closes or controls change.
A replay containing subsequently changed settings is not misreported as the
original save.

Delete erases title/snapshot and retains a tombstone of IDs, request hash,
revision and timestamps for 24 hours, then asynchronous TTL cleanup. Same-payload
retry during retention returns 410 instead of recreating the mix; mismatch is
409. Tombstones may survive longer than 24 hours until MongoDB TTL runs.
The UI refuses ambiguous retries at 24 hours minus one minute. Pending retry
intents live only in the current tab's memory and are cleared on session change:
after a page reload/browser close, check My mixes before manually saving an
uncertain result again. There is no cross-device deduplication of unrelated keys.

## Provisioning and release order

Three additive indexes on the new savedmixes collection:

- saved_mix_owner_request: {ownerId:1,requestId:1}, unique.
- saved_mix_owner_newest: {ownerId:1,deletedAt:1,createdAt:-1,_id:-1}.
- saved_mix_deleted_receipt_expiry: {purgeAt:1}, expireAfterSeconds:0.

SavedMix disables autoCreate/autoIndex. Startup checks readiness before opening
HTTP/Socket.IO and fails closed if the collection/indexes are missing or wrong.
Existing index management mechanisms and declarations are retained.

Using the existing private database environment configuration, on the intended
backend revision:

~~~powershell
node scripts/ensure-saved-mix-indexes.js --dry-run
node scripts/ensure-saved-mix-indexes.js --apply
node scripts/ensure-saved-mix-indexes.js --dry-run
~~~

Dry-run is the default; missing readiness exits 2. Apply creates only this
collection/missing declared indexes, refuses conflicting definitions and verifies
old indexes remain unchanged. No syncIndexes, drop or replacement is used.
The CLI requires an explicit configured database, existing project collections,
MONGO_URI/MONGO_USERNAME/MONGO_PASSWORD, honors DNS_SERVERS and disconnects in
finally. It suppresses connection/error values. Do not provision against a shared
database without operator approval; local proof applied only inside the disposable test replica set. An explicitly
authorized release preparation subsequently provisioned the verified shared
project database on December 10, 2026; repeat apply created no extra indexes
and existing counts, protected data and prior indexes were preserved.

Release backend via feature -> dev -> main after review. Provision the above
indexes before deploying the new server startup. If Render auto-deploys main,
provision before merging into main to avoid a readiness failure. Verify backend health and an
authenticated save/read/replay/update/delete with an exact fixture manifest.
Then release the frontend with its existing API base URL; no new env variable,
dependency, CORS origin or Cloudinary asset is required. Verify a saved mix on
reload/another browser, source access changes and account switching.
Shared index provisioning is complete for this release. Render/Vercel feature
acceptance is pending at this pre-deployment checkpoint.

## Reproduction and actual evidence

Environment: Windows, Node 24.15.0, mongodb-memory-server 11.3.0, official MongoDB
8.0.34 WiredTiger, single-node loopback replica set. Backend base:
736f178078ebe3ecb0d5f6d7579423bca98a2b6c.
Frontend base: e509b056209837bf296bb673c930ab41bcc017c7.
Both implementation branches: feature/saved-mixes. The following results were
recorded against the implementation working tree before its release commit.

~~~powershell
npm.cmd ci
npm.cmd run test:saved-mixes
npm.cmd test
npm.cmd ci --prefix scripts/verification/track-idempotency --ignore-scripts
node scripts/verification/saved-mixes.cjs
~~~

The Mongo proof accepts no external URI or credentials, clears DB/provider env
values, validates loopback database/replica-set identity before DDL, and cleans
HTTP listeners, connections, mongod and its exact temporary data directory in
finally. --serve optionally keeps the isolated API available for up to 12 minutes
(or until stdin/SIGINT) and prints only its local port and nonsecret fixture IDs.
Result JSON stays outside the repository in the generated Temp directory.
No .env, Atlas/Render mutation, real audio upload or Cloudinary operation occurs.

| Evidence layer | Actual result | Scope and limits |
| --- | --- | --- |
| Backend npm test | 856 passed; zero failures/skips | Includes 39 Saved Mix tests and 2 additional startup checks; DB mocked in automated suites |
| Frontend explicit suites | 113 passed; zero failures/skips | Auth, filters, mixer, Share Mix, realtime, previews, listening session and 20 Saved Mix tests |
| Frontend lint/build | Passed | 3 preexisting lint warnings: useMixer, TrackDetailPage set-state-in-effect and ListeningColumns fast-refresh export |
| Disposable real MongoDB/HTTP | 10 groups passed | One/four stems; two listeners with independent sessions; replay/conflict; rollback; ACL/source deletion; revision race; tombstone; 12+1 pagination; index readiness |
| Chrome localhost | 6 groups passed | Guest gate, save/reload/restore, rename/update, 320/360/1440 widths, truncated create, session switch, 25-entry pagination/deletion races |
| Chrome focused follow-up | 2 groups passed | Rolled-back unchanged PATCH is not accepted; committed unreadable PATCH requires newer matching revision |
| Render/Vercel | Not tested | Feature not deployed |

Chrome used actual local HTTP/DB for mutations, controlled delayed/truncated
responses for races, and generated WAV responses for placeholder audio URLs.
Playback/decode/controls were inspected programmatically; no claim of direct
human listening. These browser/probe groups are not added to automated totals.
The replica set proof does not establish multi-node failover behavior or load
capacity. Existing dependency audit warnings were not changed/fixed in this
feature. Historical project evaluations remain attached to their original SHA.
