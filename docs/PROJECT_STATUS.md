# StemForge project status

## Community API release candidate (December 15, 2026)

Follow/unfollow and public-only Following feed, public comment reactions and one-level replies are implemented on feature/community-interactions. Local evidence: 974 automated tests and 11 separate real-MongoDB loopback groups passed; owned replica/data/connections cleaned. No secondary index migration or environment change. Backend must deploy before the matching frontend. Render is not yet verified for this checkpoint. See [COMMUNITY_API.md](COMMUNITY_API.md). Historical checkpoints below are unchanged; overall contract remains Draft.

## Listening insights / Creator Dashboard (December 13, 2026; local review only)

Implemented on separate feature/listening-insights worktrees from backend 20af71d
and frontend f0ca14d. Signed-in audible mixer listening qualifies at 30 seconds
(or 80% for shorter Tracks), capped to one account/Track/UTC-day contribution.
Automatic Explore previews, ambience and owner plays are excluded. New public
7-day charts and private 7/30-day creator statistics preserve current visibility,
Track response context and existing playback. Dashboard adds numeric daily/prior-period
charts, distinct/returning listeners, owner Track drilldown, performance sorting,
public sharing actions and a daily CSV. Listener charts add popular/rising views,
literal title/genre filters and comparable rank movement. No completion/skip or
attribution metric is invented. Backend additions include two new
collections and six explicitly provisioned indexes; none was applied to a shared DB.

Actual enhanced-source evidence: 943 backend automated tests; 179 frontend automated tests;
lint/build with the same 3 existing warnings. Separate 11 MongoDB 8.0.34 isolated
replica-set/HTTP groups passed with standalone teardown. Chrome controlled-API
checks and a native Web Audio -> local HTTP -> MongoDB elapsed-time qualification
are separate evidence, not extra automated tests. The interactive local acceptance
environment is intentionally kept running with synthetic history until the user
stops it. No commit/push, deployment, production mutation, shared index or
Cloudinary change. See [LISTENING_INSIGHTS.md](LISTENING_INSIGHTS.md) for actual
contract, limits, reproduction and the pending release prerequisite. Historical
checkpoints below remain unchanged; the overall contract is still Draft.

## Public author display names (December 11, 2026; local verification)

Prepared from backend `0d32cca` and frontend `4464949` on
`feature/public-display-names`. Track artist and comment author responses add the
current profile displayName with username fallback. Existing content reflects
profile changes on read; batched allowlists, access rules, Auth identity and
immutable creation receipts are preserved. Frontend credits use that name across
Explore, cards, detail, comments and Saved Mix sources, and profile save invalidates
the Explore metadata cache. No migration, index, asset or dependency change.

Actual checks: **891 backend automated tests**; **157 frontend automated tests**;
frontend lint/build passed with the same 3 pre-existing warnings. Separately,
**6 MongoDB 8.0.34 isolated replica-set/HTTP groups** and **4 Chrome local groups**
with controlled API responses passed, including profile-edit cache refresh and
360px rendering. The replica set, database connections, HTTP server and browser
were closed and temporary database files removed. These layers are not added
together. Production acceptance is pending at this checkpoint; historical
checkpoints below are unchanged and the overall contract remains Draft.

## Profiles and mixer usability (December 10, 2026; pre-release checkpoint)

Prepared on feature/profile-mixer-polish from backend 5e18e30 and frontend 98aee07. Optional-auth profiles expose a strict public allowlist; owner sees all own Tracks, guests/foreign accounts public-only with filtered totals. Owner can edit public display name, bio and HTTPS avatar using an atomic revision guard; username, existing Auth responses/sessions and indexes are preserved.

Frontend adds profile links and owner settings, My Mixes cover/date/settings, a stable unsaved-change indicator, per-stem load/decode progress and retry of only failed audio. Existing successful buffers/settings/loop and request/session guards are retained. No dependency, shared index or asset change is needed.

Actual local checks: backend **882 tests**, frontend **123 tests**, lint/build with the same 3 warnings; separate **6 MongoDB/HTTP groups** and **6 Chrome local groups** passed. Production acceptance is pending at this checkpoint. See [PROFILES_AND_MIXER.md](PROFILES_AND_MIXER.md). Historical metrics below remain unchanged; overall contract is Draft.


## Saved Mixes / My Mixes (December 10, 2026; local only)

Private saved mixer configurations are implemented on feature/saved-mixes from
backend origin/dev 736f178 and frontend origin/dev e509b05. The new authenticated
/api/mixes endpoints store name, source/stem IDs, master/channel gain, mute/solo
and loop settings; My mixes lists, opens, renames, updates and deletes them.
No public Mix publishing, audio export or Cloudinary lifecycle change is included.
Current source visibility is enforced; private/deleted foreign source metadata is
redacted. Reopening loads paused. Existing Share Mix/playback remain separate.

Actual backend npm test passed **856 tests** (including 39 Saved Mix tests and
2 additional bootstrap checks); frontend explicit suites passed **113 tests**
(including 20 Saved Mix tests). Lint/build passed with the same 3 existing
frontend warnings. The isolated MongoDB 8.0.34 single-node replica set/HTTP proof
passed **10 groups**. Separate Chrome local/API/mocked-race verification passed
**6 groups**, with **2 focused reconciliation groups** in a separate run.
These layers are not added to an automated-test total. Temporary environment
cleanup is recorded in the local proof result; no shared DB or assets were used.

Three additive SavedMix indexes and fail-closed startup readiness are explicit
deployment prerequisites. Provisioning CLI is dry-run by default. Release preparation on December 10
provisioned the collection/three indexes against the verified project database;
repeat apply was a no-op. Protected accounts/Tracks, existing collection counts
and previous indexes were unchanged. Render/Vercel acceptance remains pending. Details, actual contract,
retry/tombstone limitations and release order: [SAVED_MIXES.md](SAVED_MIXES.md).
The overall contract remains Draft. Historical checkpoints below are unchanged.


## Username/password correction (December 9, 2026, local)

Ordinary Register/Login now use username and password, with no email field. Google is a separate option. New names use a lowercase unique usernameKey, while existing unique password names remain usable through a literal case-insensitive legacy lookup. Ambiguous legacy names return 409. Legacy email API callers remain compatible. Google linking for a username-only account requires its current password and preserves User ID and resources.

Actual full backend run passed **815 tests**, including **112 Auth tests**. The revised isolated MongoDB 8.0.34 proof passed **6 groups**, including safe email-index migration and concurrent username signup. Revised Chrome mock checks and 74 frontend tests plus lint/build passed. Existing lint warnings remain. Evidence groups are reported separately. The earlier checkpoint below describes the preceding email-form version.

An intentional reviewed migration replaces only the old full email_1 unique index with a verified unique partial email index, and adds usernameKey uniqueness. scripts/prepare-auth-indexes.js defaults to dry-run and was exercised only against the isolated test database. Shared database apply, Google/SMTP acceptance and deployment remain pending. Accounts without Google or a recovery email cannot recover a forgotten password by mail. Staging remains empty and the overall contract remains Draft.

## Auth UX, optional Google and recovery (December 9, 2026, local)

Prepared on feature/auth-google-recovery from backend origin/dev 7e638a9, with a matching frontend worktree from 141fdf0. Password registration gains client validation, inline server errors, email handoff and Retry-After countdown. Google callback verification, explicit authenticated linking, Account settings and one-time 15-minute password recovery are implemented locally. Provider fields are hidden from User JSON. Reset revokes REST/socket session versions and disconnects existing sockets on the instance.

Final backend npm test passed 800 tests, including 97 Auth tests. Separate single-node MongoDB 8.0.34 proof passed 4 groups and completed cleanup. Frontend lint/build and Auth 5 / filters 27 / mixer 10 / Share Mix 4 / realtime 28 passed. Separate Chrome local provider/API mocks passed. These evidence layers are not added together.

Real Google/SMTP acceptance and Render/Vercel deployment are pending. No shared database/index, protected account or Cloudinary change was performed. Staging is empty. Overall contract remains Draft. Setup, index requirements, limits and reproduction are in [AUTH_GOOGLE_RECOVERY.md](AUTH_GOOGLE_RECOVERY.md).

Last updated: December 9, 2026 (Asia/Saigon).

## Discovery genre/key and frontend BPM follow-up (December 9, 2026; local verification)

Backend branch `fix/track-discovery-filters`, based on fetched origin/dev
`b7921230f182ebafa673ce9cc0632567b1bfa63b`. The matching frontend branch is
based on `663b90e8bd3eef4c32ff4cd52ee91514fefc9a7b`. Existing checkouts and
handoff files were preserved. This checkpoint records local verification before
release; Production deployment acceptance remains pending.

Genre now matches whole comma/slash-separated components: Pop includes Pop, R&B
but not Disco-Pop alone. Musical-key spelling aliases (Am/A min/A minor,
B/Bmaj/B major, ASCII/Unicode accidentals) match without rewriting metadata;
enharmonically named notes remain distinct. Unknown keys and regex characters
remain literal. Public-only scope, AND composition, pagination, default and
mostLiked ordering, artist/likedByMe, NUL/operator validation are retained.
This intentionally broadens previous full-value genre/key matching; the overall
Track/Stem contract remains Draft, not newly approved.

`GET /api/tracks/filters` returns genre/key suggestions across all public Tracks,
excluding private metadata even for owners. No query parameters, IDs or counts.
Optional auth and no-store match public discovery. Empty data returns empty
arrays; actual service errors remain errors. No schema, index, dependency,
shared DB, provider asset or stored metadata change was made.

Frontend comboboxes support mouse, Arrow keys, Enter, Escape and Tab. Invalid
BPM drafts (negative/zero/malformed/inverted) show errors and retain the last
valid range/URL. Filters and page reset apply atomically after a 350 ms debounce;
keyed responses and aborts prevent stale answers from replacing current results.
Suggestion failures have an independent retry and do not block discovery.

Actual Windows / Node 24.15.0 verification on the final runtime source:
**776 automated backend tests passed** (Tracks 425, including 14 new discovery
tests), zero failures/skips. Frontend **20 filter, 10 mixer, 4 shared-mix and
28 realtime tests passed**; build/lint passed with 9 existing warnings in mixer
and detail code, no new warnings. Separate **8 local HTTP/Chrome/real MongoDB
8.0.34 WiredTiger single-node replica-set groups passed**: real component/alias
matching and total, public-only all-page suggestions, UI, BPM, atomic pagination,
late-response race, suggestion retry and responsive/keyboard behavior. Targeted
ARIA rules found no violations; this is not full accessibility certification.
Browser, Vite, HTTP/Socket.IO, DB connections, mongod and owned local data were
cleaned in finally. No Production verification of this change has been run.

Release order: backend discovery first, then matching frontend. After user-led
deployment, verify Live revision, public suggestions and Pop/R&B/Am/A minor,
invalid BPM, pagination and detail/back on the actual Production frontend.
Historical checkpoints and their original figures below are unchanged.

## Mongoose security patch (November 24, 2026; local only)

Branch `fix/mongoose-security`, based on fetched origin/dev
`64face461cd83fb66938ae6c18ed200fd9a99e6c` after body-parser PR #63 merged.
Only lockfile resolution changes at runtime: Mongoose 9.11.1 -> 9.11.4,
required kareem 3.4.0 -> 3.4.1 and mquery 6.0.0 -> 6.0.1. package.json,
MongoDB driver 7.7.0, Multer 2.4.0 and the merged parser patch are unchanged;
no source/schema/index/API/sanitizeFilter or service change. Contract is Draft.

After clean npm ci, **761 automated tests passed once**, zero failures,
cancellations or skips on Windows / Node 24.15.0. Separate real MongoDB 8.0.34
WiredTiger single-node replica-set probes passed: **17 transaction/CRUD groups**,
**7 Collection groups** (including Track.hydrate(), pagination and access), and
**6 Download groups** without provider delivery. These groups are not added to
the automated-test total. Two application processes verified concurrency;
rollback, commit uncertainty, expiry/TTL race and PATCH/DELETE replay passed.
No multi-node failover, benchmark, GitHub/Ubuntu or Render acceptance was run.

Audit: **7 -> 6 flagged package nodes**, **2 -> 1 high**, moderate remains 5.
All four Mongoose advisories disappeared. Multer remains a conditional high
exception because the current fileFilter is synchronous; it must be reassessed
before async filter changes. Other audit findings are retained, not fixed here.
Successful probe sessions/HTTP/processes/connections and owned data were cleaned.
An initial native-exit attempt had no result; its exact residual local data was
separately removed after verifying no owned process remained.

Not staged, committed, pushed, merged or deployed. Existing checkouts and the
five quality-evaluation handoff files remain unchanged. Historical b3c72c5
quality and previous security figures remain attached to their original source.
See [dependency diff, evidence, limitations and release smoke](MONGOOSE_SECURITY.md).

## body-parser security patch (November 24, 2026; local only)

Branch `fix/body-parser-security`, based on fetched origin/dev
`2d2c68eb97364acdb7c8df469950f08245a2408d`. Not staged, committed, pushed,
merged or deployed. The separate quality-evaluation worktree's five files and
its b3c72c5 evidence remain unchanged; no old test/performance/audit figure was
rewritten as a result for this patch. The overall contract remains Draft.

Target: GHSA-27r3-jxmh-p828. npm updated the existing Express dependency resolution
from body-parser 2.3.0 to 2.4.0 within Express 5.2.1's ^2.2.1 range. Its required
qs update resolved 6.16.0 to 6.17.1. Exactly those two package versions changed;
no new direct dependency, overrides, parent/major upgrade or src change.
A clean npm ci and full installed-tree inspection found one patched parser copy,
with no affected nested version. Test scripts add nine focused parser cases once.

Actual final Windows/Node 24 run: **761 automated tests passed**, zero failures,
once on the patched lockfile/tests (the focused 9 and existing Auth 77 are not
added again). gzip/deflate/Brotli, corrupt/invalid/expanded JSON and isolated
trailing-byte/charset process survival passed. A minimal old-parser control
exited 1 with an unhandled zlib error; earlier app-startup timeouts are separately
recorded as inconclusive. Test children/HTTP/agents/timers were cleaned. No shared
DB/Cloudinary or Production request, benchmark, ZAP, config or index change.

Audit: **9 -> 7** flagged package nodes, **3 -> 2 high**, **6 -> 5 moderate**.
body-parser GHSA-27r3-jxmh-p828 and consequential qs GHSA-6pq8-jhm2-2vcw are gone;
Mongoose, Multer, fast-uri, ip-address, minimatch, glob and swagger-jsdoc remain.
GitHub/Ubuntu and deployment are pending. See [security checkpoint, remaining
advisories and read-only deployment smoke](BODY_PARSER_SECURITY.md).

## Download provider/browser follow-up (November 23, 2026; local backend)

Continued the existing feature/stem-download-api worktree at
`d74231a59cf0a5ae64a7965abc70e10b76d47d3b`; runtime, tests and test scripts are
unchanged. The historical 752 automated tests and six isolated Mongo groups
below were retained, not rerun. Staging remains empty; no commit/push/merge,
service configuration change or deployment occurred. Overall contract is Draft.

Manual real-provider evidence: local HTTP login and private fixture creation,
then GET /api/tracks/:trackId/stems/:stemId/download returned the correct IDs,
no-store JSON and a correctly signed 300-second video/upload WAV attachment URL.
The fixture referenced the existing demo Drums stem after read-only demo API and
Cloudinary metadata/namespace confirmation. The local backend connected only to
a guarded disposable MongoDB 8.0.34 WiredTiger replica set on 127.0.0.1. No shared
DB connection, provider mutation, upload or change to demo/seed/assets occurred.

Cloudinary GET returned 200, audio/wav and attachment filename="file.wav".
Original CDN, signed-link and actual normal headed Chrome 158.0.8127.36 downloads
were all 3,528,044 bytes with SHA-256
`8983909b053da3a457d3c5ed93ff420a1a4fe0a9db02581c147830263eaccaa5`.
Chrome used default transport, a visible two-step link and no API Bearer header
to Cloudinary; no popup/download blocking or page errors occurred. The exact
first URL returned **401** when retried five seconds after real five-minute
expiry. Runtime TTL was never shortened. The final browser's separately issued
link was not separately held for another expiry cycle. Render Download and
application frontend integration remain **not accepted** in this follow-up.

The initial external HTML harness omitted its fixture route (/undefined, 404),
causing a browser timeout; a diagnostic attempt confirmed it. Only that external
harness was fixed. The corrected browser run passed five focused groups; the
initial run independently passed its exact-link expiry check. Raw failed attempts
remain failed, not reclassified into automated successes. All three runs cleaned
browser, HTTP, DB connections, mongod and validated owned data/download folders.
Sanitized reports/harnesses stay outside Git; no live signed URL or secret is
included in the review artifacts. See [Download handoff](DOWNLOAD_FRONTEND_HANDOFF.md).

## Original stem download backend (November 22, 2026; local only)

Branch `feature/stem-download-api` from fetched `origin/dev`
`d74231a59cf0a5ae64a7965abc70e10b76d47d3b` (My Collection PR #59 merged).
Original checkouts/handoffs are preserved. No commit, push, merge, deployment,
shared DB/index/Cloudinary operation or new production fixture in this work.
Older checkpoints below retain their historical evidence and scope.

Implemented Nguyen's Download MVP: authenticated
`GET /api/tracks/:trackId/stems/:stemId/download`, visible public/self-owned
private Track AND isDownloadable=true, with no owner flag bypass. An access-scoped
read precedes metadata inspection. Returns a no-store JSON descriptor with IDs,
five-minute signed original Cloudinary attachment URL and ISO expiry. Express
does not proxy/fetch audio. Only exact current-uploader URLs from the configured
cloud/namespace are signed; other stored URLs return 422. Missing/inaccessible
resources are hidden with 404, disabled visible Track 403 and bad IDs/queries 400.
No upload/playback/schema/index/dependency/startup change, ZIP or mix export.
The overall Track/Stem contract remains Draft.

Verification actually run on Windows/Node 24: full npm test passed **752 tests**,
including **56 new Download tests once** (real loopback routes/auth/JWT and local
SDK signing; DB mocked). Track/upload/Like and all existing suites passed.
Separately, **six real-Mongo HTTP groups** passed with isolated MongoDB 8.0.34
WiredTiger, single-node replica set, mongodb-memory-server 11.3.0; real login,
visibility query, metadata-only PATCH and DELETE transaction behavior were used.
Probe teardown confirmed HTTP/Mongoose/mongod closed and the validated temporary
data directory removed. Its nonsecret result report stays outside Git in Temp.
No binary, node_modules, report, credentials or fixture data belongs in the diff.

Cloudinary byte delivery/Content-Disposition/provider expiry, browser integration
and Render are **not verified** by these isolated tests. Already issued links
remain usable until expiry; existing public CDN playback bytes are not protected
by this gate. Legacy/external audio and asset ownership/revocation are separate
scope. See [Download frontend handoff, commands and release limits](DOWNLOAD_FRONTEND_HANDOFF.md).

## My Collection backend feature (November 22, 2026; local only)

Branch `feature/my-collection-api`, based on fetched origin/dev
`ce5be9cfecc0111e50726a3aff9ca974b4607a9f`. Not committed/pushed/merged/deployed.
Original worktrees and handoff files are preserved; older checkpoints below keep
their historical scope and are not new live verification claims.

The original WEB APPLICATION PROJECT.docx section 3 Module 4 names Like and
"My Collection"; section 4 models userId/trackId Likes without independently named
collections/folders. Under Nguyen's current implementation request, this MVP is
therefore the authenticated liked-Track list, not a new collection schema or
proof of requirements for future multiple named collections. The overall
Track/Stem and realtime contracts remain Draft.

`GET /api/tracks/liked` accepts only page/limit (defaults 1/12, limit at most 100).
A user-scoped Like aggregation joins Tracks and checks public or self-owned
private access before a shared data/count facet. Deleted/missing and inaccessible
Tracks do not appear in data, pagination total or metadata. Ordering is Like
createdAt DESC, then Like _id DESC. Static route precedes /:trackId. Existing
response context/artist allowlist and Cache-Control: no-store are retained;
public list/My Tracks visibility, ordering and Like mutation responses remain
unchanged. No Track/Like schema, runtime dependency, startup or index change.

Actual verification: 37 focused collection HTTP/mock tests passed. Full npm test
passed 696 tests, including those 37 once; Track/upload/Like regressions are part
of that run. Seven separate real-Mongo loopback HTTP groups passed on disposable
MongoDB 8.0.34 WiredTiger with mongodb-memory-server 11.3.0 and actual Auth/Like/
PATCH/DELETE code. A final probe-only rerun after cleanup hardening again passed
those same seven groups, not seven more automated tests. Teardown confirmed
HTTP/Mongoose/mongod closed and the validated data directory removed. Reports
and binaries are outside the checkout. No shared DB/index, protected data,
Cloudinary operation, Render check or new production fixture occurred.

See [frontend handoff, limitations and reproducible commands](MY_COLLECTION_FRONTEND_HANDOFF.md).
Frontend collection UI, Render deployment verification and possible user-leading
Like index assessment remain future work. npm ci reported nine advisories
(six moderate, three high); no audit remediation was attempted in this scope.

## Release and integration checkpoint (November 12, 2026)

This is a documentation/source review, not a new deployment or live acceptance
run. Five documents are in scope: README, this status file, DATA_CONTRACT_PROPOSAL,
data-contract.md and the new [frontend Upload handoff](UPLOAD_FRONTEND_HANDOFF.md).
The original checkout and its existing handoff/evidence files are preserved.

### Git/source facts checked in this review

- After `git fetch origin`, `origin/dev` remains
  `50315205ef143a5d70b486931f6bba4cadc5ff59` (PR #53), matching the supplied base.
- Fetched `origin/main` is `f9692e93cc359ea37410d451bf3758df584adb16` (PR #54).
  Its tracked tree matches dev. Git merge history is not evidence that Render
  currently runs that SHA, nor that the frontend is integrated with it.
- Work is isolated on `docs/upload-frontend-handoff` from origin/dev. The original
  checkout remains on `feature/cors-frontend-origins`; another worktree's pending
  My Tracks seed changes are not incorporated or modified.
- Current source supports one authenticated MP3/WAV/FLAC upload per multipart
  request, 20 MiB/file, ten authenticated attempts/account/15 minutes, followed
  separately by Track creation with 1-4 ordered StemInput objects. JWT lifetime,
  exact-origin CORS, field allowlists and optional creation-receipt semantics
  were checked against their implementation.
- Idempotency-Key applies only to Track creation. Upload outcomes may remain
  unknown and successful uploads have no general asset-release/cleanup API.
  Rejected-provider-result cleanup is a narrower, existing per-attempt action.

### Supplied and historical evidence, not newly repeated acceptance

The downloaded handoff supplies the dev/main release references and refers to
frontend Auth PR #4 and previous acceptance work. Backend source/Git can confirm
the implementation and release references, but this review did not inspect that
frontend PR, query Render, or inspect live DB/CDN state. It cannot establish
present deployment, browser/mixer behavior, seed acceptance or contract approval.

The earlier **659 automated tests** and **15 isolated real-MongoDB probe groups**
are the dated November 3 records below and in TRACK_CREATE_IDEMPOTENCY.md. They
remain distinct from any checks run for this handoff. The older Render checkpoints
retain their own dates/scopes; no new live result is inferred from them.

### Previously supplied release and frontend acceptance reports

The reports supplied by Nguyen close parts of the earlier release backlog.
They are recorded here with attribution, not as checks repeated by this review:

- Nguyen supplied deployment-target CLI results: apply created the receipt
  collection and both indexes, then dry-run reported `ready: true`, `missing: []`.
  This is evidence for that reported target; a new target still needs readiness
  verification. This documentation task performs no provisioning.
- The supplied November 7 Render report passed **10/10 scoped groups, 23 HTTPS
  requests** for new-key creation/replay, payload mismatch, legacy no-key callers,
  invalid keys, PATCH/DELETE then replay, My Tracks/private access and the PR #3
  alias CORS headers. The reported fixture cleanup retained the receipt for TTL;
  no Cloudinary upload occurred. The deployed SHA was supplied by Nguyen, not
  emitted by `/api/health`. These results do not establish Render concurrency,
  production fault injection, multi-node failover or physical TTL deletion after
  waiting 24 hours.
- On November 8, Nguyen reported redeploying `f9692e9`, new startup/Live logs and
  a subsequent health `status: ok` after earlier timeouts. This is a recovery
  observation, not a diagnosed outage cause or a present uptime guarantee.
- The supplied Auth PR #4 report at
  `ed3b41bc1b8a4b7ae8ee6c6789af72d1b1fe35d0` passed **10/10 preview acceptance
  groups with real Render APIs**. Its merge into dev was reported in Phuc's
  subsequent PR #5 handoff, not independently checked by this backend review.
- For frontend PR #5 at `8ae03cb791f708ffab9c3d177c26b2f5fb3bb55c`, the supplied
  Codex report passed **18/18 mock probe groups**. Phuc subsequently reported
  **5/5 direct preview acceptance items**: login and 13-owner-Track pagination
  (12+1, 10 public/3 private), reload/me, owner public/private detail and actual
  mixer playback, persisted Like/Unlike restored to its starting state, and
  sign-out/private 404. Seed preservation was reported. These are distinct
  evidence sets, not a combined automated-test count. PR #5 merge has not been
  confirmed in the supplied handoff used for this checkpoint.

### New local checks for this documentation review

New Node 24.15.0 `npm.cmd test` / `test:ci` completed successfully on this dev
source: **659 tests**, independently rerun rather than inherited from the old
checkpoint. The suites are CORS 28, Auth 77, Tracks 317, idempotency 32, uploads 59,
multi-stem publishing 7, Likes 51, realtime/bootstrap 40, recovery 26 and indexes 22.
This includes the repository guidance's Track/upload/Like checks. Tests use
synthetic configuration, mocks/driver stubs and localhost HTTP/Socket.IO; they do
not establish a live Upload UI, real uploads, Render health or DB acceptance.

An initial attempt reused dependencies through NODE_PATH: CORS passed 28/28,
but Auth passed 72/77 and failed five isolated child-process configuration cases
because their sanitized environment excludes NODE_PATH. That attempt stopped
before later suites and is not counted in the successful 659-test run. A clean
`npm.cmd ci --ignore-scripts --no-audit --no-fund` in this temporary worktree
resolved the dependency layout; source, tests and the lockfile were unchanged.

Document checks passed for exactly five paths, 59 local links/anchors and 12
JSON examples; the four-stem handoff payload passes the current input validator.
Whitespace checks passed, staging remains empty, and hashes of 28 original
handoff/evidence files and the downloaded input remain unchanged. The review
diff includes the new handoff without staging it. These checks are separate
from live acceptance. No runtime, test, dependency manifest, DB/index,
Render configuration or provider asset is
changed; no seed, cleanup or real-database probe is run.

### Upload MVP agreement and PR #6 report supplied by Nguyen

Phuc has now agreed to option A: 1-4 stems via existing single-file uploads,
at most two requests in flight, then one Track. This supersedes the earlier
"option A pending agreement" statements, while the overall Track/Stem and
realtime contracts remain **Draft**.

Phuc reports frontend [PR #6](https://github.com/Ngocphuc-IS/stemforge-client/pull/6),
base dev, short SHA `8bd80b3`: file names/order/removal, Track metadata,
Waiting/Uploading/Uploaded/Failed states, per-slot retry with successful results
retained, a 429 countdown/resume, keyed create and navigation to Track detail.
He reports a localhost happy-path run as `phucphuc`: four uploads returned 201,
Track creation succeeded and the mixer played all four stems. This review did
not inspect frontend source or independently check that run, the exact API target
or the Vercel preview. Full SHA/preview and code/live acceptance remain to be
established before PR #6 merge.

The reported key-reset rule for form changes/4xx needs focused review against
the backend contract: unresolved 409 contention retains key/body; mismatch stops
for reconciliation; form edits after an unknown result must not silently create
a new intent/key. General 4xx handling must preserve the reported 408/429 recovery
exceptions. Other review scope includes 429 queue concurrency/resume, account
change and stale callbacks, replay expiry, and reload/re-login recovery boundaries.
These are review questions from the supplied summary, not reproduced defects.

Phuc's request to remove the Track `Test upload 1` is recorded but not executed.
Resolve its exact ID/owner and exclude seed/demo records first. Track DELETE
does not clean provider assets; any Cloudinary cleanup requires a separate,
explicitly scoped decision. No DB/CDN cleanup occurred in this documentation task.

### Independent PR #6 review follow-up (November 12)

Frontend PR #6 is open at `8bd80b3cc8ddf4fa398c64d92d8f379d669a770e`, against
dev `9b122ea438d17f68422437a0a8670f1ae735f4fa`. The earlier PR #5 is now confirmed
merged in that frontend history. Its Upload preview's JavaScript matches the
reviewed build. Lint/build passed with ten existing warnings. A fourteen-scenario
matrix and a focused truncated-201 probe ran on localhost and the Vercel bundle
using mocked upload/create/recovery responses: seven matrix cases met the
expected behavior, while seven and the extra probe reproduced five issues
(409/unreadable-201 key reset, form-edit reset after unknown commit, post-expiry
retry, stale create navigation, and 50-MiB/OGG/M4A limits differing from the API).
These external probes
are not added to the 659 backend automated tests or Phuc's localhost report.

Real GET/preflight responses omitted Allow-Origin for the Upload preview, so
browser live integration is blocked by the exact-origin policy. Retry-After and
both idempotency headers are already exposed. Configuration was not changed;
PR #6 is not accepted for merge. Full reproduction details and the preview
origin are in the [handoff follow-up](UPLOAD_FRONTEND_HANDOFF.md#independent-pr-6-sourcebrowser-review-november-12).

Read-only DB inspection identified the cleanup candidate as Track
`6af59201666407c763e58d68`, owner `6aee5b0d33ea9c4d1a428b9b` (`phucphuc`), exact
title `Test upload 1`, public, four stems, zero Likes. It is not a seed/demo ID;
all 13 seed IDs remain present. No Track/User/Like or Cloudinary asset was
created, changed or deleted. The DB connection was closed in finally. Cleanup
is still reserved for Nguyen's separately executed, identity-checked REST DELETE.
A real Render detail GET confirmed the same candidate with HTTP 200. Before/after
fingerprints of 2 Users, 16 Tracks and 0 Likes are unchanged; seed/demo/assets are
preserved. The isolated frontend review checkout is clean and its Vite server
was stopped.

All dated sections below retain their historical meaning, including their then-
pending deployment statements and separate evidence. DB/Render operations and
branch synchronization are outside this review. All five changes remain unstaged
and uncommitted for the owner's review; no push was performed.

## Historical checkpoint: Track creation idempotency (November 3, 2026)

Worktree branch `feature/track-create-idempotency`, based on fetched dev
`38161532e4515d2b0036988dc90b0728f4473275` (PR #52 merged).
See [actual contract and release procedure](TRACK_CREATE_IDEMPOTENCY.md) and the
[preserved earlier design](TRACK_CREATE_IDEMPOTENCY_DESIGN.md). The original
checkout, design and handoff files remain intact. No commit/push/deploy or shared
DB/index operation is part of this implementation turn.

POST /api/tracks accepts an optional single ASCII Idempotency-Key, 16-128 chars,
case-sensitive and account-scoped. No-key callers retain the existing path.
The same key/parsed payload replays the original serialized 201 receipt and IDs,
including after PATCH/Like/DELETE. A valid changed payload returns 409; unresolved
contention has Retry-After, and unresolved commit/DB outcomes return 503. Existing
validation/auth failures do not consume keys. Receipt and Track/enrichment commit
in one session/transaction, sequentially. Expiry is 24 hours without replay
extension; after expiry a key may create a new Track.

An internal receipt collection has a compound owner/key unique index and a
single-field expiry TTL index. Track/Stem schema and input allowlists are unchanged.
The provisioning CLI supports dry-run/apply, exact catalog verification and safe
rerun without syncIndexes; startup checks these indexes before listen, retaining
the existing TrackLike readiness stage. **Provisioning is mandatory before
release; startup will fail closed if the receipt collection/indexes are absent.**
REST CORS exposes replay/expiry/Retry-After; the allowed origins and Socket.IO
policy are unchanged. Asset lifecycle work remains separate.

Actual Windows / Node 24.15.0 full `npm.cmd test` passed **659 tests**, zero
failures/cancellations/skips: CORS 28, Auth 77, Tracks 317, idempotency 32, uploads
59, multi-stem publishing 7, Likes 51, realtime/bootstrap 40, recovery 26, indexes
22. The targeted runs are not added again. Tests use loopback HTTP, synthetic
credentials/audio and DB/provider mocks; installed-driver withTransaction tests
use stubbed commits to verify callback versus commit retry with no DB connection.
The old no-key publishing cases and keyed loss-before-handler/loss-after-commit
retries pass. No actual Like mutation is introduced by the new membership-snapshot
probe; existing REST Like suites cover mutation behavior.

**Real MongoDB follow-up, November 3:** after the initial mock-only checkpoint,
MongoMemoryReplSet 11.3.0 started official MongoDB 8.0.34 (Windows x64), WiredTiger,
one authenticated replica-set member on 127.0.0.1 and a random port. The package,
binary cache and test-only workers are outside the repository. No application
dependency, runtime source or automated test changed in this verification turn.

The final external run passed **15/15 probe groups**, separately from the existing
659 automated tests (not rerun). It exercised actual application bootstrap,
HTTP routes/controllers, authentication and independent MongoDB connections in
two app processes. Twelve concurrent identical requests produced one Track and
one receipt with identical response/Track/stem IDs. Different concurrent payloads
returned 201/409; the same key under two accounts produced independent Tracks.
Failures before/after enrichment and after the actual receipt insert rolled back
both records; retry then succeeded. Lost HTTP response after commit replayed from
the other process. mongod failCommand with UnknownTransactionCommitResult caused
two commit commands and one Track insert. A separate test-only wrapper suppressed
one successful commit ACK and confirmed commit retry without duplicate insertion.

Sustained unknown-commit faults returned 503/Retry-After. After clearing the fault,
six retries returned 409 while the original server transaction remained unresolved;
the next succeeded, about 69.9 seconds later, with exactly one Track/receipt.
Neither a 503 nor an absent receipt authorized an assumption of rollback.
Expired but retained receipts were safely reused under two-process contention.
The actual TTL monitor then deleted an expired receipt while replacement was
paused: an update WriteConflict/TransientTransactionError caused callback retry
(two insertion attempts, one new Track). Actual PATCH/DELETE followed by replay
kept the original receipt without recreating the deleted Track.

The actual CLI passed dry-run -> apply -> dry-run and repeat apply with no extra
indexes; startup failed before listen for missing indexes and incorrect unique/TTL
options. All DDL was restricted to the newly generated test replica set. Every
run, including two earlier probes with overly strict failure expectations,
closed children/connections, dropped only its own temporary database, stopped
mongod and removed its data directory in finally. The original checkout/handoff
files are preserved. Full commands, failed attempts, case results and local
evidence location: [verification record](TRACK_CREATE_IDEMPOTENCY.md#isolated-real-mongodb-verification-november-3-2026).

**Remaining limits:** one-node transactions/concurrency were verified; primary
stepdown, elections, multi-node majority durability and real network ACK loss were
not. GitHub/Ubuntu, Render and shared Atlas were not checked. No Cloudinary call,
production fault injection or shared/production index provisioning occurred.
Release still requires review and provisioning the two indexes on the explicitly
selected deployment DB before startup. The prior 611-test checkpoint is historical.

**Final pre-commit review:** fetch confirmed origin/dev is still the base SHA above
(no integration needed). Parser validation now rejects final line terminators as
well as all other non-allowlisted characters; the existing parser test includes
the regression assertions. Full npm test was rerun: **659 passed**, zero
fail/cancel/skip. The reusable real-DB probe and a separate private tool manifest/
lockfile are now versioned under scripts/verification/track-idempotency. A fresh
checkout can install the tool with npm ci --prefix and --ignore-scripts and run
it explicitly, without the earlier Temp scripts or any project .env. The app
lockfile/runtime dependencies are unchanged; CI does not invoke the optional probe.

The versioned runner also passed **15/15 groups** on final source, independently
of the 659 automated tests. Its sustained-fault retry completed after 70.2 seconds
(503, then six 409s, then 201); TTL deletion again caused safe transaction retry.
Explicit sessions ended 20/20 and 21/21 in the two app processes. Verification and
cleanup both passed; child processes, temporary DB, connections, mongod and data
directory were cleaned. Report paths and reproducible commands are in the linked
verification record. Original external scripts and handoff fingerprints remain
unchanged. Staging stays empty; no commit/push or shared DB operation was done.

`npm ci` succeeded with the unchanged application lockfile and reported 8 audit advisories
(6 moderate, 2 high). Audit analysis/fixes remain separate; the app dependency graph
is unchanged. The opt-in tool uses its own pinned lockfile.
The overall Track/Stem contract and option A remain Draft despite authorization
of these backend implementation choices.

## Historical checkpoint: frontend CORS allowlist (November 2, 2026; local only)

Branch: `feature/cors-frontend-origins`, based on `origin/dev` **1e25c0d** after fetch.
Prepared for a feature -> dev pull request. No PR merge, Render environment
update, deployment or production request is part of this follow-up. The dated
release summary/checkpoints below retain their original scope; their old Git
and Live statements are not a current deployment claim for this change.

REST previously set Access-Control-Allow-Origin to the single FRONTEND_URL value,
while Socket.IO accepted only that same single origin. A Vercel request therefore
could not use a localhost-only response. Both now use a shared exact allowlist:
localhost:5173 is retained, the existing single FRONTEND_URL is preserved, and
ADDITIONAL_FRONTEND_ORIGINS adds explicit comma-separated origins. The only new
preview authorized for deployment is:
`https://stemforge-client-54d9dz4cg-ngoc-phuc.vercel.app`.
No Vercel wildcard is introduced. Invalid configured origins fail startup without
printing their values; FRONTEND_URL remains a single origin.

Actual local `npm.cmd run test` (delegating to `test:ci`) passed **604/604 tests**,
zero failures or skips:
CORS **28**, Auth **77**, Tracks **317**, uploads **59**, Likes **51**, realtime
**37**, recovery **26**, index **9**. The separate initial 28-test CORS run also
passed; it is not added again to that CI total. Tests use dummy configuration,
mocked DB/storage operations and real loopback HTTP/Socket.IO connections; they
never load .env or connect to Atlas/Cloudinary.

The CORS suite exercises the actual Express app and both socket transports.
Localhost, the exact Vercel preview and a test-only preexisting FRONTEND_URL pass
GET/preflight checks with exact origin reflection and Vary: Origin, including
REST GET/POST/PUT/PATCH/DELETE and Engine.IO GET/POST preflights with
Authorization/Content-Type, 400/401 REST responses and public-room ACKs.
Unlisted, lookalike and opaque/null
origins receive no REST CORS permission and Socket.IO rejects both transports;
raw polling denial is 403. A denied REST public GET still returns 200 without
Allow-Origin, so browser JavaScript cannot read it. Clients without Origin remain
supported. Every test listener/socket closes during teardown.

README and .env.example document the additive Render setting and post-deployment
checks; REALTIME_EVENTS.md describes the shared policy and remains Draft.
Render verification of this new allowlist is **pending**. The permanent technical
demo Track and all Cloudinary assets were untouched; no production data cleanup
was needed. Existing local handoff files and .env are preserved.

## Historical release summary and backlog (release 86aa3cb)

Render Live: **86aa3cb2d2f5e56a5f142cacb79128c7cb74385a**, confirmed by Nguyen.
`main`, `dev`, `origin/main` and `origin/dev` are synchronized to this release;
current branch is `dev`. Four release-document updates remain uncommitted.
This summary describes that release's state; the November 12 checkpoint above
records later source checks and supplied release/browser reports. Dated sections
below retain their original scope and separate verification evidence.

### Backend: implemented scope and Render-verified behavior

- Authentication: register/login/me, JWT, shared auth rate limit and ownership
  checks. Track create/detail/metadata PATCH/DELETE enforce public/private access.
  Responses include the public artist allowlist and viewer-specific likedByMe.
- Discovery: literal title search, genre/key, inclusive BPM range, tag matching,
  AND filters, newest/mostLiked ordering and pagination. The public list remains
  public-only; `/api/tracks/mine` requires auth and includes the owner's public
  and private Tracks with an owner-scoped total.
- REST Like/Unlike: authenticated state, idempotent mutations, transactional
  membership/counter updates and transactional Like cascade on Track deletion.
  Public Tracks and the owner's private Tracks are accessible; foreign private
  Tracks remain hidden. Existing response shapes are preserved.
- Realtime MVP: shared HTTP/Socket.IO server, access-controlled Track rooms,
  connection counts, reconnect/rejoin snapshots, committed Like broadcasts and
  privacy/deletion revocation. **12/12 scoped Render groups passed**, with
  **53 HTTPS responses and 76 ACKs**; fixture cleanup and data/index preservation
  passed. Counts measure connections, not active audio playback. Scope is one
  process/instance; epoch/seq provide no durable delivery.

Audio upload is implemented as one MP3/WAV/FLAC per request, returning metadata
for Track creation with 1-4 ordered stems and stable stemId values. The realtime
Render run used placeholder audio URLs and exercised no upload/Cloudinary
operation; it does not establish completion of a multi-stem upload workflow.

Render verification is scoped to the recorded requests. Natural JWT expiry,
transaction retry/rollback, publisher failure, shutdown/restart and rate/pending
bounds retain separate local evidence; they were not exercised in the realtime
Render run. See the release checkpoint below for retries, cleanup and test counts.

### Frontend, mixer and browser integration not yet verified

- Phuc's frontend deployment, dashboard/discovery/Like UI and useTrackRoom
  integration are not established by this backend repository. Client reconnect,
  rejoin, stale ACK handling and personal heart-state refresh need joint checks.
- Real multi-stem mixer playback, aligned audio, waveform/volume/mute/solo/seek,
  browser audio permissions and the complete upload-to-playback flow remain
  unverified here. Backend stem ordering/units are not proof of mixer completion.
- Configured-Origin HTTP/Socket checks do not establish actual Vercel-to-Render
  browser CORS, audio delivery or download behavior. Joint browser verification
  with agreed demo audio is still pending.

### Open group decisions and remaining backlog

| Topic | Current boundary | Decision/work to agree |
| --- | --- | --- |
| Collection | Owned Tracks are listed by /mine; there is no collection or current-user liked-Track listing API. | Decide whether My Collection means liked Tracks or an independent collection, then agree its scope/API. Do not equate ownership with Likes. |
| Multiple-stem upload | One audio file per request; Track creation accepts 1-4 stems. | Agree a coordinated single-file client flow versus a batch endpoint, including partial-failure/cleanup behavior. The product requirement for multiple stems does not itself mandate one HTTP request. |
| Stem management/replacement | Track PATCH updates metadata and excludes stems. | Agree add/remove/reorder/replace operations and asset cleanup policy before extending inputs/endpoints. General orphan Cloudinary cleanup remains technical follow-up. |
| Download | isDownloadable is stored, but Cloudinary audio URLs use public delivery. Track API visibility does not protect a previously disclosed audio URL. | Agree UI gating versus enforced download authorization/delivery and the guarantees expected for private Tracks. No stronger protection is claimed. |
| Contract approval | Track/Stem contract and realtime event proposal remain **Draft**, not group-approved. | Review the updated artist/likedByMe/missing-author rules and event/ACK/reconnect conventions with Phuc, then approve and mirror the agreed contract. Deployment success is not approval. |

Next work is to settle these decisions with Phuc, verify the browser/mixer flows,
and scope the agreed backend gaps. These items record pending work and group
choices; they do not assign unspecified responsibilities or select an API design.

## Released Track realtime MVP (October 19, 2026)

**Actual Render verification passed 12/12 scoped groups**, followed by verified
cleanup and fast-forward-only main/dev synchronization. Feature commit **3a7e91f**
was merged through **PR #42** (feature -> dev, **606059d**) and **PR #43**
(dev -> main). Release/Live commit: **86aa3cb2d2f5e56a5f142cacb79128c7cb74385a**.
Nguyen confirmed this Live hash in Render. Health/Socket.IO do not expose a build
SHA; deployment attribution uses that confirmation and Git merge history, not an
inference from health status. Commit **f3e54d0** remains intact.

Both the Track/Stem contract and [event proposal](REALTIME_EVENTS.md) remain
**Draft**, not group-approved. This verification does not settle collection,
stem-management, download or frontend integration decisions.

### Actual Render requests and fixture lifecycle

Target: https://stemforge-server.onrender.com. Successful fixture run:
**October 19, 10:12:40-10:15:13 Asia/Saigon**
(03:12:40-03:15:13 UTC), marker `sf-context-20261019031240-be6f30d1`.
Recorded **53 HTTPS responses and 76 Socket.IO ACKs**, including fixture cleanup.
Read-only preflight/diagnostic requests and earlier attempts are outside these
counts. A separate disallowed-Origin Engine.IO probe returned HTTP **403**, with
`{ code: 4, message: "Forbidden" }`.

Two disposable accounts registered/logged in through Render and passed /auth/me;
their exact identities matched the privately configured Atlas before Track setup.
Only Render-issued tokens were used; passwords/tokens stayed in memory. REST used
curl.exe IPv4 with secrets in stdin config, never command arguments/files/logs.
Socket.IO used the real remote server with its normal DNS resolution, WebSocket
and polling transports. No local app listener or local JWT signing was used.
For REST only, the harness selected DNS-advertised public IPv4 **216.24.57.16**;
the original hostname/SNI and normal TLS verification were retained. This is a
record of that check, not a permanent address recommendation for clients.

Created **three marked Tracks** through Render: A's public/private Tracks and B's
public Track (initially two public, one private). HTTPS placeholder audio URLs
created no Cloudinary assets. No DDL, production fault injection, restart,
application instrumentation or direct metadata mutation was introduced.

| Group | Actual Render result |
| --- | --- |
| Accounts/auth/transports | Two accounts and /auth/me matched Atlas. Invalid, empty and null tokens rejected with UNAUTHENTICATED. Configured-Origin WebSocket/polling connections succeeded; disallowed Origin was also independently confirmed as HTTP 403. |
| Public/private access | Guest/foreign private room and detail denied; owner allowed. Public list stayed public-only for guest/A/B, with initial filtered total=2. Guest Like REST required authentication. |
| Snapshot/event fields | Exact snapshot allowlist, numeric counters, UUID epoch and initial topic seq passed. Presence payload contained only Track/count/epoch/seq, without account data. |
| Presence | Three initial connections, fourth tab, duplicate joins/leaves, stale leave, room switching and disconnect counts passed. Multiple tabs counted separately. |
| Reconnect/rejoin | Transport close caused an actual client reconnect; it restored no room automatically. Explicit rejoin returned current count/Like snapshot. |
| Like idempotency/context | Repeated PUT/DELETE emitted only for real membership changes. REST isLiked/likesCount and Track artist/likedByMe remained correct for both accounts. Shared Like payload excluded identity/personal fields. |
| Concurrent Likes | Four concurrent PUTs from A/B/A/B produced two memberships/count=2 and two events. Two concurrent A Unlikes removed A once; B remained liked and count=1. Observed Like seq was exactly 1..5 across the full cycle. |
| Invalid/no-ACK events | Six malformed payloads returned INVALID_PAYLOAD. No-ACK join was ignored; uppercase ID normalized. |
| Concurrent switches | Concurrent moves and opposite room switches retained one room per socket, expected counts and independent Track scope. |
| Private transition | PATCH-private plus concurrent join evicted guest/foreign sockets with NOT_FOUND; subsequent joins/details remained denied. Owner stayed with count=1. Own list retained both Tracks; public filtered total fell to 1. |
| DELETE/cascade | DELETE plus concurrent owner join revoked owner after success; further join returned NOT_FOUND. Track and the remaining fixture Like were gone; own-list total fell to 1 and B's public room remained usable. |
| Lifecycle/REST/storage | Last leave/rejoin created a fresh epoch with count/listenersSeq=1, likesSeq=0. NUL/bad-sort/client-owner/repeated-page queries returned 400, invalid list token 401. Stored remaining counters matched memberships; artist/likedByMe were absent from Track storage. |

### Network limitations and separate earlier attempts

The successful run needed **four Socket.IO connection retries** and **five curl
timeout retries** (one POST and four GET attempts). Curl recorded zero request and
upload bytes for all five failed attempts; POST was retried only under that
condition, without replaying an uncertain mutation. These transport failures are
retained in the local report and are not additional passing API responses/tests.

Three earlier scoped-run reports remain failed, each with verified zero fixtures,
unchanged main/data/index fingerprints and DB disconnect. The first passed six
groups, then stopped on an unclassified request Error in concurrent Likes; no
application failure diagnosis is inferred from that Error. Two later runs stopped
at registration HTTPS ETIMEDOUT with zero HTTP responses. Additional preflight
transport/Atlas failures occurred before fixture creation. These attempts are not
combined into the final 12/12 groups or the automated test counts.

### Cleanup, scope and Git

Cleanup was bounded by manifest IDs, exact markers/titles/descriptions, owners and
account identities. Foreign Likes would block cleanup. Missing Track fixtures
still allowed bounded fixture-Like recovery. **Zero fixture Users/Tracks/Likes
remain**; all preexisting User/Track/Like fingerprints, protected main account and
index catalogs matched. DB returned to **1 User, 0 Tracks, 0 Likes**. All **26**
preexisting handoff/report files retained hashes. Harness sockets disconnected;
DB disconnected in finally. Remote internal timer/map counts were not exposed and
are not claimed inspected. The temporary harness was removed; reports remain
ignored/local and this summary is readable independently on GitHub.

Natural JWT expiry, transaction retry/rollback, postcommit publisher failure,
process shutdown/restart and rate/pending bounds were **not** exercised on Render.
Earlier separate repository runs remain **37 realtime**, **317 Track**, **51 Like**
and **59 upload** tests, plus the prior **8/8 local HTTP/Socket/Atlas groups**.
No automated tests were rerun for this documentation-only release verification,
and external review probes are not counted as repository automated tests.
Configured-Origin checks are not proof of Phuc's browser/Vercel integration.
MVP still requires one process/instance; no multi-instance, load or playback test
is claimed. Epoch/seq remain best effort, not durable delivery.

After verified cleanup, tracked working tree/staging were clean. Sequential fetch,
main ff-only origin/main, dev ff-only origin/dev, dev ff-only main and normal
non-force dev push succeeded. **main/dev/origin/main/origin/dev all equal
86aa3cb**; current branch is **dev**. Four release-document updates are left
uncommitted for the next authorized documentation commit. No PR merge or deployment
was performed by this verification.

## Track realtime MVP (October 19, 2026; pre-release local checkpoint)

The following records the earlier checkpoint. The release/Render results above
supersede its then-uncommitted/unreleased statements; the local evidence remains
separate and unchanged.

Branch: `feature/track-realtime`, based on synchronized dev/main **72424fa**.
Commit **f3e54d0** separately records the four My Tracks Render documents with
`docs: record My Tracks deployment verification`. Realtime feature changes remain
uncommitted for review. No feature push, merge, deployment or Render realtime check
has occurred. The earlier My Tracks Render results below remain valid.

**Backend event proposal, Draft; not group-approved:**
[REALTIME_EVENTS.md](REALTIME_EVENTS.md) defines events/ACKs, permissions,
epoch/topic sequence rules, stale ACK handling and client reconnect/rejoin.
The Track/Stem contract also remains Draft, awaiting Phuc. Socket.IO 4.8.4 shares
the HTTP server; socket.io-client 4.8.4 is a development/test dependency.

- Guests join public Tracks; owners also join private Tracks. Supplied invalid
  tokens reject handshake. Token expiry removes membership/disconnects, with timer
  cleanup. Join rechecks identity/access; no private User fields are broadcast.
- One `track:{trackId}` room/socket, idempotent join/leave and connection counts
  (multiple tabs count separately, not active audio playback). Reconnect requires
  explicit rejoin and a snapshot. Epoch/seq are not durable delivery or DB versions.
- Join and relevant mutations coordinate per Track, with socket-local request
  ordering and no nested Track locks. Different Tracks proceed independently;
  failed operations release queue entries. Disconnect/shutdown clean membership,
  timers and pending lookups; no ghost room after a completed disconnect.
- REST Like/Unlike and responses stay unchanged. Only actual committed membership
  changes emit `like:updated`. PATCH-private and DELETE revoke room access after
  commit. Existing transaction sessions, sequential queries and Like cascade remain.
  No emit occurs inside a transaction callback. Retry/rollback cannot publish;
  postcommit publish failure cannot fail/rerun a committed REST mutation.
- Single process/instance only, default in-memory adapter. No Redis/outbox,
  cross-instance coordination, replay or playback heartbeat. Thirty-second client
  resync is only a proposal. Direct DB writes and overlapping deploy processes are
  outside coherent realtime coverage. Shutdown handles SIGTERM/SIGINT with a
  20-second deadline. No additional indexes or Atlas DDL were introduced.

### Actual verification and cleanup

Automated regression runs passed separately: **317 Track tests**, **51 Like
tests**, **59 upload tests**, and **37 realtime tests**. Realtime loopback/mutation tests cover auth/access,
expiry, tab counts, idempotency, reconnect, concurrent switching/join/revocation,
rate/pending bounds, queue error recovery, retry/rollback, postcommit notification
failure and shutdown, including shutdown during DB/index startup (no late listener).
The first disconnect race test used a fixed delay and was corrected to wait for
the server disconnect event; a concurrent ACK test was corrected to avoid assuming
arrival order across separate sockets. These were test synchronization fixes.

**Local HTTP + Socket.IO + real Atlas passed 8/8 groups**, **18 HTTP responses**,
on October 19, **09:20:58-09:21:17 Asia/Saigon**
(02:20:58-02:21:17 UTC), marker `sf-context-20261019022058-201ba2d3`:

| Group | Actual result |
| --- | --- |
| Auth/access | Real JWT/User lookup; bad token rejected; guest/foreign private denied, owner allowed; HTTP identity matched Atlas. |
| Presence | Three connections, duplicate joins and shared HTTP/Socket listener passed. |
| Like idempotency | PUT/DELETE changed events/count exactly once; repeated requests emitted nothing; exact shared-state payload allowlist passed. |
| Concurrent Likes/context | Two-account concurrent Likes yielded count=2, two memberships and monotonic event seq; guest/owner likedByMe stayed correct. |
| Real rollback | Harness-local transaction wrapper aborted AFTER real Unlike/PATCH/DELETE operations; DB Track/two Likes and room count remained unchanged, with no Like event or revocation. No fault injection was added to application/production code. |
| Reconnect | Removed connection reduced count; reconnect restored no room automatically; explicit join returned current count/likes snapshot. |
| Privacy/concurrent join | Committed PATCH-private evicted guest/foreign connections; concurrent join could not retain foreign membership; owner stayed, HTTP private scope and artist/likedByMe were preserved. |
| DELETE/cascade | Committed deletion removed owner membership and both Likes; further join returned NOT_FOUND; public list and another public room remained usable. |

Cleanup used exact fixture IDs, marker/title/description, owners and account
identities. Foreign Likes would block cleanup; missing Track fixtures still allow
bounded orphan-Like removal. **Zero fixture Users/Tracks/Likes remain.**
Before/after fingerprints matched every preexisting User/Track/Like, protected
main account and index catalog. Runtime ended with zero rooms, clients, timers
and members; DB disconnected in finally. DNS_SERVERS was honored, automatic
index/collection creation disabled, and no Cloudinary assets were created.
The initial sandbox connection attempt failed before setup (zero fixture IDs);
the authorized network retry produced the successful results above.

Nonsecret JSON reports remain ignored/local; this GitHub-readable summary is
independent of them. Temporary harness/logs were removed. Existing handoff files
were preserved. **Render realtime is NOT verified.** Remaining integration work:
Phuc's Draft event review, frontend reconnect/stale ACK behavior and real deployment
checks. No collection, multi-instance or unrelated feature was implemented.

## Released My Tracks feature (October 19, 2026)

**Actual Render verification passed 10/10 groups**, followed by verified fixture
cleanup and fast-forward-only branch synchronization. Feature commit **cbbdb17**
was merged through **PR #40** (feature -> dev, 5bd54e4) and **PR #41** (dev -> main).
Release/Live commit: **72424fa2efb7aebbb265c3f952ad1e7fa30576a1**. Nguyen confirmed
Live 72424fa in Render Dashboard. Health/Swagger do not expose a build SHA, so this
attribution is based on that confirmation rather than inferred from API health
or Git state. The Track/Stem contract remains **Draft**, pending Phuc's review.

### Actual Render My Tracks verification and cleanup

Target: https://stemforge-server.onrender.com. Fixture lifecycle:
**October 19, 02:32:28-02:32:56 Asia/Saigon**
(October 18, 19:32:28-19:32:56 UTC), marker
`sf-context-20261018193228-8729321f`. The run recorded **95 HTTPS responses**,
including three preflight responses before fixture setup. A separate read-only
preflight invocation made three additional requests. These are separate from the
earlier automated tests and local HTTP/Atlas verification totals below.

All application requests used the real Render API. Two disposable accounts
registered/logged in through Render and passed /auth/me; their exact identities
matched the privately configured Atlas before Track creation. Tokens/passwords
stayed in memory. No local app listener, locally signed token, production query
instrumentation, fault injection or Cloudinary assets were used. DNS_SERVERS was
honored and automatic index/collection creation was disabled for direct DB access.

Created **15 marked Tracks: 13 for A and two for B**, initially seven public and
eight private. Placeholder HTTPS audio URLs required no uploads. Exact fixture
selectors bounded timestamp updates for ordering ties and a marked account avatar
update for null/HTTPS author output. Four initial Like memberships came through
Render; a subsequent Like/Unlike cycle preserved the other account's membership.

| Group | Actual Render result |
| --- | --- |
| Authentication/setup | Missing token, invalid Bearer and malformed Basic returned 401/no-store. Both accounts registered/logged in and passed /auth/me with exact Atlas identity checks. Expired/missing-account token cases remain covered by earlier local tests; they were not claimed as new Render checks. |
| Empty account | Both initially empty accounts returned zero data/total/totalPages. B still returned zero after A owned 13 Tracks. |
| Owner scope | A returned exactly its 13 public/private Tracks; B returned only its two. Defaults were page=1/limit=12/total=13/totalPages=2 for A. limit=100 returned all owned Tracks. |
| Ordering/pagination | createdAt DESC and tied _id DESC matched. Seven pages at limit=2 returned 13 nonoverlapping IDs. Default page 2 and beyond-last page retained the owner total. |
| Viewer context | Exact artist allowlist and null/HTTPS avatars passed. Own-private Like state was true; another account's Like did not set A's likedByMe. Liking B's public Track did not add it to A's owned list. Like/Unlike changed A's state while B's membership and final count=1 remained. |
| Public regression | Guest/A/B public lists in newest/mostLiked modes excluded all private Tracks and returned the seven expected public fixtures, with correct viewer context. Combined title/tag/genre/key/equal-BPM filtering also returned seven. |
| Invalid queries | All 24 scope/filter/operator/unsupported/repeated/empty/bad-pagination cases returned 400/no-store, including artistId values for self/other and nested forms. No production query instrumentation was added; the earlier local command observations establish the pre-query validation boundary. |
| Private access | Own-private detail stayed 200; foreign/guest private detail stayed 404. B changed its only public Track to private: mine still returned two Tracks/total=2, and the public fixture total fell from seven to six. |
| Swagger | Required Bearer, only page/limit, defaults/limits, TrackListResponse and 400/401 handling matched. Shared total/totalPages descriptions use endpoint access scope and filters, covering the pre-commit P3 documentation fix. |
| Storage | Stored counters matched actual memberships; artist/likedByMe were absent from all 15 stored Track fixtures. No DDL was performed. |

**All ten groups passed; none failed or remained blocked.** Cleanup was restricted
to manifest IDs, marker/title/description, owners and exact account identities.
Track/Like deletion shared one session sequentially per transaction, including
bounded orphan-Like handling; foreign Likes would block deletion. Account cleanup
required zero remaining owned Tracks/Likes. **Zero fixture Users, Tracks or Likes
remain.** All preexisting User/Track/Like data, the protected main account and
index catalogs matched before/after fingerprints. The database returned to
1 User, 0 Tracks and 0 Likes. DB disconnected in finally (dbDisconnected=true).
The temporary harness was removed; its nonsecret report remains ignored/local.
This summary is independent of that file on GitHub. No application code changed.

After verified cleanup, tracked working tree/staging were clean. Synchronization
used fetch, main ff-only origin/main, dev ff-only origin/dev, dev ff-only main,
then a normal non-force push of dev. **main/dev/origin/main/origin/dev now all
equal 72424fa**; current branch is **dev**. All 20 previously fingerprinted
handoff/local-report files retained their hashes. No PR merge or deployment was
performed by this check. At that checkpoint four documentation updates were
pending; they are now preserved in **f3e54d0** (see realtime preparation above).

## Local My Tracks feature (October 19, 2026)

At the local checkpoint, **feature/my-tracks** was created from synchronized dev/main/origin
559222a. The four Render tag/sort verification documents were preserved and
committed separately as **76ebe96**, `docs: record tag filtering and sorting
deployment verification`, before feature edits. Handoff files and local reports
were preserved. That checkpoint preceded deployment/Render testing; the released
verification above now supersedes its deployment state. Contract remains
**Draft**, awaiting Phuc's final review.

### Design and implemented behavior

- GET /api/tracks/mine uses mandatory authenticate and an additional controller
  guard. The only scope is {artistId:req.user._id}, including public/private
  Tracks belonging to that account; artistId from clients cannot select scope.
- Only page/limit are supported. All other parameters, including visibility,
  artistId, discovery filters and sort, return 400. Existing pagination defaults
  (1/12), positive integer parsing, limit 1-100 and safe-offset checks are reused.
- Ordering is fixed createdAt DESC, _id DESC. Both find/count receive the same
  owner condition. An account without Tracks gets total=0/totalPages=0; empty
  beyond-last pages retain the correct owner total.
- Public GET /api/tracks still uses its existing public-only validator and
  optional authentication. Mine does not reuse that isPublic=true filter.
  Pagination/query execution/enrichment are shared behind the separate scopes.
- /mine is registered before / and /:trackId. The existing TrackListResponse,
  public artist allowlist, per-account likedByMe and no-store policy are retained.
  Page enrichment is batched and empty pages skip author/membership queries.
- No schema, index, startup or dependency changes. Collection/Socket.IO are out
  of scope; an owned-Track list does not decide the collection design.

### Verification and cleanup

**317/317 Track tests, 51/51 Like tests and 59/59 upload tests passed** on this
code snapshot. Added 34 controller/HTTP tests covering auth,
owner-only scope, public/private visibility, foreign-owner exclusion, empty
accounts/pages, pagination/errors, viewer state, batch queries and Swagger/route
priority. Public-list/filter/NUL/write/Like regression tests remain passing.
Historical 399-test/tag-sort and index-script results below are separate runs,
not added into this feature's totals. git diff --check passed.

Pre-commit review against origin/dev 559222a found one P3 documentation issue:
the shared TrackListResponse pagination descriptions referred only to public
Tracks, although mine includes private owned Tracks. Both descriptions now refer
to the endpoint's access scope and filters. No runtime changes were needed.
After that fix, 11/11 targeted mine/public-regression/Swagger HTTP tests passed;
the full suites and Atlas run were not repeated. No remaining blocker was found
in the reviewed auth/scope/pagination/query/enrichment/documentation paths.

Real local HTTP against configured Atlas: **October 19, 02:07:05-02:07:32
Asia/Saigon** (October 18, 19:07:05-19:07:32 UTC), marker
`sf-context-20261018190705-cc659665`. Used an ephemeral loopback listener, private
environment configuration and DNS_SERVERS; autoIndex/autoCreate were disabled.
No Render requests, Cloudinary assets or fault injection were used. Tokens and
passwords stayed in memory; evidence contains no copies of preexisting User data.

**10/10 groups passed, 82 real HTTP responses:**

| Group | Actual result |
| --- | --- |
| Fixture auth/setup | Two marked accounts registered/logged in locally, passed /auth/me and matched exact Atlas identities; placeholder HTTPS/null avatars exercised author output. |
| Authentication | Missing/Bearer-invalid/Basic-invalid/expired/missing-account tokens all returned 401 with no-store and no Track list/count query (five cases). |
| Fixtures/empty owner | Created 13 owned Tracks for account A and confirmed account B still had zero Tracks/total. Then created two for B: 15 total, seven public/eight private. Four real initial Like memberships were created, including private-own and foreign-public Likes. |
| Owner/context | A saw exactly its 13 public/private Tracks, B only its two. A's Like of B's public Track did not add it to mine. Exact artist allowlist and current-account membership, rather than global count, passed. Defaults were page=1/limit=12/total=13/totalPages=2. |
| Ordering/pages | Equal fixture timestamps used _id DESC. Seven pages at limit=2 returned 13 nonoverlapping IDs; default page 2 and beyond-last page retained total. limit=100 also passed. |
| Like cycle | A liked/unliked its public Track already liked by B; A's state changed true/false and final global count stayed 1, preserving B's membership. |
| Public regression | Guest/A/B lists in newest/mostLiked modes returned exactly seven public fixtures, excluding all private Tracks. Own-private detail stayed 200; foreign-private details stayed 404. |
| Invalid queries | All 22 owner/filter/operator/unsupported/repeated/bad-pagination cases returned 400 before Track/count/membership reads. Authentication order remained unchanged. |
| Real DB commands | One Track find, one count aggregate with identical owner filter, fixed sort, one author batch and one membership batch restricted to current user/page IDs. Empty pages performed zero enrichment reads. |
| Swagger/storage | HTTP Swagger required Bearer, exposed only page/limit and reused TrackListResponse. Computed artist/likedByMe were absent from stored fixtures. |

Cleanup used exact manifest IDs, marker/title/description, owners and account
identities. Track/Like removal shared one session sequentially per transaction,
handled missing parents within fixture scope and refused foreign Likes. Account
deletion required zero remaining owned Tracks/Likes. **Zero fixture Users, Tracks
or Likes remain**. Before/after fingerprints matched all preexisting data, the
protected main account and index catalogs. The database returned to 1 User,
0 Tracks, 0 Likes. HTTP listener closed and DB disconnected in finally; both flags
are true in the ignored local report. The spent harness was removed. The report
is local/ignored and this summary is independent of that file on GitHub.

## Released tag and sort feature (October 19, 2026)

**Actual Render verification passed 12/12 groups**, followed by verified cleanup
and fast-forward-only main/dev synchronization. Feature commit **bb93082** was
merged through **PR #38** (feature -> dev, 2094846) and **PR #39** (dev -> main).
Release/Live commit: **559222ac47f197b1214f083d862818fdc3ccaa16**.
Nguyen explicitly confirmed Live 559222a in Render Dashboard. Health/Swagger do
not expose a build SHA; this deployment attribution comes from that confirmation,
not from inferring a SHA from health or branch state alone. The overall
Track/Stem contract remains **Draft**, pending Phuc's final review.

### Actual Render tag/sort verification and cleanup

Target: https://stemforge-server.onrender.com. Fixture lifecycle:
**October 19, 01:42:04-01:42:35 Asia/Saigon**
(October 18, 18:42:04-18:42:35 UTC), marker
`sf-context-20261018184204-0464c085`. All feature requests used the actual Render
HTTPS API; there was no local app listener or locally signed JWT. The run recorded
**134 HTTPS responses, including five preflight responses before fixture setup**.
A separate read-only preflight invocation made five additional requests. Neither
count is an automated-test total.

Private environment configuration and DNS_SERVERS were honored. Before writes,
preflight verified Render health, nine deployed query parameters, mostLiked 200,
the exact NUL validation message, invalid-token 401, the configured Atlas project,
protected account and required indexes. Two marked accounts registered/logged in
through Render and passed /auth/me; their exact IDs/email/username matched the
configured Atlas before Track creation. Tokens/passwords stayed in memory.

Created **14 marked Tracks: 13 public and one private**, with placeholder HTTPS
audio URLs only. Nine initial Like memberships were created through Render.
Controlled fixture timestamps exercised tie ordering; one fixture avatar was set
to a placeholder HTTPS URL and the other remained null. Both updates were scoped
to exact fixture identities. No preexisting data was modified.

| Group | Actual Render result |
| --- | --- |
| Setup/authentication | Both accounts, /auth/me, 14 POST responses, nine Like memberships and private PATCH passed; exact Atlas identity and public author fields verified. |
| Deployed Swagger | Nine parameters, tag limit=100, newest/mostLiked enum/default, NUL rejection and 400/401 documentation matched. |
| Default/newest | Unfiltered default page=1/limit=12, total=13/totalPages=2 and page 2 matched public data in createdAt/_id DESC order. Omitted and explicit newest gave identical marked results. |
| Literal tag | Six exact public element matches, case-insensitivity and trimming passed. Near/suffix and split-element tags were excluded; regex metacharacters remained literal. A 100-character tag and textual backslash-u0000/percent-00 tag matched. Accent distinctions remained. |
| AND filters | Tag with title/genre/key and equal inclusive 128/128.0 BPM bounds returned exactly four expected Tracks in both modes. Conflicting genre returned zero. One-sided bounds retained exact boundary values. |
| MostLiked/ties | Expected counters 2,2,2,1,0,0 were ordered by likesCount DESC, then createdAt DESC, then _id DESC for equal count/time. |
| Pagination/total | Both modes returned total=6, limit=2, totalPages=3; pages 1-3 had exact nonoverlapping IDs. Page 4 was empty with total unchanged. Conflicting tag gave empty data/zero total. |
| Visibility/auth | Guest/owner/other lists in both modes excluded the popular private fixture; its exact-title search returned zero even to owner. Private detail remained owner 200, guest/other 404. Invalid Bearer/Basic authorization returned 401 in both modes. |
| artist/likedByMe | Exact public artist allowlist, null/HTTPS avatars, guest=false and independent account membership passed. Another account's Like and the first account's Unlike changed counter/ranking and viewer state correctly while filtered total stayed constant. |
| Invalid queries | All 21 empty/overlong/repeated/array/operator/unsupported tag/sort/query, invalid BPM and pagination cases returned 400. |
| NUL validation | All 20 actual %00 requests across q/genre/key/tag returned 400 with the exact field-specific NUL message. Four ordinary-regex/textual-NUL controls returned 200. This verifies production status/messages; no production DB instrumentation was added. The earlier mock HTTP tests establish the pre-query boundary. |
| Index/storage | Exact public_tracks_most_liked keys/options verified. Read-only unhinted public-only mostLiked explain with fixtures chose LIMIT -> FETCH -> IXSCAN on that index, with no SORT. Stored counters matched memberships; artist/likedByMe were absent from stored Tracks. No DDL performed. |

**All 12 groups passed; no failed or blocked group.** Cleanup used the manifest's
exact IDs, marker/title/description, owner and account identities. Track/Like
removal used the same session sequentially in each transaction; foreign Likes
would refuse cleanup, and missing-parent fixture Likes were within the same
bounded scope. Account deletion required zero remaining owned Tracks or Likes.
Final counts: **zero fixture Users, Tracks and Likes**. Before/after fingerprints
matched for all preexisting User/Track/Like records, the protected main account,
and all old index catalogs. The project remained at 1 User, 0 Tracks, 0 Likes.
The intentional mostLiked index was retained, with all four Track indexes intact.
DB disconnected in finally (dbDisconnected=true). No Cloudinary assets, production
fault injection or application changes were introduced. This small-fixture check
is not a load benchmark.

The nonsecret generated report stays ignored/local; this summary is sufficient
on GitHub without it. The spent harness was removed. After cleanup, tracked
working tree/index were clean before synchronization. All 19 fingerprinted
handoff/local-report files retained their hashes. Synchronization used fetch,
main ff-only origin/main, dev ff-only origin/dev, dev ff-only main, then a normal
non-force push of dev. **main/dev/origin/main/origin/dev now all equal 559222a**;
the branch at that checkpoint was **dev**. No PR was merged by that verification
workflow. The four documentation updates were subsequently committed as 76ebe96
before the local My Tracks feature above.

## Local tag and sort feature checkpoint (October 19, 2026)

At the local checkpoint, branch `feature/track-tags-sort` was created from dev `8691027`.
Four existing Render-verification documents were preserved and committed
separately as **a3348d4**, `docs: record Track search deployment verification`,
before feature edits. Handoff files and ignored reports remain preserved. Tag/sort
was prepared for feature -> dev -> main PRs and had not been deployed/tested on
Render at that checkpoint. The released verification above supersedes that state.
The overall Track/Stem contract remains **Draft**, not approved.

### Behavior and compatibility

- Singular tag matches one full element of tags using escaped literal regex,
  case-insensitive and accent-sensitive. It is trimmed, nonempty, and at most
  100 characters before trimming, exactly like genre/key. It does not match
  substrings or combine separate array elements. Plural tags is still rejected.
- sort accepts only exact case-sensitive newest or mostLiked. Omission means
  newest: createdAt DESC, _id DESC. mostLiked: likesCount DESC, createdAt DESC,
  _id DESC. Blank, padded, repeated, nested/operator and unknown values return
  400. Sort clauses are selected from predefined keys/directions.
- Tag combines with q/genre/key/BPM and isPublic=true using AND. One filter is
  shared by data and total; sort is separate and does not change total. Existing
  pagination, wrappers, public-only visibility (also for owners), optional
  authentication, no-store, artist/likedByMe and Like/write behavior are retained.
- No data fields, dependency or response schema changed; the Track model adds
  one index declaration. Ordering is deterministic for fixed data. Changing Like
  counts between requests can move records between offset-based pages.

### Index assessment

Declared nonunique index `public_tracks_most_liked`:
`{isPublic:1, likesCount:-1, createdAt:-1, _id:-1}`. Existing owner/newest indexes
are retained. The public equality prefix and complete ranking keys support the
new sort; combined metadata/range filters can still require filtering. Like
updates incur index-maintenance/storage cost. No tag multikey/collation index is
added because case-insensitive regex is not collation-aware. Sources:
[compound sort](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/sort-order/),
[regex index limitations](https://www.mongodb.com/docs/manual/reference/operator/query/regex/).

The earlier HTTP fixture run found **the new index absent**, with a blocking SORT.
That run set autoIndex=false/autoCreate=false, performed no DDL, and preserved the
index catalog. Its evidence remains unchanged. The subsequent authorized index
provisioning below deliberately adds persistent database metadata.

### Explicit index provisioning (October 19, 2026)

Code inspection: src/config/database.js passes credentials without overriding
autoIndex/autoCreate. Installed Mongoose defaults both to true and Model.init()
ensures indexes when enabled. src/server.js imports app/models before connecting
and explicitly waits only for TrackLike.init(), not Track.init(); HTTP readiness
does not prove that the new Track index is ready. No startup/application behavior
was changed for provisioning.

Reusable script: scripts/ensure-track-most-liked-index.js. Default invocation is
read-only inspection; --apply creates only the exact named schema declaration.
Automatic DDL is disabled in the script. It honors DNS_SERVERS, loads credentials
privately, requires the configured database name to match, verifies project
collections/protected account, refuses name/key/options or equivalent-key alias
conflicts, compares data and existing-index fingerprints, and disconnects in
finally. It does not use syncIndexes, dropIndex, data writes or cleanup deletion.
See README Discovery indexes for deployment commands and conflict handling.

**Actual shared-project Atlas results, 01:02:04-01:02:23 Asia/Saigon**
(October 18, 18:02:04-18:02:23 UTC):

| Operation | Actual result |
| --- | --- |
| Read-only preflight | Configured DB identity, three project collections and protected main account verified. Index absent; Track catalog stayed at 3. Unhinted public-only mostLiked plan: SORT -> FETCH -> IXSCAN on isPublic_1_createdAt_-1__id_-1. |
| First --apply | Created exactly public_tracks_most_liked; Track catalog 3 -> 4. Actual ordered keys: isPublic:1, likesCount:-1, createdAt:-1, _id:-1; name matches, v=2. No unique, sparse, partial, hidden, TTL or collation override. |
| Repeat --apply | Index already valid; created=false, catalog 4 -> 4, no duplicate/additional index. |
| Actual explain after both apply runs | find({isPublic:true}), sort likesCount/createdAt/_id DESC, limit 12, queryPlanner, no hint. Winning plan LIMIT -> FETCH -> IXSCAN on public_tracks_most_liked, with no SORT stage. No application hint added. |
| Preservation | All preexisting User/Track/Like data fingerprints and all old indexes matched in all three runs. Only the intended index was added in the first apply; no other catalog changes. Main account intact; counts remained 1 User, 0 Tracks, 0 Likes. |
| Resources/evidence | No fixture data, assets, fault injection or temporary harness created. All three runs recorded dbDisconnected=true. Reports remain ignored/local and contain no credentials or copies of User records. |

Local report markers, retained without modifying earlier HTTP evidence:
sf-context-20261018180204-38693eaa (inspect),
sf-context-20261018180214-96dcee24 (create),
sf-context-20261018180221-a89ea99c (repeat).
The **index addition is intentional and retained**, with existing data/indexes
preserved. This verifies the actual configured shared database, not another
environment. Empty Track data means this is not a performance/load benchmark;
combined metadata/range filters can choose other plans. Tag/sort deployment and
Render verification were pending at that checkpoint; see the released results above.
The contract remains Draft.

**9/9 focused utility tests passed**, plus node --check and git diff --check:
read-only absence, exact creation, repeat no-op, key-order/direction conflict,
semantic options conflict, equivalent-key alias, schema drift, server defaults,
DDL failure and old-index preservation. No source/startup changes were made in
this index follow-up, so the existing 399 application/recovery tests were not
rerun. The reusable script and its tests are the only new feature files here.

### Automated and real HTTP verification

Before the NUL follow-up, **399/399 automated tests passed:** Tracks 263,
Likes 51, uploads 59, recovery 26.
Added 27 tests for literal tag/element matching, combined filters, query limits,
sort allowlisting/defaults, total/pagination/viewer preservation and additive
index declaration. The HTTP mock now simulates declared ordering; existing
expectations were corrected to respect descending _id for tied timestamps.

NUL review follow-up: q/genre/key/tag now reject actual U+0000 with HTTP 400
before list/count/enrichment queries; the character is not removed. Literal
escaping, trimming and case-insensitivity are unchanged, including acceptance of
the textual backslash-u0000 sequence and literal percent-00 text. Added 20 tests
across validator/controller/routes. The focused suite passed **132/132** and
the full npm run test:tracks suite passed **283/283**. Through real loopback HTTP,
20 guest requests containing encoded %00 (alone, leading, embedded, trailing or
with surrounding spaces) returned the exact validation message, with zero calls
to Track.find/countDocuments, User.find/findById or TrackLike.find. Four HTTP
controls with ordinary regex metacharacters/textual NUL representations returned
200 and forwarded the expected escaped filters. Database methods were mocked to
prove the boundary; no Atlas/Render access or fixture data was needed. Existing
authentication order remains unchanged. Swagger documents NUL rejection; this
follow-up is included in feature/track-tags-sort. Earlier Atlas/HTTP reports remain historical.

First local attempt: **October 19, 00:33:16-00:33:34 Asia/Saigon**, marker
`sf-context-20261018173316-87495a01` (UTC marker date is October 18). Nine HTTP
behavior groups passed, but the command-observer group failed with
`Actual sort mismatch`: the harness JSON-stringified the driver's Map as {}.
Driver source/formatSort inspection confirmed the representation issue. Index
assessment had not run. This report remains failed (10/11 groups completed);
cleanup had zero remaining fixtures, all preexisting data/main account and Track
indexes matched, and DB disconnected. No application fix was needed.

Corrected only the disposable harness's Map observation, then reran everything
with a fresh marker **sf-context-20261018173540-9a87cc10**:
**October 19, 00:35:40-00:35:56 Asia/Saigon** (October 18, 17:35:40-17:35:56 UTC).
The current app used an ephemeral loopback HTTP listener with real Atlas and
private environment configuration, honoring DNS_SERVERS. No Render requests,
Cloudinary assets or production fault injection were used.

**11/11 groups passed, 90 real HTTP responses:**

| Check | Actual result |
| --- | --- |
| Fixture setup | Two marked accounts and ten HTTP-created Tracks; nine real Like memberships, controlled fixture timestamps and one popular Track switched private. No fabricated counters. |
| Tag matching | Regex metacharacters were literal; mixed case/trim passed. Near values and split elements did not match; 100-character tag accepted; operator-looking string treated literally. |
| Combined filters | Tag with title, genre/key and inclusive BPM bounds returned five expected public Tracks; conflicting predicates returned empty data and zero total. |
| Default/newest | Omitted and explicit newest returned identical timestamp/_id-descending order and pagination. |
| MostLiked/ties | Real count=2 outranked count=1/0; equal counts used createdAt, and equal count/time used _id. |
| Pagination/total | Both modes returned total=6/totalPages=3 for the same tag filter (limit=2). Three pages had exact nonoverlapping IDs; beyond-last page was empty with total unchanged. |
| Privacy/auth | Guest/owner/other lists in both modes excluded the popular private fixture. Matching its title returned zero even to owner. Detail remained owner 200 and other-user 404. |
| Response context | Public artist allowlist and independent viewer Like state stayed correct, including paged results. Unlike changed ranking and current viewer state while total and another account's membership stayed correct. |
| Invalid queries | All 21 invalid tag/sort/other-query cases returned 400; invalid token returned 401 for each sort. |
| Commands/Swagger | Real find/count filters matched for both modes; normalized sort Maps had the declared order and were absent from filters. Swagger exposed nine supported parameters and exact sort enum/default. |
| Index assessment | New declaration present in code; physical index absent on shared Atlas, blocking SORT observed, automatic DDL disabled, old index catalog preserved. |

Both generated JSON reports remain ignored/local, without tokens, passwords or
copies of preexisting User documents; this summary is self-contained on GitHub.
Cleanup was restricted to manifest IDs, marker/description/title and owner or
exact marked account identity. Track and fixture-Like removal used one session
sequentially per transaction and refused foreign/unmarked records. **Zero fixture
Users, Tracks or Likes remain**. Before/after fingerprints for all preexisting
User/Track/Like records and the protected main account matched, as did the Track
index catalog. HTTP listener closed and dbDisconnected=true recorded in finally.
The spent harness was removed. Feature release was pending at that local
checkpoint; it subsequently passed the Render verification above.

## Released search/filters feature (October 18, 2026)

**Actual Render search/filter verification passed 10/10 groups**, followed by
verified fixture cleanup and main/dev synchronization. Feature commit `3dc0e26`
was merged through PR #36 (feature -> dev) and PR #37 (dev -> main).
The release/Live commit is **`869102741d4453253deabbdd4e1939f5df6ec79c`**.
Nguyen explicitly confirmed Live `8691027` in Render Dashboard during this check.
The API health response does not expose a build SHA; public GitHub deployment
metadata supplied no SHA attestation, so the Live SHA is attributed to that
Dashboard confirmation rather than inferred from health or branch state alone.

### Actual Render search/filter verification and cleanup (October 18, 2026)

Target: https://stemforge-server.onrender.com. Executed
**20:59:58-21:00:19 Asia/Saigon** (13:59:58-14:00:19 UTC), marker
`sf-context-20261018135958-6694a6ec`. All feature requests used the real Render
HTTPS API. Two disposable accounts registered and logged in through Render;
their tokens were validated with /auth/me and exact fixture identities matched
against privately configured Atlas before Track creation. Tokens/passwords
stayed in memory; no local JWT signing secret or application listener was used.
Read-only preflight verified health, the deployed Swagger's seven parameters,
400 for empty q, and 401 for an invalid supplied token before fixtures were made.

Created **two marked accounts and 14 Track fixtures: 13 public, one private**,
all through Render POST using placeholder HTTPS audio URLs. Only the marked
accounts' avatar fields were adjusted to exercise HTTPS/null artist avatars.
Three exact marked Tracks received the same fixture timestamp to verify the
secondary _id ordering. No existing records were modified.

**10/10 groups passed, zero failed or blocked:**

| Check | Actual Render result |
| --- | --- |
| Authentication/setup | Registration, login, /auth/me, exact Atlas identity and all 14 POST responses passed. Computed fields were absent from raw stored fixtures. |
| No filters/defaults | Default page=1/limit=12 and page 2 matched the actual public DB count and createdAt-desc/_id-desc order. The 13 public fixtures crossed the default page boundary; three tied timestamps exercised _id ordering. |
| q | Case-insensitive substrings and query trimming matched the expected IDs. Brackets, plus, parentheses, anchors, pipe and backslash were literal; wildcard-looking text did not expand matches. Accent distinctions were preserved. |
| genre/key | Case-insensitive, trimmed full-value matches for Electro (Live), A+ and URL-encoded C# passed. Similar longer genres/keys were excluded. |
| BPM | One-sided and two-sided ranges included exact boundaries. Fractional bounds, equal 130.5/130.50, and exact 80.25 matched correctly. |
| AND/data/total/pages | Combined title/genre/key/BPM returned exactly two expected IDs and total=2. Pages 1/2 (limit=1), beyond-last page, and conflicting conditions with data=[]/total=0/totalPages=0 passed. |
| Public/private | Guest, owner and other-account lists returned all 13 matching public fixtures and excluded the private fixture. Searching its exact title returned zero even for owner. Detail remained owner 200 and guest/other user 404. |
| artist/likedByMe | Both authors exposed exactly _id/username/avatarUrl, including HTTPS/null avatars. Guest false, each account's independent Like membership, combined-filter membership and Unlike state passed. |
| Invalid queries/auth | All 30 empty/overlong/repeated/object/operator/unsupported/bad-BPM/bad-pagination cases returned 400. Invalid Bearer and malformed Basic authorization returned 401. Tags/Like sorting remain unsupported. |
| Deployed Swagger | Exact parameter set, text/BPM limits, inclusive/AND/literal descriptions, response-only context fields, and 400/401 documentation matched. |

The ignored local JSON records **92 HTTP responses** during the fixture lifecycle,
plus four read-only preflight requests outside that counter. Verification has
expected/completedGroups=10 and status=passed; renderTested=true, cleanup and
preservation passed, and dbDisconnected=true. This versioned summary is readable
without the generated report; no JSON report is added to Git.

Cleanup removed only exact manifest Track IDs with matching title, marker,
description and owner IDs, and Likes restricted to fixture Track/account IDs.
Track/Like removal used the same transaction session sequentially. Foreign or
unmarked identities were refused; only the two exact marked accounts were
deleted after checking they owned no remaining Tracks/Likes. **Zero fixture Users,
Tracks or Likes remain.** Before/after fingerprints for every preexisting
User/Track/Like document and the protected main account matched. DB disconnected
in finally; the spent temporary harness was deleted. No Cloudinary assets,
secret files, application changes, production fault injection, tags or Like-sort
implementation were involved. Actual filter effects and data/total were verified
over HTTP; internal find/count command monitoring remains the earlier local
evidence. The previous 372 automated tests were not rerun for deployment/docs
verification because source, tests and dependencies were unchanged.

### Main/dev synchronization after search verification (October 18, 2026)

Tracked working tree was clean, and the tested feature tree matched released
main. After Render checks and cleanup, executed: switch main -> pull --ff-only
origin main -> switch dev -> pull --ff-only origin dev -> merge --ff-only main ->
push origin dev. All steps succeeded without conflicts, reset, force push or a
new merge commit. Remote refs were independently verified: local main/dev and
origin/main/dev all equal `869102741d4453253deabbdd4e1939f5df6ec79c`.

All 13 handoff/local-report files fingerprinted before synchronization retained
their hashes, including this run's report. Current branch: **dev**. Documentation
updates for that verification were subsequently committed as a3348d4 before the
tag/sort work above. The contract remains **Draft** awaiting Phuc's final review.
At that release checkpoint, tags and most-liked ordering were still next steps.

## Local search/filters feature (October 18, 2026)

Historical local verification checkpoint; the later Render results are above.

Branch: `feature/track-search-filters`, created from dev `d5501f1`. Existing
Render-verification documentation was preserved and committed separately as
`aa2e469` with message `docs: record Track response context deployment verification`.
Untracked handoff files and ignored reports were preserved. Search/filter code
was implemented and verified locally before its reviewed 11-file commit/push.
Search/filtering had not yet been deployed or checked on Render at that checkpoint.
The Track/Stem contract remains Draft pending Phuc's final review.

GET `/api/tracks` now supports:

- q: literal, case-insensitive title substring.
- genre/key: case-insensitive full-value literal matches, no enum or musical-key
  equivalence mapping. All three text values are trimmed, nonempty, at most 100
  characters before trimming, and accent-sensitive. Regex syntax is escaped.
- bpmMin/bpmMax: inclusive, optional one-sided bounds; equal bounds mean exact
  BPM. Accept positive finite plain decimals up to 32 characters, including
  fractional BPM. Reject exponent/hex notation, signs, whitespace, nonfinite or
  nonpositive values, and inverted ranges. Query numeric strings are converted
  to numbers; POST/PATCH still require actual JSON numbers as before.
- All conditions combine with AND and isPublic=true. One constructed filter is
  passed to both find and countDocuments. Existing pagination validation,
  createdAt/_id descending ordering, artist/likedByMe enrichment, public-only
  visibility (including owners), optional authentication, and no-store remain.
- Accept only page/limit/q/genre/key/bpmMin/bpmMax as scalar query parameters;
  repeated, nested/operator, empty, or unsupported values return 400. Unknown
  parameters were previously ignored; the new explicit allowlist returns 400.
  Invalid supplied authentication still returns 401 before query validation.

No model fields, response wrappers, indexes, dependencies, Like endpoint behavior,
or write/transaction paths changed. Bounded regex matching uses existing metadata;
this adds no relevance ranking or text index. **Tags and most-liked sorting remain
next steps** and are not accepted as query parameters yet.

### Automated search/filter verification

**372/372 tests passed, zero failures:** Tracks 236, Likes 51, uploads 59,
local recovery 26. Added 66 tests covering literal metacharacters and unsafe
inputs, case/full-value matching, lengths and BPM bounds, identical data/total
filters, sorting/pagination/viewer context, actual Express query parsing and
authentication, and Swagger parameters. Existing response/write/Like/upload and
recovery checks remain passing. These automated DB operations are mocked.

### Actual local HTTP + Atlas search verification

Executed **19:57:13-19:57:27 Asia/Saigon** (12:57:13-12:57:27 UTC), marker
`sf-context-20261018125713-4d6cb5a7`, using the current app on an ephemeral loopback
listener and private Atlas configuration, honoring DNS_SERVERS. The generated
local-only JSON is ignored; this summary contains the results independently.
No Render requests, Cloudinary assets, or production fault injection were used.

**10/10 groups passed, 72 real HTTP responses:**

| Check | Actual result |
| --- | --- |
| Fixture setup | Registered two marked users, validated tokens with /auth/me, and created nine Tracks over HTTP with HTTPS audio placeholders. |
| Literal/case/accent search | An entire title containing brackets, plus, parentheses, anchors, pipe, and backslash matched literally. Uppercase queries matched; Cafe did not match CafÃƒÂ©, while CAFÃƒâ€° did. Regex wildcard text did not expand matches. |
| Genre/key | Trimmed, case-insensitive exact matches worked for Electro (Live) and A+; similar longer genres/keys were excluded. |
| BPM | Inclusive endpoints, fractional 130.5, one-sided ranges, and equal bounds returned exactly the expected fixture IDs and totals. |
| AND | Title/genre/key/BPM combined correctly. Deliberately conflicting conditions yielded data=[]/total=0/totalPages=0. |
| Pagination/order | Two pages matched the actual createdAt/_id descending DB order. Total/totalPages remained correct, including beyond-last-page and unchanged no-filter defaults. |
| Viewer context | Both authors' exact public artist fields and guest false state passed. Each viewer's own Like membership, filtered membership, and Unlike response agreed. |
| Private access | The matching private fixture was absent even from its owner's filtered list; detail remained owner 200, guest/other user 404. |
| Invalid queries/auth | Empty/overlong/repeated/nested/operator/unsupported parameters, bad BPM ranges, and bad pagination returned 400. Invalid Bearer and malformed Basic authorization returned 401. |
| Actual DB filter/Swagger | MongoDB command monitoring observed identical Track find and count aggregate match filters for one combined HTTP request. Swagger exposed exactly the seven supported parameters. |

Cleanup used exact manifest IDs, owner IDs, title, marker/description, and marked
account identities; Track and fixture-Like removal shared one sequential
transaction session. Foreign/unmarked records were refused. **Zero fixture Users,
Tracks, or Likes remain**. Before/after fingerprints of all preexisting users,
Tracks, Likes and the protected main account matched. The HTTP listener closed
and dbDisconnected=true was recorded in finally. The spent temporary harness was
deleted; no secret/token or raw preexisting-user document was saved.

Swagger, README, proposal, and requirements coverage were updated. Static diff
checks passed. Deployment-verification documentation was committed separately;
the search/filter scope was then committed/pushed as 3dc0e26.
Application tests were not rerun during commit preparation because code was
unchanged; generated JSON reports and handoff artifacts remain outside the commit.

## Released feature: public artist and likedByMe (October 18, 2026)

Status: implemented and reviewed; **306/306 automated tests**, real-MongoDB local
HTTP checks (10/10 groups), and rollback/recovery checks passed. **Actual Render
verification passed 12/12 groups on October 18**, followed by verified fixture
cleanup and main/dev synchronization. See the Render results below. The feature
was committed as `cf6f60c`, documentation cleanup as `b90017d`, and released through
PR #34 (feature -> dev) and PR #35 (dev -> main). Release synchronization finished
on dev; local/remote main and dev shared
`d5501f15c1b2fa21a042d5664c883b09748e56ef`.
Generated reports remain local and ignored by Git; versioned summaries are
self-contained. Earlier local milestones retain their original verification
scope; statements that Render was pending describe those earlier checkpoints.
Initial inspection found no tracked changes or unfinished search/filter code;
only the existing untracked handoff/review/evidence files. They were preserved.
The separately labeled October 17 Like-release results are historical; the
October 18 Render section verifies the artist/likedByMe feature itself.

### Actual Render verification and cleanup (October 18, 2026)

Target: https://stemforge-server.onrender.com. Executed
**19:25:53-19:26:11 Asia/Saigon** (12:25:53-12:26:11 UTC), marker
`sf-context-20261018122553-1612e91f`. A disposable local harness sent real HTTPS
requests to Render, using Render-issued registration/login tokens validated with
`/api/auth/me`. Exact marked fixture identities were matched against privately
configured Atlas before Track checks. No local application server or JWT signing
secret was used. HTTP behavior and the deployed Swagger confirmed the feature;
the service's health endpoint does not expose a deployment commit SHA.

**12/12 groups passed, zero failed or blocked:**

| Check | Actual Render result |
| --- | --- |
| Authentication and DB identity | Two disposable accounts registered, logged in, passed /auth/me, and matched exact Atlas fixture identities. |
| POST response | Three successful Track creates returned artist with exactly _id/username/avatarUrl and likedByMe=false; both HTTPS and null avatar cases passed. |
| Guest list/detail | Public fixtures returned correct public author fields only and likedByMe=false; no private User fields appeared. |
| Two-account membership and counters | Before/after Like and Unlike, list/detail reflected each viewer independently, with guest false. Repeated Like/Unlike remained idempotent; Like responses and stored counters/membership agreed. |
| Public/private access | Guest, owner, and other-user lists remained public-only. Private detail was 200 for owner and 404 for guest/other user; the owner's private Like state was correct. Foreign PATCH returned 404. |
| Authorization and IDs | Invalid Bearer and malformed Basic authorization on list returned 401. Invalid Track ID returned 400; absent Track returned 404; guest POST/PATCH returned 401. |
| PATCH response | artist stayed correct; likedByMe was false with only the other account's Like, true after owner Like, then false after owner Unlike. Metadata updates succeeded. |
| Response-only inputs | POST/PATCH with artist or likedByMe returned 400. Rejected POSTs created no Track; stored fixture metadata fingerprint was unchanged after rejected PATCHes. |
| Missing author | One explicit marked DB fixture had no matching User. Render list/detail retained Track/artistId with artist=null; a valid viewer's Like still produced likedByMe=true. |
| Stored shape | Raw Atlas reads confirmed no artist or likedByMe field in any created Track fixture. |
| DELETE cascade | A foreign delete returned 404; owner DELETE returned empty 204 and removed the Track plus Likes from both accounts. Subsequent detail returned 404. |
| Deployed Swagger | Public artist allowlist, read-only response fields, rejected create/PATCH inputs, optional auth/401, and DELETE Like cascade matched the deployed documentation. |

The local-only manifest records **85 HTTP responses** during fixture verification
and cleanup, in addition to three read-only preflight requests (health, Swagger,
invalid-token list). It records verification passed with expected/completed=12,
status=passed, renderTested=true, cleanup/preservation passed, and
dbDisconnected=true. The JSON report is ignored and is not required to read this
summary on GitHub.

Created two fixture Users and four Tracks (three through Render POST, one direct
missing-author fixture); two negative POST fixtures were rejected. Cleanup was
limited to exact fixture IDs, marker, title, and owner/account identities. Normal
Tracks were removed through the owner-authenticated Render API with Like cascade;
the missing-author fixture was removed transactionally by exact DB scope. Only
the two disposable accounts were deleted. **Zero fixture Users, Tracks, or Likes
remain.** Before/after fingerprints of all preexisting User/Track/Like documents
matched, including the protected main account. DB disconnected in finally.

No Cloudinary assets, secret files, application changes, or production fault
injection were involved. The temporary harness was deleted after successful
cleanup. Enrichment-failure rollback and internal query batching remain supported
by the earlier local evidence; neither was inferred from production internals or
retested through fault injection on Render. The previous 306 automated tests were
not rerun because application/test/dependency code was unchanged.

### Main/dev synchronization after Render verification (October 18, 2026)

Tracked working tree was clean before synchronization. After the successful
Render checks, cleanup, and preservation checks, ran the documented sequence:
switch main -> pull --ff-only origin main -> switch dev -> pull --ff-only origin
dev -> merge --ff-only main -> push origin dev. Every step succeeded without a
force push, reset, or new merge commit. Remote refs were independently checked:
local main/dev and origin/main/dev all equal
`d5501f15c1b2fa21a042d5664c883b09748e56ef` (release PR #35).

The checked feature tree matched the released main tree. Hash checks verified
all 11 handoff/local-report files fingerprinted before synchronization were
preserved across switches, including the new Render report. Synchronization
finished on dev. Documentation of these results was subsequently committed as
aa2e469 before search/filter implementation; no further release/deploy was made.
The contract remains **Draft** awaiting Phuc's final review.

### Phuc's original-contract feedback and approval boundary

Nguyen supplied Phuc's original PR review (not a reply to the five later
questions). Phuc confirmed stemId/channel identity and array order, zero start,
max-duration timeline, maximum four stems, seconds/bytes units, nullable cover,
one normal account with Creator/Listener as activities, and response wrappers.
Nguyen authorized implementing Phuc's requested artist/likedByMe response fields.

The updated [contract](data-contract.md), [response sample](data-contract.json),
and [proposal](DATA_CONTRACT_PROPOSAL.md) remain **Draft** pending Phuc's final
review. A copied/approved client contract is not claimed. Collection semantics,
stem editing, download enforcement, multi-upload request/cleanup design remain
open. Activity-based account semantics are now confirmed, superseding the older
review's uncertainty on that specific point.

### Implementation and behavior

- List, detail, POST, and PATCH return existing Track fields plus artist and
  likedByMe. The shared response service serializes the original Track, then
  enriches it. No Track schema fields, migration, or input allowlist changes.
- artist exposes exactly _id/username/avatarUrl; projection and explicit output
  allowlisting prevent private User data from leaking. Missing owner User gives
  artist=null, preserving artistId and the accessible Track/list count. This
  null behavior is documented for frontend confirmation; lookup failures remain
  errors rather than being silently treated as missing records.
- likedByMe is current-account membership, false for guests. The public list
  now uses existing optional-auth middleware, as detail already did: invalid
  supplied credentials return 401. Logged-in owners still see only public Tracks
  in the public list; private detail/update ownership rules remain unchanged.
- A nonempty page uses one author query for distinct owners and at most one
  membership query for current user/page IDs. Guests skip membership reads;
  empty pages skip both. No per-Track lookups. GET list/detail reads are not a
  shared snapshot; POST/PATCH writes and enrichment now share a transaction.
  Dedicated Like endpoints retain their existing snapshot semantics.
- POST/PATCH reject artist and likedByMe as unknown input fields. Like endpoint
  isLiked/likesCount responses and transactional mutation/cascade are unchanged.
- POST/PATCH writes and author/membership enrichment use the same transaction
  session, sequential queries, and majority commit. Enrichment errors roll back
  the write; successful JSON responses are sent only after commit. A missing
  User still means artist=null; a query failure is propagated as an error.
- Swagger is consistent across all four Track response operations; README
  describes derived fields, authentication changes, and current test totals.

### Initial automated verification (historical)

All **270 tests passed**, zero failures (25 added over the 245-test baseline):

- `npm.cmd run test:tracks`: 160 passed.
- `npm.cmd run test:likes`: 51 passed.
- `npm.cmd run test:uploads`: 59 passed.
- `git diff --check`: passed.

New checks cover guest/authenticated liked and unliked state, public author
allowlisting, absent author/avatar, Mongoose serialization/no computed schema
fields, a 100-Track page using constant query counts, empty pages, error
propagation, real router optional JWT auth, private Track access, POST/PATCH
shape and input rejection, and Swagger response/input consistency. Database
queries are mocked; no production data or Cloudinary assets were created.
The model fixture remains the storage shape; the contract JSON is the enriched
response shape. Historical Render evidence and its runner remain unchanged.

### Real MongoDB / local HTTP results (October 18, 2026)

Executed **14:03:38-14:03:56 Asia/Saigon** (07:03:38-07:03:56 UTC), using the real
Atlas configuration from private .env and the current app on an ephemeral
127.0.0.1 listener. No mocks, no externally running server, and no Render API
requests were used. Sandbox DB connectivity was blocked; approved execution
outside the sandbox passed preflight and the checks below. The failed read-only
preflight created no fixtures and its process was terminated.

Runner: [check-local-track-responses.js](../scripts/check-local-track-responses.js).
Marker: `sf-context-20261018070338-5ff48482`.
The complete result summary follows; the generated manifest is local-only.

**10/10 verification groups passed, zero failed or blocked:**

| Check | Actual result |
| --- | --- |
| POST Track response | Created Tracks for two disposable authors; exact public artist fields and likedByMe=false. Tested HTTPS avatar string and null avatar. |
| Guest list/detail | Public fixtures returned matching _id/username/avatarUrl only, with likedByMe=false and no private User fields. |
| Account-specific membership | Both users initially unliked; B Like -> only B true/count 1; A Like -> both true/count 2; B Unlike -> only A true/count 1; A Unlike -> both false/count 0. Guest always false. HTTP list/detail and direct DB membership/counter checks agreed. Dedicated Like response retained trackId/isLiked/likesCount. |
| Public/private access | Guest, owner, and other-user lists contained public Tracks only; private fixture excluded. Private detail returned 404 for guest/other user, 200 for owner; owner's private Like appeared correctly. Foreign PATCH returned 404. |
| Invalid list authorization | Invalid Bearer token and malformed Basic authorization both returned 401. |
| PATCH response | Correct artist and likedByMe=true while owner liked the Track; false after Unlike; requested metadata changes were applied. |
| Rejected inputs | POST and PATCH with client artist or likedByMe returned 400. Rejected POSTs created no Track; raw stored Track fingerprint was unchanged after rejected PATCHes. |
| Missing author | Fresh public fixture had an artistId with no matching User. List/detail preserved Track and artistId with artist=null. A valid account could Like it and get likedByMe=true while artist stayed null. |
| Real query batching | MongoDB command monitoring observed one author query and zero membership queries for guest list; one author query and one membership query for authenticated list. No command payloads or secrets were logged. |
| Persisted shape | Raw DB inspection of every successfully created fixture confirmed artist and likedByMe were absent from stored Track documents. |

Created two accounts and four Tracks (three via HTTP POST, one explicit orphan-
author fixture via DB). Two additional planned negative POST fixtures were
rejected and never created. Placeholder HTTPS audio/avatar URLs were used;
**no Cloudinary assets were created** and no account credentials/tokens were
printed or written to the manifest.

Cleanup passed: **0 fixture users, 0 fixture Tracks, 0 fixture Likes remain**.
Normal Tracks were deleted through the owner-authenticated API; the orphan Track
was removed by exact ID/owner/marker in a transaction with its Like cascade.
Accounts were deleted by exact ID plus marker-derived username/email only after
checking they had no remaining Tracks/Likes. Before/after SHA-256 fingerprints
for every preexisting User/Track/Like document matched. Baseline contained one
User (the protected main account), zero Tracks, and zero Likes. Main account
existence and unchanged document fingerprint were independently checked.
The loopback HTTP server closed; `dbDisconnected=true` is recorded after finally.

No application or test code needed correction, so the existing 270-test automated
result remains the previously recorded run rather than a new run in this step.
`node --check scripts/check-local-track-responses.js` and `git diff --check` passed.
At this local milestone, Render had not been checked for artist/likedByMe; the
later October 18 Render section above records the actual production requests.

No disposable token/response files were created. Retain the runner because it is
reusable for future local response regression checks, with read-only default,
explicit --run, and validated --cleanup manifest recovery. Its nonsecret manifest
is retained locally for audit. Earlier handoff/Render files remain unchanged.

### Repeat local verification requested (October 18, 2026)

Reran the same reusable HTTP/real-Atlas runner at **18:21:19-18:21:33 Asia/Saigon**
(11:21:19-11:21:33 UTC) with a fresh marker:
`sf-context-20261018112119-82b3df75`.
This repeat recorded **10/10 groups passed**, two disposable accounts and four
created Tracks; its generated manifest remains local-only.
All requested guest/authenticated, Like/Unlike, public/private, invalid-token,
POST/PATCH, privacy, raw persistence/input rejection, and orphan-author checks
passed again. Actual list enrichment remained one author query plus zero guest
membership queries or one authenticated membership query.

Cleanup again verified zero fixture users/Tracks/Likes; all preexisting collection
and main-account fingerprints matched, and finally recorded dbDisconnected=true.
The local HTTP server closed. No Cloudinary asset, secret file, or disposable
response file was created. The runner is retained for reuse; both nonsecret
local manifests are evidence, not unfinished fixture cleanup.

Application source fingerprints matched before/after this repeat run; no logic
or test changes were needed and the earlier 270 automated tests were not rerun.
The previous handoff files and Render evidence retain their hashes. **Render was
still untested at that repeat-run checkpoint.** No search/filter work, staging,
commit, push, or deployment occurred during that repeat verification.

### Recovery runner corrections (October 18, 2026)

Fixed two issues found during review of the reusable runner, without changing
application/Track response logic:

- Explicit verification verdict requires exactly the 10 distinct expected groups
  to pass. Empty, partial, duplicate, or unknown groups cannot pass. Verification
  is independent of cleanup/preservation. Recovery preserves an existing verdict,
  checks, fatal evidence, and original completion time; it records lastRecovery
  separately. Legacy evidence is migrated conservatively, never promoted from
  checks alone; unsupported legacy pass claims are downgraded.
- Recovery now handles a recorded Track already missing from DB: recheck absence
  inside a transaction, then delete orphan Likes only for that fixture Track ID
  and recorded fixture account IDs. Likes referencing any foreign/main account
  cause refusal without deletion. Manifest/account/Track IDs, owners, markers,
  duplicate IDs, and preservation baseline are validated before cleanup. Existing
  User IDs are checked against the exact marker-derived identity. Existing Tracks
  still require matching owner/marker. Invalid manifests are not rewritten.

Extracted testable recovery helpers to
`scripts/lib/local-track-response-recovery.js`. **26/26 targeted offline tests
passed** with `npm.cmd run test:local-recovery`, covering status nonpromotion,
legacy compatibility, incomplete/duplicate groups, scoped orphan deletion,
retry/idempotency, transaction session usage, and refusal of foreign/main data.
The existing 270 application tests are unchanged and were not rerun for these
runner-only fixes; the project now has 296 automated tests across four suites.

Actual MongoDB verification of the fix:

1. **Interrupted recovery scenario**, 18:37 Asia/Saigon:
   created only marked fixture accounts/Track/Like, removed that fixture Track,
   then invoked the actual `--cleanup` CLI with **zero verification checks**.
   Orphan Like and fixture accounts were removed; cleanup/lastRecovery passed,
   verification and overall original status remained **incomplete (0/10)**.
   Original preexisting-data/main-account fingerprints matched; DB disconnected.
   This incomplete verdict is expected test evidence, not a failed feature check.
2. **Full HTTP regression after fix**:
   **10/10 groups passed** at 18:39:02-18:39:17 Asia/Saigon. Verification recorded
   passed with expectedGroups=10/completedGroups=10; cleanup passed with zero
   fixture users/Tracks/Likes, preserved all preexisting data/main account, and
   recorded dbDisconnected=true.

No application fault injection, Cloudinary assets, or Render requests were used.
The temporary fixture-setup harness was deleted after the recovery scenario;
retain reusable helpers/tests/runner and local-only nonsecret reports. Earlier HTTP
manifests were not changed. Source fingerprints for application files are
unchanged. `node --check` and `git diff --check` passed. **Render was untested at
this recovery-fix checkpoint; no commit, push, or deployment occurred then.**

### POST/PATCH enrichment rollback correction (October 18, 2026)

The original write-then-enrich path could return an error after already committing
the Track change. Replaced it with a transaction encompassing the write and both
enrichment reads, using the same ClientSession, snapshot reads, and majority
commit. Create uses the array form of Track.create with session; PATCH keeps its
owner filter and supplies session to findOneAndUpdate. The response service
accepts an optional session and executes both lookups sequentially when present.
Independent GET lookups may still run in parallel outside transactions. Response
JSON is sent only after the transaction promise resolves successfully. No error
fallback substitutes null/false for failed lookups; public/private rules, input
allowlists, response fields, and Like API names remain unchanged.

Swagger POST/PATCH describes rollback/commit timing; DELETE Track now explicitly
describes cascade of every account's related Likes in the same transaction and
rollback of both Track/Like deletion on failure. README/contract reflect the fix;
the overall contract still awaits Phuc's final approval.

All affected automated suites were rerun successfully: **306/306 tests passed**:
Tracks 170, Likes 51, uploads 59, recovery 26. Ten new tests cover sequential
session propagation, stopping after author errors, POST/PATCH enrichment failure,
successful response after commit, and suppression of success on commit failure.
Existing router tests now assert transaction sessions; Swagger test checks the
DELETE cascade description. Recovery regression tests still cover empty/partial
verification, legacy evidence, scoped orphan cleanup, and foreign/main-ID refusal.

Actual HTTP local + Atlas checks:

- **Rollback scenario results**,
  18:48:26-18:48:33 Asia/Saigon: **8/8 scenario checks passed**. Four deliberate
  local-only author/membership enrichment failures (POST/PATCH each) returned
  HTTP 500 with no success data. Raw DB reads confirmed no Track persisted after
  failed POST and identical preexisting fixture metadata after failed PATCH.
  Actual MongoDB commands showed the write and enrichment reads using one
  session, followed by abortTransaction. The temporary harness performed real
  reads, then rejected them locally; no failure hook/env switch was added to
  application code or deployed. Success POST/PATCH still returned public artist
  and correct likedByMe, including two accounts' Like membership. Foreign PATCH
  remained 404 and guest likedByMe remained false.
- **Recovery scenario**, 18:48 Asia/Saigon:
  intentionally removed only the marked fixture Track while leaving two fixture
  Likes, then invoked the actual --cleanup CLI with checks=[]. Both orphan Likes
  and fixture accounts were removed. Cleanup/lastRecovery passed; original
  status and verification remained incomplete (0/10). No false verification pass.
- **Full normal-flow HTTP regression**, 18:50:04-18:50:21 Asia/Saigon:
  **10/10 groups passed** after the transaction correction, covering guest and
  per-account state, public/private permissions, POST/PATCH response/input rules,
  privacy, missing author, persisted shape, and real list query batching.

All these runs ended with zero fixture users/Tracks/Likes, matching preexisting
data/main-account fingerprints and dbDisconnected=true. No Cloudinary assets or
Render requests were made. The temporary local fault harness was deleted.
Nonsecret generated reports remain local-only; the results are summarized above.
No search/filter changes or deployment occurred during that local check. Render
verification was pending then; its later actual results are recorded above.
The final feature PR scope after report cleanup was 23 versioned files below.

### Final feature PR scope after report cleanup

Feature implementation, tests, contract, ignore rules, and verification summaries:

```text
.gitignore
README.md
package.json
src/controllers/track.controller.js
src/routes/track.routes.js
src/services/track-response.service.js
tests/track-create-validator.test.js
tests/track-create.test.js
tests/track-detail.test.js
tests/track-list.test.js
tests/track-update-validator.test.js
tests/track-update.test.js
tests/track-response-service.test.js
tests/track-response-routes.test.js
tests/track-write-transaction.test.js
tests/local-track-response-recovery.test.js
scripts/check-local-track-responses.js
scripts/lib/local-track-response-recovery.js
docs/data-contract.md
docs/data-contract.json
docs/DATA_CONTRACT_PROPOSAL.md
docs/REQUIREMENTS_REVIEW.md
docs/PROJECT_STATUS.md
```

Previously untracked handoff artifacts remain unchanged. Preserve them in a
separate handoff/history documentation commit if they have not yet been recorded:
`AGENTS.md`, `scripts/check-render-likes.js`, and
`docs/verification/sf-render-likes-20261017071857-4621b3aa.json`.
Do not silently include them as new feature implementation or delete them.

Exactly seven generated JSON reports added by the initial feature commit are
removed from Git tracking and retained locally without modification. Ignore rules
cover only /docs/verification/sf-context-*.json and
/docs/verification/sf-write-rollback-*.json; other files in that directory remain
eligible for version control. No history rewrite or database operation is needed.
The local recovery manifests retain exact fixture IDs/markers/owners and baseline
fingerprints. Versioned summaries above preserve the actual outcomes, including
the expected incomplete 0/10 verdict in interrupted recovery checks, without
depending on local report files. No spent temporary harness is retained.
Only documentation and ignore/tracking rules changed during PR cleanup, so the
successful 306-test run and actual Atlas/HTTP results above were not rerun.

Completed since that PR preparation: documentation cleanup pushed as b90017d,
PR #34/#35 merged upstream, actual Render verification passed, fixtures removed,
and main/dev synchronized as recorded above. Phuc's final confirmation of the
updated Draft contract (including missing-author null) is still pending.

## Historical evidence supplied in the handoff

These are handed-over results, not checks rerun in this session:

- 245 automated tests passed: Tracks 135, uploads 59, Likes 51.
- Local Atlas checks passed authentication, ID validation, public/private access,
  repeated Like/Unlike, two accounts/counters, unique index enforcement,
  concurrency, Like racing DELETE Track, cascade, and cleanup.
- Local fault injection verified rollback for Like, Unlike, and DELETE Track.
  Do not repeat fault injection in production.
- Swagger Like GET/PUT/DELETE security, path parameters, absent request bodies,
  and documented response statuses were checked.
- Previous temporary local scripts/manifests were removed; main account was kept.

## Historical session observations (October 17, 2026)

- Initial branch: `feature/track-like-api`, commit `205ed2d`; working tree clean.
- `AGENTS.md` and this status file were absent on disk at session start and have
  been reconstructed from the supplied handoff. No preexisting handoff file was
  overwritten. README contains stale earlier summaries; application logic is
  unchanged.
- Git fetch verified `origin/main` at `7d6f2c6` and `origin/dev` at `a05864f`.
- Render health returned HTTP 200 with the expected service JSON.
- Direct sandbox network requests were blocked; approved external commands can
  reach Render and GitHub.
- Render Like verification, cleanup, main-account preservation, and main/dev
  synchronization are complete. See the actual results below.

## Historical Render Like verification (October 17, 2026)

Executed October 17, 2026, 14:18:57-14:19:17 Asia/Saigon (07:18:57-07:19:17 UTC).
All eight verification groups passed; no requested check failed or remains
blocked. This is a finite functional/concurrency check, not a load test.

Local handoff evidence: `docs/verification/sf-render-likes-20261017071857-4621b3aa.json`.
Local handoff runner: `scripts/check-render-likes.js`. Both remain preserved
outside this feature commit; the historical results below are recorded here.
Marker: `sf-render-likes-20261017071857-4621b3aa`.

The runner registered two disposable accounts through Render, kept credentials
and tokens in memory, validated each token through Render `/api/auth/me`, and
matched the new account/Track IDs against the configured Atlas database. It did
not use the main account's credentials or assume matching JWT secrets. Seven
temporary Tracks used placeholder HTTPS audio URLs; no Cloudinary asset was
created. Production application logic was unchanged.

| Verification | Actual result |
| --- | --- |
| Authentication on Like GET/PUT/DELETE | Missing header, invalid token, and malformed authorization scheme returned 401; authentication also preceded malformed Track ID validation. |
| Track IDs | Short, long, nonhex, and malformed IDs returned 400 with valid authentication; a nonexistent valid ObjectId returned 404 for all three methods. |
| Public/private permissions | Guest public detail returned 200; guest private detail returned 404. Each private owner could GET/Like/Unlike their own Track. The other account received 404 for all Like methods. Private fixtures were absent from the public list. Foreign-owner DELETE Track returned 404. |
| Sequential/idempotent operations and two accounts | Repeated PUT did not add another Like; repeated DELETE did not decrement again. Per-account membership and shared counts followed 0 -> 1 -> 2 -> 1 -> 0. Track detail/list counters agreed with the Like API and persisted DB membership. Responses used no-store. |
| Concurrent requests | Three rounds of six duplicate PUTs, six duplicate DELETEs, six PUTs across two accounts, and eight mixed PUT/DELETE requests passed. Final account states, DB membership count, and Track counter agreed after each batch, without duplicate membership. |
| Cascade DELETE Track | A Track liked by both accounts returned 204 with an empty body on owner deletion. Direct DB checks confirmed no Track and no related Likes. Both users then received 404 for all Like methods; repeated Track deletion returned 404. |
| Like racing DELETE Track | Three rounds with two concurrent Likes and owner DELETE passed. Like responses were within the permitted 200/404 outcomes; DELETE returned empty 204. Each round left no Track or orphan Like records. |

Preflight confirmed the actual `unique_track_user_like` compound index is unique
on `trackId` and `userId`. No duplicate was deliberately inserted into production.
Rollback assurance remains the handed-over local fault-injection evidence;
production fault injection was neither introduced nor executed.

### Cleanup and protected main account

Cleanup passed: **0 temporary users, 0 temporary Tracks, 0 temporary Likes remain**.
Track deletion used the owner-authenticated Render API after exact marker/owner
checks. Account deletion used exact DB ID, marker-derived email, and username.
Final DB checks covered all recorded IDs and temporary account ownership.

Protected account `6acb9cdb457771b5ea947486` still exists. A SHA-256 snapshot of its
complete DB document, owned Tracks, and Like records matched before and after
verification/cleanup (owned Tracks: 0; Likes: 0). Neither its document nor its
associated Track/Like data changed. The manifest contains the digest and counts,
never the underlying account data, password hash, credentials, or tokens.

### Automated checks rerun in this session

All **245 tests passed, zero failed**:

- `npm.cmd run test:likes`: 51 passed.
- `npm.cmd run test:tracks`: 135 passed.
- `npm.cmd run test:uploads`: 59 passed.
- `node --check scripts/check-render-likes.js`: passed.

These results were independently rerun; the local real-database rollback checks
described above remain historical evidence and were not rerun.

## Historical Git synchronization (October 17, 2026)

Ran the documented sequence after successful Render checks and cleanup:
switch main, pull main with `--ff-only`, switch dev, pull dev with `--ff-only`,
merge main with `--ff-only`, then push origin dev. All commands succeeded.

`main`, `dev`, `origin/main`, and `origin/dev` now point to
`7d6f2c6916501966d4e2306e5662f480f0d2988a` (Like release PR #33 merge).
The checked-out branch is **dev**. No force, reset, or new application commit was
used. Source, tests, and dependency files matched the released main tree before
synchronization, so no test rerun was needed merely for the branch switch.

SHA-256 checks confirmed that AGENTS.md, PROJECT_STATUS.md, the verification
runner, and its result manifest survived branch synchronization unchanged.
This status file was then deliberately updated with the completed results.
These four new files remain untracked/uncommitted for review; existing release
history alone was pushed. No preexisting handoff files were removed.

## Remaining work

The requested Like release verification has no remaining failure or blocker.
Documentation/evidence can be committed in a later authorized documentation
change. The new requirements review below expands the product backlog beyond
the earlier handoff's audio/stem replacement and Cloudinary cleanup notes.

## Requirements and named responsibility review (October 17, 2026)

Read **WEB APPLICATION PROJECT.docx**, internal title **StemForge: An Interactive
Multi-Track Audio Streaming and Stem Sharing Platform**, and compared it with
backend `7d6f2c6`. Detailed source references, status matrix, uncertainties, and
recommended sequencing are in [REQUIREMENTS_REVIEW.md](REQUIREMENTS_REVIEW.md).
References use actual section/module/task headings; Word page numbers are
unverified. This was documentation analysis only: no feature implementation,
production operation, new test run, commit, or push occurred in this review.

The document's section 6 names **Nguyen Thai Khanh Nguyen** as **Back-end &
Architecture Lead**: server/Atlas, User/Track schemas, JWT/authorization,
multi-stem upload to Cloudinary, discovery/filtering/pagination/Like APIs,
Swagger, Render, and Socket.IO server rooms plus listeners:count/like:updated.
Its week 4 table also assigns Track/Stem CRUD to the backend workstream.

**Phan Ngoc Phuc** is **Front-end & Audio Engine Lead**: React/Vite/Tailwind,
discovery/personal/upload UI, Wavesurfer Multitrack, mixer controls and Web Audio
customization, REST integration, Vercel, and useTrackRoom/realtime UI.
The data contract is explicitly joint work (section 6, TUAN 3 task 4).
Do not silently assign individually unspecified collection tasks, cover upload,
download-enforcement design, demo assets, or final report/slide workload.

Current scope assessment:

- **Present:** server/Atlas, JWT, Track/Stem/Like models, Track metadata CRUD,
  ownership/private detail access, public pagination/newest ordering, REST Like,
  Swagger for all 13 existing REST operations, and verified Render backend.
- **Partial:** upload handles one audio file per request; Track updates exclude
  stems; creator download permission is stored as a flag with public CDN URLs;
  dashboard and collection have data foundations but no list APIs.
- **Missing in this backend:** multi-file stem upload, Genre/BPM-range/Key/tags/
  title search, most-liked sorting, authenticated owner-Track listing, current-
  user liked-Track listing, and Socket.IO listener-count/Like broadcasts.
- **Needs verification/agreement:** client/mixer/Vercel progress, actual cross-
  domain CORS and real-audio end-to-end flow, approved mirrored data contract,
  Creator/Listener account semantics, download guarantees, collection semantics,
  exact Stem CRUD operations, final deliverables, and licensed demo assets.

Important differences from the earlier handoff/short backlog:

- Section 3 Module 1 describes Creator/Listener groups, while section 4 explicitly
  uses user/admin and says every user can upload/listen. Code follows section 4;
  a separate unapproved draft proposes activity-based roles. Confirm before
  adding separate role gates.
- Required contract approval before week 4 is still unverified. Draft contract
  files exist on `docs/data-contract` at `9e041cd`, not in the released tree.
  The current test fixture is not proof of joint/client contract approval.
- Single-file upload and completed REST Likes are milestones, not completion of
  the required multi-upload and realtime product features. Automatic orphan
  asset cleanup is technical follow-up rather than an explicit standalone
  requirement; avoid prioritizing it ahead of missing core requirements without
  a concrete dependency.
- README still has stale planned-functionality claims and inconsistent old test
  totals. This review leaves it unchanged and preserves the actual 245-test
  evidence and Render cleanup results above.

Proposed next order within Nguyen's backend role: agree/mirror contract with
Phuc -> required multi-stem upload and agreed management gaps -> propose owner
listing for Phuc's dashboard -> search/filter/order -> agree collection backend
-> Socket.IO server -> joint integration and backend documentation/testing.
Collection/owner-list endpoint designs are proposals supporting documented
product needs, not fabricated individual assignments. Full rationale and
confirmation points are recorded in the linked review. No new feature is
authorized or started by this analysis.

## Data contract proposal prepared (October 17, 2026)

[DATA_CONTRACT_PROPOSAL.md](DATA_CONTRACT_PROPOSAL.md) records current response
types, create/PATCH allowlists, server-managed fields, access rules, audio-upload
mapping, Like state, pagination, errors, new proposals, and five group questions.
It is **draft, not approved**. Read existing draft `.md` and `.json` on branch
`docs/data-contract` at `9e041cd` using read-only Git; no checkout or replacement
of uncommitted files occurred. Existing handoff/evidence artifacts are preserved.

Correction to the earlier review: the specification requires simultaneous
multi-stem upload, but does not explicitly mandate one HTTP request. A new batch
endpoint versus a client flow using existing single-file requests is a group
decision; neither can be claimed accepted from the wording alone. The review's
upload row and recommendations have been clarified accordingly.

Creator/Listener as activities matches current code and the old draft, but joint
approval is unverified. My Collection is not explicitly equated with Likes in
the requirements. Stem-management and download options remain unselected.
Proposed work while awaiting answers: metadata search/filtering on public Tracks,
preserving existing fields, response wrappers, pagination, and default ordering.
Query semantics would be reviewed in that separate task. No application logic,
production data, Git branch, commit, or remote was changed in this proposal work.

## Environment and safety

- Workspace: `D:\stemforge-server`; Render: https://stemforge-server.onrender.com.
- `.env` contains database configuration. Never print its values. Production
  tokens must be validated with `/api/auth/me`; do not assume local JWT secrets
  match Render. Prefer disposable accounts and keep their tokens in memory.
- Protected main account: `6acb9cdb457771b5ea947486` (never delete).
- New fixtures need unique markers and manifests containing IDs/nonsecret data
  only. Restrict cleanup by IDs, marker, and ownership; never delete broadly.
- Honor `DNS_SERVERS` for Atlas SRV lookup and always disconnect DB in `finally`.
- Use `curl.exe -4` for Render when needed. Do not start another local server
  without checking for an existing listener. Temporary JS/JSON can restart nodemon.

## Release synchronization procedure (completed above)

After Render verification and cleanup, inspect the working tree, preserve all
handoff/evidence files, then run sequentially and stop on any error:

```powershell
git switch main
git pull --ff-only origin main
git switch dev
git pull --ff-only origin dev
git merge --ff-only main
git push origin dev
```

Keep dev checked out. Do not use hard resets or force pushes. Documentation and
verification artifacts remain uncommitted unless explicitly committed later.
