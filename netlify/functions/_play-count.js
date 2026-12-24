/**
 * How many times a community play has really been loaded.
 *
 * Library plays were created with a starting figure in saveCount, so that field
 * cannot be shown for them: loadCount holds their real loads. Plays published
 * by a coach have only ever been counted from zero, so saveCount is theirs.
 */
function realLoadCount(play) {
  const p = play || {};
  const fromLibrary = p.seeded === true
    || p.authorUid === 'courtdraw-team'
    || p.authorName === 'CourtDraw Team';
  const n = fromLibrary ? p.loadCount : p.saveCount;
  return Number.isInteger(n) && n > 0 ? n : 0;
}

module.exports = { realLoadCount };
