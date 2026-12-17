"""Arma «River Camp», la fuente propia de River Haxball (recursos/RiverCamp.ttf).

Cada letra es un esqueleto de trazos (líneas y arcos) sobre una grilla; se le da grosor con puntas redondas (como los
discos de Haxball) y se inclina un poco para que tenga movimiento. Las minúsculas son versalitas: las mismas formas,
más bajas, con el mismo grosor de trazo. Trae acentos, ñ, ü, ¿ y ¡.

Uso: python3 armar_fuente.py [salida.ttf]   (necesita fonttools y shapely)"""
import math, sys
from shapely.geometry import LineString, Point
from shapely.ops import unary_union
from shapely import affinity
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000
TRAZO = 126           # grosor del trazo
R = TRAZO / 2
ALTO = 700            # altura de las mayúsculas
VERSALITA = 0.74      # altura de las minúsculas (versalitas) respecto de las mayúsculas
INCLINACION = 9       # grados
LADO = 22             # aire a cada lado de la letra
T, ARRIBA, MEDIO, ABAJO = R, ALTO - R, ALTO / 2, R


def arco(cx, cy, rx, ry, a0, a1, n=None):
    """Puntos de un arco de elipse de a0 a a1 grados (sentido antihorario si a1 > a0)."""
    n = n or max(8, int(abs(a1 - a0) / 6))
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def elipse(cx, cy, rx, ry):
    return arco(cx, cy, rx, ry, 0, 360, 72)


# ---------- los esqueletos: ancho y lista de trazos (cada trazo = lista de puntos; un solo punto = un punto redondo) ----------
def letras():
    L = {}
    w = 460; L["A"] = (w, [[(T, ABAJO), (w / 2, ARRIBA), (w - T, ABAJO)], [(w * 0.27, 250), (w * 0.73, 250)]])
    w = 440; r1, r2 = (ARRIBA - MEDIO) / 2, (MEDIO - ABAJO) / 2
    x1, x2 = w - T - r1 - 30, w - T - r2
    L["B"] = (w, [[(T, ABAJO), (T, ARRIBA), (x1, ARRIBA)] + arco(x1, MEDIO + r1, r1, r1, 90, -90) + [(T, MEDIO), (x2, MEDIO)] + arco(x2, ABAJO + r2, r2, r2, 90, -90) + [(T, ABAJO)]])
    w = 460; L["C"] = (w, [arco(w / 2, MEDIO, w / 2 - T, ARRIBA - MEDIO, 40, 320)])
    w = 470; xa = T + 100
    L["D"] = (w, [[(T, ABAJO), (T, ARRIBA), (xa, ARRIBA)] + arco(xa, MEDIO, w - T - xa, ARRIBA - MEDIO, 90, -90) + [(T, ABAJO)]])
    w = 400; L["E"] = (w, [[(w - T, ARRIBA), (T, ARRIBA), (T, ABAJO), (w - T, ABAJO)], [(T, MEDIO), (w - T - 50, MEDIO)]])
    w = 390; L["F"] = (w, [[(w - T, ARRIBA), (T, ARRIBA), (T, ABAJO)], [(T, MEDIO), (w - T - 50, MEDIO)]])
    w = 480; g = arco(w / 2, MEDIO, w / 2 - T, ARRIBA - MEDIO, 40, 340)
    L["G"] = (w, [g + [(w - T, 330), (w / 2 + 20, 330)]])
    w = 460; L["H"] = (w, [[(T, ABAJO), (T, ARRIBA)], [(w - T, ABAJO), (w - T, ARRIBA)], [(T, MEDIO), (w - T, MEDIO)]])
    w = 2 * T + 2; L["I"] = (w, [[(T + 1, ABAJO), (T + 1, ARRIBA)]])
    w = 420; L["J"] = (w, [[(w - T, ARRIBA), (w - T, 240)] + arco(w / 2, 240, w / 2 - T, 240 - ABAJO, 0, -180) + [(T, 280)]])
    w = 450; L["K"] = (w, [[(T, ABAJO), (T, ARRIBA)], [(w - T, ARRIBA), (T, 280)], [(T + 120, 390), (w - T, ABAJO)]])
    w = 380; L["L"] = (w, [[(T, ARRIBA), (T, ABAJO), (w - T, ABAJO)]])
    w = 560; L["M"] = (w, [[(T, ABAJO), (T, ARRIBA), (w / 2, 290), (w - T, ARRIBA), (w - T, ABAJO)]])
    w = 470; L["N"] = (w, [[(T, ABAJO), (T, ARRIBA), (w - T, ABAJO), (w - T, ARRIBA)]])
    w = 490; L["O"] = (w, [elipse(w / 2, MEDIO, w / 2 - T, ARRIBA - MEDIO)])
    w = 440; rp = (ARRIBA - 320) / 2; xp = w - T - rp
    L["P"] = (w, [[(T, ABAJO), (T, ARRIBA), (xp, ARRIBA)] + arco(xp, 320 + rp, rp, rp, 90, -90) + [(T, 320)]])
    w = 490; L["Q"] = (w, [elipse(w / 2, MEDIO, w / 2 - T, ARRIBA - MEDIO), [(w / 2 + 50, 190), (w - T + 10, ABAJO - 20)]])
    w = 450; rp = (ARRIBA - 330) / 2; xp = w - T - rp - 10
    L["R"] = (w, [[(T, ABAJO), (T, ARRIBA), (xp, ARRIBA)] + arco(xp, 330 + rp, rp, rp, 90, -90) + [(T, 330)], [(xp - 40, 330), (w - T, ABAJO)]])
    w = 440; ry = (ARRIBA - ABAJO) / 4
    L["S"] = (w, [arco(w / 2, ARRIBA - ry, w / 2 - T, ry, 20, 270) + arco(w / 2, ABAJO + ry, w / 2 - T, ry, 90, -160)])
    w = 440; L["T"] = (w, [[(T, ARRIBA), (w - T, ARRIBA)], [(w / 2, ARRIBA), (w / 2, ABAJO)]])
    w = 460; L["U"] = (w, [[(T, ARRIBA), (T, 260)] + arco(w / 2, 260, w / 2 - T, 260 - ABAJO, 180, 360) + [(w - T, ARRIBA)]])
    w = 470; L["V"] = (w, [[(T, ARRIBA), (w / 2, ABAJO), (w - T, ARRIBA)]])
    w = 640; L["W"] = (w, [[(T, ARRIBA), (w * 0.27, ABAJO), (w / 2, 430), (w * 0.73, ABAJO), (w - T, ARRIBA)]])
    w = 460; L["X"] = (w, [[(T, ARRIBA), (w - T, ABAJO)], [(w - T, ARRIBA), (T, ABAJO)]])
    w = 460; L["Y"] = (w, [[(T, ARRIBA), (w / 2, MEDIO), (w - T, ARRIBA)], [(w / 2, MEDIO), (w / 2, ABAJO)]])
    w = 430; L["Z"] = (w, [[(T, ARRIBA), (w - T, ARRIBA), (T, ABAJO), (w - T, ABAJO)]])
    # números
    w = 430; L["0"] = (w, [elipse(w / 2, MEDIO, w / 2 - T, ARRIBA - MEDIO)])
    w = 330; L["1"] = (w, [[(T + 10, 520), (w - T - 20, ARRIBA), (w - T - 20, ABAJO)]])
    w = 420; L["2"] = (w, [arco(w / 2, 480, w / 2 - T, ARRIBA - 480, 160, -35) + [(T, ABAJO), (w - T, ABAJO)]])
    w = 420; L["3"] = (w, [arco(w / 2, 510, w / 2 - T - 15, ARRIBA - 510, 150, -90) + arco(w / 2, 200, w / 2 - T, 200 - ABAJO, 90, -150)])
    w = 440; L["4"] = (w, [[(w - T - 70, ABAJO), (w - T - 70, ARRIBA), (T, 240), (w - T, 240)]])
    w = 420; L["5"] = (w, [[(w - T, ARRIBA), (T + 15, ARRIBA), (T, 380)] + arco(w / 2 - 5, 225, w / 2 - T, 225 - ABAJO + 10, 120, -150)])
    w = 430; L["6"] = (w, [elipse(w / 2, 230, w / 2 - T, 230 - ABAJO), [(T + 2, 240), (w / 2 + 60, ARRIBA)]])
    w = 410; L["7"] = (w, [[(T, ARRIBA), (w - T, ARRIBA), (w / 2 - 30, ABAJO)]])
    w = 430; L["8"] = (w, [elipse(w / 2, 510, w / 2 - T - 22, ARRIBA - 510), elipse(w / 2, 205, w / 2 - T, 205 - ABAJO)])
    w = 430; L["9"] = (w, [elipse(w / 2, 470, w / 2 - T, ARRIBA - 470), [(w - T - 2, 460), (w / 2 - 60, ABAJO)]])
    # signos
    L["."] = (2 * T + 10, [[(T + 5, ABAJO)]])
    L[","] = (2 * T + 20, [[(T + 15, ABAJO + 10), (T - 5, -90)]])
    L[":"] = (2 * T + 10, [[(T + 5, ABAJO)], [(T + 5, 420)]])
    L[";"] = (2 * T + 20, [[(T + 15, ABAJO + 10), (T - 5, -90)], [(T + 15, 420)]])
    L["!"] = (2 * T + 10, [[(T + 5, ARRIBA), (T + 5, 250)], [(T + 5, ABAJO)]])
    w = 400; L["?"] = (w, [arco(w / 2, 500, w / 2 - T, ARRIBA - 500, 160, -60) + [(w / 2, 270)], [(w / 2, ABAJO)]])
    L["-"] = (300, [[(T, 300), (300 - T, 300)]])
    L["–"] = (480, [[(T, 300), (480 - T, 300)]])
    L["—"] = (720, [[(T, 300), (720 - T, 300)]])
    L["'"] = (2 * T + 10, [[(T + 5, ARRIBA), (T + 5, 520)]])
    L["’"] = (2 * T + 20, [[(T + 15, ARRIBA), (T - 5, 520)]])
    L['"'] = (2 * T + 150, [[(T + 5, ARRIBA), (T + 5, 520)], [(T + 145, ARRIBA), (T + 145, 520)]])
    L["/"] = (360, [[(T, ABAJO - 40), (360 - T, ARRIBA + 40)]])
    L["("] = (250, [arco(330, MEDIO, 330 - T - 10, ARRIBA - MEDIO + 50, 120, 240)])
    L[")"] = (250, [arco(-80, MEDIO, 330 - T - 10, ARRIBA - MEDIO + 50, 60, -60)])
    L["+"] = (420, [[(T, 300), (420 - T, 300)], [(210, 300 - 155), (210, 300 + 155)]])
    L["×"] = (380, [[(T + 20, 160), (380 - T - 20, 440)], [(380 - T - 20, 160), (T + 20, 440)]])
    L["="] = (420, [[(T, 220), (420 - T, 220)], [(T, 400), (420 - T, 400)]])
    L["%"] = (560, [elipse(135, 545, 80, 100), elipse(425, 155, 80, 100), [(120, ABAJO - 20), (440, ARRIBA + 20)]])
    L["#"] = (500, [[(160, ABAJO), (210, ARRIBA)], [(310, ABAJO), (360, ARRIBA)], [(T, 240), (500 - T, 240)], [(T + 30, 450), (500 - T + 20, 450)]])
    L["·"] = (2 * T + 10, [[(T + 5, 330)]])
    L["…"] = (3 * (2 * T + 40), [[(T + 5, ABAJO)], [(3 * T + 45, ABAJO)], [(5 * T + 85, ABAJO)]])
    L["&"] = (520, [arco(220, 520, 120, ARRIBA - 520, -60, 220) + [(T + 10, 210)] + arco(210, 200, 155, 200 - ABAJO, 180, 300) + [(520 - T, ABAJO + 10)], [(400, 330), (520 - T, 330)]])
    L["@"] = (620, [elipse(310, MEDIO - 20, 140, 150), arco(310, MEDIO - 20, 310 - T, MEDIO - ABAJO + 20, 0, 320)])
    L[" "] = (230, [])
    return L


def forma(trazos, k=1.0, kx=1.0):
    """Le da grosor al esqueleto (puntas y uniones redondas). k achica la altura (versalitas) sin afinar el trazo."""
    partes = []
    for t in trazos:
        pts = [(x * kx, ABAJO + (y - ABAJO) * k if y >= 0 else y) for x, y in t]
        partes.append(Point(pts[0]).buffer(R, 24) if len(pts) == 1 else LineString(pts).buffer(R, 24, cap_style="round", join_style="round"))
    if not partes:
        return None
    g = unary_union(partes)
    return affinity.skew(g, xs=INCLINACION, origin=(0, 0))


def agregar_acento(g, cual, ancho, altura):
    cx = ancho / 2 + math.tan(math.radians(INCLINACION)) * (altura + 120)
    y = altura + 115
    if cual == "agudo":
        a = LineString([(cx - 40, y), (cx + 55, y + 110)]).buffer(R * 0.85, 16)
    elif cual == "dieresis":
        a = unary_union([Point(cx - 80, y + 40).buffer(R * 0.95, 16), Point(cx + 80, y + 40).buffer(R * 0.95, 16)])
    elif cual == "virgulilla":
        a = LineString(arco(cx - 55, y + 30, 55, 40, 200, 340) + arco(cx + 55, y + 30, 55, 40, 160, 20)).buffer(R * 0.8, 16)
    return unary_union([g, a])


def a_glifo(geom):
    pen = TTGlyphPen(None)
    if geom is not None and not geom.is_empty:
        polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        for p in polys:
            p = p.simplify(1.2)
            for anillo, exterior in [(p.exterior, True)] + [(i, False) for i in p.interiors]:
                pts = [(round(x), round(y)) for x, y in anillo.coords[:-1]]
                # TrueType: el contorno de afuera va en sentido horario y los huecos al revés
                area = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]))
                if (area > 0) == exterior:
                    pts.reverse()
                pen.moveTo(pts[0])
                for q in pts[1:]:
                    pen.lineTo(q)
                pen.closePath()
    return pen.glyph()


def armar(salida):
    L = letras()
    glifos, anchos, cmap = {".notdef": a_glifo(None)}, {".notdef": (500, 0)}, {}

    def poner(nombre, codigo, geom, ancho):
        glifos[nombre] = a_glifo(geom)
        izq = int(geom.bounds[0]) if geom is not None and not geom.is_empty else 0
        anchos[nombre] = (int(ancho + 2 * LADO), izq)
        if codigo is not None:
            cmap[codigo] = nombre

    def desplazar(g):
        return affinity.translate(g, LADO, 0) if g is not None else None

    for ch, (w, trazos) in L.items():
        nombre = f"u{ord(ch):04X}"
        poner(nombre, ord(ch), desplazar(forma(trazos)), w)
        if ch.isalpha():  # versalita para la minúscula
            kx = 0.86
            poner(f"u{ord(ch.lower()):04X}", ord(ch.lower()), desplazar(forma(trazos, VERSALITA, kx)), w * kx)
    alto_v = ABAJO + (ALTO - R - ABAJO) * VERSALITA
    for base, acento, codigos in [("A", "agudo", "Áá"), ("E", "agudo", "Éé"), ("I", "agudo", "Íí"), ("O", "agudo", "Óó"), ("U", "agudo", "Úú"),
                                  ("U", "dieresis", "Üü"), ("N", "virgulilla", "Ññ")]:
        w, trazos = L[base]
        poner(f"u{ord(codigos[0]):04X}", ord(codigos[0]), desplazar(agregar_acento(forma(trazos), acento, w, ALTO - R)), w)
        kx = 0.86
        poner(f"u{ord(codigos[1]):04X}", ord(codigos[1]), desplazar(agregar_acento(forma(trazos, VERSALITA, kx), acento, w * kx, alto_v)), w * kx)
    # ¡ y ¿: el ! y el ? dados vuelta
    for signo, invertido in [("!", "¡"), ("?", "¿")]:
        w, trazos = L[signo]
        g = affinity.rotate(forma(trazos), 180, origin=(w / 2 + math.tan(math.radians(INCLINACION)) * MEDIO, MEDIO))
        g = affinity.translate(g, 0, -120)
        poner(f"u{ord(invertido):04X}", ord(invertido), desplazar(g), w)

    orden = list(glifos.keys())
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(orden)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glifos)
    fb.setupHorizontalMetrics(anchos)
    fb.setupHorizontalHeader(ascent=920, descent=-220)
    fb.setupNameTable({"familyName": "River Camp", "styleName": "Regular", "uniqueFontIdentifier": "RiverCamp-Regular-1.0",
                       "fullName": "River Camp", "psName": "RiverCamp-Regular", "version": "Version 1.000",
                       "copyright": "River Camp #5 — fuente propia de River Haxball"})
    fb.setupOS2(sTypoAscender=920, sTypoDescender=-220, usWinAscent=1000, usWinDescent=260, sxHeight=int(alto_v + R), sCapHeight=ALTO, usWeightClass=800)
    fb.setupPost()
    fb.save(salida)
    return len(cmap)


if __name__ == "__main__":
    salida = sys.argv[1] if len(sys.argv) > 1 else "../recursos/RiverCamp.ttf"
    print("caracteres:", armar(salida), "→", salida)
