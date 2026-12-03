// 123bottles — panel del usuario: diario, perfil, ranking y compartir
(async function () {
  const main = document.querySelector('main');
  if (!sb) { main.hidden = false; return sinCuentas(main); }

  const { data: { session } } = await sb.auth.getSession();
  if (!session) return location.replace('/entrar.html');
  const uid = session.user.id;
  main.hidden = false;

  const $ = s => document.querySelector(s);
  let perfil = null;

  document.querySelector('[data-salir]').addEventListener('click', async () => {
    await sb.auth.signOut();
    location.href = '/';
  });

  // ── Perfil y puesto en el ranking ──
  async function cargarPerfil() {
    const { data, error } = await sb.from('profiles').select('*').eq('id', uid).single();
    if (error) { $('[data-nombre]').textContent = 'No se ha podido cargar tu perfil.'; return; }
    perfil = data;
    const url = location.origin + '/perfil.html?u=' + encodeURIComponent(perfil.username);
    $('[data-handle]').textContent = '@' + perfil.username + (perfil.member_no ? ' · ' + socioTxt(perfil.member_no) : '');
    $('[data-nombre]').textContent = perfil.display_name || perfil.username;
    $('[data-ver-perfil]').href = url;
    const f = $('#f-perfil');
    f.display_name.value = perfil.display_name || '';
    f.username.value = perfil.username;
    f.bio.value = perfil.bio || '';
    f.is_public.checked = perfil.is_public;
    await cargarStats();
  }

  async function cargarStats() {
    const box = $('[data-stats]');
    if (!perfil.is_public) { box.textContent = 'Tu perfil es privado: no apareces en el ranking.'; return; }
    const [{ data: yo }, { count }] = await Promise.all([
      sb.from('ranking').select('puesto,botellas,nota_media').eq('username', perfil.username).maybeSingle(),
      sb.from('ranking').select('username', { count: 'exact', head: true })
    ]);
    if (!yo) { box.textContent = ''; return; }
    box.replaceChildren(
      el('strong', {}, 'Puesto #' + yo.puesto), ' de ' + count + ' en la comunidad · ',
      el('strong', {}, String(yo.botellas)), yo.botellas === 1 ? ' botella' : ' botellas',
      yo.nota_media != null ? ' · nota media ' + yo.nota_media : ''
    );
  }

  // Compartir el perfil
  $('[data-compartir]').addEventListener('click', async () => {
    const msg = $('[data-share-msg]');
    if (!perfil) return;
    const url = location.origin + '/perfil.html?u=' + encodeURIComponent(perfil.username);
    if (!perfil.is_public) return say(msg, 'Tu perfil es privado. Hazlo público abajo, en «Mi perfil», para poder compartirlo.', 'err');
    if (navigator.share) {
      try { await navigator.share({ title: 'Mi diario en 123bottles', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); say(msg, 'Enlace copiado: ' + url, 'ok'); }
    catch { say(msg, 'Tu enlace: ' + url, 'ok'); }
  });

  // ── Añadir botella ──
  const fb = $('#f-botella');
  KINDS.forEach(k => fb.kind.append(el('option', { value: k }, k[0].toUpperCase() + k.slice(1))));
  fb.drunk_on.value = new Date().toISOString().slice(0, 10);
  const scores = $('[data-scores]');
  for (let i = 1; i <= 10; i++) {
    scores.append(el('label', {}, el('input', { type: 'radio', name: 'score', value: i, required: i === 1 }), el('span', {}, String(i))));
  }

  // ── Foto de la botella (arriba del formulario): se reduce en el móvil antes de subirla ──
  let fotoBlob = null;
  const fotoPrev = $('[data-foto-prev]'), fotoQuitar = $('[data-foto-quitar]'), fotoZona = $('[data-foto-zona]'), galeriaTxt = $('[data-foto-galeria-txt]');
  function reducirFoto(file, max = 1600) {
    return new Promise((ok, mal) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? ok(b) : mal(new Error('foto')), 'image/jpeg', 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('foto')); };
      img.src = url;
    });
  }
  function quitarFoto() {
    fotoBlob = null;
    const img = fotoPrev.querySelector('img');
    if (img.src) URL.revokeObjectURL(img.src);
    img.removeAttribute('src');
    fotoPrev.hidden = true; fotoQuitar.hidden = true; fotoZona.hidden = false; galeriaTxt.hidden = false;
    pedidoIA++; fotoEstado.textContent = ''; nombrePuestoPorIA = '';
    fb.querySelectorAll('input[type=file]').forEach(i => { i.value = ''; });
  }
  async function fotoElegida(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const msg = fb.querySelector('.form-msg');
    try { fotoBlob = await reducirFoto(file); }
    catch { quitarFoto(); return say(msg, 'No se ha podido leer esa foto. Prueba con otra.', 'err'); }
    fotoPrev.querySelector('img').src = URL.createObjectURL(fotoBlob);
    fotoPrev.hidden = false; fotoQuitar.hidden = false; fotoZona.hidden = true; galeriaTxt.hidden = true;
    say(msg, '');
    reconocer(file);
  }
  fb.querySelectorAll('input[type=file]').forEach(i => i.addEventListener('change', fotoElegida));

  // Reconocer la botella de la foto con IA (función «reconocer» de Supabase) y rellenar nombre y tipo.
  const fotoEstado = $('[data-foto-estado]');
  let nombrePuestoPorIA = '', pedidoIA = 0;
  function aBase64(blob) {
    return new Promise((ok, mal) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1]);
      r.onerror = mal;
      r.readAsDataURL(blob);
    });
  }
  async function reconocer(file) {
    const n = ++pedidoIA;
    fotoEstado.className = 'foto-estado buscando';
    fotoEstado.textContent = '🔎 Reconociendo la botella…';
    try {
      const pequena = await reducirFoto(file, 1024);
      const { data, error } = await sb.functions.invoke('reconocer', { body: { imagen: await aBase64(pequena) } });
      if (n !== pedidoIA || !fotoBlob) return;
      if (error || !data) throw error || new Error('sin datos');
      if (!data.nombre) {
        fotoEstado.className = 'foto-estado';
        fotoEstado.textContent = 'No he podido leer la etiqueta. Escribe el nombre abajo.';
        return;
      }
      const libre = !nombre.value.trim() || nombre.value === nombrePuestoPorIA;
      if (libre) {
        nombre.value = data.nombre; nombrePuestoPorIA = data.nombre;
        if (KINDS.includes(data.tipo)) fb.kind.value = data.tipo;
      }
      fotoEstado.className = 'foto-estado ok';
      fotoEstado.textContent = (data.seguro ? '✓ Parece «' : '¿Es «') + data.nombre + (data.seguro ? '». ' : '»? ') +
        (libre ? 'Lo he puesto abajo: corrígelo si no es exacto.' : 'Lo dejo como lo has escrito tú.');
    } catch {
      if (n !== pedidoIA) return;
      fotoEstado.className = 'foto-estado';
      fotoEstado.textContent = '';
    }
  }
  fotoQuitar.addEventListener('click', quitarFoto);

  // ── Buscador en el nombre: sugiere las botellas de La Biblioteca (la web) ──
  const nombre = fb.name;
  const caja = el('ul', { class: 'sugerencias', id: 'b-sug', role: 'listbox', hidden: true });
  nombre.closest('.field').append(caja);
  nombre.setAttribute('role', 'combobox');
  nombre.setAttribute('aria-autocomplete', 'list');
  nombre.setAttribute('aria-controls', 'b-sug');
  nombre.setAttribute('aria-expanded', 'false');
  nombre.setAttribute('autocomplete', 'off');
  const sinAcentos = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  let cartaLista = null, opciones = [], activa = -1;

  function candidatas(q) {
    const t = sinAcentos(q.trim());
    if (t.length < 2) return [];
    const vistas = new Set(), out = [];
    const anadir = (nombreB, tipo, origen, imagen) => {
      const k = sinAcentos(nombreB);
      if (vistas.has(k) || !k.includes(t)) return;
      vistas.add(k); out.push({ nombre: nombreB, tipo, origen, imagen, empieza: k.startsWith(t) || k.includes(' ' + t) });
    };
    (cartaLista || []).forEach(r => anadir(r.nombre, r.tipo, r.origen || 'La Biblioteca', r.imagen));
    return out.sort((a, b) => b.empieza - a.empieza).slice(0, 8);
  }

  function pintar() {
    opciones = candidatas(nombre.value);
    activa = -1;
    if (!opciones.length) return cerrar();
    caja.replaceChildren(...opciones.map((o, i) => el('li', {
        role: 'option', id: 'b-sug-' + i, 'aria-selected': 'false',
        onmousedown: e => { e.preventDefault(); elegir(i); }
      },
      o.imagen ? el('img', { src: o.imagen, alt: '', width: 32, height: 40, loading: 'lazy' }) : el('span', { class: 'sug-ico', 'aria-hidden': 'true' }, '🍾'),
      el('span', { class: 'sug-t' }, el('strong', {}, o.nombre), el('small', {}, o.tipo + ' · ' + o.origen))
    )));
    caja.hidden = false;
    nombre.setAttribute('aria-expanded', 'true');
  }

  function cerrar() {
    caja.hidden = true; activa = -1;
    nombre.setAttribute('aria-expanded', 'false');
    nombre.removeAttribute('aria-activedescendant');
  }

  function elegir(i) {
    const o = opciones[i];
    if (!o) return;
    nombre.value = o.nombre;
    if (KINDS.includes(o.tipo)) fb.kind.value = o.tipo;
    cerrar();
    fb.drunk_on.focus();
  }

  function marcar(i) {
    activa = (i + opciones.length) % opciones.length;
    [...caja.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === activa)));
    nombre.setAttribute('aria-activedescendant', 'b-sug-' + activa);
    caja.children[activa].scrollIntoView({ block: 'nearest' });
  }

  nombre.addEventListener('focus', async () => { if (!cartaLista) cartaLista = (await cargarCarta())[0]; });
  nombre.addEventListener('input', async () => { if (!cartaLista) cartaLista = (await cargarCarta())[0]; pintar(); });
  nombre.addEventListener('blur', cerrar);
  nombre.addEventListener('keydown', e => {
    if (caja.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); marcar(activa + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marcar(activa - 1); }
    else if (e.key === 'Enter' && activa >= 0) { e.preventDefault(); elegir(activa); }
    else if (e.key === 'Escape') cerrar();
  });

  fb.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = fb.querySelector('.form-msg');
    const score = fb.score.value;
    if (!fb.name.value.trim()) { fb.name.focus(); return say(msg, 'Escribe el nombre de la botella.', 'err'); }
    if (!score) return say(msg, 'Elige tu nota del 1 al 10.', 'err');
    say(msg, 'Guardando…');
    const fila = {
      name: fb.name.value.trim(), kind: fb.kind.value, score: Number(score), drunk_on: fb.drunk_on.value,
      with_whom: fb.with_whom.value.trim() || null, place: fb.place.value.trim() || null, notes: fb.notes.value.trim() || null
    };
    if (fotoBlob) {
      say(msg, 'Subiendo la foto…');
      const ruta = uid + '/' + crypto.randomUUID() + '.jpg';
      const { error: ef } = await sb.storage.from('fotos').upload(ruta, fotoBlob, { contentType: 'image/jpeg' });
      if (ef) return say(msg, 'No se ha podido subir la foto (' + ef.message + '). Quítala para guardar sin foto.', 'err');
      fila.photo_path = ruta;
      say(msg, 'Guardando…');
    }
    const { error } = await sb.from('bottles').insert(fila);
    if (error) {
      if (fila.photo_path) await sb.storage.from('fotos').remove([fila.photo_path]);
      return say(msg, 'No se ha podido guardar: ' + error.message, 'err');
    }
    // Si venía de «Mi bar», ya la ha abierto: sale del bar.
    const deLista = fb.dataset.ref;
    if (deLista) { await sb.from('por_descorchar').delete().eq('ref_id', deLista).eq('user_id', uid); delete fb.dataset.ref; }
    fb.reset(); quitarFoto(); fb.drunk_on.value = new Date().toISOString().slice(0, 10);
    say(msg, deLista ? 'Probada y guardada en tu diario.' : 'Guardada en tu diario.', 'ok');
    await Promise.all([cargarDiario(), cargarStats(), deLista && cargarLista()]);
  });

  // ── Mi bar ──
  let carta = new Map();
  async function cargarLista() {
    const box = $('[data-lista]');
    if (!carta.size) carta = (await cargarCarta())[1];
    const { data, error } = await sb.from('por_descorchar').select('ref_id').order('created_at', { ascending: false });
    if (error) { box.replaceChildren(el('p', { class: 'small' }, 'Tu bar estará disponible muy pronto.')); return; }
    const refs = data.map(x => carta.get(x.ref_id)).filter(Boolean);
    if (!refs.length) {
      box.replaceChildren(el('p', { class: 'small vacia' }, 'Tu bar está vacío. Entra en ', el('a', { href: '/carta.html' }, 'La Biblioteca'), ' y pulsa «+ Añadir a mi bar» en las que te apetezcan.'));
      return;
    }
    box.replaceChildren(...refs.map(r => fichaRef(r,
      el('button', { type: 'button', class: 'pill wax mini', onclick: () => probada(r) }, '¡Ya la he probado!'),
      el('button', { type: 'button', class: 'linkish', onclick: () => quitar(r) }, 'Quitar')
    )));
  }

  function probada(r) {
    fb.name.value = r.nombre;
    if (KINDS.includes(r.tipo)) fb.kind.value = r.tipo;
    fb.dataset.ref = r.id;
    say(fb.querySelector('.form-msg'), 'Ponle tu nota a «' + r.nombre + '» y guárdala.');
    $('#anadir').scrollIntoView({ behavior: 'smooth', block: 'start' });
    fb.querySelector('input[name=score]').focus({ preventScroll: true });
  }

  async function quitar(r) {
    const { error } = await sb.from('por_descorchar').delete().eq('ref_id', r.id).eq('user_id', uid);
    if (error) return alert('No se ha podido quitar: ' + error.message);
    await cargarLista();
  }

  // ── Mi diario ──
  let diario = [];
  async function cargarDiario() {
    const list = $('[data-diario]');
    const { data, error } = await sb.from('bottles').select('*').order('drunk_on', { ascending: false }).order('id', { ascending: false });
    if (error) { list.replaceChildren(el('li', { class: 'empty' }, 'No se ha podido cargar tu diario.')); return; }
    diario = data;
    if (!data.length) { list.replaceChildren(el('li', { class: 'empty' }, 'Todavía no has puntuado ninguna botella. Empieza arriba.')); return; }
    // Las fotos son privadas: se piden enlaces temporales (1 hora) solo para el dueño.
    const rutas = data.map(b => b.photo_path).filter(Boolean);
    const fotos = new Map();
    if (rutas.length) {
      const { data: firmadas } = await sb.storage.from('fotos').createSignedUrls(rutas, 3600);
      (firmadas || []).forEach(f => f.signedUrl && fotos.set(f.path, f.signedUrl));
    }
    list.replaceChildren(...data.map(b => el('li', {},
      el('span', { class: 'sc', 'aria-label': 'Nota ' + b.score }, String(b.score)),
      el('div', { class: 'bd' },
        el('h3', {}, b.name),
        el('p', { class: 'meta' }, [b.kind, fecha(b.drunk_on), b.with_whom && 'con ' + b.with_whom, b.place && 'en ' + b.place].filter(Boolean).join(' · ')),
        b.notes && el('p', { class: 'nt' }, b.notes),
        fotos.get(b.photo_path) && el('a', { class: 'foto-diario', href: fotos.get(b.photo_path), target: '_blank', rel: 'noopener' },
          el('img', { src: fotos.get(b.photo_path), alt: 'Tu foto de ' + b.name, loading: 'lazy', width: 120, height: 150 }))
      ),
      el('button', { type: 'button', class: 'del', 'aria-label': 'Borrar ' + b.name, onclick: () => borrar(b) }, 'Borrar')
    )));
  }

  async function borrar(b) {
    if (!confirm('¿Borrar «' + b.name + '» de tu diario?')) return;
    const { error } = await sb.from('bottles').delete().eq('id', b.id);
    if (error) return alert('No se ha podido borrar: ' + error.message);
    if (b.photo_path) await sb.storage.from('fotos').remove([b.photo_path]);
    await Promise.all([cargarDiario(), cargarStats()]);
  }

  // Descargar el diario (CSV que se abre en Excel, Numbers o Google Sheets)
  $('[data-descargar]').addEventListener('click', () => {
    const cols = ['drunk_on', 'name', 'kind', 'score', 'with_whom', 'place', 'notes'];
    const head = ['Fecha', 'Botella', 'Tipo', 'Nota', 'Con quién', 'Dónde', 'Comentario'];
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = '﻿' + [head.map(q).join(';'), ...diario.map(b => cols.map(c => q(b[c])).join(';'))].join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'mi-diario-123bottles.csv' });
    document.body.append(a); a.click(); a.remove();
  });

  // ── Guardar perfil ──
  const fp = $('#f-perfil');
  fp.username.addEventListener('input', () => { fp.username.value = fp.username.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); });
  fp.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = fp.querySelector('.form-msg');
    const cambios = {
      display_name: fp.display_name.value.trim() || null,
      username: fp.username.value,
      bio: fp.bio.value.trim() || null,
      is_public: fp.is_public.checked
    };
    if (!/^[a-z0-9_]{3,20}$/.test(cambios.username)) return say(msg, 'El nombre de usuario debe tener 3–20 letras minúsculas, números o _.', 'err');
    say(msg, 'Guardando…');
    const { error } = await sb.from('profiles').update(cambios).eq('id', uid);
    if (error) return say(msg, error.code === '23505' ? 'Ese nombre de usuario ya está cogido.' : 'No se ha podido guardar: ' + error.message, 'err');
    say(msg, 'Perfil guardado.', 'ok');
    await cargarPerfil();
  });

  await Promise.all([cargarPerfil(), cargarDiario(), cargarLista()]);
})();
