// Perpetuo Beats /new — anillo de onda (loop perpetuo) y reloj de Bogotá.
(function () {
    // Reloj: hora real de Bogotá en la barra superior.
    var clock = document.getElementById('clock-time');
    if (clock) {
        var fmt = new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Bogota' });
        var tick = function () { clock.textContent = fmt.format(new Date()); };
        tick(); setInterval(tick, 20000);
    }

    var cv = document.getElementById('ring');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var N = 144;                         // 9 compases de 16 pasos
    var amp = [], seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < N; i++) {        // patrón de boom bap: bombo, caja y hats
        var s = i % 16, a = 0.12 + rnd() * 0.1;
        if (s % 2 === 0) a = 0.26 + rnd() * 0.06;
        if (s === 4 || s === 12) a = 0.6 + rnd() * 0.08;
        if (s === 0 || s === 10 || (s === 7 && rnd() > .55)) a = 0.92 + rnd() * 0.08;
        amp.push(a);
    }
    var size = 0, dpr = 1, running = false, t0 = performance.now(), PERIOD = 9000;
    function fit() {
        var r = cv.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
        size = Math.round(r.width * dpr); cv.width = size; cv.height = size;
    }
    var BONE = '241,239,233', SIG = [255, 160, 70];
    function draw(now) {
        var c = size / 2, R = size * 0.5, r0 = R * 0.5, len = R * 0.4, TAU = Math.PI * 2;
        var head = reduce ? 4.2 : ((now - t0) / PERIOD) * TAU;
        ctx.clearRect(0, 0, size, size);
        ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, size * 0.0085);
        for (var i = 0; i < N; i++) {
            var ang = (i / N) * TAU - Math.PI / 2;
            var d = (((head - Math.PI / 2) - ang) % TAU + TAU) % TAU;   // cuánto hace que pasó el cabezal
            var glow = d < 1.1 ? 1 - d / 1.1 : 0;
            var l = len * amp[i] * (1 + glow * 0.18);
            var x0 = c + Math.cos(ang) * r0, y0 = c + Math.sin(ang) * r0;
            var x1 = c + Math.cos(ang) * (r0 + l), y1 = c + Math.sin(ang) * (r0 + l);
            ctx.strokeStyle = glow > 0 ? 'rgba(' + SIG[0] + ',' + SIG[1] + ',' + SIG[2] + ',' + (0.35 + glow * 0.65) + ')' : 'rgba(' + BONE + ',' + (0.22 + amp[i] * 0.4) + ')';
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        // anillo interior y cabezal de lectura
        ctx.lineWidth = Math.max(1, size * 0.003); ctx.strokeStyle = 'rgba(' + BONE + ',.28)';
        ctx.beginPath(); ctx.arc(c, c, r0 * 0.9, 0, TAU); ctx.stroke();
        var ha = head - Math.PI / 2, hx = c + Math.cos(ha), hy = c + Math.sin(ha);
        ctx.strokeStyle = 'rgb(' + SIG.join(',') + ')'; ctx.lineWidth = Math.max(2, size * 0.006);
        ctx.beginPath(); ctx.moveTo(c + hx * 0 + Math.cos(ha) * r0 * 0.9, c + Math.sin(ha) * r0 * 0.9); ctx.lineTo(c + Math.cos(ha) * R * 0.98, c + Math.sin(ha) * R * 0.98); ctx.stroke();
        ctx.fillStyle = 'rgb(' + SIG.join(',') + ')'; ctx.beginPath(); ctx.arc(c + Math.cos(ha) * r0 * 0.9, c + Math.sin(ha) * r0 * 0.9, size * 0.011, 0, TAU); ctx.fill();
        // centro
        ctx.fillStyle = 'rgba(' + BONE + ',.92)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '800 ' + Math.round(size * 0.2) + 'px Archivo, sans-serif'; ctx.fillText('∞', c, c - size * 0.012);
        ctx.fillStyle = 'rgba(' + BONE + ',.55)'; ctx.font = '400 ' + Math.round(size * 0.022) + 'px "Martian Mono", monospace';
        ctx.fillText('LOOP', c, c + size * 0.1);
        void hy;
    }
    function frame(now) { if (!running) return; draw(now); requestAnimationFrame(frame); }
    fit(); draw(performance.now());
    window.addEventListener('resize', function () { fit(); draw(performance.now()); });
    if (reduce || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) {
        var vis = es[0].isIntersecting;
        if (vis && !running) { running = true; requestAnimationFrame(frame); } else if (!vis) running = false;
    }).observe(cv);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(performance.now()); });
})();
