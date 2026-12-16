// Resuelve la última versión publicada de YouList en GitHub, sin api.github.com (límite de 60/hora por IP).
// Usa la web: /releases/latest redirige a /tag/vX.Y.Z; el SHA256 sale del archivo .sha256 del release.
const REPO = 'OscarRico-9711/youlist';
const TTL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 4000;
const FALLBACK = { version: '1.2.3', sha256: 'a3ede3fa1cbbdc2b22207a22b166814792ce826db8ff867e0feebe2a342c6a80' };

const VERSION_RE = /^\d+\.\d+\.\d+$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const downloadUrl = (v) => `https://github.com/${REPO}/releases/download/v${v}/YouList-Setup-${v}.exe`;
const withInfo = (version, sha256) => ({ version, sha256, download: downloadUrl(version) });

function createResolver({ fetchFn = fetch, now = Date.now, ttl = TTL_MS, timeout = TIMEOUT_MS, fallback = FALLBACK } = {}) {
  let good = null;        // último valor bueno: { info, at }
  let pending = null;     // consulta en curso (evita lanzar varias a la vez)

  async function query() {
    const signal = AbortSignal.timeout(timeout);   // un solo plazo de 4 s para las dos peticiones: la p�gina no espera m�s
    const r1 = await fetchFn(`https://github.com/${REPO}/releases/latest`, { redirect: 'manual', signal });
    const loc = r1.headers.get('location') || '';
    const m = loc.match(/\/tag\/v?([^/?#]+)$/);
    const version = m && decodeURIComponent(m[1]);
    if (!version || !VERSION_RE.test(version)) throw new Error('version invalida');
    const r2 = await fetchFn(`${downloadUrl(version)}.sha256`, { redirect: 'follow', signal });
    if (!r2.ok) throw new Error('sha http ' + r2.status);
    const tok = (String(await r2.text()).match(/[0-9a-fA-F]{64}/) || [''])[0].toLowerCase();
    if (!SHA_RE.test(tok)) throw new Error('sha invalido');
    return withInfo(version, tok);
  }

  async function resolve() {
    if (good && now() - good.at < ttl) return good.info;
    if (!pending) {
      pending = query()
        .then((info) => { good = { info, at: now() }; return info; })
        .catch(() => {
          // fallo: se reutiliza el último valor bueno (se reintenta en 1 min) o el respaldo
          if (good) good.at = now() - ttl + 60000;
          return good ? good.info : withInfo(fallback.version, fallback.sha256);
        })
        .finally(() => { pending = null; });
    }
    return pending;
  }
  return { resolve };
}

module.exports = { createResolver, FALLBACK, downloadUrl };
