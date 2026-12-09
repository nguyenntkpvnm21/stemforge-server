const { OAuth2Client } = require('google-auth-library');
const client = new OAuth2Client();

async function verifyCredential(credential) {
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw Object.assign(new Error('Google sign-in is not configured.'), { status: 503 });
  }
  if (typeof credential !== 'string' || credential.length > 16384 || !credential) {
    throw Object.assign(new Error('A Google credential is required.'), { status: 400 });
  }
  let ticket;
  try {
    ticket = await client.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
  } catch {
    throw Object.assign(new Error('Google sign-in could not be verified. Please try again.'), { status: 401 });
  }
  const claims = ticket.getPayload();
  if (typeof claims?.sub !== 'string' || !claims.sub || claims.sub.length > 255 || typeof claims.email !== 'string' || claims.email_verified !== true) {
    throw Object.assign(new Error('Use a Google account with a verified email address.'), { status: 403 });
  }
  return claims;
}

module.exports = { verifyCredential };
