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

  // Medidor de nota: una botella que se llena de 0,5 en 0,5 hasta el 10
  const PALABRAS = ['Ni regalada', 'Ni regalada', 'Mala', 'Floja', 'Regular', 'Aprobada', 'Correcta', 'Buena', 'Muy buena', 'Excelente', 'Inolvidable'];
  const numES = v => String(v).replace('.', ',');
  const medidor = document.querySelector('.medidor');
  if (medidor) {
    const range = medidor.querySelector('.med-range');
    const n = medidor.querySelector('.med-n');
    const palabra = medidor.querySelector('.med-palabra');
    const vino = medidor.querySelector('.vino');
    const marcas = medidor.querySelector('.med-marcas');
    const nivel = medidor.querySelector('.nivel');
    const result = document.querySelector('.result');
    const pintar = (v, anunciar) => {
      const p = (v - 0.5) / 9.5;
      medidor.classList.add('tocado');
      range.style.setProperty('--p', 'calc(20px + (100% - 40px) * ' + p + ')');
      vino.style.transform = 'translateY(' + ((1 - v / 10) * 184) + 'px)';
      nivel.textContent = numES(v);
      nivel.style.top = ((10 + (1 - v / 10) * 184) / 200 * 100) + '%';
      n.textContent = numES(v);
      palabra.textContent = PALABRAS[Math.floor(v)];
      range.setAttribute('aria-valuetext', numES(v) + ', ' + PALABRAS[Math.floor(v)]);
      marcas.querySelectorAll('button').forEach((x, i) => x.classList.toggle('on', i + 1 === v));
      if (anunciar) {
        result.classList.remove('on'); void result.offsetWidth; result.classList.add('on');
        result.replaceChildren('Le has puesto un ', Object.assign(document.createElement('strong'), { textContent: numES(v) }),
          '. Esa es la nota que cuenta. Cuando abramos, podrás ver después qué le han puesto los demás.');
      }
    };
    for (let v = 1; v <= 10; v++) {
      const m = document.createElement('button');
      m.type = 'button'; m.tabIndex = -1; m.textContent = v;
      m.style.left = 'calc(20px + (100% - 40px) * ' + ((v - 0.5) / 9.5) + ')';
      m.addEventListener('click', () => { range.value = v; pintar(v, true); });
      marcas.appendChild(m);
    }
    range.addEventListener('input', () => pintar(+range.value, false));
    range.addEventListener('change', () => pintar(+range.value, true));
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
