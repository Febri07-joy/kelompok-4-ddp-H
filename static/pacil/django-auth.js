(function () {
  function getCookie(name) {
    const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
    return match ? decodeURIComponent(match[2]) : "";
  }

  async function apiRequest(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (method !== "GET" && method !== "HEAD") {
      headers["Content-Type"] = "application/json";
      headers["X-CSRFToken"] = getCookie("csrftoken");
    }
    const res = await fetch(url, {
      credentials: "same-origin",
      ...options,
      method,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Terjadi kesalahan pada server.");
    }
    return data;
  }

  function ensureLogoutButton() {
    const profilePage = document.getElementById("profilePage");
    if (!profilePage || document.getElementById("djangoLogoutBtn")) return;

    const btn = document.createElement("button");
    btn.id = "djangoLogoutBtn";
    btn.type = "button";
    btn.className = "btn light";
    btn.style.marginTop = "12px";
    btn.style.marginLeft = "8px";
    btn.style.color = "#8c3027";
    btn.textContent = "Keluar akun";
    btn.onclick = async () => {
      try {
        await apiRequest("/api/auth/logout/", { method: "POST" });
        location.reload();
      } catch (err) {
        if (typeof toast === "function") toast(err.message);
      }
    };
    profilePage.appendChild(btn);
  }

  function showApp(prof) {
    window.pacilCurrentUid = prof.uid;
    document.getElementById("authGate")?.classList.add("hidden");
    document.getElementById("appShell")?.classList.remove("hidden");
    window.dispatchEvent(new CustomEvent("pacil-cloud-profile", { detail: prof }));
    ensureLogoutButton();
  }

  function renderAuthGate(mode = "login", message = "", isError = false) {
    const gate = document.getElementById("authGate");
    const shell = document.getElementById("appShell");
    if (!gate || !shell) return;

    shell.classList.add("hidden");
    gate.classList.remove("hidden");

    const isRegister = mode === "register";
    gate.innerHTML = `
      <form class="authcard" id="djangoAuthForm">
        <div class="authbrand">🍽️ Pacil Food</div>
        <h1>${isRegister ? "Daftar akun baru" : "Masuk ke Pacil Food"}</h1>
        <p class="muted">${isRegister ? "Buat akun pembeli atau penjual untuk mulai memakai aplikasi." : "Masuk menggunakan akun yang sudah terdaftar."}</p>
        ${message ? `<div class="authmsg ${isError ? "error" : ""}">${message}</div>` : ""}
        ${
          isRegister
            ? `
          <div class="field">
            <label for="authName">Nama lengkap</label>
            <input id="authName" required maxlength="100" placeholder="Contoh: Budi Santoso">
          </div>
        `
            : ""
        }
        <div class="field">
          <label for="authUsername">Username</label>
          <input id="authUsername" required minlength="3" maxlength="50" autocomplete="username" placeholder="Contoh: budi123">
        </div>
        <div class="field">
          <label for="authPassword">Password</label>
          <input id="authPassword" type="password" required minlength="4" autocomplete="${isRegister ? "new-password" : "current-password"}" placeholder="Minimal 4 karakter">
        </div>
        ${
          isRegister
            ? `
          <div class="field">
            <label for="authRole">Jenis akun</label>
            <select id="authRole">
              <option value="buyer">Pembeli</option>
              <option value="seller">Penjual (Warung)</option>
            </select>
          </div>
          <div class="field">
            <label for="authStatus">Status</label>
            <select id="authStatus">
              <option value="Mahasiswa">Mahasiswa</option>
              <option value="Dosen">Dosen</option>
              <option value="Staff">Staf</option>
              <option value="Penjual kantin">Penjual kantin</option>
              <option value="Visitor / Pengunjung">Visitor / Pengunjung</option>
            </select>
          </div>
        `
            : ""
        }
        <div class="authrow">
          <button type="submit" class="btn primary">${isRegister ? "Daftar & masuk" : "Masuk"}</button>
        </div>
        <button type="button" id="switchAuthMode" class="btn light" style="width:100%">
          ${isRegister ? "Sudah punya akun? Masuk di sini" : "Belum punya akun? Daftar sekarang"}
        </button>
      </form>
    `;

    document.getElementById("switchAuthMode").onclick = () => {
      renderAuthGate(isRegister ? "login" : "register");
    };

    document.getElementById("djangoAuthForm").onsubmit = async (e) => {
      e.preventDefault();
      const username = document.getElementById("authUsername").value.trim();
      const password = document.getElementById("authPassword").value;
      try {
        if (isRegister) {
          const payload = {
            username,
            password,
            name: document.getElementById("authName").value.trim(),
            role: document.getElementById("authRole").value,
            status: document.getElementById("authStatus").value,
          };
          const res = await apiRequest("/api/auth/register/", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          showApp(res.profile);
        } else {
          const res = await apiRequest("/api/auth/login/", {
            method: "POST",
            body: JSON.stringify({ username, password }),
          });
          showApp(res.profile);
        }
      } catch (err) {
        renderAuthGate(mode, err.message, true);
      }
    };
  }

  window.pacilApi = apiRequest;
  window.pacilCloud = Object.assign(window.pacilCloud || {}, {
    async saveProfile(prof) {
      const res = await apiRequest("/api/auth/profile/", {
        method: "POST",
        body: JSON.stringify({
          name: prof.name,
          status: prof.status,
          photo: prof.photo || "",
          type: prof.type || "buyer",
        }),
      });
      return res.profile;
    },
  });

  async function initDjangoAuth() {
    try {
      const res = await apiRequest("/api/auth/me/");
      if (res.authenticated && res.profile) {
        showApp(res.profile);
      } else {
        renderAuthGate("login");
      }
    } catch {
      renderAuthGate("login", "Gagal menyambung ke server Django.", true);
    }
  }

  initDjangoAuth();
})();