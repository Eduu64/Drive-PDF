'use strict';
/**
 * Análisis ligero de PDFs subidos (sin dependencias, sin antivirus residente).
 *
 * Pensado para un servidor con poca RAM: lee el archivo por trozos de 64 KB y
 * solo guarda en memoria una ventana corta de texto y, como mucho, un object
 * stream comprimido (MAX_OBJSTM) para descomprimirlo con un tope de salida.
 *
 * Qué busca:
 *  - Nombres PDF de contenido activo (/JavaScript, /Launch, /EmbeddedFile…),
 *    también ofuscados con escapes #xx (p. ej. /J#61vaScript).
 *  - Los mismos nombres dentro de object streams comprimidos (FlateDecode),
 *    donde suelen esconderse.
 *  - La firma de prueba EICAR, para comprobar la cuarentena de extremo a extremo.
 *
 * Los cuerpos de los streams (imágenes, fuentes, páginas) se saltan: así no hay
 * falsos positivos por bytes aleatorios.
 *
 * Opcional: si CLAMD_SOCKET o CLAMD_HOST están definidos, también se envía el
 * archivo a un clamd (protocolo INSTREAM). Por defecto está apagado porque
 * clamd necesita más de 1 GB de RAM.
 */

const fs = require('fs');
const net = require('net');
const zlib = require('zlib');

const CHUNK = 64 * 1024;
const MAX_OBJSTM = 4 * 1024 * 1024;       // object stream comprimido máximo que se inspecciona
const MAX_INFLATE = 16 * 1024 * 1024;     // salida máxima al descomprimirlo
const MAX_OBJSTM_TOTAL = 64 * 1024 * 1024; // bytes descomprimidos en total por archivo
const EICAR = 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE';

/* Nivel de riesgo de cada nombre. peligro => cuarentena; aviso => se acepta y se marca. */
const RISKY = {
  javascript: ['peligro', 'Contiene JavaScript'],
  js: ['peligro', 'Contiene JavaScript'],
  launch: ['peligro', 'Intenta abrir programas (/Launch)'],
  embeddedfile: ['aviso', 'Lleva archivos incrustados'],
  embeddedfiles: ['aviso', 'Lleva archivos incrustados'],
  richmedia: ['aviso', 'Contenido multimedia incrustado (Flash/RichMedia)'],
  xfa: ['aviso', 'Formulario XFA'],
  submitform: ['aviso', 'Envía formularios a un servidor'],
  importdata: ['aviso', 'Importa datos externos'],
  gotor: ['aviso', 'Abre otros documentos'],
  gotoe: ['aviso', 'Abre documentos incrustados'],
  aa: ['aviso', 'Acciones automáticas'],
  encrypt: ['aviso', 'Cifrado: análisis parcial'],
};

const NAME_RE = /\/((?:[A-Za-z0-9_.+-]|#[0-9A-Fa-f]{2}){2,40})/g;
const STREAM_RE = /(?<!end)stream(?:\r\n|\n|\r)/g;

function decodeName(raw) {
  return raw.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).toLowerCase();
}

class PdfScanner {
  constructor() {
    this.findings = new Map(); // razón -> nivel
    this.mode = 'scan';       // scan | skip | capture
    this.carry = '';
    this.capture = [];
    this.captureSize = 0;
    this.inflated = 0;
    this.header = '';
    this.tail = '';
  }

  note(level, reason) {
    const prev = this.findings.get(reason);
    if (prev !== 'peligro') this.findings.set(reason, level);
  }

  names(text) {
    NAME_RE.lastIndex = 0;
    let m;
    while ((m = NAME_RE.exec(text))) {
      const r = RISKY[decodeName(m[1])];
      if (r) this.note(r[0], r[1]);
    }
  }

  feed(buf) {
    const chunk = buf.toString('latin1');
    if (this.header.length < 5) this.header = (this.header + chunk).slice(0, 5);
    const window = this.tail + chunk;
    if (window.includes(EICAR)) this.note('peligro', 'Firma de prueba EICAR');
    this.tail = window.slice(-EICAR.length);
    let text = this.carry + chunk;
    let from = this.carry.length;
    for (;;) {
      if (this.mode === 'scan') {
        STREAM_RE.lastIndex = 0;
        let m, hit = null;
        while ((m = STREAM_RE.exec(text))) {
          if (m.index + m[0].length > from) { hit = m; break; }
        }
        if (!hit) {
          this.names(text);
          this.carry = text.slice(-1100);
          return;
        }
        const dictText = text.slice(Math.max(0, hit.index - 1024), hit.index);
        this.names(text.slice(0, hit.index));
        const dict = decodeName(dictText);
        const start = hit.index + hit[0].length;
        if (dict.includes('/objstm') && dict.includes('/flatedecode') && !dict.includes('/decodeparms')) {
          this.mode = 'capture';
          this.capture = [];
          this.captureSize = 0;
        } else {
          this.mode = 'skip';
        }
        text = text.slice(start);
        from = 0;
      } else {
        const idx = text.indexOf('endstream');
        if (idx === -1) {
          const keep = Math.min(9, text.length);
          if (this.mode === 'capture') this.collect(text.slice(0, text.length - keep));
          this.carry = text.slice(text.length - keep);
          return;
        }
        if (this.mode === 'capture') { this.collect(text.slice(0, idx)); this.finishObjStm(); }
        this.mode = 'scan';
        text = text.slice(idx + 9);
        from = 0;
      }
    }
  }

  collect(str) {
    if (this.captureSize < 0) return;
    this.captureSize += str.length;
    if (this.captureSize > MAX_OBJSTM) {
      this.capture = [];
      this.captureSize = -1;
      this.note('aviso', 'Object stream demasiado grande: análisis parcial');
      return;
    }
    this.capture.push(str);
  }

  finishObjStm() {
    const size = this.captureSize;
    const parts = this.capture;
    this.capture = [];
    this.captureSize = 0;
    if (size <= 0) return;
    if (this.inflated > MAX_OBJSTM_TOTAL) return;
    let raw = Buffer.from(parts.join(''), 'latin1');
    // quita el salto de línea previo a endstream
    while (raw.length && (raw[raw.length - 1] === 0x0a || raw[raw.length - 1] === 0x0d)) raw = raw.subarray(0, -1);
    let out;
    try { out = zlib.inflateSync(raw, { maxOutputLength: MAX_INFLATE, finishFlush: zlib.constants.Z_SYNC_FLUSH }); }
    catch { return; }
    this.inflated += out.length;
    const text = out.toString('latin1');
    if (text.includes(EICAR)) this.note('peligro', 'Firma de prueba EICAR');
    this.names(text);
  }

  result() {
    const findings = [...this.findings].map(([reason, level]) => ({ level, reason }));
    if (this.header !== '%PDF-') findings.push({ level: 'peligro', reason: 'No es un PDF válido' });
    const level = findings.some(f => f.level === 'peligro') ? 'peligro' : findings.length ? 'aviso' : 'ok';
    return { level, findings, engine: 'pdf' };
  }
}

async function scanPdfFile(file) {
  const scanner = new PdfScanner();
  const stream = fs.createReadStream(file, { highWaterMark: CHUNK });
  for await (const chunk of stream) scanner.feed(chunk);
  return scanner.result();
}

/* ------------------------------------------------------------------ *
 * clamd opcional (INSTREAM), solo si se configura                     *
 * ------------------------------------------------------------------ */
function clamdTarget() {
  if (process.env.CLAMD_SOCKET) return { path: process.env.CLAMD_SOCKET };
  if (process.env.CLAMD_HOST) return { host: process.env.CLAMD_HOST, port: parseInt(process.env.CLAMD_PORT || '3310', 10) };
  return null;
}

function clamdScan(file, timeoutMs = 120000) {
  const target = clamdTarget();
  if (!target) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const sock = net.connect(target);
    let reply = '';
    let settled = false;
    const done = (err, val) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      err ? reject(err) : resolve(val);
    };
    sock.setTimeout(timeoutMs, () => done(new Error('clamd no responde')));
    sock.on('error', done);
    sock.on('data', (d) => { reply += d.toString('utf8'); if (reply.length > 4096) done(new Error('Respuesta de clamd inválida')); });
    sock.on('end', () => {
      const line = reply.replace(/\0/g, '').trim();
      if (/:\s*OK$/.test(line)) return done(null, { level: 'ok', findings: [], engine: 'clamav' });
      const m = /:\s*(.+)\s+FOUND$/.exec(line);
      if (m) return done(null, { level: 'peligro', findings: [{ level: 'peligro', reason: 'ClamAV: ' + m[1].slice(0, 120) }], engine: 'clamav' });
      done(new Error('clamd: ' + line.slice(0, 200)));
    });
    sock.on('connect', async () => {
      try {
        sock.write('zINSTREAM\0');
        const rs = fs.createReadStream(file, { highWaterMark: CHUNK });
        for await (const chunk of rs) {
          const len = Buffer.alloc(4);
          len.writeUInt32BE(chunk.length);
          if (!sock.write(len) || !sock.write(chunk)) await new Promise(r => sock.once('drain', r));
        }
        sock.write(Buffer.alloc(4));
      } catch (e) { done(e); }
    });
  });
}

/* Combina el análisis propio con clamd (si existe). */
async function scanFile(file) {
  const own = await scanPdfFile(file);
  if (!clamdTarget()) return own;
  let clam;
  try { clam = await clamdScan(file); }
  catch (e) {
    if (process.env.CLAMD_REQUIRED === '1') throw Object.assign(new Error('Antivirus no disponible'), { code: 'ECLAMD' });
    own.findings.push({ level: 'aviso', reason: 'ClamAV no disponible: solo análisis propio' });
    if (own.level === 'ok') own.level = 'aviso';
    return own;
  }
  const findings = own.findings.concat(clam.findings);
  const level = findings.some(f => f.level === 'peligro') ? 'peligro' : findings.length ? 'aviso' : 'ok';
  return { level, findings, engine: 'pdf+clamav' };
}

module.exports = { PdfScanner, scanPdfFile, scanFile, clamdScan, clamdEnabled: () => !!clamdTarget() };
