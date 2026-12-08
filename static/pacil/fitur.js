// Fitur: menu habis, buka/tutup warung, batalkan pesanan, rating menu
(() => {
  const shopOf = id => db.shops.find(s => s.id === id);
  const itemOf = (s, i) => shopOf(s)?.items.find(x => x.id === i);
  const blocked = (s, i) => shopOf(s)?.closed ? 'Warung tutup' : itemOf(s, i)?.soldOut ? 'Habis' : '';
  const wrap = (name, make) => { window[name] = make(window[name]); };
  const rating = (s, i) => {
    const m = itemOf(s, i);
    if (m?.ratingCount) return `⭐ ${m.ratingAvg} (${m.ratingCount})`;
    const v = db.orders.filter(o => o.shopId === s).map(o => o.ratings?.[i]).filter(Boolean);
    return v.length ? `⭐ ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} (${v.length})` : '';
  };
  async function persist(call, apply, done) {
    try { if (window.pacilCloud) await call(window.pacilCloud); apply(); save(); done(); }
    catch (e) { toast(e.message || 'Gagal menyimpan'); }
  }
  const button = (text, click, cls = 'btn light') => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = click;
    b.style.margin = '6px 6px 0 0';
    return b;
  };
  for (const name of ['buyFood', 'buyNow']) wrap(name, old => (s, i) => blocked(s, i) ? toast(blocked(s, i)) : old(s, i));
  const cartOk = () => {
    const bad = Object.values(cart).find(c => blocked(c.sid, c.iid));
    if (bad) toast(`${bad.name}: ${blocked(bad.sid, bad.iid)}. Hapus dari keranjang dulu.`);
    return !bad;
  };
  wrap('checkout', old => () => cartOk() && old());
  wrap('placeOrder', old => e => { e.preventDefault(); if (cartOk()) return old(e); });
  wrap('openFood', old => (s, i) => {
    old(s, i);
    const title = document.querySelector('#overlay h1, #overlay h2, #overlay h3');
    title?.insertAdjacentHTML('afterend', `<p><b>${rating(s, i) || 'Belum ada rating'}</b></p>`);
  });
  wrap('renderMenu', old => () => {
    old();
    document.querySelectorAll('#foods button[onclick^="openFood("]').forEach(b => {
      if (b.textContent.trim() !== 'Beli') return;
      const [, s, i] = b.getAttribute('onclick').match(/openFood\('([^']+)','([^']+)'/) || [];
      const why = blocked(s, i), r = rating(s, i);
      if (why) { b.textContent = why; b.disabled = true; }
      if (r) b.insertAdjacentHTML('beforebegin', `<small>${r}</small>`);
    });
  });
  wrap('renderSeller', old => () => {
    old();
    const shop = db.shops.find(s => s.ownerId === profile.uid || (!s.ownerId && s.owner === profile.name));
    const box = document.getElementById('sellerContent');
    if (profile.type !== 'seller' || !shop) return;
    box.querySelector('.seller-col .formbox')?.prepend(button(
      shop.closed ? '🔴 Warung tutup. Klik untuk buka' : '🟢 Warung buka. Klik untuk tutup',
      () => persist(c => c.updateShop(shop.id, { closed: !shop.closed }), () => shop.closed = !shop.closed, renderSeller)));
    box.querySelectorAll('.shop-menu-row').forEach((row, n) => {
      const m = shop.items[n];
      row.after(button(m.soldOut ? `${m.name}: habis. Tandai tersedia` : `Tandai ${m.name} habis`,
        () => persist(c => c.updateMenu(shop.id, m.id, { soldOut: !m.soldOut }), () => m.soldOut = !m.soldOut, renderSeller)));
    });
  });
  wrap('renderOrderDetail', old => id => {
    old(id);
    const o = db.orders.find(x => x.id === (id || detailOrderId));
    const card = document.querySelector('#orderDetail article');
    if (!o || !card) return;
    const redraw = () => renderOrderDetail(o.id);
    if (profile.type === 'seller') return;
    if (o.status === 'Pesanan baru') card.append(button('Batalkan pesanan', e => {
      const b = e.target;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Klik lagi untuk membatalkan'; return; }
      persist(c => c.cancelOrder(o.id), () => db.orders = db.orders.filter(x => x.id !== o.id), () => { go('orders'); toast('Pesanan dibatalkan'); });
    }));
    if (['Siap diambil', 'Selesai'].includes(o.status)) for (const it of o.items || []) {
      const row = document.createElement('div');
      row.textContent = `Rating ${it.name}: `;
      for (let n = 1; n <= 5; n++) {
        const ratings = { ...o.ratings, [it.itemId]: n };
        row.append(button(n <= (o.ratings?.[it.itemId] || 0) ? '★' : '☆',
          () => persist(c => c.updateOrder(o.id, { ratings }), () => o.ratings = ratings, redraw)));
      }
      card.append(row);
    }
  });
})();
