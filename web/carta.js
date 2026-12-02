// 123bottles — La Carta: catálogo por tipos, con «+ Quiero probar» en cada botella
(async function () {
  const box = document.querySelector('[data-carta]');
  const msg = document.querySelector('[data-msg]');
  const [carta] = await cargarCarta();
  if (!carta.length) return box.replaceChildren(el('p', { class: 'small' }, 'La Carta está vacía por ahora. Vuelve pronto.'));

  // ¿Hay sesión? Entonces sabemos qué tiene ya en su lista.
  let sesion = null, mias = new Set();
  if (sb) {
    sesion = (await sb.auth.getSession()).data.session;
    if (sesion) {
      const { data } = await sb.from('por_descorchar').select('ref_id');
      mias = new Set((data || []).map(x => x.ref_id));
    }
  }

  function boton(ref) {
    if (!sesion) return el('a', { class: 'pill outline mini', href: '/entrar.html' }, '+ Quiero probar');
    const b = el('button', { type: 'button', class: 'pill mini' }, '');
    const pintar = () => {
      const esta = mias.has(ref.id);
      b.textContent = esta ? '✓ En mi lista' : '+ Quiero probar';
      b.classList.toggle('wax', esta); b.classList.toggle('outline', !esta);
      b.setAttribute('aria-pressed', esta);
    };
    b.addEventListener('click', async () => {
      b.disabled = true;
      const esta = mias.has(ref.id);
      const { error } = esta
        ? await sb.from('por_descorchar').delete().eq('ref_id', ref.id).eq('user_id', sesion.user.id)
        : await sb.from('por_descorchar').insert({ ref_id: ref.id });
      b.disabled = false;
      if (error) return say(msg, 'No se ha podido guardar. Inténtalo de nuevo en un momento.', 'err');
      esta ? mias.delete(ref.id) : mias.add(ref.id);
      say(msg, esta ? '«' + ref.nombre + '» fuera de tu lista.' : '«' + ref.nombre + '» guardada en tu lista «Quiero probar».', 'ok');
      pintar();
    });
    pintar();
    return b;
  }

  // Una fila por tipo, en el orden de siempre (tinto, blanco, rosado…).
  const tipos = [...new Set([...KINDS, ...carta.map(r => r.tipo)])].filter(t => carta.some(r => r.tipo === t));
  box.replaceChildren(...tipos.map(t => el('section', { class: 'fila' },
    el('h2', {}, t[0].toUpperCase() + t.slice(1)),
    el('div', { class: 'refs' }, carta.filter(r => r.tipo === t).map(r => fichaRef(r, boton(r))))
  )));
  if (!sesion) say(msg, 'Entra en tu cuenta para guardar botellas en tu lista.');
})();
