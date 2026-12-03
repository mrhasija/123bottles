# 123bottles.com — instrucciones para Claude

- La web está en la carpeta `web/` (HTML, CSS y JS sin compilar).
- Se publica con **GitHub Pages** mediante `.github/workflows/pages.yml`: cada push a `main` sale en 123bottles.com en 1–2 minutos. **No usar Netlify** (el dueño no quiere gastar créditos de Netlify).
- El formulario de registro envía a Google Sheets (Apps Script, ver `google-sheets/registro.gs` y `data-sheet` en `web/index.html`).
- Cuentas de usuario con Supabase (proyecto en la UE): `web/cuenta.js` (cliente, sin HTML de usuario: usar `el()`), `supabase/esquema.sql` (tablas + RLS; cambios de base de datos se aplican pegándolo en el SQL Editor de Supabase). Páginas: entrar, panel, perfil, ranking.

- **De momento solo vinos** (decisión del dueño, dic 2026): `KINDS` en `web/cuenta.js` solo tiene tipos de vino. Los destilados y cervezas se irán añadiendo poco a poco: sus fichas están guardadas en `pendiente/`.

## Cómo trabajar (lo pide el dueño)
- Cada cambio que pida va **directo a la web en vivo**: haz el cambio, `git pull`, commit y `git push` a `main` sin pedir confirmación ni enseñar vistas previas.
- Después del push, comprueba que 123bottles.com ya muestra el cambio.
- Si cambias `web/styles.css`, cambia también el número `?v=` de `styles.css` en todas las páginas `web/*.html` (si no, los navegadores siguen usando los estilos viejos hasta 10 minutos).
- Trabaja desde varios dispositivos: haz siempre `git pull` antes de editar y nunca dejes cambios sin subir.
- Explica las cosas en lenguaje sencillo y en español; no es programador.
