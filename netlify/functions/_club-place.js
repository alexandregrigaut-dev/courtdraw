// Which club an account works with, and what goes when it leaves one.
//
// users/{uid}: clubId is the club of an owner, or the one a coach has joined.
// memberOfClubId is for somebody who has a club and coaches in another one too;
// while it is there, that other one is the club they work with. It counts only
// beside a clubId: joining never writes it without one.

const clubOf = (user, uid) =>
  (user.clubId && user.memberOfClubId) || user.clubId || (user.plan === 'club' ? 'club_' + uid : null);

// Takes an account off a club's list, in one step with `more` (batch => void).
// Only what belongs to this club goes: a club of their own, or another one
// joined since, stays as it is.
async function leavePlace(admin, uid, clubId, more = () => {}) {
  const db = admin.firestore(), gone = admin.firestore.FieldValue.delete();
  const ref = db.collection('users').doc(uid), snap = await ref.get(), user = snap.exists ? snap.data() : {};
  const batch = db.batch();
  if (user.memberOfClubId === clubId) batch.update(ref, { memberOfClubId: gone });
  else if (user.clubId === clubId && user.plan !== 'club') batch.update(ref, { clubId: gone, clubMember: gone, clubName: gone });
  batch.delete(db.collection('clubs').doc(clubId).collection('members').doc(uid));
  more(batch);
  await batch.commit();
}

module.exports = { clubOf, leavePlace };
