// 123bottles — ranking de la comunidad
(async function () {
  const main = document.querySelector('main');
  if (!sb) return sinCuentas(main);

  // Buscador: por nombre, por nombre de usuario o por número de socio. Con sesión, se puede seguir desde aquí.
  const fs = document.querySelector('[data-buscar]');
  const found = fs.querySelector('[data-resultados]');
  const msg = fs.querySelector('.form-msg');
  const { data: { session } } = await sb.auth.getSession();
  let sigo = new Set();
  if (session) {
    const { data } = await sb.from('seguimientos').select('seguido').eq('seguidor', session.user.id);
    sigo = new Set((data || []).map(x => x.seguido));
  }
  function botonSeguir(p) {
    if (!session) return el('a', { class: 'pill wax mini', href: '/perfil.html?u=' + encodeURIComponent(p.username) }, 'Ver perfil');
    if (p.id === session.user.id) return el('span', { class: 'small' }, 'Eres tú');
    const b = el('button', { type: 'button', class: 'pill mini' }, '');
    const pintar = () => {
      const on = sigo.has(p.id);
      b.textContent = on ? '✓ Siguiendo' : 'Seguir';
      b.className = 'pill mini ' + (on ? 'outline' : 'wax');
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', (on ? 'Dejar de seguir a @' : 'Seguir a @') + p.username);
    };
    b.addEventListener('click', async () => {
      const on = sigo.has(p.id);
      b.disabled = true;
      const { error } = on
        ? await sb.from('seguimientos').delete().eq('seguidor', session.user.id).eq('seguido', p.id)
        : await sb.from('seguimientos').insert({ seguido: p.id });
      b.disabled = false;
      if (error) return say(msg, 'No se ha podido guardar. Inténtalo de nuevo.', 'err');
      on ? sigo.delete(p.id) : sigo.add(p.id);
      pintar();
    });
    pintar();
    return b;
  }
  const fila = p => el('li', {},
    el('span', { class: 'pos' }, p.member_no ? 'nº ' + p.member_no : ''),
    el('a', { class: 'who', href: '/perfil.html?u=' + encodeURIComponent(p.username) },
      el('strong', { class: 'usr' }, '@' + p.username), p.display_name && el('span', { class: 'real' }, p.display_name), p.member_no === 1 && el('span', { class: 'fund' }, '(fundador)')),
    botonSeguir(p));
  fs.addEventListener('submit', async e => {
    e.preventDefault();
    const q = fs.q.value.trim().toLowerCase().replace(/^(?:@|#|n[º°]\s*)/, '');
    found.hidden = true; say(msg, '');
    if (!q) return fs.q.focus();
    let res;
    if (/^\d+$/.test(q)) {
      res = await sb.from('profiles').select('*').eq('member_no', Number(q)).limit(1);
    } else {
      // Solo letras (con tildes), números, _ y espacios: lo demás rompería la búsqueda.
      const nombre = q.replace(/[^a-z0-9_ áéíóúüñ]/g, '').replace(/\s+/g, ' ').trim();
      if (nombre.length < 2) return say(msg, 'Escribe al menos 2 letras del nombre, el @usuario o el número de socio.', 'err');
      const filtros = ['display_name.ilike.*' + nombre + '*'];
      if (/^[a-z0-9_]+$/.test(nombre)) filtros.push('username.ilike.' + nombre.replace(/_/g, '\\_') + '*');
      res = await sb.from('profiles').select('*').or(filtros.join(',')).order('username').limit(20);
    }
    if (res.error) return say(msg, 'No se ha podido buscar. Inténtalo de nuevo.', 'err');
    const hits = res.data.filter(p => p.is_public);
    if (!hits.length) return say(msg, 'No hay ningún socio público con «' + q + '». Pídele su código QR.', 'err');
    found.replaceChildren(...hits.map(fila));
    found.hidden = false;
  });

  const list = document.querySelector('[data-ranking]');
  const { data, error } = await sb.from('ranking').select('*').limit(100);
  if (error) return list.replaceChildren(el('li', { class: 'empty' }, 'No se ha podido cargar el ranking.'));
  if (!data.length) return list.replaceChildren(el('li', { class: 'empty' }, 'Todavía no hay nadie. ¡Sé el primero!'));

  list.replaceChildren(...data.map(r => el('li', {},
    el('span', { class: 'pos' }, '#' + r.puesto),
    el('a', { class: 'who', href: '/perfil.html?u=' + encodeURIComponent(r.username) },
      el('strong', { class: 'usr' }, '@' + r.username), r.display_name && el('span', { class: 'real' }, r.display_name), r.member_no === 1 && el('span', { class: 'fund' }, '(fundador)')),
    el('span', { class: 'num-b' }, r.botellas + (r.botellas === 1 ? ' botella' : ' botellas')),
    el('span', { class: 'avg' }, r.nota_media != null ? 'media ' + r.nota_media : '—')
  )));
})();
