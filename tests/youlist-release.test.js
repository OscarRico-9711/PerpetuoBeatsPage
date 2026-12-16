// Prueba rápida de youlist-release.js con fetch falso. Ejecutar: node tests/youlist-release.test.js
const assert = require('assert');
const { createResolver, FALLBACK } = require('../youlist-release');
const SHA = 'b'.repeat(64);
const resp = (o) => ({ ok: true, status: 200, headers: { get: (k) => (o.headers || {})[k.toLowerCase()] || null }, text: async () => o.body || '' });
const good = (v = '1.3.0', sha = SHA) => async (url) => url.endsWith('/releases/latest')
  ? resp({ status: 302, headers: { location: `https://github.com/OscarRico-9711/youlist/releases/tag/v${v}` } })
  : resp({ body: `${sha.toUpperCase()} *YouList-Setup-${v}.exe\n` });
(async () => {
  let t = 0, calls = 0;
  const wrap = (f) => async (...a) => { calls++; return f(...a); };
  let impl = good();
  const r = createResolver({ fetchFn: wrap((...a) => impl(...a)), now: () => t });
  // 1. respuesta correcta
  let x = await r.resolve();
  assert.deepStrictEqual([x.version, x.sha256], ['1.3.0', SHA]);
  assert.strictEqual(x.download, 'https://github.com/OscarRico-9711/youlist/releases/download/v1.3.0/YouList-Setup-1.3.0.exe');
  // 2. caché: sin nuevas peticiones dentro de 10 min
  const c = calls; impl = good('9.9.9'); t = 5 * 60000;
  assert.strictEqual((await r.resolve()).version, '1.3.0'); assert.strictEqual(calls, c);
  // 3. tras 10 min consulta de nuevo
  t = 11 * 60000; assert.strictEqual((await r.resolve()).version, '9.9.9');
  // 4. fallo de red: conserva el último valor bueno
  impl = async () => { throw new Error('red'); }; t = 30 * 60000;
  assert.strictEqual((await r.resolve()).version, '9.9.9');
  // 5. sha inválido y 6. versión inválida: último bueno
  impl = good('2.0.0', 'zz'.repeat(32)); t = 60 * 60000;
  assert.strictEqual((await r.resolve()).version, '9.9.9');
  impl = good('2.0'); t = 90 * 60000;
  assert.strictEqual((await r.resolve()).version, '9.9.9');
  // 7. sin caché previa: respaldo
  for (const f of [async () => { throw new Error('red'); }, good('1.0.x'), good('1.4.0', 'abc')]) {
    const y = await createResolver({ fetchFn: f, now: () => 0 }).resolve();
    assert.deepStrictEqual([y.version, y.sha256], [FALLBACK.version, FALLBACK.sha256]);
  }
  // 8. respaldo = 1.2.3 con el sha conocido
  assert.strictEqual(FALLBACK.version, '1.2.3'); assert.ok(FALLBACK.sha256.startsWith('a3ede3fa'));
  console.log('OK: todas las pruebas pasaron');
})().catch((e) => { console.error(e); process.exit(1); });
