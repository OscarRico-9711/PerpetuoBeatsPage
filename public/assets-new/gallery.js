// Visor de fotos: abre la foto grande en un <dialog> con flechas y Esc. Sin librerías.
(function () {
    var dlg = document.getElementById('lb'); if (!dlg || !dlg.showModal) return;
    var items = [].slice.call(document.querySelectorAll('[data-gal]'));
    var img = document.getElementById('lb-img'), cap = document.getElementById('lb-cap'), cur = 0, opener = null;
    function show(i) {
        cur = (i + items.length) % items.length;
        var b = items[cur], slug = b.getAttribute('data-slug'), t = b.querySelector('img');
        img.src = '/img/fotos/' + slug + '-' + (t ? t.getAttribute('data-big') || 1200 : 1200) + '.webp';
        img.alt = t ? t.alt : ''; cap.textContent = img.alt;
    }
    items.forEach(function (b, i) { b.addEventListener('click', function () { opener = b; show(i); dlg.showModal(); }); });
    dlg.addEventListener('click', function (e) {
        var a = e.target.getAttribute && e.target.getAttribute('data-lb');
        if (a === 'close' || e.target === dlg) dlg.close(); else if (a === 'next') show(cur + 1); else if (a === 'prev') show(cur - 1);
    });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(cur + 1); else if (e.key === 'ArrowLeft') show(cur - 1); });
    dlg.addEventListener('close', function () { if (opener) opener.focus(); });
})();
