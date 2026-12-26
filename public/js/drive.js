/* Mi Drive — Drive · aplicación principal (refactor)
 * Mobile-first · accesible · 100 % local (sin librerías ni red externa).
 * Requiere common.js (api, IC, toast, tema…). */
'use strict';

/* ---------- referencias ---------- */
const app = $('#app'), main = $('#main'), sidebar = $('#sidebar'), scrim = $('#scrim'), navBtn = $('#nav-btn');
const itemsEl = $('#items'), stateEl = $('#state'), crumbsEl = $('#crumbs'), treeEl = $('#tree');
const searchForm = $('#search-form'), searchInput = $('#search'), resultsTitle = $('#results-title');
const selbar = $('#selbar'), selCount = $('#sel-count');
const menuEl = $('#menu'), menuScrim = $('#menu-scrim');
const statusEl = $('#status'), fileInput = $('#file-input'), dropOverlay = $('#drop-overlay');
const themeBtn = $('#theme-btn'), viewBtns = $$('[data-view]');
const dlgName = $('#dlg-name'), dlgConfirm = $('#dlg-confirm'), dlgMove = $('#dlg-move'), dlgUpload = $('#dlg-upload');
$$('[data-ic]').forEach((n) => { n.innerHTML = IC[n.dataset.ic] || ''; });

const mq = window.matchMedia('(min-width: 48em)');
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

/* ---------- utilidades ---------- */
const parentOf = (p) => p.split('/').slice(0, -1).join('/');
const hrefFor = (p) => '#/' + (p ? p.split('/').map(encodeURIComponent).join('/') : '');
const viewerHref = (p) => 'viewer.html#' + encodeURIComponent(p);
const viewerEditHref = (p) => 'viewer.html?edit=1#' + encodeURIComponent(p);
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
function cwdFromHash() {
  const h = location.hash.replace(/^#\/?/, '');
  if (!h) return '';
  try { return h.split('/').map(decodeURIComponent).join('/'); } catch { return ''; }
}
let announceT;
function announce(msg) {
  statusEl.textContent = '';
  clearTimeout(announceT);
  announceT = setTimeout(() => { statusEl.textContent = msg; }, 60);
}

const state = {
  cwd: cwdFromHash(),
  view: store.get('naspdf-view') === 'list' ? 'list' : 'grid',
  query: '',
  listing: { folders: [], files: [] },
  byPath: new Map(),
  folders: [],
  selected: new Set(),
};

/* ==========================================================================
   Barra lateral: cajón en móvil, columna plegable en escritorio
   ========================================================================== */
const drawerOpen = () => !mq.matches && sidebar.classList.contains('open');
function setSidebar(open, focus = true) {
  if (mq.matches) {
    app.classList.toggle('sb-collapsed', !open);
    store.set('naspdf-sb', open ? '1' : '0');
  } else {
    sidebar.classList.toggle('open', open);
    scrim.classList.toggle('show', open);
    main.inert = open;
  }
  navBtn.setAttribute('aria-expanded', String(open));
  navBtn.setAttribute('aria-label', open ? 'Ocultar carpetas' : 'Mostrar carpetas');
  if (!mq.matches && focus) (open ? $('#sb-close') : navBtn).focus();
}
function syncSidebar() {
  sidebar.classList.remove('open');
  scrim.classList.remove('show');
  main.inert = false;
  const open = mq.matches && store.get('naspdf-sb') !== '0';
  app.classList.toggle('sb-collapsed', mq.matches && !open);
  navBtn.setAttribute('aria-expanded', String(open));
  navBtn.setAttribute('aria-label', open ? 'Ocultar carpetas' : 'Mostrar carpetas');
}
navBtn.addEventListener('click', () => {
  setSidebar(mq.matches ? app.classList.contains('sb-collapsed') : !sidebar.classList.contains('open'));
});
$('#sb-close').addEventListener('click', () => setSidebar(false));
scrim.addEventListener('click', () => setSidebar(false));
mq.addEventListener('change', syncSidebar);

function renderTree() {
  const had = treeEl.contains(document.activeElement) ? document.activeElement.dataset.nav : null;
  treeEl.replaceChildren();
  const add = (name, path, depth, icon) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'tree-link';
    a.href = hrefFor(path);
    a.dataset.nav = path;
    a.style.setProperty('--depth', depth);
    if (!state.query && path === state.cwd) a.setAttribute('aria-current', 'page');
    a.innerHTML = icon + '<span></span>';
    a.lastChild.textContent = name;
    if (path) a.title = path;
    li.append(a);
    treeEl.append(li);
  };
  add('Biblioteca', '', 0, IC.library);
  for (const p of state.folders) add(p.split('/').pop(), p, p.split('/').length, IC.folder);
  if (had !== null) { const a = $$('a', treeEl).find((x) => x.dataset.nav === had); if (a) a.focus({ preventScroll: true }); }
}
async function refreshFolders() {
  try {
    const r = await api('/api/folders');
    state.folders = (r.folders || []).slice().sort((a, b) => a.localeCompare(b, 'es'));
    renderTree();
  } catch { /* la barra lateral sigue mostrando lo último conocido */ }
}

/* ==========================================================================
   Navegación (hash → botón «atrás» del navegador funciona)
   ========================================================================== */
function navigate(path) {
  const fromDrawer = drawerOpen();
  if (state.query) clearSearch(true);
  state.selected.clear();
  const target = hrefFor(path);
  if (location.hash === target || (!location.hash && path === '')) { state.cwd = path; load(); }
  else location.hash = target;
  if (fromDrawer) { setSidebar(false, false); main.focus({ preventScroll: true }); }
}
window.addEventListener('hashchange', () => {
  state.cwd = cwdFromHash();
  if (state.query) clearSearch(true);
  state.selected.clear();
  load();
});
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-nav]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(a.dataset.nav);
});

/* ---------- búsqueda ---------- */
let searchT;
function applySearch() {
  const q = searchInput.value.trim();
  if (q === state.query) return;
  state.query = q;
  state.selected.clear();
  load();
}
function clearSearch(noLoad) {
  state.query = '';
  searchInput.value = '';
  if (!noLoad) load();
}
searchForm.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(searchT); applySearch(); });
searchInput.addEventListener('input', () => { clearTimeout(searchT); searchT = setTimeout(applySearch, 250); });
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && searchInput.value) { e.preventDefault(); clearSearch(); }
});

/* ==========================================================================
   Carga y render
   ========================================================================== */
let loadSeq = 0;
async function load({ silent = false } = {}) {
  const seq = ++loadSeq;
  if (!silent) showLoading();
  try {
    let data;
    if (state.query) {
      const r = await api('/api/search?q=' + encodeURIComponent(state.query));
      data = { folders: [], files: r.files };
    } else {
      data = await api('/api/files?path=' + encodeURIComponent(state.cwd));
    }
    if (seq !== loadSeq) return;
    state.listing = data;
    state.byPath = new Map([...data.folders, ...data.files].map((x) => [x.path, x]));
    for (const p of [...state.selected]) if (!state.byPath.has(p)) state.selected.delete(p);
    render(silent);
  } catch (e) {
    if (seq !== loadSeq) return;
    showError(e.message, e.session);
    if (e.session) return;
  }
  refreshFolders();
  loadRecents();
}

/* ==========================================================================
   Carrusel «Recientes» (solo en la raíz de la biblioteca y sin búsqueda).
   Usa la búsqueda existente (todos los .pdf) y la guarda 60 s para no
   recorrer el disco en cada recarga.
   ========================================================================== */
const rcEl = $('#recents'), rcTrack = $('#rc-track'), rcDots = $('#rc-dots'), rcPrev = $('#rc-prev'), rcNext = $('#rc-next');
const rc = { seq: 0, at: 0, files: null, all: [] };
const sgEl = $('#seguir'), sgList = $('#sg-list');
$('#a-homelab').href = 'https://' + location.hostname + '/';
function recentsStale() { rc.at = 0; }
async function loadRecents() {
  if (!rcEl) return;
  if (state.query || state.cwd) { rcEl.hidden = sgEl.hidden = true; return; }
  const seq = ++rc.seq;
  if (!rc.files || Date.now() - rc.at > 60000) {
    try {
      const r = await api('/api/search?q=.pdf');
      rc.all = r.files || [];
      rc.files = rc.all.slice().sort((a, b) => b.mtime - a.mtime).slice(0, 10);
      rc.at = Date.now();
    } catch { rc.files = rc.files || []; }
  }
  if (seq !== rc.seq || state.query || state.cwd) return;
  renderReading();
  if (!rc.files.length) { rcEl.hidden = true; return; }
  rcTrack.replaceChildren(...rc.files.map(buildRecent));
  rcDots.replaceChildren();
  rcEl.hidden = false;
  if (rcTrack.scrollTo) rcTrack.scrollTo({ left: 0 });
  rcSync();
}
/* «Seguir leyendo»: lo empezado y no terminado en este navegador. */
function renderReading() {
  const byPath = new Map(rc.all.map((f) => [f.path, f]));
  const open = Object.entries(LECTURA.all())
    .filter(([p, r]) => byPath.has(p) && r.p > 1 && r.p < r.n)
    .sort((a, b) => b[1].at - a[1].at).slice(0, 3);
  sgEl.hidden = !open.length;
  sgList.replaceChildren(...open.map(([p, r]) => {
    const f = byPath.get(p), li = document.createElement('li');
    li.innerHTML = '<a class="sg-card"><span class="sg-cover" aria-hidden="true">' + (window.ART ? window.ART.cover(f.name, f.highlights) : IC.logo) + '</span>' +
      '<span class="sg-text"><strong></strong><span class="sg-page"></span><progress max="100" aria-hidden="true"></progress></span></a>';
    li.querySelector('a').href = viewerHref(p);
    li.querySelector('strong').textContent = f.name.replace(/\.pdf$/i, '');
    li.querySelector('.sg-page').textContent = 'Página ' + r.p + ' de ' + r.n;
    li.querySelector('progress').value = Math.round(r.p / r.n * 100);
    PORTADAS.watch(li.querySelector('.sg-cover'), f);
    return li;
  }));
}
// Al volver del visor con «atrás» la página puede salir de la memoria del navegador.
window.addEventListener('pageshow', (e) => { if (e.persisted && !state.query && !state.cwd) renderReading(); });
function buildRecent(f) {
  const li = document.createElement('li');
  li.className = 'rc-item';
  const route = parentOf(f.path);
  li.innerHTML = '<a class="rc-card"><div class="rc-cover" aria-hidden="true">' + (window.ART ? window.ART.cover(f.name, f.highlights) : IC.logo) + '</div>' +
    '<div class="rc-body"><strong class="rc-name"></strong><span class="rc-meta"><span class="rc-where"></span>' +
    '<time datetime="' + new Date(f.mtime).toISOString() + '">' + fmtDate(f.mtime) + '</time>' +
    (f.highlights ? '<span class="badge-hl">' + IC.pen + '<span>' + plural(f.highlights, 'subrayado', 'subrayados') + '</span></span>' : '') +
    '</span></div></a>';
  li.querySelector('.rc-card').href = viewerHref(f.path);
  li.querySelector('.rc-name').textContent = f.name.replace(/\.pdf$/i, '');
  li.querySelector('.rc-where').textContent = route || 'Biblioteca';
  PORTADAS.watch(li.querySelector('.rc-cover'), f);
  return li;
}
/* Paradas reales del scroll: si caben varias portadas, las últimas comparten la posición
   final. Hay un punto por parada, no por documento, y se recalculan al redimensionar. */
function rcStops() {
  const items = [...rcTrack.children];
  if (!items.length) return [];
  const max = Math.max(0, rcTrack.scrollWidth - rcTrack.clientWidth), base = items[0].offsetLeft, out = [];
  for (const it of items) {
    const x = Math.min(max, it.offsetLeft - base);
    if (!out.length || x - out[out.length - 1] > 4) out.push(x);
  }
  if (max - out[out.length - 1] > 4) out.push(max);
  return out;
}
function rcIndex() {
  const s = rcStops(), x = rcTrack.scrollLeft;
  return s.reduce((m, v, i) => (Math.abs(v - x) < Math.abs(s[m] - x) ? i : m), 0);
}
function rcGo(i) {
  const s = rcStops();
  if (!s.length) return;
  i = Math.max(0, Math.min(s.length - 1, i));
  if (rcTrack.scrollTo) rcTrack.scrollTo({ left: s[i], behavior: reducedMotion() ? 'auto' : 'smooth' });
}
function rcSync() {
  if (!rcEl || rcEl.hidden) return;
  const max = rcTrack.scrollWidth - rcTrack.clientWidth, x = rcTrack.scrollLeft;
  const s = rcStops(), cur = rcIndex();
  if (rcDots.children.length !== s.length) {
    rcDots.replaceChildren(...s.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Ir a la posición ' + (i + 1) + ' de ' + s.length);
      b.addEventListener('click', () => rcGo(i));
      return b;
    }));
  }
  rcPrev.disabled = x < 4;
  rcNext.disabled = x >= max - 4;
  rcTrack.classList.toggle('fade-start', x > 4);
  rcTrack.classList.toggle('fade-end', x < max - 4);
  rcEl.classList.toggle('no-scroll', max < 4);
  [...rcDots.children].forEach((b, j) => b.setAttribute('aria-current', String(j === cur)));
}
if (rcEl) {
  rcPrev.addEventListener('click', () => rcGo(rcIndex() - 1));
  rcNext.addEventListener('click', () => rcGo(rcIndex() + 1));
  rcTrack.addEventListener('scroll', rcSync, { passive: true });
  rcTrack.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); rcGo(rcIndex() + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); rcGo(rcIndex() - 1); }
  });
  window.addEventListener('resize', rcSync);
}

function skeletonItem() {
  const li = document.createElement('li');
  li.className = 'item skeleton';
  li.setAttribute('aria-hidden', 'true');
  li.innerHTML = '<div class="item-card"><div class="item-preview sk"></div><div class="item-foot"><div class="item-text"><span class="sk sk-line"></span><span class="sk sk-line short"></span></div></div></div>';
  return li;
}
function showLoading() {
  stateEl.replaceChildren();
  itemsEl.hidden = false;
  itemsEl.setAttribute('aria-busy', 'true');
  itemsEl.replaceChildren(...Array.from({ length: 8 }, skeletonItem));
  selbar.hidden = true;
}

function stateBlock(icon, title, text, buttons, art) {
  if (art && window.ART) icon = window.ART.empty(art);
  const d = document.createElement('div');
  d.className = 'state';
  d.innerHTML = icon + '<h2></h2><p></p>';
  d.querySelector('h2').textContent = title;
  d.querySelector('p').textContent = text;
  (buttons || []).forEach((b) => d.append(b));
  return d;
}
function actionBtn(label, icon, fn, primary = true) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn' + (primary ? ' btn-primary' : '');
  b.innerHTML = (icon || '') + '<span></span>';
  b.lastChild.textContent = label;
  b.addEventListener('click', fn);
  return b;
}
function showError(msg, session = false) {
  itemsEl.hidden = true;
  itemsEl.setAttribute('aria-busy', 'false');
  itemsEl.replaceChildren();
  selbar.hidden = true;
  // Sesión caducada: recargar lleva al acceso de Homelab y después vuelve a esta carpeta.
  const btn = session ? actionBtn('Volver a entrar', '', () => location.reload()) : actionBtn('Reintentar', '', () => load());
  stateEl.replaceChildren(stateBlock(IC.alert, session ? 'Sesión caducada' : 'No se pudo cargar', msg, [btn]));
  announce('Error: ' + msg);
}
function showEmpty() {
  itemsEl.hidden = true;
  selbar.hidden = true;
  let block;
  if (state.query) {
    block = stateBlock(IC.search, 'Sin resultados', 'Ningún documento coincide con «' + state.query + '».',
      [actionBtn('Borrar búsqueda', '', () => clearSearch(), false)], 'search');
  } else if (!state.cwd) {
    block = stateBlock(IC.upload, 'Tu biblioteca está vacía', 'Sube tu primer PDF con el botón o arrastrándolo a esta ventana.',
      [actionBtn('Subir PDF', IC.upload, () => openUpload())], 'library');
  } else {
    block = stateBlock(IC.folder, 'Esta carpeta está vacía', 'Sube PDF aquí o arrástralos a esta ventana.',
      [actionBtn('Subir PDF', IC.upload, () => openUpload())], 'folder');
  }
  stateEl.replaceChildren(block);
}

function renderCrumbs() {
  const ol = crumbsEl.querySelector('ol');
  ol.replaceChildren();
  crumbsEl.hidden = !!state.query || !state.cwd; // en la raíz solo repetiría el título
  resultsTitle.hidden = !state.query;
  if (state.query) { resultsTitle.textContent = 'Resultados para «' + state.query + '»'; return; }
  const parts = state.cwd ? state.cwd.split('/') : [];
  const crumbs = [{ name: 'Biblioteca', path: '' }];
  parts.forEach((p, i) => crumbs.push({ name: p, path: parts.slice(0, i + 1).join('/') }));
  crumbs.forEach((c, i) => {
    const li = document.createElement('li');
    if (i) li.insertAdjacentHTML('beforeend', '<span class="crumb-sep" aria-hidden="true">' + IC.chev + '</span>');
    const last = i === crumbs.length - 1;
    const el = document.createElement(last ? 'span' : 'a');
    el.className = 'crumb';
    el.textContent = c.name;
    if (last) el.setAttribute('aria-current', 'page');
    else { el.href = hrefFor(c.path); el.dataset.nav = c.path; }
    li.append(el);
    ol.append(li);
  });
}

function render(silent) {
  /* conserva el foco si la lista se redibuja por un evento en tiempo real */
  const act = document.activeElement;
  let restore = null;
  if (itemsEl.contains(act) && act.closest('.item')) {
    restore = { path: act.closest('.item').dataset.path, cls: ['item-link', 'item-menu', 'sel-input'].find((c) => act.classList.contains(c)) };
  }
  renderCrumbs();
  const title = state.query ? 'Resultados de búsqueda' : (state.cwd ? state.cwd.split('/').pop() : 'Biblioteca');
  $('#page-title').textContent = title;
  document.title = 'Mi Drive · ' + title;
  renderTree();

  const { folders, files } = state.listing;
  itemsEl.replaceChildren();
  stateEl.replaceChildren();
  itemsEl.setAttribute('aria-busy', 'false');
  if (!folders.length && !files.length) {
    showEmpty();
    if (!silent) announce(state.query ? 'Sin resultados' : 'Carpeta vacía');
    return;
  }
  itemsEl.hidden = false;
  const frag = document.createDocumentFragment();
  folders.forEach((f) => frag.append(buildFolder(f)));
  if (folders.length && files.length) {
    const cut = document.createElement('li');
    cut.className = 'salto';
    cut.setAttribute('role', 'presentation');
    frag.append(cut);
  }
  files.forEach((f) => frag.append(buildFile(f)));
  [...frag.children].forEach((li, i) => li.style.setProperty('--i', Math.min(i, 14)));
  itemsEl.append(frag);
  updateSelection(false);
  if (restore && restore.cls) {
    const li = itemsEl.querySelector('.item[data-path="' + CSS.escape(restore.path) + '"]');
    const t = li && li.querySelector('.' + restore.cls);
    if (t) t.focus({ preventScroll: true });
  }
  if (!silent) {
    announce(state.query
      ? plural(files.length, 'resultado', 'resultados')
      : title + ': ' + plural(folders.length, 'carpeta', 'carpetas') + ' y ' + plural(files.length, 'documento', 'documentos'));
  }
}

/* ---------- construcción de elementos ---------- */
let uid = 0;
function buildFolder(f) {
  const id = ++uid;
  const li = document.createElement('li');
  li.className = 'item';
  li.dataset.kind = 'folder';
  li.dataset.path = f.path;
  li.innerHTML =
    '<div class="item-card" data-ft="folder">' +
      '<div class="item-preview" aria-hidden="true">' + (window.ART ? window.ART.folder() : IC.folder) + '</div>' +
      '<div class="item-foot"><span class="item-ic" aria-hidden="true">' + IC.folder + '</span>' +
      '<div class="item-text"><a class="item-link"><span></span></a>' +
      '<span class="item-meta" id="m' + id + '"><span class="m-size">Carpeta</span></span></div>' +
      '<button type="button" class="icon-btn item-menu" aria-haspopup="menu" aria-expanded="false">' + IC.dots + '</button></div>' +
    '</div>';
  const a = li.querySelector('.item-link');
  a.href = hrefFor(f.path);
  a.dataset.nav = f.path;
  a.setAttribute('aria-describedby', 'm' + id);
  a.firstChild.textContent = f.name;
  li.querySelector('.item-menu').setAttribute('aria-label', 'Más opciones de la carpeta «' + f.name + '»');
  return li;
}

function buildFile(f) {
  const id = ++uid;
  const kind = fileKind(f.name);
  const ext = fileExt(f.name).toUpperCase();
  const route = parentOf(f.path);
  const hl = f.highlights || 0;
  const li = document.createElement('li');
  li.className = 'item';
  li.dataset.kind = 'file';
  li.dataset.path = f.path;
  li.innerHTML =
    '<div class="item-card" data-ft="' + kind + '">' +
      '<div class="item-preview" aria-hidden="true">' + (window.ART && kind === 'pdf' ? window.ART.cover(f.name, hl) : fileIcon(kind)) + (ext ? '<span class="ft-tag">' + ext + '</span>' : '') + '</div>' +
      '<label class="sel"><input type="checkbox" class="sel-input"><span class="sel-box" aria-hidden="true">' + IC.check + '</span></label>' +
      '<div class="item-foot"><span class="item-ic" aria-hidden="true">' + fileIcon(kind) + '</span>' +
      '<div class="item-text"><a class="item-link"><span></span></a>' +
      '<span class="item-meta" id="m' + id + '">' +
        '<span class="m-size">' + fmtSize(f.size) + '</span>' +
        '<span class="m-date"><time datetime="' + new Date(f.mtime).toISOString() + '">' + fmtDate(f.mtime) + '</time></span>' +
        (f.scan ? '<span class="badge-scan" data-scan="' + (f.scan === 'aviso' ? 'aviso' : 'permitido') + '">' + IC.shieldAlert + '<span></span></span>' : '') +
        (hl ? '<span class="badge-hl">' + IC.pen + '<span aria-hidden="true">' + hl + '</span><span class="sr-only">' + plural(hl, 'subrayado', 'subrayados') + '</span></span>' : '') +
        (state.query && route ? '<span class="item-route">' + IC.folder + '<span></span></span>' : '') +
      '</span></div>' +
      '<button type="button" class="icon-btn item-menu" aria-haspopup="menu" aria-expanded="false">' + IC.dots + '</button></div>' +
    '</div>';
  const bs = li.querySelector('.badge-scan');
  if (bs) {
    const why = (f.scanReasons || []).join(', ');
    bs.lastChild.textContent = f.scan === 'aviso' ? 'Aviso' : 'Permitido';
    bs.title = (f.scan === 'aviso' ? 'Revisado con avisos: ' : 'Restaurado de cuarentena: ') + (why || 'sin detalles');
    bs.setAttribute('aria-label', bs.title);
  }
  const a = li.querySelector('.item-link');
  a.href = viewerHref(f.path);
  a.setAttribute('aria-describedby', 'm' + id);
  a.firstChild.textContent = f.name;
  PORTADAS.watch(li.querySelector('.item-preview'), f);
  const r = li.querySelector('.item-route span');
  if (r) r.textContent = route;
  li.querySelector('.sel-input').setAttribute('aria-label', 'Seleccionar «' + f.name + '»');
  li.querySelector('.item-menu').setAttribute('aria-label', 'Más opciones de «' + f.name + '»');
  return li;
}

/* ==========================================================================
   Selección múltiple (solo documentos)
   ========================================================================== */
itemsEl.addEventListener('change', (e) => {
  const cb = e.target.closest('.sel-input');
  if (!cb) return;
  const path = cb.closest('.item').dataset.path;
  if (cb.checked) state.selected.add(path); else state.selected.delete(path);
  updateSelection();
});
function selectedFiles() { return state.listing.files.filter((f) => state.selected.has(f.path)); }
function updateSelection(say = true) {
  const n = state.selected.size;
  $$('.item[data-kind="file"]', itemsEl).forEach((li) => {
    const on = state.selected.has(li.dataset.path);
    li.querySelector('.item-card').classList.toggle('is-selected', on);
    li.querySelector('.sel-input').checked = on;
  });
  itemsEl.classList.toggle('has-selection', n > 0);
  selbar.hidden = n === 0;
  selCount.textContent = plural(n, 'seleccionado', 'seleccionados');
  $('#sel-all').textContent = n && n === state.listing.files.length ? 'Quitar selección' : 'Seleccionar todo';
  if (say) announce(n ? selCount.textContent : 'Selección cancelada');
}
$('#sel-all').addEventListener('click', () => {
  const all = state.listing.files.length;
  if (state.selected.size === all) state.selected.clear();
  else state.listing.files.forEach((f) => state.selected.add(f.path));
  updateSelection();
});
$('#sel-clear').addEventListener('click', () => { state.selected.clear(); updateSelection(); main.focus({ preventScroll: true }); });
$('#sel-move').addEventListener('click', (e) => openMove(selectedFiles(), e.currentTarget));
$('#sel-del').addEventListener('click', (e) => deleteFiles(selectedFiles(), e.currentTarget));

/* ==========================================================================
   Menú «⋯» (patrón ARIA menu: flechas, Inicio/Fin, Esc, foco devuelto)
   ========================================================================== */
let menuAnchor = null;
function openMenu(anchor, label, entries) {
  closeMenu(false);
  menuEl.replaceChildren();
  menuEl.setAttribute('aria-label', label);
  entries.forEach((en) => {
    if (en === '-') { const hr = document.createElement('hr'); hr.setAttribute('role', 'separator'); menuEl.append(hr); return; }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.tabIndex = -1;
    if (en.danger) b.className = 'danger';
    if (en.disabled) b.setAttribute('aria-disabled', 'true');
    b.innerHTML = en.icon + '<span></span>';
    b.lastChild.textContent = en.label;
    b.addEventListener('click', () => {
      if (en.disabled) { toast(en.disabledMsg || 'No disponible', false); return; }
      const a = menuAnchor;
      closeMenu(false);
      en.fn(a);
    });
    menuEl.append(b);
  });
  menuAnchor = anchor;
  anchor.setAttribute('aria-expanded', 'true');
  const sheet = !mq.matches;
  menuEl.classList.toggle('sheet', sheet);
  menuScrim.classList.toggle('show', sheet);
  menuEl.style.left = menuEl.style.top = '';
  menuEl.hidden = false;
  if (!sheet) {
    const r = anchor.getBoundingClientRect(), w = menuEl.offsetWidth, h = menuEl.offsetHeight;
    const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    const top = (r.bottom + 6 + h > window.innerHeight) ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    menuEl.style.left = left + 'px';
    menuEl.style.top = top + 'px';
  }
  menuEl.querySelector('[role="menuitem"]').focus();
}
function closeMenu(restore = true) {
  if (menuEl.hidden && !menuAnchor) return;
  menuEl.hidden = true;
  menuScrim.classList.remove('show');
  if (menuAnchor) {
    menuAnchor.setAttribute('aria-expanded', 'false');
    if (restore && menuAnchor.isConnected) menuAnchor.focus();
  }
  menuAnchor = null;
}
menuEl.addEventListener('keydown', (e) => {
  const its = $$('[role="menuitem"]', menuEl);
  const i = its.indexOf(document.activeElement);
  const go = (n) => { e.preventDefault(); its[(n + its.length) % its.length].focus(); };
  if (e.key === 'ArrowDown') go(i + 1);
  else if (e.key === 'ArrowUp') go(i - 1);
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(its.length - 1);
  else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
  else if (e.key === 'Tab') { e.preventDefault(); closeMenu(); }
});
document.addEventListener('pointerdown', (e) => {
  if (!menuEl.hidden && !menuEl.contains(e.target) && !(menuAnchor && menuAnchor.contains(e.target))) closeMenu(false);
});
window.addEventListener('resize', () => closeMenu(false));
main.addEventListener('scroll', () => { if (!menuEl.hidden && !menuEl.classList.contains('sheet')) closeMenu(false); }, { passive: true });

itemsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.item-menu');
  if (!btn) return;
  if (menuAnchor === btn) { closeMenu(); return; }
  const li = btn.closest('.item');
  const item = state.byPath.get(li.dataset.path);
  if (!item) return;
  if (li.dataset.kind === 'folder') {
    openMenu(btn, 'Opciones de la carpeta ' + item.name, [
      { icon: IC.folder, label: 'Abrir', fn: () => navigate(item.path) },
      '-',
      { icon: IC.trash, label: 'Eliminar carpeta (vacía)', danger: true, fn: (a) => deleteFolder(item, a) },
    ]);
  } else {
    openMenu(btn, 'Opciones de ' + item.name, [
      { icon: IC.pen, label: 'Editar subrayados', fn: () => { location.href = viewerEditHref(item.path); } },
      { icon: IC.download, label: 'Descargar original', fn: () => downloadFile(item) },
      { icon: IC.move, label: 'Mover…', fn: (a) => openMove([item], a) },
      { icon: IC.edit, label: 'Renombrar', fn: (a) => renameFile(item, a) },
      { icon: IC.eraser, label: item.highlights ? 'Borrar subrayados (' + item.highlights + ')' : 'Borrar subrayados',
        disabled: !item.highlights, disabledMsg: 'Este documento no tiene subrayados', fn: (a) => clearHighlights(item, a) },
      '-',
      { icon: IC.trash, label: 'Eliminar documento', danger: true, fn: (a) => deleteFiles([item], a) },
    ]);
  }
});

/* ==========================================================================
   Diálogos nativos <dialog> (foco atrapado, Esc y foco devuelto)
   ========================================================================== */
function openDialog(dlg, trigger) {
  dlg._trigger = trigger instanceof HTMLElement ? trigger : null;
  dlg.returnValue = '';
  dlg.showModal();
}
$$('dialog').forEach((d) => {
  d.addEventListener('close', () => {
    const t = d._trigger;
    d._trigger = null;
    requestAnimationFrame(() => {
      if (t && t.isConnected) t.focus();
      else if (!document.querySelector('dialog[open]')) main.focus({ preventScroll: true });
    });
  });
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close('cancel');
  });
});

const dnInput = $('#dn-input'), dnError = $('#dn-error'), dnOk = $('#dn-ok');
let nameValidate = null;
$('#dn-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const err = nameValidate ? nameValidate(dnInput.value.trim()) : '';
  if (err) {
    dnError.textContent = err;
    dnInput.setAttribute('aria-invalid', 'true');
    dnInput.focus();
    return;
  }
  dlgName.close('ok');
});
dnInput.addEventListener('input', () => { dnError.textContent = ''; dnInput.removeAttribute('aria-invalid'); });
function validateName(v) {
  if (!v) return 'Escribe un nombre.';
  if (/[\\/]/.test(v)) return 'El nombre no puede contener / ni \\.';
  if (v.startsWith('.')) return 'El nombre no puede empezar por un punto.';
  return '';
}
function askName({ title, label, value = '', confirm, validate = validateName, selectBase = false, trigger }) {
  return new Promise((resolve) => {
    $('#dn-title').textContent = title;
    $('#dn-label').textContent = label;
    dnOk.textContent = confirm;
    dnInput.value = value;
    dnError.textContent = '';
    dnInput.removeAttribute('aria-invalid');
    nameValidate = validate;
    const done = () => {
      dlgName.removeEventListener('close', done);
      resolve(dlgName.returnValue === 'ok' ? dnInput.value.trim() : null);
    };
    dlgName.addEventListener('close', done);
    openDialog(dlgName, trigger);
    dnInput.focus();
    if (selectBase && /\.pdf$/i.test(value)) dnInput.setSelectionRange(0, value.length - 4); else dnInput.select();
  });
}
function confirmBox({ title, message, confirm, danger = false, trigger }) {
  return new Promise((resolve) => {
    $('#cf-title').textContent = title;
    $('#cf-msg').textContent = message;
    const ok = $('#cf-ok');
    ok.textContent = confirm;
    ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
    const done = () => {
      dlgConfirm.removeEventListener('close', done);
      resolve(dlgConfirm.returnValue === 'ok');
    };
    dlgConfirm.addEventListener('close', done);
    openDialog(dlgConfirm, trigger);
    (danger ? $('#cf-cancel') : ok).focus();   // en acciones destructivas el foco empieza en «Cancelar»
  });
}

/* ==========================================================================
   Acciones sobre carpetas y documentos
   ========================================================================== */
const apiPath = (p) => '/api/files/' + encodeURIComponent(p);
const afterChange = () => { recentsStale(); return load({ silent: true }); };

async function createFolder(trigger) {
  const name = await askName({ title: 'Nueva carpeta', label: 'Nombre de la carpeta', confirm: 'Crear', trigger });
  if (name === null) return;
  const path = state.cwd ? state.cwd + '/' + name : name;
  try {
    await api('/api/folders?path=' + encodeURIComponent(path), { method: 'POST' });
    toast('Carpeta «' + name + '» creada');
    afterChange();
  } catch (e) { toast(e.message, true); }
}
async function deleteFolder(f, trigger) {
  const ok = await confirmBox({ title: 'Eliminar carpeta', message: '¿Eliminar la carpeta «' + f.name + '»? Debe estar vacía.', confirm: 'Eliminar', danger: true, trigger });
  if (!ok) return;
  try {
    await api('/api/folders/' + encodeURIComponent(f.path), { method: 'DELETE' });
    toast('Carpeta eliminada');
    afterChange();
  } catch (e) { toast(e.message, true); }
}
function downloadFile(f) {
  const a = document.createElement('a');
  a.href = '/files/' + encodeURIComponent(f.path);
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
async function renameFile(f, trigger) {
  const name = await askName({
    title: 'Renombrar documento', label: 'Nombre del PDF', value: f.name, confirm: 'Renombrar', selectBase: true, trigger,
    validate: (v) => validateName(v),
  });
  if (name === null || name === f.name) return;
  const finalName = /\.pdf$/i.test(name) ? name : name + '.pdf';
  const dir = parentOf(f.path);
  try {
    await api('/api/move', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: f.path, to: dir ? dir + '/' + finalName : finalName }) });
    toast('Documento renombrado');
    afterChange();
  } catch (e) { toast(e.status === 409 ? 'Ya existe un documento con ese nombre' : e.message, true); }
}
async function clearHighlights(f, trigger) {
  const ok = await confirmBox({ title: 'Borrar subrayados', message: '¿Borrar los ' + f.highlights + ' subrayados de «' + f.name + '»? El PDF original no se modifica.', confirm: 'Borrar subrayados', danger: true, trigger });
  if (!ok) return;
  try {
    await api('/api/annotations/' + encodeURIComponent(f.path), { method: 'DELETE' });
    toast('Subrayados borrados');
    afterChange();
  } catch (e) { toast(e.message, true); }
}
async function deleteFiles(files, trigger) {
  if (!files.length) return;
  const one = files.length === 1;
  const ok = await confirmBox({
    title: one ? 'Eliminar documento' : 'Eliminar ' + files.length + ' documentos',
    message: one ? '¿Eliminar «' + files[0].name + '» y sus subrayados? Esta acción no se puede deshacer.'
                 : '¿Eliminar los ' + files.length + ' documentos seleccionados y sus subrayados? Esta acción no se puede deshacer.',
    confirm: 'Eliminar', danger: true, trigger,
  });
  if (!ok) return;
  let done = 0, fail = 0, last = '';
  for (const f of files) {
    try { await api(apiPath(f.path), { method: 'DELETE' }); done++; state.selected.delete(f.path); }
    catch (e) { fail++; last = e.message; }
  }
  if (fail) toast(done + ' eliminados, ' + fail + ' con error' + (last ? ': ' + last : ''), true);
  else toast(one ? 'Documento eliminado' : done + ' documentos eliminados');
  afterChange();
}

/* ---------- mover a… ---------- */
const mvList = $('#mv-list'), mvOk = $('#mv-ok');
let mvTargets = [];
async function openMove(files, trigger) {
  if (!files.length) return;
  mvTargets = files;
  $('#mv-desc').textContent = files.length === 1 ? '«' + files[0].name + '»' : files.length + ' documentos';
  mvList.innerHTML = '<p class="muted">Cargando carpetas…</p>';
  mvOk.disabled = true;
  openDialog(dlgMove, trigger);
  try {
    const r = await api('/api/folders');
    const folders = (r.folders || []).slice().sort((a, b) => a.localeCompare(b, 'es'));
    const current = parentOf(files[0].path);
    mvList.replaceChildren();
    const mk = (label, path, depth, icon) => {
      const l = document.createElement('label');
      l.className = 'move-item';
      l.style.setProperty('--depth', depth);
      l.innerHTML = '<input type="radio" name="dest">' + icon + '<span></span><span class="chk" aria-hidden="true">' + IC.check + '</span>';
      const input = l.querySelector('input');
      input.value = path;
      input.checked = path === current;
      l.children[2].textContent = label;
      mvList.append(l);
    };
    mk('Biblioteca (raíz)', '', 0, IC.library);
    folders.forEach((p) => mk(p.split('/').pop(), p, p.split('/').length, IC.folder));
    if (!mvList.querySelector('input:checked')) mvList.querySelector('input').checked = true;
    mvOk.disabled = false;
    (mvList.querySelector('input:checked') || mvList.querySelector('input')).focus();
  } catch (e) {
    mvList.innerHTML = '<p class="field-error"></p>';
    mvList.firstChild.textContent = e.message;
  }
}
$('#mv-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const sel = mvList.querySelector('input:checked');
  if (!sel || mvOk.disabled) return;
  const dest = sel.value;
  mvOk.disabled = true;
  let ok = 0, dup = 0, fail = 0, same = 0, last = '';
  for (const f of mvTargets) {
    const to = dest ? dest + '/' + f.name : f.name;
    if (to === f.path) { same++; continue; }
    try {
      await api('/api/move', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: f.path, to }) });
      ok++; state.selected.delete(f.path);
    } catch (err) { if (err.status === 409) dup++; else { fail++; last = err.message; } }
  }
  dlgMove.close('ok');
  if (ok && !dup && !fail) toast(plural(ok, 'documento movido', 'documentos movidos'));
  else if (!ok && same && !dup && !fail) toast('Ya está en esa carpeta');
  else if (fail) toast(ok + ' movidos, ' + fail + ' con error' + (last ? ': ' + last : ''), true);
  else toast(ok + ' movidos; ' + dup + ' ya existían en el destino', true);
  afterChange();
});

/* ==========================================================================
   Subida de PDF: diálogo + cola con progreso + arrastrar y soltar
   ========================================================================== */
const upList = $('#up-list'), upWrap = $('#up-progress-wrap'), upText = $('#up-progress-text'), upBar = $('#up-progress');
const up = { queue: [], running: false, total: 0, done: 0, ok: 0, dup: 0, fail: 0, blocked: 0 };
const UP_LABEL = { wait: ['En cola', 'clock'], run: ['Subiendo y analizando…', 'spinner'], ok: ['Subido', 'check'], warn: ['Subido con avisos', 'shieldAlert'],
  dup: ['Ya existía', 'info'], blocked: ['En cuarentena', 'shieldAlert'], err: ['Error', 'alert'] };

function openUpload(trigger) {
  if (!up.running) resetUpload();
  $('#up-dest').textContent = 'Destino: ' + (state.cwd ? '«' + state.cwd + '»' : 'Biblioteca (raíz)');
  if (!dlgUpload.open) openDialog(dlgUpload, trigger || document.activeElement);
}
function resetUpload() {
  upList.replaceChildren();
  upWrap.hidden = true;
  up.total = up.done = up.ok = up.dup = up.fail = up.blocked = 0;
}
function setRow(row, st, msg) {
  const [label, icon] = UP_LABEL[st];
  row.dataset.state = st;
  row.querySelector('.up-status').innerHTML = IC[icon] + '<span></span>';
  row.querySelector('.up-status span').textContent = msg ? (st === 'err' ? 'Error: ' + msg : label + ': ' + msg) : label;
}
function buildUpRow(name) {
  const li = document.createElement('li');
  li.className = 'up-item';
  li.innerHTML = '<span class="up-name"></span><span class="up-status"></span>';
  li.querySelector('.up-name').textContent = name;
  li.querySelector('.up-name').title = name;
  setRow(li, 'wait');
  return li;
}
function updateProgress() {
  upWrap.hidden = up.total === 0;
  const pct = up.total ? Math.round((up.done / up.total) * 100) : 0;
  upText.textContent = up.done + ' de ' + plural(up.total, 'archivo', 'archivos');
  upBar.setAttribute('aria-valuenow', String(pct));
  upBar.firstElementChild.style.width = pct + '%';
}
function enqueueUpload(fileList) {
  const files = Array.from(fileList);
  const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  if (!pdfs.length) { if (files.length) toast('Solo se admiten archivos PDF', true); return; }
  openUpload();
  if (!up.running) resetUpload();
  for (const file of pdfs) {
    const row = buildUpRow(file.name);
    upList.append(row);
    up.queue.push({ file, row, dir: state.cwd });
    up.total++;
  }
  updateProgress();
  runUploads();
}
async function runUploads() {
  if (up.running) return;
  up.running = true;
  while (up.queue.length) {
    const job = up.queue.shift();
    setRow(job.row, 'run');
    job.row.scrollIntoView?.({ block: 'nearest' });
    const path = job.dir ? job.dir + '/' + job.file.name : job.file.name;
    try {
      const r = await api('/api/files?path=' + encodeURIComponent(path), { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: job.file });
      if (r.scan === 'aviso') setRow(job.row, 'warn', (r.reasons || []).join(', '));
      else setRow(job.row, 'ok');
      up.ok++;
    } catch (e) {
      if (e.status === 409) { setRow(job.row, 'dup'); up.dup++; }
      else if (e.status === 422) { setRow(job.row, 'blocked', e.message.replace(/^Bloqueado:\s*/, '')); up.blocked++; }
      else { setRow(job.row, 'err', e.message); up.fail++; }
    }
    up.done++;
    updateProgress();
  }
  up.running = false;
  if (up.blocked) toast(plural(up.blocked, 'archivo enviado a cuarentena', 'archivos enviados a cuarentena') + (up.ok ? '; ' + plural(up.ok, 'PDF subido', 'PDF subidos') : ''), true);
  else if (up.ok) toast(plural(up.ok, 'PDF subido', 'PDF subidos') + (up.dup ? ' (' + up.dup + ' ya existían)' : '') + (up.fail ? ' (' + up.fail + ' con error)' : ''), !!up.fail);
  else if (up.dup && !up.fail) toast('Los archivos ya existían', true);
  else if (up.fail) toast('No se pudo subir ningún archivo', true);
  afterChange();
}
$('#upload-btn').addEventListener('click', (e) => openUpload(e.currentTarget));
$('#dz-pick').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => { enqueueUpload(fileInput.files); fileInput.value = ''; });

/* arrastrar y soltar: toda la ventana, y feedback propio sobre la zona del diálogo */
const dropzone = $('#dropzone');
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  if (!dlgUpload.open) {
    $('#drop-text').textContent = 'Suelta aquí para subir a ' + (state.cwd ? '«' + state.cwd + '»' : 'la biblioteca');
    dropOverlay.classList.add('on');
  }
});
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dropzone.classList.toggle('is-over', dlgUpload.open && !!e.target.closest && !!e.target.closest('#dropzone'));
});
window.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) { dropOverlay.classList.remove('on'); dropzone.classList.remove('is-over'); }
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.remove('on');
  dropzone.classList.remove('is-over');
  enqueueUpload(e.dataTransfer.files);
});

/* ==========================================================================
   Barra de herramientas: carpeta nueva, vista, tema
   ========================================================================== */
$('#folder-btn').addEventListener('click', (e) => createFolder(e.currentTarget));

function setView(v, animate = true) {
  const apply = () => {
    state.view = v;
    store.set('naspdf-view', v);
    itemsEl.classList.toggle('is-grid', v === 'grid');
    itemsEl.classList.toggle('is-list', v === 'list');
    viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  };
  if (animate && document.startViewTransition && !reducedMotion()) document.startViewTransition(apply);
  else apply();
}
viewBtns.forEach((b) => b.addEventListener('click', () => { if (b.dataset.view !== state.view) setView(b.dataset.view); }));

function paintTheme() {
  const p = getThemePref();
  themeBtn.innerHTML = { system: IC.monitor, light: IC.sun, dark: IC.moon }[p];
  themeBtn.setAttribute('aria-label', 'Tema: ' + THEME_LABEL[p] + '. Cambiar tema');
  themeBtn.title = 'Tema: ' + THEME_LABEL[p];
}
themeBtn.addEventListener('click', () => { const p = cycleTheme(); paintTheme(); announce('Tema: ' + THEME_LABEL[p]); });

/* ---------- atajos de teclado ---------- */
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    searchInput.focus();
    return;
  }
  if (e.key !== 'Escape' || document.querySelector('dialog[open]') || !menuEl.hidden) return;
  if (drawerOpen()) setSidebar(false);
  else if (state.selected.size) { state.selected.clear(); updateSelection(); }
});

/* ==========================================================================
   Tiempo real (SSE del propio servidor) e inicio
   ========================================================================== */
/* ---------- Cuarentena ---------- */
const quarBtn = $('#quar-btn'), quarCount = $('#quar-count'), dlgQuar = $('#dlg-quar'), qrList = $('#qr-list');
function setQuarCount(n) {
  quarBtn.hidden = !n;
  quarCount.textContent = n ? String(n) : '';
  quarBtn.setAttribute('aria-label', 'Cuarentena: ' + plural(n, 'archivo bloqueado', 'archivos bloqueados'));
}
async function loadQuarantine() {
  let data;
  try { data = await api('/api/quarantine'); } catch (e) { qrList.replaceChildren(); toast(e.message, true); return; }
  setQuarCount(data.count);
  qrList.replaceChildren();
  if (!data.items.length) {
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'No hay archivos en cuarentena.';
    qrList.append(p);
    return;
  }
  for (const it of data.items) {
    const li = document.createElement('li');
    li.className = 'quar-item';
    li.innerHTML = '<span class="quar-ic" aria-hidden="true">' + IC.shieldAlert + '</span>' +
      '<div class="quar-text"><strong></strong><span class="quar-why"></span><span class="quar-meta"></span></div>' +
      '<div class="quar-actions"><button type="button" class="btn" data-act="restore">Restaurar</button>' +
      '<button type="button" class="btn btn-danger-soft" data-act="delete">' + IC.trash + '<span>Eliminar</span></button></div>';
    li.querySelector('strong').textContent = it.name;
    li.querySelector('.quar-why').textContent = it.reasons.join(' · ') || 'Riesgo detectado';
    li.querySelector('.quar-meta').textContent = (it.origin === 'subida' ? 'Bloqueado al subir' : 'Detectado en la biblioteca') +
      ' · ' + fmtSize(it.size) + ' · ' + new Date(it.time).toLocaleString('es') + ' · Carpeta: ' + (parentOf(it.path) || 'Biblioteca');
    li.querySelector('[data-act="delete"]').addEventListener('click', async (e) => {
      const yes = await confirmBox({ title: 'Eliminar definitivamente', message: '«' + it.name + '» se borrará para siempre.', confirm: 'Eliminar', danger: true, trigger: e.currentTarget });
      if (!yes) return;
      try { await api('/api/quarantine/' + it.id, { method: 'DELETE' }); toast('Archivo eliminado'); } catch (err) { toast(err.message, true); }
      loadQuarantine();
    });
    li.querySelector('[data-act="restore"]').addEventListener('click', async (e) => {
      const yes = await confirmBox({ title: 'Restaurar a la biblioteca',
        message: 'Solo si confías en el origen de «' + it.name + '». Motivo del bloqueo: ' + (it.reasons.join(', ') || 'riesgo detectado') + '. El visor de Mi Drive no ejecuta JavaScript, pero otros programas sí podrían hacerlo.',
        confirm: 'Restaurar', danger: true, trigger: e.currentTarget });
      if (!yes) return;
      try { await api('/api/quarantine/' + it.id + '/restore', { method: 'POST' }); toast('Restaurado en «' + (parentOf(it.path) || 'Biblioteca') + '»'); afterChange(); }
      catch (err) { toast(err.message, true); }
      loadQuarantine();
    });
    qrList.append(li);
  }
}
quarBtn.addEventListener('click', (e) => { loadQuarantine(); openDialog(dlgQuar, e.currentTarget); });

let evT;
function connectEvents() {
  if (!window.EventSource) return;
  const es = new EventSource('/api/events');
  es.onmessage = (ev) => {
    let data = {};
    try { data = JSON.parse(ev.data); } catch {}
    if (data.kind === 'quarantine') {
      setQuarCount(data.count || 0);
      if (data.name) toast('«' + data.name + '» enviado a cuarentena: ' + (data.reason || 'riesgo detectado'), true);
      if (dlgQuar.open) loadQuarantine();
    }
    clearTimeout(evT); evT = setTimeout(() => load({ silent: true }), 300);
  };
  es.onerror = () => { /* el navegador reintenta solo */ };
}

setView(state.view, false);
paintTheme();
syncSidebar();
load();
ensureAuth().then(connectEvents);
api('/api/config').then((c) => setQuarCount(c.quarantined || 0)).catch(() => {});
