// Videos de YouTube con carga diferida: se muestra la portada y el reproductor (youtube-nocookie) solo se carga al pulsar.
(function () {
    [].forEach.call(document.querySelectorAll('[data-yt]'), function (a) {
        a.addEventListener('click', function (e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            var f = document.createElement('iframe');
            f.src = 'https://www.youtube-nocookie.com/embed/' + a.getAttribute('data-yt') + '?autoplay=1&rel=0';
            f.title = a.getAttribute('aria-label').replace('Reproducir video: ', '');
            f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            f.allowFullscreen = true;
            var box = document.createElement('div'); box.className = 'vid vid-on'; box.appendChild(f);
            a.replaceWith(box); f.focus();
        });
    });
})();

// Carrusel: las flechas desplazan una "página" de videos; también se puede deslizar o usar el teclado.
(function () {
    var track = document.querySelector('.vid-track'); if (!track) return;
    var prev = document.querySelector('.car-prev'), next = document.querySelector('.car-next');
    function upd() { prev.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4; }
    [prev, next].forEach(function (b) {
        b.addEventListener('click', function () { track.scrollBy({ left: +b.dataset.dir * track.clientWidth * .9, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
    });
    track.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd); upd();
    track.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') next.click(); else if (e.key === 'ArrowLeft') prev.click(); });
})();
