// Aparición suave de las secciones al desplazarse. No hace nada si la persona pidió reducir el movimiento.
(function () {
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var sel = '.beats-inner > *, .news-inner > *, .dl-card, .track, .yl-sec, .contact-inner > *, .legal article > *';
    var els = document.querySelectorAll(sel);
    var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    els.forEach(function (el) { el.classList.add('js-reveal'); io.observe(el); });
})();
