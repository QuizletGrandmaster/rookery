// Paste your Firebase web-app config here (Firebase console → Project settings → Your apps → Web app).
// These values are NOT secrets — they identify your project in the browser. Access is controlled by
// firestore.rules and Firebase Authentication, not by hiding this file.
//
// Leave the placeholders as they are to run Rookery in local "demo mode" (no accounts, data stays in the
// browser, multiplayer works only between tabs of the same browser).
export const firebaseConfig = {
  apiKey: 'AIzaSyBb7-R7ga2W9JjbDoIcttINbfpMwn66aFQ',
  authDomain: 'rookery-fce06.firebaseapp.com',
  projectId: 'rookery-fce06',
  storageBucket: 'rookery-fce06.firebasestorage.app',
  messagingSenderId: '1043862447913',
  appId: '1:1043862447913:web:9eec8d6e48a2f34c877938',
};

// Developer option: talk to the local Firebase Emulator Suite instead of the real project.
// `firebase emulators:start` (see README) then set this to true.
export const USE_EMULATOR = false;
