const nodemailer = require('nodemailer');

function configuration() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, AUTH_FRONTEND_URL } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !SMTP_FROM || !AUTH_FRONTEND_URL) return null;
  let origin;
  try {
    const url = new URL(AUTH_FRONTEND_URL);
    if (url.protocol !== 'https:' && url.origin !== 'http://localhost:5173') return null;
    if (url.href !== url.origin + '/') return null;
    origin = url.origin;
  } catch { return null; }
  const port = Number(SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host: SMTP_HOST, port, user: SMTP_USER, pass: SMTP_PASSWORD, from: SMTP_FROM, origin };
}

async function sendReset(email, token) {
  const config = configuration();
  if (!config) throw new Error('Password recovery is not configured.');
  const transport = nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  try {
    const url = config.origin + '/#/reset-password?token=' + encodeURIComponent(token);
    await transport.sendMail({
      from: config.from, to: email, subject: 'Reset your StemForge password',
      text: 'Use this link within 15 minutes to reset your password:\n\n' + url +
        '\n\nIf you did not request this, you can ignore this email.',
    });
  } finally { transport.close(); }
}
module.exports = { isConfigured: () => Boolean(configuration()), sendReset };
