// Paste your Firebase web-app config here (Firebase console → Project settings → Your apps → Web app).
// These values are NOT secrets — they identify your project in the browser. Access is controlled by
// firestore.rules and Firebase Authentication, not by hiding this file.
//
// Leave the placeholders as they are to run Rookery in local "demo mode" (no accounts, data stays in the
// browser, multiplayer works only between tabs of the same browser).
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

// Developer option: talk to the local Firebase Emulator Suite instead of the real project.
// `firebase emulators:start` (see README) then set this to true.
export const USE_EMULATOR = false;
