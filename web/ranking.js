// 123bottles — ranking de la comunidad
(async function () {
  const main = document.querySelector('main');
  if (!sb) return sinCuentas(main);

  // Buscador: por nombre de usuario o por número de socio
  const fs = document.querySelector('[data-buscar]');
  const found = fs.querySelector('[data-resultados]');
  const msg = fs.querySelector('.form-msg');
  const fila = p => el('li', {},
    el('span', { class: 'pos' }, p.member_no ? 'nº ' + p.member_no : ''),
    el('a', { class: 'who', href: '/perfil.html?u=' + encodeURIComponent(p.username) },
      el('strong', { class: 'usr' }, '@' + p.username), p.display_name && el('span', { class: 'real' }, p.display_name), p.member_no === 1 && el('span', { class: 'fund' }, '(fundador)')));
  fs.addEventListener('submit', async e => {
    e.preventDefault();
    const q = fs.q.value.trim().toLowerCase().replace(/^(?:@|#|n[º°]\s*)/, '');
    found.hidden = true; say(msg, '');
    if (!q) return fs.q.focus();
    let res;
    if (/^\d+$/.test(q)) {
      res = await sb.from('profiles').select('*').eq('member_no', Number(q)).limit(1);
    } else if (/^[a-z0-9_]+$/.test(q)) {
      res = await sb.from('profiles').select('*').ilike('username', q.replace(/_/g, '\\_') + '%').order('username').limit(10);
    } else {
      return say(msg, 'Escribe un nombre de usuario (letras, números o _) o un número de socio.', 'err');
    }
    if (res.error) return say(msg, 'No se ha podido buscar. Inténtalo de nuevo.', 'err');
    const hits = res.data.filter(p => p.is_public);
    if (!hits.length) return say(msg, 'No hay ningún socio público con «' + q + '».', 'err');
    if (hits.length === 1 && (hits[0].username === q || String(hits[0].member_no) === q)) {
      return location.href = '/perfil.html?u=' + encodeURIComponent(hits[0].username);
    }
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
