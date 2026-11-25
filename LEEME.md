# 123bottles.com — cómo editar y publicar

## Qué hay en cada archivo (carpeta `web`)
- `index.html` — textos y secciones de la portada.
- `styles.css` — colores, letras, tamaños y espacios.
- `app.js` — selector de número, aviso +18, estantería y formulario de registro.
- `aviso-legal.html`, `privacidad.html` — páginas legales.
- `fonts/` — tipografías (no tocar).

## Ver los cambios en tu Mac
1. Abre esta carpeta (`123bottles`) en Visual Studio Code.
2. Acepta instalar la extensión recomendada **Live Server**.
3. Pulsa **Go Live** (abajo a la derecha). Se abre la web y se recarga sola al guardar.

## Publicar en 123bottles.com
**Opción fácil:** Netlify → proyecto 123bottles → **Drop new files** → elige la carpeta **`web`** (no la carpeta entera).

**Desde el terminal de VS Code** (Terminal → Nuevo terminal):
- Solo la primera vez:
  - `npx netlify-cli login`
  - `npx netlify-cli link` → elige el proyecto **123bottles**
- Cada vez que publiques:
  - `npx netlify-cli deploy --prod`

Si algo sale mal: Netlify → **Activity** → vuelve a la versión anterior.

## Datos
- Dominio en Spaceship: A @ 75.2.60.5 · CNAME www → 123bottles.netlify.app
- Registros del formulario: Netlify → Manage → Forms (aviso a mrhasija@gmail.com)
