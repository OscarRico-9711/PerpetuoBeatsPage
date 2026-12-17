require('dotenv').config();
const SpotifyWebApi = require('spotify-web-api-node');
const express = require('express'); 
const { createResolver } = require('./youlist-release');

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

const spotifyApi = new SpotifyWebApi({
  clientId: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
  redirectUri: process.env.REDIRECT_URI
});

// Función para obtener y establecer el token de acceso de Spotify
async function getAccessToken() {
  try {
    const data = await spotifyApi.clientCredentialsGrant(); // Obtener el token de acceso
    spotifyApi.setAccessToken(data.body['access_token']); // Establecer el token de acceso para futuras solicitudes
    console.log('Token de acceso obtenido:', data.body['access_token']); 
  } catch (err) {
    console.log('Error al obtener el token de acceso', err);
  }
}

// OBTENER TOKEN NUEVO CADA HORA - EVITA CAIDAS
getAccessToken();
setInterval(getAccessToken, 3600 * 1000);


// Configuración para reintentar solicitudes fallidas a la API con un límite de reintentos y retraso
const MAX_RETRIES = 3; 
const RETRY_DELAY = 2000; 

async function fetchWithRetries(apiCall, retries = MAX_RETRIES) {
  try {
    return await apiCall(); // Intentar ejecutar la llamada a la API
  } catch (err) {
    if (retries === 0) throw err; // Lanzar error si se agotaron los reintentos
    console.log(`Error al obtener datos. Reintentando en ${RETRY_DELAY / 1000} segundos...`); // Mensaje de error y reintento
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY)); // Esperar antes de reintentar
    return fetchWithRetries(apiCall, retries - 1); // Reintentar la llamada a la API
  }
}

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
app.get('/', (req, res) => {
  res.render('index');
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

// ---- Formularios (suscripción y contacto): se reenvían al servicio de Google del dueño.
// La dirección del servicio NO está en el código (el repositorio es público): se guarda en la variable de entorno FORMS_ENDPOINT de Vercel.
app.use('/api', express.json({ limit: '4kb' }));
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
app.post('/api/mensaje', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, status: 'recibido' });
  if (limited(req)) return res.status(429).json({ ok: false, error: 'limite' });
  const name = String(b.name || '').trim(), phone = String(b.phone || '').trim(), message = String(b.message || '').trim();
  if (!/^[a-zA-ZÀ-ÿ\s]{3,40}$/.test(name) || !/^\d{7,14}$/.test(phone) || message.length < 1 || message.length > 500) return res.status(400).json({ ok: false, error: 'datos' });
  reenviar(res, { action: 'mensaje', name, phone, message });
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

// Atajo: /spotify lleva a la página de música
app.get('/spotify', (req, res) => res.redirect(301, '/spotify/57AW2Xl73JztY2BsJAUg9o'));

// Ruta para obtener información del artista y álbumes de Spotify
app.get('/spotify/57AW2Xl73JztY2BsJAUg9o', async (req, res) => {
  const artistId = '57AW2Xl73JztY2BsJAUg9o'; 

  try {
    // Obtener los álbumes del artista con reintentos
    const albumData = await fetchWithRetries(() => spotifyApi.getArtistAlbums(artistId, { limit: 30, market: 'US' }));
    
    // Obtener las pistas de cada álbum con reintentos
    const albumPromises = albumData.body.items.map(album => {
      return fetchWithRetries(() => spotifyApi.getAlbumTracks(album.id, { limit: 5, market: 'US' }))
        .then(trackData => trackData.body.items.map(track => ({
          name: track.name,
          artist: track.artists[0].name,
          albumArt: album.images[0] ? album.images[0].url : '',
          albumName: album.name,
          previewUrl: track.preview_url,
          trackid: track.id
        })));
    });

    const trackLists = await Promise.all(albumPromises); // Esperar a que todas las promesas se resuelvan
    const tracks = trackLists.flat(); // Combinar todas las listas de canciones en una sola lista
    res.render('spotify', { tracks }); // Renderizar la página de Spotify con los datos de las canciones
  } catch (err) {
    console.log('Algo salió mal al obtener los álbumes del artista', err); // Manejar errores al obtener los álbumes
    // Si Spotify falla (credenciales, límite de uso), la página sigue viva: muestra el botón de Spotify y un aviso en vez de un error 500
    res.render('spotify', { tracks: [] });
  }
});

// ---- Diseño nuevo (vista previa en /new): páginas aparte, no reemplazan las actuales. noindex.
app.get('/new', (req, res) => res.render('new/index'));
app.get('/new/youlist', async (req, res, next) => {
  try { const yl = await youlist.resolve(); res.render('new/youlist', { download: yl.download, sha256: yl.sha256, version: yl.version, wa, pay: PAY }); } catch (e) { next(e); }
});
app.get('/new/contact', (req, res) => res.render('new/contact'));
app.get('/new/galeria', (req, res) => res.render('new/galeria'));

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
