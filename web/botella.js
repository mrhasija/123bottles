// 123bottles — ficha de una botella de La Biblioteca (botella.html?id=…):
// nota de los socios, perfil de sabor, aromas, maridaje, reseñas y botellas parecidas.
(async function () {
  const main = document.querySelector('main');
  const id = new URLSearchParams(location.search).get('id') || '';
  const [lista, carta] = await cargarCarta();
  const ref = carta.get(id);
  if (!ref) {
    main.replaceChildren(
      el('h1', {}, 'Botella no encontrada'),
      el('p', { class: 'lead' }, 'Esta botella no está en La Biblioteca.'),
      el('p', { class: 'ctas' }, el('a', { class: 'pill wax', href: '/carta.html' }, 'Ver La Biblioteca')));
    return;
  }
  document.title = ref.nombre + ' — 123bottles';

  const vacio = { data: [] };
  const [notas, aromasR, resenasR, bar, maridR] = await Promise.all([
    cargarNotas(),
    sb ? sb.from('aromas_comunidad').select('aroma,veces').eq('ref_id', id).order('veces', { ascending: false }).limit(8) : vacio,
    sb ? sb.from('resenas').select('*').eq('ref_id', id).order('created_at', { ascending: false }).limit(30) : vacio,
    estadoBar(),
    sb ? sb.from('maridajes_comunidad').select('plato,veces').eq('ref_id', id).order('veces', { ascending: false }).limit(8) : vacio
  ]);
  const maridados = !maridR || maridR.error ? [] : maridR.data || [];
  const nota = notas.get(id) || null;
  const aromas = aromasR.error ? [] : aromasR.data || [];
  const resenas = resenasR.error ? [] : resenasR.data || [];
  const msg = el('p', { class: 'form-msg', 'aria-live': 'polite' });
  const probada = bar.sesion
    ? el('a', { class: 'pill wax mini', href: '/panel.html?ref=' + encodeURIComponent(id) + '#anadir' }, '¡La he probado!')
    : el('a', { class: 'pill wax mini', href: '/entrar.html' }, '¡La he probado!');

  // Barra del perfil de sabor: un punto sobre una línea de 1 a 5.
  const barra = ([campo, bajo, alto]) => {
    const v = nota && nota[campo];
    if (v == null) return null;
    return el('div', { class: 'sabor-barra', 'aria-label': bajo + ' ↔ ' + alto + ': ' + numES(v) + ' de 5' },
      el('span', { 'aria-hidden': 'true' }, bajo),
      el('span', { class: 'linea', 'aria-hidden': 'true' }, el('span', { class: 'punto', style: 'left:' + ((v - 1) / 4 * 100) + '%' })),
      el('span', { 'aria-hidden': 'true' }, alto));
  };
  const barras = saborPara(ref.tipo).map(barra).filter(Boolean);

  const parecidas = lista.filter(r => r.tipo === ref.tipo && r.id !== id);
  parecidas.forEach(r => { r.nota = notas.get(r.id) || null; });

  poner(main,
    el('p', { class: 'small migas' }, el('a', { href: '/carta.html' }, '← La Biblioteca')),
    el('section', { class: 'ficha' },
      ref.imagen && el('figure', { class: 'ficha-img' },
        el('img', { src: ref.imagen, alt: ref.nombre, width: 400, height: 500 }),
        ref.credito && el('figcaption', {}, ref.credito)),
      el('div', { class: 'ficha-info' },
        el('p', { class: 'ref-tipo' }, ref.tipo),
        el('h1', {}, ref.nombre),
        ref.origen && el('p', { class: 'ref-origen' }, ref.origen),
        notaComunidad(nota, true),
        ref.expertos && ref.expertos.length && el('div', { class: 'expertos-ficha' },
          el('p', { class: 'et' }, 'Lo que dicen los expertos'),
          el('ul', {}, ref.expertos.map(x => el('li', {}, chipExperto(x),
            el('span', { class: 'quien' }, x.fuente + (x.anada ? ' · ' + x.anada : '')))))),
        ref.texto && el('p', { class: 'lead' }, ref.texto),
        el('div', { class: 'ref-acc' }, botonBar(ref, bar, msg), probada),
        msg,
        ref.datos && ref.datos.length && el('ul', { class: 'ref-datos' }, ref.datos.map(d => el('li', {}, d))),
        enlacePrecio(ref),
        ref.ficha && el('a', { class: 'ref-ficha', href: ref.ficha, target: '_blank', rel: 'noopener' }, (ref.fichaTexto || 'Ficha de cata') + ' ↗')
      )
    ),
    el('section', { class: 'ficha-bloques' },
      el('div', { class: 'card bloque' },
        el('h2', {}, 'Perfil de sabor'),
        barras.length
          ? [el('p', { class: 'small' }, 'Según los socios que la han probado.'), ...barras]
          : el('p', { class: 'small' }, 'Aún no hay datos. Cuando la puntúes, marca el perfil de sabor: ' + saborPara(ref.tipo).map(([, b, a]) => b.toLowerCase() + ' o ' + a.toLowerCase()).join(', ') + '.'),
        aromas.length ? el('div', {},
          el('h3', {}, 'Aromas que más se citan'),
          el('ul', { class: 'etiquetas' }, aromas.map(a => el('li', {}, a.aroma, el('small', {}, ' ×' + a.veces))))) : null
      ),
      (ref.maridaje && ref.maridaje.length) || maridados.length ? el('div', { class: 'card bloque' },
        el('h2', {}, 'Va bien con'),
        ref.maridaje && ref.maridaje.length ? el('ul', { class: 'maridaje' }, ref.maridaje.map(m => el('li', {}, m))) : null,
        maridados.length ? el('div', {},
          el('h3', {}, 'Los socios la han maridado con'),
          el('ul', { class: 'etiquetas' }, maridados.map(m => el('li', {}, m.plato, el('small', {}, ' ×' + m.veces))))) : null) : null
    ),
    el('section', {},
      el('h2', {}, 'Reseñas de los socios'),
      resenas.length
        ? el('ol', { class: 'diary resenas' }, resenas.map(r => el('li', { class: 'eval' },
            columnaExpertos(ref),
            el('div', { class: 'bd' },
              el('h3', {}, el('a', { href: '/perfil.html?u=' + encodeURIComponent(r.username) }, '@' + r.username),
                r.display_name && el('span', { class: 'real' }, ' ' + r.display_name)),
              el('p', { class: 'meta' }, [r.anada && 'añada ' + r.anada, fecha(r.drunk_on)].filter(Boolean).join(' · ')),
              el('p', { class: 'nt' }, r.notes),
              listaAromas(r.aromas).length ? el('ul', { class: 'etiquetas mini' }, listaAromas(r.aromas).map(a => el('li', {}, a))) : null
            ),
            notaSocio(r.score, '@' + r.username))))
        : el('p', { class: 'small' }, 'Todavía no hay reseñas. Pruébala y sé el primero en contar qué te pareció.')
    ),
    parecidas.length ? el('section', { class: 'fila' },
      el('h2', {}, 'Parecidas'),
      el('div', { class: 'refs' }, parecidas.map(r => fichaRef(r, botonBar(r, bar, msg))))
    ) : null
  );
})();
