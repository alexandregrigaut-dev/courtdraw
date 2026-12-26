import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';

// For a page that only needs to know who is signed in. It leaves out what
// signing in with Google needs, which phones load before they say who it is,
// and the database. The project and the kept session are those of firebase.js.
const app = initializeApp({
  apiKey:    "AIzaSyD28b3gNOgGT5HGgXttuotbj2eN9TqJI30",
  projectId: "courtdraw",
  appId:     "1:724578677537:web:142626ae3ae1949fba4460"
});
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]
});
