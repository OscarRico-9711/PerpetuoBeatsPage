/* Panel «¿Algo para mejorar?»: formulario anónimo + tarjeta que aparece una sola vez. */
(function () {
    'use strict';
    var dlg = document.getElementById('fb'); if (!dlg || !dlg.showModal) return;
    var form = document.getElementById('fb-form'), err = document.getElementById('fb-err'), pop = document.getElementById('fb-pop'), send = document.getElementById('fb-send'), opener = null;
    var KEY = 'pb_fb', QUIET_DAYS = 30;
    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
    function quiet() { lsSet(KEY, String(Date.now())); }
    function msg(t, kind) { err.textContent = t; err.className = 'news-status' + (kind ? ' is-' + kind : ''); }

    function openFb(from) {
        opener = from || null; form.reset(); form.classList.remove('is-done'); msg('', ''); document.getElementById('fb-alt').hidden = true;
        send.disabled = false; send.textContent = 'Enviar'; document.getElementById('fb-cancel').textContent = 'Cancelar';
        pop.hidden = true; quiet(); dlg.showModal();
    }
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-fb-open]'); if (b) openFb(b); });
    document.getElementById('fb-cancel').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { var o = opener; opener = null; if (o && document.contains(o)) o.focus(); });
    document.getElementById('fb-later').addEventListener('click', function () { pop.hidden = true; quiet(); });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (form.classList.contains('is-done')) { dlg.close(); return; }
        var t = form.querySelector('input[name="topic"]:checked'), m = document.getElementById('fb-msg').value.trim();
        if (!t) { msg('Elige de qué quieres hablar.', 'error'); form.querySelector('input[name="topic"]').focus(); return; }
        if (m.length > 400) { msg('El mensaje pasa de 400 caracteres.', 'error'); return; }
        send.disabled = true; send.textContent = 'Enviando…'; msg('Enviando…', '');
        fetch('/api/sugerencia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: t.value, message: m, page: location.pathname, website: document.getElementById('fb-web').value }) })
            .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
            .then(function (d) {
                send.disabled = false; send.textContent = 'Enviar';
                if (d.ok) { msg('Gracias: recibí tu opinión.', 'ok'); form.classList.add('is-done'); send.textContent = 'Cerrar'; document.getElementById('fb-cancel').textContent = 'Cerrar'; }
                else if (d.error === 'limite') { msg('Has enviado varias seguidas. Prueba en unos minutos.', 'error'); }
                else { msg('No pude enviarla ahora mismo. Inténtalo más tarde o escríbeme por WhatsApp.', 'error'); document.getElementById('fb-alt').hidden = false; }
            }).catch(function () { send.disabled = false; send.textContent = 'Enviar'; msg('No hay conexión. Inténtalo de nuevo.', 'error'); document.getElementById('fb-alt').hidden = false; });
    });

    // Tarjeta: una sola vez, tras ~60 s con la pestaña visible, y nunca si ya opinó o la cerró en los últimos 30 días.
    var last = parseInt(lsGet(KEY) || '0', 10);
    if (last && Date.now() - last < QUIET_DAYS * 86400000) return;
    var shown = 0, timer = setInterval(function () {
        if (document.hidden) return;
        shown += 1;
        var audio = document.getElementById('pl-audio'), busy = document.querySelector('dialog[open]') || (audio && !audio.paused && window.matchMedia('(max-width: 700px)').matches);
        if (shown >= 60 && !busy) { clearInterval(timer); pop.hidden = false; }
    }, 1000);
})();
