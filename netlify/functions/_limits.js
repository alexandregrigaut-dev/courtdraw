// How often somebody may do a thing in a while.
//
// accountMay counts in the database, under the id of the account: it holds for
// every server process, and only the times are kept.
//
// visitorMay counts in the memory of this server process and nowhere else: the
// address of a visitor is never stored, and is gone with the process.

const MINUTE = 60 * 1000;

const seen = new Map();
function visitorMay(event, what, most, minutes) {
  const from = (event.headers || {})['x-nf-client-connection-ip'];   // written by Netlify, not by the visitor
  if (!from) return true;
  const now = Date.now(), key = `${what} ${from}`, since = now - minutes * MINUTE;
  if (seen.size > 5000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
  const times = ((seen.get(key) || {}).times || []).filter(t => t > since);
  if (times.length >= most) return false;
  times.push(now);
  seen.set(key, { times, until: now + minutes * MINUTE });
  return true;
}

// Firestore: limits/<what>_<uid> { times }
async function accountMay(db, what, uid, most, minutes) {
  try {
    const ref = db.collection('limits').doc(`${what}_${uid}`);
    return await db.runTransaction(async tx => {
      const snap = await tx.get(ref), now = Date.now(), since = now - minutes * MINUTE;
      const times = ((snap.exists && snap.data().times) || []).filter(t => t > since);
      if (times.length >= most) return false;
      tx.set(ref, { times: [...times, now] });
      return true;
    });
  } catch (err) {
    // A count that cannot be read must not keep anybody out of the account.
    console.error('[limits] could not count:', err);
    return true;
  }
}

module.exports = { visitorMay, accountMay };
