require('dotenv').config();
const express = require('express'); 
const { createResolver } = require('./youlist-release');
const { createCatalog, isNew } = require('./catalog');
const core = require('./public/assets/beats-core');   // funciones puras compartidas con el navegador
const catalog = createCatalog();   // fuente: CATALOG_FILE (desarrollo) o CATALOG_URL; ver catalog.js

// Fotos optimizadas (AVIF + WebP en varios tamaños; ver tools/optimizar-fotos.py). pic() arma el <picture> con el tamaño adecuado.
const FOTOS = require('./fotos.json');
const escAttr = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
let app_pic = (slug, alt, sizes, o = {}) => {
  const f = FOTOS[slug]; if (!f) return '';
  const set = (ext) => f.widths.map((w) => `/img/fotos/${slug}-${w}.${ext} ${w}w`).join(', ');
  const big = f.widths[f.widths.length - 1];
  const sz = escAttr(sizes || '100vw');
  return `<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sz}"><source type="image/webp" srcset="${set('webp')}" sizes="${sz}">` +
    `<img src="/img/fotos/${slug}-${big}.webp" data-big="${f.widths.includes(1600) ? 1600 : f.widths.includes(1200) ? 1200 : big}" alt="${escAttr(alt)}" width="${f.w}" height="${f.h}"${o.cls ? ` class="${o.cls}"` : ''}` +
    (o.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async"></picture>';
};
const app = express(); 
const port = process.env.PORT || 3000;

// Configurar EJS como motor de plantillas
app.locals.pic = (...a) => app_pic(...a);
app.locals.G = {
  llamada: 'Retrato en un carro de tapizado naranja, hablando por teléfono',
  cerca: 'Primer plano del rostro con luz cálida y cabello largo',
  sombra: 'Mirada a cámara entre sombras, chaqueta de cuero',
  grafiti: 'Retrato junto a un amigo frente a un muro de grafiti',
  'lentes-frio': 'Retrato con gafas redondas en penumbra',
  mano: 'Mano extendida hacia la cámara bajo luz roja',
  grupo: 'Amigos con gorras y capuchas en la penumbra',
  capucha: 'Silueta con capucha iluminada desde arriba',
  'lentes-rojo': 'Primer plano con gafas redondas y luz roja',
  grano: 'Rostro con gafas y textura de película antigua',
  collage: 'Doble exposición: sonrisa con gafas y una mano desenfocada',
  humo: 'Blanco y negro: perfil de un amigo y humo de cigarrillo'
};
app.set('view engine', 'ejs');
app.set('views', __dirname + '/views');

// Servir archivos estáticos como CSS, imágenes y JavaScript
app.use(express.static(__dirname + '/public', { setHeaders: (res, f) => { if (f.endsWith('.avif')) res.type('image/avif'); if (f.includes('/img/fotos/')) res.set('Cache-Control', 'public, max-age=604800'); } }));

// Ruta principal - Renderizar la página de inicio
// JSON seguro para incrustarlo en un <script type="application/json"> (evita cerrar la etiqueta)
const jsonInline = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
app.locals.jsonInline = jsonInline;
app.locals.core = core;
// Identificación del vendedor (Ley 1480, art. 50). El NIT y la dirección son datos personales: van en Vercel (LEGAL_NIT, LEGAL_ADDRESS), no en este código público.
app.locals.legal = { name: process.env.LEGAL_NAME || 'Oscar Rico', nit: process.env.LEGAL_NIT || '', address: process.env.LEGAL_ADDRESS || '' };
const noPeaks = ({ w, ...rest }) => ({ ...rest, nuevo: isNew(rest) });
app.get('/', async (req, res, next) => {
  try {
    const c = await catalog.get();
    res.render('index', { beats: c.beats.slice(0, 6).map(noPeaks), total: c.beats.length });
  } catch (e) { next(e); }
});

// Catálogo de beats (se filtra y ordena en el navegador sobre /api/beats)
app.get('/beats', async (req, res, next) => {
  try { const c = await catalog.get(); res.render('beats', { total: c.beats.length, hasPrice: c.beats.some((b) => b.price || b.priceRegular || b.priceStems), pay: PAY }); } catch (e) { next(e); }
});
app.get('/beats/:id', async (req, res, next) => {
  try {
    const c = await catalog.get();
    const b = c.beats.find((x) => x.id === req.params.id);
    if (!b) return next();                                   // cae en la plantilla 404 de abajo
    const score = (x) => x.tags.filter((t) => b.tags.includes(t)).length;
    const related = c.beats.filter((x) => x.id !== b.id).sort((x, y) => score(y) - score(x)).slice(0, 4).map(noPeaks);
    res.render('beat', { pay: PAY, beat: { ...b, nuevo: isNew(b) }, related, origin: `${String(req.get('x-forwarded-proto') || req.protocol).split(',')[0]}://${req.get('host')}` });
  } catch (e) { next(e); }
});
// API pública del catálogo: la lista va sin las ondas (pesan); cada onda se pide aparte
const apiCache = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' };
app.get('/api/beats', async (req, res) => {
  const c = await catalog.get();
  res.set(apiCache).json({ version: 1, updated: c.updated, beats: c.beats.map(noPeaks) });
});
app.get('/api/beats/:id/peaks', async (req, res) => {
  const b = await catalog.find(req.params.id);
  if (!b) return res.status(404).json({ ok: false, error: 'no_existe' });
  res.set(apiCache).json({ id: b.id, w: b.w || [] });
});

// YouList: página de la app de descargas (precios, preguntas y descarga)
// Versión, enlace y SHA256 del instalador: se leen solos del último release en GitHub (ver youlist-release.js); si falla, usa el último valor bueno o el respaldo.
const youlist = createResolver();
const WHATSAPP = '573219145165';
const PAY = { breb: '1233492048', nequi: '3219145165' };   // se muestran en la página; si quedan vacíos, la página dice que se envían por WhatsApp
const wa = (text) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

// Descargas: /descargas (lista de apps) y /descargas/youlist (la página de YouList). /youlist queda como atajo.
app.get('/descargas', async (req, res, next) => {
  try { const yl = await youlist.resolve(); res.render('descargas', { download: yl.download, version: yl.version }); } catch (e) { next(e); }
});
app.get('/youlist', (req, res) => res.redirect(301, '/descargas/youlist'));
app.get('/descargas/youlist', async (req, res, next) => {
  try { const yl = await youlist.resolve(); res.render('youlist', { download: yl.download, sha256: yl.sha256, version: yl.version, wa, pay: PAY }); } catch (e) { next(e); }
});

// Datos de la cuenta bancaria (pagos en dólares): NO están en el código, que es público. Se guardan en la variable de entorno BANK_INFO de Vercel
// (JSON con titular, documento, pais, ciudad, direccion, postal, celular, correo, banco, tipo y numero; todos opcionales salvo numero) y la página los pide solo cuando la persona pulsa «Ver datos».
app.get('/descargas/youlist/cuenta', (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  let info = null;
  try { info = JSON.parse(process.env.BANK_INFO || 'null'); } catch (e) { info = null; }
  if (!info || !info.numero) return res.json({ ok: false });
  const L = [['titular','Titular'],['documento','Documento'],['pais','País'],['ciudad','Ciudad'],['direccion','Dirección'],['postal','Código postal'],['celular','Celular'],['correo','Correo'],['banco','Banco'],['numero','Cuenta']];
  const rows = L.filter(([k]) => info[k]).map(([k, t]) => [t, k === 'banco' && info.tipo ? info.banco + ' · ' + info.tipo : String(info[k]), k === 'numero']);
  res.json({ ok: true, rows });
});

// Tasas de referencia (pesos → dólares y euros) para mostrar precios según el país. Fuente gratuita open.er-api.com; si falla se usan valores aproximados.
let fx = { at: 0, rates: { USD: 0.000288, EUR: 0.00027 }, live: false };
async function rates() {
  if (Date.now() - fx.at < 6 * 3600 * 1000) return fx;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/COP', { signal: AbortSignal.timeout(4000) });
    const d = await r.json();
    if (d && d.result === 'success' && d.rates && d.rates.USD > 0 && d.rates.EUR > 0) fx = { at: Date.now(), rates: { USD: d.rates.USD, EUR: d.rates.EUR }, live: true };
    else fx.at = Date.now() - 5.5 * 3600 * 1000;                                  // reintenta en 30 min
  } catch (e) { fx.at = Date.now() - 5.5 * 3600 * 1000; }
  return fx;
}
app.get('/api/moneda', async (req, res) => {
  const f = await rates();
  res.set('Cache-Control', 'private, max-age=3600');                              // depende del país del visitante: no se comparte en cachés públicas
  res.json({ ok: true, rates: f.rates, live: f.live, country: String(req.headers['x-vercel-ip-country'] || '').slice(0, 2).toUpperCase() });
});

// ---- Formularios (suscripción y contacto): se reenvían al servicio de Google del dueño.
// La dirección del servicio NO está en el código (el repositorio es público): se guarda en la variable de entorno FORMS_ENDPOINT de Vercel.
app.use('/api', express.json({ limit: '4kb' }));
// DEV_AUDIO_DIR: solo en desarrollo, sirve audio local en /_dev-audio (si la variable no está, la ruta no existe)
if (process.env.DEV_AUDIO_DIR) app.use('/_dev-audio', express.static(process.env.DEV_AUDIO_DIR, { fallthrough: false }));
const hits = new Map();
function limited(req) {                       // máximo 6 envíos por IP cada 10 minutos (por instancia; frena el spam simple)
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 600000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 6;
}
async function reenviar(res, payload) {
  const url = process.env.FORMS_ENDPOINT;
  if (!url) return res.status(503).json({ ok: false, error: 'no_configurado' });
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15000) });
    const d = await r.json();
    res.json({ ok: !!d.ok, status: d.status, error: d.error });
  } catch (e) {
    res.status(502).json({ ok: false, error: 'servicio' });
  }
}
app.post('/api/suscribir', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, status: 'suscrito' });          // campo trampa: solo lo llenan los robots
  if (limited(req)) return res.status(429).json({ ok: false, error: 'limite' });
  const email = String(b.email || '').trim().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || b.consent !== true) return res.status(400).json({ ok: false, error: 'datos' });
  reenviar(res, { action: 'suscribir', email, consent: true, source: String(b.source || 'web').slice(0, 30) });
});
// Oferta por un beat: mismo patrón que /api/suscribir (trampa, límite, validación, reenvío al servicio de Google).
// Sugerencias anónimas (panel «¿Algo para mejorar?»): solo tema y un texto corto; sin correo ni datos personales.
app.post('/api/sugerencia', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, status: 'sugerencia' });         // campo trampa
  if (limited(req)) return res.status(429).json({ ok: false, error: 'limite' });
  const topic = 'Otro';                                                          // ya no se pide tema: el servicio de Google acepta «Otro» sin cambios
  const message = String(b.message == null ? '' : b.message).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 401);
  if (message.length < 3 || message.length > 400) return res.status(400).json({ ok: false, error: 'datos' });
  reenviar(res, { action: 'sugerencia', topic, message, page: String(b.page || '').slice(0, 60), source: 'web' });
});
app.post('/api/oferta', async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, status: 'oferta' });             // campo trampa
  if (limited(req)) return res.status(429).json({ ok: false, error: 'limite' });
  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n + 1);
  const email = clean(b.email, 120), amount = clean(b.amount, 30), message = String(b.message == null ? '' : b.message).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim();
  const currency = ['COP', 'USD', 'EUR'].includes(b.currency) ? b.currency : '';
  const country = clean(b.country, 40), tier = b.tier === 'stems' ? 'stems' : b.tier === 'regular' ? 'regular' : '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120 || !amount || amount.length > 30 || !currency || !country || country.length > 40 || !tier || message.length > 300 || b.consent !== true) {
    return res.status(400).json({ ok: false, error: 'datos' });
  }
  let beat = null;
  try { beat = await catalog.find(String(b.beatId || '')); } catch (e) { /* sin catálogo */ }
  if (!beat) return res.status(400).json({ ok: false, error: 'beat' });
  // Título y BPM salen del catálogo del servidor, no de lo que mande el navegador
  // El país y la entrega van también dentro del mensaje: así llegan a tu correo aunque el servicio de Google aún no tenga las columnas nuevas
  const tag = '[' + (tier === 'stems' ? 'Con canales' : 'Regular') + ' · ' + country + ']';
  reenviar(res, { action: 'oferta', beatId: beat.id, beatTitle: beat.title, bpm: beat.bpm, email, amount, currency, message: (tag + (message ? ' ' + message : '')).slice(0, 300), country, tier, consent: true, source: 'web' });   // el consentimiento ya se comprobó arriba; el servicio de Google también lo exige
});
app.use('/api', (err, req, res, next) => res.status(400).json({ ok: false, error: 'datos' }));   // JSON mal formado

// Páginas legales
app.get('/privacidad', (req, res) => res.render('privacidad'));
app.get('/terminos', (req, res) => res.render('terminos'));

// Enlace corto y estable para el Linktree y las redes: /descargar/youlist -> el instalador de la versión vigente
app.get('/descargar/youlist', async (req, res) => {
  const yl = await youlist.resolve();
  res.redirect(302, yl.download);
});

// Ruta de contacto - Renderizar la página de contacto
app.get('/contact', (req, res) => {
  res.render('contact');
});

// Música: ahora vive en la portada (#musica) con el reproductor oficial de Spotify. Los enlaces viejos a /spotify van directo al perfil de Spotify.
const SPOTIFY_URL = 'https://open.spotify.com/artist/57AW2Xl73JztY2BsJAUg9o';
app.get(['/spotify', '/spotify/:id'], (req, res) => res.redirect(301, SPOTIFY_URL));

// Galería de fotos
app.get('/galeria', (req, res) => res.render('galeria'));

// La vista previa /new quedó integrada en el sitio: sus enlaces redirigen a las páginas reales.
app.get('/new', (req, res) => res.redirect(301, '/'));
app.get('/new/youlist', (req, res) => res.redirect(301, '/descargas/youlist'));
app.get('/new/contact', (req, res) => res.redirect(301, '/contact'));
app.get('/new/galeria', (req, res) => res.redirect(301, '/galeria'));

// Ruta para manejar errores 404 - Página no encontrada
app.use((req, res, next) => {
  res.status(404).render('404', {
    error: 'Error 404',
    description: 'Page not found'
  });
});

// Iniciar el servidor en el puerto especificado
app.listen(port, () => {
  console.log(`Servidor activo en el puerto: ${port}`);
});
