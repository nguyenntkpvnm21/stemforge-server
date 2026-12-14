# Listening insights / Creator Dashboard (local review)

Status: implemented for local acceptance on `feature/listening-insights`, not committed,
pushed, provisioned on a shared database, or deployed. Backend base: `20af71d`;
frontend base: `f0ca14d`. The overall Track/Stem and event contracts remain Draft.
These MVP rules were selected under the user's authorization. The user accepted
the local version for release on December 13, 2026. Deployment/index provisioning
are separate release steps; no Live result is claimed by the local checkpoint.

## Product rules

- Only authenticated mixer playback contributes. Guests can still listen everywhere.
- Explore's automatic 20-second previews, background music and the test mixer never
  start analytics sessions. Owner self-plays on public Tracks are eligible.
- Thirty seconds of actual audible playback qualify. For a Track shorter than
  thirty seconds the threshold is 80% of its longest stem. Multiple stems remain
  one Track; seek jumps, pause, zero master gain and inaudible mute/solo settings
  do not manufacture time. Playback in a repeated A-B region can qualify once,
  never once per loop.
- At most one qualified daily listen per account/Track/UTC date. This metric is
  neither raw playback starts nor unique people over a whole reporting period.
- Charts rank currently-public existing Tracks over today and the previous six
  UTC dates; only Tracks with activity appear. Ties: Track createdAt, then ID,
  descending. Data and total share visibility filtering.
- The private Creator Dashboard accepts only 7 or 30 days and derives its owner
  from authentication. It shows current catalogue counts/likes, qualified listens,
  comparison with the preceding UTC dates, daily comparisons, per-Track analysis, distinct listeners and a performance table.
  Private Tracks' historical qualified activity remains visible only to their
  owner. Deleted Tracks are excluded from current-catalogue statistics. Today is
  partial; likes are a current snapshot, not a historical chart.
- No historic production listening is fabricated or backfilled. Initial charts
  will be empty until eligible listening occurs. Local review history is synthetic.
- Admin dashboards, listener history, guest identifiers, fingerprinting, revenue,
  geolocation and recommendation algorithms are outside this MVP.

## HTTP contract

Every endpoint sends `Cache-Control: no-store`. Errors use `{message}`. Only the
fields listed below are accepted, including query parameters. Auth is the existing
Bearer middleware, with the same account/session-version checks.

| Endpoint | Inputs | Result |
| --- | --- | --- |
| POST `/api/insights/sessions` | Auth; `{trackId,requestId}`; requestId UUID v4 | `{data:{eligible,sessionId,thresholdMs,progressMs,seq,qualified,counted,expiresAt}}` |
| POST `/api/insights/sessions/:sessionId/heartbeat` | Auth; `{seq,playedMs}`; cumulative audible milliseconds and next positive integer sequence | Current session snapshot. Retry the same sequence/body after a lost response. |
| GET `/api/insights/charts?page=1&limit=12` | Optional auth; page/limit (max 100), literal q/genre, view popular/rising | `{data:[{rank,listens,previousListens,listeners,popularRank,previousRank,delta,percent,track}],pagination,period,comparisonPeriod,view}`; Track retains artist/displayName/likedByMe context. |
| GET `/api/insights/mine?days=7` | Auth; days `7` or `30`, optional own trackId | `{data:{period,comparisonPeriod,scope,summary,daily,topTracks,trackPerformance,selectionOptionsTruncated}}`; no caller-supplied owner. |

Start requests reuse the same per-account UUID after an unknown result. A UUID
bound to another Track returns 409. Sessions expire after 30 minutes, without
renewal. Existing expired rows return 410; a row already TTL-deleted returns 404.
Wrong account/private/unavailable Track/session returns 404. Input is 400;
malformed/expired auth is 401. Rate limits are per account: 30 starts and 120
heartbeats per minute. Clients honor Retry-After for 429.

## Storage, transactions and lifecycle

Two new collections; no fields or counters are added to Track, no current response
is rewritten, and no audio URL/download/playback contract changes.

- `listeningsessions`: account, Track, request UUID, threshold, sequence, reported
  and credited time, fixed expiry, qualification receipt and counted flag.
  Thirty-minute TTL. Unique account/request index.
- `tracklistens`: account, Track, UTC day, qualification time and fixed 180-day
  expiry. Unique account/Track/day, Track/time lookup, recent-time lookup and TTL.
  No listener identities are exposed by these APIs. Raw rows are retained for
  at most approximately 180 days plus MongoDB's asynchronous TTL delay.

Six named indexes total. `scripts/ensure-listening-indexes.js` defaults to dry-run,
adds only missing declared indexes on explicit `--apply`, verifies keys/options
and repeat apply, and refuses incompatible existing definitions. No syncIndexes,
index replacement or index deletion. Startup verifies readiness before HTTP/socket
acceptance; this is a release prerequisite, not an automatic shared migration.

Heartbeat sequence/progress, the qualification boundary and daily receipt commit
in one transaction/session, sequentially. A parent write at qualification conflicts
with concurrent privacy/deletion changes. Independent sessions/processes are
protected by the database's unique index. Duplicate retries return the stored
snapshot; duplicate daily index races retry the transaction without counting twice.
Unknown/lost responses retain the same client intent. No analytics failure owns
or retries a playback mutation.

Deleted Track events are retained for the existing short analytics retention and
excluded by current Track joins. There is no orphan audio/Cloudinary cleanup in
this feature. No asset, shared index, account or production record is changed by
local verification.

## Evidence and limits

- Backend: **943 automated tests** passed on the final enhanced source, including
  **50 listening/index tests** and updated bootstrap/readiness/shutdown coverage.
- Frontend: **179 automated tests** passed, including **20 reporter/insights tests**;
  lint/build passed with the same 3 pre-existing warnings.
- Separately: **11 real MongoDB 8.0.34 single-node replica-set/HTTP groups** passed:
  provisioning/repeat, auth/privacy/input, concurrent start, elapsed HTTP threshold,
  independent transaction contention, rollback, expiry/privacy, and real chart/
  dashboard aggregation, distinct/returning listeners, aligned comparisons, owner Track
  drilldown, deterministic popularity movement, Rising thresholds and literal filters. The standalone run closed HTTP/realtime, disconnected DB,
  stopped MongoDB and removed its temporary data directory.
- Separately: Chrome local controlled-API checks cover periods, accessible daily
  values, three themes at six widths (320/360/390/768/1440/1920), long names/counts,
  charts pagination/Like, stale responses, error/retry, empty state and Sign out.
- The review runner also executes a native Web Audio -> real local HTTP -> real
  MongoDB qualification with a synthetic 40-second WAV and actual elapsed time.
  Audio evidence is engine/signal state, not direct human listening. This is not
  added to the automated-test count.
- No Render/Vercel acceptance, production migration, production load test, full
  accessibility audit or multi-node failover claim is made. Concurrency probes use
  independent MongoDB sessions in one application process; separate-process
  topology and production traffic have not been exercised.
- Client telemetry cannot prove a human heard audio. A malicious authenticated
  client can emulate elapsed heartbeats or create more accounts. Daily uniqueness,
  server-time caps, sequence checks and rate limits reduce simple inflation; they
  do not constitute commercial anti-fraud. Background timer throttling, network
  failures or a long suspended browser can conservatively undercount listening.
  Muted operating-system output cannot be detected. Analytics is best effort.

## Reproduce in a clean checkout (PowerShell)

Use Node 24. Do not copy .env into this review. The proof overwrites provider/JWT
configuration with isolated values in memory, validates its own loopback URI and
replica-set identity before DB writes, uses official MongoDB binary downloads with
MD5 checking, and never falls back to MONGO_URI. mongodb-memory-server is pinned
by the existing separate verification lockfile (11.3.0); MongoDB binary 8.0.34,
WiredTiger, one node, 127.0.0.1 and an unused port.

```powershell
npm.cmd ci
npm.cmd ci --prefix scripts/verification/track-idempotency --ignore-scripts
npm.cmd run test:insights
node scripts/verification/listening.cjs
```

For the full UI acceptance environment, install frontend dependencies in the
sibling client checkout and provide a separately installed `playwright-core` tools
path plus Chrome on Windows. This run used playwright-core 1.65.0 (separate tooling)
and Chrome 159.0.8154.58:

```powershell
$clientPath = (Resolve-Path ../client).Path
node scripts/verification/listening.cjs --serve "--client=$clientPath" "--browser-tools=C:/path/to/tools/node_modules/playwright-core"
```

The runner opens a temporary Chrome creator context (Dashboard + Charts) and a
separate listener context (mixer), with fixture credentials/tokens only in memory
and temporary browser context storage. It prints a nonsecret REVIEW_READY record
with local URLs, fixture IDs and a `stopFile`. Synthetic history is marked in the
review window. Do not enter real credentials. Upload/Cloudinary are deliberately
not configured for live writes. Existing public audio can be reused read-only for
manual mixer review; synthetic WAVs are used for the timing assertion.

To stop the interactive review, create the exact printed `stopFile`, or press
Ctrl+C in the runner. Its finally closes browser/Vite/HTTP/realtime, disconnects
MongoDB and removes only its verified temporary data directory. Reports contain
no credentials and stay outside Git. The environment self-stops after four hours. Fixture tokens retain the ordinary
one-hour access-token lifetime; restart the runner for new fixture sessions if
they expire. No authentication expiry rule is bypassed.

## Release after acceptance (not executed)

1. Review both diffs, keep raw reports out of Git, and approve the local design/rules.
2. Provision the six indexes using the reviewed CLI against the verified target DB:
   `node scripts/ensure-listening-indexes.js --dry-run`, then explicit `--apply`,
   then dry-run again. This is an intentional shared-schema/index addition and
   requires the user's release authorization. Existing collections/indexes stay.
3. Release backend feature -> dev -> main with CI, verify index readiness and the
   new read endpoints before frontend release. Do not start the new server without
   provisioning; startup intentionally fails closed.
4. Release frontend after backend is ready; smoke guest charts, owner-only dashboard,
   genuine mixer qualification, daily deduplication, privacy and preview exclusion.
   Use exact fixture IDs/owners/markers and preserve all existing resources/assets.
5. Keep listening numbers honest: source-version acceptance is distinct from this
   local checkpoint. The general contracts remain Draft.

UI reference: https://evondev-uiux.vercel.app/ (dashboard hierarchy, readable data,
existing design tokens and responsive checks; no external skill was installed).
Listening threshold reference: https://support.spotify.com/us/artists/article/how-your-streams-are-counted/
StemForge's counting/daily rules are its own selected MVP policy, not Spotify's
chart algorithm.


## UI acceptance follow-up: native window and reduced copy

The first manual review window used a fixed 1440 CSS-pixel Playwright viewport,
which exceeded the available Windows desktop viewport at 150% display scaling.
The document was balanced inside its emulated surface but physically clipped on
screen. Interactive review now uses `viewport: null`, native display scaling and
a maximized window. Fixed viewports remain only in controlled automated layout
probes. The insights container also has explicit bounded width and centered margins.

The dashboard's promotional sidebar and repeated explanatory copy were removed.
Statistics definitions are now available through an explicit information dialog;
useful labels, period controls, comparison values and public/private counts remain.
The chart occupies the available panel width. Dashboard and Charts share the change.

Actual follow-up: frontend 171 tests and lint/build passed with the same 3 existing
warnings. Separate native Chrome checks at Windows devicePixelRatio 1.5 passed for
both pages at three real window widths and root text sizes 16/20/24px. Left/right
gutters differ by less than one CSS pixel, with no horizontal overflow; information
dialog Enter/Escape/focus restoration passed. Text-size checks are not a claim that
all OS/browser zoom combinations were exhaustively tested. Controlled UI/race probes
were repeated. Backend runtime and previously recorded automated results are unchanged.
The previous interactive fixture environment completed full teardown before opening
the replacement local review. Production remains unchanged and staging stays empty.


## Data utility follow-up (December 13, 2026)

This is an enhancement of the same uncommitted local feature. The earlier reduced-copy
UI checkpoint remains historical; its 931/171 totals do not represent the new source.
Actual final results above are 943 backend / 179 frontend automated tests, separately
from 11 real-Mongo groups and 11 Chrome controlled-API groups. Lint/build pass with
the same 3 pre-existing warnings. Native Chrome at Windows DPI 1.5 remains centered
at three window widths and root text sizes 16/20/24px, without horizontal overflow.
The initial 320px chart-search overflow found during this follow-up was corrected
with wrapping controls before the final successful browser run.

### Creator decisions supported by existing data

- Numeric axes, readable dates, current solid and previous dashed lines. Hover,
  tap, keyboard focus and arrow keys select exact daily values. Switch between
  qualified listens and daily distinct listeners; open the daily-data table.
- Choose all own Tracks or one own public/private Track. Foreign/missing Track IDs
  return 404. Activity and current likes follow the selection; catalogue totals
  remain explicitly global. Changing accounts remounts the view and aborts stale
  requests. Changing Track/period ignores obsolete responses.
- Period listeners are distinct account IDs across the whole selected scope, not
  the sum of daily or Track-level uniques. Returning listeners are the intersection
  of accounts active in both selected and previous periods. Only counts leave the
  API; listener identities do not.
- Track performance exposes current/prior listens, growth, distinct listeners and
  share of catalogue listens. Search and sort by most listened/increase/decrease;
  Analyze opens that Track's chart; Mixer opens playback; public Share copies its
  link. Action cards select actual growing/declining Tracks or an eligible public
  Track to share. They do not infer causes or promise a promotional outcome.
- Export CSV downloads the selected scope's daily current/prior listens/listeners.
  It contains no identities, escapes cells and neutralizes spreadsheet formulas.
  Each CSV is generated in the browser; there is no new export endpoint or storage.

### Listener discovery

- Most listened: current seven UTC dates, current public metadata only. Search by
  literal case-insensitive title and filter genre using the existing discovery
  matching convention. Filters apply before both rank calculations and total.
- Rising: positive absolute listen growth versus the previous seven dates, at
  least 3 current listens and 2 distinct accounts. Sort by absolute growth, current
  listens, Track createdAt, ID descending. This is an explicit MVP rule, not a
  personalized recommendation model or a copy of another platform's algorithm.
- Previous/current popularity ranks use listen count, createdAt and ID descending.
  Movement compares those popularity ranks within identical filters, including
  when viewing Rising. New means no prior-period activity; it is not a percentage.
- Open a ranked Track's mixer, inspect artist/BPM/key/stems or Like using existing
  REST behavior. These controls use Track context; socket heart state is unchanged.
  Open #1 opens a mixer and does not promise autoplay or a sequential chart queue.

### Operational limits

MongoDB 5+ is required for aggregation window ranks; verification used MongoDB
8.0.34. One composite BSON sort key preserves deterministic count/date/ID ties
because document-number ranking accepts only one sort field. Current/prior rank
ties and filtered totals were exercised against real MongoDB, not only mocked
pipeline inspection. No application hint or extra index was added for these views.

Owner performance/select options are bounded to 1,000 Tracks, sorted by activity;
`selectionOptionsTruncated` explicitly signals larger catalogues. Global summary
still includes all current own Tracks. The selected own Track can be queried by ID
even outside that list. This MVP is not intended as large-catalogue analytics.
Today is partial; comparison uses the preceding full UTC dates. Counts exclude
Track records currently deleted. A Track made private is hidden from all chart
metadata, totals and ranks; its owner can still inspect eligible historic activity.

No skip/completion rate, source attribution, geography, download success, revenue
or per-stem popularity is collected or inferred. Google/Spotify/SoundCloud account
linking is unrelated. Existing playback/Like/Upload/Download contracts are retained.
New metrics do not backfill real production history or validate human attention.

Official product references consulted for per-period unique listeners, Track
analysis and interactive daily values:
- Spotify for Artists: https://support.spotify.com/my-en/artists/article/understanding-your-listener-and-follower-stats/
- SoundCloud Insights: https://help.soundcloud.com/hc/en-us/articles/115003564988-Insights-on-SoundCloud

The standalone 11-group environment and previous interactive environment fully
closed HTTP/realtime/browser, disconnected MongoDB, stopped the replica set and
removed their scoped data directory. A replacement interactive localhost review
remains running intentionally; use its exact printed stopFile for the same teardown.
No production mutation, shared index, dependency installation, commit or deployment
was performed for this follow-up. Overall contracts remain Draft.


## December 14, 2026: owner-listening policy update

The user requested that creators can contribute a listen to their own public Track.
Session start and qualification now allow the owner, with the same audible threshold,
ordered heartbeats, transaction, and unique account/Track/UTC-day receipt. Private or
deleted Tracks remain ineligible. No schema, index or historical backfill changes.
Past excluded playback has no receipt to recover; a new eligible play is required.
The dated acceptance results above retain their original source and policy scope.


The real-Mongo verification runner also supports an automatic browser proof:

```powershell
npm.cmd ci
npm.cmd ci --prefix scripts/verification/track-idempotency
node scripts/verification/listening.cjs --browser-proof --client="<frontend checkout>" --browser-tools="<playwright-core directory>"
```

It uses MongoDB 8.0.34, mongodb-memory-server 11.3.0, loopback HTTP and native Chrome.
Only audio bytes are provided by a synthetic WAV fixture; Auth, routes, transactions,
qualification and chart queries use the actual app and the isolated replica set.
The optional proof verifies an owner's new play, a controlled focus-return event that refreshes Charts, and a
second session that qualifies without creating a second daily receipt. It exits
and tears down browser, Vite, HTTP, DB connections and temporary mongod data.


Validation for this owner-listening checkpoint: 944 automated backend tests passed
on local Windows (51 listening/index tests are included). Separately, 13 groups
passed with MongoDB 8.0.34 / WiredTiger single-node replica set and Chrome, including
owner HTTP qualification, concurrent daily uniqueness, real browser owner playback,
a controlled focus-return chart refresh and repeated-play deduplication. All
browser/server/DB/replica-set/data-directory cleanup checks passed. This is a new
checkpoint, not a rewrite of the earlier 943-test/11-group historical evidence.


## Rolling monthly Charts checkpoint (December 15, 2026)

Requested change: default public Charts to the last **30 UTC dates**, including
today. `GET /api/insights/charts` adds optional `days=7|30`, default 30.
The comparison window has the same number of UTC dates immediately before the
current window. This is not a calendar month; today remains partial. The
Creator Dashboard retains its existing 7/30 selector and default.

Both popular and Rising rankings, rank movement, count/total/pagination, literal
q/genre filters, public visibility and response context share the selected
window. No existing listening events are rewritten or fabricated. Qualification,
owner eligibility, daily uniqueness, retention and indexes are unchanged.

Actual source verification: **958 automated tests passed**, including 65
listening/index tests (included in 958). The separate focused run of those 65 is
not added again. **13 real MongoDB/HTTP groups passed** against a fresh,
loopback-only single-node WiredTiger MongoDB 8.0.34 replica set using the existing
mongodb-memory-server 11.3.0 verification tool. These groups are separate from
the automated-suite total. The new group covers records on both boundaries,
previous-period inclusivity, out-of-window/future records, month-only versus
week-only eligibility, distinct accounts, Rising, pagination, total and private
Track exclusion with real aggregations and HTTP routes.

Reproduce without a shared database or .env:

```powershell
npm.cmd ci
npm.cmd run test:ci
npm.cmd ci --ignore-scripts --prefix scripts/verification/track-idempotency
node scripts/verification/listening.cjs
```

The standard runner has 13 groups; optional browser-proof adds its separate
playback group. Earlier 12/13-group dated results above keep their original
scope. Existing rank-window verification now explicitly requests seven days so
its historical dataset remains meaningful; monthly coverage is additional.

Cleanup passed: HTTP/realtime closed, Mongoose disconnected, replica set stopped
and its scoped data directory removed. The sanitized report and raw logs remain
local, outside Git. No Render/Atlas/Cloudinary data, credentials, assets, indexes
or service configuration were changed by the tests. Deployment acceptance is
recorded separately after release; this local checkpoint is not a Live claim.
