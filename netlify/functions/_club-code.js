// The code of a club: coaches type it, and it is part of the invitation link.
const { randomInt } = require('crypto');
const { visitorMay, accountMay } = require('./_limits');

// Characters chosen to avoid visual ambiguity (no 0/O, 1/I/L)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const generateClubCode = () => Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

const normalizeCode = code => (typeof code === 'string' ? code.trim().toUpperCase() : '');

// Ten tries an hour for an account, by the code and by the link together.
const mayTryCode = async (db, event, uid) =>
  visitorMay(event, 'club-code', 30, 60) && await accountMay(db, 'clubCode', uid, 10, 60);

const TOO_MANY = {
  statusCode: 429,
  body: JSON.stringify({ error: 'That was a lot of tries. Please wait an hour, or ask your Club Admin for a new invite link.' }),
};

module.exports = { generateClubCode, normalizeCode, mayTryCode, TOO_MANY };
