const express = require('express');
const {
  register,
  login,
  getMe,
} = require('../controllers/auth.controller');
const authenticate = require('../middlewares/auth.middleware');
const authRateLimiter = require('../middlewares/auth-rate-limit.middleware');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');

  if (process.env.PROXY_DEBUG === 'true') {
    console.info(
      'Auth proxy diagnostic:',
      JSON.stringify({
        trustProxyHops: req.app.get('trust proxy'),
        clientIp: req.ip,
        proxyIps: req.ips,
        socketIp: req.socket.remoteAddress,
        forwardedFor: req.get('x-forwarded-for') || null,
      })
    );
  }

  next();
});

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new account
 *     description: Creates a username/password account without requiring email. Usernames use 2-50 ASCII letters, numbers, dots, underscores or hyphens and are unique without regard to case. Legacy callers may still supply a valid email. The server assigns the user role.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 50
 *                 example: nguyen_test
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 example: nguyen.test@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 writeOnly: true
 *                 minLength: 8
 *                 description: At least 8 characters and at most 72 UTF-8 bytes. Spaces are preserved.
 *     responses:
 *       '201':
 *         description: Account created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       '400':
 *         description: Invalid registration data or malformed JSON request body.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: Username or optional email is already registered.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '413':
 *         description: The JSON request body exceeds the parser size limit.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '429':
 *         description: The shared limit of 20 registration and login requests per IP within 15 minutes has been exceeded.
 *         headers:
 *           Retry-After:
 *             description: Seconds to wait before retrying.
 *             schema:
 *               type: integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '503':
 *         description: Username-only signup is waiting for the reviewed database index preparation.
 *       '500':
 *         description: Registration failed because of a server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/register', authRateLimiter, register);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in with a username and password
 *     description: Uses username and password and returns an access token valid for one hour. Unique legacy display names are supported. Ambiguous legacy names return 409. Legacy API callers may still use email and password.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [password]
 *             anyOf:
 *               - required: [username]
 *               - required: [email]
 *             properties:
 *               username: { type: string, minLength: 2, maxLength: 50 }
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 example: nguyen.test@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 writeOnly: true
 *                 minLength: 8
 *                 description: At least 8 characters and at most 72 UTF-8 bytes. Spaces are preserved.
 *     responses:
 *       '200':
 *         description: Login successful.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       '400':
 *         description: Invalid login data or malformed JSON request body.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '409':
 *         description: A legacy username is ambiguous and needs an owner-confirmed login name.
 *       '401':
 *         description: Invalid username or password, or legacy email credentials rejected.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '413':
 *         description: The JSON request body exceeds the parser size limit.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '429':
 *         description: The shared limit of 20 registration and login requests per IP within 15 minutes has been exceeded.
 *         headers:
 *           Retry-After:
 *             description: Seconds to wait before retrying.
 *             schema:
 *               type: integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Login failed because of a server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/login', authRateLimiter, login);

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Get the current account
 *     description: Requires a valid access token and an existing account.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Current account information.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/UserResponse'
 *       '401':
 *         description: Access token is missing, invalid, or expired, or the account no longer exists.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Authentication failed because of a server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/me', authenticate, getMe);

/**
 * @openapi
 * /api/auth/google:
 *   post:
 *     tags: [Auth]
 *     summary: Sign in or register with a verified Google identity
 *     description: JSON callback flow. Requires an exact allowed Origin. Uses the verified Google sub. Existing email accounts require explicit authenticated linking. Returns a StemForge access token, never a Google token.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GoogleCredential'
 *     responses:
 *       '200':
 *         description: Signed in or registered.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       '400':
 *         description: Missing or invalid credential input.
 *       '401':
 *         description: Google credential rejected.
 *       '403':
 *         description: Origin denied, email unverified, or third-party email requires prior registration.
 *       '409':
 *         description: GOOGLE_LINK_REQUIRED. Log in with the existing account and explicitly link Google.
 *       '415':
 *         description: JSON is required.
 *       '429':
 *         description: Shared authentication quota exceeded. Honor Retry-After.
 *       '503':
 *         description: Google sign-in is not configured.
 * /api/auth/google/link:
 *   post:
 *     tags: [Auth]
 *     summary: Explicitly link Google to the authenticated account
 *     description: Requires an allowed Origin and an unused verified Google identity. Existing email must match. A username-only account must confirm its current password before adding Google and its recovery email. Retains the User ID and resources.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GoogleCredential'
 *     responses:
 *       '200':
 *         description: Linked. Returns AuthResponse with the same User ID.
 *       '400':
 *         description: Invalid input.
 *       '401':
 *         description: Authentication or Google credential rejected.
 *       '403':
 *         description: Origin denied or Google email unverified.
 *       '409':
 *         description: Email mismatch, identity already linked, or concurrent linking conflict.
 *       '415':
 *         description: JSON is required.
 *       '429':
 *         description: Shared authentication quota exceeded.
 *       '503':
 *         description: Google sign-in is not configured.
 * /api/auth/methods:
 *   get:
 *     tags: [Auth]
 *     summary: Get sign-in method flags for the current account
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: data contains boolean googleLinked and hasPassword. Provider identifiers and password hashes are never returned.
 *       '401':
 *         description: Authentication required.
 * /api/auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Request password recovery by username
 *     description: Returns the same 202 message for unknown and Google-only accounts. Only password accounts with a recovery email receive email. Username-only accounts need to link Google first. Links expire in 15 minutes. Shares a separate recovery quota of 5 requests per IP per 15 minutes with reset-password.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             anyOf:
 *               - required: [username]
 *               - required: [email]
 *             properties:
 *               username: { type: string, minLength: 2, maxLength: 50 }
 *               email: { type: string, format: email, maxLength: 254 }
 *     responses:
 *       '202':
 *         description: Request accepted. Delivery and account existence are not disclosed.
 *       '400':
 *         description: Invalid username or legacy recovery email.
 *       '429':
 *         description: Recovery quota exceeded. Honor Retry-After.
 *       '503':
 *         description: Password recovery is not configured.
 * /api/auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Consume a one-time password reset link
 *     description: Atomically updates the password, consumes the token, and increments the account session version. Old REST tokens and new socket handshakes are rejected. Existing sockets on this instance are disconnected. Returns a message and requires a fresh login.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, password]
 *             properties:
 *               token: { type: string, pattern: '^[a-f0-9]{64}$' }
 *               password: { type: string, format: password, minLength: 8, description: Maximum 72 UTF-8 bytes. Spaces are preserved. }
 *     responses:
 *       '200':
 *         description: Password updated. Log in again.
 *       '400':
 *         description: Password invalid or link invalid, expired, or already consumed.
 *       '429':
 *         description: Recovery quota exceeded. Honor Retry-After.
 */

const provider = require('../controllers/auth-provider.controller');
const googleOrigin = require('../middlewares/google-origin.middleware');
const { rateLimit } = require('express-rate-limit');
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { message: 'Too many recovery requests. Please wait before trying again.' },
});
router.post('/google', googleOrigin, authRateLimiter, provider.googleLogin);
router.post('/google/link', googleOrigin, authRateLimiter, authenticate, provider.linkGoogle);
router.get('/methods', authenticate, provider.methods);
router.post('/forgot-password', recoveryLimiter, provider.forgotPassword);
router.post('/reset-password', recoveryLimiter, provider.resetPassword);
router.recoveryLimiter = recoveryLimiter;
module.exports = router;