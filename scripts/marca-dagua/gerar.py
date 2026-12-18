"""Gera FrontEnd/assets/marca-dagua.svg, o desenho do fundo do site.

Um ladrilho quadrado com peças de churrasco em traço (bife, linguiça,
espeto, coxa, costela, carvão), utensílios (faca, garfo trinchante,
pegador, grelha, tábua), a chama, o ícone do ChurrasPlan e o nome escrito
em Archivo. O CSS (body::before em css/ds.css) usa o arquivo como máscara
repetida sobre a cor do texto com opacidade baixa, então só o canal alfa
conta: o traço é preto opaco e o resto é transparente.

As posições foram escolhidas à mão, espalhadas sem se tocar e sem cruzar a
borda do ladrilho (a repetição não corta nenhuma peça). O nome vira contorno
a partir de FrontEnd/fonts/archivo-var.woff2 (peso 700, largura 112,5, a
mesma dos títulos), porque uma imagem SVG não usa as fontes da página.

Uso: python scripts/marca-dagua/gerar.py   (precisa de fontTools e brotli)
A saída é determinística: rodar de novo gera os mesmos bytes.
"""

import math
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

RAIZ = Path(__file__).resolve().parents[2]
FONTE = RAIZ / "FrontEnd" / "fonts" / "archivo-var.woff2"
SAIDA = RAIZ / "FrontEnd" / "assets" / "marca-dagua.svg"
LADO = 720
TRACO = 3


def n(valor):
    """Número curto e estável no SVG."""
    texto = f"{valor:.1f}".rstrip("0").rstrip(".")
    return "0" if texto == "-0" else texto


def caminho(pontos, fechar=False):
    partes = [f"M{n(pontos[0][0])} {n(pontos[0][1])}"]
    partes += [f"L{n(x)} {n(y)}" for x, y in pontos[1:]]
    if fechar:
        partes.append("Z")
    return "".join(partes)


def bezier(p0, p1, p2, p3, passos=24):
    pontos = []
    for i in range(passos + 1):
        t = i / passos
        u = 1 - t
        pontos.append((
            u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
            u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
        ))
    return pontos


def tubo(centro, raio):
    """Contorno de um tubo de pontas redondas ao longo de uma linha."""
    esquerda, direita = [], []
    for i, (x, y) in enumerate(centro):
        a = centro[max(0, i - 1)]
        b = centro[min(len(centro) - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        tamanho = math.hypot(dx, dy) or 1
        nx, ny = -dy / tamanho, dx / tamanho
        esquerda.append((x + nx * raio, y + ny * raio))
        direita.append((x - nx * raio, y - ny * raio))

    def ponta(c, de, para):
        ang0 = math.atan2(de[1] - c[1], de[0] - c[0])
        ang1 = math.atan2(para[1] - c[1], para[0] - c[0])
        if ang1 > ang0:
            ang1 -= 2 * math.pi
        return [(c[0] + raio * math.cos(ang0 + (ang1 - ang0) * k / 10), c[1] + raio * math.sin(ang0 + (ang1 - ang0) * k / 10)) for k in range(1, 10)]

    contorno = esquerda + ponta(centro[-1], esquerda[-1], direita[-1]) + direita[::-1] + ponta(centro[0], direita[0], esquerda[0])
    return caminho(contorno, fechar=True)


def circulo(cx, cy, r):
    return f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{n(r)}"/>'


def p(d):
    return f'<path d="{d}"/>'


# ---------------------------------------------------------------- peças
# Cada peça é desenhada numa caixa de 100 x 100, centrada em (50, 50).

def bife():
    contorno = ("M16 52C12 34 28 18 50 19C72 20 88 33 86 51C84 68 67 80 48 80"
                "C32 80 19 68 16 52Z")
    gordura = "M24 60C36 72 60 74 76 60"
    return [p(contorno), p(gordura), circulo(38, 44, 7), p("M54 34C62 36 70 42 72 50"), p("M50 50C56 54 60 58 62 64")]


def linguica():
    centro = bezier((12, 64), (30, 16), (68, 88), (88, 36))
    brilho = bezier((22, 50), (32, 30), (44, 40), (50, 50), passos=12)
    return [p(tubo(centro, 9)), p(caminho(brilho)), p("M6 70L2 76"), p("M94 30L98 24")]


def picanha():
    contorno = "M10 70C20 40 50 22 90 24C86 50 70 72 40 80C28 82 16 80 10 70Z"
    return [p(contorno), p("M18 64C40 64 66 50 82 30"), p("M34 58C40 52 46 50 52 50"), p("M56 44C60 40 66 38 70 38")]


def espeto():
    elementos = [p("M8 92L92 8"), circulo(10, 90, 4)]
    for c in (30, 50, 70):
        x, y = c, 100 - c
        canto = [(x - 10, y), (x, y - 10), (x + 10, y), (x, y + 10)]
        elementos.append(p(caminho(canto, fechar=True)))
    return elementos


def faca():
    lamina = "M6 52L60 44L60 58C44 62 22 62 6 52Z"
    return [p(lamina), p("M60 44L64 44L64 58L60 58"), p("M64 46H92C95 46 96 48 96 51C96 54 95 56 92 56H64"),
            circulo(73, 51, 1.6), circulo(84, 51, 1.6), p("M14 53C28 56 44 56 56 53")]


def garfo():
    return [p("M6 44H42M6 56H42M42 44V56"), p("M6 44C2 44 2 56 6 56"), p("M42 46H50V54H42"),
            p("M50 46C70 46 86 44 96 38M50 54C70 54 86 52 96 46")]


def pegador():
    return [circulo(14, 50, 7), p("M20 46L90 26L94 32L86 34M20 54L90 74L94 68L86 66"),
            p("M30 43L36 41M30 57L36 59")]


def coxa():
    carne = "M56 12C76 10 92 28 86 48C82 60 70 66 58 64C52 70 46 72 42 70C38 66 40 60 44 56C38 44 40 16 56 12Z"
    return [p(carne), p("M42 70L28 84"), circulo(24, 84, 5), circulo(30, 90, 4), p("M62 24C70 26 76 32 78 40")]


def costela():
    contorno = "M12 34C30 26 70 26 88 34L88 66C70 74 30 74 12 66Z"
    return [p(contorno)] + [p(f"M{x} 31V69") for x in (30, 50, 70)] + [circulo(x, 24, 4) for x in (30, 50, 70)]


def carvao():
    pedras = [
        [(14, 62), (26, 48), (42, 52), (46, 68), (30, 76)],
        [(48, 44), (62, 34), (78, 40), (80, 56), (62, 60)],
        [(52, 70), (66, 64), (84, 70), (78, 84), (58, 84)],
    ]
    return [p(caminho(pedra, fechar=True)) for pedra in pedras]


def chama():
    externa = "M50 6C58 26 76 34 76 58C76 78 64 92 50 92C36 92 24 80 24 62C24 48 32 42 36 34C38 44 42 48 46 48C44 34 46 20 50 6Z"
    return [p(externa), p("M50 86C42 86 38 78 40 70C42 64 46 62 48 56C52 62 60 68 60 76C60 82 56 86 50 86Z")]


def grelha():
    moldura = "M10 28H72C75 28 76 29 76 32V68C76 71 75 72 72 72H10C7 72 6 71 6 68V32C6 29 7 28 10 28Z"
    barras = [p(f"M{x} 28V72") for x in (20, 34, 48, 62)]
    return [p(moldura), *barras, p("M76 50H92"), circulo(95, 50, 3)]


def tabua():
    return [p("M10 30H76C80 30 82 32 82 36V40H90C94 40 96 44 96 50C96 56 94 60 90 60H82V64C82 68 80 70 76 70H10C6 70 4 68 4 64V36C4 32 6 30 10 30Z"),
            circulo(89, 50, 3), p("M16 42H60M16 52H70M16 62H52")]


def icone():
    """O ícone do ChurrasPlan em traço: anel, chama, bife com osso e faca."""
    return [circulo(50, 50, 46),
            p("M44 12C52 24 36 28 42 40C46 34 50 32 54 28C64 38 60 46 52 46C44 46 38 40 40 32"),
            p("M20 56C20 44 34 40 48 42C62 44 76 44 82 50C84 56 74 60 64 62C50 66 30 70 22 64C20 62 20 58 20 56Z"),
            circulo(36, 52, 5),
            p("M24 66L26 72C40 74 60 70 66 66"),
            p("M30 86L70 66L76 70L82 66C86 64 88 60 86 58C84 56 80 58 76 60L70 66"),
            circulo(80, 62, 1.4)]


def nome():
    """'ChurrasPlan' em contorno, Archivo 700 a 112,5% de largura."""
    fonte = TTFont(FONTE)
    fonte = instantiateVariableFont(fonte, {"wght": 700, "wdth": 112.5}, inplace=False)
    glifos = fonte.getGlyphSet()
    mapa = fonte.getBestCmap()
    unidades = fonte["head"].unitsPerEm
    escala = 40 / unidades
    x = 0
    partes = []
    for letra in "ChurrasPlan":
        glifo = mapa[ord(letra)]
        caneta = SVGPathPen(glifos)
        glifos[glifo].draw(TransformPen(caneta, (escala, 0, 0, -escala, x, 0)))
        partes.append(caneta.getCommands())
        x += glifos[glifo].width * escala
    return "".join(partes), x


# ---------------------------------------------------------------- ladrilho
# (peça, centro x, centro y, giro em graus, tamanho em px da caixa de 100)
# Uma grade solta de 4 x 4 casas de 180 px, cada peça fora do centro da casa
PECAS = [
    (icone, 96, 104, -8, 128),
    (tabua, 636, 116, 10, 118),
    (carvao, 106, 288, 14, 104),
    (faca, 292, 262, -32, 158),
    (chama, 470, 292, 8, 96),
    (bife, 638, 296, 16, 120),
    (linguica, 112, 468, 10, 124),
    (espeto, 296, 452, 14, 150),
    (picanha, 476, 482, -12, 118),
    (garfo, 640, 474, 58, 150),
    (grelha, 94, 636, -6, 118),
    (costela, 272, 640, -14, 116),
    (pegador, 462, 640, -20, 150),
    (coxa, 644, 640, -26, 112),
]
NOME = (380, 92, -8, 290)  # centro x, centro y, giro, largura em px


def montar():
    grupos = []
    for peca, cx, cy, giro, tamanho in PECAS:
        k = tamanho / 100
        transformacao = f"translate({n(cx)} {n(cy)}) rotate({n(giro)}) scale({n(k)}) translate(-50 -50)"
        largura_traco = n(TRACO / k)
        grupos.append(f'<g transform="{transformacao}" stroke-width="{largura_traco}">{"".join(peca())}</g>')
    contorno, largura = nome()
    cx, cy, giro, alvo = NOME
    k = alvo / largura
    grupos.append(
        f'<g transform="translate({n(cx)} {n(cy)}) rotate({n(giro)}) scale({n(k)}) translate({n(-largura / 2)} 14)"'
        f' fill="#000" stroke="none"><path d="{contorno}"/></g>'
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{LADO}" height="{LADO}" viewBox="0 0 {LADO} {LADO}"'
        ' fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">'
        + "".join(grupos)
        + "</svg>\n"
    )


if __name__ == "__main__":
    SAIDA.write_text(montar(), encoding="utf-8")
    print(f"{SAIDA.relative_to(RAIZ)}: {SAIDA.stat().st_size} bytes")
