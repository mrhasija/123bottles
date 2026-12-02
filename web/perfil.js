// 123bottles — perfil público de un usuario (perfil.html?u=nombre)
(async function () {
  const main = document.querySelector('main');
  if (!sb) return sinCuentas(main);

  const username = (new URLSearchParams(location.search).get('u') || '').toLowerCase();
  const noExiste = () => main.replaceChildren(
    el('h1', {}, 'Perfil no encontrado'),
    el('p', { class: 'lead' }, 'Este perfil no existe o es privado.'),
    el('p', { class: 'ctas' }, el('a', { class: 'pill wax', href: '/ranking.html' }, 'Ver el ranking'))
  );
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return noExiste();

  const [{ data: p }, { data: r }, { data: botellas }, { data: lista }, [, carta]] = await Promise.all([
    sb.from('profiles').select('*').eq('username', username).maybeSingle(),
    sb.from('ranking').select('puesto,botellas,nota_media').eq('username', username).maybeSingle(),
    sb.from('diario_publico').select('name,kind,score,drunk_on').eq('username', username).order('drunk_on', { ascending: false }).limit(100),
    sb.from('por_descorchar_publico').select('ref_id').eq('username', username).order('created_at', { ascending: false }),
    cargarCarta()
  ]);
  const pendientes = (lista || []).map(x => carta.get(x.ref_id)).filter(Boolean);
  if (!p || !p.is_public) return noExiste();

  const nombre = p.display_name || p.username;
  document.title = nombre + ' — 123bottles';

  main.replaceChildren(
    el('section', { class: 'me' },
      el('p', { class: 'small' }, '@' + p.username + (p.member_no ? ' · Socio nº ' + p.member_no : '')),
      el('h1', {}, nombre),
      p.bio && el('p', { class: 'lead' }, p.bio),
      r && el('p', { class: 'stats' },
        el('strong', {}, 'Puesto #' + r.puesto), ' en la comunidad · ',
        el('strong', {}, String(r.botellas)), r.botellas === 1 ? ' botella' : ' botellas',
        r.nota_media != null ? ' · nota media ' + r.nota_media : '')
    ),
    el('section', {},
      el('h2', {}, 'Su diario'),
      botellas && botellas.length
        ? el('ol', { class: 'diary' }, botellas.map(b => el('li', {},
            el('span', { class: 'sc', 'aria-label': 'Nota ' + b.score }, String(b.score)),
            el('div', { class: 'bd' }, el('h3', {}, b.name), el('p', { class: 'meta' }, b.kind + ' · ' + fecha(b.drunk_on)))
          )))
        : el('p', { class: 'small' }, 'Todavía no ha puntuado ninguna botella.')
    ),
    pendientes.length ? el('section', {},
      el('h2', {}, 'Por descorchar'),
      el('p', { class: 'small' }, 'Lo que tiene pendiente de probar. ¿Le regalas una?'),
      el('div', { class: 'refs' }, pendientes.map(x => fichaRef(x)))
    ) : null,
    el('section', { class: 'card cta-card' },
      el('h2', {}, '¿Qué número le pones tú?'),
      el('p', {}, 'Crea tu diario y entra en el ranking de 123bottles.'),
      el('p', { class: 'ctas' }, el('a', { class: 'pill wax', href: '/entrar.html#registro' }, 'Crear mi diario'))
    )
  );
})();
