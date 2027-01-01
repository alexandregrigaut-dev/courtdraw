// The example training a coach can open and change: /courtdraw-app.html?training=<id>.
// The ids are those of src/example-trainings.json, the sports are written as the app
// writes them down with a saved play. Off until their pages are live, see _email-settings.js.
const SETTINGS = require('./_email-settings');
const TRAININGS = {
  'Football / Soccer': ['football', 'football-wing'],
  'Basketball': ['basketball', 'basketball-layup'],
  'Futsal': ['futsal', 'futsal-pivot'],
  'Volleyball': ['volleyball', 'volleyball-attack'],
  'Netball': ['netball', 'netball-centre-pass'],
  'Tennis': ['tennis', 'tennis-doubles'],
};

// The one for the sport of their last saved play, { sport, id }, or null.
function trainingFor(user = {}) {
  const last = (user.recentActivity || []).reduce((a, b) => (b.savedAt > (a ? a.savedAt : 0) ? b : a), null);
  const [sport, id] = (SETTINGS.trainings && last && TRAININGS[last.sport]) || [];
  return id ? { sport, id } : null;
}

module.exports = { TRAININGS, trainingFor };
