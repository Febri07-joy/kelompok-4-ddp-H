import { getApp, getApps, initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getFirestore, collection, doc, addDoc, setDoc, updateDoc, getDoc, onSnapshot,
  query, where, getDocs, deleteDoc, serverTimestamp, orderBy, limit
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady, firebaseVapidKey, firebasePushApiUrl } from "./firebase-config.js";
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
let stopShops, stopBuyerOrders, stopSellerOrders, stopNotices;
let shops = [], buyerOrders = [], sellerOrders = [], remoteNotices = [], menuStops = new Map();
let shopsLoaded = false, buyerLoaded = false, sellerLoaded = false, profileLoaded = false;
let pushToken = "", pushUid = "", foregroundPushReady = false;

async function setupPush(user, ask = false) {
  if (!user || !("Notification" in window) || !(await isSupported())) throw new Error("Notifikasi push tidak didukung di browser ini.");
  if (ask && Notification.permission !== "granted") await Notification.requestPermission();
  if (Notification.permission !== "granted") throw new Error("Izinkan notifikasi di pengaturan browser.");
  if (!firebaseVapidKey || firebaseVapidKey.startsWith("PASTE_") || firebaseVapidKey.length < 80) throw new Error("Web Push key pada versi aplikasi ini belum terpasang. Pastikan firebase-config.js terbaru sudah di-commit dan deploy.");
  const registration = await navigator.serviceWorker.register("/service-worker.js");
  const messaging = getMessaging(app);
  const token = await getToken(messaging, { vapidKey: firebaseVapidKey, serviceWorkerRegistration: registration });
  const tokenId = encodeURIComponent(token);
  await setDoc(doc(db, "users", user.uid, "fcmTokens", tokenId), { token, updatedAt: serverTimestamp() });
  pushToken = token; pushUid = user.uid;
  localStorage.setItem(`pacil-push-enabled-${user.uid}`, "1");
  window.dispatchEvent(new CustomEvent("pacil-push-ready", { detail: { uid: user.uid } }));
  if (!foregroundPushReady) {
    onMessage(messaging, payload => window.dispatchEvent(new CustomEvent("pacil-push-message", { detail: payload.data || {} })));
    foregroundPushReady = true;
  }
  return token;
}
window.pacilPush = {
  enable: () => setupPush(auth.currentUser, true),
  disable: async () => {
    if (pushUid && pushToken) await deleteDoc(doc(db, "users", pushUid, "fcmTokens", encodeURIComponent(pushToken)));
    if (pushUid && (await isSupported())) await deleteToken(getMessaging(app));
    localStorage.removeItem(`pacil-push-enabled-${pushUid}`);
    pushToken = pushUid = "";
  }
};

function publish() {
  const allOrders = new Map([...buyerOrders, ...sellerOrders].map(order => [order.id, order]));
  let visibleNotices = remoteNotices;
  const profile = JSON.parse(localStorage.getItem("pacil-profile-v2") || "null");
  if (profile?.type === "seller") {
    const grouped = new Map();
    for (const notice of remoteNotices) {
      const order = sellerOrders.find(item => item.id === notice.orderId);
      const buyerId = notice.buyerId || order?.buyerId || notice.id;
      const existing = grouped.get(buyerId);
      if (existing) { existing.groupedIds.push(notice.id); existing.read = existing.read && notice.read; }
      else grouped.set(buyerId, { ...notice, buyerId, groupedIds: [notice.id] });
    }
    visibleNotices = [...grouped.values()];
  }
  window.dispatchEvent(new CustomEvent("pacil-cloud-state", {
    detail: { shops, orders: [...allOrders.values()], notices: visibleNotices }
  }));
  if (shopsLoaded && buyerLoaded && sellerLoaded && profileLoaded) {
    window.pacilCloudReady = true;
    window.dispatchEvent(new Event("pacil-cloud-ready"));
  }
}

function clearListeners() {
  [stopShops, stopBuyerOrders, stopSellerOrders, stopNotices, ...menuStops.values()].forEach(stop => stop?.());
  stopShops = stopBuyerOrders = stopSellerOrders = stopNotices = null;
  menuStops.clear(); shops = []; buyerOrders = []; sellerOrders = []; remoteNotices = [];
  shopsLoaded = buyerLoaded = sellerLoaded = profileLoaded = false;
}

function fail(error) {
  window.dispatchEvent(new CustomEvent("pacil-cloud-error", { detail: error }));
}

async function watchUser(user) {
  if (pushUid && (!user || pushUid !== user.uid)) { const oldUid = pushUid, oldToken = pushToken; pushUid = pushToken = ""; deleteDoc(doc(db, "users", oldUid, "fcmTokens", encodeURIComponent(oldToken))).catch(() => {}); }
  clearListeners();
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  try {
    const ref = doc(db, "users", uid), remote = await getDoc(ref);
    let profile;
    if (remote.exists()) profile = { uid, ...remote.data() };
    else {
      profile = JSON.parse(localStorage.getItem("pacil-profile-v2") || "null") || {};
      profile = { uid, name: profile.name || user.displayName || "", status: profile.status || "Mahasiswa", type: profile.type || "buyer", photo: profile.photo || "" };
      await setDoc(ref, { ...profile, updatedAt: serverTimestamp() });
    }
    localStorage.setItem("pacil-profile-v2", JSON.stringify(profile));
    localStorage.setItem(`pacil-profile-${uid}`, JSON.stringify(profile));
    if (profile.type === "buyer") {
      setDoc(doc(db, "publicProfiles", uid), {
        name: profile.name || "Pembeli", status: profile.status || "Mahasiswa", type: "buyer",
        photo: profile.photo || "", updatedAt: serverTimestamp()
      }, { merge: true }).catch(error => console.warn("Profil publik pembeli belum tersinkron:", error.message));
    } else {
      deleteDoc(doc(db, "publicProfiles", uid)).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent("pacil-cloud-profile", { detail: profile }));
    profileLoaded = true; publish();
    if (typeof Notification !== "undefined" && Notification.permission === "granted") setupPush(user).catch(error => console.warn("Pacil Food push not registered:", error.message));
  } catch (error) { fail(error); return; }

  stopShops = onSnapshot(collection(db, "shops"), snapshot => {
    const fresh = snapshot.docs.map(d => ({ id: d.id, ...d.data(), items: [] }));
    const nextIds = new Set(fresh.map(s => s.id));
    for (const [id, stop] of menuStops) if (!nextIds.has(id)) { stop(); menuStops.delete(id); }
    shops = fresh;
    for (const shop of shops) if (!menuStops.has(shop.id)) {
      const stop = onSnapshot(collection(db, "shops", shop.id, "menu"), menuSnap => {
        const current = shops.find(s => s.id === shop.id);
        if (current) current.items = menuSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        publish();
      }, fail);
      menuStops.set(shop.id, stop);
    }
    shopsLoaded = true; publish();
  }, fail);

  stopBuyerOrders = onSnapshot(query(collection(db, "orders"), where("buyerId", "==", uid)), snap => {
    buyerOrders = snap.docs.map(d => ({ id: d.id, ...d.data() })); buyerLoaded = true; publish();
  }, fail);
  stopNotices = onSnapshot(query(collection(db, "users", uid, "notifications"), orderBy("createdAt", "desc"), limit(100)), snap => {
    remoteNotices = snap.docs.map(d => { const n = d.data(); return { id: d.id, ...n, time: n.createdAt?.toDate?.().toLocaleString("id-ID") || "Baru saja" }; }); publish();
  }, fail);
  stopSellerOrders = onSnapshot(query(collection(db, "orders"), where("ownerId", "==", uid)), snap => {
    sellerOrders = snap.docs.map(d => ({ id: d.id, ...d.data() })); sellerLoaded = true; publish();
  }, fail);
}

onAuthStateChanged(auth, watchUser);

async function sendPushEvent(event, orderId) {
  if (!firebasePushApiUrl || firebasePushApiUrl.startsWith("PASTE_")) return;
  const user = auth.currentUser;
  if (!user) return;
  const response = await fetch(firebasePushApiUrl, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + await user.getIdToken() },
    body: JSON.stringify({ event, orderId }),
    signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(12000) : undefined
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "Push Worker menolak event (" + response.status + ").");
  }
  const result = await response.json();
  const noDevice = (result.results || []).some(item => !item.duplicate && !item.sent);
  if (noDevice) window.dispatchEvent(new CustomEvent("pacil-push-error", { detail: "Notifikasi tersimpan, tetapi penerima belum punya perangkat dengan izin push aktif." }));
  return result;
}

function sendPushQuietly(event, orderId) {
  sendPushEvent(event, orderId).catch(error => {
    console.warn("Pacil Food push belum terkirim:", error.message);
    window.dispatchEvent(new CustomEvent("pacil-push-error", { detail: error.message }));
  });
}

window.pacilCloud = {
  createShop: async data => {
    const user = auth.currentUser;
    const existing = await getDocs(query(collection(db, "shops"), where("ownerId", "==", user.uid)));
    if (!existing.empty) throw new Error("Akun ini sudah memiliki warung.");
    const ref = await addDoc(collection(db, "shops"), { ...data, ownerId: user.uid, createdAt: serverTimestamp() });
    return ref.id;
  },
  addMenu: async (shopId, item) => {
    const ref = await addDoc(collection(db, "shops", shopId, "menu"), { ...item, createdAt: serverTimestamp() });
    return ref.id;
  },
  updateShop: (shopId, fields) => updateDoc(doc(db, "shops", shopId), fields),
  setShopQr: (shopId, qr) => updateDoc(doc(db, "shops", shopId), { qr }),
  createOrders: orders => Promise.all(orders.map(async ({ id, ...order }) => {
    const ref = await addDoc(collection(db, "orders"), { ...order, buyerId: auth.currentUser.uid, createdAt: serverTimestamp() });
    sendPushQuietly("order_placed", ref.id);
    return ref.id;
  })),
  updateOrder: async (id, fields) => {
    await updateDoc(doc(db, "orders", id), fields);
    let event = fields.payment === "Menunggu konfirmasi penjual" ? "payment_submitted"
      : fields.payment === "Dikonfirmasi penjual" ? "payment_confirmed"
      : fields.etaMinutes !== undefined ? "eta_updated"
      : fields.status ? "status_changed" : "";
    if (!event) return { saved: true, push: null };
    try { return { saved: true, push: await sendPushEvent(event, id) }; }
    catch (error) {
      console.warn("Status pesanan tersimpan, notifikasi push gagal:", error.message);
      window.dispatchEvent(new CustomEvent("pacil-push-error", { detail: error.message }));
      return { saved: true, pushError: error.message };
    }
  },
  markNoticeRead: ids => Promise.all((Array.isArray(ids) ? ids : [ids]).map(id => updateDoc(doc(db, "users", auth.currentUser.uid, "notifications", id), { read: true }))),
  deleteNotice: id => deleteDoc(doc(db, "users", auth.currentUser.uid, "notifications", id)),
  deleteNotices: ids => Promise.all(ids.map(id => deleteDoc(doc(db, "users", auth.currentUser.uid, "notifications", id)))),
  saveProfile: async profile => {
    const uid = auth.currentUser.uid;
    await setDoc(doc(db, "users", uid), {
      name: profile.name, status: profile.status, type: profile.type, photo: profile.photo || "", updatedAt: serverTimestamp()
    }, { merge: true });
    if (profile.type === "buyer") await setDoc(doc(db, "publicProfiles", uid), {
      name: profile.name, status: profile.status, type: "buyer", photo: profile.photo || "", updatedAt: serverTimestamp()
    }, { merge: true });
    else await deleteDoc(doc(db, "publicProfiles", uid)).catch(() => {});
  }
};

const updateNoticeUi = window.updateNotices;
if (typeof updateNoticeUi === "function") window.updateNotices = function () {
  updateNoticeUi();
  const count = Number(document.getElementById("noticeCount")?.textContent || 0);
  if ("setAppBadge" in navigator) {
    const result = count ? navigator.setAppBadge(count) : navigator.clearAppBadge?.();
    result?.catch?.(() => {});
  }
  navigator.serviceWorker?.controller?.postMessage({ type: "PACIL_BADGE_SYNC", count });
};
window.addEventListener("pacil-push-error", event => {
  const message = String(event.detail || "Notifikasi push gagal dikirim.");
  console.error("Pacil Food push:", message);
  if (typeof window.toast === "function") window.toast("Push: " + message);
});
