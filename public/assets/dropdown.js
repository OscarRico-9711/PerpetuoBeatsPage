// Menú desplegable propio para computador, para todos los <select> de la web. El <select> original sigue ahí (guarda el valor,
// avisa los cambios y lo usa el resto del código); en pantallas táctiles no se toca, porque el selector del teléfono es más cómodo.
(function () {
    'use strict';
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var open = null, proto = window.HTMLSelectElement.prototype;
    function close(back) {
        if (!open) return;
        var d = open; open = null;
        d.list.hidden = true; d.btn.setAttribute('aria-expanded', 'false');
        if (back) d.btn.focus();
    }
    // Posición fija calculada: así no la recorta un diálogo ni el borde de la pantalla
    function place(d) {
        var l = d.list, r = d.btn.getBoundingClientRect(), below = window.innerHeight - r.bottom - 16, above = r.top - 16;
        l.style.minWidth = Math.max(r.width, 176) + 'px'; l.style.maxHeight = ''; l.style.left = '0px'; l.style.top = '0px';
        var up = l.offsetHeight > below && above > below, max = Math.max(120, Math.min(288, up ? above : below));
        l.style.maxHeight = max + 'px';
        var w = l.offsetWidth, h = l.offsetHeight, o = l.getBoundingClientRect();
        var x = r.left + w > window.innerWidth - 8 ? r.right - w : r.left, y = up ? r.top - h - 6 : r.bottom + 6;
        l.style.left = (Math.max(8, x) - o.left) + 'px'; l.style.top = (y - o.top) + 'px';
    }
    function enhance(sel) {
        var wrap = document.createElement('span'), btn = document.createElement('button'), list = document.createElement('ul'), d = { btn: btn, list: list, wrap: wrap };
        var id = sel.id || 'dd' + Math.random().toString(36).slice(2, 7);
        wrap.className = 'dd'; btn.type = 'button'; btn.className = 'dd-btn' + (sel.classList.contains('field-in') ? ' field-in' : ''); btn.id = id + '-btn';
        btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id + '-list');
        list.className = 'dd-list'; list.id = id + '-list'; list.setAttribute('role', 'listbox'); list.hidden = true;
        var label = sel.id ? document.querySelector('label[for="' + sel.id + '"]') : null;
        var name = sel.getAttribute('aria-label') || (label ? label.textContent.trim() : 'Elige una opción');
        list.setAttribute('aria-label', name);
        sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(btn); wrap.appendChild(list); wrap.appendChild(sel);
        sel.hidden = true;
        function sync() {
            var cur = proto.__lookupGetter__('value').call(sel), o = sel.options[sel.selectedIndex];
            btn.textContent = o ? o.text : ''; btn.disabled = sel.disabled;
            btn.setAttribute('aria-label', name + ': ' + btn.textContent);
            btn.setAttribute('aria-invalid', sel.getAttribute('aria-invalid') || 'false');
            list.textContent = '';
            [].forEach.call(sel.options, function (opt) {
                var li = document.createElement('li');
                li.setAttribute('role', 'option'); li.tabIndex = -1; li.dataset.value = opt.value; li.textContent = opt.text;
                li.setAttribute('aria-selected', opt.value === cur ? 'true' : 'false');
                list.appendChild(li);
            });
        }
        // Cuando otro código cambia el valor, las opciones o el estado, el botón se actualiza solo
        Object.defineProperty(sel, 'value', { configurable: true, get: function () { return proto.__lookupGetter__('value').call(sel); }, set: function (v) { proto.__lookupSetter__('value').call(sel, v); sync(); } });
        new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-invalid'] });
        sel.addEventListener('change', sync);
        if (sel.form) sel.form.addEventListener('reset', function () { setTimeout(sync, 0); });
        sel.focus = function () { btn.focus(); };
        function show() {
            close(); sync(); open = d; list.hidden = false; btn.setAttribute('aria-expanded', 'true'); place(d);
            var cur = list.querySelector('[aria-selected="true"]') || list.firstChild; if (cur) cur.focus({ preventScroll: true });
        }
        function pick(li) {
            if (!li) return;
            var v = li.dataset.value, before = sel.value; close(true);
            if (v !== before) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        }
        btn.addEventListener('click', function (e) { e.preventDefault(); if (open === d) close(); else show(); });
        btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); show(); } else if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); });
        list.addEventListener('click', function (e) { e.preventDefault(); pick(e.target.closest('[role="option"]')); });
        list.addEventListener('keydown', function (e) {
            var items = [].slice.call(list.children), i = items.indexOf(document.activeElement), n = items.length;
            var to = e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
            e.stopPropagation();
            if (to >= 0) { e.preventDefault(); items[to].focus(); }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(items[i]); }
            else if (e.key === 'Escape') { e.preventDefault(); close(true); }
            else if (e.key === 'Tab') close(true);
        });
        if (label) label.addEventListener('click', function (e) { e.preventDefault(); btn.focus(); });
        sync();
    }
    document.addEventListener('click', function (e) { if (open && !open.wrap.contains(e.target)) close(); }, true);
    window.addEventListener('resize', function () { close(); });
    window.addEventListener('scroll', function (e) { if (open && e.target !== open.list) close(); }, true);
    [].forEach.call(document.querySelectorAll('select'), enhance);
})();
