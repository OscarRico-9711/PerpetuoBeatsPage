// Pruebas de la lógica pura del catálogo (filtros, orden, portada, enlaces, escape). Ejecutar: node tests/beats-core.test.js
const assert = require('assert');
const C = require('../public/assets/beats-core');
const { normalize, isNew } = require('../catalog');
const NOW = Date.parse('2026-12-17T12:00:00Z');
const B = (o) => Object.assign({ id: 'x', title: 'X', bpm: 90, key: 'A minor', tags: [], added: '2026-01-01' }, o);
const beats = [
  B({ id: 'a', title: 'Villain', bpm: 79, tags: ['boom bap', 'oscuro'], added: '2026-12-10' }),
  B({ id: 'b', title: 'Óscar & Co', bpm: 80, key: 'C minor', tags: ['trap'], added: '2026-12-01' }),
  B({ id: 'c', title: 'Neblina', bpm: 90, key: null, tags: ['lo-fi'], added: '2026-11-17' }),
  B({ id: 'd', title: 'Eclipse', bpm: 109, tags: ['trap', 'oscuro'], added: '2026-11-16' }),
  B({ id: 'e', title: 'Zeta', bpm: 110, tags: [], added: null }),
  B({ id: 'f', title: 'Sin bpm', bpm: null, tags: ['trap'], added: '2025-01-01' })
];
const S = (o) => Object.assign(C.defaultState(), o);
const ids = (s, favs) => C.filterBeats(beats, S(s), favs || [], NOW).map((b) => b.id).join('');

// rangos de BPM: [min, max)
assert.strictEqual(ids({ bpm: 'lt80' }), 'a');
assert.strictEqual(ids({ bpm: '80-90' }), 'b');
assert.strictEqual(ids({ bpm: '90-100' }), 'c');
assert.strictEqual(ids({ bpm: '100-110' }), 'd');
assert.strictEqual(ids({ bpm: '110+' }), 'e');
// "Nuevos": ≤ 30 días (17 dic - 17 nov = 30 días exactos → sí; 16 nov = 31 → no)
assert.strictEqual(ids({ nw: true }), 'abc');
assert.strictEqual(isNew({ added: '2026-11-16' }, NOW), false);
assert.strictEqual(isNew({ added: null }, NOW), false);
assert.strictEqual(isNew({ added: 'basura' }, NOW), false);
assert.strictEqual(require('../catalog').isNew({ added: '2026-11-17' }, NOW), true);
// búsqueda: nombre o etiqueta, sin tildes ni mayúsculas, todas las palabras
assert.strictEqual(ids({ q: 'oscar' }), 'b');
assert.strictEqual(ids({ q: 'ÓSCURO' }), 'ad');
assert.strictEqual(ids({ q: 'boom villain' }), 'a');
assert.strictEqual(ids({ q: 'nada' }), '');
// tono, etiquetas (cualquiera), favoritos
assert.strictEqual(ids({ key: 'C minor' }), 'b');
assert.deepStrictEqual(ids({ tags: ['trap'] }).split('').sort(), ['b', 'd', 'f']);
assert.deepStrictEqual(ids({ tags: ['trap', 'lo-fi'] }).split('').sort(), ['b', 'c', 'd', 'f']);
assert.strictEqual(ids({ fav: true }, ['c']), 'c');
assert.strictEqual(ids({ fav: true }, []), '');
// orden
const ord = (sort) => C.filterBeats(beats, S({ sort }), [], NOW).map((b) => b.id).join('');
assert.strictEqual(ord('recent'), 'abcdfe');             // más reciente primero; sin fecha al final

assert.strictEqual(ord('bpm-asc'), 'abcdef');           // sin BPM al final
assert.strictEqual(ord('bpm-desc'), 'edcba' + 'f');
assert.deepStrictEqual(C.sortBeats(beats, 'name').map((b) => b.title), ['Eclipse', 'Neblina', 'Óscar & Co', 'Sin bpm', 'Villain', 'Zeta']);
// querystring ida y vuelta
const st = S({ q: 'a b', bpm: '90-100', key: 'A minor', tags: ['trap', 'lo-fi'], nw: true, fav: true, sort: 'bpm-desc' });
assert.deepStrictEqual(C.fromQuery(C.toQuery(st)), st);
assert.deepStrictEqual(C.fromQuery('?bpm=malo&orden=x&tag=,,'), C.defaultState());
assert.deepStrictEqual(C.fromQuery('?q=%E0%A4%A'), C.defaultState());            // % mal formado no rompe
assert.strictEqual(C.toQuery(C.defaultState()), '');
// escape de HTML
assert.strictEqual(C.esc('<b>"x" & \'y\'</b>'), '&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
assert.strictEqual(C.esc(null), '');
// portada: determinista y dentro de la paleta
assert.deepStrictEqual(C.tileColor('villain-92'), C.tileColor('villain-92'));
assert.ok(C.tileColor('abc').s < 40);
assert.strictEqual(C.initials('Villain'), 'VI');
assert.strictEqual(C.initials('Rey Sin Trono'), 'RS');
assert.strictEqual(C.initials('Óscar & Co'), 'ÓC');
assert.strictEqual(C.initials('!!!'), '·');
// enlaces
const bt = { title: 'Villain & Co', bpm: 92 };
assert.strictEqual(C.inquiryText(bt), 'Hola, me interesa el beat «Villain & Co» (92 bpm). ¿Está disponible?');
assert.ok(C.waUrl(C.inquiryText(bt)).startsWith('https://api.whatsapp.com/send?phone=573219145165&text=Hola%2C%20me%20interesa%20el%20beat%20%C2%ABVillain%20%26%20Co%C2%BB'));
assert.ok(C.mailUrl(bt).startsWith('mailto:perpetuobeats@gmail.com?subject=Beat%20Villain%20%26%20Co&body='));
assert.notStrictEqual(C.exclusiveText(bt), C.inquiryText(bt));
assert.strictEqual(C.priceNum({ price: 'desde COP 80.000' }), 80000); assert.strictEqual(C.priceNum({ price: '$24,99' }), 24.99); assert.strictEqual(C.priceNum({ price: 'Consultar' }), null); assert.strictEqual(C.priceNum({}), null);
assert.deepStrictEqual(C.sortBeats([{ title: 'a', price: 'Consultar' }, { title: 'b', price: 'COP 150.000' }, { title: 'c', price: 'COP 80.000' }], 'price-asc').map((x) => x.title), ['c', 'b', 'a']);
assert.deepStrictEqual(C.sortBeats([{ title: 'a', price: 'Consultar' }, { title: 'b', price: 'COP 150.000' }, { title: 'c', price: 'COP 80.000' }], 'price-desc').map((x) => x.title), ['b', 'c', 'a']);
assert.strictEqual(C.inquiryText({ title: 'X', bpm: 90, price: 'desde COP 80.000' }), 'Hola, me interesa el beat «X» (90 bpm). Precio publicado: desde COP 80.000. ¿Está disponible?');
assert.strictEqual(C.inquiryText({ title: 'X', price: 'Consultar' }), 'Hola, me interesa el beat «X». ¿Está disponible?');
assert.strictEqual(C.fmtTime(75.9), '1:15'); assert.strictEqual(C.fmtTime(NaN), '0:00');
// validación de la oferta
const ok = { email: 'a@b.co', amount: '150.000', currency: 'COP', message: '', consent: true, tier: 'regular', country: 'Colombia' };
assert.strictEqual(C.validateOffer(ok), null);
assert.strictEqual(C.validateOffer({ ...ok, email: 'malo' }).field, 'email');
assert.strictEqual(C.validateOffer({ ...ok, amount: ' ' }).field, 'amount');
assert.strictEqual(C.validateOffer({ ...ok, amount: '1'.repeat(31) }).field, 'amount');
assert.strictEqual(C.validateOffer({ ...ok, currency: 'EUR' }), null);                 // euros también valen
assert.strictEqual(C.validateOffer({ ...ok, currency: 'GBP' }).field, 'currency');
assert.strictEqual(C.validateOffer({ ...ok, country: '' }).field, 'country');          // el país es obligatorio
assert.strictEqual(C.validateOffer({ ...ok, country: ' '.repeat(3) }).field, 'country');
assert.strictEqual(C.validateOffer({ ...ok, country: 'x'.repeat(41) }).field, 'country');
assert.strictEqual(C.validateOffer({ ...ok, tier: 'otro' }).field, 'tier');
assert.strictEqual(C.validateOffer({ ...ok, tier: 'stems' }), null);
assert.strictEqual(C.validateOffer({ ...ok, message: 'x'.repeat(301) }).field, 'message');
assert.strictEqual(C.validateOffer({ ...ok, consent: false }).field, 'consent');

// validación del catálogo (servidor)
const raw = { base: 'https://cdn.ejemplo.com/', beats: [
  { id: 'ok-1', title: '  Bueno  ', bpm: '92', key: null, tags: ['A', 'a', 'x'.repeat(40)], added: '2026-12-17T10:00:00Z', audio: 'previews/ok-1.mp3', w: [0, 50, 500, 'z'], price: 'desde COP 80.000', hidden: false },
  { id: 'sin audio', title: 'No', audio: 'a.mp3' }, { id: 'ok2', title: '', audio: 'a.mp3' }, { id: 'ok3', title: 'T' },
  { id: 'esc', title: '<img src=x onerror=1>', audio: '../secreto.mp3' }, { id: 'esc2', title: 'Ruta rara', audio: 'https://malo.com/a.mp3' },
  { id: 'oculto', title: 'Oculto', audio: 'a.mp3', hidden: true }, { id: 'ok-1', title: 'Duplicado', audio: 'a.mp3' }, null, 5,
  { id: 'largo', title: 'T'.repeat(200), audio: 'a b/ñ.mp3', bpm: 9999, store: 'javascript:alert(1)' }
] };
const n = normalize(raw);
assert.deepStrictEqual(n.beats.map((b) => b.id).sort(), ['largo', 'ok-1']);
const g = n.beats.find((b) => b.id === 'ok-1');
assert.strictEqual(g.title, 'Bueno'); assert.strictEqual(g.bpm, 92); assert.deepStrictEqual(g.tags, ['a', 'x'.repeat(24)]);
assert.strictEqual(g.src, 'https://cdn.ejemplo.com/previews/ok-1.mp3'); assert.deepStrictEqual(g.w, [0, 50, 100, 0]); assert.strictEqual(g.added, '2026-12-17');
const l = n.beats.find((b) => b.id === 'largo');
assert.strictEqual(l.title.length, 80); assert.strictEqual(l.bpm, null); assert.strictEqual(l.src, 'https://cdn.ejemplo.com/a%20b/%C3%B1.mp3');
assert.strictEqual(normalize({ beats: 'no' }), null); assert.strictEqual(normalize(null), null);
assert.strictEqual(normalize({ beats: [{ id: 'a', title: 'A', audio: 'a.mp3' }] }).beats.length, 0);   // sin base ni store: no se puede reproducir
console.log('beats-core: todo bien');

// precios por tipo de entrega, países y monedas
const rt = { USD: 0.000288, EUR: 0.00027 };
const bp = { priceRegular: 80000, priceStems: 150000 };
assert.deepStrictEqual(C.tierPrices(bp), { regular: 80000, stems: 150000 });
assert.deepStrictEqual(C.tierPrices({ priceRegular: 0, priceStems: 'x' }), { regular: null, stems: null });
assert.strictEqual(C.fromPrice(bp), 80000); assert.strictEqual(C.fromPrice({ priceStems: 150000 }), 150000); assert.strictEqual(C.fromPrice({}), null);
assert.strictEqual(C.priceNum(bp), 80000); assert.strictEqual(C.priceNum({ price: 'desde COP 80.000' }), 80000);   // los beats antiguos siguen valiendo
assert.strictEqual(C.priceLabel(bp, 'COP'), 'Desde COP 80.000');
assert.strictEqual(C.priceLabel({ priceRegular: 80000 }, 'COP'), 'COP 80.000');
assert.strictEqual(C.priceLabel({ priceRegular: 80000, priceStems: 80000 }, 'COP'), 'COP 80.000');                 // iguales: sin «Desde»
assert.strictEqual(C.priceLabel(bp, 'USD', rt), 'Desde ≈ US$ 23');
assert.strictEqual(C.priceLabel({ priceRegular: 80000 }, 'EUR', rt), '≈ € 22');
assert.strictEqual(C.priceLabel(bp, 'USD', null), 'Desde COP 80.000');                                              // sin tasas se ve en pesos
assert.strictEqual(C.priceLabel({ price: 'Consultar' }, 'USD', rt), 'Consultar'); assert.strictEqual(C.priceLabel({}, 'COP'), null);
assert.strictEqual(C.roundTo(19.9, 'USD'), 20); assert.strictEqual(C.roundTo(212, 'USD'), 210); assert.strictEqual(C.roundTo(84300, 'COP'), 84000);
assert.strictEqual(C.currencyFor('Colombia'), 'COP'); assert.strictEqual(C.currencyFor('  colombia '), 'COP'); assert.strictEqual(C.currencyFor('España'), 'EUR'); assert.strictEqual(C.currencyFor('Alemania'), 'EUR');
assert.strictEqual(C.currencyFor('México'), 'USD'); assert.strictEqual(C.currencyFor('Japón'), 'USD'); assert.strictEqual(C.currencyFor(''), 'COP');
assert.strictEqual(C.countryFromIso('co'), 'Colombia'); assert.strictEqual(C.countryFromIso('ES'), 'España'); assert.strictEqual(C.countryFromIso('ZZ'), '');
const tq = C.inquiryText({ title: 'X', bpm: 90 }, { tier: 'stems', country: 'Chile', priceText: '≈ US$ 43' });
assert.ok(tq.includes('Con canales') && tq.includes('mezcla a -6 dB') && tq.includes('Precio de referencia: ≈ US$ 43') && tq.includes('desde Chile'));
assert.ok(C.inquiryText({ title: 'X' }, { tier: 'regular', country: 'Colombia' }).includes('MP3 o WAV'));
console.log('ok: precios por tipo y país');
