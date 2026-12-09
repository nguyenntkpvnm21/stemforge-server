const { EventEmitter } = require('node:events');
const events = new EventEmitter();
module.exports = {
  onPasswordReset(listener) {
    events.on('reset', listener);
    return () => events.off('reset', listener);
  },
  passwordReset(userId) {
    for (const listener of events.listeners('reset')) {
      try { listener(String(userId)); }
      catch { console.error('Password reset socket notification failed.'); }
    }
  },
};
