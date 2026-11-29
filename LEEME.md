# 123bottles.com — cómo editar y publicar

## Qué hay en cada archivo (carpeta `web`)
- `index.html` — textos y secciones de la portada.
- `styles.css` — colores, letras, tamaños y espacios.
- `app.js` — selector de número, aviso +18, estantería y formulario de registro.
- `aviso-legal.html`, `privacidad.html` — páginas legales.
- `fonts/` — tipografías (no tocar).

## Publicar en 123bottles.com
La web se publica sola con **GitHub Pages**: cada cambio que se sube a GitHub (rama `main`) sale en 123bottles.com en 1–2 minutos.
Lo hace el archivo `.github/workflows/pages.yml`. Para ver si ha ido bien: GitHub → repositorio → pestaña **Actions**.

## Formulario (Google Sheets)
Los correos de la gente que se apunta se guardan en una hoja de Google Sheets, y te llega un email con cada registro.
Instalación (una sola vez):
1. Crea una hoja nueva en Google Sheets (por ejemplo «123bottles registros»).
2. Menú **Extensiones → Apps Script**. Borra lo que haya y pega el contenido de `google-sheets/registro.gs`. Guarda.
3. **Implementar → Nueva implementación** → tipo **Aplicación web** → Ejecutar como: **Yo** → Quién tiene acceso: **Cualquier usuario** → Implementar → acepta los permisos.
4. Copia la **URL de la aplicación web** (termina en `/exec`) y ponla en `web/index.html`, en el formulario: `data-sheet="AQUÍ_LA_URL"`.

## Cuentas de usuario (Supabase)
Páginas: `entrar.html` (entrar / crear cuenta), `panel.html` (diario, perfil, compartir), `perfil.html?u=usuario` (perfil público), `ranking.html`.
Código compartido en `web/cuenta.js`; la base de datos y sus reglas de seguridad en `supabase/esquema.sql`.
Puesta en marcha (una sola vez):
1. supabase.com → New project → región **Central EU (Frankfurt)**.
2. **SQL Editor** → New query → pega `supabase/esquema.sql` → Run.
3. **Authentication → URL Configuration**: Site URL `https://123bottles.com`; Redirect URLs `https://123bottles.com/**`.
4. **Project Settings → API**: copia *Project URL* y la clave *anon / publishable* en `web/cuenta.js` (SUPABASE_URL y SUPABASE_KEY).
Ranking: puesto según número de botellas puntuadas (vista `ranking` en el esquema).

## Datos
- Dominio en Spaceship. DNS para GitHub Pages:
  - A @ → 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
  - CNAME www → mrhasija.github.io
- Si algo sale mal: GitHub → Actions → abre una publicación anterior → **Re-run jobs**, o deshaz el último cambio.
