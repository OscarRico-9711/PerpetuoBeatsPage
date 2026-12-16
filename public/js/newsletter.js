// Suscripción por correo: valida y envía a /api/suscribir.
(function () {
    var form = document.getElementById('news-form');
    if (!form) return;
    var email = document.getElementById('news-email'), consent = document.getElementById('news-consent');
    var status = document.getElementById('news-status'), btn = form.querySelector('button');
    var MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

    function msg(text, isError) {
        status.textContent = text;
        status.className = 'news-status ' + (isError ? 'is-error' : 'is-ok');
        email.setAttribute('aria-invalid', isError ? 'true' : 'false');
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = email.value.trim();
        if (!MAIL.test(v)) { msg('Escribe un correo válido, por ejemplo nombre@correo.com.', true); email.focus(); return; }
        if (!consent.checked) { msg('Marca la casilla para aceptar el tratamiento de tu correo.', true); consent.focus(); return; }
        btn.disabled = true; btn.textContent = 'Enviando…'; msg('', false);
        fetch('/api/suscribir', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: v, consent: true, source: form.dataset.source || 'web', website: form.website.value })
        }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); }).then(function (d) {
            btn.disabled = false; btn.textContent = 'Suscribirme';
            if (d.ok) {
                msg(d.status === 'ya_suscrito' ? 'Ese correo ya estaba en la lista. ¡Gracias!' : '¡Listo! Te enviamos un correo de bienvenida (revisa también spam).', false);
                form.reset();
            } else if (d.error === 'limite') msg('Has intentado muchas veces. Prueba de nuevo en unos minutos.', true);
            else if (d.error === 'datos') msg('Revisa tu correo e inténtalo de nuevo.', true);
            else msg('Ahora mismo no pudimos guardarlo. Inténtalo más tarde o escríbenos por WhatsApp.', true);
        }).catch(function () {
            btn.disabled = false; btn.textContent = 'Suscribirme';
            msg('No hay conexión. Inténtalo de nuevo.', true);
        });
    });
})();
