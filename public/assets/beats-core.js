// Funciones puras del catálogo (sin DOM): filtros, orden, portada automática, enlaces de contacto, escape de HTML.
// Se cargan en el navegador (window.BeatsCore) y se prueban con node (tests/beats-core.test.js).
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.BeatsCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var WA_PHONE = '573219145165', MAIL = 'perpetuobeats@gmail.com', NEW_DAYS = 30;

    // Rangos de BPM: [mín, máx). "110+" no tiene tope.
    var BPM_RANGES = [
        { id: 'lt80', label: '< 80', min: 0, max: 80 },
        { id: '80-90', label: '80–90', min: 80, max: 90 },
        { id: '90-100', label: '90–100', min: 90, max: 100 },
        { id: '100-110', label: '100–110', min: 100, max: 110 },
        { id: '110+', label: '110+', min: 110, max: Infinity }
    ];
    var SORTS = [['recent', 'Más recientes'], ['name', 'Nombre A–Z'], ['price-asc', 'Precio: menor a mayor'], ['price-desc', 'Precio: mayor a menor'], ['bpm-asc', 'BPM ↑'], ['bpm-desc', 'BPM ↓']];
    // ---- Tipos de entrega, países y monedas. Los precios se guardan en pesos (COP); en dólares y euros son valores de referencia calculados con la tasa del día.
    var TIERS = {
        regular: { label: 'Regular', sub: 'MP3 o WAV · mezcla estéreo · sin límite de duración' },
        stems: { label: 'Con canales', sub: 'Todas las pistas separadas, listas para mezclar · mezcla a -6 dB' }
    };
    var COUNTRIES = [['Colombia', 'COP'], ['México', 'USD'], ['Estados Unidos', 'USD'], ['España', 'EUR'], ['Argentina', 'USD'], ['Chile', 'USD'], ['Perú', 'USD'], ['Ecuador', 'USD'], ['Venezuela', 'USD']];
    var ISO = { CO: 'Colombia', MX: 'México', US: 'Estados Unidos', ES: 'España', AR: 'Argentina', CL: 'Chile', PE: 'Perú', EC: 'Ecuador', VE: 'Venezuela' };
    var EURO_ISO = 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ');
    var EURO_NAMES = ['espana', 'alemania', 'francia', 'italia', 'portugal', 'paises bajos', 'holanda', 'belgica', 'austria', 'irlanda', 'finlandia', 'grecia', 'croacia', 'eslovenia', 'eslovaquia', 'estonia', 'letonia', 'lituania', 'luxemburgo', 'malta', 'chipre', 'germany', 'france', 'italy', 'spain', 'netherlands', 'belgium', 'ireland'];
    // Moneda con la que se muestran los precios según el país (nombre escrito o código de 2 letras)
    function currencyFor(country) {
        var t = norm(country);
        if (!t) return 'COP';
        if (t === 'colombia' || t === 'co') return 'COP';
        if (EURO_NAMES.indexOf(t) >= 0 || (t.length === 2 && EURO_ISO.indexOf(t.toUpperCase()) >= 0)) return 'EUR';
        return 'USD';
    }
    function countryFromIso(iso) { iso = String(iso || '').toUpperCase(); return ISO[iso] || ''; }
    function copAmount(v) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) && n > 0 ? Math.round(n) : null; }
    // { regular, stems } en COP (o null). Los beats antiguos con un solo precio en texto no tienen estos números.
    function tierPrices(b) { return { regular: copAmount(b && b.priceRegular), stems: copAmount(b && b.priceStems) }; }
    function fromPrice(b) { var t = tierPrices(b), v = [t.regular, t.stems].filter(function (x) { return x !== null; }); return v.length ? Math.min.apply(null, v) : null; }
    function hasTierPrices(b) { return fromPrice(b) !== null; }
    // Redondeo «bonito»: pesos a miles, dólares/euros a 1 (o a 5 desde 50)
    function roundTo(n, cur) { if (cur === 'COP') return Math.round(n / 1000) * 1000; return n < 50 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5; }
    function convert(cop, cur, rates) {
        if (cop === null || cop === undefined) return null;
        if (cur === 'COP' || !rates || !rates[cur]) return { n: cop, cur: 'COP', approx: false };
        return { n: roundTo(cop * rates[cur], cur), cur: cur, approx: true };
    }
    function fmtNum(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
    function fmtMoney(m) {
        if (!m) return '';
        var sym = m.cur === 'COP' ? 'COP ' : m.cur === 'EUR' ? '€ ' : 'US$ ';
        return (m.approx ? '≈ ' : '') + sym + (m.cur === 'COP' ? fmtNum(m.n) : String(m.n));
    }
    // Texto de precio de un beat para la lista: «Desde ≈ US$ 20», «COP 80.000», o el texto antiguo; null si no hay nada
    function priceLabel(b, cur, rates) {
        var t = tierPrices(b);
        if (hasTierPrices(b)) {
            var both = t.regular !== null && t.stems !== null && t.regular !== t.stems;
            return (both ? 'Desde ' : '') + fmtMoney(convert(fromPrice(b), cur, rates));
        }
        return b && b.price ? b.price : null;
    }
    function tierLabel(t) { return (TIERS[t] || TIERS.regular).label; }

    // Número del precio escrito a mano: «desde COP 80.000» → 80000; «$24,99» → 24.99; sin número → null
    function priceNum(b) {
        var fp = fromPrice(b); if (fp !== null) return fp;
        var m = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/.exec(String((b && b.price) || '')); if (!m) return null;
        var t = m[0]; t = /^\d{1,3}(\.\d{3})+/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.');
        var n = parseFloat(t); return isFinite(n) ? n : null;
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
    }
    // Minúsculas y sin tildes, para buscar "oscuro" == "Óscuro".
    function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }

    function isNew(beat, now) {
        if (!beat || !beat.added) return false;
        var t = Date.parse(beat.added + 'T00:00:00Z');
        if (isNaN(t)) return false;
        var n = now === undefined ? Date.now() : now;
        return (Math.floor(n / 86400000) * 86400000 - t) / 86400000 <= NEW_DAYS;      // por días de calendario (UTC)
    }

    function inBpmRange(bpm, id) {
        if (!id) return true;
        var r = BPM_RANGES.filter(function (x) { return x.id === id; })[0];
        if (!r) return true;
        if (typeof bpm !== 'number') return false;
        return bpm >= r.min && bpm < r.max;
    }

    function defaultState() { return { q: '', bpm: '', key: '', tags: [], nw: false, fav: false, sort: 'recent' }; }
    function isDefault(s) { return !s.q && !s.bpm && !s.key && !s.tags.length && !s.nw && !s.fav && s.sort === 'recent'; }

    // Búsqueda: todas las palabras deben aparecer en el nombre o en alguna etiqueta. Etiquetas elegidas: basta con una (cualquiera).
    function matches(b, s, favs, now) {
        if (s.q) {
            var hay = norm(b.title + ' ' + (b.tags || []).join(' '));
            var words = norm(s.q).split(/\s+/).filter(Boolean);
            for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
        }
        if (!inBpmRange(b.bpm, s.bpm)) return false;
        if (s.key && b.key !== s.key) return false;
        if (s.tags.length && !s.tags.some(function (t) { return (b.tags || []).indexOf(t) >= 0; })) return false;
        if (s.nw && !isNew(b, now)) return false;
        if (s.fav && !(favs && favs.indexOf(b.id) >= 0)) return false;
        return true;
    }
    function sortBeats(list, sort) {
        var byName = function (a, b) { return a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }); };
        var recent = function (a, b) { return (b.added || '').localeCompare(a.added || '') || byName(a, b); };
        var bpmKey = function (x, dir) { return typeof x.bpm === 'number' ? x.bpm : (dir > 0 ? Infinity : -Infinity); };   // sin BPM, al final
        var out = list.slice();
        var pk = function (x, dir) { var n = priceNum(x); return n === null ? (dir > 0 ? Infinity : -Infinity) : n; };    // sin precio, al final
        out.sort(sort === 'name' ? byName
            : sort === 'price-asc' ? function (a, b) { return (pk(a, 1) - pk(b, 1)) || recent(a, b); }
            : sort === 'price-desc' ? function (a, b) { return (pk(b, -1) - pk(a, -1)) || recent(a, b); }
            : sort === 'bpm-asc' ? function (a, b) { return (bpmKey(a, 1) - bpmKey(b, 1)) || recent(a, b); }
            : sort === 'bpm-desc' ? function (a, b) { return (bpmKey(b, -1) - bpmKey(a, -1)) || recent(a, b); }
            : recent);
        return out;
    }
    function filterBeats(beats, s, favs, now) {
        return sortBeats(beats.filter(function (b) { return matches(b, s, favs, now); }), s.sort);
    }

    function countBy(beats, pick) {
        var m = {};
        beats.forEach(function (b) { pick(b).forEach(function (x) { m[x] = (m[x] || 0) + 1; }); });
        return Object.keys(m).sort(function (a, b) { return m[b] - m[a] || a.localeCompare(b, 'es'); }).map(function (k) { return { v: k, n: m[k] }; });
    }
    function allTags(beats) { return countBy(beats, function (b) { return b.tags || []; }); }
    function allKeys(beats) {
        return countBy(beats, function (b) { return b.key ? [b.key] : []; }).sort(function (a, b) { return a.v.localeCompare(b.v, 'es'); });
    }

    // Estado <-> querystring (para compartir filtros)
    function toQuery(s) {
        var p = [];
        function add(k, v) { p.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); }
        if (s.q) add('q', s.q);
        if (s.bpm) add('bpm', s.bpm);
        if (s.key) add('tono', s.key);
        if (s.tags.length) add('tag', s.tags.join(','));
        if (s.nw) add('nuevos', '1');
        if (s.fav) add('fav', '1');
        if (s.sort !== 'recent') add('orden', s.sort);
        return p.join('&');
    }
    function fromQuery(qs) {
        var s = defaultState(), g = {};
        String(qs || '').replace(/^\?/, '').split('&').forEach(function (kv) {
            if (!kv) return;
            var i = kv.indexOf('='), k, v;
            try { k = decodeURIComponent(kv.slice(0, i < 0 ? undefined : i).replace(/\+/g, ' ')); v = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) { return; }
            g[k] = v;
        });
        s.q = (g.q || '').slice(0, 60);
        if (BPM_RANGES.some(function (r) { return r.id === g.bpm; })) s.bpm = g.bpm;
        s.key = (g.tono || '').slice(0, 20);
        s.tags = (g.tag || '').split(',').map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean).slice(0, 8);
        s.nw = g.nuevos === '1';
        s.fav = g.fav === '1';
        if (SORTS.some(function (x) { return x[0] === g.orden; })) s.sort = g.orden;
        return s;
    }

    // Portada automática: tono (hue) a partir de un hash del id, sobre una paleta vino/ceniza de croma bajo.
    var PALETTE = [[352, 26], [0, 22], [8, 24], [340, 18], [18, 20], [330, 14], [250, 9], [220, 8], [12, 12], [358, 30]];
    function hash(str) {
        var h = 2166136261;
        for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
        return h >>> 0;
    }
    function tileColor(id) { var p = PALETTE[hash(String(id)) % PALETTE.length]; return { h: p[0], s: p[1] }; }
    function initials(title) {
        var w = String(title || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
        if (!w.length) return '·';
        var chars = w.length === 1 ? Array.from(w[0]).slice(0, 2) : [Array.from(w[0])[0], Array.from(w[1])[0]];
        return chars.join('').toUpperCase();
    }

    // Enlaces de contacto
    function waUrl(text) { return 'https://api.whatsapp.com/send?phone=' + WA_PHONE + '&text=' + encodeURIComponent(text); }
    function bpmText(b) { return typeof b.bpm === 'number' ? ' (' + b.bpm + ' bpm)' : ''; }
    function priceText(b) { return b.price && /\d/.test(b.price) ? ' Precio publicado: ' + b.price + '.' : ''; }
    // o = { tier, country, priceText } (opcional): con él el mensaje dice qué entrega quiere y desde qué país escribe
    function inquiryText(b, o) {
        o = o || {};
        var pre = o.priceText ? ' Precio de referencia: ' + o.priceText + '.' : (o.tier ? '' : priceText(b));
        var ent = o.tier ? ' Entrega: ' + tierLabel(o.tier) + (o.tier === 'stems' ? ' (pistas separadas, mezcla a -6 dB)' : ' (MP3 o WAV)') + '.' : '';
        var pais = o.country ? ' Te escribo desde ' + o.country + '.' : '';
        return 'Hola, me interesa el beat «' + b.title + '»' + bpmText(b) + '.' + ent + pre + pais + ' ¿Está disponible?';
    }
    function exclusiveText(b) { return 'Hola, me interesa tener en exclusiva el beat «' + b.title + '»' + bpmText(b) + '. ¿Cómo sería?'; }
    function mailUrl(b) {
        return 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Beat ' + b.title) + '&body=' + encodeURIComponent('Hola, me interesa el beat «' + b.title + '»' + bpmText(b) + '. ¿Está disponible?');
    }

    function fmtTime(sec) {
        if (!isFinite(sec) || sec < 0) sec = 0;
        sec = Math.floor(sec);
        return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
    }
    function meta(b) { return [typeof b.bpm === 'number' ? b.bpm + ' BPM' : '', b.key || ''].filter(Boolean).join(' · '); }

    // Validación del formulario de oferta (la misma regla que aplica el servidor)
    var MAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
    function validateOffer(o) {
        var email = String(o.email || '').trim(), amount = String(o.amount || '').trim(), message = String(o.message || '').trim();
        if (!MAIL_RE.test(email) || email.length > 120) return { field: 'email', msg: 'Escribe un correo válido, por ejemplo nombre@correo.com.' };
        if (!amount) return { field: 'amount', msg: 'Escribe el monto que ofreces.' };
        if (amount.length > 30) return { field: 'amount', msg: 'El monto es muy largo (máximo 30 caracteres).' };
        if (o.currency !== 'COP' && o.currency !== 'USD' && o.currency !== 'EUR') return { field: 'currency', msg: 'Elige la moneda.' };
        if (o.tier !== undefined && o.tier !== 'regular' && o.tier !== 'stems') return { field: 'tier', msg: 'Elige qué entrega quieres: regular o con canales.' };
        var country = String(o.country == null ? '' : o.country).trim();
        if (!country) return { field: 'country', msg: 'Elige el país desde el que escribes.' };
        if (country.length > 40) return { field: 'country', msg: 'El nombre del país es muy largo.' };
        if (message.length > 300) return { field: 'message', msg: 'El mensaje pasa de 300 caracteres.' };
        if (o.consent !== true) return { field: 'consent', msg: 'Marca la casilla para aceptar el tratamiento de tus datos.' };
        return null;
    }

    return {
        BPM_RANGES: BPM_RANGES, SORTS: SORTS, priceNum: priceNum, NEW_DAYS: NEW_DAYS,
        esc: esc, norm: norm, isNew: isNew, inBpmRange: inBpmRange, defaultState: defaultState, isDefault: isDefault,
        matches: matches, sortBeats: sortBeats, filterBeats: filterBeats, allTags: allTags, allKeys: allKeys,
        toQuery: toQuery, fromQuery: fromQuery, hash: hash, tileColor: tileColor, initials: initials,
        TIERS: TIERS, COUNTRIES: COUNTRIES, currencyFor: currencyFor, countryFromIso: countryFromIso, tierPrices: tierPrices, fromPrice: fromPrice, hasTierPrices: hasTierPrices,
        convert: convert, fmtMoney: fmtMoney, priceLabel: priceLabel, tierLabel: tierLabel, roundTo: roundTo,
        waUrl: waUrl, inquiryText: inquiryText, exclusiveText: exclusiveText, mailUrl: mailUrl, fmtTime: fmtTime, meta: meta, validateOffer: validateOffer
    };
});
