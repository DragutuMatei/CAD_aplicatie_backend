const admin = require('firebase-admin');

// În PRODUCȚIE: cheia vine din variabila de mediu FIREBASE_SERVICE_ACCOUNT_KEY
// În DEV LOCAL: continuă să folosești fișierul firebase-key.json
let serviceAccount;

if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
  // Producție (Railway/Render): parsăm JSON-ul din env var
  serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
} else {
  // Local: citim fișierul direct
  // eslint-disable-next-line
  serviceAccount = require('../firebase-key.json');
}

// Inițializăm aplicația Firebase
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  // storageBucket: "nume-proiect-123.appspot.com"
});

const db = admin.firestore();

console.log("🔥 Conectat la Firebase Firestore cu succes!");

module.exports = { db };