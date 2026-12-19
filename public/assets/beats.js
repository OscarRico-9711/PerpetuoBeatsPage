// Catálogo de beats: lista/cuadrícula, filtros, reproductor fijo, favoritos, menú ⋮ y oferta. JS plano, sin librerías.
// La lógica pura (filtros, orden, portada, enlaces) está en beats-core.js.
(function () {
    'use strict';
    var C = window.BeatsCore;
    var dataEl = document.getElementById('pb-data');
    if (!C || !dataEl) return;
    var DATA = {};
    try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }

    var $ = function (id) { return document.getElementById(id); };
    var esc = C.esc;
    var PAGE = 24, ACC = '#c24848', BASE = 'rgba(240,248,255,.30)';
    var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    var PLAYSVG = '<svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    var DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';

    // ---------- almacenamiento (puede fallar en navegación privada: todo va en try/catch) ----------
    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
    function loadFavs() {
        try { var a = JSON.parse(lsGet('pb_favs') || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }).slice(0, 500) : []; } catch (e) { return []; }
    }
    var favs = loadFavs();

    // ---------- datos ----------
    var byId = {};          // todos los beats conocidos
    function remember(list) { list.forEach(function (b) { byId[b.id] = b; }); }
    var peaks = {};         // id -> array | 'cargando' | 'error'

    var live = $('pl-live');
    function say(t) { if (live) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); } }

    // ---------- piezas de HTML ----------
    var WAI = '<svg class="wa-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3zm4.7 12.6c-.2.6-1.2 1.1-1.7 1.2-.4.1-1 .1-3.2-.8-2.7-1.2-4.4-3.9-4.5-4.1-.1-.2-1.1-1.4-1.1-2.7s.7-1.9.9-2.2c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.7 1.2 1.5 1.9 1 .9 1.900 1.200 2.200 1.300.3.1.4.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.900.9c.3.1.5.2.5.3.1.1.1.6-.1 1.200z"/></svg>';
    function tileHTML(b, cls) {
        if (b.cover) return '<div class="tile ' + cls + ' tile-img"><img src="' + esc(b.cover) + '" alt="" loading="lazy" decoding="async"></div>';
        var t = C.tileColor(b.id);
        return '<div class="tile ' + cls + '" style="--h:' + t.h + ';--s:' + t.s + '%" aria-hidden="true"><span>' + esc(C.initials(b.title)) + '</span></div>';
    }
    // ---------- precios según el país (se guardan en pesos; en dólares y euros son de referencia) ----------
    var FX = { rates: null, geo: '' };
    function savedCountry() { return lsGet('pb_country') || ''; }
    function viewCountry() { return savedCountry() || C.countryFromIso(FX.geo) || ''; }
    function viewCur() { return C.currencyFor(viewCountry()); }
    function priceLabel(b) { return C.priceLabel(b, viewCur(), FX.rates); }
    function priceSpan(b) {
        var l = priceLabel(b);
        return l ? '<span class="b-price" data-pid="' + esc(b.id) + '">' + esc(l) + '</span>' : '<span class="b-noprice">Precio por confirmar</span>';
    }
    function tierLines(b, cur) {      // «Regular ≈ US$ 20 · Con canales ≈ US$ 38»
        var t = C.tierPrices(b), out = [];
        if (t.regular !== null) out.push('Regular ' + C.fmtMoney(C.convert(t.regular, cur, FX.rates)));
        if (t.stems !== null) out.push('Con canales ' + C.fmtMoney(C.convert(t.stems, cur, FX.rates)));
        return out.join(' · ');
    }
    function refreshPrices() {
        [].forEach.call(document.querySelectorAll('.b-price[data-pid]'), function (n) { var b = byId[n.dataset.pid]; if (b) { var l = priceLabel(b); if (l) n.textContent = l; } });
        [].forEach.call(document.querySelectorAll('[data-bp-price]'), function (n) { var b = byId[n.dataset.bpPrice]; if (b && C.hasTierPrices(b)) n.textContent = tierLines(b, viewCur()); });
    }
    fetch('/api/moneda', { headers: { Accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && d.ok && d.rates) { FX.rates = d.rates; FX.geo = d.country || ''; refreshPrices(); }
    }).catch(function () { /* sin tasas: se ven los precios en pesos */ });

    function rowHTML(b) {
        var id = esc(b.id), ti = esc(b.title), m = C.meta(b);
        var tags = (b.tags || []).slice(0, 4).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
        return '<li class="beat' + (b.cover ? '' : ' no-art') + '" data-id="' + id + '">' +
            '<div class="b-art">' +
            '<button type="button" class="ib ib-play b-play" data-act="play" data-id="' + id + '" aria-label="Reproducir ' + ti + '" aria-pressed="false">' + PLAYSVG + '</button>' +
            (b.cover ? '<a class="b-tile" href="/beats/' + encodeURIComponent(b.id) + '" tabindex="-1" aria-hidden="true">' + tileHTML(b, 'tile-m') + '</a>' : '') +
            '</div>' +
            '<div class="b-main"><div class="b-line"><a class="b-title" href="/beats/' + encodeURIComponent(b.id) + '">' + ti + '</a>' + (C.isNew(b) ? '<span class="b-new">Nuevo</span>' : '') + '</div>' +
            '<div class="b-meta">' + esc(m) + (m ? ' · ' : '') + priceSpan(b) + '</div></div>' +
            '<ul class="b-tags" aria-label="Etiquetas">' + tags + '</ul>' +
            '<button type="button" class="ib ib-fav b-fav" data-act="fav" data-id="' + id + '" aria-label="Favorito: ' + ti + '" aria-pressed="false">' + HEART + '</button>' +
            '<div class="b-acts">' +
            '<a class="btn btn-sm b-ask" data-act="ask" data-id="' + id + '" href="' + esc(C.waUrl(C.inquiryText(b))) + '" target="_blank" rel="noopener">' + WAI + ' Consultar<span class="sr-only"> por ' + ti + ' por WhatsApp (pestaña nueva)</span></a>' +
            '<button type="button" class="btn btn-ghost btn-sm b-offer" data-act="offer" data-id="' + id + '">Hacer oferta<span class="sr-only"> por ' + ti + '</span></button>' +
            '<button type="button" class="ib b-menu" data-act="menu" data-id="' + id + '" aria-label="Más opciones de ' + ti + '" aria-haspopup="menu" aria-expanded="false">' + DOTS + '</button>' +
            '</div></li>';
    }

    // ---------- onda (canvas) ----------
    function drawWave(cv, w, ratio) {
        var dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
        if (!W || !H) return;
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        var bw = H > 40 ? 3 : 2, gap = H > 40 ? 2 : 2, n = Math.max(8, Math.floor((W + gap) / (bw + gap)));
        var len = w && w.length ? w.length : 0;
        for (var i = 0; i < n; i++) {
            var v = 12;
            if (len) {
                var a = Math.floor(i * len / n), z = Math.max(a + 1, Math.floor((i + 1) * len / n)), mx = 0;
                for (var k = a; k < z && k < len; k++) if (w[k] > mx) mx = w[k];
                v = mx;
            }
            var h = Math.max(2, v / 100 * H), x = i * (bw + gap);
            g.fillStyle = (i + .5) / n <= ratio ? ACC : BASE;
            g.fillRect(x, (H - h) / 2, bw, h);
        }
    }
    function peaksOf(id) { var p = peaks[id]; if (!p && byId[id] && byId[id].w) p = peaks[id] = byId[id].w; return Array.isArray(p) ? p : null; }
    function canvasesFor(id) { return [].slice.call(document.querySelectorAll('canvas[data-id="' + id.replace(/"/g, '') + '"]')); }
    function paintId(id) {
        var r = id === cur ? ratio() : 0, w = peaksOf(id);
        canvasesFor(id).forEach(function (cv) { drawWave(cv, w, r); });
    }
    function ensurePeaks(id) {
        if (peaksOf(id) || peaks[id] === 'cargando' || peaks[id] === 'error') { paintId(id); return; }
        peaks[id] = 'cargando';
        fetch('/api/beats/' + encodeURIComponent(id) + '/peaks').then(function (r) { if (!r.ok) throw 0; return r.json(); })
            .then(function (d) { peaks[id] = Array.isArray(d.w) && d.w.length ? d.w : 'error'; paintId(id); })
            .catch(function () { peaks[id] = 'error'; paintId(id); });
    }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); ensurePeaks(e.target.dataset.wave); } });
    }, { rootMargin: '200px' }) : null;
    function watchWaves(root) {
        [].forEach.call(root.querySelectorAll('.b-wave'), function (el) { if (io) io.observe(el); else ensurePeaks(el.dataset.wave); });
    }
    var rz; window.addEventListener('resize', function () {
        clearTimeout(rz); rz = setTimeout(function () {
            var seen = {}; [].forEach.call(document.querySelectorAll('canvas[data-id]'), function (cv) { if (!seen[cv.dataset.id]) { seen[cv.dataset.id] = 1; paintId(cv.dataset.id); } });
        }, 120);
    });

    // ---------- reproductor ----------
    var audio = $('pl-audio'), pl = $('pl');
    var cur = null, queue = [], pendingSeek = null, raf = 0, lastR = -1;
    var el = { tile: $('pl-tile'), title: $('pl-title'), meta: $('pl-meta'), play: $('pl-play'), prev: $('pl-prev'), next: $('pl-next'),
        wave: $('pl-wave'), cur: $('pl-cur'), dur: $('pl-dur'), fav: $('pl-fav'), ask: $('pl-ask'), offer: $('pl-offer'), close: $('pl-close') };

    // La altura real del reproductor se usa para dejar espacio abajo y subir el botón de WhatsApp
    function syncH() { document.documentElement.style.setProperty('--pl-h', pl.hidden ? '0px' : pl.offsetHeight + 'px'); }
    if (window.ResizeObserver) new ResizeObserver(syncH).observe(pl); window.addEventListener('resize', syncH);

    function playing() { return !audio.paused && !audio.ended; }
    function total() { var d = audio.duration; if (isFinite(d) && d > 0) return d; var b = byId[cur]; return b && b.dur ? b.dur : 0; }
    function ratio() { var d = total(); return d ? Math.max(0, Math.min(1, audio.currentTime / d)) : 0; }

    function setFavUI() {
        [].forEach.call(document.querySelectorAll('[data-act="fav"]'), function (b) { b.setAttribute('aria-pressed', favs.indexOf(b.dataset.id) >= 0 ? 'true' : 'false'); });
        if (cur) el.fav.setAttribute('aria-pressed', favs.indexOf(cur) >= 0 ? 'true' : 'false');
    }
    function setPlayUI() {
        var on = playing();
        [].forEach.call(document.querySelectorAll('[data-act="play"]'), function (b) { b.setAttribute('aria-pressed', on && b.dataset.id === cur ? 'true' : 'false'); });
        [].forEach.call(document.querySelectorAll('.beat'), function (li) { li.classList.toggle('is-cur', li.dataset.id === cur); li.classList.toggle('is-playing', on && li.dataset.id === cur); });
        el.play.setAttribute('aria-pressed', on ? 'true' : 'false');
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
    }
    function setTimeUI(force) {
        var r = ratio();
        el.cur.textContent = C.fmtTime(audio.currentTime);
        el.dur.textContent = C.fmtTime(total());
        el.wave.setAttribute('aria-valuenow', String(Math.round(r * 100)));
        el.wave.setAttribute('aria-valuetext', C.fmtTime(audio.currentTime) + ' de ' + C.fmtTime(total()));
        if (force || Math.abs(r - lastR) > .0015) { lastR = r; paintId(cur); }
    }
    function loop() { setTimeUI(false); raf = playing() ? requestAnimationFrame(loop) : 0; }
    function startLoop() { if (!raf) raf = requestAnimationFrame(loop); }

    function showBeat(b) {
        pl.hidden = false; document.body.classList.add('has-pl'); syncH();
        el.tile.hidden = !b.cover; el.tile.className = 'tile tile-s tile-img';
        el.tile.innerHTML = b.cover ? '<img src="' + esc(b.cover) + '" alt="" decoding="async">' : '';
        el.title.textContent = b.title; el.title.href = '/beats/' + encodeURIComponent(b.id);
        el.meta.textContent = C.meta(b);
        el.ask.href = C.waUrl(C.inquiryText(b));
        el.ask.firstChild.nodeValue = 'Consultar';
        el.wave.querySelector('canvas').dataset.id = b.id;
        el.dur.textContent = C.fmtTime(b.dur || 0); el.cur.textContent = '0:00';
        setFavUI(); ensurePeaks(b.id);
        if ('mediaSession' in navigator && window.MediaMetadata) {
            navigator.mediaSession.metadata = new MediaMetadata({ title: b.title, artist: 'Perpetuo Beats', album: C.meta(b), artwork: [{ src: '/img/logoTexto.png', sizes: '218x220', type: 'image/png' }] });
        }
    }
    function playId(id, ids) {
        var b = byId[id]; if (!b) return;
        if (ids) queue = ids.slice();
        if (queue.indexOf(id) < 0) queue = [id];
        if (id === cur) { toggle(); return; }
        cur = id; lastR = -1;
        audio.src = b.src; showBeat(b); setPlayUI();
        var p = audio.play(); if (p && p.catch) p.catch(function (e) { if (e && e.name === 'NotAllowedError') { setPlayUI(); } });
    }
    function toggle() {
        if (!cur) return;
        if (audio.paused || audio.ended) { var p = audio.play(); if (p && p.catch) p.catch(function () { }); } else audio.pause();
    }
    function step(dir) {
        var i = queue.indexOf(cur);
        if (dir < 0 && (audio.currentTime > 3 || i <= 0)) { audio.currentTime = 0; setTimeUI(true); return; }
        var n = queue[i + dir]; if (n) playId(n);
    }
    function seekRatio(id, r, start) {
        r = Math.max(0, Math.min(1, r));
        if (id !== cur) { if (!start) return; pendingSeek = r; playId(id); return; }
        var d = audio.duration;
        if (isFinite(d) && d > 0) { audio.currentTime = r * d; setTimeUI(true); } else pendingSeek = r;
    }
    function seekBy(sec) { if (!cur) return; var d = audio.duration || total(); audio.currentTime = Math.max(0, Math.min(d || 1e9, audio.currentTime + sec)); setTimeUI(true); }

    audio.addEventListener('play', function () { setPlayUI(); startLoop(); var b = byId[cur]; if (b) say('Reproduciendo: ' + b.title); });
    audio.addEventListener('pause', function () { setPlayUI(); setTimeUI(true); if (!audio.ended) say('En pausa'); });
    audio.addEventListener('ended', function () {
        setPlayUI();
        var i = queue.indexOf(cur), n = queue[i + 1];
        if (n) playId(n); else { audio.currentTime = 0; setTimeUI(true); say('Fin de la lista'); }
    });
    audio.addEventListener('loadedmetadata', function () {
        if (pendingSeek !== null && isFinite(audio.duration) && audio.duration > 0) { audio.currentTime = pendingSeek * audio.duration; pendingSeek = null; }
        setTimeUI(true);
    });
    audio.addEventListener('timeupdate', function () { if (!raf) setTimeUI(false); });
    var retried = {};
    function audioFail(id) {
        var b = byId[id]; setPlayUI();
        say('No se pudo cargar el audio' + (b ? ' de ' + b.title : '') + '. Inténtalo de nuevo.');
        el.meta.textContent = 'No se pudo cargar el audio';
    }
    audio.addEventListener('error', function () {
        var id = cur, b = byId[id];
        if (!id || !b || retried[id]) { audioFail(id); return; }
        retried[id] = true;                                   // el catálogo cambió (p. ej. se volvió a marcar): pide la dirección nueva y reintenta una vez
        fetch('/api/beats?r=' + Date.now(), { headers: { Accept: 'application/json' }, cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
            .then(function (d) {
                var nb = (d.beats || []).filter(function (x) { return x.id === id; })[0];
                if (cur !== id) return;
                if (nb && nb.src && nb.src !== b.src) { b.src = nb.src; audio.src = nb.src; var p = audio.play(); if (p && p.catch) p.catch(function () { }); }
                else audioFail(id);
            }).catch(function () { audioFail(id); });
    });
    audio.addEventListener('playing', function () { if (cur) retried[cur] = false; });

    el.play.addEventListener('click', toggle);
    el.prev.addEventListener('click', function () { step(-1); });
    el.next.addEventListener('click', function () { step(1); });
    el.fav.addEventListener('click', function () { if (cur) toggleFav(cur); });
    el.offer.addEventListener('click', function (e) { if (cur) openOffer(cur, e.currentTarget); });
    el.ask.addEventListener('click', function (e) { if (cur && pk && pk.showModal) { e.preventDefault(); openPick(cur, e.currentTarget); } });
    el.close.addEventListener('click', function () {
        audio.pause(); audio.removeAttribute('src'); audio.load(); cur = null; pl.hidden = true; document.body.classList.remove('has-pl'); syncH(); setPlayUI(); say('Reproductor cerrado');
    });

    if ('mediaSession' in navigator) {
        var ms = function (a, f) { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { /* acción no soportada */ } };
        ms('play', toggle); ms('pause', function () { audio.pause(); });
        ms('previoustrack', function () { step(-1); }); ms('nexttrack', function () { step(1); });
        ms('seekto', function (d) { if (d && typeof d.seekTime === 'number') { audio.currentTime = d.seekTime; setTimeUI(true); } });
        ms('seekbackward', function () { seekBy(-5); }); ms('seekforward', function () { seekBy(5); });
    }

    // ---------- buscar en la onda (clic y arrastre) ----------
    var drag = null;
    function ratioAt(box, e) { var r = box.getBoundingClientRect(); return r.width ? (e.clientX - r.left) / r.width : 0; }
    document.addEventListener('pointerdown', function (e) {
        var box = e.target.closest && e.target.closest('.wave-box'); if (!box || e.button) return;
        var id = box === el.wave ? cur : box.dataset.wave; if (!id) return;
        drag = { box: box, id: id };
        try { box.setPointerCapture(e.pointerId); } catch (x) { /* sin captura */ }
        seekRatio(id, ratioAt(box, e), true);
        if (box === el.wave) e.preventDefault();
    });
    document.addEventListener('pointermove', function (e) { if (drag) seekRatio(drag.id, ratioAt(drag.box, e), false); });
    function endDrag() { drag = null; }
    document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);
    // La onda es solo cosmética: sin menú contextual
    document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.pl, .wave-box')) e.preventDefault(); });
    el.wave.addEventListener('keydown', function (e) {
        var k = e.key, h = true;
        if (k === 'ArrowLeft') seekBy(-5); else if (k === 'ArrowRight') seekBy(5);
        else if (k === 'Home') seekRatio(cur, 0, false); else if (k === 'End') seekRatio(cur, .999, false);
        else if (k === ' ') toggle(); else h = false;
        if (h) { e.preventDefault(); e.stopPropagation(); }
    });

    // ---------- atajos globales ----------
    document.addEventListener('keydown', function (e) {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !cur) return;
        var t = e.target, tag = t.tagName || '';
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || t.isContentEditable || (t.closest && t.closest('dialog[open], #bm'))) return;
        if (e.key === ' ' || e.code === 'Space') { if (/^(BUTTON|A|SUMMARY)$/.test(tag)) return; e.preventDefault(); toggle(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-5); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(5); }
    });

    // ---------- favoritos ----------
    function toggleFav(id) {
        var i = favs.indexOf(id);
        if (i >= 0) favs.splice(i, 1); else favs.push(id);
        lsSet('pb_favs', JSON.stringify(favs));
        setFavUI();
        var b = byId[id]; say(b ? (i >= 0 ? 'Quitado de favoritos: ' : 'Añadido a favoritos: ') + b.title : '');
    }

    // ---------- menú ⋮ ----------
    var bm = $('bm'), bmOpener = null;
    function closeMenu(back) {
        if (bm.hidden) return;
        bm.hidden = true; bm.innerHTML = '';
        if (bmOpener) { bmOpener.setAttribute('aria-expanded', 'false'); if (back) bmOpener.focus(); }
        bmOpener = null;
    }
    function copyText(text) {
        function fallback() {
            var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px';
            document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); return ok;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
        return Promise.resolve(fallback());
    }
    function openMenu(id, opener) {
        var b = byId[id]; if (!b) return;
        if (bmOpener === opener && !bm.hidden) { closeMenu(true); return; }
        closeMenu(false);
        var ti = esc(b.title);
        bm.innerHTML =
            '<button type="button" role="menuitem" data-m="copy">Copiar enlace</button>' +
            '<a role="menuitem" href="' + esc(C.mailUrl(b)) + '">Escribir por correo<span class="sr-only"> sobre ' + ti + '</span></a>' +
            '<a role="menuitem" href="' + esc(C.waUrl(C.exclusiveText(b))) + '" target="_blank" rel="noopener">Preguntar por exclusividad<span class="sr-only"> (pestaña nueva)</span></a>' +
            '<button type="button" role="menuitem" data-m="offer">Hacer oferta</button>' +
            '<a role="menuitem" href="/beats/' + encodeURIComponent(b.id) + '">Ver página del beat</a>';
        bm.dataset.id = id; bm.hidden = false; bmOpener = opener; opener.setAttribute('aria-expanded', 'true');
        var r = opener.getBoundingClientRect(), mw = bm.offsetWidth, mh = bm.offsetHeight;
        var left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw));
        var top = r.bottom + 6; if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
        bm.style.left = left + 'px'; bm.style.top = top + 'px';
        bm.querySelector('[role="menuitem"]').focus();
    }
    bm.addEventListener('click', function (e) {
        var b = e.target.closest('[role="menuitem"]'); if (!b) return;
        var id = bm.dataset.id, op = bmOpener;
        if (b.dataset.m === 'copy') {
            copyText(location.origin + '/beats/' + encodeURIComponent(id)).then(function (ok) { say(ok ? 'Enlace copiado' : 'No se pudo copiar el enlace'); });
            closeMenu(true);
        } else if (b.dataset.m === 'offer') { closeMenu(false); openOffer(id, op); }
        else closeMenu(false);
    });
    bm.addEventListener('keydown', function (e) {
        var items = [].slice.call(bm.querySelectorAll('[role="menuitem"]')), i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { items[(i + 1) % items.length].focus(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { items[(i - 1 + items.length) % items.length].focus(); e.preventDefault(); }
        else if (e.key === 'Home') { items[0].focus(); e.preventDefault(); }
        else if (e.key === 'End') { items[items.length - 1].focus(); e.preventDefault(); }
        else if (e.key === 'Escape') { closeMenu(true); e.preventDefault(); e.stopPropagation(); }
        else if (e.key === 'Tab') closeMenu(false);
    });
    document.addEventListener('pointerdown', function (e) { if (!bm.hidden && !bm.contains(e.target) && !(e.target.closest && e.target.closest('[data-act="menu"]'))) closeMenu(false); });
    window.addEventListener('scroll', function () { closeMenu(false); }, { passive: true });
    window.addEventListener('resize', function () { closeMenu(false); });

    // ---------- oferta ----------
    // Tipo de entrega + país (los mismos campos en la consulta «pk» y en la oferta «of»)
    var TIERPFX = ['pk', 'of'];
    function chosen(p) {
        var r = document.querySelector('input[name="' + p + '-tier"]:checked'), sel = $(p + '-country');
        return { tier: r ? r.value : 'regular', country: sel.value === '__otro' ? $(p + '-other').value.trim() : sel.value };
    }
    var chosenBeat = { pk: null, of: null };
    function paintChoice(p) {
        var b = chosenBeat[p], c = chosen(p), cur = c.country ? C.currencyFor(c.country) : viewCur(), t = b ? C.tierPrices(b) : { regular: null, stems: null };
        ['regular', 'stems'].forEach(function (k) { var m = t[k] !== null ? C.convert(t[k], cur, FX.rates) : null; $(p + '-tp-' + k).textContent = m ? C.fmtMoney(m) : ''; });
        if (p === 'pk' && pkErr) { pkErr.textContent = ''; } else if (p === 'of' && ofErr && /pa[ií]s/.test(ofErr.textContent)) { ofErr.textContent = ''; ofErr.className = 'news-status'; }
        $(p + '-curnote').textContent = c.country ? (cur === 'COP' ? 'Precios en pesos colombianos.' : 'Precios en ' + (cur === 'EUR' ? 'euros' : 'dólares') + ' de referencia; el final se confirma.') : '';
        if (p === 'of') { $('of-cur').value = cur; var m2 = b && t[c.tier] !== null ? C.convert(t[c.tier], cur, FX.rates) : null; $('of-amount').placeholder = m2 ? 'Ej.: ' + (cur === 'COP' ? String(m2.n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : m2.n) : 'Ej.: 150.000'; }
    }
    function fillChoice(p, b) {
        chosenBeat[p] = b;
        var sel = $(p + '-country'), oth = $(p + '-other'), want = viewCountry(), inList = C.COUNTRIES.some(function (x) { return x[0] === want; });
        document.querySelector('input[name="' + p + '-tier"][value="regular"]').checked = true;
        sel.value = inList ? want : (want ? '__otro' : ''); oth.hidden = sel.value !== '__otro'; oth.value = sel.value === '__otro' ? want : '';
        paintChoice(p);
    }
    TIERPFX.forEach(function (p) {
        var sel = $(p + '-country'); if (!sel) return;
        C.COUNTRIES.forEach(function (x) { var o = document.createElement('option'); o.value = x[0]; o.textContent = x[0]; sel.appendChild(o); });
        var oo = document.createElement('option'); oo.value = '__otro'; oo.textContent = 'Otro país…'; sel.appendChild(oo);
        sel.addEventListener('change', function () { var o = $(p + '-other'); o.hidden = sel.value !== '__otro'; if (!o.hidden) o.focus(); paintChoice(p); });
        $(p + '-other').addEventListener('input', function () { paintChoice(p); });
        [].forEach.call(document.querySelectorAll('input[name="' + p + '-tier"]'), function (r) { r.addEventListener('change', function () { paintChoice(p); }); });
    });

    // Consulta por WhatsApp: primero elige entrega y país, y el mensaje sale con eso
    var pk = $('pk'), pkForm = $('pk-form'), pkErr = $('pk-err'), pkBeat = null, pkOpener = null;
    function openPick(id, opener) {
        var b = byId[id]; if (!b || !pk || !pk.showModal) return;
        pkBeat = b; pkOpener = opener || null; pkErr.textContent = ''; pkErr.className = 'news-status';
        $('pk-name').textContent = '«' + b.title + '»'; $('pk-bpm').textContent = typeof b.bpm === 'number' ? '· ' + b.bpm + ' BPM' : '';
        $('pk-tiers').hidden = false; fillChoice('pk', b); pk.showModal();
    }
    if (pk) {
        $('pk-cancel').addEventListener('click', function () { pk.close(); });
        pk.addEventListener('click', function (e) { if (e.target === pk) pk.close(); });
        pk.addEventListener('close', function () { var o = pkOpener; pkOpener = null; if (o && document.contains(o)) o.focus(); });
        pkForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var c = chosen('pk');
            if (!c.country) { pkErr.textContent = 'Elige el país desde el que escribes.'; pkErr.className = 'news-status is-error'; (c.country === '' && $('pk-country').value === '__otro' ? $('pk-other') : $('pk-country')).focus(); return; }
            var cur = C.currencyFor(c.country), t = C.tierPrices(pkBeat)[c.tier], m = t !== null ? C.convert(t, cur, FX.rates) : null;
            lsSet('pb_country', c.country); refreshPrices();
            var url = C.waUrl(C.inquiryText(pkBeat, { tier: c.tier, country: c.country, priceText: m ? C.fmtMoney(m) : '' }));
            pk.close(); window.open(url, '_blank', 'noopener');
        });
    }

    var dlg = $('of'), form = $('of-form'), ofErr = $('of-err'), ofOpener = null, ofBeat = null;
    function ofMsg(t, kind) { ofErr.textContent = t; ofErr.className = 'news-status' + (kind ? ' is-' + kind : ''); }
    function openOffer(id, opener) {
        var b = byId[id]; if (!b || !dlg.showModal) return;
        ofBeat = b; ofOpener = opener || null;
        form.reset(); ofMsg('', ''); $('of-alt').hidden = true; $('of-count').textContent = '0 / 300';
        [].forEach.call(form.querySelectorAll('[aria-invalid]'), function (x) { x.removeAttribute('aria-invalid'); });
        $('of-name').textContent = '«' + b.title + '»'; $('of-bpm').textContent = typeof b.bpm === 'number' ? '· ' + b.bpm + ' BPM' : '';
        fillChoice('of', b);
        var ref = '';                                  // el precio de referencia ya se ve arriba, según la entrega elegida
        $('of-msg').value = ('Hola, me interesa el beat «' + b.title + '»' + (typeof b.bpm === 'number' ? ' (' + b.bpm + ' BPM)' : '') + '.' + ref).slice(0, 300);
        $('of-count').textContent = $('of-msg').value.length + ' / 300';
        $('of-send').disabled = false; $('of-send').textContent = 'Enviar oferta'; $('of-cancel').textContent = 'Cancelar';
        form.classList.remove('is-done');
        dlg.showModal(); $('of-email').focus();
    }
    function ofFail(extra) {
        var ch = chosen('of'); $('of-alt').hidden = false; $('of-wa').href = C.waUrl(C.inquiryText(ofBeat, { tier: ch.tier, country: ch.country }) + ' Quiero hacer una oferta.');
        ofMsg(extra, 'error');
    }
    $('of-msg').addEventListener('input', function () { $('of-count').textContent = this.value.length + ' / 300'; });
    $('of-cancel').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { var o = ofOpener; ofOpener = null; if (o && document.contains(o)) o.focus(); });
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (form.classList.contains('is-done')) { dlg.close(); return; }
        var o = { email: $('of-email').value, amount: $('of-amount').value, currency: $('of-cur').value, message: $('of-msg').value, consent: $('of-consent').checked, tier: chosen('of').tier, country: chosen('of').country };
        [].forEach.call(form.querySelectorAll('[aria-invalid]'), function (x) { x.removeAttribute('aria-invalid'); });
        var bad = C.validateOffer(o);
        if (bad) {
            var f = { email: 'of-email', amount: 'of-amount', currency: 'of-cur', message: 'of-msg', consent: 'of-consent', tier: 'of-tiers', country: ($('of-country').value === '__otro' ? 'of-other' : 'of-country') }[bad.field];
            if (bad.field === 'tier') { f = null; ofMsg(bad.msg, 'error'); return; }
            $(f).setAttribute('aria-invalid', 'true'); ofMsg(bad.msg, 'error'); $(f).focus(); return;
        }
        var btn = $('of-send'); btn.disabled = true; btn.textContent = 'Enviando…'; ofMsg('Enviando…', '');
        fetch('/api/oferta', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ beatId: ofBeat.id, beatTitle: ofBeat.title, bpm: ofBeat.bpm, email: o.email.trim(), amount: o.amount.trim(), currency: o.currency, message: o.message.trim(), tier: o.tier, country: o.country, consent: true, website: $('of-web').value })
        }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); }).then(function (d) {
            btn.disabled = false; btn.textContent = 'Enviar oferta';
            if (d.ok) {
                lsSet('pb_country', o.country); refreshPrices();
                ofMsg('Listo: te enviamos un correo de confirmación. Te respondo pronto.', 'ok');
                form.classList.add('is-done'); btn.textContent = 'Cerrar'; $('of-cancel').textContent = 'Cerrar';
            } else if (d.error === 'limite') ofFail('Has intentado muchas veces. Prueba de nuevo en unos minutos o escríbeme por WhatsApp.');
            else if (d.error === 'beat') ofFail('Este beat ya no está disponible. Recarga la página para ver el catálogo actualizado.');
            else if (d.error === 'datos') ofFail('No pude validar tu oferta. Revisa que el correo esté completo (nombre@correo.com) y que el monto esté escrito con números.');
            else ofFail('No pude enviar tu oferta ahora mismo. Inténtalo más tarde o escríbeme por WhatsApp.');
        }).catch(function () { btn.disabled = false; btn.textContent = 'Enviar oferta'; ofFail('No hay conexión. Inténtalo de nuevo o escríbeme por WhatsApp.'); });
    });

    // ---------- clics en botones de las filas / páginas ----------
    var listIds = function () { return []; };      // la define cada página: ids de la lista actual
    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
        var id = b.dataset.id, act = b.dataset.act;
        if (act === 'play') playId(id, listIds());
        else if (act === 'fav') toggleFav(id);
        else if (act === 'offer') openOffer(id, b);
        else if (act === 'ask') { if (pk && pk.showModal && byId[id]) { e.preventDefault(); openPick(id, b); } }
        else if (act === 'menu') openMenu(id, b);
    });

    // ---------- listas ----------
    function mountRows(ul, beats, append) {
        var html = beats.map(rowHTML).join('');
        if (append) ul.insertAdjacentHTML('beforeend', html); else ul.innerHTML = html;
        watchWaves(ul); setFavUI(); setPlayUI();
    }
    function priceNote(beats) { var n = $('price-note'); if (n) n.hidden = !beats.some(function (b) { return b.price || C.hasTierPrices(b); }); }

    var ctx = DATA.ctx;
    var ul = $('bl');
    if (ctx === 'home') {
        var hb = DATA.beats || []; remember(hb);
        listIds = function () { return hb.map(function (b) { return b.id; }); };
        if (ul) mountRows(ul, hb); priceNote(hb);
    } else if (ctx === 'beat') {
        var all = DATA.beats || []; remember(all);
        var main = byId[DATA.main];
        listIds = function () { return all.map(function (b) { return b.id; }); };
        if (ul) mountRows(ul, all.filter(function (b) { return b.id !== DATA.main; }));
        [].forEach.call(document.querySelectorAll('.wave-lg canvas'), function (cv) { cv.dataset.id = DATA.main; });
        if (main) ensurePeaks(main.id);
        setFavUI(); setPlayUI();
    } else if (ctx === 'catalog') initCatalog();

    function initCatalog() {
        var cat = $('cat'), state = C.fromQuery(location.search), beats = [], view = [], shown = PAGE, tagsOpen = false;
        var q = $('f-q'), sortSel = $('f-sort'), keySel = $('f-key'), bpmBox = $('f-bpm'), tagBox = $('f-tags'), moreTags = $('f-tags-more');
        var panel = $('f-panel'), tog = $('f-toggle'), badge = $('f-badge'), actBox = $('f-active');
        var cnt = $('f-count'), clr = $('f-clear'), more = $('bl-more'), empty = $('bl-empty');
        var vq = /(?:^|[?&])vista=(grid|list)(?:&|$)/.exec(location.search);   // ?vista=grid|list fuerza la vista al abrir el enlace
        var viewMode = (vq ? vq[1] : lsGet('pb_view')) === 'grid' ? 'grid' : 'list';
        listIds = function () { return view.map(function (b) { return b.id; }); };

        function setView(v) {
            viewMode = v; lsSet('pb_view', v); ul.classList.toggle('is-grid', v === 'grid');
            [].forEach.call(cat.querySelectorAll('[data-view]'), function (b) { b.setAttribute('aria-pressed', b.dataset.view === v ? 'true' : 'false'); });
            [].forEach.call(ul.querySelectorAll('.b-wave'), function (w) { if (io) io.observe(w); });
        }
        function chip(label, attrs, on) {
            return '<button type="button" class="chip" ' + attrs + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
        }
        function buildFilters() {
            var keys = C.allKeys(beats);
            keySel.innerHTML = '<option value="">Todos</option>' + keys.map(function (k) { return '<option value="' + esc(k.v) + '">' + esc(k.v) + ' (' + k.n + ')</option>'; }).join('');
            if (state.key && !keys.some(function (k) { return k.v === state.key; })) state.key = '';
            keySel.disabled = !keys.length;
            keySel.closest('.tb-sec').hidden = !keys.length;
        }
        function paintControls() {
            if (document.activeElement !== q) q.value = state.q;
            keySel.value = state.key;
            var priced = beats.some(function (b) { return C.priceNum(b) !== null; });
            var opts = C.SORTS.filter(function (s) { return s[0] === 'recent' || s[0] === 'name' || (priced && /^price/.test(s[0])) || s[0] === state.sort; });
            sortSel.innerHTML = opts.map(function (s) { return '<option value="' + s[0] + '">' + esc(s[1]) + '</option>'; }).join(''); sortSel.value = state.sort;
            bpmBox.innerHTML = chip('Todos', 'data-bpm=""', !state.bpm) + C.BPM_RANGES.map(function (r) { return chip(esc(r.label), 'data-bpm="' + r.id + '"', state.bpm === r.id); }).join('');
            var tags = C.allTags(beats), LIM = 12;
            var list = tagsOpen ? tags : tags.filter(function (t, i) { return i < LIM || state.tags.indexOf(t.v) >= 0; });
            tagBox.innerHTML = list.map(function (t) { return chip(esc(t.v), 'data-tag="' + esc(t.v) + '"', state.tags.indexOf(t.v) >= 0); }).join('');
            tagBox.closest('.tb-sec').hidden = !tags.length;
            moreTags.hidden = tags.length <= LIM; moreTags.setAttribute('aria-expanded', tagsOpen ? 'true' : 'false'); moreTags.textContent = tagsOpen ? 'Ver menos' : 'Ver todas';
            $('f-new').setAttribute('aria-pressed', state.nw ? 'true' : 'false'); $('f-fav').setAttribute('aria-pressed', state.fav ? 'true' : 'false');
        }
        function activeList() {
            var a = [];
            if (state.bpm) { var r = C.BPM_RANGES.filter(function (x) { return x.id === state.bpm; })[0]; a.push({ k: 'bpm', t: (r ? r.label : state.bpm) + ' BPM' }); }
            if (state.key) a.push({ k: 'key', t: 'Tono ' + state.key });
            state.tags.forEach(function (t) { a.push({ k: 'tag', v: t, t: t }); });
            if (state.nw) a.push({ k: 'nw', t: 'Nuevos' });
            if (state.fav) a.push({ k: 'fav', t: 'Favoritos' });
            if (state.sort !== 'recent') { var s = C.SORTS.filter(function (x) { return x[0] === state.sort; })[0]; a.push({ k: 'sort', t: 'Orden: ' + (s ? s[1] : state.sort) }); }
            return a;
        }
        function renderActive() {
            var a = activeList();
            actBox.innerHTML = a.map(function (x) { return '<button type="button" class="chip chip-x" data-rm="' + x.k + '"' + (x.v ? ' data-v="' + esc(x.v) + '"' : '') + ' aria-label="Quitar filtro: ' + esc(x.t) + '">' + esc(x.t) + ' <span aria-hidden="true">×</span></button>'; }).join('');
            badge.hidden = !a.length; badge.textContent = a.length;
        }
        function pushURL() { var s = C.toQuery(state); history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); }
        function apply(keepShown) {
            view = C.filterBeats(beats, state, favs); renderActive();
            if (!keepShown) shown = PAGE;
            mountRows(ul, view.slice(0, shown));
            counts(); pushURL(); clr.hidden = C.isDefault(state);
        }
        function counts() {
            var n = view.length, t = beats.length;
            cnt.textContent = n === 0 ? 'Ningún beat con estos filtros' : (n === 1 ? '1 beat' : n + ' beats') + (n < t ? ' de ' + t : '') + (n > shown ? ' · mostrando ' + shown : '');
            more.hidden = n <= shown;
            var em = empty.querySelector('p');
            empty.hidden = n !== 0;
            if (n === 0) {
                em.textContent = state.fav && !favs.length ? 'Aún no tienes favoritos. Toca el ♥ de un beat para guardarlo aquí.' : 'No hay beats que coincidan. Prueba con otros filtros.';
            }
            priceNote(view.slice(0, shown));
        }
        function setState(patch, rebuild) { for (var k in patch) state[k] = patch[k]; if (rebuild) paintControls(); apply(); }

        var qt; q.addEventListener('input', function () { clearTimeout(qt); qt = setTimeout(function () { setState({ q: q.value.trim() }); }, 160); });
        sortSel.addEventListener('change', function () { setState({ sort: sortSel.value }); });
        tog.addEventListener('click', function () { var open = panel.hidden; panel.hidden = !open; tog.setAttribute('aria-expanded', open ? 'true' : 'false'); });
        actBox.addEventListener('click', function (e) {
            var b = e.target.closest('[data-rm]'); if (!b) return; var k = b.dataset.rm;
            if (k === 'bpm') setState({ bpm: '' }, true); else if (k === 'key') setState({ key: '' }, true);
            else if (k === 'nw') setState({ nw: false }, true); else if (k === 'fav') setState({ fav: false }, true); else if (k === 'sort') setState({ sort: 'recent' }, true);
            else if (k === 'tag') { var i = state.tags.indexOf(b.dataset.v); if (i >= 0) state.tags.splice(i, 1); paintControls(); apply(); }
        });        keySel.addEventListener('change', function () { setState({ key: keySel.value }); });
        bpmBox.addEventListener('click', function (e) { var b = e.target.closest('[data-bpm]'); if (b) setState({ bpm: b.dataset.bpm }, true); });
        tagBox.addEventListener('click', function (e) {
            var b = e.target.closest('[data-tag]'); if (!b) return;
            var t = b.dataset.tag, i = state.tags.indexOf(t); if (i >= 0) state.tags.splice(i, 1); else state.tags.push(t);
            paintControls(); apply();
            var again = tagBox.querySelector('[data-tag="' + t.replace(/"/g, '') + '"]'); if (again) again.focus();
        });
        moreTags.addEventListener('click', function () { tagsOpen = !tagsOpen; paintControls(); });
        $('f-new').addEventListener('click', function () { setState({ nw: !state.nw }, true); });
        $('f-fav').addEventListener('click', function () { setState({ fav: !state.fav }, true); });
        function clearAll() { state = C.defaultState(); paintControls(); apply(); q.focus(); }
        clr.addEventListener('click', clearAll);
        cat.addEventListener('click', function (e) {
            var v = e.target.closest('[data-view]'); if (v) setView(v.dataset.view);
            if (e.target.closest('[data-clear]')) clearAll();
        });
        more.addEventListener('click', function () {
            var from = shown; shown += PAGE;
            mountRows(ul, view.slice(from, shown), true); counts();
            var first = ul.children[from]; if (first) { var f = first.querySelector('.b-title'); if (f) f.focus({ preventScroll: false }); }
        });

        ul.classList.toggle('is-grid', viewMode === 'grid'); setView(viewMode);
        cnt.textContent = 'Cargando beats…';
        function load() {
            fetch('/api/beats', { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
                .then(function (d) {
                    beats = (d.beats || []).filter(function (b) { return b && b.id && b.title && b.src; }); remember(beats);
                    if (!beats.length) { cnt.textContent = ''; empty.hidden = false; empty.querySelector('p').textContent = 'Pronto: catálogo de beats.'; empty.querySelector('button').hidden = true; return; }
                    buildFilters(); paintControls(); apply();
                }).catch(function () {
                    cnt.textContent = '';
                    empty.hidden = false; empty.querySelector('p').innerHTML = 'No pude cargar el catálogo. <a href="https://soundcloud.com/perpetuobeats" target="_blank" rel="noopener">Escucha mis beats en SoundCloud<span class="sr-only"> (pestaña nueva)</span></a> o inténtalo de nuevo.';
                    var rb = empty.querySelector('button'); rb.textContent = 'Reintentar'; rb.removeAttribute('data-clear'); rb.onclick = function () { rb.onclick = null; empty.hidden = true; cnt.textContent = 'Cargando beats…'; load(); };
                });
        }
        load();
    }
})();
