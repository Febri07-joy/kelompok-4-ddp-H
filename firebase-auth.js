import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, sendEmailVerification,
  sendPasswordResetEmail, signOut, updateProfile, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "./firebase-config.js";

const gate = document.getElementById("authGate");
const appShell = document.getElementById("appShell");
const PROFILE_KEY = "pacil-profile-v2";
let auth, view = "login", pending = false;

function note(text, error = false) {
  const el = document.getElementById("authMessage");
  if (!el) return;
  el.textContent = text;
  el.className = `authmsg${error ? " error" : ""}`;
  el.classList.remove("hidden");
}

function showForm(mode = "login", message = "") {
  view = mode;
  const signup = mode === "signup";
  gate.innerHTML = `<form class="authcard" id="authForm">
    <div class="authbrand"><img src="/pacils-food-logo.jpg" alt="Logo Pacil Food"><span>Pacil Food<small>Kantin kampus, pesan lebih praktis</small></span></div>
    <h1>${signup ? "Buat akun" : "Login"}</h1>
    <p class="muted">${signup ? "Buat akun sekali, pilih peran, lalu pesan atau kelola warung." : "Masuk untuk melihat menu dan memperbarui pesananmu."}</p>
    <div id="authMessage" class="authmsg ${message ? "" : "hidden"}">${message}</div>
    ${signup ? `<div class="field"><label for="authName">Nama lengkap</label><input id="authName" required minlength="2" maxlength="50" autocomplete="name" placeholder="Contoh: Sari Wulandari"></div>
      <div class="field"><label for="authStatus">Status di kampus</label><select id="authStatus"><option>Mahasiswa</option><option>Dosen</option><option value="Staff">Staf</option><option>Penjual kantin</option><option>Visitor / Pengunjung</option></select><small class="hint">Pilih status yang paling sesuai denganmu.</small></div>
      <div class="field"><label for="authRole">Peran di Pacil Food</label><select id="authRole"><option value="buyer">Pembeli · pesan makanan kantin</option><option value="seller">Penjual · kelola warung dan pesanan</option></select><small class="hint">Pilihan ini mengatur menu yang tampil setelah login.</small></div>` : ""}
    <div class="field"><label for="authEmail">Email</label><input id="authEmail" type="email" required autocomplete="email" placeholder="nama@email.com"></div>
    <div class="field"><label for="authPass">Password</label><input id="authPass" type="password" required minlength="8" autocomplete="${signup ? "new-password" : "current-password"}" placeholder="${signup ? "Minimal 8 karakter" : "Masukkan password"}"></div>
    ${signup ? `<div class="field"><label for="authConfirm">Ulangi password</label><input id="authConfirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Ketik ulang password"></div>` : ""}
    <button class="btn primary" style="width:100%" type="submit">${signup ? "Buat akun Pacil Food" : "Masuk ke Pacil Food"}</button>
    <div class="authrow"><button class="btn light" type="button" onclick="authView('${signup ? "login" : "signup"}')">${signup ? "Sudah punya akun? Login" : "Buat akun baru"}</button></div>
    ${signup ? "" : `<button class="btn light" type="button" onclick="resetPacilPassword()">Lupa password?</button>`}
  </form>`;
  document.getElementById("authForm").addEventListener("submit", submitForm);
}

function firebaseError(error) {
  return ({
    "auth/invalid-credential": "Email atau password salah.",
    "auth/email-already-in-use": "Email ini sudah terdaftar.",
    "auth/weak-password": "Password belum memenuhi aturan Firebase.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi nanti.",
    "auth/network-request-failed": "Koneksi internet bermasalah."
  })[error.code] || "Tidak bisa memproses akun. Periksa konfigurasi dan coba lagi.";
}

async function submitForm(event) {
  event.preventDefault();
  if (pending) return;
  pending = true;
  const button = event.currentTarget.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPass").value;
    if (view === "signup") {
      const name = document.getElementById("authName").value.trim();
      if (password !== document.getElementById("authConfirm").value) throw new Error("Password dan ulangannya berbeda.");
      if (password.length < 8) throw new Error("Password minimal 8 karakter.");
      const profile = {
        name,
        status: document.getElementById("authStatus").value,
        type: document.getElementById("authRole").value,
        photo: ""
      };
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: name });
      sessionStorage.setItem("pacil-pending-profile", JSON.stringify(profile));
      await sendEmailVerification(credential.user);
      showVerification(credential.user.email, "Akun dibuat. Buka link verifikasi yang kami kirim.");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    note(error.message.startsWith("Password") ? error.message : firebaseError(error), true);
  } finally {
    pending = false;
    const current = document.querySelector('#authForm [type="submit"]');
    if (current) current.disabled = false;
  }
}

function showVerification(email, message) {
  gate.innerHTML = `<section class="authcard"><div class="authbrand"><img src="/pacils-food-logo.jpg" alt="Logo Pacil Food"><span>Pacil Food<small>Kantin kampus</small></span></div>
    <h1>Verifikasi email</h1><div id="authMessage" class="authmsg">${message} ${email}</div>
    <p class="muted">Periksa juga folder spam. Akun belum bisa masuk sebelum email diverifikasi.</p>
    <button class="btn primary" style="width:100%" onclick="checkPacilVerification()">Saya sudah verifikasi</button>
    <button class="btn light" style="width:100%;margin-top:8px" onclick="resendPacilVerification()">Kirim ulang email</button>
    <button class="btn light" style="width:100%;margin-top:8px" onclick="logoutPacil()">Keluar</button></section>`;
}

function revealApp() {
  if (!window.pacilCloudReady) return;
  appShell.classList.remove("hidden");
  gate.classList.add("hidden");
  const form = document.getElementById("profileForm");
  if (form && !document.getElementById("logoutPacilButton")) {
    form.insertAdjacentHTML("afterend", '<button id="logoutPacilButton" class="btn light" style="margin-top:12px" onclick="logoutPacil()">Keluar dari akun</button>');
  }
}

window.addEventListener("pacil-cloud-ready", revealApp);
window.addEventListener("pacil-cloud-error", () => {
  gate.innerHTML = `<section class="authcard"><div class="authbrand">🍽️ Pacil Food</div><h1>Firestore belum siap</h1><p>Pastikan database sudah dibuat dan Security Rules sudah dipublikasikan.</p><button class="btn light" onclick="location.reload()">Coba lagi</button></section>`;
});

function allowUser(user) {
  const stored = JSON.parse(localStorage.getItem(`pacil-profile-${user.uid}`) || "null");
  const pendingProfile = JSON.parse(sessionStorage.getItem("pacil-pending-profile") || "null");
  const profile = stored || pendingProfile || { name: user.displayName || user.email.split("@")[0], status: "Mahasiswa", type: "buyer", photo: "" };
  profile.uid = user.uid;
  localStorage.setItem(`pacil-profile-${user.uid}`, JSON.stringify(profile));
  const current = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
  if (current?.uid !== user.uid) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    sessionStorage.removeItem("pacil-pending-profile");
    location.reload();
    return;
  }
  window.pacilCurrentUid = user.uid;
  gate.innerHTML = `<section class="authcard"><div class="authbrand"><img src="/pacils-food-logo.jpg" alt="Logo Pacil Food"><span>Pacil Food<small>Kantin kampus</small></span></div><h1>Menyiapkan akunmu…</h1><p>Memuat warung, menu, dan pesanan dengan aman.</p></section>`;
  revealApp();
}

window.authView = mode => showForm(mode);
window.resetPacilPassword = async () => {
  const email = document.getElementById("authEmail")?.value.trim();
  if (!email) return note("Isi email dulu untuk reset password.", true);
  try { await sendPasswordResetEmail(auth, email); note("Link reset password sudah dikirim ke email."); }
  catch (error) { note(firebaseError(error), true); }
};
window.resendPacilVerification = async () => {
  try { await sendEmailVerification(auth.currentUser); note("Email verifikasi dikirim ulang."); }
  catch (error) { note(firebaseError(error), true); }
};
window.checkPacilVerification = async () => {
  try {
    await reload(auth.currentUser);
    if (auth.currentUser.emailVerified) allowUser(auth.currentUser);
    else note("Email belum terverifikasi. Buka link di inbox dulu.", true);
  } catch (error) { note(firebaseError(error), true); }
};
window.logoutPacil = async () => {
  if (window.pacilPush) await window.pacilPush.disable().catch(() => {});
  await signOut(auth);
  localStorage.removeItem(PROFILE_KEY);
  location.reload();
};

if (!firebaseReady) {
  gate.innerHTML = `<section class="authcard"><div class="authbrand">🍽️ Pacil Food</div><h1>Siapkan Firebase</h1>
    <p>Login sudah memakai Firebase Authentication, tetapi belum aktif karena konfigurasi web app belum diisi.</p>
    <ol><li>Buat project dan Web App di Firebase Console.</li><li>Aktifkan Authentication → Email/Password.</li><li>Salin konfigurasi ke <code>firebase-config.js</code>.</li></ol>
    <p class="muted">Setelah config benar, Vercel akan memuat halaman login ini.</p></section>`;
} else {
  try {
    auth = getAuth(initializeApp(firebaseConfig));
    showForm();
    onAuthStateChanged(auth, user => {
      if (!user) { appShell.classList.add("hidden"); gate.classList.remove("hidden"); if (!document.getElementById("authForm")) showForm(); return; }
      if (!user.emailVerified) { appShell.classList.add("hidden"); gate.classList.remove("hidden"); showVerification(user.email, "Verifikasi email kamu untuk melanjutkan."); return; }
      allowUser(user);
    });
  } catch {
    gate.innerHTML = `<section class="authcard"><h1>Konfigurasi Firebase bermasalah</h1><p>Periksa nilai di firebase-config.js.</p></section>`;
  }
}
