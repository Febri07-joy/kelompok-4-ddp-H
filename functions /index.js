const admin = require("firebase-admin");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");

admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

async function sendToUser(uid, title, body, url, orderId) {
  if (!uid) return;
  await db.collection(`users/${uid}/notifications`).add({ title, body, text: `${title} — ${body}`, url, orderId: orderId || "", read: false, createdAt: admin.firestore.FieldValue.serverTimestamp() });
  const snapshot = await db.collection(`users/${uid}/fcmTokens`).get();
  const docs = snapshot.docs.filter(doc => typeof doc.get("token") === "string").slice(0, 500);
  if (!docs.length) return;

  const response = await messaging.sendEachForMulticast({
    tokens: docs.map(doc => doc.get("token")),
    data: { title, body, url, icon: "/icon-192.png" },
    webpush: { headers: { TTL: "86400", Urgency: "high" } }
  });

  const removals = [];
  response.responses.forEach((result, index) => {
    const code = result.error?.code || "";
    if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token")) {
      removals.push(docs[index].ref.delete());
    }
  });
  await Promise.all(removals);
}

exports.notifyNewOrder = onDocumentCreated({ document: "orders/{orderId}", region: "asia-southeast2" }, async event => {
  const order = event.data?.data();
  if (!order) return;
  const items = (order.items || []).map(item => `${item.qty}× ${item.name}`).join(", ");
  await sendToUser(order.ownerId, `Pesanan baru dari ${order.buyer || "pembeli"}`,
    `${items} · Total Rp${Number(order.total || 0).toLocaleString("id-ID")}`, "/?page=seller", event.params.orderId);
  await sendToUser(order.buyerId, "Pesanan diterima", `Pesananmu di ${order.shop} sudah dikirim ke penjual.`, "/?page=orders", event.params.orderId);
});

exports.notifyOrderUpdate = onDocumentUpdated({ document: "orders/{orderId}", region: "asia-southeast2" }, async event => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  if (before.status !== after.status) {
    if (after.status === "Sedang disiapkan") {
      await sendToUser(after.buyerId, "Pesanan sedang disiapkan", `Warung ${after.shop} sedang menyiapkan pesananmu.`, "/?page=orders", event.params.orderId);
    }
    if (after.status === "Siap diambil") {
      await sendToUser(after.buyerId, "Pesananmu telah selesai", `Pesanan dari ${after.shop} sudah selesai dan siap diambil di kantin.`, "/?page=orders");
    }
  }
  if (before.etaMinutes !== after.etaMinutes && after.etaMinutes) {
    await sendToUser(after.buyerId, "Estimasi pesanan", `Pesanan dari ${after.shop} diperkirakan selesai dalam ${after.etaMinutes} menit.`, "/?page=orders");
  }
  if (before.payment !== after.payment) {
    if (after.payment === "Menunggu konfirmasi penjual") {
      await sendToUser(after.ownerId, "Konfirmasi pembayaran", `${after.buyer || "Pembeli"} memberi kabar sudah membayar pesanan ${after.shop}.`, "/?page=seller", event.params.orderId);
    }
    if (after.payment === "Dikonfirmasi penjual") {
      await sendToUser(after.buyerId, "Pembayaran dikonfirmasi", `Pembayaran pesananmu di ${after.shop} telah dikonfirmasi.`, "/?page=orders");
    }
  }
});
