// Isi dari Firebase Console > Project settings > Your apps (Web app).
// firebaseConfig berisi identitas proyek, bukan private key Admin.
export const firebaseConfig = {
  apiKey: "GANTI_API_KEY",
  authDomain: "GANTI_PROJECT_ID.firebaseapp.com",
  projectId: "GANTI_PROJECT_ID",
  storageBucket: "GANTI_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "GANTI_SENDER_ID",
  appId: "GANTI_APP_ID"
};

export const firebaseReady = !Object.values(firebaseConfig).some(v => v.startsWith("GANTI_"));
