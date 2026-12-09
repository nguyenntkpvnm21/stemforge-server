# Authentication UX, Google sign-in, and password recovery

Status: implementation prepared locally for review. Google/SMTP production configuration and real-provider acceptance are pending. The overall Track/Stem contract remains Draft.

## Behavior

Ordinary registration now requires only username and password. The form has no email input. New usernames use 2-50 ASCII letters, numbers, dots, underscores or hyphens. The hidden lowercase usernameKey has a unique partial index, making login and duplicate checks case-insensitive. Registration validates username and UTF-8 password limits before sending. Backend message-only validation errors map to fields. Username is retained when moving from Register to Log in. Auth 429 responses disable the button and submit handler for Retry-After, including navigation between forms. If that header is missing, the UI uses a 60-second fallback. The existing 20-per-IP / 15-minute Auth quota is retained.

The optional Google button uses Google Identity Services' JavaScript popup callback. The frontend sends the credential to the backend as JSON. The backend requires an exact allowed Origin and JSON, then verifies the Google signature, issuer, audience and expiry using google-auth-library. It never trusts a browser-supplied user ID or profile. The verified sub identifies the provider account.

New Gmail / verified Workspace identities receive a passwordless StemForge account and the same StemForge JWT response used by password login. A matching existing email receives 409 GOOGLE_LINK_REQUIRED. The user signs in to the existing account, opens Account settings by selecting their header name, and explicitly links the matching Google identity. Linking retains the User ID and resources. Third-party Google email addresses must register with email/password before linking. Google-only accounts use Google to log in and receive the generic 401 on password login.

Google identifiers, usernameKey, reset fields and session versions are excluded from User JSON. User ID, username and avatar fields are preserved. Email is optional for username-only accounts. Google does not overwrite existing profile data. A new Google account uses its display name and the default avatar fallback.

Password recovery accepts username and gives the same 202 message for unknown, unlinked and Google-only accounts. Only password accounts with a recovery email receive a link. New username-only accounts can optionally link Google from Account settings to enable recovery. Google sign-in itself can restore access after linking. Accounts without a linked method cannot use mail recovery. Legacy API callers may still send email. The database stores a SHA-256 hash and 15-minute expiry. The raw 32-byte token is sent only in the email link fragment and is never returned by the API. Reset atomically consumes the token, saves a bcrypt cost-12 hash and increments sessionVersion. Parallel consumption permits one success. Old JWTs are rejected by REST and socket handshakes. Existing sockets on this process are disconnected. Fresh login is required. This is the existing single-instance realtime scope.

Recovery has a separate shared quota of 5 forgot/reset requests per IP per 15 minutes. A send failure clears only the token from that attempt and returns the generic 202 to avoid exposing account existence. SMTP delivery failures require operator monitoring. This response does not guarantee email delivery. Ordinary registration neither requests nor fabricates an email address. Explicit linking for an account without email requires the current StemForge password and an authoritative Gmail/Workspace identity before attaching its recovery email.

## Endpoints

All Auth responses have Cache-Control: no-store. See Swagger for schemas and status codes.

| Endpoint | Input | Successful response |
| --- | --- | --- |
| POST /api/auth/google | credential | 200 AuthResponse |
| POST /api/auth/google/link | Bearer token and credential | 200 AuthResponse, same User ID |
| GET /api/auth/methods | Bearer token | data.googleLinked and data.hasPassword |
| POST /api/auth/forgot-password | username | 202 message |
| POST /api/auth/reset-password | token and password | 200 message |

The callback flow deliberately does not use Google's HTML form-post or a cookie session. Google POST requests must originate from an allowed frontend origin. Keep CORS exact and do not introduce wildcards. Google credentials are transient. Application requests use the StemForge token. The frontend does not forward either token to audio/CDN hosts.

## Configuration and rollout

Create a Google OAuth Web Client. Configure branding, support email, authorized domain and a published privacy policy. Add exact JavaScript origins for https://stemforgelab.online, https://www.stemforgelab.online and the localhost origin actually used for testing. Add individual preview origins only when needed. The chosen popup callback does not use a backend redirect URI.

Backend optional variables:
- GOOGLE_CLIENT_ID, the OAuth Web Client ID.
- AUTH_FRONTEND_URL=https://stemforgelab.online, a stable HTTPS origin without a path.
- SMTP_HOST, SMTP_PORT (587 by default, or 465 for implicit TLS), SMTP_USER, SMTP_PASSWORD and SMTP_FROM. Use a transactional mail provider and an authorized sender. TLS is required.

Frontend optional variable:
- VITE_GOOGLE_CLIENT_ID, the same Web Client ID. This identifier is public configuration. Rebuild Vite after changing it.

Without a client ID, password forms remain usable and the Google button is hidden. Without a complete mail configuration, recovery returns a clear 503. Never put SMTP credentials or tokens in VITE variables. Keep secrets in provider environment settings.

Before enabling Google in production, provision and verify the additive unique partial users index:

- keys: { googleSub: 1 }
- options: { unique: true, partialFilterExpression: { googleSub: { $type: "string" } } }
- default name: googleSub_1

An operator can inspect the index catalog through the existing approved database maintenance workflow, then run exactly:
~~~javascript
await User.collection.createIndex(
  { googleSub: 1 },
  { unique: true, partialFilterExpression: { googleSub: { $type: "string" } } }
);
const indexes = await User.collection.listIndexes().toArray();
// Confirm the key, unique option and partial filter shown above.
~~~
Use a verified project connection, honor DNS_SERVERS and disconnect in finally. If an existing same-key index has incompatible options or duplicate subjects exist, stop for assessment. Do not replace or delete indexes automatically.

Existing users have no googleSub and coexist under that partial index. User.init follows the application's existing Mongoose index behavior, but deployment should verify the index explicitly before opening Google sign-in. The isolated proof verifies idempotent index creation. Shared database indexes have not been changed. The isolated migration proof intentionally replaces the known legacy email index.

The implementation also adds optional hidden reset fields and sessionVersion (default zero) to User. Existing JWTs without ver represent version zero, retaining backward compatibility until a password reset. No user-ID migration is needed.

Release backend before frontend. Set configuration privately in Render/Vercel, verify health and CORS, then accept real Google first sign-in, repeat sign-in, existing-account linking, popup cancellation, mail delivery, reset expiry and one-time use. Verify old sessions are rejected, and the account's tracks/collection are preserved. Configuration and provider acceptance have not been performed by this change.

## Reproduction and evidence

## Username-only correction and index migration

The user selected two separate sign-in methods. Ordinary registration and login use username/password. Google uses Continue with Google. Existing email/password API requests remain compatible for older clients; they do not appear as an email form on the new UI.

Legacy users retain their IDs, email and display names. Login first resolves a canonical usernameKey, then searches for an exact case-insensitive legacy password name. It never chooses an arbitrary match when older names collide. Ambiguous legacy names return 409 and require an owner-confirmed unique handle. No shared account names were rewritten. New registrations cannot claim an existing local password name.

A username-only account can explicitly link Google after confirming its current password. If that Google email already belongs to another User, linking stops with 409 rather than merging accounts. For accounts already carrying an email, the matching-email requirement remains. The new registration payload is {username, password}; login sends the same two fields.

There is an intentional index migration before enabling the new signup form. MongoDB's old full unique email_1 index permits only one missing email. The operator should prepare an approved maintenance window, inspect the dry-run, and then apply:
~~~powershell
node scripts/prepare-auth-indexes.js
node scripts/prepare-auth-indexes.js --apply
node scripts/prepare-auth-indexes.js
~~~
The script honors DNS_SERVERS, verifies the explicitly selected database and disconnects in finally. Apply creates unique partial indexes for usernameKey (local_username_unique), email (user_email_present_unique) and googleSub (googleSub_1). It verifies the replacement email index before removing only the recognized full email_1 index. User documents and unrelated indexes are preserved. Conflicting or unknown full email index definitions stop for operator assessment. Stop older application instances that could recreate the full email index during the maintenance window. The index names/options are part of this reviewed migration.

Do not run syncIndexes or drop the database. The script is dry-run by default. It has not been applied to the shared database. Username-only registration returns 503 while an incompatible full email index remains. Real MongoDB verification demonstrates dry-run, apply, repeat apply, multiple missing-email accounts and concurrent same-username signup.

The earlier 800-test / 4-group result was collected before the username-only correction. On the revised source, the actual full backend run passed **815 tests**, including **112 Auth tests**. The frontend still passed its 74 tests across five suites, with lint/build successful and the same existing warnings. The revised real MongoDB proof passed **6 groups**. Separate Chrome local mocks verified two-field forms and exact username/password payloads, username handoff, duplicate errors, countdown, explicit password-confirmed Google linking, independent Google login, old callbacks, recovery and mobile layout.

Backend base: 7e638a9c72d2e12d8538e9c2be0b4e6c045d2b08. Frontend base: 141fdf0bdce1b624f2d305de1b06681d39bb98b7. Both use feature/auth-google-recovery in separate repositories. The evaluated source includes the uncommitted feature diff.

Backend commands:

~~~powershell
npm.cmd ci
npm.cmd run test:auth
npm.cmd test
npm.cmd ci --prefix scripts/verification/track-idempotency --ignore-scripts
node scripts/verification/auth-upgrade.cjs
~~~

The opt-in proof reuses mongodb-memory-server 11.3.0 from the existing nested tools lockfile and pins MongoDB 8.0.34. It creates a single-node WiredTiger replica set on 127.0.0.1 and a random database. It never loads dotenv, accepts a database URI or falls back to MONGO_URI. An optional MONGOMS_SYSTEM_BINARY can select a previously verified official MongoDB binary. Finally closes HTTP/sockets, removes only its own isolated database, disconnects Mongoose and stops/cleans the replica set.

Earlier Windows results before the username-only correction:
- Backend full npm test: 800 passed, zero failures/skips. Includes 97 Auth tests (77 existing plus 20 new).
- Google tests use real RSA signatures and google-auth-library verification with a fixture certificate provider. DB/mail operations are mocked in the automated suite.
- Separate real MongoDB proof: 4 groups passed for partial index/concurrent sign-in, account coexistence/linking, concurrent one-time reset/session invalidation, and expired/consumed tokens. Cleanup completed. These groups are not added to the automated-test count.
- Frontend lint/build passed. The existing mixer refs/set-state and component-export warnings remain.
- Frontend suites passed: Auth 5, filters 27, mixer 10, Share Mix 4, realtime 28.
- Separate local Chrome probes passed for prevalidation/error mapping, email handoff, Retry-After button/handler and cross-form persistence, registration auto-login/next, Google login/linking/reload, email collision, unmount/late response/old callback, recovery/reset UI and 320/360/390px layout. Provider script and API responses were intercepted. No production mutation occurred.

Real Google account login, public consent/branding, provider outages, real SMTP delivery and Render/Vercel deployment remain unverified. No credentials were requested in chat. Existing audit findings are tracked separately. The added google-auth-library 11.4.0 and nodemailer 10.6.5 did not introduce the reported advisory paths; the application audit reports 7 flagged packages (5 moderate, 1 high, 1 critical), including the preexisting swagger-jsdoc dependency path to cross-spawn and the conditional Multer warning. The optional MongoDB tool audit has separate findings and is not a runtime dependency.

No shared database, Cloudinary asset, production configuration or protected account was changed.
