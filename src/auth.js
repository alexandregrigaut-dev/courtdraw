import { auth, db } from './firebase.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';

export async function registerUser(email, password) {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;

  // merge:true is load-bearing, not defensive. createUserWithEmailAndPassword
  // fires onAuthStateChanged immediately, which starts autoSetUsername, which
  // writes users/{uid} through set-username. Without merge this setDoc lands
  // afterwards and erases that username — the account then has none, and the
  // public author page for it 404s. On a genuinely new document merge:true is
  // identical to a plain write, so this costs nothing and closes the race.
  await setDoc(doc(db, 'users', user.uid), {
    email: user.email,
    plan: 'free',
    stripeCustomerId: null,
    createdAt: new Date().toISOString()
  }, { merge: true });

  return user;
}

// Give a Google account the same record an email account gets.
//
// registerUser is the only thing that ever wrote email, plan, stripeCustomerId
// and createdAt. A first Google sign-in never went through it: the only write
// was set-username's { username }, which creates the document without any of
// them. webhook.js then found no userData.email and skipped the trial-ending
// warning, the failed-payment notices and the rest — silently, because there
// was nothing to send to. No welcome email either.
//
// Returns { created: true } exactly once per account, so the caller knows
// whether to send the welcome mail, and the username when there is one, so the
// caller knows whether to generate it. Call it before checkout can start: a
// customer who pays must already have an address on file.
export async function ensureUserRecord(user) {
  if (!user || !user.uid) return { created: false, username: null };
  const ref  = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    // merge:true for the same reason registerUser uses it: set-username may
    // land first, and a plain write would erase the username it just stored.
    await setDoc(ref, {
      email: user.email || null,
      plan: 'free',
      stripeCustomerId: null,
      createdAt: new Date().toISOString(),
    }, { merge: true });
    return { created: true, username: null };
  }

  // The record exists, so it is not ours to re-initialise: plan,
  // stripeCustomerId, clubId, username and createdAt all stay exactly as they
  // are. Writing plan:'free' here would take Pro away from a paying customer
  // who happened to sign in with Google. Only a missing email is filled in,
  // and only when we actually have one.
  const data = snap.data() || {};
  if (!data.email && user.email) {
    await setDoc(ref, { email: user.email }, { merge: true });
  }
  return { created: false, username: data.username || null };
}

// The welcome mail, sent once, on the account's own token. A failure is
// ignored on purpose: a bounced welcome must never cost someone their account.
export async function sendWelcomeEmail(user) {
  if (!user || !user.email) return false;
  try {
    const idToken = await user.getIdToken();
    await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + idToken },
      body: JSON.stringify({ template: 'welcome', email: user.email }),
    });
    return true;
  } catch { return false; }
}

export async function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logoutUser() {
  return signOut(auth);
}

export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, email);
}

export async function getUserPlan(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data().plan : 'free';
}

export function requireAuth(redirectTo = '/login.html') {
  auth.onAuthStateChanged(user => {
    if (!user) window.location.href = redirectTo;
  });
}
