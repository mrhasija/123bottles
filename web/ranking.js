// 123bottles — ranking de la comunidad
(async function () {
  const main = document.querySelector('main');
  if (!sb) return sinCuentas(main);

  const list = document.querySelector('[data-ranking]');
  const { data, error } = await sb.from('ranking').select('*').limit(100);
  if (error) return list.replaceChildren(el('li', { class: 'empty' }, 'No se ha podido cargar el ranking.'));
  if (!data.length) return list.replaceChildren(el('li', { class: 'empty' }, 'Todavía no hay nadie. ¡Sé el primero!'));

  list.replaceChildren(...data.map(r => el('li', {},
    el('span', { class: 'pos' }, '#' + r.puesto),
    el('a', { class: 'who', href: '/perfil.html?u=' + encodeURIComponent(r.username) },
      el('strong', {}, r.display_name || r.username), el('span', { class: 'small' }, ' @' + r.username)),
    el('span', { class: 'num-b' }, r.botellas + (r.botellas === 1 ? ' botella' : ' botellas')),
    el('span', { class: 'avg' }, r.nota_media != null ? 'media ' + r.nota_media : '—')
  )));
})();
