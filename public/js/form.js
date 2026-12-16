// Formulario de contacto: valida los campos y abre WhatsApp con el mensaje armado.
(function () {
    var form = document.getElementById('form');
    if (!form) return;

    var WHATSAPP = '573219145165';
    var reglas = {
        name: /^[a-zA-ZÀ-ÿ\s]{3,40}$/,   // letras y espacios, con acentos
        phone: /^\d{7,14}$/,              // 7 a 14 números
        message: /^[\s\S]{1,500}$/        // lo que sea, hasta 500
    };

    function marcar(campo, ok) {
        var input = document.getElementById(campo);
        var error = document.getElementById(campo + '-error');
        input.setAttribute('aria-invalid', ok ? 'false' : 'true');
        error.hidden = ok;
        return ok;
    }

    function validar(campo) {
        var input = document.getElementById(campo);
        var valor = input.value.trim();
        return marcar(campo, reglas[campo].test(valor));
    }

    Object.keys(reglas).forEach(function (campo) {
        var input = document.getElementById(campo);
        // Se valida al salir del campo; si ya tenía error, se corrige mientras escribe.
        input.addEventListener('blur', function () { if (input.value.trim() !== '') validar(campo); });
        input.addEventListener('input', function () { if (input.getAttribute('aria-invalid') === 'true') validar(campo); });
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var resultados = Object.keys(reglas).map(function (c) { return validar(c); });
        if (resultados.indexOf(false) !== -1) {
            var primero = form.querySelector('[aria-invalid="true"]');
            if (primero) primero.focus();
            return;
        }
        var texto = 'Hola, soy ' + form.name.value.trim() + ', mi número es ' + form.phone.value.trim() + '. ' + form.message.value.trim();
        window.open('https://api.whatsapp.com/send?phone=' + WHATSAPP + '&text=' + encodeURIComponent(texto), '_blank', 'noopener');   // primero WhatsApp (el navegador solo permite abrirlo dentro del clic)
        // además se guarda una copia en el servicio de Google para que te llegue el aviso aunque la persona no pulse «Enviar» en WhatsApp; si falla, no pasa nada
        try {
            fetch('/api/mensaje', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
                body: JSON.stringify({ name: form.name.value.trim(), phone: form.phone.value.trim(), message: form.message.value.trim(), website: form.website ? form.website.value : '' }) }).catch(function () {});
        } catch (err) { /* sin conexión: queda solo el mensaje de WhatsApp */ }
        form.reset();
    });
})();
