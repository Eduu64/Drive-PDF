/* Drive PDF — ilustraciones propias (SVG en línea, 100 % local).
 * Un único estilo: trazo de tinta de 3 px con remates redondos, rellenos planos
 * en tonos ciruela y amarillo de subrayador. Dos mascotas:
 *   · Folio: una hoja PDF con un rotulador.
 *   · Vigía: un escudo con gorra de guardia que revisa cada subida.
 * Todo es decorativo: cada <svg> lleva aria-hidden="true".
 * Se carga después de drive.js; drive.js comprueba window.ART antes de usarlo. */
'use strict';
(function () {
  const K = '#281b28';
  const S = 'stroke="' + K + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  const svg = (vb, body, cls) => '<svg class="art' + (cls ? ' ' + cls : '') + '" viewBox="' + vb + '" aria-hidden="true" focusable="false">' + body + '</svg>';

  // Cara de caricatura centrada en (cx, cy)
  function cara(cx, cy, m) {
    const boca = {
      feliz: '<path d="M' + (cx - 10) + ' ' + (cy + 12) + ' Q' + cx + ' ' + (cy + 24) + ' ' + (cx + 10) + ' ' + (cy + 12) + '" fill="#e05a6a" ' + S + '/>',
      firme: '<path d="M' + (cx - 9) + ' ' + (cy + 15) + ' L' + (cx + 9) + ' ' + (cy + 15) + '" ' + S + '/>',
      oh: '<ellipse cx="' + cx + '" cy="' + (cy + 16) + '" rx="5" ry="6" fill="' + K + '"/>',
    }[m || 'feliz'];
    const cejas = m === 'firme' ? '<path d="M' + (cx - 22) + ' ' + (cy - 14) + ' L' + (cx - 8) + ' ' + (cy - 10) + ' M' + (cx + 22) + ' ' + (cy - 14) + ' L' + (cx + 8) + ' ' + (cy - 10) + '" ' + S + '/>' : '';
    return '<g class="parpadea"><ellipse cx="' + (cx - 14) + '" cy="' + cy + '" rx="5" ry="6.5" fill="' + K + '"/><ellipse cx="' + (cx + 14) + '" cy="' + cy + '" rx="5" ry="6.5" fill="' + K + '"/>' +
      '<circle cx="' + (cx - 12) + '" cy="' + (cy - 2) + '" r="1.7" fill="#fff"/><circle cx="' + (cx + 16) + '" cy="' + (cy - 2) + '" r="1.7" fill="#fff"/></g>' + cejas +
      '<circle cx="' + (cx - 26) + '" cy="' + (cy + 10) + '" r="5" fill="#f472b6" opacity=".5"/><circle cx="' + (cx + 26) + '" cy="' + (cy + 10) + '" r="5" fill="#f472b6" opacity=".5"/>' + boca;
  }

  // Folio (viewBox de referencia 0 0 210 256)
  function folio(m, saluda) {
    return '<g>' +
      '<ellipse cx="100" cy="246" rx="58" ry="8" fill="' + K + '" opacity=".18"/>' +
      '<path d="M82 214 L78 240 h-14 M118 214 L122 240 h14" fill="none" ' + S + ' stroke-width="4"/>' +
      '<path d="M50 40 h70 l32 32 v134 a10 10 0 0 1 -10 10 h-92 a10 10 0 0 1 -10 -10 v-156 a10 10 0 0 1 10 -10z" fill="#fff" ' + S + '/>' +
      '<path d="M120 40 v24 a8 8 0 0 0 8 8 h24" fill="#f4e0ed" ' + S + '/>' +
      '<rect x="40" y="150" width="112" height="26" fill="#783d69" ' + S + '/>' +
      '<text x="96" y="170" text-anchor="middle" font-family="Fredoka,system-ui,sans-serif" font-weight="700" font-size="19" fill="#fff">PDF</text>' +
      '<path d="M58 188 h64 M58 200 h44" stroke="#d7c3d0" stroke-width="4" stroke-linecap="round"/>' +
      cara(94, 104, m) +
      '<path d="M40 120 Q20 132 26 156" fill="none" ' + S + '/><circle cx="26" cy="158" r="7" fill="#fff" ' + S + '/>' +
      '<g class="' + (saluda ? 'saluda' : '') + '"><path d="M152 122 Q172 116 176 92" fill="none" ' + S + '/>' +
      '<g transform="rotate(28 178 70)"><rect x="168" y="40" width="20" height="46" rx="5" fill="' + K + '"/><rect x="170" y="44" width="16" height="30" rx="3" fill="#facc15"/><path d="M170 40 l8 -14 l8 14z" fill="#facc15" ' + S + ' stroke-width="2.4"/></g>' +
      '<circle cx="176" cy="90" r="7" fill="#fff" ' + S + '/></g></g>';
  }

  // Vigía (viewBox de referencia 0 0 200 246)
  function vigia(m, extra) {
    return '<g>' +
      '<ellipse cx="100" cy="236" rx="52" ry="8" fill="' + K + '" opacity=".18"/>' +
      '<path d="M84 206 L82 230 h-12 M116 206 L118 230 h12" fill="none" ' + S + ' stroke-width="4"/>' +
      '<path d="M100 52 L160 74 v58 c0 46 -34 72 -60 84 c-26 -12 -60 -38 -60 -84 v-58z" fill="#783d69" ' + S + '/>' +
      '<path d="M100 66 L148 84 v48 c0 36 -26 58 -48 68z" fill="#51243f" opacity=".55"/>' +
      '<ellipse cx="100" cy="118" rx="38" ry="30" fill="#fff" ' + S + '/>' +
      '<path d="M58 64 Q60 30 100 28 Q140 30 142 64 Z" fill="' + K + '" ' + S + '/><path d="M50 66 h100" ' + S + ' stroke-width="6"/>' +
      '<circle cx="100" cy="46" r="8" fill="#facc15" ' + S + ' stroke-width="2.4"/>' +
      cara(100, 112, m || 'firme') + (extra || '') + '</g>';
  }

  // PDF con código malicioso (viewBox 10 10 70 90)
  const bicho = '<g class="tiembla"><path d="M20 30 h34 l14 14 v46 a6 6 0 0 1 -6 6 h-42 a6 6 0 0 1 -6 -6 v-54 a6 6 0 0 1 6 -6z" fill="#fecaca" ' + S + '/>' +
    '<path d="M24 28 l-6 -14 l14 10 M58 28 l8 -14 l-2 16" fill="#b91c1c" ' + S + ' stroke-width="2.4"/>' +
    '<path d="M30 52 l8 4 M56 52 l-8 4" ' + S + '/><circle cx="36" cy="60" r="3.5" fill="' + K + '"/><circle cx="50" cy="60" r="3.5" fill="' + K + '"/>' +
    '<path d="M34 74 l4 -4 l4 4 l4 -4 l4 4" fill="none" ' + S + ' stroke-width="2.4"/>' +
    '<text x="43" y="90" text-anchor="middle" font-family="ui-monospace,monospace" font-weight="700" font-size="11" fill="#b91c1c">&lt;/js&gt;</text></g>';

  // Dibujos de portada: se elige uno por nombre de archivo, siempre el mismo
  const DOODLES = [
    '<text x="150" y="96" text-anchor="middle" font-family="Fredoka,system-ui,sans-serif" font-weight="700" font-size="46" fill="' + K + '">∫ dx</text>',
    '<g fill="none" ' + S + '><ellipse cx="150" cy="80" rx="46" ry="16"/><ellipse cx="150" cy="80" rx="46" ry="16" transform="rotate(60 150 80)"/><ellipse cx="150" cy="80" rx="46" ry="16" transform="rotate(-60 150 80)"/></g><circle cx="150" cy="80" r="8" fill="#783d69" ' + S + '/>',
    '<path d="M96 82 q14 -36 28 0 t28 0 t28 0 t28 0" fill="none" ' + S + ' stroke-width="4"/>',
    '<text x="150" y="98" text-anchor="middle" font-family="Fredoka,system-ui,sans-serif" font-weight="600" font-size="38" fill="' + K + '">[ a b ]</text>',
    '<rect x="140" y="40" width="20" height="62" rx="10" fill="#fff" ' + S + '/><circle cx="150" cy="106" r="14" fill="#783d69" ' + S + '/><rect x="146" y="62" width="8" height="40" fill="#783d69"/>',
    '<path d="M118 46 v34 a32 32 0 0 0 64 0 v-34 h-18 v34 a14 14 0 0 1 -28 0 v-34z" fill="#783d69" ' + S + '/><path d="M118 46 h18 v12 h-18z M164 46 h18 v12 h-18z" fill="#fff" ' + S + '/>',
    '<g fill="none" ' + S + '><path d="M112 98 L150 42 L188 98 Z"/><circle cx="150" cy="78" r="9" fill="#facc15"/></g>',
    '<g ' + S + ' fill="#fff"><rect x="114" y="44" width="72" height="52" rx="6"/><path d="M124 60 h52 M124 72 h40 M124 84 h46" fill="none"/></g>',
  ];
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  function cover(name, highlights) {
    const h = hash(String(name || ''));
    const d = DOODLES[h % DOODLES.length];
    const rot = ((h >> 4) % 7) - 3;
    const mark = highlights ? '<path d="M88 158 h104" stroke="#facc15" stroke-width="12" opacity=".6" stroke-linecap="round"/>' : '';
    return svg('0 0 300 225',
      '<g transform="rotate(' + rot + ' 150 120)"><rect x="70" y="22" width="160" height="190" rx="10" fill="#fff" ' + S + '/>' + d +
      '<path d="M92 140 h116 M92 158 h96 M92 176 h108 M92 194 h70" stroke="#d7c3d0" stroke-width="5" stroke-linecap="round"/>' + mark + '</g>',
      'cover');
  }

  function folder() {
    return svg('0 0 120 96',
      '<path d="M8 26 a8 8 0 0 1 8 -8 h26 l10 10 h52 a8 8 0 0 1 8 8 v46 a8 8 0 0 1 -8 8 h-88 a8 8 0 0 1 -8 -8z" fill="#ad6499" ' + S + '/>' +
      '<rect x="24" y="14" width="58" height="40" rx="4" fill="#fff" ' + S + ' transform="rotate(-6 53 34)"/>' +
      '<path d="M34 28 h34 M34 38 h24" stroke="#d7c3d0" stroke-width="3.5" stroke-linecap="round" transform="rotate(-6 53 34)"/>' +
      '<path class="tapa" d="M8 40 h104 l-6 42 a8 8 0 0 1 -8 6 h-82 a8 8 0 0 1 -8 -8z" fill="#ad6499" ' + S + '/>' +
      '<path d="M18 50 h40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/>',
      'folder-art');
  }

  // Estados vacíos
  function empty(kind) {
    if (kind === 'search') {
      return svg('0 0 220 230', '<g transform="translate(10 -6) scale(.95)">' + folio('oh', false) + '</g>' +
        '<g transform="rotate(-20 176 60)"><circle cx="176" cy="54" r="24" fill="#f4e0ed" ' + S + '/><path d="M176 78 v32" ' + S + ' stroke-width="7"/></g>', 'empty-art');
    }
    if (kind === 'library') {
      return svg('0 0 240 230', '<g ' + S + '><rect x="40" y="186" width="160" height="30" rx="8" fill="#51243f"/><rect x="52" y="160" width="140" height="28" rx="8" fill="#e5acd4"/></g>' +
        '<g transform="translate(40 -60) scale(.85)">' + folio('feliz', true) + '</g>', 'empty-art');
    }
    return svg('0 0 220 200', '<path d="M20 120 h180 l-14 70 h-152z" fill="#d7c3d0" ' + S + '/><path d="M20 120 l-10 -24 h80 l10 24" fill="#e9dce4" ' + S + '/>' +
      '<g transform="translate(58 0) scale(.62)">' + folio('oh', false) + '</g>', 'empty-art');
  }

  const brand = () => svg('30 20 160 236', folio('feliz', false), 'brand-art');

  // Escena de subida: Vigía examina con lupa un PDF bajo el escáner
  const upload = () => svg('0 0 360 230',
    '<rect x="150" y="40" width="130" height="150" rx="14" fill="#f4e0ed" ' + S + '/>' +
    '<path d="M182 70 h58 l12 12 v76 a5 5 0 0 1 -5 5 h-65 a5 5 0 0 1 -5 -5 v-83 a5 5 0 0 1 5 -5z" fill="#fff" ' + S + '/>' +
    '<path d="M190 100 h50 M190 116 h40 M190 132 h48" stroke="#d7c3d0" stroke-width="4" stroke-linecap="round"/>' +
    '<g class="escaneo"><rect x="160" y="70" width="110" height="6" rx="3" fill="#ad6499" opacity=".8"/></g>' +
    '<g transform="translate(8 0) scale(.82)">' + vigia('firme', '<g transform="rotate(-20 182 120)"><circle cx="182" cy="110" r="22" fill="#f4e0ed" ' + S + '/><path d="M182 132 v28" ' + S + ' stroke-width="7"/></g>') + '</g>',
    'scene-art');

  // Escena de cuarentena: Vigía sostiene un tarro con el PDF peligroso dentro
  const quarantine = () => svg('0 0 360 240',
    '<g transform="translate(0 6) scale(.9)">' + vigia('firme') + '</g>' +
    '<g transform="translate(196 50)"><rect x="0" y="16" width="120" height="150" rx="22" fill="#f4e0ed" opacity=".7" ' + S + '/>' +
    '<rect x="-6" y="0" width="132" height="24" rx="8" fill="#783d69" ' + S + '/><path d="M18 40 v100" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/>' +
    '<g transform="translate(18 46)">' + bicho + '</g></g>' +
    '<g transform="translate(300 32)"><rect x="-26" y="-14" width="74" height="26" rx="13" fill="#b91c1c" ' + S + ' stroke-width="2.4"/><text x="11" y="5" text-anchor="middle" font-family="Fredoka,system-ui,sans-serif" font-weight="700" font-size="14" fill="#fff">¡Alto!</text></g>',
    'scene-art');

  const guard = () => svg('0 0 200 246', vigia('feliz'), 'guard-art');

  window.ART = { cover, folder, empty, brand, upload, quarantine, guard };

  /* Colocación de las ilustraciones fijas de la página */
  const put = (sel, html, where) => { const el = document.querySelector(sel); if (el) el.insertAdjacentHTML(where || 'afterbegin', html); };
  const logo = document.querySelector('.brand [data-ic="logo"]');
  if (logo) logo.outerHTML = brand();
  const dzIc = document.querySelector('#dropzone > [data-ic="upload"]');
  if (dzIc) dzIc.outerHTML = upload();
  put('#dlg-quar .dialog-body', '<div class="quar-art">' + quarantine() + '</div>');
  const dropIc = document.querySelector('.drop-card > [data-ic="upload"]');
  if (dropIc) dropIc.outerHTML = svg('30 20 160 236', folio('feliz', true), 'drop-art');
  put('#sb-guard', guard());
})();
