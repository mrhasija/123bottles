// 123bottles — cuentas de usuario (Supabase). Lo usan entrar, panel, perfil y ranking.
// Rellena estos dos datos con los de tu proyecto: Supabase → Project Settings → API.
// La clave «anon / publishable» es pública a propósito: la seguridad la ponen las reglas de supabase/esquema.sql.
const SUPABASE_URL = 'https://prhboimgezaplrnaglkq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_XbyMQ_Zcb6Uee_TlZZpAPA_kkal2jc8';

const KINDS = ['vino tinto', 'vino blanco', 'rosado', 'espumoso', 'whisky', 'ron', 'ginebra', 'cerveza', 'otro'];

// Supabase borra del enlace los datos de acceso al cargar; guardamos cómo llegó el usuario.
const HASH_AL_CARGAR = location.hash;

const sb = (SUPABASE_URL && SUPABASE_KEY && window.supabase)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

// Crea un elemento con texto (nunca HTML), para que lo que escriben los usuarios no pueda romper la página.
function el(tag, attrs, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) n.append(c);
  return n;
}

function say(box, text, kind) {
  box.textContent = text || '';
  box.className = 'form-msg' + (kind ? ' ' + kind : '');
}

// «Socio nº 1 (fundador)»: el número 1 es el fundador de 123bottles.
function socioTxt(n) {
  return n ? 'Socio nº ' + n + (n === 1 ? ' (fundador)' : '') : '';
}

function fecha(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

function sinCuentas(main) {
  main.replaceChildren(
    el('h1', {}, 'Muy pronto'),
    el('p', { class: 'lead' }, 'Las cuentas de 123bottles abren en breve. Mientras tanto, apúntate en la portada y te avisamos.'),
    el('p', { class: 'ctas' }, el('a', { class: 'pill wax', href: '/#unete' }, 'Avisadme'))
  );
}

// Enlace «Entrar» / «Mi panel» en la cabecera según haya sesión.
async function marcarCabecera() {
  const link = document.querySelector('[data-cuenta]');
  if (!link || !sb) return;
  const { data } = await sb.auth.getSession();
  if (data.session) { link.textContent = 'Mi panel'; link.href = '/panel.html'; }
}
document.addEventListener('DOMContentLoaded', marcarCabecera);

// ── La Biblioteca y «Mi bar» ──
// El catálogo vive en /referencias.json (lo editamos nosotros). Devuelve [lista, mapa por id].
async function cargarCarta() {
  try {
    const r = await fetch('/referencias.json', { cache: 'no-cache' });
    const lista = await r.json();
    return [lista, new Map(lista.map(x => [x.id, x]))];
  } catch { return [[], new Map()]; }
}

// Ficha de una botella de La Biblioteca, con los botones que se le pasen.
function fichaRef(ref, ...acciones) {
  return el('article', { class: 'ref', 'data-tipo': ref.tipo },
    ref.imagen && el('figure', { class: 'ref-img' },
      el('img', { src: ref.imagen, alt: ref.nombre, loading: 'lazy', width: 400, height: 500 }),
      ref.credito && el('figcaption', {}, ref.fuente ? el('a', { href: ref.fuente, target: '_blank', rel: 'noopener' }, ref.credito) : ref.credito)
    ),
    el('p', { class: 'ref-tipo' }, ref.tipo),
    el('h3', {}, ref.nombre),
    ref.origen && el('p', { class: 'ref-origen' }, ref.origen),
    ref.texto && el('p', { class: 'ref-texto' }, ref.texto),
    ref.datos && ref.datos.length && el('ul', { class: 'ref-datos' }, ref.datos.map(d => el('li', {}, d))),
    ref.ficha && el('a', { class: 'ref-ficha', href: ref.ficha, target: '_blank', rel: 'noopener' }, (ref.fichaTexto || 'Ficha de cata') + ' ↗'),
    acciones.length ? el('div', { class: 'ref-acc' }, acciones) : null
  );
}
