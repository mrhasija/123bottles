// 123bottles — portada
// Registro de correos: se guardan en Google Sheets (ver google-sheets/registro.gs).
// La dirección del script va en el atributo data-sheet del formulario (index.html).

(function () {
  // Verificación de edad
  const gate = document.querySelector('.gate');
  let ok = false;
  try { ok = localStorage.getItem('123b-mayor') === '1'; } catch (e) {}
  if (!ok && gate) {
    gate.hidden = false;
    document.body.style.overflow = 'hidden';
    const yes = gate.querySelector('[data-gate="yes"]');
    yes.focus();
    yes.addEventListener('click', () => {
      try { localStorage.setItem('123b-mayor', '1'); } catch (e) {}
      gate.hidden = true;
      document.body.style.overflow = '';
    });
    gate.querySelector('[data-gate="no"]').addEventListener('click', () => {
      gate.querySelector('.gate-no').hidden = false;
      gate.querySelector('.gate-btns').hidden = true;
    });
  }

  // Selector de número
  const nums = document.querySelector('.nums');
  const result = document.querySelector('.result');
  for (let v = 1; v <= 10; v++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'num';
    b.textContent = v;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      nums.querySelectorAll('.num').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      result.classList.remove('on'); void result.offsetWidth; result.classList.add('on');
      result.innerHTML = 'Le has puesto un <strong>' + v + '</strong>. Esa es la nota que cuenta. Cuando abramos, podrás ver después qué le han puesto los demás.';
    });
    nums.appendChild(b);
  }

  // Registro
  const form = document.querySelector('.signup');
  const msg = form.querySelector('.form-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Escribe un correo válido, por ejemplo nombre@correo.com.'; msg.classList.add('err'); form.email.focus(); return; }
    if (!form.mayor.checked) { msg.textContent = 'Marca la casilla para confirmar que tienes 18 años o más.'; msg.classList.add('err'); return; }
    try {
      const url = form.dataset.sheet;
      if (!url) throw new Error('sin dirección de Google Sheets');
      // Google Apps Script no permite leer la respuesta desde otra web (no-cors): si la petición sale, se da por enviada.
      await fetch(url, { method: 'POST', mode: 'no-cors', body: new URLSearchParams(new FormData(form)) });
      form.reset();
      msg.textContent = 'Apuntado. Te escribiremos con las novedades de 123bottles.'; msg.classList.add('ok');
    } catch (err) {
      msg.textContent = 'No se ha podido enviar. Revisa tu conexión y vuelve a intentarlo.'; msg.classList.add('err');
    }
  });
})();
