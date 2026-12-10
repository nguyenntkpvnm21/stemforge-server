# Profiles and mixer usability

Implementation checkpoint: December 10, 2026. Backend base 5e18e3070791a9b138afe385064ee880642538fb; frontend base 98aee0798255da11b512d880131aa7b79cd50254. Branches: feature/profile-mixer-polish. The overall contract remains Draft.

## Design references and scope

The composition follows a music creator profile: prominent avatar/name, a concise
bio, then a catalogue of Tracks. Account security settings remain owner-only.
References reviewed, not copied as code/assets:

- [Spotify: username and display name](https://support.spotify.com/us/article/username-and-display-name/) separates public identity from sign-in identity.
- [SoundCloud: profile description](https://help.soundcloud.com/hc/en-us/articles/115003449407-Profile-Description-Web-Links-and-Location) puts an editable bio on the creator's public profile.

StemForge keeps its existing studio layout, colours and seasonal decoration.
No Follow/feed, public Mix publishing, image upload or new external dependency
is introduced. Display names can change without renaming the login username.
Existing Track artist {_id,username,avatarUrl} stays unchanged; displayName is
part of the profile DTO only. Stable User IDs are used in profile URLs.

## HTTP contract

All responses are no-store. Public reads use existing optional authentication:
a missing token is guest access; an invalid supplied token is 401.

| Endpoint | Behavior |
| --- | --- |
| GET /api/users/:userId | Public allowlist: _id, username, displayName, bio, avatarUrl, createdAt, isOwner. Only owner also receives revision. No query. |
| GET /api/users/:userId/tracks?page=1&limit=12 | Owner sees own public/private; everyone else public only. Only page/limit, max limit 100 and max page 1000000. Same artist/visibility filter for rows/count; newest createdAt then _id descending; existing artist/likedByMe enrichment. |
| PATCH /api/users/me | Auth required; revision plus at least one of displayName, bio, avatarUrl. Never accepts owner/user ID, username, role, email, password or Google/session fields. |

Display name: trimmed, single line, max 80; empty resets display to username.
Bio: plain text, trimmed, max 280; HTML is rendered as text.
Avatar: credential-free HTTPS URL, max 2048; null/empty restores the initial.
No server fetch/proxy of the avatar. External image errors fall back in the UI.
Unlisted/repeated/operator inputs are rejected. PATCH has an account-scoped
30/minute instance-local limit.

New User fields displayName, bio and profileRevision are optional, select:false
and excluded from existing Auth JSON. Legacy users require no migration. Profile
reads explicitly select public fields. PATCH performs one atomic revision-guarded
update and increments the revision; stale writes return 409. Existing sessions
and username/password/Google identities are preserved. No new/modified index,
startup mechanism or database-wide migration is required.

Frontend route: #/users/:userId?page=N. Header and creator names/avatars open the
profile. Owner has Edit profile, Account settings, Manage tracks and Upload.
Guest/foreign accounts have no private settings controls. Profile requests and
edits are discarded after page/session changes; updates reconcile an uncertain
result only if newer revision and submitted fields match. Auth header refreshes
only the matching current account's public avatar.

## Mixer and saved mixes

- An always-sized status row shows Changes not saved / Saved to My mixes without
  moving action buttons. Only configuration changes count, not playback/seek
  position. Leaving/reloading the document while signed in with unsaved settings
  invokes the browser's native beforeunload protection; ordinary in-app routing
  keeps the existing Continue listening behavior.
- My mixes adds source cover/fallback, updated date and concise stem/master/loop
  settings. Inaccessible source metadata/cover remains redacted.
- Each stem reports downloading bytes (percent only when Content-Length is
  available), decoding, loaded or error. No fabricated progress.
- Retry fetches/decodes only a failed stem and preserves successful AudioBuffers,
  channel/master settings and current edits. Retrying pauses playback; a later
  Play schedules all ready channels on one AudioContext start time. It never
  auto-resumes. Duplicate retries are blocked; failed attempts can be retried.
- Track changes/destroy abort pending requests and discard stale decode results.
  Saved-loop restoration after recovery occurs only if settings were not edited
  since the partial initial load. Existing loop/sync/Share Mix semantics remain.

## Verification and reproduction

Actual local results on the implementation source:

| Layer | Result | Limits |
| --- | --- | --- |
| Backend npm test | 882 tests passed, zero failures/skips | DB/provider mocks; includes 26 Profile HTTP tests |
| Frontend explicit suites | 123 tests passed, zero failures/skips | Includes 9 loading/retry tests and unsaved-state regression |
| Lint/build | Passed | 3 preexisting warnings: useMixer / TrackDetailPage set-state-in-effect; ListeningColumns fast refresh export |
| Real MongoDB/HTTP | 6 groups passed | MongoDB 8.0.34 WiredTiger, isolated single-node replica set, mongodb-memory-server 11.3.0 |
| Chrome local | 6 groups passed | Real local API/DB; generated WAVs, controlled audio failure/held responses; 320/360/390/1440 across three themes |
| Render/Vercel | Pending at this pre-release checkpoint | No production result is inferred from local verification |

These layers are separate, not added into one test total. Audio was decoded and
playback/settings inspected programmatically, not evaluated by human listening.

Backend:

~~~powershell
npm.cmd ci
npm.cmd run test:profiles
npm.cmd test
npm.cmd ci --prefix scripts/verification/track-idempotency --ignore-scripts
node scripts/verification/profiles.cjs
~~~

The proof never reads .env or accepts an external URI; it validates its random
loopback host/port/database/replica-set identity before DDL. It cleans HTTP, DB
connections, mongod and the exact temporary data directory in finally.
--serve prints nonsecret local fixture IDs/port and a stop-file path; create that
file to trigger teardown, or allow the 20-minute deadline. Raw JSON stays in Temp,
not Git. No shared DB, Cloudinary assets or production failure injection is used.

Frontend checks are npm run lint, npm run build and the existing explicit Auth,
filters, preview, mixer, Share Mix, Saved Mix and realtime suites. test:mixer
includes loading/retry tests once. Browser probes are not project test counts.

## Release

Review and merge backend feature -> dev -> main; wait for healthy new profile
endpoints before releasing frontend through the same flow. No env change or index
provisioning is required. Smoke with a uniquely marked fixture account/Tracks,
check guest/owner/private counts, profile edits without login changes, My Mixes
and mixer controls, then cleanup exact fixture IDs/owners/markers. Preserve
permanent demo, seed accounts/Tracks and existing assets. Runtime fault cases
remain local/mocked. Record deployment evidence separately from this checkpoint.
