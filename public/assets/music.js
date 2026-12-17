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
