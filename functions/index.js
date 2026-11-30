const admin = require("firebase-admin");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");

admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

async function sendToUser(uid, title, body, url, orderId, threadKey, buyerId = "", buyerName = "") {
  if (!uid) return;
  const tag = threadKey || (orderId ? "order_" + orderId : "pacil-food");
  const notice = {
    title, body, text: title + " — " + body, url,
    orderId: orderId || "", buyerId: buyerId || "", buyerName: buyerName || "",
    read: false, createdAt: admin.firestore.FieldValue.serverTimestamp()
  };
  await db.doc(`users/${uid}/notifications/${tag}`).set(notice, { merge: true });

  const snapshot = await db.collection(`users/${uid}/fcmTokens`).get();
  const docs = snapshot.docs.filter(doc => typeof doc.get("token") === "string").slice(0, 500);
  if (!docs.length) return;

  const response = await messaging.sendEachForMulticast({
    tokens: docs.map(doc => doc.get("token")),
    data: { title, body, url, orderId: orderId || "", tag, icon: "/icon-192.png" },
    webpush: { headers: { TTL: "86400", Urgency: "high" } }
  });
  const removals = [];
  response.responses.forEach((result, index) => {
    const code = result.error?.code || "";
    if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token")) removals.push(docs[index].ref.delete());
  });
  await Promise.all(removals);
}

exports.notifyNewOrder = onDocumentCreated({ document: "orders/{orderId}", region: "asia-southeast2" }, async event => {
  const order = event.data?.data();
  if (!order) return;
  const orderId = event.params.orderId;
  const detail = (order.items || []).map(item => `${item.qty}× ${item.name}`).join(", ");
  const url = `/?page=orderDetail&orderId=${encodeURIComponent(orderId)}`;
  const sellerThread = "buyer_" + (order.buyerId || order.buyer || "unknown");
  await sendToUser(order.ownerId, `Pesanan baru dari ${order.buyer || "pembeli"}`,
    `${detail} · Total Rp${Number(order.total || 0).toLocaleString("id-ID")}`, url, orderId, sellerThread, order.buyerId, order.buyer);
  await sendToUser(order.buyerId, "Pesanan diterima", `Pesananmu di ${order.shop} sudah dikirim ke penjual.`, url, orderId, "order_" + orderId, order.buyerId, order.buyer);
});

exports.notifyOrderUpdate = onDocumentUpdated({ document: "orders/{orderId}", region: "asia-southeast2" }, async event => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  const orderId = event.params.orderId;
  const url = `/?page=orderDetail&orderId=${encodeURIComponent(orderId)}`;
  const buyerThread = "order_" + orderId;
  const sellerThread = "buyer_" + (after.buyerId || after.buyer || "unknown");
  const detail = (after.items || []).map(item => `${item.qty}× ${item.name}`).join(", ");

  if (before.status !== after.status) {
    if (after.status === "Sedang disiapkan") await sendToUser(after.buyerId, "Pesanan sedang disiapkan", `Warung ${after.shop} sedang menyiapkan pesananmu.`, url, orderId, buyerThread, after.buyerId, after.buyer);
    if (after.status === "Siap diambil") await sendToUser(after.buyerId, "Pesananmu telah selesai", `Pesanan dari ${after.shop} sudah selesai dan siap diambil di kantin.`, url, orderId, buyerThread, after.buyerId, after.buyer);
  }
  if (before.etaMinutes !== after.etaMinutes && after.etaMinutes) await sendToUser(after.buyerId, "Estimasi pesanan", `Pesanan dari ${after.shop} diperkirakan selesai dalam ${after.etaMinutes} menit.`, url, orderId, buyerThread, after.buyerId, after.buyer);
  if (before.payment !== after.payment) {
    if (after.payment === "Menunggu konfirmasi penjual") await sendToUser(after.ownerId, `Pembayaran dari ${after.buyer || "pembeli"}`, `${detail} · Pembeli mengabarkan sudah membayar · Total Rp${Number(after.total || 0).toLocaleString("id-ID")}`, url, orderId, sellerThread, after.buyerId, after.buyer);
    if (after.payment === "Dikonfirmasi penjual") await sendToUser(after.buyerId, "Pembayaran dikonfirmasi", `Pembayaran pesananmu di ${after.shop} telah dikonfirmasi.`, url, orderId, buyerThread, after.buyerId, after.buyer);
  }
});
