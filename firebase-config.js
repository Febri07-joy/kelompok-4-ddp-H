// Firebase Web app config for Pacil Food.
// This client config identifies the Firebase project; never add Admin SDK keys here.
export const firebaseConfig = {
  apiKey: "AIzaSyBjEqBHegJIVZxfmz1yJB-ioInGvyCVg7s",
  authDomain: "pacil-food.firebaseapp.com",
  projectId: "pacil-food",
  storageBucket: "pacil-food.firebasestorage.app",
  messagingSenderId: "895190287012",
  appId: "1:895190287012:web:38f8ed72049142c605dc31"
};

export const firebaseVapidKey = "BHx3Rf6F9w7a1a5efN9ppeHDR5Z5lg8nzYJwOAS42iOWuyprX2UYw-WhxwE1hOTZYLHY_QO6_j_Lz3e_9u_nCXk";

// Fill this after deploying cloudflare-worker/src/index.js. Never put service-account JSON here.
export const firebasePushApiUrl = "https://gentle-mouse-6967pacils-food-push.joyimmanuelsilabanfebri.workers.dev/";

export const firebaseReady = true;
