const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
let cachedAccessToken = "";
let tokenExpiresAt = 0;

function json(body, status, cors = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...cors } });
}

function corsFor(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (!origin) return null;
  const allowed = String(env.APP_ORIGINS || "").split(",").map(value => {
    try { return new URL(value.trim()).origin; } catch { return ""; }
  }).filter(Boolean);
  let requestOrigin;
  try { requestOrigin = new URL(origin).origin; } catch { return null; }
  if (!allowed.includes(requestOrigin)) return null;
  return {
    "Access-Control-Allow-Origin": requestOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function b64url(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemBytes(pem) {
  const raw = pem.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  return Uint8Array.from(atob(raw), char => char.charCodeAt(0));
}

async function googleAccessToken(env) {
  if (cachedAccessToken && Date.now() < tokenExpiresAt) return cachedAccessToken;
  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
  if (account.project_id !== env.FIREBASE_PROJECT_ID || !account.client_email || !account.private_key) {
    throw new Error("Cloudflare secret FIREBASE_SERVICE_ACCOUNT_JSON is invalid or for the wrong Firebase project.");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey("pkcs8", pemBytes(account.private_key), {
    name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"
  }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + b64url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Google service-account authorization failed.");
  cachedAccessToken = result.access_token;
  tokenExpiresAt = Date.now() + Math.max(60, Number(result.expires_in || 3600) - 120) * 1000;
  return cachedAccessToken;
}

async function verifyFirebaseUser(idToken, env) {
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_WEB_API_KEY), {
    method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ idToken })
  });
  const result = await response.json();
  const user = result.users?.[0];
  if (!response.ok || !user?.localId || !user.emailVerified) throw new Error("Akun Firebase tidak valid atau email belum diverifikasi.");
  return user;
}

function value(field) {
  if (!field) return undefined;
  if ("stringValue" in field) return field.stringValue;
  if ("integerValue" in field) return Number(field.integerValue);
  if ("doubleValue" in field) return Number(field.doubleValue);
  if ("booleanValue" in field) return field.booleanValue;
  if ("arrayValue" in field) return (field.arrayValue.values || []).map(value);
  if ("mapValue" in field) return Object.fromEntries(Object.entries(field.mapValue.fields || {}).map(([key, item]) => [key, value(item)]));
  return undefined;
}

function firestoreFields(data) {
  const fields = {};
  for (const [key, item] of Object.entries(data)) {
    if (typeof item === "string") fields[key] = { stringValue: item };
    else if (typeof item === "boolean") fields[key] = { booleanValue: item };
    else if (typeof item === "number" && Number.isInteger(item)) fields[key] = { integerValue: String(item) };
    else if (typeof item === "number") fields[key] = { doubleValue: item };
    else if (item instanceof Date) fields[key] = { timestampValue: item.toISOString() };
  }
  return fields;
}

async function firestoreRequest(path, accessToken, options = {}) {
  const response = await fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(options.projectId) + "/databases/(default)/documents/" + path, {
    ...options.request,
    headers: { authorization: "Bearer " + accessToken, ...(options.request?.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Firestore request failed (" + response.status + "): " + (body.error?.message || "cek izin Firestore dan project ID."));
  return body;
}

async function getOrder(orderId, token, projectId) {
  const doc = await firestoreRequest("orders/" + encodeURIComponent(orderId), token, { projectId });
  return Object.fromEntries(Object.entries(doc.fields || {}).map(([key, item]) => [key, value(item)]));
}

function makeEvent(event, order, uid, orderId) {
  const isBuyer = uid === order.buyerId;
  const isSeller = uid === order.ownerId;
  const items = (order.items || []).map(item => Number(item.qty) + "× " + item.name).join(", ");
  const amount = "Total Rp" + Number(order.total || 0).toLocaleString("id-ID");
  const detailUrl = "/?page=orderDetail&orderId=" + encodeURIComponent(orderId);
  const sellerThread = "buyer_" + (order.buyerId || "unknown");
  const buyerThread = "order_" + orderId;

  if (event === "order_placed" && isBuyer && order.status === "Pesanan baru") return [
    { uid: order.ownerId, thread: sellerThread, title: "Pesanan baru dari " + (order.buyer || "pembeli"), body: items + " · " + amount, buyerId: order.buyerId, buyerName: order.buyer, buyerPhoto: order.buyerPhoto || "", url: detailUrl },
    { uid: order.buyerId, thread: buyerThread, title: "Pesanan diterima", body: "Pesananmu di " + order.shop + " sudah dikirim ke penjual.", buyerId: order.buyerId, buyerName: order.buyer, url: detailUrl }
  ];
  if (event === "payment_submitted" && isBuyer && order.payment === "Menunggu konfirmasi penjual") return [
    { uid: order.ownerId, thread: sellerThread, title: "Pembayaran dari " + (order.buyer || "pembeli"), body: items + " · Pembeli mengabarkan sudah membayar · " + amount, buyerId: order.buyerId, buyerName: order.buyer, buyerPhoto: order.buyerPhoto || "", url: detailUrl }
  ];
  if (event === "payment_confirmed" && isSeller && order.payment === "Dikonfirmasi penjual") return [
    { uid: order.buyerId, thread: buyerThread, title: "Pembayaran dikonfirmasi", body: "Pembayaran pesananmu di " + order.shop + " telah dikonfirmasi.", buyerId: order.buyerId, buyerName: order.buyer, url: detailUrl }
  ];
  if (event === "eta_updated" && isSeller && [1, 2, 5, 8, 10, 12, 15, 18, 20, 25, 30, 45, 60].includes(Number(order.etaMinutes))) return [
    { uid: order.buyerId, thread: buyerThread, title: "⏱ Estimasi siap pesanan", body: "Pesananmu dari " + order.shop + " diperkirakan siap dalam " + order.etaMinutes + " menit.", buyerId: order.buyerId, buyerName: order.buyer, url: detailUrl }
  ];
  if (event === "status_changed" && isSeller && ["Sedang disiapkan", "Siap diambil"].includes(order.status)) return [
    { uid: order.buyerId, thread: buyerThread, title: order.status === "Siap diambil" ? "Pesananmu telah selesai" : "Pesanan sedang disiapkan", body: order.status === "Siap diambil" ? "Pesanan dari " + order.shop + " sudah selesai dan siap diambil di kantin." : "Warung " + order.shop + " sedang menyiapkan pesananmu.", buyerId: order.buyerId, buyerName: order.buyer, url: detailUrl }
  ];
  return null;
}

async function writeNoticeAndSend(notice, orderId, event, accessToken, env) {
  const fingerprint = [event, orderId, notice.title, notice.body].join("|");
  const path = "users/" + encodeURIComponent(notice.uid) + "/notifications/" + encodeURIComponent(notice.thread);
  let previous = {};
  try {
    const old = await firestoreRequest(path, accessToken, { projectId: env.FIREBASE_PROJECT_ID });
    previous = Object.fromEntries(Object.entries(old.fields || {}).map(([key, item]) => [key, value(item)]));
  } catch { /* First message creates this notice document. */ }
  if (previous.fingerprint === fingerprint) return { sent: 0, duplicate: true };

  const now = new Date();
  const fields = firestoreFields({
    title: notice.title, body: notice.body, text: notice.title + " — " + notice.body,
    url: notice.url, orderId, buyerId: notice.buyerId || "", buyerName: notice.buyerName || "", buyerPhoto: notice.buyerPhoto || "",
    read: false, fingerprint, createdAt: now
  });
  const document = { fields };
  try {
    await firestoreRequest(path, accessToken, {
      projectId: env.FIREBASE_PROJECT_ID,
      request: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(document) }
    });
  } catch (error) {
    // Firestore PATCH cannot create a missing document; create it in the parent collection.
    if (!String(error.message).includes("(404)")) throw error;
    const parent = "users/" + encodeURIComponent(notice.uid) + "/notifications";
    await firestoreRequest(parent + "?documentId=" + encodeURIComponent(notice.thread), accessToken, {
      projectId: env.FIREBASE_PROJECT_ID,
      request: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(document) }
    });
  }

  const collectionPath = "users/" + encodeURIComponent(notice.uid) + "/fcmTokens";
  const tokenDocs = await firestoreRequest(collectionPath + "?pageSize=500", accessToken, { projectId: env.FIREBASE_PROJECT_ID });
  const tokens = (tokenDocs.documents || []).map(doc => value(doc.fields?.token)).filter(Boolean);
  const tag = notice.thread;
  let sent = 0, failures = [];
  for (const token of tokens) {
    const response = await fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(env.FIREBASE_PROJECT_ID) + "/messages:send", {
      method: "POST",
      headers: { authorization: "Bearer " + accessToken, "content-type": "application/json" },
      body: JSON.stringify({ message: {
        token,
        data: { title: notice.title, body: notice.body, url: notice.url, orderId, tag, icon: "/icon-192.png" },
        webpush: { headers: { TTL: "86400", Urgency: "high" } }
      } })
    });
    if (response.ok) sent++;
    else {
      const problem = await response.json().catch(() => ({}));
      failures.push(problem.error?.message || "FCM menolak token (" + response.status + ").");
    }
  }
  return { sent, registered: tokens.length, failures: failures.slice(0, 3), stored: true };
}

export default {
  async fetch(request, env) {
    if (request.method === "GET" && !request.headers.get("Origin")) {
      return json({ ok: true, service: "Pacil Food push Worker" }, 200);
    }
    const cors = corsFor(request, env);
    if (request.method === "OPTIONS") return cors ? new Response(null, { status: 204, headers: cors }) : json({ error: "Origin tidak diizinkan." }, 403);
    if (!cors) return json({ error: "Origin tidak diizinkan." }, 403);
    if (request.method !== "POST") return json({ error: "Gunakan POST." }, 405, cors);
    try {
      const authHeader = request.headers.get("Authorization") || "";
      const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      if (!idToken) return json({ error: "Token login Firebase diperlukan." }, 401, cors);
      const body = await request.json();
      const event = body.event;
      const orderId = String(body.orderId || "");
      if (!/^[A-Za-z0-9_-]{1,150}$/.test(orderId) || !["order_placed", "payment_submitted", "payment_confirmed", "eta_updated", "status_changed"].includes(event)) {
        return json({ error: "Event atau kode pesanan tidak valid." }, 400, cors);
      }
      const user = await verifyFirebaseUser(idToken, env);
      const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
      if (account.project_id !== env.FIREBASE_PROJECT_ID) return json({ error: "Secret service account tidak cocok dengan project." }, 500, cors);
      const accessToken = await googleAccessToken(env);
      const order = await getOrder(orderId, accessToken, env.FIREBASE_PROJECT_ID);
      const notices = makeEvent(event, order, user.localId, orderId);
      if (!notices) return json({ error: "Akun tidak berhak mengirim event ini atau status pesanannya belum sesuai." }, 403, cors);
      const results = [];
      for (const notice of notices) results.push(await writeNoticeAndSend(notice, orderId, event, accessToken, env));
      return json({ ok: true, results }, 200, cors);
    } catch (error) {
      return json({ error: error.message || "Gagal memproses push." }, 500, cors);
    }
  }
};
