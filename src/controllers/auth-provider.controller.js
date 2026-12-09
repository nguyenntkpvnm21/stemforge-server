const bcrypt = require('bcrypt');
const { randomBytes, createHash } = require('node:crypto');
const User = require('../models/User');
const { createAccessToken } = require('../config/jwt');
const google = require('../services/google-auth.service');
const mail = require('../services/password-mail.service');
const authEvents = require('../services/auth-events.service');

const { findLocalUser } = require('../services/local-identity.service');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECOVERY_MESSAGE = 'If this account has a recovery email, a reset link will be sent. Check your inbox and spam folder.';
function authResponse(user) {
  return { data: { user: user.toJSON(), accessToken: createAccessToken(user._id, user.sessionVersion) } };
}
function fail(res, error) {
  if (error.status) return res.status(error.status).json({ message: error.message });
  console.error('Auth operation failed:', error.name, error.code || '');
  return res.status(500).json({ message: 'Unable to complete this request. Please try again later.' });
}
async function googleLogin(req, res) {
  try {
    const claims = await google.verifyCredential(req.body?.credential);
    let user = await User.findOne({ googleSub: claims.sub }).select('+googleSub');
    if (user) return res.json(authResponse(user));
    const email = claims.email.trim().toLowerCase();
    if (await User.exists({ email })) {
      return res.status(409).json({
        code: 'GOOGLE_LINK_REQUIRED',
        message: 'This email already has an account. Log in with your password, then link Google from Account settings.',
      });
    }
    // Google is authoritative for Gmail and verified Workspace domains.
    if (!email.endsWith('@gmail.com') && !claims.hd) {
      return res.status(403).json({
        message: 'Register with a username and password first, then link Google from Account settings.',
      });
    }
    const name = String(claims.name || email.split('@')[0]).trim().slice(0, 50);
    await User.init();
    try {
      user = await User.create({
        username: name.length >= 2 ? name : 'Listener', email, googleSub: claims.sub, role: 'user',
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      // A concurrent request can create the same identity. Never link by email here.
      user = await User.findOne({ googleSub: claims.sub }).select('+googleSub');
      if (!user) return res.status(409).json({
        code: 'GOOGLE_LINK_REQUIRED', message: 'This email already has an account. Log in and link Google from Account settings.',
      });
    }
    return res.json(authResponse(user));
  } catch (error) { return fail(res, error); }
}
async function linkGoogle(req, res) {
  try {
    const claims = await google.verifyCredential(req.body?.credential);
    if (!req.user.email) {
      if (!claims.email.toLowerCase().endsWith('@gmail.com') && !claims.hd) {
        return res.status(403).json({ message: 'Use Gmail or a verified Google Workspace account to add a recovery email.' });
      }
      const local = await User.findById(req.user._id).select('+passwordHash');
      const password = req.body?.password;
      if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72 ||
          !local?.passwordHash || !await bcrypt.compare(password, local.passwordHash)) {
        return res.status(403).json({ message: 'Confirm your current StemForge password to link Google.' });
      }
      const owner = await User.findOne({ email: claims.email.trim().toLowerCase() }).select('_id');
      if (owner && String(owner._id) !== String(req.user._id)) {
        return res.status(409).json({ message: 'This Google email belongs to another StemForge account. These accounts cannot be merged automatically.' });
      }
    } else if (claims.email.trim().toLowerCase() !== req.user.email) {
      return res.status(409).json({ message: 'Choose the Google account with the same email as your StemForge account.' });
    }
    const linked = await User.findOne({ googleSub: claims.sub }).select('+googleSub');
    if (linked && String(linked._id) !== String(req.user._id)) {
      return res.status(409).json({ message: 'This Google account is linked to another account.' });
    }
    let user;
    try {
      user = await User.findOneAndUpdate({
        _id: req.user._id,
        $or: [{ googleSub: { $exists: false } }, { googleSub: claims.sub }],
      }, { $set: { googleSub: claims.sub, ...(!req.user.email ? { email: claims.email.trim().toLowerCase() } : {}) } }, { returnDocument: 'after', runValidators: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    if (!user) return res.status(409).json({ message: 'Google linking changed. Reload Account settings and try again.' });
    return res.json(authResponse(user));
  } catch (error) { return fail(res, error); }
}
async function methods(req, res) {
  try {
    const user = await User.findById(req.user._id).select('+googleSub +passwordHash');
    if (!user) return res.status(401).json({ message: 'Authentication required.' });
    return res.json({ data: { googleLinked: Boolean(user.googleSub), hasPassword: Boolean(user.passwordHash) } });
  } catch (error) { return fail(res, error); }
}
async function forgotPassword(req, res) {
  const { username, email } = req.body || {};
  if (username !== undefined && (typeof username !== 'string' || username.trim().length < 2 || username.trim().length > 50 || /[\u0000-\u001f\u007f]/.test(username))) {
    return res.status(400).json({ message: 'Username must contain between 2 and 50 characters.' });
  }
  if (username === undefined && (typeof email !== 'string' || email.trim().length > 254 || !EMAIL.test(email.trim()))) {
    return res.status(400).json({ message: 'Provide a valid email address.' });
  }
  if (!mail.isConfigured()) {
    return res.status(503).json({ message: 'Password recovery is currently unavailable. Please try again later.' });
  }
  try {
    let user;
    if (username !== undefined) {
      try { user = await findLocalUser(username); }
      catch (error) { if (error.status !== 409) throw error; }
    } else user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    if (user?.passwordHash && user.email) {
      const token = randomBytes(32).toString('hex');
      const hash = createHash('sha256').update(token).digest('hex');
      await User.updateOne({ _id: user._id }, { $set: {
        passwordResetHash: hash, passwordResetExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      } });
      try { await mail.sendReset(user.email, token); }
      catch (error) {
        await User.updateOne({ _id: user._id, passwordResetHash: hash },
          { $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1 } });
        console.error('Reset email delivery failed:', error.name);
      }
    }
    return res.status(202).json({ message: RECOVERY_MESSAGE });
  } catch (error) { return fail(res, error); }
}
async function resetPassword(req, res) {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
  }
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ message: 'Password must contain at least 8 characters and at most 72 UTF-8 bytes.' });
  }
  try {
    const hash = createHash('sha256').update(token).digest('hex');
    const filter = { passwordResetHash: hash, passwordResetExpiresAt: { $gt: new Date() } };
    // Avoid expensive hashing for already invalid links. The update rechecks expiry and one-time use.
    if (!await User.exists(filter)) {
      return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.findOneAndUpdate({
      passwordResetHash: hash, passwordResetExpiresAt: { $gt: new Date() },
    }, {
      $set: { passwordHash }, $inc: { sessionVersion: 1 },
      $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1 },
    }, { returnDocument: 'after', runValidators: true });
    if (!user) return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
    authEvents.passwordReset(user._id);
    return res.json({ message: 'Password updated. Log in with your new password.' });
  } catch (error) { return fail(res, error); }
}
module.exports = { googleLogin, linkGoogle, methods, forgotPassword, resetPassword };
