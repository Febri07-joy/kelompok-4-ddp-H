/* Pacil Food - FILTER PENCARIAN (mandiri, tanpa library).
   Pencarian teks + filter jenis, warung, harga, label + pengurutan. Semua dikerjakan di browser. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const norm = s => String(s == null ? '' : s).trim().toLowerCase();

  function priceOk(range, p) {
    if (range === 'low') return p <= 10000;
    if (range === 'mid') return p > 10000 && p <= 20000;
    if (range === 'high') return p > 20000;
    return true;
  }
  // f = {q, kind, shop, price, tags[]}; it = {text, kind, shop, price, tags[]}
  function passes(f, it) {
    if (f.kind !== 'all' && it.kind !== f.kind) return false;
    if (f.shop && it.shop !== f.shop) return false;
    const q = norm(f.q);
    if (q && !norm(it.text).includes(q)) return false;
    if (!priceOk(f.price, it.price)) return false;
    return f.tags.every(t => it.tags.includes(t));
  }
  const SORTS = {
    cheap: (a, b) => a.price - b.price,
    pricey: (a, b) => b.price - a.price,
    popular: (a, b) => b.sold - a.sold,
    default: () => 0,
  };

  /* Markup item (satu kartu menu):
       <div class="menu-item" data-kind="food" data-shop="Warung Bu Siti" data-price="15000"
            data-tags="halal,pedas" data-sold="12"> ...isi kartu (nama, deskripsi)... </div>
     Opsi (semua selector opsional kecuali list & items):
       list:'#daftar'  items:'.menu-item'  search:'#cari'  shop:'#fShop'  price:'#fPrice'  sort:'#fSort'
       kindChips:'[data-chip-kind]'  tagChips:'[data-chip-tag]'  reset:'#fReset'  count:'#jumlah'  empty:'#kosong' */
  function setup(o) {
    const list = $(o.list);
    const f = { q: '', kind: 'all', shop: '', price: '', tags: [] };
    let sort = 'default', seq = 0;

    const read = el => {
      if (!el.dataset.order) el.dataset.order = String(++seq);
      return { el, text: el.dataset.search || el.textContent, kind: el.dataset.kind || '', shop: el.dataset.shop || '',
        price: Number(el.dataset.price) || 0, sold: Number(el.dataset.sold) || 0, i: Number(el.dataset.order),
        tags: (el.dataset.tags || '').split(',').map(norm).filter(Boolean) };
    };

    function run() {
      const items = [...list.querySelectorAll(o.items)].map(read);
      let n = 0;
      items.forEach(it => { const ok = passes(f, it); it.el.hidden = !ok; if (ok) n++; });
      const cmp = SORTS[sort] || SORTS.default;
      items.sort((a, b) => cmp(a, b) || a.i - b.i).forEach(it => list.append(it.el));
      if (o.count && $(o.count)) $(o.count).textContent = n + ' menu';
      if (o.empty && $(o.empty)) $(o.empty).hidden = n > 0 || items.length === 0;
    }
    const mark = (el, on) => { el.classList.toggle('active', on); el.setAttribute('aria-pressed', String(on)); };

    if (o.search) $(o.search).addEventListener('input', e => { f.q = e.target.value; run(); });
    if (o.shop) $(o.shop).addEventListener('change', e => { f.shop = e.target.value; run(); });
    if (o.price) $(o.price).addEventListener('change', e => { f.price = e.target.value; run(); });
    if (o.sort) $(o.sort).addEventListener('change', e => { sort = e.target.value; run(); });

    const kindEls = o.kindChips ? [...document.querySelectorAll(o.kindChips)] : [];
    kindEls.forEach(el => el.addEventListener('click', () => {
      f.kind = el.dataset.chipKind || 'all';
      kindEls.forEach(x => mark(x, x === el));
      run();
    }));
    const tagEls = o.tagChips ? [...document.querySelectorAll(o.tagChips)] : [];
    tagEls.forEach(el => el.addEventListener('click', () => {
      const t = norm(el.dataset.chipTag);
      f.tags = f.tags.includes(t) ? f.tags.filter(x => x !== t) : [...f.tags, t];
      mark(el, f.tags.includes(t));
      run();
    }));

    if (o.reset) $(o.reset).addEventListener('click', () => {
      Object.assign(f, { q: '', kind: 'all', shop: '', price: '', tags: [] });
      sort = 'default';
      ['search', 'shop', 'price', 'sort'].forEach(k => { if (o[k]) $(o[k]).value = ''; });
      if (o.sort) $(o.sort).value = 'default';
      kindEls.forEach(x => mark(x, (x.dataset.chipKind || 'all') === 'all'));
      tagEls.forEach(x => mark(x, false));
      run();
    });
    kindEls.forEach(x => mark(x, (x.dataset.chipKind || 'all') === 'all'));
    run();
    return run;   // panggil lagi setelah daftar menu diperbarui lewat JS
  }

  window.PacilFilter = { setup, passes, priceOk, SORTS };
})();
