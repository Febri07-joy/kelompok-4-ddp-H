(function () {
  let pollTimer = null;
  let lastStateJson = "";

  function isUserTyping() {
    const el = document.activeElement;
    if (!el) return false;
    return ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
  }

  async function api(url, options = {}) {
    if (typeof window.pacilApi === "function") {
      return window.pacilApi(url, options);
    }
    const res = await fetch(url, { credentials: "same-origin", ...options });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Gagal terhubung ke server.");
    return data;
  }

  async function syncState(force = false) {
    if (!force && isUserTyping()) return null;
    try {
      const state = await api("/api/state/");
      const nextJson = JSON.stringify(state);
      const changed = nextJson !== lastStateJson;
      lastStateJson = nextJson;

      if (!window.pacilCloudReady || force || changed) {
        window.pacilCloudReady = true;
        window.dispatchEvent(new CustomEvent("pacil-cloud-state", { detail: state }));
        window.dispatchEvent(new CustomEvent("pacil-cloud-ready"));
      }
      return state;
    } catch (err) {
      window.dispatchEvent(new CustomEvent("pacil-cloud-error", { detail: err }));
      return null;
    }
  }

  function startSync() {
    syncState(true);
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!document.hidden && navigator.onLine && !isUserTyping()) {
        syncState(false);
      }
    }, 10000);
  }

  window.pacilCloud = Object.assign(window.pacilCloud || {}, {
    async createShop(shop) {
      const res = await api("/api/shops/", {
        method: "POST",
        body: JSON.stringify(shop),
      });
      setTimeout(() => syncState(true), 200);
      return res.id;
    },
    async updateShop(id, fields) {
      const res = await api(`/api/shops/${encodeURIComponent(id)}/`, {
        method: "POST",
        body: JSON.stringify(fields),
      });
      setTimeout(() => syncState(true), 200);
      return res;
    },
    async setShopQr(id, qr) {
      const res = await api(`/api/shops/${encodeURIComponent(id)}/`, {
        method: "POST",
        body: JSON.stringify({ qr }),
      });
      setTimeout(() => syncState(true), 200);
      return res;
    },
    async addMenu(shopId, item) {
      const res = await api(`/api/shops/${encodeURIComponent(shopId)}/menu/`, {
        method: "POST",
        body: JSON.stringify(item),
      });
      setTimeout(() => syncState(true), 200);
      return res.id;
    },
    async updateMenu(shopId, itemId, fields) {
      const res = await api(
        `/api/shops/${encodeURIComponent(shopId)}/menu/${encodeURIComponent(itemId)}/`,
        {
          method: "POST",
          body: JSON.stringify(fields),
        }
      );
      setTimeout(() => syncState(true), 200);
      return res;
    },
    async createOrders(orders) {
      const res = await api("/api/orders/", {
        method: "POST",
        body: JSON.stringify({ orders }),
      });
      setTimeout(() => syncState(true), 200);
      return res.ids;
    },
    async updateOrder(id, fields) {
      const res = await api(`/api/orders/${encodeURIComponent(id)}/`, {
        method: "POST",
        body: JSON.stringify(fields),
      });
      setTimeout(() => syncState(true), 200);
      return res;
    },
    async markNoticeRead(ids) {
      await api("/api/notices/read/", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
    },
    async deleteNotices(ids) {
      await api("/api/notices/delete/", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
    },
    async deleteMenu(shopId, itemId) {
      const res = await api(
        `/api/shops/${encodeURIComponent(shopId)}/menu/${encodeURIComponent(itemId)}/delete/`,
        { method: "POST" }
      );
      setTimeout(() => syncState(true), 200);
      return res;
    },
    async cancelOrder(orderId) {
      const res = await api(`/api/orders/${encodeURIComponent(orderId)}/cancel/`, {
        method: "POST",
      });
      setTimeout(() => syncState(true), 200);
      return res;
    },
  });

  window.addEventListener("pacil-cloud-profile", startSync);
  window.addEventListener("online", () => syncState(false));
  if (window.pacilCurrentUid && !String(window.pacilCurrentUid).startsWith("local-")) {
    startSync();
  }
})();