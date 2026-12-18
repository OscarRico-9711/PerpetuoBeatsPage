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

// Vista previa al pasar el mouse (como en YouTube): si el cursor se queda más de ~0,8 s sobre la portada, se reproduce el video sin sonido y sin controles.
// Solo con mouse (no en pantallas táctiles), sin ahorro de datos y respetando «reducir movimiento». Al sacar el mouse se quita; el clic abre el reproductor normal.
(function () {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (navigator.connection && navigator.connection.saveData) return;
    [].forEach.call(document.querySelectorAll('a[data-yt]'), function (a) {
        var timer = null, frame = null;
        function stop() { clearTimeout(timer); timer = null; if (frame) { frame.remove(); frame = null; } a.classList.remove('vid-peek'); }
        a.addEventListener('mouseenter', function () {
            clearTimeout(timer);
            timer = setTimeout(function () {
                var id = a.getAttribute('data-yt');
                frame = document.createElement('iframe');
                frame.className = 'vid-peekframe'; frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1; frame.setAttribute('loading', 'lazy');
                frame.allow = 'autoplay; encrypted-media';
                frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&controls=0&rel=0&playsinline=1&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&loop=1&playlist=' + id;
                frame.addEventListener('load', function () { if (frame) a.classList.add('vid-peek'); });
                a.appendChild(frame);
            }, 800);
        });
        a.addEventListener('mouseleave', stop); a.addEventListener('blur', stop); a.addEventListener('click', stop);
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
