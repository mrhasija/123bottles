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
    pintarMiQR();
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
    const url = location.origin + '/perfil.html?u=' + encodeURIComponent(perfil.username) + '&invita=1';
    if (!perfil.is_public) return say(msg, 'Tu perfil es privado. Hazlo público abajo, en «Mi perfil», para poder compartirlo.', 'err');
    if (navigator.share) {
      try { await navigator.share({ title: 'Mi diario en 123bottles', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); say(msg, 'Enlace copiado: ' + url, 'ok'); }
    catch { say(msg, 'Tu enlace: ' + url, 'ok'); }
  });

  // ── Mi código QR para invitar ──
  const urlPerfil = () => 'https://123bottles.com/perfil.html?u=' + encodeURIComponent(perfil.username) + '&invita=1';
  function pintarMiQR() {
    const sec = $('[data-qr-sec]'), msg = $('[data-qr-msg]');
    $('[data-qr-url]').textContent = urlPerfil().replace('https://', '');
    const ok = pintarQR($('[data-qr]'), urlPerfil());
    sec.classList.toggle('privado', !perfil.is_public);
    if (!ok) say(msg, 'No se ha podido dibujar el código. Recarga la página.', 'err');
    else if (!perfil.is_public) say(msg, 'Tu perfil es privado: quien escanee el código no podrá verlo. Hazlo público abajo, en «Mi perfil».', 'err');
    else say(msg, '');
  }
  $('[data-qr-descargar]').addEventListener('click', () => {
    if (!perfil) return;
    const a = el('a', { href: $('[data-qr]').toDataURL('image/png'), download: '123bottles-' + perfil.username + '-qr.png' });
    document.body.append(a); a.click(); a.remove();
  });
  $('[data-qr-copiar]').addEventListener('click', async () => {
    if (!perfil) return;
    const msg = $('[data-qr-msg]');
    try { await navigator.clipboard.writeText(urlPerfil()); say(msg, 'Enlace copiado. Pégalo en WhatsApp, Instagram o donde quieras.', 'ok'); }
    catch { say(msg, 'Tu enlace: ' + urlPerfil(), 'ok'); }
  });

  // ── Añadir botella ──
  const fb = $('#f-botella');
  KINDS.forEach(k => fb.kind.append(el('option', { value: k }, NOMBRE_KIND[k] || k[0].toUpperCase() + k.slice(1))));
  fb.drunk_on.value = new Date().toISOString().slice(0, 10);
  const medidorNota = montarMedidorNota($('[data-medidor-nota]'));

  // ── Perfil de sabor (opcional): tres escalas del 1 al 5 y aromas ──
  const saborBox = $('[data-sabor-barras]');
  const aromasBox = $('[data-aromas]');
  // Las barras y los aromas cambian según el tipo de bebida; se conserva lo ya marcado.
  function pintarSabor() {
    const tipo = fb.kind.value;
    const antes = Object.fromEntries(['cuerpo', 'dulzor', 'acidez'].map(c => [c, fb.querySelector('input[name=' + c + ']:checked')?.value]));
    saborBox.replaceChildren(...saborPara(tipo).map(([campo, bajo, alto]) => el('fieldset', { class: 'escala' },
      el('legend', {}, bajo + ' ↔ ' + alto),
      el('span', { class: 'ext', 'aria-hidden': 'true' }, bajo),
      el('div', { class: 'puntos' }, [1, 2, 3, 4, 5].map(v => el('label', {},
        el('input', { type: 'radio', name: campo, value: v, checked: String(v) === antes[campo], 'aria-label': v === 1 ? bajo : v === 5 ? alto : v + ' de 5' }),
        el('span', { 'aria-hidden': 'true' })))),
      el('span', { class: 'ext', 'aria-hidden': 'true' }, alto))));
    const marcados = new Set([...aromasBox.querySelectorAll('input:checked')].map(i => i.value));
    const lista = aromasPara(tipo);
    const extra = [...marcados].filter(a => !lista.includes(a));
    aromasBox.replaceChildren(...[...lista, ...extra].map(a => el('label', {},
      el('input', { type: 'checkbox', name: 'aroma', value: a, checked: marcados.has(a) }),
      el('span', {}, iconoOpcion('aromas', a, AROMAS_POR.vino.includes(a)), a))));
    limitarAromas();
  }
  function limitarAromas() {
    const n = aromasBox.querySelectorAll('input:checked').length;
    aromasBox.querySelectorAll('input:not(:checked)').forEach(i => { i.disabled = n >= 8; });
  }
  aromasBox.addEventListener('change', limitarAromas);
  // Con qué la maridaste: hasta 6 opciones.
  const maridajeBox = $('[data-maridaje]');
  const limitarMaridaje = () => {
    const n = maridajeBox.querySelectorAll('input:checked').length;
    maridajeBox.querySelectorAll('input:not(:checked)').forEach(i => { i.disabled = n >= 6; });
  };
  maridajeBox.replaceChildren(...MARIDAJES.map(m => el('label', {}, el('input', { type: 'checkbox', name: 'maridaje', value: m }), el('span', {}, iconoOpcion('maridaje', m, true), m))));
  maridajeBox.addEventListener('change', limitarMaridaje);
  fb.kind.addEventListener('change', pintarSabor);
  pintarSabor();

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
      const { data, error } = await sb.functions.invoke('RECONOCER', {
        body: { imagen: await aBase64(pequena) },
        // La función se creó en Supabase con el nombre en mayúsculas; se llama con la clave pública del proyecto.
        headers: { Authorization: 'Bearer ' + SUPABASE_KEY }
      });
      if (n !== pedidoIA || !fotoBlob) return;
      if (error || !data) throw error || new Error('sin datos');
      if (!data.nombre) {
        fotoEstado.className = 'foto-estado';
        fotoEstado.textContent = 'No he podido leer la etiqueta. Escribe el nombre abajo.';
        return;
      }
      if (!KINDS.includes(data.tipo)) {
        fotoEstado.className = 'foto-estado';
        fotoEstado.textContent = 'Parece «' + data.nombre + '», y de momento 123bottles es solo de vinos. Pronto añadiremos más bebidas.';
        return;
      }
      const libre = !nombre.value.trim() || nombre.value === nombrePuestoPorIA;
      if (libre) {
        // Si la IA lee el año en la etiqueta, va a la casilla «Añada».
        const año = data.nombre.match(/\s*\b(19\d{2}|20\d{2})\b\s*$/);
        if (año) { data.nombre = data.nombre.slice(0, año.index).trim(); fb.anada.value = año[1]; }
        nombre.value = data.nombre; nombrePuestoPorIA = data.nombre;
        if (KINDS.includes(data.tipo)) { fb.kind.value = data.tipo; pintarSabor(); }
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
    if (KINDS.includes(o.tipo)) { fb.kind.value = o.tipo; pintarSabor(); }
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

  // ── Etiquetar socios en «Con quién»: escribe @ y elige; les llega una invitación para puntuarla ──
  const conQuien = fb.with_whom;
  const etiquetadosBox = $('[data-etiquetados]');
  const etiquetados = new Map(); // id → username
  const cajaU = el('ul', { class: 'sugerencias', id: 'w-sug', role: 'listbox', hidden: true });
  conQuien.closest('.field').append(cajaU);
  conQuien.setAttribute('role', 'combobox'); conQuien.setAttribute('aria-autocomplete', 'list');
  conQuien.setAttribute('aria-controls', 'w-sug'); conQuien.setAttribute('aria-expanded', 'false');
  let socios = [], activoU = -1, pedidoU = 0, esperaU = null;
  function pintarEtiquetados() {
    $('[data-compartir-sitio]').hidden = !etiquetados.size;
    etiquetadosBox.replaceChildren(...[...etiquetados].map(([id, u]) => el('li', {}, '@' + u,
      el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar a @' + u, onclick: () => { etiquetados.delete(id); pintarEtiquetados(); } }, '✕'))));
  }
  function cerrarU() { cajaU.hidden = true; activoU = -1; conQuien.setAttribute('aria-expanded', 'false'); conQuien.removeAttribute('aria-activedescendant'); }
  function elegirU(i) {
    const p = socios[i]; if (!p) return;
    conQuien.value = conQuien.value.replace(/@([a-z0-9_]*)$/i, '@' + p.username + ' ');
    if (etiquetados.size < 5) etiquetados.set(p.id, p.username);
    pintarEtiquetados(); cerrarU(); conQuien.focus();
  }
  function marcarU(i) {
    activoU = (i + socios.length) % socios.length;
    [...cajaU.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === activoU)));
    conQuien.setAttribute('aria-activedescendant', 'w-sug-' + activoU);
  }
  conQuien.addEventListener('input', () => {
    clearTimeout(esperaU);
    const m = conQuien.value.match(/@([a-z0-9_]{1,20})$/i);
    if (!m) return cerrarU();
    const n = ++pedidoU;
    esperaU = setTimeout(async () => {
      const { data } = await sb.from('profiles').select('id,username,display_name').ilike('username', m[1].toLowerCase() + '%').neq('id', uid).limit(6);
      if (n !== pedidoU) return;
      socios = data || [];
      if (!socios.length) return cerrarU();
      cajaU.replaceChildren(...socios.map((p, i) => el('li', { role: 'option', id: 'w-sug-' + i, 'aria-selected': 'false', onmousedown: e => { e.preventDefault(); elegirU(i); } },
        el('span', { class: 'sug-ico', 'aria-hidden': 'true' }, '👤'),
        el('span', { class: 'sug-t' }, el('strong', {}, '@' + p.username), p.display_name ? el('small', {}, p.display_name) : null))));
      activoU = -1; cajaU.hidden = false; conQuien.setAttribute('aria-expanded', 'true');
    }, 180);
  });
  conQuien.addEventListener('blur', cerrarU);
  conQuien.addEventListener('keydown', e => {
    if (cajaU.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); marcarU(activoU + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marcarU(activoU - 1); }
    else if (e.key === 'Enter' && activoU >= 0) { e.preventDefault(); elegirU(activoU); }
    else if (e.key === 'Escape') cerrarU();
  });

  // ── Editar una botella del diario: se carga en el formulario y al guardar se cambia en vez de añadir otra ──
  let editando = null;
  const tituloForm = $('[data-form-titulo]'), botonGuardar = $('[data-guardar]'), botonCancelar = $('[data-cancelar-edicion]');
  function vaciarFormulario() {
    fb.reset(); medidorNota.limpiar(); quitarFoto(); $('[data-sabor]').open = false; pintarSabor(); limitarMaridaje();
    etiquetados.clear(); pintarEtiquetados();
    delete fb.dataset.ref; delete fb.dataset.invitacion;
    fb.drunk_on.value = new Date().toISOString().slice(0, 10);
  }
  function salirEdicion() {
    editando = null;
    tituloForm.textContent = 'Añadir botella'; botonGuardar.textContent = 'Guardar en mi diario'; botonCancelar.hidden = true;
  }
  function editar(b) {
    vaciarFormulario();
    editando = b;
    tituloForm.textContent = 'Editar botella'; botonGuardar.textContent = 'Guardar cambios'; botonCancelar.hidden = false;
    fb.name.value = b.name || '';
    fb.anada.value = b.anada || '';
    if (KINDS.includes(b.kind)) fb.kind.value = b.kind;
    pintarSabor();
    fb.drunk_on.value = b.drunk_on;
    medidorNota.poner(Number(b.score));
    ['cuerpo', 'dulzor', 'acidez'].forEach(c => { const i = b[c] && fb.querySelector('input[name=' + c + '][value="' + b[c] + '"]'); if (i) i.checked = true; });
    listaAromas(b.aromas).forEach(a => { const i = [...aromasBox.querySelectorAll('input')].find(x => x.value === a); if (i) i.checked = true; });
    limitarAromas();
    if (b.cuerpo || b.dulzor || b.acidez || b.aromas) $('[data-sabor]').open = true;
    listaAromas(b.maridaje).forEach(m => { const i = [...maridajeBox.querySelectorAll('input')].find(x => x.value === m); if (i) i.checked = true; });
    limitarMaridaje();
    fb.notes.value = b.notes || '';
    fb.resena_publica.checked = !!b.resena_publica;
    fb.with_whom.value = b.with_whom || '';
    fb.place.value = b.place || '';
    fb.precio.value = b.precio != null ? numES(Number(b.precio).toFixed(2)) : '';
    if (b.ref_id) fb.dataset.ref = b.ref_id;
    say(fb.querySelector('.form-msg'), 'Cambia lo que quieras de «' + b.name + '» y pulsa «Guardar cambios».' + (b.photo_path ? ' Si no eliges otra foto, se queda la que tenías.' : ''));
    $('#anadir').scrollIntoView({ behavior: 'smooth', block: 'start' });
    medidorNota.enfocar();
  }
  botonCancelar.addEventListener('click', () => { vaciarFormulario(); salirEdicion(); say(fb.querySelector('.form-msg'), ''); });

  fb.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = fb.querySelector('.form-msg');
    const score = fb.score.value;
    if (!fb.name.value.trim()) { fb.name.focus(); return say(msg, 'Escribe el nombre de la botella.', 'err'); }
    if (!score) return say(msg, 'Ponle tu nota: arrastra la barra de «Tu nota».', 'err');
    say(msg, 'Guardando…');
    const fila = {
      name: fb.name.value.trim(), kind: fb.kind.value, score: Number(score), drunk_on: fb.drunk_on.value,
      with_whom: fb.with_whom.value.trim() || null, place: fb.place.value.trim() || null, notes: fb.notes.value.trim() || null
    };
    if (!cartaLista) cartaLista = (await cargarCarta())[0];
    const extra = {
      ref_id: fb.dataset.ref || refPorNombre(fila.name, cartaLista),
      cuerpo: Number(fb.cuerpo.value) || null, dulzor: Number(fb.dulzor.value) || null, acidez: Number(fb.acidez.value) || null,
      aromas: [...aromasBox.querySelectorAll('input:checked')].map(i => i.value),
      resena_publica: fb.resena_publica.checked && !!fila.notes
    };
    extra.aromas = extra.aromas.length ? extra.aromas.join(',') : null;
    const maridaje = [...maridajeBox.querySelectorAll('input:checked')].map(i => i.value).join(',');
    const precioTxt = fb.precio.value.trim().replace(/\s*€\s*/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    const precio = precioTxt ? Number(precioTxt) : null;
    if (precioTxt && !(precio >= 0 && precio < 100000)) return say(msg, 'Escribe el precio solo con números, por ejemplo 24,50 (o déjalo vacío).', 'err');
    const anada = Number(fb.anada.value);
    if (fb.anada.value && !(anada >= 1900 && anada <= new Date().getFullYear())) {
      return say(msg, 'La añada tiene que ser un año entre 1900 y ' + new Date().getFullYear() + ' (o déjala vacía).', 'err');
    }
    if (fotoBlob) {
      say(msg, 'Subiendo la foto…');
      const ruta = uid + '/' + crypto.randomUUID() + '.jpg';
      const { error: ef } = await sb.storage.from('fotos').upload(ruta, fotoBlob, { contentType: 'image/jpeg' });
      if (ef) return say(msg, 'No se ha podido subir la foto (' + ef.message + '). Quítala para guardar sin foto.', 'err');
      fila.photo_path = ruta;
      say(msg, 'Guardando…');
    }
    // Si la base de datos todavía no tiene las columnas nuevas, se guarda sin ellas (primero sin la añada, luego sin lo demás).
    const falta = e => e && (e.code === 'PGRST204' || e.code === '42703');
    const edit = editando;
    // Al editar se guardan también los vacíos (para poder borrar la añada o el maridaje).
    const nuevos = edit ? { anada: anada || null, maridaje: maridaje || null, precio } : { ...(anada ? { anada } : {}), ...(maridaje ? { maridaje } : {}), ...(precio != null ? { precio } : {}) };
    const guardar = datos => edit
      ? sb.from('bottles').update(datos).eq('id', edit.id).select('id').single()
      : sb.from('bottles').insert(datos).select('id').single();
    let { data: nueva, error } = await guardar({ ...fila, ...extra, ...nuevos });
    if (falta(error) && 'precio' in nuevos) { delete nuevos.precio; ({ data: nueva, error } = await guardar({ ...fila, ...extra, ...nuevos })); }
    if (falta(error) && 'maridaje' in nuevos) { delete nuevos.maridaje; ({ data: nueva, error } = await guardar({ ...fila, ...extra, ...nuevos })); }
    if (falta(error) && 'anada' in nuevos) ({ data: nueva, error } = await guardar({ ...fila, ...extra }));
    if (falta(error)) ({ data: nueva, error } = await guardar(fila));
    if (error) {
      if (fila.photo_path) await sb.storage.from('fotos').remove([fila.photo_path]);
      // La base de datos aún no acepta medios puntos (falta pegar el SQL nuevo en Supabase).
      if (error.code === '22P02' && !Number.isInteger(fila.score)) return say(msg, 'Los medios puntos aún no están activados. De momento pon una nota entera.', 'err');
      return say(msg, 'No se ha podido guardar: ' + error.message, 'err');
    }
    if (edit && fila.photo_path && edit.photo_path) await sb.storage.from('fotos').remove([edit.photo_path]);
    // Avisar a los socios etiquetados en «Con quién»
    let avisados = [];
    if (etiquetados.size && nueva) {
      // Nunca se comparten la nota ni el comentario; el sitio, solo si se ha marcado la casilla.
      const sitio = fb.compartir_sitio.checked ? fila.place : null;
      const filas = [...etiquetados.keys()].map(para => ({ para, bottle_id: nueva.id, name: fila.name, kind: fila.kind, ref_id: extra.ref_id, drunk_on: fila.drunk_on, ...(sitio ? { place: sitio } : {}) }));
      let { error: ei } = await sb.from('invitaciones').insert(filas);
      if (ei && sitio && (ei.code === 'PGRST204' || ei.code === '42703')) ({ error: ei } = await sb.from('invitaciones').insert(filas.map(({ place, ...f }) => f)));
      if (!ei) avisados = [...etiquetados.values()];
    }
    // Si venía de una invitación, ya está respondida
    if (fb.dataset.invitacion) { await sb.from('invitaciones').delete().eq('id', fb.dataset.invitacion); delete fb.dataset.invitacion; cargarInvitaciones(); }
    // Si venía de «Mi bodega», ya la ha abierto: sale de la bodega.
    const deLista = !edit && fb.dataset.ref;
    if (deLista) await sb.from('por_descorchar').delete().eq('ref_id', deLista).eq('user_id', uid);
    vaciarFormulario(); salirEdicion();
    say(msg, (edit ? 'Cambios guardados.' : deLista ? 'Probada y guardada en tu diario.' : 'Guardada en tu diario.') +
      (avisados.length ? ' Hemos avisado a ' + avisados.map(u => '@' + u).join(', ') + ' para que la puntúe.' : ''), 'ok');
    await Promise.all([cargarDiario(), cargarStats(), deLista && cargarLista()]);
  });

  // ── Mi bodega ──
  let carta = new Map();
  async function cargarLista() {
    const box = $('[data-lista]');
    if (!carta.size) carta = (await cargarCarta())[1];
    const { data, error } = await sb.from('por_descorchar').select('ref_id').order('created_at', { ascending: false });
    if (error) { box.replaceChildren(el('p', { class: 'small' }, 'Tu bodega estará disponible muy pronto.')); return; }
    const refs = data.map(x => carta.get(x.ref_id)).filter(Boolean);
    if (!refs.length) {
      box.replaceChildren(el('p', { class: 'small vacia' }, 'Tu bodega está vacía. Entra en ', el('a', { href: '/carta.html' }, 'La Biblioteca'), ' y pulsa «+ La Bodega» en las que te apetezcan.'));
      return;
    }
    box.replaceChildren(...refs.map(r => fichaRef(r,
      el('button', { type: 'button', class: 'pill wax mini', onclick: () => probada(r) }, '¡Ya la he probado!'),
      el('button', { type: 'button', class: 'linkish', onclick: () => quitar(r) }, 'Quitar')
    )));
  }

  function probada(r) {
    fb.name.value = r.nombre;
    if (KINDS.includes(r.tipo)) { fb.kind.value = r.tipo; pintarSabor(); }
    fb.dataset.ref = r.id;
    say(fb.querySelector('.form-msg'), 'Ponle tu nota a «' + r.nombre + '» y guárdala.');
    $('#anadir').scrollIntoView({ behavior: 'smooth', block: 'start' });
    medidorNota.enfocar();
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
    pintarGustos();
    if (!data.length) { list.replaceChildren(el('li', { class: 'empty' }, 'Todavía no has puntuado ninguna botella. Empieza arriba.')); return; }
    // Las fotos son privadas: se piden enlaces temporales (1 hora) solo para el dueño.
    const rutas = data.map(b => b.photo_path).filter(Boolean);
    const fotos = new Map();
    if (rutas.length) {
      const { data: firmadas } = await sb.storage.from('fotos').createSignedUrls(rutas, 3600);
      (firmadas || []).forEach(f => f.signedUrl && fotos.set(f.path, f.signedUrl));
    }
    if (!carta.size) carta = (await cargarCarta())[1];
    list.replaceChildren(...data.map(b => el('li', { class: 'eval' },
      columnaExpertos(refDeBotella(b, carta)),
      el('div', { class: 'bd' },
        el('h3', {}, b.ref_id ? el('a', { href: '/botella.html?id=' + encodeURIComponent(b.ref_id) }, b.name) : b.name),
        el('p', { class: 'meta' }, [b.kind, b.anada && 'añada ' + b.anada, fecha(b.drunk_on), b.precio != null && euros(b.precio), b.with_whom && 'con ' + b.with_whom, b.place && 'en ' + b.place].filter(Boolean).join(' · ')),
        b.notes && el('p', { class: 'nt' }, b.notes, b.resena_publica ? el('small', { class: 'pub' }, ' · reseña pública') : null),
        listaAromas(b.aromas).length ? el('ul', { class: 'etiquetas mini' }, listaAromas(b.aromas).map(a => el('li', {}, a))) : null,
        b.maridaje && el('p', { class: 'maridado' }, '🍽 Con ' + listaAromas(b.maridaje).join(', ')),
        el('p', { class: 'acc-fila' },
          el('button', { type: 'button', class: 'del editar', 'aria-label': 'Editar ' + b.name, onclick: () => editar(b) }, 'Editar'),
          el('button', { type: 'button', class: 'del', 'aria-label': 'Borrar ' + b.name, onclick: () => borrar(b) }, 'Borrar'))
      ),
      el('div', { class: 'col-nota' }, fotoBotella(b, fotos.get(b.photo_path), refDeBotella(b, carta)), barraNota(b.score), notaSocio(b.score, 'Tu nota'), el('span', { class: 'palabra-nota' }, palabraNota(b.score)))
    )));
  }

  // Foto bajo la nota: la que subió el socio o, si no hay, la de La Biblioteca.
  function fotoBotella(b, propia, ref) {
    const src = propia || (ref && ref.imagen);
    if (!src) return null;
    return el('a', { class: 'foto-nota' + (propia ? ' propia' : ''), href: propia || '/botella.html?id=' + encodeURIComponent(ref.id),
      target: propia ? '_blank' : null, rel: propia ? 'noopener' : null, title: propia ? 'Tu foto' : 'Foto de La Biblioteca' },
      el('img', { src, alt: (propia ? 'Tu foto de ' : '') + b.name, loading: 'lazy', width: 96, height: 120 }));
  }

  // ── Te han etiquetado: botellas que otros socios han bebido contigo ──
  async function cargarInvitaciones() {
    const sec = $('[data-inv-sec]'), list = $('[data-invitaciones]');
    const { data, error } = await sb.from('invitaciones_mias').select('*').order('created_at', { ascending: false });
    if (error || !data.length) { sec.hidden = true; return; }
    list.replaceChildren(...data.map(inv => el('li', {},
      el('span', { class: 'sc', 'aria-hidden': 'true' }, '?'),
      el('div', { class: 'bd' },
        el('p', { class: 'quien' }, el('a', { href: '/perfil.html?u=' + encodeURIComponent(inv.de_usuario) }, '@' + inv.de_usuario), ' te ha etiquetado en'),
        el('h3', {}, inv.name),
        el('p', { class: 'meta' }, [inv.kind, fecha(inv.drunk_on), inv.place && 'en ' + inv.place].filter(Boolean).join(' · ')),
        el('div', { class: 'ref-acc' },
          el('button', { type: 'button', class: 'pill wax mini', onclick: () => puntuarInvitacion(inv) }, 'Ponerle nota'),
          el('button', { type: 'button', class: 'linkish', onclick: async () => { await sb.from('invitaciones').delete().eq('id', inv.id); cargarInvitaciones(); } }, 'Descartar')))
    )));
    sec.hidden = false;
  }

  function puntuarInvitacion(inv) {
    fb.name.value = inv.name;
    if (KINDS.includes(inv.kind)) { fb.kind.value = inv.kind; pintarSabor(); }
    fb.drunk_on.value = inv.drunk_on;
    fb.with_whom.value = '@' + inv.de_usuario;
    fb.place.value = inv.place || '';
    if (inv.ref_id) fb.dataset.ref = inv.ref_id;
    fb.dataset.invitacion = inv.id;
    say(fb.querySelector('.form-msg'), 'Ponle tu nota a «' + inv.name + '» y guárdala.');
    $('#anadir').scrollIntoView({ behavior: 'smooth', block: 'start' });
    medidorNota.enfocar();
  }

  // ── Tus gustos: resumen de tu diario ──
  function pintarGustos() {
    const sec = $('[data-gustos-sec]'), box = $('[data-gustos]');
    if (diario.length < 2) { sec.hidden = true; return; }
    const porTipo = new Map();
    diario.forEach(b => { const t = porTipo.get(b.kind) || []; t.push(b.score); porTipo.set(b.kind, t); });
    const media = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    const tipos = [...porTipo].map(([t, xs]) => ({ t, n: xs.length, m: media(xs) })).sort((a, b) => b.n - a.n);
    const favorito = [...tipos].sort((a, b) => b.m - a.m || b.n - a.n)[0];
    const cuenta = new Map();
    diario.forEach(b => listaAromas(b.aromas).forEach(a => cuenta.set(a, (cuenta.get(a) || 0) + 1)));
    const aromasTop = [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const mejor = [...diario].sort((a, b) => b.score - a.score)[0];
    const r1 = n => numES(Math.round(n * 10) / 10);
    poner(box,
      el('div', { class: 'gusto' }, el('small', {}, 'Lo que más bebes'), el('strong', {}, tipos[0].t), el('span', {}, tipos[0].n + (tipos[0].n === 1 ? ' botella' : ' botellas'))),
      el('div', { class: 'gusto' }, el('small', {}, 'Lo que mejor puntúas'), el('strong', {}, favorito.t), el('span', {}, 'media ' + r1(favorito.m))),
      el('div', { class: 'gusto' }, el('small', {}, 'Tu número 1'), el('strong', {}, mejor.name), el('span', {}, 'un ' + numES(mejor.score))),
      aromasTop.length ? el('div', { class: 'gusto ancho' }, el('small', {}, 'Tus aromas'),
        el('ul', { class: 'etiquetas mini' }, aromasTop.map(([a, n]) => el('li', {}, a, el('small', {}, ' ×' + n))))) : null,
      el('div', { class: 'gusto ancho' }, el('small', {}, 'Por tipo'),
        el('ul', { class: 'por-tipo' }, tipos.map(x => el('li', {}, el('span', {}, x.t), el('span', { class: 'barrita', style: '--p:' + (x.m * 10) + '%' }), el('span', {}, r1(x.m))))))
    );
    sec.hidden = false;
  }

  // ── Tus amigos: lo último de los socios que sigues, con «¡Salud!» ──
  async function cargarMuro() {
    const list = $('[data-muro]');
    if (!carta.size) carta = (await cargarCarta())[1];
    const { data, error } = await sb.from('muro').select('*').order('created_at', { ascending: false }).limit(30);
    if (error || !data.length) {
      list.replaceChildren(el('li', { class: 'empty' }, 'Aún no sigues a nadie. Entra en el perfil de un socio (desde ', el('a', { href: '/ranking.html' }, 'Socios'), ') y pulsa «Seguir».'));
      return;
    }
    list.replaceChildren(...data.map(m => {
      const salud = el('button', { type: 'button', class: 'salud', 'aria-pressed': String(m.mio) }, '');
      const pintar = () => { salud.textContent = '🥂 ¡Salud!' + (m.salud ? ' · ' + m.salud : ''); salud.setAttribute('aria-pressed', String(m.mio)); salud.classList.toggle('on', m.mio); };
      salud.addEventListener('click', async () => {
        salud.disabled = true;
        const { error: e } = m.mio
          ? await sb.from('brindis').delete().eq('bottle_id', m.id).eq('user_id', uid)
          : await sb.from('brindis').insert({ bottle_id: m.id });
        salud.disabled = false;
        if (e) return;
        m.salud += m.mio ? -1 : 1; m.mio = !m.mio; pintar();
      });
      pintar();
      return el('li', { class: 'eval' },
        columnaExpertos(refDeBotella(m, carta)),
        el('div', { class: 'bd' },
          el('p', { class: 'quien' }, el('a', { href: '/perfil.html?u=' + encodeURIComponent(m.username) }, '@' + m.username), ' ha probado'),
          el('h3', {}, m.ref_id ? el('a', { href: '/botella.html?id=' + encodeURIComponent(m.ref_id) }, m.name) : m.name),
          el('p', { class: 'meta' }, [m.kind, m.anada && 'añada ' + m.anada, fecha(m.drunk_on)].filter(Boolean).join(' · ')),
          m.resena && el('p', { class: 'nt' }, m.resena),
          salud),
        notaSocio(m.score, '@' + m.username));
    }));
  }

  async function borrar(b) {
    if (!confirm('¿Borrar «' + b.name + '» de tu diario?')) return;
    const { error } = await sb.from('bottles').delete().eq('id', b.id);
    if (error) return alert('No se ha podido borrar: ' + error.message);
    if (b.photo_path) await sb.storage.from('fotos').remove([b.photo_path]);
    if (editando && editando.id === b.id) { vaciarFormulario(); salirEdicion(); say(fb.querySelector('.form-msg'), ''); }
    await Promise.all([cargarDiario(), cargarStats()]);
  }

  // Descargar el diario (CSV que se abre en Excel, Numbers o Google Sheets)
  $('[data-descargar]').addEventListener('click', () => {
    const cols = ['drunk_on', 'name', 'anada', 'kind', 'score', 'precio', 'with_whom', 'place', 'maridaje', 'notes'];
    const head = ['Fecha', 'Botella', 'Añada', 'Tipo', 'Nota', 'Precio', 'Con quién', 'Dónde', 'Maridaje', 'Comentario'];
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

  // Llegó por el QR o el enlace de un socio: ahora le sigue.
  const invitadoPor = await aplicarInvitacion(uid);
  await Promise.all([cargarPerfil(), cargarDiario(), cargarLista(), cargarMuro(), cargarInvitaciones()]);
  if (invitadoPor) say($('[data-share-msg]'), 'Ya sigues a @' + invitadoPor + ', que te invitó a 123bottles. Verás lo que prueba en «Tus amigos».', 'ok');

  // Viene de «¡La he probado!» en la ficha de una botella
  const refURL = new URLSearchParams(location.search).get('ref');
  if (refURL) {
    if (!carta.size) carta = (await cargarCarta())[1];
    const r = carta.get(refURL);
    if (r) probada(r);
    history.replaceState(null, '', '/panel.html');
  }
})();
