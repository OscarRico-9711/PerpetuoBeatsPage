// Catálogo de beats: carga (CATALOG_URL o CATALOG_FILE), caché en memoria de 60 s, validación defensiva y orden.
// El JSON lo genera otro proceso y vive en un almacenamiento público; aquí NUNCA se confía en él: se recorta, se normaliza y se ignora lo inválido.
// Nada de HTML crudo: las vistas escapan todo (EJS <%= %> en el servidor, esc() en el cliente).
const fs = require('fs');

const TTL = 60 * 1000;          // vida de la copia en memoria
const TIMEOUT = 4000;           // descarga del catálogo
const MAX_BYTES = 5 * 1024 * 1024;
const NEW_DAYS = 30;

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v, min, max) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const httpUrl = (v) => { const s = str(v, 300); return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s.replace(/\/+$/, '') : ''; };
// Ruta relativa segura (sin "..", sin esquema, sin barra inicial)
const relPath = (v) => { const s = str(v, 200).replace(/^\/+/, ''); return s && !/(^|\/)\.\.(\/|$)/.test(s) && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !/[?#\\]/.test(s) ? s : ''; };
const joinUrl = (base, rel) => base + '/' + rel.split('/').map(encodeURIComponent).join('/');

function cleanBeat(raw, base) {
  if (!raw || typeof raw !== 'object') return null;
  const id = str(raw.id, 64);
  const title = str(raw.title, 80);
  const audio = relPath(raw.audio);
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id) || !title || !audio) return null;
  const store = httpUrl(raw.store);
  const root = store || base;
  if (!root) return null;                                   // sin dónde buscar el audio no hay nada que reproducir
  const bpmN = num(raw.bpm, 30, 300);
  const tags = [];
  (Array.isArray(raw.tags) ? raw.tags : []).forEach((t) => { const s = str(t, 24).toLowerCase(); if (s && tags.length < 8 && !tags.includes(s)) tags.push(s); });
  const d = typeof raw.added === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.added) && !isNaN(Date.parse(raw.added.slice(0, 10))) ? raw.added.slice(0, 10) : null;
  let w = null;
  if (Array.isArray(raw.w) && raw.w.length >= 2) w = raw.w.slice(0, 256).map((x) => { const n = Number(x); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0; });
  const cover = relPath(raw.cover);
  return {
    id, title,
    bpm: bpmN === null ? null : Math.round(bpmN),
    key: str(raw.key, 20) || null,
    tags,
    added: d,
    dur: num(raw.dur, 0, 3600),
    full_dur: num(raw.full_dur, 0, 7200),
    src: joinUrl(root, audio),                              // URL de reproducción (la usa <audio>; la interfaz no la muestra como enlace)
    cover: cover ? joinUrl(root, cover) : null,
    w,
    note: str(raw.note, 200) || null,
    price: str(raw.price, 40) || null,
    priceRegular: num(raw.priceRegular, 1, 1e9) === null ? null : Math.round(num(raw.priceRegular, 1, 1e9)),    // en pesos colombianos; en dólares y euros se calcula en la página
    priceStems: num(raw.priceStems, 1, 1e9) === null ? null : Math.round(num(raw.priceStems, 1, 1e9)),
    featured: raw.featured === true,
    hidden: raw.hidden === true
  };
}

// Devuelve { updated, beats } solo con beats visibles, ordenados (recientes primero), o null si el JSON no sirve.
function normalize(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.beats)) return null;
  const base = httpUrl(data.base);
  const seen = new Set(), beats = [];
  data.beats.slice(0, 2000).forEach((r) => {
    const b = cleanBeat(r, base);
    if (!b || b.hidden || seen.has(b.id)) return;
    seen.add(b.id); beats.push(b);
  });
  beats.sort((a, b) => (b.added || '').localeCompare(a.added || '') || a.title.localeCompare(b.title, 'es'));
  return { updated: str(data.updated, 40) || null, beats };
}

// Un beat es "nuevo" si se añadió hace 30 días o menos (y no está en el futuro lejano).
function isNew(beat, now) {
  if (!beat || !beat.added) return false;
  const t = Date.parse(beat.added + 'T00:00:00Z');
  if (isNaN(t)) return false;
  const n = now === undefined ? Date.now() : now;
  return (Math.floor(n / 86400000) * 86400000 - t) / 86400000 <= NEW_DAYS;   // por días de calendario (UTC)
}

function createCatalog(opts = {}) {
  const env = opts.env || process.env;
  const fetchFn = opts.fetch || ((...a) => fetch(...a));
  let good = { updated: null, beats: [] }, at = 0, pending = null;

  async function download() {
    let text;
    if (env.CATALOG_FILE) text = await fs.promises.readFile(env.CATALOG_FILE, 'utf8');
    else if (env.CATALOG_URL) {
      const r = await fetchFn(env.CATALOG_URL, { signal: AbortSignal.timeout(TIMEOUT), headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('http ' + r.status);
      text = await r.text();
    } else return null;
    if (text.length > MAX_BYTES) throw new Error('muy grande');
    return normalize(JSON.parse(text.replace(/^\uFEFF/, '')));
  }
  async function refresh() {
    try { const n = await download(); if (n) good = n; }
    catch (e) { /* se conserva la última copia buena */ }
    at = Date.now(); pending = null;
  }
  return {
    configured: () => !!(env.CATALOG_FILE || env.CATALOG_URL),
    async get() {
      if (!(env.CATALOG_FILE || env.CATALOG_URL)) return good;
      if (Date.now() - at >= TTL) { if (!pending) pending = refresh(); await pending; }
      return good;
    },
    async find(id) { return (await this.get()).beats.find((b) => b.id === id) || null; }
  };
}

module.exports = { createCatalog, normalize, cleanBeat, isNew, NEW_DAYS };
