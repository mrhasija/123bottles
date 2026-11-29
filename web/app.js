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

  // Estantería
  const shelf = [
    ['Vino tinto', '#4A1F2A', 'M33 0h14v8h-2v42c0 14 20 22 20 46v118c0 4-3 6-6 6H21c-3 0-6-2-6-6V96c0-24 20-32 20-46V8h-2z'],
    ['Vino blanco', '#C9CC8E', 'M34 0h12v8h-2v50c0 12 18 20 18 40v116c0 4-3 6-6 6H24c-3 0-6-2-6-6V98c0-20 18-28 18-40V8h-2z'],
    ['Whisky', '#A8662A', 'M32 60h16v8h-1v20c0 4 23 6 23 18v108c0 4-3 6-6 6H16c-3 0-6-2-6-6V106c0-12 23-14 23-18V68h-1z'],
    ['Ron', '#6B3A1E', 'M34 30h12v8h-1v30c0 10 22 14 22 30v116c0 4-3 6-6 6H17c-3 0-6-2-6-6V98c0-16 22-20 22-30V38h-1z'],
    ['Ginebra', '#BFD6D0', 'M31 50h18v10h-2v14c0 4 21 4 21 14v126c0 4-3 6-6 6H18c-3 0-6-2-6-6V88c0-10 21-10 21-14V60h-2z'],
    ['Cerveza', '#7A5A1C', 'M35 40h10v6h-1v40c0 10 16 14 16 28v100c0 4-3 6-6 6H26c-3 0-6-2-6-6V114c0-14 16-18 16-28V46h-1z']
  ];
  const ul = document.querySelector('.shelf');
  shelf.forEach(([name, fill, d]) => {
    const li = document.createElement('li');
    li.innerHTML =
      '<div class="slot"><svg width="88" height="236" viewBox="0 0 80 220" aria-hidden="true">' +
      '<path d="' + d + '" fill="' + fill + '" stroke="#13201E" stroke-width="1.2"/>' +
      '<rect x="18" y="140" width="44" height="46" rx="2" fill="#F4F7F5" opacity=".92"/>' +
      '<text x="40" y="170" text-anchor="middle" font-family="Big Shoulders Display, sans-serif" font-weight="900" font-size="22" fill="#9E2B3A">?</text></svg></div>' +
      '<p class="cat">' + name + '</p><p class="soon">Muy pronto</p>';
    ul.appendChild(li);
  });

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
      msg.textContent = 'Apuntado. Te escribimos cuando abra la tienda.'; msg.classList.add('ok');
    } catch (err) {
      msg.textContent = 'No se ha podido enviar. Revisa tu conexión y vuelve a intentarlo.'; msg.classList.add('err');
    }
  });
})();
