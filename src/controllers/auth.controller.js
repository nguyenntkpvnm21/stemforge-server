const bcrypt = require('bcrypt');
const User = require('../models/User');
const { USERNAME, exactName, findLocalUser } = require('../services/local-identity.service');
const { createAccessToken } = require('../config/jwt');

async function register(req, res) {
  try {
    const { username, email, password } = req.body || {};

    if (
      typeof username !== 'string' ||
      (email !== undefined && typeof email !== 'string') ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'username, email, and password must be strings.',
      });
    }

    const normalizedUsername = username.trim();
    const normalizedEmail = email === undefined ? undefined : email.trim().toLowerCase();

    if (
      normalizedUsername.length < 2 ||
      normalizedUsername.length > 50
    ) {
      return res.status(400).json({
        message: 'Username must contain between 2 and 50 characters.',
      });
    }

    if (normalizedEmail !== undefined && (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    )) {
      return res.status(400).json({
        message: 'Provide a valid email address.',
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters and at most 72 UTF-8 bytes.',
      });
    }

    if (!USERNAME.test(normalizedUsername)) {
      return res.status(400).json({ message: 'Username may contain only letters, numbers, dots, underscores, and hyphens.' });
    }
    await User.init();
    if (normalizedEmail === undefined) {
      const indexes = await User.collection.listIndexes().toArray();
      if (indexes.some(index => index.unique && index.key.email === 1 &&
          Object.keys(index.key).length === 1 && !index.partialFilterExpression && !index.sparse)) {
        return res.status(503).json({ message: 'Username registration is awaiting database preparation. Please try again later.' });
      }
    }
    if (await User.exists({ username: exactName(normalizedUsername), passwordHash: { $type: 'string' } })) {
      return res.status(409).json({ message: 'Username is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      username: normalizedUsername,
      ...(normalizedEmail === undefined ? {} : { email: normalizedEmail }),
      usernameKey: normalizedUsername.toLowerCase(),
      passwordHash,
      role: 'user',
    });

    const accessToken = createAccessToken(user._id, user.sessionVersion);

    return res.status(201).json({
      data: {
        user: user.toJSON(),
        accessToken,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: error.keyPattern?.usernameKey ? 'Username is already registered.' : 'Email is already registered.',
      });
    }

    if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: 'Invalid registration data.',
      });
    }

    console.error('Registration failed:', error.name, error.code || '');

    return res.status(500).json({
      message: 'Unable to register. Please try again later.',
    });
  }
}

async function login(req, res) {
  try {
    const { username, email, password } = req.body || {};
    if (username !== undefined) {
      if (typeof username !== 'string' || username.trim().length < 2 || username.trim().length > 50 || /[\u0000-\u001f\u007f]/.test(username)) {
        return res.status(400).json({ message: 'Username must contain between 2 and 50 characters.' });
      }
      if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Password must contain at least 8 characters and at most 72 UTF-8 bytes.' });
      }
      const user = await findLocalUser(username);
      if (!user?.passwordHash || !await bcrypt.compare(password, user.passwordHash)) {
        return res.status(401).json({ message: 'Invalid username or password.' });
      }
      return res.json({ data: { user: user.toJSON(), accessToken: createAccessToken(user._id, user.sessionVersion) } });
    }

    if (
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'email and password must be strings.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return res.status(400).json({
        message: 'Provide a valid email address.',
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters and at most 72 UTF-8 bytes.',
      });
    }

    const user = await User.findOne({
      email: normalizedEmail,
    }).select('+passwordHash');

    if (!user || !user.passwordHash) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    const accessToken = createAccessToken(user._id, user.sessionVersion);

    return res.status(200).json({
      data: {
        user: user.toJSON(),
        accessToken,
      },
    });
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    console.error('Login failed:', error.name, error.code || '');

    return res.status(500).json({
      message: 'Unable to log in. Please try again later.',
    });
  }
}

function getMe(req, res) {
  return res.status(200).json({
    data: {
      user: req.user.toJSON(),
    },
  });
}

module.exports = { register, login, getMe };