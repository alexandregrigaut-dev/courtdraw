// What the visitor of a lesson has: lessonPlan() gives 'pro' (Pro, a trial, Club or a coach
// of a club), 'free', or 'unknown' when it could not be found out. The rule is the one of the
// app. Who is not signed in loads nothing; the answer is kept for a hall without internet.
(() => {
  const KEPT = 'cd_lessons_pro', read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const keep = what => { try { localStorage.setItem(KEPT, what); } catch {} };
  async function ask() {
    const { auth } = await import('/src/firebase-session.js'); await auth.authStateReady();
    const user = auth.currentUser; if (!user) return 'free';
    const { getFirestore, doc, getDoc } = await import('firebase/firestore'), found = await getDoc(doc(getFirestore(auth.app), 'users', user.uid)), data = found.exists() ? found.data() : {};
    const pro = data.plan === 'pro' || data.plan === 'club' || (data.clubMember === true && !!data.clubId); keep(pro ? user.uid : `no ${user.uid}`);
    return pro ? 'pro' : 'free';
  }
  const sure = () => Promise.race([ask(), new Promise(late => setTimeout(late, 12000, 'unknown'))]).catch(() => 'unknown');
  let answer = null;
  window.lessonPlan = () => answer ||= (async () => {
    const uid = await window.keptSession; if (uid === null) return 'free';
    const asked = sure(); 
    // As last time, here or in the app; what is asked now counts from the next visit.
    if (uid && (read(KEPT) === uid || (read('courtdraw_pro') === '1' && read(KEPT) !== `no ${uid}`))) return 'pro';
    const plan = await asked; if (plan === 'unknown') answer = null;   // the next tap asks again
    return plan;
  })();
})();
