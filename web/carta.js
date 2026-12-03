// 123bottles — La Biblioteca: catálogo por tipos, con «+ Añadir a mi bar» en cada botella
(async function () {
  const box = document.querySelector('[data-carta]');
  const msg = document.querySelector('[data-msg]');
  const [[carta], notas] = await Promise.all([cargarCarta(), cargarNotas()]);
  carta.forEach(r => { r.nota = notas.get(r.id) || null; });
  if (!carta.length) return box.replaceChildren(el('p', { class: 'small' }, 'La Biblioteca está vacía por ahora. Vuelve pronto.'));

  const bar = await estadoBar();
  const boton = ref => botonBar(ref, bar, msg);

  // Una fila por tipo, en el orden de siempre (tinto, blanco, rosado…).
  const tipos = [...new Set([...KINDS, ...carta.map(r => r.tipo)])].filter(t => carta.some(r => r.tipo === t));
  const nombreTipo = t => t[0].toUpperCase() + t.slice(1);
  const ancla = t => 'tipo-' + sinAcentos(t).replace(/\s+/g, '-');
  // Top de los socios: las mejor puntuadas por la comunidad.
  const top = carta.filter(r => r.nota && r.nota.votos).sort((a, b) => b.nota.media - a.nota.media || b.nota.votos - a.nota.votos).slice(0, 10);
  box.replaceChildren(...[
    el('nav', { class: 'chips', 'aria-label': 'Tipos de bebida' },
      top.length ? el('a', { href: '#top' }, '★ Top socios') : null,
      tipos.map(t => el('a', { href: '#' + ancla(t) }, nombreTipo(t)))),
    top.length ? el('section', { class: 'fila top-fila', id: 'top' },
      el('h2', {}, 'Top de los socios'),
      el('p', { class: 'small' }, 'Las botellas con mejor nota media de la comunidad 123bottles.'),
      el('div', { class: 'refs' }, top.map((r, i) => {
        const f = fichaRef(r, boton(r));
        f.prepend(el('span', { class: 'puesto', 'aria-label': 'Puesto ' + (i + 1) }, '#' + (i + 1)));
        return f;
      }))
    ) : null,
    ...tipos.map(t => el('section', { class: 'fila', id: ancla(t) },
      el('h2', {}, nombreTipo(t)),
      el('div', { class: 'refs' }, carta.filter(r => r.tipo === t).map(r => fichaRef(r, boton(r))))
    ))
  ].filter(Boolean));
  if (!bar.sesion) say(msg, 'Entra en tu cuenta para añadir botellas a tu bar.');
})();
