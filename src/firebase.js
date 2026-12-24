import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Client-side config — safe to commit. Firebase Security Rules protect your data, not secrecy of these keys.
// Fill in from: Firebase Console → Project Settings → Your apps → Web app → SDK setup and configuration.

// The address Google shows when someone signs in ("continue to courtdraw.app").
// It works because netlify.toml passes /__/auth/* on to Firebase. Only the live
// site may use it: Google accepts no other address of ours, so previews and
// localhost keep Firebase's own.
const FIREBASE_AUTH_DOMAIN = 'courtdraw.firebaseapp.com';
const authDomain = location.hostname === 'courtdraw.app' ? 'courtdraw.app' : FIREBASE_AUTH_DOMAIN;

const firebaseConfig = {
  apiKey:            "AIzaSyD28b3gNOgGT5HGgXttuotbj2eN9TqJI30",
  authDomain,
  projectId:         "courtdraw",
  storageBucket:     "courtdraw.firebasestorage.app",
  messagingSenderId: "724578677537",
  appId:             "1:724578677537:web:142626ae3ae1949fba4460"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Resolves once Firebase has finished starting. On iPhone, on other phones and
// in Safari, start-up includes loading the helper that signInWithPopup needs
// before it can open Google's window. A tap made before that has to wait for
// it, and Safari blocks a window that opens after a wait. Every page with a
// Google button holds it until this resolves.
//
// Other desktop browsers load that helper on the first tap instead. They allow
// a few seconds between the tap and the window, so it does not matter there.
export const authReady = auth.authStateReady();
export const db = getFirestore(app);
