// Fitur: pilih metode pembayaran (Tunai / QRIS) saat checkout
(() => {
  const METHODS = [
    { value: 'Tunai', label: 'Tunai (Bayar saat ambil)' },
    { value: 'QRIS', label: 'QRIS' },
  ];
  let chosenMethod = 'Tunai';

  const wrap = (name, make) => {
    if (typeof window[name] === 'function') window[name] = make(window[name]);
  };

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

    const submitBtn = form.querySelector('button[type="submit"], button.primary');
    if (submitBtn) submitBtn.before(field);
    else form.appendChild(field);

    const sel = form.querySelector('#payMethod');
    chosenMethod = sel.value;
    sel.addEventListener('change', () => { chosenMethod = sel.value; });
  });

  wrap('placeOrder', old => e => {
    const sel = document.querySelector('#overlay #payMethod');
    if (sel) chosenMethod = sel.value;
    return old(e);
  });

  if (window.pacilCloud && typeof window.pacilCloud.createOrders === 'function') {
    const origCreate = window.pacilCloud.createOrders.bind(window.pacilCloud);
    window.pacilCloud.createOrders = async orders => {
      const enriched = (orders || []).map(o => ({ ...o, paymentMethod: chosenMethod }));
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