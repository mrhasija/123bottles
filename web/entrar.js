// 123bottles — entrar, crear cuenta y cambiar contraseña
(async function () {
  const main = document.querySelector('main');
  if (!sb) return sinCuentas(main);

  const forms = { entrar: document.getElementById('f-entrar'), registro: document.getElementById('f-registro') };
  const nueva = document.getElementById('f-nueva');
  const tabs = document.querySelectorAll('[data-tab]');

  function show(name) {
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    for (const [k, f] of Object.entries(forms)) f.hidden = k !== name;
    nueva.hidden = true;
  }
  tabs.forEach(t => t.addEventListener('click', () => show(t.dataset.tab)));
  if (HASH_AL_CARGAR === '#registro') show('registro');

  const ES = {
    'Invalid login credentials': 'Correo o contraseña incorrectos.',
    'Email not confirmed': 'Confirma tu correo: te enviamos un enlace al registrarte.',
    'User already registered': 'Ya hay una cuenta con ese correo. Prueba a entrar.',
  };
  const t = e => ES[e.message] || (/rate limit/i.test(e.message) ? 'Demasiados intentos. Espera unos minutos.' : 'Algo ha fallado: ' + e.message);

  // Si ya hay sesión, al panel (salvo que venga del enlace para cambiar la contraseña)
  const recuperando = /type=recovery|nueva/.test(HASH_AL_CARGAR);
  const { data: s } = await sb.auth.getSession();
  if (s.session && !recuperando) return location.replace('/panel.html');

  // Entrar
  forms.entrar.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, msg = f.querySelector('.form-msg');
    say(msg, 'Entrando…');
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) return say(msg, t(error), 'err');
    location.href = '/panel.html';
  });

  // Olvidé la contraseña
  forms.entrar.querySelector('[data-olvido]').addEventListener('click', async () => {
    const f = forms.entrar, msg = f.querySelector('.form-msg');
    const email = f.email.value.trim();
    if (!email) { f.email.focus(); return say(msg, 'Escribe tu correo arriba y vuelve a pulsar.', 'err'); }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/entrar.html#nueva' });
    say(msg, error ? t(error) : 'Si existe una cuenta con ese correo, te hemos enviado un enlace para cambiar la contraseña.', error ? 'err' : 'ok');
  });

  // Crear cuenta
  const user = forms.registro.username;
  user.addEventListener('input', () => { user.value = user.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); });
  forms.registro.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, msg = f.querySelector('.form-msg');
    const username = f.username.value, email = f.email.value.trim(), password = f.password.value;
    if (!/^[a-z0-9_]{3,20}$/.test(username)) { f.username.focus(); return say(msg, 'El nombre de usuario debe tener 3–20 letras minúsculas, números o _.', 'err'); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { f.email.focus(); return say(msg, 'Escribe un correo válido.', 'err'); }
    if (password.length < 8) { f.password.focus(); return say(msg, 'La contraseña necesita al menos 8 caracteres.', 'err'); }
    if (!f.mayor.checked) return say(msg, 'Marca la casilla para confirmar que tienes 18 años o más.', 'err');
    say(msg, 'Creando tu cuenta…');
    const { data: libre } = await sb.rpc('usuario_libre', { nombre: username });
    if (libre === false) { f.username.focus(); return say(msg, 'Ese nombre de usuario ya está cogido. Prueba otro.', 'err'); }
    const { data, error } = await sb.auth.signUp({
      email, password,
      options: { data: { username }, emailRedirectTo: location.origin + '/panel.html' }
    });
    if (error) return say(msg, t(error), 'err');
    if (data.session) return location.href = '/panel.html';
    f.reset();
    say(msg, 'Casi está: te hemos enviado un correo a ' + email + '. Pulsa el enlace para confirmar tu cuenta.', 'ok');
  });

  // Cambiar contraseña (al volver del enlace del correo)
  function showNueva() { forms.entrar.hidden = forms.registro.hidden = true; nueva.hidden = false; document.querySelector('.tabs').hidden = true; }
  sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') showNueva(); });
  if (recuperando) showNueva();
  nueva.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = nueva.querySelector('.form-msg'), password = nueva.password.value;
    if (password.length < 8) return say(msg, 'La contraseña necesita al menos 8 caracteres.', 'err');
    const { error } = await sb.auth.updateUser({ password });
    if (error) return say(msg, t(error), 'err');
    say(msg, 'Contraseña cambiada. Te llevamos a tu panel…', 'ok');
    setTimeout(() => location.href = '/panel.html', 1200);
  });
})();
