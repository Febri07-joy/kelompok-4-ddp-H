// Fitur: pilih metode pembayaran (Tunai / QRIS) + konfirmasi bayar QRIS saat checkout
(() => {
  const METHODS = [
    { value: 'Tunai', label: 'Tunai (Bayar saat ambil)' },
    { value: 'QRIS', label: 'QRIS' },
  ];
  let chosenMethod = 'Tunai';
  let qrisConfirmed = false;

  const wrap = (name, make) => {
    if (typeof window[name] === 'function') window[name] = make(window[name]);
  };

  function getCartShops() {
    const ids = [...new Set(Object.values(cart || {}).map(c => c.sid))];
    return ids.map(id => (db.shops || []).find(s => s.id === id)).filter(Boolean);
  }

  function renderQrisBox(form) {
    const sel = form.querySelector('#payMethod');
    const box = form.querySelector('#qrisBox');
    if (!sel || !box) return;

    chosenMethod = sel.value;
    if (chosenMethod !== 'QRIS') {
      box.style.display = 'none';
      qrisConfirmed = false;
      const chk = box.querySelector('#qrisConfirmed');
      if (chk) chk.checked = false;
      return;
    }

    const shops = getCartShops();
    const qrHtml = shops.map(s => {
      if (s.qr) {
        return `<div style="text-align:center;margin-bottom:10px">` +
          `<div><b>QRIS ${s.name}</b></div>` +
          `<img src="${s.qr}" alt="QRIS ${s.name}" style="max-width:210px;width:100%;border-radius:8px;margin-top:6px">` +
          `</div>`;
      }
      return `<p style="margin:0 0 8px;font-size:13px"><b>${s.name}</b> belum mengunggah gambar QRIS. Pastikan pembayaran langsung ke penjual atau pilih Tunai.</p>`;
    }).join('');

    box.innerHTML =
      qrHtml +
      `<label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;margin-top:6px">` +
      `<input type="checkbox" id="qrisConfirmed" style="width:auto;margin:0">` +
      `<span>Saya sudah scan &amp; membayar via QRIS</span>` +
      `</label>`;
    box.style.display = 'block';

    const chk = box.querySelector('#qrisConfirmed');
    qrisConfirmed = false;
    chk.addEventListener('change', () => { qrisConfirmed = chk.checked; });
  }

  wrap('checkout', old => () => {
    old();
    const form = document.querySelector('#overlay form');
    if (!form || form.querySelector('#payMethod')) return;

    const field = document.createElement('div');
    field.className = 'field';
    field.style.marginTop = '10px';
    field.innerHTML =
      '<label for="payMethod">Metode pembayaran</label>' +
      '<select id="payMethod">' +
      METHODS.map(m => `<option value="${m.value}">${m.label}</option>`).join('') +
      '</select>';

    const qrisBox = document.createElement('div');
    qrisBox.id = 'qrisBox';
    qrisBox.style.cssText =
      'display:none;margin-top:10px;padding:12px;border:1px solid #d7e3dc;border-radius:12px;background:#f8fbf9';

    const submitBtn = form.querySelector('button[type="submit"], button.primary');
    if (submitBtn) {
      submitBtn.before(field);
      submitBtn.before(qrisBox);
    } else {
      form.appendChild(field);
      form.appendChild(qrisBox);
    }

    const sel = form.querySelector('#payMethod');
    chosenMethod = sel.value;
    qrisConfirmed = false;
    sel.addEventListener('change', () => renderQrisBox(form));
    renderQrisBox(form);
  });

  wrap('placeOrder', old => e => {
    const sel = document.querySelector('#overlay #payMethod');
    const chk = document.querySelector('#overlay #qrisConfirmed');
    chosenMethod = sel ? sel.value : 'Tunai';
    qrisConfirmed = !!(chk && chk.checked);

    if (chosenMethod === 'QRIS' && !qrisConfirmed) {
      if (e && e.preventDefault) e.preventDefault();
      if (typeof toast === 'function') {
        toast('Silakan bayar QRIS dan centang konfirmasi terlebih dahulu.');
      }
      return;
    }
    return old(e);
  });

  if (window.pacilCloud && typeof window.pacilCloud.createOrders === 'function') {
    const origCreate = window.pacilCloud.createOrders.bind(window.pacilCloud);
    window.pacilCloud.createOrders = async orders => {
      const enriched = (orders || []).map(o => ({
        ...o,
        paymentMethod: chosenMethod,
        qrisConfirmed: chosenMethod === 'QRIS' && qrisConfirmed,
      }));
      return origCreate(enriched);
    };
  }

  wrap('renderOrderDetail', old => id => {
    old(id);
    const o = db.orders.find(x => x.id === (id || detailOrderId));
    const card = document.querySelector('#orderDetail article');
    if (!o || !card || card.querySelector('.pay-method-info')) return;
    const p = document.createElement('p');
    p.className = 'pay-method-info';
    p.innerHTML = `<b>Metode pembayaran:</b> ${o.paymentMethod || 'Tunai'}`;
    card.appendChild(p);
  });
})();