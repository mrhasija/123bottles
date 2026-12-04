// 123bottles — cuentas de usuario (Supabase). Lo usan entrar, panel, perfil y ranking.
// Rellena estos dos datos con los de tu proyecto: Supabase → Project Settings → API.
// La clave «anon / publishable» es pública a propósito: la seguridad la ponen las reglas de supabase/esquema.sql.
const SUPABASE_URL = 'https://prhboimgezaplrnaglkq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_XbyMQ_Zcb6Uee_TlZZpAPA_kkal2jc8';

// De momento 123bottles es solo de vinos. Para abrir destilados o cervezas, añade aquí 'whisky', 'ron', 'ginebra' o 'cerveza'
// (la base de datos ya los acepta). 'otro' es «Otro vino»: generosos, dulces…
const KINDS = ['vino tinto', 'vino blanco', 'rosado', 'espumoso', 'otro'];
const NOMBRE_KIND = { otro: 'Otro vino (generoso, dulce…)' };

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

// Cambia el contenido de una caja saltándose los huecos vacíos (null/false), para que no salga escrito «null».
function poner(box, ...hijos) {
  box.replaceChildren(...hijos.flat().filter(x => x != null && x !== false));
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

// ── Invitaciones por QR o enlace ──
// Quien abre el perfil de un socio sin tener sesión queda «invitado» por él (se guarda en este navegador).
// Al entrar o crear su cuenta, el panel le hace seguir a ese socio automáticamente.
const CLAVE_INVITA = '123bottles-invita';
function guardarInvitacion(username) {
  try { localStorage.setItem(CLAVE_INVITA, JSON.stringify({ u: username, t: Date.now() })); } catch {}
}
// Devuelve el @usuario al que ha empezado a seguir (o null).
async function aplicarInvitacion(uid) {
  let inv = null;
  try { inv = JSON.parse(localStorage.getItem(CLAVE_INVITA) || 'null'); localStorage.removeItem(CLAVE_INVITA); } catch {}
  if (!sb || !inv || !/^[a-z0-9_]{3,20}$/.test(inv.u || '') || Date.now() - inv.t > 30 * 864e5) return null;
  const { data: p } = await sb.from('profiles').select('id,username').eq('username', inv.u).maybeSingle();
  if (!p || p.id === uid) return null;
  const { error } = await sb.from('seguimientos').insert({ seguido: p.id });
  return !error || error.code === '23505' ? p.username : null;
}

// Pinta un código QR en un <canvas> (con la librería qrcode-generator). Devuelve false si no ha podido.
function pintarQR(canvas, texto) {
  if (!window.qrcode) return false;
  const qr = window.qrcode(0, 'M');
  qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), borde = 3, celda = Math.max(4, Math.floor(600 / (n + borde * 2)));
  const lado = (n + borde * 2) * celda;
  canvas.width = canvas.height = lado;
  const c = canvas.getContext('2d');
  c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, lado, lado);
  c.fillStyle = '#13201E';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect((k + borde) * celda, (r + borde) * celda, celda, celda);
  return true;
}

// ── La Biblioteca y «Mi bodega» (en la base de datos sigue llamándose por_descorchar) ──
// El catálogo vive en /referencias.json (lo editamos nosotros). Devuelve [lista, mapa por id].
async function cargarCarta() {
  try {
    const r = await fetch('/referencias.json', { cache: 'no-cache' });
    const lista = await r.json();
    return [lista, new Map(lista.map(x => [x.id, x]))];
  } catch { return [[], new Map()]; }
}

// ── Comunidad ──
// Perfil de sabor y aromas según el tipo de bebida. Las tres barras se guardan siempre en las mismas
// columnas (cuerpo, dulzor, acidez); lo que cambia es cómo se llaman en cada bebida.
// Los aromas se guardan como texto: la base de datos acepta cualquier palabra en minúsculas.
const SABORES = {
  vino: [['cuerpo', 'Ligero', 'Con cuerpo'], ['dulzor', 'Seco', 'Dulce'], ['acidez', 'Suave', 'Ácido']],
  cerveza: [['cuerpo', 'Ligera', 'Con cuerpo'], ['dulzor', 'Seca', 'Maltosa'], ['acidez', 'Poco amarga', 'Amarga']],
  destilado: [['cuerpo', 'Ligero', 'Untuoso'], ['dulzor', 'Seco', 'Dulce'], ['acidez', 'Suave', 'Intenso']]
};
const AROMAS_POR = {
  vino: ['fruta roja', 'fruta negra', 'fruta blanca', 'cítricos', 'fruta tropical', 'frutos secos', 'flores', 'hierbas', 'especias',
    'madera', 'vainilla', 'tostado', 'café', 'chocolate', 'caramelo', 'miel', 'ahumado', 'mineral', 'pan', 'mantequilla', 'cuero', 'regaliz'],
  cerveza: ['lúpulo', 'malta', 'cereal', 'pan', 'caramelo', 'tostado', 'café', 'chocolate', 'cítricos', 'fruta tropical', 'fruta roja',
    'plátano', 'clavo', 'especias', 'hierbas', 'resina', 'flores', 'levadura', 'miel', 'ahumado'],
  whisky: ['turba', 'ahumado', 'salino', 'yodo', 'cereal', 'malta', 'vainilla', 'madera', 'caramelo', 'miel', 'frutos secos', 'pasas',
    'fruta blanca', 'cítricos', 'fruta tropical', 'especias', 'chocolate', 'café', 'flores', 'jerez'],
  ron: ['caramelo', 'melaza', 'vainilla', 'madera', 'miel', 'plátano', 'coco', 'fruta tropical', 'pasas', 'frutos secos', 'cítricos',
    'especias', 'canela', 'chocolate', 'café', 'tabaco', 'tostado'],
  ginebra: ['enebro', 'cítricos', 'hierbas', 'flores', 'especias', 'pimienta', 'cardamomo', 'cilantro', 'regaliz', 'pepino', 'romero',
    'albahaca', 'aceituna', 'salino', 'fruta roja']
};
// Emoticono de cada aroma (para la cuadrícula de «Aromas que notas»).
const EMOJI_AROMA = {
  'fruta roja': '🍓', 'fruta negra': '🫐', 'fruta blanca': '🍐', 'cítricos': '🍋', 'fruta tropical': '🍍', 'frutos secos': '🌰',
  'flores': '🌸', 'hierbas': '🌿', 'especias': '🌶️', 'madera': '🪵', 'vainilla': '🍦', 'tostado': '🔥', 'café': '☕',
  'chocolate': '🍫', 'caramelo': '🍮', 'miel': '🍯', 'ahumado': '💨', 'mineral': '🪨', 'pan': '🥖', 'mantequilla': '🧈',
  'cuero': '👞', 'regaliz': '🍬', 'lúpulo': '🌱', 'malta': '🌾', 'cereal': '🌾', 'plátano': '🍌', 'clavo': '🧄', 'resina': '🌲',
  'levadura': '🫧', 'turba': '🏞️', 'salino': '🌊', 'yodo': '🧪', 'pasas': '🍇', 'jerez': '🍷', 'melaza': '🫙', 'coco': '🥥',
  'canela': '🥮', 'tabaco': '🍂', 'enebro': '🫐', 'pimienta': '🧂', 'cardamomo': '🫛', 'cilantro': '🌿', 'pepino': '🥒',
  'romero': '🌿', 'albahaca': '🌱', 'aceituna': '🫒'
};
// Fotos pequeñas (de Wikimedia Commons, créditos en el Aviso legal) para los aromas del vino y los maridajes.
const slugFoto = t => sinAcentos(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function iconoOpcion(carpeta, nombre, conFoto) {
  return conFoto
    ? el('img', { class: 'foto-op', src: '/img/' + carpeta + '/' + slugFoto(nombre) + '.jpg', alt: '', loading: 'lazy', width: 52, height: 52 })
    : el('i', { class: 'emo', 'aria-hidden': 'true' }, EMOJI_AROMA[nombre] || '•');
}
function familiaBebida(tipo) {
  const t = sinAcentos(tipo);
  if (t === 'cerveza') return 'cerveza';
  if (t === 'whisky' || t === 'ron' || t === 'ginebra') return t;
  if (t === 'otro') return 'otro';
  return 'vino';
}
function saborPara(tipo) {
  const f = familiaBebida(tipo);
  return f === 'vino' || f === 'otro' ? SABORES.vino : f === 'cerveza' ? SABORES.cerveza : SABORES.destilado;
}
function aromasPara(tipo) {
  const f = familiaBebida(tipo);
  return f === 'otro' ? [...new Set(Object.values(AROMAS_POR).flat())] : AROMAS_POR[f];
}
const SABOR = SABORES.vino;
const AROMAS = AROMAS_POR.vino;

const sinAcentos = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const numES = n => String(n).replace('.', ',');
// Los aromas se guardan como texto separado por comas («madera,vainilla»): esto lo convierte en lista.
const listaAromas = x => Array.isArray(x) ? x : (x ? String(x).split(',').filter(Boolean) : []);

// Busca en La Biblioteca la ficha con ese nombre exacto (sin mirar mayúsculas ni tildes).
function refPorNombre(nombre, lista) {
  const k = sinAcentos(nombre);
  const r = (lista || []).find(x => sinAcentos(x.nombre) === k);
  return r ? r.id : null;
}

// Nota media de los socios por botella de La Biblioteca. Devuelve un mapa ref_id → {media, votos, …}.
async function cargarNotas() {
  if (!sb) return new Map();
  const { data, error } = await sb.from('notas_comunidad').select('*');
  return error ? new Map() : new Map(data.map(n => [n.ref_id, n]));
}

// «★ 8,4 · 12 notas» (o «Sin notas todavía»).
function notaComunidad(n, grande) {
  if (!n || !n.votos) return el('p', { class: 'nota-com sin-notas' + (grande ? ' grande' : '') }, 'Sin notas de socios todavía');
  return el('p', { class: 'nota-com' + (grande ? ' grande' : ''), 'aria-label': 'Nota de los socios ' + numES(n.media) + ' sobre 10, ' + n.votos + (n.votos === 1 ? ' nota' : ' notas') },
    el('span', { class: 'nc-n', 'aria-hidden': 'true' }, numES(n.media)),
    el('span', { class: 'nc-t', 'aria-hidden': 'true' }, el('strong', {}, 'Nota de los socios'), n.votos + (n.votos === 1 ? ' nota' : ' notas')));
}

// ── Puntuaciones de expertos (Parker, Peñín, Suckling…) de las botellas de La Biblioteca ──
const CORTO = { 'Robert Parker': 'Parker', 'Guía Peñín': 'Peñín', 'James Suckling': 'Suckling', 'Whisky Advocate': 'W. Advocate',
  'World Beer Awards': 'World Beer Awards', 'World Beer Challenge': 'World Beer Ch.' };
function chipExperto(x) {
  const titulo = x.fuente + (x.anada ? ' · ' + (/^\d{4}$/.test(x.anada) ? 'añada/año ' : '') + x.anada : '') + ' (abre la fuente)';
  return el('a', { class: 'exp', href: x.url, target: '_blank', rel: 'noopener', title: titulo },
    el('strong', {}, x.nota != null ? numES(x.nota) : x.premio),
    el('small', {}, (CORTO[x.fuente] || x.fuente) + (x.nota != null && x.premio ? ' · ' + x.premio : '')));
}
// La ficha de La Biblioteca de una botella del diario: por su enlace o, si es antigua, por el nombre exacto.
function refDeBotella(b, carta) {
  if (!b || !carta) return null;
  if (b.ref_id && carta.get(b.ref_id)) return carta.get(b.ref_id);
  const k = sinAcentos(b.name);
  for (const r of carta.values()) if (sinAcentos(r.nombre) === k) return r;
  return null;
}
// Columna izquierda de cada evaluación: lo que dicen los expertos (o un guion si no hay datos).
function columnaExpertos(ref) {
  const xs = ref && ref.expertos || [];
  return el('div', { class: 'expertos-col' },
    el('span', { class: 'et' }, 'Expertos'),
    xs.length ? xs.map(chipExperto) : el('span', { class: 'sin', title: 'Sin puntuaciones de expertos para esta botella' }, '—'));
}
// Con qué se puede maridar un vino (se guardan como texto separado por comas, igual que los aromas).
const MARIDAJES = ['sin comida', 'aperitivo', 'jamón y embutidos', 'quesos frescos', 'quesos curados', 'marisco', 'pescado blanco',
  'pescado azul', 'sushi', 'arroces', 'pasta', 'pizza', 'verduras', 'setas', 'aves', 'cerdo', 'ternera', 'cordero', 'caza',
  'barbacoa', 'guisos', 'comida picante', 'comida asiática', 'postres', 'chocolate'];

// Lo que significa cada nota (igual que el medidor de la portada).
const PALABRA_NOTA = ['Ni regalada', 'Ni regalada', 'Mala', 'Floja', 'Regular', 'Aprobada', 'Correcta', 'Buena', 'Muy buena', 'Excelente', 'Inolvidable'];
// Precio en euros con formato español («24,50 €»).
const euros = n => Number(n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
// Barra que se rellena según la nota (de 0 a 10).
const barraNota = v => el('span', { class: 'barra-nota', 'aria-hidden': 'true' }, el('span', { style: 'width:' + (Number(v) * 10) + '%' }));
// Enlace a la búsqueda de precios de un vino en Google Shopping, de más barato a más caro.
function enlacePrecio(ref) {
  const anada = (ref.datos || []).map(d => (String(d).match(/^Añada (\d{4})/) || [])[1]).find(Boolean);
  const q = ref.nombre + (anada ? ' ' + anada : '') + ' vino';
  return el('a', { class: 'ref-precio', href: 'https://www.google.com/search?tbm=shop&tbs=p_ord:p&q=' + encodeURIComponent(q), target: '_blank', rel: 'noopener' }, 'Ver el precio más barato ↗');
}
const palabraNota = v => PALABRA_NOTA[Math.floor(Number(v))] || '';

// Barra para poner nota de 0,5 en 0,5 (formulario de «Añadir botella»). Guarda el valor en el campo oculto «score».
function montarMedidorNota(box) {
  const range = box.querySelector('.med-range'), n = box.querySelector('.med-n'), palabra = box.querySelector('.med-palabra');
  const marcas = box.querySelector('.med-marcas'), oculto = box.querySelector('input[name=score]');
  const pos = v => 'calc(20px + (100% - 40px) * ' + ((v - 0.5) / 9.5) + ')';
  const poner = v => {
    box.classList.add('tocado'); oculto.value = v; range.value = v;
    range.style.setProperty('--p', pos(v));
    n.textContent = numES(v); palabra.textContent = palabraNota(v);
    range.setAttribute('aria-valuetext', numES(v) + ', ' + palabraNota(v));
    marcas.querySelectorAll('button').forEach((x, i) => x.classList.toggle('on', i + 1 === v));
  };
  const limpiar = () => {
    box.classList.remove('tocado'); oculto.value = ''; range.value = 5; range.style.removeProperty('--p');
    n.textContent = '?'; palabra.textContent = 'Arrastra para puntuar';
    marcas.querySelectorAll('button').forEach(x => x.classList.remove('on'));
  };
  for (let v = 1; v <= 10; v++) {
    marcas.append(el('button', { type: 'button', tabindex: '-1', style: 'left:' + pos(v), onclick: () => poner(v) }, String(v)));
  }
  range.addEventListener('input', () => poner(Number(range.value)));
  return { poner, limpiar, enfocar: () => range.focus({ preventScroll: true }) };
}

// Esquina derecha: la nota del socio.
function notaSocio(score, etiqueta) {
  return el('div', { class: 'nota-socio', 'aria-label': etiqueta + ': ' + numES(score) + ' sobre 10' },
    el('span', { class: 'et', 'aria-hidden': 'true' }, etiqueta), el('span', { class: 'n', 'aria-hidden': 'true' }, numES(score)));
}

// Ficha de una botella de La Biblioteca, con los botones que se le pasen.
// Si ref.nota existe (de cargarNotas), muestra la nota de la comunidad.
function fichaRef(ref, ...acciones) {
  const url = '/botella.html?id=' + encodeURIComponent(ref.id);
  return el('article', { class: 'ref', 'data-tipo': ref.tipo },
    ref.imagen && el('figure', { class: 'ref-img' },
      el('a', { href: url, tabindex: '-1', 'aria-hidden': 'true' }, el('img', { src: ref.imagen, alt: '', loading: 'lazy', width: 400, height: 500 })),
      ref.credito && el('figcaption', {}, ref.fuente ? el('a', { href: ref.fuente, target: '_blank', rel: 'noopener' }, ref.credito) : ref.credito)
    ),
    el('p', { class: 'ref-tipo' }, ref.tipo),
    el('h3', {}, el('a', { href: url, class: 'ref-link' }, ref.nombre)),
    'nota' in ref && notaComunidad(ref.nota),
    ref.expertos && ref.expertos.length && el('div', { class: 'exp-fila' }, ref.expertos.map(chipExperto)),
    ref.origen && el('p', { class: 'ref-origen' }, ref.origen),
    ref.texto && el('p', { class: 'ref-texto' }, ref.texto),
    ref.datos && ref.datos.length && el('ul', { class: 'ref-datos' }, ref.datos.map(d => el('li', {}, d))),
    enlacePrecio(ref),
    ref.ficha && el('a', { class: 'ref-ficha', href: ref.ficha, target: '_blank', rel: 'noopener' }, (ref.fichaTexto || 'Ficha de cata') + ' ↗'),
    acciones.length ? el('div', { class: 'ref-acc' }, acciones) : null
  );
}

// ── Botón «+ La Bodega» (La Biblioteca y ficha de botella) ──
// estadoBar() dice si hay sesión y qué botellas tiene ya en su bodega.
async function estadoBar() {
  const estado = { sesion: null, mias: new Set() };
  if (!sb) return estado;
  estado.sesion = (await sb.auth.getSession()).data.session;
  if (estado.sesion) {
    const { data } = await sb.from('por_descorchar').select('ref_id');
    estado.mias = new Set((data || []).map(x => x.ref_id));
  }
  return estado;
}

function botonBar(ref, estado, msg) {
  if (!estado.sesion) return el('a', { class: 'pill outline mini', href: '/entrar.html' }, '+ La Bodega');
  const b = el('button', { type: 'button', class: 'pill mini' }, '');
  const pintar = () => {
    const esta = estado.mias.has(ref.id);
    b.textContent = esta ? '✓ En La Bodega' : '+ La Bodega';
    b.classList.toggle('wax', esta); b.classList.toggle('outline', !esta);
    b.setAttribute('aria-pressed', esta);
  };
  b.addEventListener('click', async () => {
    b.disabled = true;
    const esta = estado.mias.has(ref.id);
    const { error } = esta
      ? await sb.from('por_descorchar').delete().eq('ref_id', ref.id).eq('user_id', estado.sesion.user.id)
      : await sb.from('por_descorchar').insert({ ref_id: ref.id });
    b.disabled = false;
    if (error) return msg && say(msg, 'No se ha podido guardar. Inténtalo de nuevo en un momento.', 'err');
    esta ? estado.mias.delete(ref.id) : estado.mias.add(ref.id);
    if (msg) say(msg, esta ? '«' + ref.nombre + '» fuera de tu bodega.' : '«' + ref.nombre + '» añadida a tu bodega.', 'ok');
    document.querySelectorAll('[data-bar-id="' + ref.id + '"]').forEach(x => x !== b && x.dispatchEvent(new Event('repintar')));
    pintar();
  });
  b.dataset.barId = ref.id;
  b.addEventListener('repintar', pintar);
  pintar();
  return b;
}
