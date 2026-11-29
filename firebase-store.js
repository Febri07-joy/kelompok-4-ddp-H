import { getApp, getApps, initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getFirestore, collection, doc, addDoc, setDoc, updateDoc, getDoc, onSnapshot,
  query, where, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "./firebase-config.js";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
let stopShops, stopBuyerOrders, stopSellerOrders;
let shops = [], buyerOrders = [], sellerOrders = [], menuStops = new Map();
let shopsLoaded = false, buyerLoaded = false, sellerLoaded = false, profileLoaded = false;

function publish() {
  const allOrders = new Map([...buyerOrders, ...sellerOrders].map(order => [order.id, order]));
  window.dispatchEvent(new CustomEvent("pacil-cloud-state", {
    detail: { shops, orders: [...allOrders.values()] }
  }));
  if (shopsLoaded && buyerLoaded && sellerLoaded && profileLoaded) {
    window.pacilCloudReady = true;
    window.dispatchEvent(new Event("pacil-cloud-ready"));
  }
}

function clearListeners() {
  [stopShops, stopBuyerOrders, stopSellerOrders, ...menuStops.values()].forEach(stop => stop?.());
  stopShops = stopBuyerOrders = stopSellerOrders = null;
  menuStops.clear(); shops = []; buyerOrders = []; sellerOrders = [];
  shopsLoaded = buyerLoaded = sellerLoaded = profileLoaded = false;
}

function fail(error) {
  window.dispatchEvent(new CustomEvent("pacil-cloud-error", { detail: error }));
}

async function watchUser(user) {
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
    window.dispatchEvent(new CustomEvent("pacil-cloud-profile", { detail: profile }));
    profileLoaded = true; publish();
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
  stopSellerOrders = onSnapshot(query(collection(db, "orders"), where("ownerId", "==", uid)), snap => {
    sellerOrders = snap.docs.map(d => ({ id: d.id, ...d.data() })); sellerLoaded = true; publish();
  }, fail);
}

onAuthStateChanged(auth, watchUser);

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
    return ref.id;
  })),
  updateOrder: (id, fields) => updateDoc(doc(db, "orders", id), fields),
  saveProfile: profile => setDoc(doc(db, "users", auth.currentUser.uid), {
    name: profile.name, status: profile.status, type: profile.type, photo: profile.photo || "", updatedAt: serverTimestamp()
  }, { merge: true })
};
