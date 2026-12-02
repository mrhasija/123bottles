# 123bottles — dibuja la ilustración de cada botella de La Carta (web/carta/<id>.svg).
# Uso: python3 herramientas/ilustraciones.py
# Solo dibuja las botellas que no tienen foto propia (las que en referencias.json no llevan "foto": true).
import json, html, os

RAIZ = os.path.join(os.path.dirname(__file__), '..', 'web')

# Forma de la botella según el tipo: ancho y alto del cuerpo, alto de hombros, cuello, cápsula
FORMAS = {
    'vino tinto':  dict(bw=124, bh=236, sh=70, nw=34, nh=92, cap=38, hombro=0.25),
    'vino blanco': dict(bw=110, bh=250, sh=90, nw=32, nh=88, cap=38, hombro=0.9),
    'rosado':      dict(bw=128, bh=232, sh=80, nw=34, nh=88, cap=38, hombro=0.9),
    'espumoso':    dict(bw=140, bh=226, sh=86, nw=40, nh=80, cap=78, hombro=0.9),
    'whisky':      dict(bw=150, bh=250, sh=34, nw=40, nh=62, cap=44, hombro=0.15, recto=True),
    'ron':         dict(bw=156, bh=220, sh=60, nw=38, nh=78, cap=46, hombro=0.4),
    'ginebra':     dict(bw=158, bh=222, sh=40, nw=56, nh=56, cap=40, hombro=0.2),
    'cerveza':     dict(bw=96,  bh=200, sh=90, nw=28, nh=110, cap=20, hombro=0.95),
    'otro':        dict(bw=124, bh=236, sh=70, nw=34, nh=92, cap=38, hombro=0.25),
}

# Colores de cada botella: fondo, vidrio, cápsula, etiqueta, tinta
COLORES = {
    'vina-tondonia-reserva':     ('#EADFD6', '#2B1A1D', '#9E2B3A', '#E9DCC0', '#3A2A1E'),
    'pago-de-carraovejas':       ('#E6E1DA', '#24191B', '#6B1E2A', '#F6F2EA', '#2A2A2A'),
    'marques-de-riscal-reserva': ('#E9E2D3', '#2A1E1C', '#C9A13B', '#F1E6C8', '#7A2230'),
    'pazo-de-senorans':          ('#E9E4CF', '#6F8F4E', '#C9A13B', '#F7F3E6', '#2E3B1F'),
    'jose-pariente-verdejo':     ('#E7EAD8', '#8DA36A', '#1E5A52', '#FAFAF4', '#1E3A2E'),
    'muga-rosado':               ('#F3DCDD', '#E79AA0', '#9E2B3A', '#FFF8F4', '#6B1E2A'),
    'gramona-iii-lustros':       ('#E4DCCB', '#2F3B2C', '#C9B79C', '#F4EEDF', '#2F3B2C'),
    'recaredo-terrers':          ('#DDE3DA', '#233024', '#13201E', '#F4F7F5', '#13201E'),
    'lagavulin-16':              ('#E2E3D6', '#3D4A2A', '#13201E', '#EFE6CF', '#2B2B1E'),
    'glenfiddich-12':            ('#E3E7DE', '#2F5A3A', '#C9A13B', '#F3EBD3', '#1F3A28'),
    'ron-zacapa-23':             ('#EADBCB', '#5A2A16', '#2B1A12', '#F2E7D6', '#5A2A16'),
    'gin-mare':                  ('#D6E6E3', '#B9D8D2', '#1E5A52', '#F4F7F5', '#1E5A52'),
    'alhambra-reserva-1925':     ('#E0E8DA', '#2E6B3A', '#C9A13B', '#F3EBD3', '#1F4A2A'),
    'estrella-galicia-1906':     ('#EFE1D2', '#5B3216', '#9E2B3A', '#F6EEE2', '#9E2B3A'),
}
POR_DEFECTO = ('#E6EEEA', '#1E5A52', '#13201E', '#F4F7F5', '#13201E')

W, H = 400, 500


def lineas(nombre, max_chars=11):
    out, cur = [], ''
    for w in nombre.upper().split():
        if cur and len(cur) + 1 + len(w) > max_chars:
            out.append(cur); cur = w
        else:
            cur = (cur + ' ' + w).strip()
    out.append(cur)
    return out


def dibujar(ref):
    f = FORMAS.get(ref['tipo'], FORMAS['otro'])
    bg, glass, cap, lab, ink = COLORES.get(ref['id'], POR_DEFECTO)
    cx, base = W / 2, H - 40
    bw, bh, sh, nw, nh = f['bw'], f['bh'], f['sh'], f['nw'], f['nh']
    top = base - bh
    neck_top = top - sh - nh
    x0, x1, n0, n1 = cx - bw / 2, cx + bw / 2, cx - nw / 2, cx + nw / 2
    k = f['hombro']  # 0 = hombro alto y marcado, 1 = hombro caído
    if f.get('recto'):
        hombros_d = f"L{x1},{top} Q{x1},{top - sh} {x1 - 20},{top - sh} L{n1},{top - sh}"
        hombros_i = f"L{n0},{top - sh} L{x0 + 20},{top - sh} Q{x0},{top - sh} {x0},{top}"
    else:
        hombros_d = f"L{x1},{top} C{x1},{top - sh * (0.3 + 0.5 * k)} {n1},{top - sh * (0.75 - 0.5 * k)} {n1},{top - sh}"
        hombros_i = f"L{n0},{top - sh} C{n0},{top - sh * (0.75 - 0.5 * k)} {x0},{top - sh * (0.3 + 0.5 * k)} {x0},{top}"
    path = (f"M{x0},{base - 14} Q{x0},{base} {x0 + 14},{base} L{x1 - 14},{base} Q{x1},{base} {x1},{base - 14} "
            f"{hombros_d} L{n1},{neck_top + 6} Q{n1},{neck_top} {n1 - 6},{neck_top} L{n0 + 6},{neck_top} "
            f"Q{n0},{neck_top} {n0},{neck_top + 6} {hombros_i} Z")

    ls = lineas(ref["nombre"], 9 if bw < 120 else 10)
    lw = bw - 20
    fs = 17 if bw < 120 else 19
    lh = 30 + len(ls) * (fs + 8)
    ly = top + (bh - lh) * 0.32
    maxw = lw - 20
    textos = ''
    for i, l in enumerate(ls):
        ajuste = f' textLength="{maxw:.0f}" lengthAdjust="spacingAndGlyphs"' if len(l) * 0.66 * fs > maxw else ''
        textos += (f'<text x="{cx}" y="{ly + 22 + fs + i * (fs + 8):.0f}" text-anchor="middle" '
                   f'font-family="Arial Narrow, Arial, sans-serif" font-weight="700" font-size="{fs}" fill="{ink}"{ajuste}>{html.escape(l)}</text>')

    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="Ilustración de {html.escape(ref['nombre'])}">
<rect width="{W}" height="{H}" fill="{bg}"/>
<ellipse cx="{cx}" cy="{base + 4}" rx="{bw * 0.75:.0f}" ry="10" fill="#13201E" opacity=".12"/>
<path d="{path}" fill="{glass}"/>
<rect x="{n0 - 2}" y="{neck_top - 2}" width="{nw + 4}" height="{f['cap']}" rx="5" fill="{cap}"/>
<rect x="{cx - lw / 2}" y="{ly:.0f}" width="{lw}" height="{lh}" rx="6" fill="{lab}"/>
<rect x="{cx - lw / 2 + 7}" y="{ly + 7:.0f}" width="{lw - 14}" height="{lh - 14}" rx="3" fill="none" stroke="{ink}" stroke-width="1.5" opacity=".45"/>
{textos}
<path d="M{x0 + 14},{top + 8} L{x0 + 14},{base - 22}" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".2"/>
</svg>
'''


if __name__ == '__main__':
    ruta = os.path.join(RAIZ, 'referencias.json')
    refs = json.load(open(ruta, encoding='utf-8'))
    os.makedirs(os.path.join(RAIZ, 'carta'), exist_ok=True)
    for r in refs:
        if r.get('foto'):
            continue
        open(os.path.join(RAIZ, 'carta', r['id'] + '.svg'), 'w', encoding='utf-8').write(dibujar(r))
        r['imagen'] = '/carta/' + r['id'] + '.svg'
        r.pop('credito', None); r.pop('fuente', None)
    json.dump(refs, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('Dibujadas', sum(1 for r in refs if not r.get('foto')), 'botellas')
