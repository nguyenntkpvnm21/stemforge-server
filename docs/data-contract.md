# Track and Stem Data Contract

**Status: Draft - awaiting Phuc's review of the updated response fields.**
Response review dated October 18, 2026; Upload handoff reviewed November 12, 2026.
This is not a fully approved contract.
The sample [data-contract.json](data-contract.json) is a Track **response** object,
not a create/PATCH payload. URLs are illustrative and cannot play audio.

## Review record

Based on Phuc's original-contract PR feedback supplied by Nguyen, Phuc confirmed:

- stemId as the mixer channel key and preservation of stem array order.
- Stems start at zero; timeline equals the longest stem; maximum four stems.
- Duration in seconds, fileSize in bytes, and nullable coverImageUrl.
- One normal account type; Creator and Listener are activities.
- The data, data/pagination, and message response wrappers.

Nguyen authorized implementing Phuc's requested artist and likedByMe additions.
Phuc's final approval and copying the updated JSON into stemforge-client remain
pending. This feedback concerns the original PR, not the later five-question
proposal. It does not resolve collection, stem-management, download enforcement,
multi-upload request design, or partial-upload cleanup decisions.

## Track and Stem fields

| Field | JSON type | Contract |
| --- | --- | --- |
| _id, artistId | string | Track and owner ObjectId strings; artistId remains an ID, not a populated object. |
| artist | object or null | Response only: exactly _id (ObjectId string), username (string), displayName (string), avatarUrl (string or null). No email, role, passwordHash, timestamps, or other User fields. |
| likedByMe | boolean | Response only: current account's Like membership, always false for guests. Not inferred from global likesCount. |
| title, genre, key | string | Nonempty; trimmed when stored. No fixed genre/key enum. |
| bpm | number | Positive finite number, not a numeric string. |
| tags | string array | Nonempty trimmed entries; defaults to []. |
| coverImageUrl | string or null | HTTPS URL or null; defaults to null. |
| description | string | Defaults to empty string. |
| isPublic, isDownloadable | boolean | Explicit booleans on create; see access/download limits below. |
| stems | Stem array | 1-4 entries; preserve order. |
| likesCount | integer | Nonnegative safe integer, maintained by backend. |
| createdAt | string | ISO 8601 UTC timestamp, assigned by backend. |

Each Stem has stemId (server-generated ObjectId string), name (nonempty string),
audioUrl (HTTPS string), duration (positive finite seconds), and fileSize (positive
safe integer bytes). The current API imposes no field-specific maximum lengths.
No Track updatedAt or internal __v is returned.

**Missing author policy for group confirmation:** if artistId no longer identifies
a User, an otherwise accessible Track still returns 200 with artist=null, original
artistId preserved, and likedByMe computed normally. Lists retain that Track and
their pagination totals. Frontend must handle null, for example a generic missing-
author label/avatar. A database lookup error is an error response, not artist=null.

## Public names (backend addition requested December 11, 2026)

Render author credits from artist.displayName, falling back to artist.username for
older responses. displayName uses the current edited profile name and falls back
to username when unset. Username keeps its sign-in meaning. Comment responses use
the same convention in author.displayName; a missing User retains the historical
comment name and a null avatar. No displayName is stored on Track/Comment or
accepted as their author input. Existing 24-hour Track creation receipts remain
immutable, including older receipts without this additive field. This addition
does not constitute overall contract approval; the contract remains Draft.

## Responses and input allowlists

Historical local backend follow-up (November 3; no Render check in that run):
POST Track additionally accepts optional account-scoped Idempotency-Key with
immutable original 201 replay
for 24 hours, payload-mismatch 409 and unresolved 409/503 retry handling. There are
no new Track/Stem input or response fields. After expiry, reusing the key may create
a new Track; replay after DELETE is the original receipt, not recreation.
See [exact HTTP/header contract, index release gate and evidence limits](TRACK_CREATE_IDEMPOTENCY.md).
The overall contract remains Draft; implementation authorization is not group approval.

- GET `/api/tracks`: 200 `{data: Track[], pagination:{page,limit,total,totalPages}}`.
  Public Tracks only for guests and signed-in users. Default page=1/limit=12,
  limit 1-100; newest-first then _id descending. Zero total means totalPages=0.
- GET `/api/tracks/:trackId`: 200 `{data: Track}`. Guests can see public Tracks;
  signed-in owners can also see their own private Tracks.
- POST `/api/tracks`: authenticated, 201 `{data: Track}`. Required input: title,
  genre, bpm, key, isPublic, isDownloadable, stems. Each input stem has only name,
  audioUrl, duration, fileSize. Optional input: tags, coverImageUrl, description.
- PATCH `/api/tracks/:trackId`: owner only, 200 `{data: Track}`. At least one of
  title/genre/bpm/key/tags/coverImageUrl/description/isPublic/isDownloadable. No stem
  updates. Omitted fields remain unchanged; clear tags with [], description with
  an empty string, and cover with null.
- POST/PATCH perform the Track write and response enrichment in one transaction.
  All transaction queries share one session and run sequentially. A lookup error
  rolls back the new Track or metadata update; success is sent only after commit.
  Query failure is not converted to an empty Like state or missing author.
- Both artist and likedByMe appear on **all four** Track response operations.
  They are computed response data, never Track schema fields or accepted input.
  Backend also assigns _id/artistId/stemId/likesCount/createdAt. Unknown fields
  and response-only fields in POST/PATCH return 400.
- GET/PUT/DELETE `/api/tracks/:trackId/like` remain authenticated, no body, 200
  `{data:{trackId,isLiked,likesCount}}`. isLiked is unchanged; do not rename it
  to likedByMe. PUT/DELETE are idempotent. Only public or own private Tracks
  are accessible. DELETE Track remains owner-only, empty 204, with Like cascade.
- Errors retain `{message:string}` and HTTP status handling. Foreign private
  access/foreign-owner edits return 404. Public list/detail accept optional
  Bearer auth; a supplied invalid/expired token/header returns 401. Guests get
  likedByMe=false. All Track responses use Cache-Control: no-store.

List enrichment uses one author query for distinct page owners and at most one
membership query restricted to current user/page Track IDs, never per Track.
Guests skip membership queries; empty pages skip both enrichment queries.
GET list/detail counters and derived membership are separate reads, not one
transaction snapshot. POST/PATCH enrichment shares the write transaction's
snapshot. Use the dedicated Like endpoint's returned state after Like/Unlike.

## Upload and mixer integration

Current upload is POST `/api/uploads/audio`: Bearer auth, exactly one multipart
file in audio, MP3/WAV/FLAC up to 20 MiB, 10 attempts/account/15 minutes. It returns
201 `{data:{audioUrl,duration,fileSize,publicId}}`; it does not create a Track.
Frontend can compose 1-4 StemInput objects from uploads plus chosen names/order.
Select name/audioUrl/duration/fileSize explicitly; publicId is not a Stem field.
Phuc's reply supplied by Nguyen agrees to separate requests (option A), with at
most two uploads in flight, followed by one Track. The specification requires
simultaneous multi-stem capability without explicitly mandating one HTTP request.
This is a limited MVP design agreement; it does not approve the whole contract.

The [frontend Upload handoff](UPLOAD_FRONTEND_HANDOFF.md) records that agreement,
Phuc's PR #6 report (short SHA `8bd80b3`) and the remaining code/preview acceptance.
The owner-scoped frozen intent/key/body recovery rules must be preserved: a broad
4xx or form-edit handler must not discard an unresolved intent. Optional
Idempotency-Key protects Track creation only; uploads may leave unreferenced assets
after failure/cancellation.
No general release/cleanup API or upload ownership ledger is implemented.
The [November 12 checkpoint](PROJECT_STATUS.md#release-and-integration-checkpoint-november-12-2026)
separates source/Git/test checks from supplied historical acceptance evidence.

Files must already be aligned. Backend stores metadata and does not align audio.
The confirmed timeline uses the longest stem; the old draft's shorter-stem-silence
rule is consistent with this proposal but was not separately confirmed in the
quoted feedback. Backend supports FLAC beyond the document's MP3/WAV formats.

## Decisions still open

- My Collection: Like-derived list versus independent saved collection.
- Stem management: metadata-only MVP versus whole-array replacement versus
  individual add/remove/replace/reorder, including stable-ID semantics.
- Download MVP backend is now implemented locally (not deployed): authenticated
  `GET /api/tracks/:trackId/stems/:stemId/download` checks Track visibility and
  isDownloadable=true, then returns a five-minute original attachment link.
  See [handoff and delivery limits](DOWNLOAD_FRONTEND_HANDOFF.md). Frontend/provider
  acceptance, protected playback and asset revocation remain separate work.
  isPublic protects Track API access, not known public audio URLs; already issued
  links remain usable until expiry. This implementation does not approve the
  overall Draft contract.
- Multi-upload request design, partial failure/retry handling, and orphan asset
  cleanup. Deleting Track currently does not delete Cloudinary audio.
- Missing-author null behavior above awaits frontend acceptance.

Full payload examples and prior review context: [DATA_CONTRACT_PROPOSAL.md](DATA_CONTRACT_PROPOSAL.md).
