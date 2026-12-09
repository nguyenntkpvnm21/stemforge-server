const { createFrontendOriginPolicy } = require('../config/frontend-origins');

// GIS uses a JavaScript callback and an application/json POST, not Google's form POST.
// Reject missing/untrusted origins so another site cannot establish or link a session.
module.exports = function googleOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin || !createFrontendOriginPolicy().origins.includes(origin)) {
    return res.status(403).json({ message: 'Google sign-in must start from the StemForge website.' });
  }
  if (!req.is('application/json')) {
    return res.status(415).json({ message: 'Use application/json for Google sign-in.' });
  }
  return next();
};
