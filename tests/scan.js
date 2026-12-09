// Uso: node tests/scan.js — análisis de PDFs y cuarentena (sin dependencias).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FALLA:', m); } };

const pdf = (body) => Buffer.from('%PDF-1.7\n' + body + '\n%%EOF\n', 'latin1');
const CLEAN = pdf('1 0 obj << /Type /Catalog /Pages 2 0 R /OpenAction [3 0 R /Fit] >> endobj');
const JS = pdf('1 0 obj << /Type /Catalog /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj');
const HEXJS = pdf('1 0 obj << /OpenAction << /S /J#61vaScript /J#53 (x) >> >> endobj');
const LAUNCH = pdf('1 0 obj << /S /Launch /F (cmd.exe) >> endobj');
const objstm = zlib.deflateSync(Buffer.from('5 0 << /S /JavaScript /JS 6 0 R >>'));
const HIDDEN = Buffer.concat([
  Buffer.from('%PDF-1.7\n4 0 obj << /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ' + objstm.length + ' >>\nstream\n', 'latin1'),
  objstm, Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1')]);
// bytes "aleatorios" con /JS dentro de un stream de imagen: no debe saltar
const noise = Buffer.from('xx/JS /Launch /JavaScript yy', 'latin1');
const IMAGE = Buffer.concat([Buffer.from('%PDF-1.7\n7 0 obj << /Type /XObject /Filter /DCTDecode /Length 27 >>\nstream\n', 'latin1'),
  noise, Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1')]);
const EICAR = pdf('% X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
const EMBED = pdf('1 0 obj << /Type /EmbeddedFile >> endobj');

(async () => {
  const { PdfScanner } = require('../scanner');
  const scan = (buf, step = 7) => { const s = new PdfScanner(); for (let i = 0; i < buf.length; i += step) s.feed(buf.subarray(i, i + step)); return s.result(); };
  console.log('— Analizador (trozos pequeños para probar los cortes) —');
  for (const step of [3, 7, 4096]) {
    ok(scan(CLEAN, step).level === 'ok', `PDF limpio con OpenAction de vista => ok (trozo ${step})`);
    ok(scan(JS, step).level === 'peligro', `JavaScript => peligro (trozo ${step})`);
    ok(scan(HEXJS, step).level === 'peligro', `JavaScript ofuscado con #61 => peligro (trozo ${step})`);
    ok(scan(LAUNCH, step).level === 'peligro', `/Launch => peligro (trozo ${step})`);
    ok(scan(HIDDEN, step).level === 'peligro', `JavaScript en object stream comprimido => peligro (trozo ${step})`);
    ok(scan(IMAGE, step).level === 'ok', `bytes de imagen no dan falsos positivos (trozo ${step})`);
    ok(scan(EICAR, step).level === 'peligro', `firma EICAR => peligro (trozo ${step})`);
    ok(scan(EMBED, step).level === 'aviso', `archivo incrustado => aviso (trozo ${step})`);
  }
  ok(scan(Buffer.from('MZ\x90\x00 nada')).level === 'peligro', 'no-PDF => peligro');

  console.log('— Servidor: subida, cuarentena, restaurar, repaso —');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drive-scan-'));
  const dirs = { LIB_DIR: 'library', ANN_DIR: 'annotations', QUAR_DIR: 'quarantine', STATUS_DIR: 'estado' };
  for (const k in dirs) { dirs[k] = path.join(tmp, dirs[k]); fs.mkdirSync(dirs[k]); }
  const PORT = String(18000 + Math.floor(Math.random() * 1000));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, ...dirs, PORT, NASPDF_TOKEN: 'clave-de-prueba', SCAN_INTERVAL_H: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  const base = 'http://127.0.0.1:' + PORT;
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const H = { 'x-naspdf-token': 'clave-de-prueba', 'content-type': 'application/pdf' };
  try {
    let r = await fetch(base + '/api/files?path=limpio.pdf', { method: 'POST', headers: H, body: CLEAN });
    ok(r.status === 200, 'PDF limpio aceptado (' + r.status + ')');
    r = await fetch(base + '/api/files?path=malo.pdf', { method: 'POST', headers: H, body: HIDDEN });
    const j = await r.json();
    ok(r.status === 422 && j.quarantined, 'PDF con JavaScript bloqueado (' + r.status + ': ' + j.error + ')');
    ok(!fs.existsSync(path.join(dirs.LIB_DIR, 'malo.pdf')), 'no queda en la biblioteca');
    ok(fs.readdirSync(dirs.LIB_DIR).every(n => !n.startsWith('.upload-')), 'sin temporales sueltos');
    const bins = fs.readdirSync(dirs.QUAR_DIR).filter(n => n.endsWith('.bin'));
    ok(bins.length === 1 && (fs.statSync(path.join(dirs.QUAR_DIR, bins[0])).mode & 0o777) === 0o600, 'guardado en cuarentena con permisos 600');
    let q = await (await fetch(base + '/api/quarantine')).json();
    ok(q.count === 1 && q.items[0].name === 'malo.pdf' && q.items[0].reasons.length, 'listado de cuarentena con motivo');
    const status = JSON.parse(fs.readFileSync(path.join(dirs.STATUS_DIR, 'cuarentena.json'), 'utf8'));
    ok(status.quarantined === 1 && status.last[0].name === 'malo.pdf', 'resumen para Homelab escrito');
    r = await fetch(base + '/files/x/..%2fquarantine/' + bins[0]);
    ok(r.status === 400 || r.status === 404, 'la cuarentena no se puede descargar (' + r.status + ')');
    r = await fetch(base + '/api/quarantine/' + q.items[0].id + '/restore', { method: 'POST' });
    ok(r.status === 403 || r.status === 401, 'restaurar exige token');
    r = await fetch(base + '/api/quarantine/' + q.items[0].id + '/restore', { method: 'POST', headers: H });
    ok(r.status === 200 && fs.existsSync(path.join(dirs.LIB_DIR, 'malo.pdf')), 'restaurar devuelve el PDF a su sitio');
    let list = await (await fetch(base + '/api/files')).json();
    ok(list.files.find(f => f.name === 'malo.pdf')?.scan === 'permitido', 'queda marcado como «permitido»');

    // archivo copiado a mano en library/ => lo detecta el repaso
    fs.writeFileSync(path.join(dirs.LIB_DIR, 'a-mano.pdf'), LAUNCH);
    fs.writeFileSync(path.join(dirs.LIB_DIR, 'adjunto.pdf'), EMBED);
    await new Promise(r => setTimeout(r, 2500)); // índice guardado (debounce 2 s)
    // el repaso arranca a los 30 s; aquí lo lanzamos con el módulo en el propio proceso hijo no es posible,
    // así que usamos un segundo servidor sin puerto: require + sweepLibrary
    Object.assign(process.env, dirs);
    const srv = require('../server.js');
    await srv.sweepLibrary();
    ok(!fs.existsSync(path.join(dirs.LIB_DIR, 'a-mano.pdf')), 'el repaso mueve a cuarentena un PDF copiado a mano');
    ok(fs.existsSync(path.join(dirs.LIB_DIR, 'malo.pdf')), 'el repaso respeta los restaurados');
    ok(fs.existsSync(path.join(dirs.LIB_DIR, 'adjunto.pdf')), 'un aviso no se mueve');
    q = await (await fetch(base + '/api/quarantine')).json();
    ok(q.count === 1, 'la cuarentena muestra el nuevo caso (' + q.count + ')');
    r = await fetch(base + '/api/quarantine/' + q.items[0].id, { method: 'DELETE', headers: H });
    ok(r.status === 200 && fs.readdirSync(dirs.QUAR_DIR).length === 0, 'eliminar definitivamente');

    r = await fetch(base + '/index.html');
    ok(/script-src 'self'/.test(r.headers.get('content-security-policy') || ''), 'HTML con CSP estricta');
    ok(r.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options DENY');
    r = await fetch(base + '/files/limpio.pdf');
    ok(/sandbox/.test(r.headers.get('content-security-policy') || ''), 'PDF servido con CSP sandbox');
  } catch (e) {
    fail++; console.log('EXCEPCIÓN', e);
  } finally {
    child.kill();
    srvClose();
  }
  function srvClose() { try { require('../server.js').server.close(); } catch {} }
  if (fail) console.log(log);
  console.log(`\n${pass} correctas, ${fail} fallos`);
  process.exit(fail ? 1 : 0);
})();
