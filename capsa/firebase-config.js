// Tempel firebaseConfig dari Firebase Console di sini (Project settings > Your apps > Web app).
// Selama masih berisi "ISI_...", game memakai MODE UJI LOKAL (hanya antar-tab di browser yang sama).
// Config ini memang publik (terlihat di browser). Keamanan diatur oleh database.rules.json.
window.FIREBASE_CONFIG = {
  apiKey: "ISI_API_KEY",
  authDomain: "ISI_PROJECT.firebaseapp.com",
  databaseURL: "https://ISI_PROJECT-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ISI_PROJECT",
  appId: "ISI_APP_ID"
};
