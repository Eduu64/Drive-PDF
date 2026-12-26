/* Drive PDF — portadas reales y «Seguir leyendo».
 * La primera página se dibuja en el navegador, solo para las tarjetas visibles y de una en
 * una, y se guarda en IndexedDB: el servidor no genera ni almacena miniaturas. */
'use strict';

const LECTURA = (() => {
  const KEY = 'naspdf-lectura', MAX = 80;
  const all = () => {
    try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
  };
  return {
    all,
    get(path) { const v = all(); return Object.hasOwn(v, path) ? v[path] : null; },
    save(path, page, pages) {
      const v = all();
      v[path] = { p: page, n: pages, at: Date.now() };
      const keep = Object.entries(v).sort((a, b) => b[1].at - a[1].at).slice(0, MAX);
      try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep))); } catch { /* sin espacio */ }
    },
  };
})();

const PORTADAS = (() => {
  const WIDTH = 480, MAX = 400;
  let dbp, libp, busy = false;
  const queue = [], files = new WeakMap();
  const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const db = () => dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open('naspdf-portadas', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
  const table = async (mode) => (await db()).transaction('p', mode).objectStore('p');
  const lib = () => libp || (libp = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/vendor/pdf.min.js';
    s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js'; ok(pdfjsLib); };
    s.onerror = () => { libp = null; no(new Error('pdf.js')); };
    document.head.append(s);
  }));

  async function draw(f) {
    const task = (await lib()).getDocument({ url: '/files/' + encodeURIComponent(f.path), isEvalSupported: false, disableAutoFetch: true, disableStream: true });
    try {
      const page = await (await task.promise).getPage(1);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: WIDTH / base.width });
      const c = document.createElement('canvas');
      c.width = WIDTH;
      c.height = Math.min(Math.round(viewport.height), WIDTH * 1.5);
      await page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport }).promise;
      return c;
    } finally { void task.destroy(); }
  }
  async function cover(f) {
    const key = f.path + '|' + f.mtime + '|' + f.size;
    try {
      const blob = await req((await table('readonly')).get(key));
      if (blob) {
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        bmp.close();
        return c;
      }
    } catch { /* sin caché: se dibuja */ }
    const c = await draw(f);
    c.toBlob(async (blob) => {
      try {
        if (await req((await table('readonly')).count()) >= MAX) await req((await table('readwrite')).clear());
        if (blob) await req((await table('readwrite')).put(blob, key));
      } catch { /* la portada se verá igual, sin guardar */ }
    }, 'image/webp', .82);
    return c;
  }
  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const el = queue.shift();
      if (!el.isConnected) continue;
      try {
        const c = await cover(files.get(el));
        c.className = 'portada';
        el.querySelector('.art, .i')?.remove();
        el.prepend(c);
        el.classList.add('con-portada');
      } catch { /* cifrado o dañado: se queda el dibujo */ }
    }
    busy = false;
  }
  const seen = 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); queue.push(e.target); }
    pump();
  }, { rootMargin: '200px' });
  return { watch(el, f) { if (seen && el && /\.pdf$/i.test(f.name)) { files.set(el, f); seen.observe(el); } } };
})();
