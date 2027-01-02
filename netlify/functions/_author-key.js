// Tells a coach's own plays from the others without naming the account: the app
// makes the same key from its own account (authorKeyOf in courtdraw-app.html).
const { createHash } = require('crypto');

const authorKey = uid => (uid ? createHash('sha256').update('courtdraw-author:' + uid).digest('hex').slice(0, 32) : '');

module.exports = { authorKey };
