
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";

import {
  getAuth
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
  getFirestore,
  enableIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDoAGt3KCoyKRLlIulDdPs3iUN4UeYUrrU",
  authDomain: "smart-study-hub-41a54.firebaseapp.com",
  projectId: "smart-study-hub-41a54",
  storageBucket: "smart-study-hub-41a54.firebasestorage.app",
  messagingSenderId: "461436509036",
  appId: "1:461436509036:web:3fa906f5c7521a35167149"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const db = getFirestore(app);

enableIndexedDbPersistence(db).catch(err => {
  console.warn("Persistence:", err.code);
});
