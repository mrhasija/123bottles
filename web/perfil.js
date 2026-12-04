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
    sb.from('diario_publico').select('*').eq('username', username).order('drunk_on', { ascending: false }).limit(100),
    sb.from('por_descorchar_publico').select('ref_id').eq('username', username).order('created_at', { ascending: false }),
    cargarCarta()
  ]);
  const pendientes = (lista || []).map(x => carta.get(x.ref_id)).filter(Boolean);
  if (!p || !p.is_public) return noExiste();

  // Seguir: contadores y botón (si hay sesión y no es mi propio perfil)
  const [{ data: cuentas }, { data: { session } }] = await Promise.all([
    sb.from('seguidores_publico').select('seguidores,siguiendo').eq('username', username).maybeSingle(),
    sb.auth.getSession()
  ]);
  let sigo = false;
  if (session && session.user.id !== p.id) {
    const { data: s } = await sb.from('seguimientos').select('seguido').eq('seguidor', session.user.id).eq('seguido', p.id).maybeSingle();
    sigo = !!s;
  }
  const seguidoresTxt = el('span', {});
  let nSeg = cuentas ? cuentas.seguidores : 0;
  const pintarCuentas = () => {
    seguidoresTxt.replaceChildren(el('strong', {}, String(nSeg)), nSeg === 1 ? ' seguidor' : ' seguidores',
      cuentas ? [' · ', el('strong', {}, String(cuentas.siguiendo)), ' siguiendo'] : null);
  };
  pintarCuentas();
  let seguir = null;
  if (!session) seguir = el('a', { class: 'pill wax', href: '/entrar.html' }, 'Seguir');
  else if (session.user.id !== p.id) {
    seguir = el('button', { type: 'button', class: 'pill' }, '');
    const pintar = () => {
      seguir.textContent = sigo ? '✓ Siguiendo' : 'Seguir';
      seguir.className = 'pill ' + (sigo ? 'outline' : 'wax');
      seguir.setAttribute('aria-pressed', String(sigo));
    };
    seguir.addEventListener('click', async () => {
      seguir.disabled = true;
      const { error } = sigo
        ? await sb.from('seguimientos').delete().eq('seguidor', session.user.id).eq('seguido', p.id)
        : await sb.from('seguimientos').insert({ seguido: p.id });
      seguir.disabled = false;
      if (error) return;
      nSeg += sigo ? -1 : 1; sigo = !sigo; pintar(); pintarCuentas();
    });
    pintar();
  }

  const nombre = p.display_name || p.username;
  document.title = nombre + ' — 123bottles';

  poner(main,
    el('section', { class: 'me' },
      el('p', { class: 'small' }, '@' + p.username + (p.member_no ? ' · ' + socioTxt(p.member_no) : '')),
      el('h1', {}, nombre),
      p.bio && el('p', { class: 'lead' }, p.bio),
      r && el('p', { class: 'stats' },
        el('strong', {}, 'Puesto #' + r.puesto), ' en la comunidad · ',
        el('strong', {}, String(r.botellas)), r.botellas === 1 ? ' botella' : ' botellas',
        r.nota_media != null ? ' · nota media ' + r.nota_media : ''),
      el('p', { class: 'small seguidores' }, seguidoresTxt),
      seguir && el('p', { class: 'ctas' }, seguir)
    ),
    el('section', {},
      el('h2', {}, 'Su diario'),
      botellas && botellas.length
        ? el('ol', { class: 'diary' }, botellas.map(b => el('li', { class: 'eval' },
            columnaExpertos(refDeBotella(b, carta)),
            el('div', { class: 'bd' }, el('h3', {}, b.ref_id ? el('a', { href: '/botella.html?id=' + encodeURIComponent(b.ref_id) }, b.name) : b.name), el('p', { class: 'meta' }, [b.kind, b.anada && 'añada ' + b.anada, fecha(b.drunk_on)].filter(Boolean).join(' · '))),
            notaSocio(b.score, 'Su nota')
          )))
        : el('p', { class: 'small' }, 'Todavía no ha puntuado ninguna botella.')
    ),
    pendientes.length ? el('section', {},
      el('h2', {}, 'Su bodega'),
      el('p', { class: 'small' }, 'Las botellas que tiene o quiere tener. ¿Le regalas una?'),
      el('div', { class: 'refs' }, pendientes.map(x => fichaRef(x)))
    ) : null,
    el('section', { class: 'card cta-card' },
      el('h2', {}, '¿Qué número le pones tú?'),
      el('p', {}, 'Crea tu diario y entra en el ranking de 123bottles.'),
      el('p', { class: 'ctas' }, el('a', { class: 'pill wax', href: '/entrar.html#registro' }, 'Crear mi diario'))
    )
  );
})();
