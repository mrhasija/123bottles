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
    $('[data-handle]').textContent = '@' + perfil.username + (perfil.member_no ? ' · Socio nº ' + perfil.member_no : '');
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
    const { error } = await sb.from('bottles').insert(fila);
    if (error) return say(msg, 'No se ha podido guardar: ' + error.message, 'err');
    // Si venía de «Por descorchar», ya está descorchada: sale de la lista.
    const deLista = fb.dataset.ref;
    if (deLista) { await sb.from('por_descorchar').delete().eq('ref_id', deLista).eq('user_id', uid); delete fb.dataset.ref; }
    fb.reset(); fb.drunk_on.value = new Date().toISOString().slice(0, 10);
    say(msg, deLista ? 'Descorchada y guardada en tu diario.' : 'Guardada en tu diario.', 'ok');
    await Promise.all([cargarDiario(), cargarStats(), deLista && cargarLista()]);
  });

  // ── Por descorchar ──
  let carta = new Map();
  async function cargarLista() {
    const box = $('[data-lista]');
    if (!carta.size) carta = (await cargarCarta())[1];
    const { data, error } = await sb.from('por_descorchar').select('ref_id').order('created_at', { ascending: false });
    if (error) { box.replaceChildren(el('p', { class: 'small' }, 'Tu lista estará disponible muy pronto.')); return; }
    const refs = data.map(x => carta.get(x.ref_id)).filter(Boolean);
    if (!refs.length) {
      box.replaceChildren(el('p', { class: 'small vacia' }, 'Tu lista está vacía. Entra en ', el('a', { href: '/carta.html' }, 'La Carta'), ' y pulsa «+ Por descorchar» en las que te apetezcan.'));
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
    list.replaceChildren(...data.map(b => el('li', {},
      el('span', { class: 'sc', 'aria-label': 'Nota ' + b.score }, String(b.score)),
      el('div', { class: 'bd' },
        el('h3', {}, b.name),
        el('p', { class: 'meta' }, [b.kind, fecha(b.drunk_on), b.with_whom && 'con ' + b.with_whom, b.place && 'en ' + b.place].filter(Boolean).join(' · ')),
        b.notes && el('p', { class: 'nt' }, b.notes)
      ),
      el('button', { type: 'button', class: 'del', 'aria-label': 'Borrar ' + b.name, onclick: () => borrar(b) }, 'Borrar')
    )));
  }

  async function borrar(b) {
    if (!confirm('¿Borrar «' + b.name + '» de tu diario?')) return;
    const { error } = await sb.from('bottles').delete().eq('id', b.id);
    if (error) return alert('No se ha podido borrar: ' + error.message);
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
