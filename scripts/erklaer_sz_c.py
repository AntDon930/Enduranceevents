"""Szenen der Gruppe C (25.12.2026): die wissenschaftlichen Erklär-Reels mit
eigenen Zeichnungen – Runner's High (Kopf, Blut-Hirn-Schranke, Versuch),
die ersten Minuten (Sauerstoffdefizit), Seitenstechen (Rumpf im Schnitt,
Bauchfell unter der Lupe), Herzdrift (Verlauf, Herz mit Schlagvolumen).

Geladen von insta_erklaer.lade_extra(); die Texte und Zahlen kommen aus der
Vorlage. Einsätze heißen `*_bei` (Sekunden ab Szenenbeginn) – nie `von`/`bis`,
die belegt der Renderer mit der Szenenzeit.
"""
from __future__ import annotations

import math
import random
from functools import lru_cache

from PIL import Image, ImageDraw

import insta_erklaer as E

B, H = E.B, E.H
MIDNIGHT, SOFT_BLUE, CORAL, WEISS, CREME = E.MIDNIGHT, E.SOFT_BLUE, E.CORAL, E.WEISS, E.CREME
GRUEN, GELB = E.GRUEN, E.GELB
HAUT, HAUT_S, HAAR = E.HAUT_E, E.HAUT_SCHATTEN, E.HAAR_E
ROSA, ROSA_D = (240, 168, 168), (196, 110, 116)
BLUTROT = (176, 44, 58)
LINIE = (60, 96, 120)
KOERPER = (250, 240, 226)


def _glatt(pts, n=2, zu=True):
    """Ecken abrunden (Chaikin)."""
    for _ in range(n):
        neu = []
        m = len(pts) if zu else len(pts) - 1
        for k in range(m):
            a, b = pts[k], pts[(k + 1) % len(pts)]
            neu += [(a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25),
                    (a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75)]
        pts = ([pts[0]] + neu + [pts[-1]]) if not zu else neu
    return pts


def _an(p, name, dauer, anteil):
    """Einsatz in Sekunden: `<name>_bei` aus der Vorlage oder ein Anteil der Szene."""
    v = p.get(name + "_bei")
    return float(v) if v is not None else dauer * anteil


def _titel(d, p, t, y=470):
    E.pop(d, B / 2, y, p.get("titel", ""), p.get("titel_g", 92), t - 0.05, fill=CORAL)


def _zeile(d, p, t, dauer, y=1470, name="zeile", anteil=0.6, farbe=None):
    s = p.get(name, "")
    if s:
        g = min(p.get("g", 84), 84 * 980 / max(1, E.schrift(84).getlength(s) + 40))
        E.pop(d, B / 2, y, s, g, t - _an(p, name, dauer, anteil), fill=farbe or CREME, kontur=MIDNIGHT)


def _schild(d, x, y, s, g=46, fill=MIDNIGHT, farbe=CREME, rand=None, k=1.0):
    """Kleines Etikett (abgerundet), mittig auf x/y."""
    if k <= 0:
        return
    f = E.schrift(g * k)
    w = f.getlength(s) / 2 + 22 * k
    h = (g * 0.5 + 14) * k
    d.rounded_rectangle([x - w, y - h, x + w, y + h], radius=int(h), fill=fill, outline=rand, width=4 if rand else 0)
    d.text((x, y), s, font=f, fill=farbe, anchor="mm")


def _haken(d, x, y, r, farbe=WEISS, breite=10):
    d.line([(x - r * 0.5, y), (x - r * 0.1, y + r * 0.4), (x + r * 0.55, y - r * 0.4)], fill=farbe, width=breite,
           joint="curve")


def _pfeil_v(d, x, y0, y1, farbe, breite=14, kopf=26):
    """Senkrechter Pfeil von y0 nach y1."""
    r = 1 if y1 > y0 else -1
    d.line([(x, y0), (x, y1 - r * kopf * 0.6)], fill=farbe, width=breite)
    d.polygon([(x - kopf, y1 - r * kopf), (x + kopf, y1 - r * kopf), (x, y1 + r * 2)], fill=farbe)


# ============================================================ Runner's High

@lru_cache(maxsize=None)
def _kopf(gluecklich: bool = True, leuchten: int = 0) -> Image.Image:
    """Kopf im Profil (Blick nach rechts) mit Blick ins Gehirn: Großhirn mit Windungen,
    Kleinhirn, Hirnstamm. `leuchten` 0–3: das Gehirn glüht gelb (Hochgefühl)."""
    S = 2
    w, h = 720, 860
    img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def P(pts):
        return [(x * S, y * S) for x, y in pts]

    def form(pts, fill, rand=MIDNIGHT, breite=10):
        d.polygon(P(pts), fill=fill)
        d.line(P(pts + pts[:1]), fill=rand, width=breite * S, joint="curve")

    # Hals und Schulteransatz
    form(_glatt([(250, 640), (250, 860), (480, 860), (470, 720), (450, 660)], 2), HAUT_S)
    d.line(P([(210, 850), (520, 850)]), fill=SOFT_BLUE, width=14 * S)
    # Kopf
    kopf = _glatt([(150, 420), (118, 300), (160, 160), (290, 78), (430, 86), (520, 170), (548, 270), (552, 318),
                   (626, 418), (572, 440), (578, 474), (560, 494), (572, 528), (548, 596), (470, 632), (380, 650),
                   (300, 640), (220, 560)], 3)
    form(kopf, HAUT)
    # Ohr
    d.ellipse([286 * S, 452 * S, 346 * S, 544 * S], fill=HAUT_S, outline=MIDNIGHT, width=8 * S)
    d.arc([300 * S, 468 * S, 334 * S, 524 * S], 250, 80, fill=MIDNIGHT, width=5 * S)
    # Schädelfenster: heller Schnitt, darin das Gehirn
    fenster = _glatt([(160, 380), (140, 290), (176, 182), (292, 104), (420, 110), (500, 184), (524, 276),
                      (500, 352), (400, 392), (300, 400), (240, 430)], 3)
    form(fenster, (255, 244, 232), rand=HAAR, breite=14)
    if leuchten:
        gl = Image.new("RGBA", img.size, (0, 0, 0, 0))
        dg = ImageDraw.Draw(gl)
        for r, a in ((230, 50), (190, 70), (150, 90)):
            dg.ellipse([(330 - r) * S, (250 - r * 0.78) * S, (330 + r) * S, (250 + r * 0.78) * S],
                       fill=GELB + (min(255, a + leuchten * 22),))
        maske = Image.new("L", img.size, 0)
        ImageDraw.Draw(maske).polygon(P(fenster), fill=255)
        img.paste(Image.alpha_composite(img, gl), (0, 0), maske)
        d = ImageDraw.Draw(img)
    # Hirnstamm und Kleinhirn
    d.line(P([(318, 340), (324, 384)]), fill=MIDNIGHT, width=44 * S)
    d.line(P([(318, 340), (324, 384)]), fill=ROSA_D, width=30 * S)
    form(_glatt([(196, 330), (236, 300), (290, 320), (296, 372), (250, 400), (204, 384)], 2), ROSA_D, breite=7)
    for k in range(4):
        d.arc([(204 + k * 4) * S, (318 + k * 16) * S, (292 - k * 4) * S, (372 + k * 16) * S], 200, 340,
              fill=MIDNIGHT, width=4 * S)
    # Großhirn
    hirn = _glatt([(172, 300), (166, 232), (212, 164), (300, 126), (398, 130), (474, 180), (500, 250),
                   (480, 316), (410, 350), (320, 348), (240, 330)], 3)
    form(hirn, ROSA, breite=8)
    # Windungen
    for pts in ([(200, 250), (240, 214), (286, 236), (330, 200), (372, 226)],
                [(214, 300), (262, 274), (300, 300), (350, 270), (398, 296), (440, 270)],
                [(250, 170), (290, 190), (330, 160), (380, 172)],
                [(400, 180), (430, 214), (470, 222)],
                [(420, 236), (452, 250), (478, 290)],
                [(196, 276), (224, 262)]):
        d.line(P(_glatt(pts, 2, zu=False)), fill=ROSA_D, width=9 * S, joint="curve")
    # Auge, Braue, Mund
    if gluecklich:
        d.arc([492 * S, 318 * S, 540 * S, 358 * S], 200, 340, fill=MIDNIGHT, width=9 * S)
        d.arc([486 * S, 476 * S, 566 * S, 560 * S], 20, 110, fill=MIDNIGHT, width=10 * S)
        d.ellipse([452 * S, 430 * S, 512 * S, 478 * S], fill=(246, 172, 156))
    else:
        d.ellipse([504 * S, 322 * S, 528 * S, 352 * S], fill=MIDNIGHT)
        d.line(P([(520, 528), (560, 524)]), fill=MIDNIGHT, width=9 * S)
    d.line(P([(486, 290), (540, 282)]), fill=HAAR, width=10 * S)
    # Haare: Ansatz über der Stirn und im Nacken (das Fenster bleibt frei)
    d.line(P(_glatt([(140, 430), (112, 300), (156, 150), (290, 66), (436, 74), (530, 160)], 3, zu=False)),
           fill=HAAR, width=26 * S, joint="curve")
    return img.resize((w, h), Image.LANCZOS)


def _molekuel_gross(d, x, y, r, drehung=0.0, farbe=CORAL):
    """Endorphin: eine lange Kette aus Bausteinen – groß und sperrig."""
    pts = []
    for k in range(7):
        a = drehung + k * 0.9
        pts.append((x + math.cos(a) * r * (0.35 + 0.1 * k), y + math.sin(a) * r * (0.35 + 0.1 * k)))
    d.line(pts, fill=MIDNIGHT, width=int(r * 0.34) + 8, joint="curve")
    for px, py in pts:
        rr = r * 0.3
        d.ellipse([px - rr - 5, py - rr - 5, px + rr + 5, py + rr + 5], fill=MIDNIGHT)
    for i, (px, py) in enumerate(pts):
        rr = r * 0.3
        d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=farbe if i % 2 == 0 else (255, 150, 140))


def _molekuel_klein(d, x, y, r=15):
    d.ellipse([x - r - 4, y - r - 4, x + r + 4, y + r + 4], fill=MIDNIGHT)
    d.ellipse([x - r, y - r, x + r, y + r], fill=GRUEN)
    d.ellipse([x - r * 0.5, y - r * 0.6, x, y - r * 0.1], fill=(150, 220, 190))


def sz_kopf(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook: der Kopf mit glühendem Gehirn – und die falsche Spur „Endorphine“."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    stufe = min(3, int(t * 3) % 4) if t < 1.2 else 2 + int(t * 2.5) % 2
    kopf = _kopf(True, stufe)
    wippen = 10 * math.sin(t * 3.0)
    img.alpha_composite(kopf, (int(B / 2 - 420), int(600 + wippen)))
    d = ImageDraw.Draw(img)
    for i in range(7):                                       # Funken über dem Kopf
        a = i * 0.9 + t * 0.8
        E._funkeln(d, B / 2 - 90 + 330 * math.cos(a), 760 + wippen + 210 * math.sin(a) * 0.6 - 60, 26, t + i)
    t1 = t - _an(p, "frage", dauer, 0.18)
    t2 = t - _an(p, "falsch", dauer, 0.55)
    if t1 > 0 and t2 <= 0:
        _schild(d, 800, 690, p.get("frage", "ENDORPHINE?"), 68, fill=CREME, farbe=MIDNIGHT, rand=MIDNIGHT,
                k=E.federn(t1 / 0.3))
    if t2 > 0:
        _schild(d, 790, 690, p.get("falsch", "FALSCHE SPUR"), 68, fill=CORAL, farbe=MIDNIGHT, rand=MIDNIGHT,
                k=E.federn(t2 / 0.3))
    _zeile(d, p, t, dauer, y=1490, anteil=0.6)
    return img


def sz_schranke(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Blut-Hirn-Schranke im Schnitt: oben das Blutgefäß, darunter die dichte Zellwand, unten das
    Gehirn mit Andockstellen. Große Moleküle (Endorphine) prallen ab, kleine fettlösliche
    (Endocannabinoide) schlüpfen durch und docken an."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    x0, x1 = 60, 1020
    g_oben, g_unten = 590, 850                               # Blutgefäß
    w_unten = 930                                            # Zellwand bis hier
    h_unten = 1330                                           # Gehirn bis hier
    d.rounded_rectangle([x0 - 8, g_oben - 8, x1 + 8, h_unten + 8], radius=44, fill=MIDNIGHT)
    d.rounded_rectangle([x0, g_oben, x1, h_unten], radius=38, fill=(255, 226, 222))
    d.rectangle([x0, g_oben + 38, x1, g_unten], fill=(236, 120, 124))
    d.rounded_rectangle([x0, g_oben, x1, g_oben + 80], radius=38, fill=(236, 120, 124))
    # rote Blutkörperchen treiben nach rechts
    rng = random.Random(3)
    for i in range(9):
        bx = (rng.uniform(0, 1100) + t * rng.uniform(90, 150)) % 1100 + x0 - 60
        by = rng.uniform(g_oben + 50, g_unten - 60)
        if x0 + 40 < bx < x1 - 40:
            d.ellipse([bx - 34, by - 22, bx + 34, by + 22], fill=BLUTROT)
            d.ellipse([bx - 16, by - 9, bx + 16, by + 9], fill=(150, 30, 46))
    # Gehirngewebe: Nervenzellen mit Andockstellen
    d.rectangle([x0, w_unten, x1, h_unten - 38], fill=(255, 226, 222))
    klein = bool(p.get("klein"))
    tk = t - _an(p, "klein", dauer, 0.15)
    docks = [(190, 1150), (400, 1210), (620, 1140), (850, 1200)]
    angedockt = []
    for i, (zx, zy) in enumerate(docks):
        for a in (0.4, 1.5, 2.6, 3.9, 5.2):                  # Fortsätze
            d.line([(zx, zy), (zx + 110 * math.cos(a + i), zy + 70 * math.sin(a + i))], fill=ROSA_D, width=10)
        an = klein and tk > 1.0 + i * 0.45
        angedockt.append(an)
        if an:
            puls = 1 + 0.12 * math.sin(t * 7 + i)
            for r, f in ((92 * puls, (255, 226, 150)), (72 * puls, GELB)):
                d.ellipse([zx - r, zy - r, zx + r, zy + r], fill=f)
        d.ellipse([zx - 56, zy - 56, zx + 56, zy + 56], fill=MIDNIGHT)
        d.ellipse([zx - 48, zy - 48, zx + 48, zy + 48], fill=GELB if an else ROSA)
        d.ellipse([zx - 20, zy - 20, zx + 20, zy + 20], fill=ROSA_D)
        d.pieslice([zx - 30, zy - 84, zx + 30, zy - 24], 20, 160, fill=MIDNIGHT)      # Andockstelle (Schale)
        d.pieslice([zx - 22, zy - 78, zx + 22, zy - 34], 20, 160, fill=CREME)
    # Zellwand: dicht an dicht, schmale Fugen
    zellen = 6
    zb = (x1 - x0) / zellen
    for i in range(zellen):
        a = x0 + i * zb
        d.rounded_rectangle([a + 5, g_unten, a + zb - 5, w_unten], radius=24, fill=(120, 170, 206), outline=MIDNIGHT,
                            width=7)
        d.ellipse([a + zb / 2 - 30, g_unten + 22, a + zb / 2 + 30, w_unten - 22], fill=(74, 124, 168))
    # Beschriftung
    _schild(d, x0 + 104, g_oben + 46, "BLUT", 50, fill=MIDNIGHT)
    _schild(d, x0 + 130, h_unten - 48, "GEHIRN", 50, fill=MIDNIGHT)
    tw = t - _an(p, "wand", dauer, 0.08)
    if tw > 0:
        _schild(d, B / 2, (g_unten + w_unten) / 2, p.get("wand", "BLUT-HIRN-SCHRANKE"), 54, fill=CREME, farbe=MIDNIGHT,
                rand=MIDNIGHT, k=E.federn(tw / 0.3))
    # große Moleküle: sinken zur Wand, prallen ab
    if p.get("gross"):
        tg = t - _an(p, "gross", dauer, 0.12)
        for i, mx in enumerate((250, 560, 860)):
            ph = (tg * 0.75 + i * 0.37) % 1.0 if tg > 0 else 0.0
            fall = math.sin(ph * math.pi)                    # 0 → 1 → 0: hin und zurück
            my = g_oben + 110 + (g_unten - 62 - (g_oben + 110)) * fall
            stauch = 1.0 - 0.18 * max(0.0, fall - 0.9) * 10
            _molekuel_gross(d, mx + 30 * math.sin(tg * 1.3 + i), my, 54 * stauch, drehung=t * 1.2 + i)
            if i == 1 and tg > 0.4 and not klein:
                _schild(d, mx + 30 * math.sin(tg * 1.3 + i), my - 92, "ENDORPHIN", 40, fill=MIDNIGHT, farbe=CORAL)
            if fall > 0.93 and tg > 0:                       # Aufprall-Striche
                for dx in (-70, 0, 70):
                    d.line([(mx + dx, g_unten - 6), (mx + dx * 1.4, g_unten - 44)], fill=CREME, width=7)
    # kleine Moleküle: schlüpfen durch die Fugen und docken an
    if klein:
        for i, (zx, zy) in enumerate(docks):
            fuge = x0 + round((zx - x0) / zb) * zb
            start = 0.2 + i * 0.45
            a = max(0.0, min(1.0, (tk - start) / 0.8))
            if tk <= start:
                kx, ky = fuge + 40 * math.sin(t * 2 + i), g_oben + 150 + 30 * math.sin(t * 3 + i)
            elif a < 0.5:
                u = E.weich(a * 2)
                kx, ky = fuge, g_oben + 150 + (w_unten + 10 - g_oben - 150) * u
            else:
                u = E.weich((a - 0.5) * 2)
                kx, ky = fuge + (zx - fuge) * u, w_unten + 10 + (zy - 62 - w_unten - 10) * u
            _molekuel_klein(d, kx, ky, 17)
        for j in range(5):                                   # Nachschub treibt im Blut
            kx = (j * 230 + t * 120) % 1000 + x0
            if x0 + 30 < kx < x1 - 30:
                _molekuel_klein(d, kx, g_oben + 110 + 26 * math.sin(t * 2 + j), 13)
        if all(angedockt):
            for i, (zx, zy) in enumerate(docks):
                E._funkeln(d, zx + 70, zy - 80, 24, t + i)
    _zeile(d, p, t, dauer, y=1420, anteil=0.5, farbe=CORAL if p.get("gross") and not klein else GRUEN)
    _zeile(d, p, t, dauer, y=1510, name="zeile2", anteil=0.7)
    return img


def _kapsel(d, x, y, b, farbe):
    """Tablettenkapsel, zweifarbig."""
    h = b * 0.42
    d.rounded_rectangle([x - b / 2 - 5, y - h / 2 - 5, x + b / 2 + 5, y + h / 2 + 5], radius=int(h / 2 + 5), fill=MIDNIGHT)
    d.rounded_rectangle([x - b / 2, y - h / 2, x + b / 2, y + h / 2], radius=int(h / 2), fill=CREME)
    d.rounded_rectangle([x - b / 2, y - h / 2, x, y + h / 2], radius=int(h / 2), fill=farbe)
    d.rectangle([x - b * 0.2, y - h / 2, x, y + h / 2], fill=farbe)
    d.line([(x, y - h / 2), (x, y + h / 2)], fill=MIDNIGHT, width=5)


def sz_versuch(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Der Versuch: zwei Gruppen auf dem Laufband, eine mit Blocker, eine mit Scheinmittel –
    das Hochgefühl kommt bei beiden."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    marken = p.get("marken", ["63 LÄUFER", "45 MINUTEN"])
    for i, m in enumerate(marken[:2]):
        tm = t - _an(p, "marken", dauer, 0.1) - i * 0.5
        if tm > 0:
            _schild(d, B / 2 + (-235 if i == 0 else 235), 600, m, 76, fill=CREME, farbe=MIDNIGHT, rand=CORAL,
                    k=E.federn(tm / 0.3))
    gruppen = p.get("gruppen", [["MIT BLOCKER", "blocker"], ["OHNE BLOCKER", "placebo"]])
    te = t - _an(p, "ergebnis", dauer, 2.0)                 # ohne `ergebnis_bei`: nie
    zeigen = p.get("ergebnis_bei") is not None or p.get("ergebnis")
    if p.get("ergebnis") and p.get("ergebnis_bei") is None:
        te = t - dauer * 0.25
    for i, (name, art) in enumerate(gruppen[:2]):
        tk = t - _an(p, "gruppen", dauer, 0.3) - i * 0.3
        if tk <= 0 and not p.get("ergebnis"):
            continue
        cx = B / 2 + (-245 if i == 0 else 245)
        oben, unten = 690, 1350
        d.rounded_rectangle([cx - 222, oben - 8, cx + 222, unten + 8], radius=42, fill=MIDNIGHT)
        froh = zeigen and te > i * 0.5
        d.rounded_rectangle([cx - 214, oben, cx + 214, unten], radius=36, fill=(255, 240, 200) if froh else CREME)
        d.rounded_rectangle([cx - 214, oben, cx + 214, oben + 96], radius=36, fill=CORAL if art == "blocker" else SOFT_BLUE)
        d.rectangle([cx - 214, oben + 60, cx + 214, oben + 96], fill=CORAL if art == "blocker" else SOFT_BLUE)
        d.text((cx, oben + 50), name, font=E.schrift(56), fill=MIDNIGHT, anchor="mm")
        _kapsel(d, cx - 120, oben + 160, 96, CORAL if art == "blocker" else (190, 200, 210))
        d.text((cx + 40, oben + 160), "ENDORPHINE" if art == "blocker" else "SCHEINMITTEL", font=E.schrift(40),
               fill=MIDNIGHT, anchor="mm")
        d.text((cx + 40, oben + 204), "BLOCKIERT" if art == "blocker" else "OHNE WIRKUNG", font=E.schrift(40),
               fill=CORAL if art == "blocker" else LINIE, anchor="mm")
        # Laufband
        by = unten - 110
        d.rounded_rectangle([cx - 170, by, cx + 170, by + 30], radius=15, fill=MIDNIGHT)
        for k in range(5):
            x = cx - 160 + (k * 70 + t * 240) % 320
            d.line([(x, by + 8), (x - 16, by + 22)], fill=LINIE, width=5)
        d.line([(cx + 150, by), (cx + 176, by - 150)], fill=MIDNIGHT, width=12)
        d.rounded_rectangle([cx + 130, by - 176, cx + 200, by - 140], radius=10, fill=MIDNIGHT)
        E.aufkleben(img, E.lauf(t + i * 0.2, tempo=1.5, hoehe=330), cx - 20, by + 6)
        d = ImageDraw.Draw(img)
        if froh:
            k = E.federn((te - i * 0.5) / 0.35)
            for j in range(4):
                a = j * 1.57 + t
                E._funkeln(d, cx - 30 + 150 * math.cos(a), by - 250 + 80 * math.sin(a), 22, t + j)
            _schild(d, cx, unten - 40, p.get("ergebnis_text", "HOCHGEFÜHL"), 50, fill=GRUEN, farbe=WEISS, rand=MIDNIGHT, k=k)
    _zeile(d, p, t, dauer, y=1460, anteil=0.7, farbe=GELB)
    return img


def deko_molekuele(img, c, lage):
    """Titelbild Runner's High: kleine grüne Moleküle schweben auf, eine große Kette bleibt außen."""
    d = ImageDraw.Draw(img)
    rng = random.Random(21)
    for _ in range(16):
        x, y = rng.uniform(70, B - 70), rng.uniform(lage["titel_unten"] + 30, lage["unten"] - 60)
        if abs(x - B / 2) < 190:
            continue
        _molekuel_klein(d, x, y, rng.uniform(14, 26))
    _molekuel_gross(d, B / 2 + 330, lage["oben_fig"] + 150, 62, drehung=0.6)
    for i in range(3):
        E._funkeln(d, B / 2 - 250 + i * 60, lage["oben_fig"] + 40 + i * 70, 34 - i * 6, i * 0.7)


# ====================================================== Die ersten Minuten

def sz_defizit(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Sauerstoff: der Bedarf springt beim Start sofort hoch (Stufe), die Versorgung zieht in
    zwei bis drei Minuten nach (Kurve) – die Lücke dazwischen ist das Sauerstoffdefizit.
    Darunter läuft die Figur die Zeitachse entlang: erst angestrengt, dann locker."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    links, rechts, oben, unten = 150, 990, 610, 1150
    minuten = 5.0
    start = 0.5                                              # Start bei 0,5 min auf der Achse
    X = lambda m: links + m / minuten * (rechts - links)
    ruhe, voll = unten - 70, oben + 90
    tau = 0.72                                               # Versorgung: 95 % nach rund 2,5 min

    def versorgung(m, hoch=voll):
        return ruhe if m < start else ruhe + (hoch - ruhe) * (1 - math.exp(-(m - start) / tau))

    # Achsen
    d.line([(links, oben - 20), (links, unten), (rechts + 20, unten)], fill=CREME, width=8, joint="curve")
    achse = Image.new("RGBA", (420, 70), (0, 0, 0, 0))
    ImageDraw.Draw(achse).text((210, 35), "SAUERSTOFF", font=E.schrift(52), fill=CREME, anchor="mm")
    achse = achse.rotate(90, expand=True)
    img.alpha_composite(achse, (links - 92, int((oben + unten) / 2 - 210)))
    d = ImageDraw.Draw(img)
    for m in range(0, 5):
        x = X(start + m)
        d.line([(x, unten), (x, unten + 16)], fill=CREME, width=6)
        d.text((x, unten + 52), "START" if m == 0 else f"{m} MIN", font=E.schrift(44),
               fill=CORAL if m == 0 else CREME, anchor="mm")
    tb = t - _an(p, "bedarf", dauer, 0.05)
    tv = t - _an(p, "versorgung", dauer, 9.0) if p.get("versorgung_bei") is None and not p.get("versorgung") \
        else t - _an(p, "versorgung", dauer, 0.05)
    tl = t - _an(p, "luecke", dauer, 9.0) if p.get("luecke_bei") is None and not p.get("luecke") \
        else t - _an(p, "luecke", dauer, 0.05)
    tg = t - _an(p, "gleich", dauer, 9.0) if p.get("gleich_bei") is None and not p.get("gleich") \
        else t - _an(p, "gleich", dauer, 0.05)
    ts = t - _an(p, "sanft", dauer, 9.0) if p.get("sanft_bei") is None else t - float(p["sanft_bei"])
    blass = ts > 0
    # Gleichgewicht: heller Streifen rechts
    if tg > 0:
        k = E.weich(tg / 0.5)
        eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(eb).rectangle([X(3.3), oben - 10, rechts, unten - 4], fill=GELB + (int(70 * k),))
        img.alpha_composite(eb)
        d = ImageDraw.Draw(img)
        _schild(d, (X(3.3) + rechts) / 2, oben + 20, p.get("gleich", "GLEICHGEWICHT") if isinstance(p.get("gleich"), str)
                else "GLEICHGEWICHT", 46, fill=GELB, farbe=MIDNIGHT, k=E.federn(tg / 0.3))
    # Lücke füllen
    av = E.weich(tv / 1.6) if tv > 0 else 0.0
    m_bis = start + (minuten - start) * av
    if tl > 0 and av > 0:
        k = E.weich(tl / 0.6)
        pts = [(X(start), voll)] + [(X(start + i * 0.05), versorgung(start + i * 0.05)) for i in range(0, 91)]
        eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(eb).polygon(pts, fill=CORAL + (int((110 if blass else 215) * k),))
        img.alpha_composite(eb)
        d = ImageDraw.Draw(img)
    # Bedarf: Stufe
    if tb > 0:
        ab = E.weich(tb / 0.7)
        farbe = (150, 80, 86) if blass else CORAL
        pts = [(links, ruhe), (X(start), ruhe)]
        if ab > 0.3:
            pts.append((X(start), ruhe + (voll - ruhe) * min(1.0, (ab - 0.3) / 0.3)))
        if ab > 0.6:
            pts.append((X(start) + (rechts - X(start)) * (ab - 0.6) / 0.4, voll))
        d.line(pts, fill=farbe, width=14, joint="curve")
        if ab >= 1 and not blass and float(p.get("bedarf_bei", 0)) >= 0:
            _schild(d, X(2.6), voll - 54, p.get("bedarf", "BEDARF: SOFORT OBEN"), 46, fill=CORAL, farbe=MIDNIGHT,
                    k=E.federn((tb - 0.7) / 0.3))
    # Versorgung: Kurve
    if av > 0:
        farbe = (60, 120, 100) if blass else GRUEN
        pts = [(links, ruhe)] + [(X(m / 40), versorgung(m / 40)) for m in range(0, int(m_bis * 40) + 1)]
        d.line(pts, fill=farbe, width=14, joint="curve")
        if av >= 1 and not blass and float(p.get("versorgung_bei", 0)) >= 0:
            _schild(d, X(3.4), voll + 120, p.get("versorgung", "VERSORGUNG ZIEHT NACH")
                    if isinstance(p.get("versorgung"), str) else "VERSORGUNG ZIEHT NACH", 44, fill=GRUEN, farbe=WEISS,
                    k=E.federn((tv - 1.6) / 0.3))
    # Marke 2–3 Minuten
    tm = t - _an(p, "marke", dauer, 9.0) if p.get("marke_bei") is None else t - float(p["marke_bei"])
    if tm > 0 and not blass:
        k = E.federn(tm / 0.3)
        xa, xb = X(start + 2), X(start + 3)
        for x in (xa, xb):
            for y in range(int(voll) + 10, unten, 28):
                d.line([(x, y), (x, y + 14)], fill=GELB, width=6)
        _schild(d, (xa + xb) / 2, (voll + unten) / 2 + 60, p.get("marke", "2–3 MIN"), 76, fill=GELB, farbe=MIDNIGHT, k=k)
    if tl > 0.3 and not blass:
        _schild(d, X(start) + 330, (voll + ruhe) / 2 + 40, p.get("luecke", "SAUERSTOFF-DEFIZIT")
                if isinstance(p.get("luecke"), str) else "SAUERSTOFF-DEFIZIT", 50, fill=MIDNIGHT, farbe=CORAL, rand=CORAL,
                k=E.federn((tl - 0.3) / 0.3))
    # Sanfter Start: kleinere Stufe, kleinere Lücke
    if ts > 0:
        halb = ruhe + (voll - ruhe) * 0.5
        a1 = E.weich(ts / 0.7)
        pts = [(X(start), halb)] + [(X(start + i * 0.05), versorgung(start + i * 0.05, halb)) for i in range(0, 91)]
        eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(eb).polygon(pts, fill=GELB + (int(200 * a1),))
        img.alpha_composite(eb)
        d = ImageDraw.Draw(img)
        d.line([(links, ruhe), (X(start), ruhe), (X(start), halb), (X(start) + (rechts - X(start)) * a1, halb)],
               fill=GELB, width=14, joint="curve")
        d.line([(X(m / 40), versorgung(m / 40, halb)) for m in range(int(start * 40), int((start + (minuten - start) * a1) * 40) + 1)]
               or [(X(start), ruhe)] * 2, fill=GRUEN, width=14, joint="curve")
        _schild(d, X(3.1), halb - 56, p.get("sanft", "LANGSAM STARTEN"), 56, fill=GELB, farbe=MIDNIGHT,
                k=E.federn((ts - 0.4) / 0.3))
        _schild(d, X(1.7), (halb + ruhe) / 2 + 90, p.get("sanft2", "KLEINE LÜCKE"), 46, fill=MIDNIGHT, farbe=GELB, rand=GELB,
                k=E.federn((ts - 1.0) / 0.3))
    # Figur läuft die Zeitachse entlang
    anteil = max(0.0, min(1.0, t / max(1.0, dauer - 0.5)))
    if p.get("laeufer_von") is not None:
        m_fig = float(p["laeufer_von"]) + (float(p.get("laeufer_bis", minuten)) - float(p["laeufer_von"])) * anteil
    else:
        m_fig = start + (minuten - start - 0.3) * anteil
    hart = m_fig < start + 2.2 and not p.get("locker")
    fig = E.lauf(t, tempo=1.9 if hart else 1.5, hoehe=300, mund="angestrengt" if hart else "laecheln")
    d.rounded_rectangle([links - 60, 1456, rechts + 40, 1470], radius=7, fill=LINIE)
    E.aufkleben(img, fig, X(m_fig), 1462)
    return img


def deko_stoppuhr(img, c, lage):
    """Titelbild: große Stoppuhr neben dem Läufer, die ersten Minuten rot."""
    d = ImageDraw.Draw(img)
    mx, my, r = B / 2 + c.get("uhr_dx", 290), lage["oben_fig"] + c.get("uhr_dy", 210), 150
    d.rounded_rectangle([mx - 26, my - r - 54, mx + 26, my - r + 10], radius=10, fill=MIDNIGHT)
    d.ellipse([mx - r - 12, my - r - 12, mx + r + 12, my + r + 12], fill=MIDNIGHT)
    d.ellipse([mx - r, my - r, mx + r, my + r], fill=CREME)
    d.pieslice([mx - r + 14, my - r + 14, mx + r - 14, my + r - 14], -90, 0, fill=CORAL)
    for k in range(12):
        a = k * math.pi / 6
        d.line([(mx + (r - 22) * math.sin(a), my - (r - 22) * math.cos(a)), (mx + (r - 6) * math.sin(a), my - (r - 6) * math.cos(a))],
               fill=MIDNIGHT, width=7)
    a = math.radians(84)
    d.line([(mx, my), (mx + (r - 36) * math.sin(a), my - (r - 36) * math.cos(a))], fill=MIDNIGHT, width=12)
    d.ellipse([mx - 16, my - 16, mx + 16, my + 16], fill=MIDNIGHT)


# ============================================================ Seitenstechen

def _rumpf(magen: float, bauchfell: float, zwerchfell: float, stich: float) -> Image.Image:
    """Rumpf von vorn im Schnitt: Rippen, Lunge, Herz, Zwerchfell (Kuppel), Leber, Magen, Darm –
    und das Bauchfell als doppelte Haut um den Bauchraum (außen an der Bauchwand, innen um die
    Organe). `magen` 1.0–1.4: gefüllter Magen; `bauchfell`/`zwerchfell` 0–1: hervorgehoben;
    `stich` 0–1: Schmerzpunkt seitlich unter dem Rippenbogen."""
    S = 2
    w, h = 720, 960
    img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def P(pts):
        return [(x * S, y * S) for x, y in pts]

    def form(pts, fill, rand=MIDNIGHT, breite=9):
        d.polygon(P(pts), fill=fill)
        d.line(P(pts + pts[:1]), fill=rand, width=breite * S, joint="curve")

    # Körperumriss: Hals, Schultern, Taille, Becken (Arme angeschnitten)
    umriss = _glatt([(300, 20), (420, 20), (424, 96), (560, 130), (650, 190), (676, 330), (610, 350), (590, 300),
                     (574, 480), (560, 620), (584, 780), (600, 950), (120, 950), (136, 780), (160, 620), (146, 480),
                     (130, 300), (110, 350), (44, 330), (70, 190), (160, 130), (296, 96)], 3)
    form(umriss, KOERPER, breite=10)
    d.line(P([(126, 930), (594, 930)]), fill=SOFT_BLUE, width=12 * S)
    # Rippen
    for k in range(6):
        y = 190 + k * 44
        br = 150 + k * 9
        for sx in (-1, 1):
            d.arc([(360 - br if sx < 0 else 360) * S, (y - 34) * S, (360 if sx < 0 else 360 + br) * S, (y + 54) * S],
                  (180 if sx < 0 else 270), (270 if sx < 0 else 360), fill=(224, 204, 184), width=7 * S)
    d.line(P([(360, 150), (360, 430)]), fill=(224, 204, 184), width=12 * S)   # Brustbein
    # Lungenflügel
    for sx in (-1, 1):
        lunge = _glatt([(360 + sx * 30, 170), (360 + sx * 120, 160), (360 + sx * 182, 250), (360 + sx * 196, 380),
                        (360 + sx * 150, 428), (360 + sx * 60, 410), (360 + sx * 26, 330)], 3)
        form(lunge, (244, 180, 176), breite=7)
        for (a, b) in (((40, 230), (120, 290)), ((60, 260), (90, 360)), ((60, 300), (150, 370))):
            d.line(P([(360 + sx * a[0], a[1]), (360 + sx * b[0], b[1])]), fill=ROSA_D, width=5 * S)
    # Herz
    form(_glatt([(350, 300), (400, 290), (430, 340), (400, 410), (350, 400), (330, 350)], 3), (214, 72, 86), breite=6)
    # Zwerchfell: Doppelkuppel, trennt Brust und Bauch
    zf = (150, 70, 60) if zwerchfell <= 0 else tuple(int(a + (b - a) * zwerchfell) for a, b in zip((150, 70, 60), GELB))
    kuppel = _glatt([(152, 492), (200, 440), (280, 424), (360, 452), (440, 424), (520, 440), (568, 492)], 3, zu=False)
    d.line(P(kuppel), fill=MIDNIGHT, width=(22 + int(8 * zwerchfell)) * S, joint="curve")
    d.line(P(kuppel), fill=zf, width=(13 + int(8 * zwerchfell)) * S, joint="curve")
    # Bauchraum: äußere Haut des Bauchfells (an der Bauchwand)
    aussen = _glatt([(166, 500), (240, 452), (360, 474), (480, 452), (554, 500), (544, 640), (566, 800), (540, 900),
                     (180, 900), (154, 800), (176, 640)], 3)
    d.polygon(P(aussen), fill=(255, 232, 214))
    # Leber (im Bild links = rechte Körperseite), Magen (im Bild rechts), Darm
    form(_glatt([(190, 520), (250, 480), (350, 500), (420, 540), (380, 610), (270, 630), (196, 600)], 3), (156, 74, 70), breite=7)
    mg = magen
    mx, my = 470, 580
    magen_pts = [(mx - 60 * mg, my - 70 * mg), (mx + 10 * mg, my - 84 * mg), (mx + 70 * mg, my - 30 * mg),
                 (mx + 64 * mg, my + 50 * mg), (mx + 4 * mg, my + 84 * mg), (mx - 50 * mg, my + 60 * mg),
                 (mx - 30 * mg, my + 4 * mg)]
    form(_glatt(magen_pts, 3), (250, 196, 150), breite=7)
    if mg > 1.05:                                            # Füllung im Magen
        d.chord([(mx - 44 * mg) * S, (my - 30 * mg) * S, (mx + 58 * mg) * S, (my + 74 * mg) * S], 0, 180,
                fill=(240, 150, 90))
    darm = [(214, 690), (300, 660), (400, 680), (500, 664), (510, 730), (420, 750), (300, 736), (220, 760),
            (236, 820), (340, 800), (440, 820), (506, 800), (500, 860), (380, 868), (260, 864)]
    d.line(P(_glatt(darm, 2, zu=False)), fill=MIDNIGHT, width=44 * S, joint="curve")
    d.line(P(_glatt(darm, 2, zu=False)), fill=(238, 160, 150), width=31 * S, joint="curve")
    # Bauchfell: zwei Häute – außen blau (Bauchwand), innen grün (um die Organe)
    innen = _glatt([(186, 512), (246, 472), (360, 492), (474, 472), (534, 512), (526, 640), (546, 796), (524, 880),
                    (196, 880), (174, 796), (194, 640)], 3)
    ba = int(255 * (0.35 + 0.65 * bauchfell))
    eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
    de = ImageDraw.Draw(eb)
    de.line(P(aussen + aussen[:1]), fill=(74, 150, 214, ba), width=(7 + int(7 * bauchfell)) * S, joint="curve")
    de.line(P(innen + innen[:1]), fill=GRUEN + (ba,), width=(6 + int(6 * bauchfell)) * S, joint="curve")
    img.alpha_composite(eb)
    d = ImageDraw.Draw(img)
    # Stich: seitlich unter dem Rippenbogen
    if stich > 0:
        sx_, sy_ = 182, 560
        for r, a in ((92, 70), (64, 120), (40, 200)):
            rr = r * (0.8 + 0.3 * stich)
            eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
            ImageDraw.Draw(eb).ellipse([(sx_ - rr) * S, (sy_ - rr) * S, (sx_ + rr) * S, (sy_ + rr) * S], fill=CORAL + (a,))
            img.alpha_composite(eb)
        d = ImageDraw.Draw(img)
        blitz = [(sx_ - 34, sy_ - 104), (sx_ - 82, sy_ + 2), (sx_ - 36, sy_ + 2), (sx_ - 62, sy_ + 92), (sx_ + 34, sy_ - 26),
                 (sx_ - 12, sy_ - 26), (sx_ + 22, sy_ - 104)]
        d.polygon(P(blitz), fill=GELB)
        d.line(P(blitz + blitz[:1]), fill=MIDNIGHT, width=5 * S, joint="curve")
    return img.resize((w, h), Image.LANCZOS)


def _lupe(img, cx, cy, r, t, reibung: float, k: float = 1.0):
    """Lupe aufs Bauchfell: oben die Bauchwand mit ihrer Haut (blau), unten das Organ mit seiner
    Haut (grün), dazwischen ein Gleitfilm. Mit `reibung` pressen sich die Häute aufeinander
    und scheuern."""
    if k <= 0:
        return
    S = 2
    r = r * k
    g = int(r * 2 * S)
    bild = Image.new("RGBA", (g, g), (0, 0, 0, 0))
    d = ImageDraw.Draw(bild)
    m = g / 2
    spalt = (34 - 30 * reibung) * S * k
    schub = math.sin(t * (9 if reibung > 0.3 else 2.2)) * (26 if reibung > 0.3 else 12) * S
    # Bauchwand (Muskel) oben
    d.rectangle([0, 0, g, m - spalt / 2], fill=(214, 110, 104))
    for i in range(-2, 14):
        x = i * 60 * S * k + schub
        d.line([(x, 0), (x + 50 * S * k, m - spalt / 2)], fill=(184, 80, 80), width=int(6 * S * k))
    d.rectangle([0, m - spalt / 2 - 26 * S * k, g, m - spalt / 2], fill=(74, 150, 214))
    # Organ unten
    d.rectangle([0, m + spalt / 2, g, g], fill=(250, 196, 150))
    for i in range(-2, 12):
        x = i * 70 * S * k - schub
        d.ellipse([x, m + spalt / 2 + 60 * S * k, x + 40 * S * k, m + spalt / 2 + 100 * S * k], fill=(236, 170, 120))
    d.rectangle([0, m + spalt / 2, g, m + spalt / 2 + 26 * S * k], fill=GRUEN)
    # Gleitfilm
    d.rectangle([0, m - spalt / 2, g, m + spalt / 2], fill=(214, 240, 250))
    if reibung > 0.3:                                        # Scheuerstellen
        for i in range(5):
            x = (i * 0.2 + 0.1) * g + schub * 0.5
            z = 20 * S * k
            d.polygon([(x - z, m), (x - z * 0.3, m - z * 0.5), (x, m - z * 1.2), (x + z * 0.3, m - z * 0.5), (x + z, m),
                       (x + z * 0.3, m + z * 0.5), (x, m + z * 1.2), (x - z * 0.3, m + z * 0.5)], fill=CORAL)
    maske = Image.new("L", (g, g), 0)
    ImageDraw.Draw(maske).ellipse([0, 0, g - 1, g - 1], fill=255)
    bild.putalpha(maske)
    bild = bild.resize((int(r * 2), int(r * 2)), Image.LANCZOS)
    d0 = ImageDraw.Draw(img)
    # Griff und Rahmen
    d0.line([(cx + r * 0.7, cy + r * 0.7), (cx + r * 1.25, cy + r * 1.25)], fill=MIDNIGHT, width=int(40 * k))
    d0.line([(cx + r * 0.74, cy + r * 0.74), (cx + r * 1.22, cy + r * 1.22)], fill=(150, 104, 70), width=int(24 * k))
    d0.ellipse([cx - r - 14, cy - r - 14, cx + r + 14, cy + r + 14], fill=MIDNIGHT)
    img.alpha_composite(bild, (int(cx - r), int(cy - r)))
    d0 = ImageDraw.Draw(img)
    d0.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], outline=CREME, width=8)
    if k >= 1:
        _schild(d0, cx, cy - r * 0.56, "BAUCHWAND", 38, fill=MIDNIGHT)
        _schild(d0, cx, cy + r * 0.6, "ORGAN", 38, fill=MIDNIGHT)
        if reibung < 0.3:
            _schild(d0, cx, cy, "GLEITFILM", 34, fill=CREME, farbe=MIDNIGHT)


def sz_rumpf(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Seitenstechen im Körper: Rumpf im Schnitt, wahlweise mit Stich, Zwerchfell-Etikett,
    hervorgehobenem Bauchfell, Lupe auf die zwei Häute und gefülltem Magen."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    lupe = bool(p.get("lupe"))
    cx = 330 if lupe else B / 2
    tst = t - _an(p, "stich", dauer, 9.0) if not p.get("stich") else t - _an(p, "stich", dauer, 0.1)
    stich = (0.6 + 0.4 * abs(math.sin(t * 6))) if tst > 0 else 0.0
    tzw = t - _an(p, "zwerchfell", dauer, 9.0) if not p.get("zwerchfell") else t - _an(p, "zwerchfell", dauer, 0.2)
    tbf = t - _an(p, "bauchfell", dauer, 9.0) if not p.get("bauchfell") else t - _an(p, "bauchfell", dauer, 0.1)
    tmg = t - _an(p, "magen", dauer, 9.0) if not p.get("magen") else t - _an(p, "magen", dauer, 0.2)
    magen = 1.0 + 0.5 * E.weich(tmg / 1.2) if tmg > 0 else 1.0
    bf = (0.75 + 0.25 * math.sin(t * 5)) * E.weich(tbf / 0.4) if tbf > 0 else 0.0
    zw = E.weich(tzw / 0.4) * (0.7 + 0.3 * math.sin(t * 5)) if tzw > 0 and p.get("zwerchfell_leuchtet", True) else 0.0
    rumpf = _rumpf(round(magen, 2), round(bf, 1), round(zw, 1), round(stich, 1))
    skal = float(p.get("skal", 0.94 if not lupe else 0.86))
    if skal != 1.0:
        rumpf = rumpf.resize((int(rumpf.width * skal), int(rumpf.height * skal)), Image.LANCZOS)
    oben = 540
    x0 = int(cx - rumpf.width / 2)
    img.alpha_composite(rumpf, (x0, oben))
    d = ImageDraw.Draw(img)
    R = lambda x, y: (x0 + x * skal, oben + y * skal)        # Punkt der Zeichnung im Bild

    def etikett(punkt, x, y, s, tt, fill=CREME, farbe=MIDNIGHT, g=50):
        if tt <= 0:
            return
        k = E.federn(tt / 0.3)
        px, py = R(*punkt)
        d.line([(px, py), (x, y)], fill=CREME, width=6)
        d.ellipse([px - 11, py - 11, px + 11, py + 11], fill=CREME, outline=MIDNIGHT, width=4)
        _schild(d, x, y, s, g, fill=fill, farbe=farbe, rand=MIDNIGHT, k=k)

    if tzw > 0:
        etikett((470, 430), cx + 250, oben + 300 * skal - 190, p.get("zwerchfell", "ZWERCHFELL")
                if isinstance(p.get("zwerchfell"), str) else "ZWERCHFELL", tzw)
    tk = t - _an(p, "kein", dauer, 9.0) if not p.get("kein") else t - _an(p, "kein", dauer, 0.55)
    if tk > 0:
        _schild(d, cx + 250, oben + 300 * skal - 100, p.get("kein", "KEIN KRAMPF"), 58, fill=CORAL, farbe=MIDNIGHT,
                rand=MIDNIGHT, k=E.federn(tk / 0.3))
    if tst > 0 and p.get("stich_text"):
        etikett((150, 560), cx - 280, oben + 820 * skal, p["stich_text"], tst - 0.3, fill=GELB)
    if tbf > 0 and not lupe:
        etikett((548, 700), cx + 290, oben + 760 * skal, "BAUCHFELL", tbf - 0.2, fill=GRUEN, farbe=WEISS)
    if tmg > 0.5:
        etikett((500, 590), (cx + 300) if not lupe else 760, oben + 600 * skal if not lupe else 640,
                p.get("magen_text", "VOLLER MAGEN"), tmg - 0.5, fill=(250, 196, 150))
    if lupe:
        tl = t - _an(p, "lupe", dauer, 0.12)
        k = E.federn(tl / 0.4) if tl > 0 else 0.0
        lx, ly, lr = 790, 1040, 230
        if k > 0:
            px, py = R(556, 700)
            d.line([(px, py), (lx - lr * 0.8, ly - lr * 0.3)], fill=CREME, width=6)
            d.ellipse([px - 14, py - 14, px + 14, py + 14], fill=CREME, outline=MIDNIGHT, width=4)
        tr = t - _an(p, "reibung", dauer, 9.0) if not p.get("reibung") else t - _an(p, "reibung", dauer, 0.25)
        _lupe(img, lx, ly, lr, t, E.weich(tr / 0.6) if tr > 0 else 0.0, k)
        d = ImageDraw.Draw(img)
        if tl > 0.5:
            _schild(d, lx, ly - lr - 60, p.get("lupe_titel", "BAUCHFELL: 2 HÄUTE"), 50, fill=GRUEN, farbe=WEISS,
                    rand=MIDNIGHT, k=E.federn((tl - 0.5) / 0.3))
        if tr > 0.4:
            _schild(d, lx, ly + lr + 64, p.get("reibung_text", "REIBUNG"), 60, fill=CORAL, farbe=MIDNIGHT, rand=MIDNIGHT,
                    k=E.federn((tr - 0.4) / 0.3))
    _zeile(d, p, t, dauer, y=1480, anteil=0.6)
    return img


def _icon(d, art, x, y, r, t=0.0):
    """Einfache Zeichen für die Kacheln (Mitte x/y, Halbmesser r)."""
    if art == "uhr":
        d.ellipse([x - r - 7, y - r - 7, x + r + 7, y + r + 7], fill=MIDNIGHT)
        d.ellipse([x - r, y - r, x + r, y + r], fill=CREME)
        d.pieslice([x - r + 10, y - r + 10, x + r - 10, y + r - 10], -90, -30, fill=CORAL)
        d.line([(x, y), (x, y - r * 0.62)], fill=MIDNIGHT, width=10)
        d.line([(x, y), (x + r * 0.5, y - r * 0.3)], fill=MIDNIGHT, width=10)
        d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=MIDNIGHT)
    elif art == "teller":
        d.ellipse([x - r - 7, y - r * 0.55 - 7, x + r + 7, y + r * 0.55 + 7], fill=MIDNIGHT)
        d.ellipse([x - r, y - r * 0.55, x + r, y + r * 0.55], fill=CREME)
        d.ellipse([x - r * 0.62, y - r * 0.32, x + r * 0.62, y + r * 0.32], fill=(240, 226, 204))
        for k in range(5):                                   # Nudelberg
            a = k * 1.2
            d.arc([x - r * 0.42 + 12 * math.cos(a), y - r * 0.5 + 8 * math.sin(a), x + r * 0.42 + 12 * math.cos(a),
                   y + r * 0.12 + 8 * math.sin(a)], 180 + k * 20, 360 + k * 20, fill=GELB, width=9)
        d.ellipse([x - 16, y - r * 0.5, x + 16, y - r * 0.5 + 30], fill=CORAL)
    elif art == "saft":
        d.polygon([(x - r * 0.5, y - r * 0.7), (x + r * 0.5, y - r * 0.7), (x + r * 0.36, y + r), (x - r * 0.36, y + r)],
                  fill=MIDNIGHT)
        d.polygon([(x - r * 0.5 + 9, y - r * 0.7 + 9), (x + r * 0.5 - 9, y - r * 0.7 + 9), (x + r * 0.36 - 7, y + r - 9),
                   (x - r * 0.36 + 7, y + r - 9)], fill=CREME)
        d.polygon([(x - r * 0.44 + 9, y - r * 0.2), (x + r * 0.44 - 9, y - r * 0.2), (x + r * 0.36 - 7, y + r - 9),
                   (x - r * 0.36 + 7, y + r - 9)], fill=(250, 160, 70))
        d.line([(x + r * 0.1, y + r * 0.5), (x + r * 0.5, y - r * 1.1)], fill=CORAL, width=10)
    elif art == "tempo":                                     # Tacho, Nadel geht zurück
        d.pieslice([x - r - 7, y - r * 0.4 - 7, x + r + 7, y + r * 1.6 + 7], 180, 360, fill=MIDNIGHT)
        d.pieslice([x - r, y - r * 0.4, x + r, y + r * 1.6], 180, 360, fill=CREME)
        d.pieslice([x - r, y - r * 0.4, x + r, y + r * 1.6], 300, 360, fill=CORAL)
        w = math.radians(215 + 25 * math.sin(t * 2))
        d.line([(x, y + r * 0.6), (x + r * 0.8 * math.cos(w), y + r * 0.6 + r * 0.8 * math.sin(w))], fill=MIDNIGHT, width=12)
        d.ellipse([x - 14, y + r * 0.6 - 14, x + 14, y + r * 0.6 + 14], fill=MIDNIGHT)
    elif art == "atmen":                                     # Lungenflügel, heben und senken sich
        a = 1 + 0.1 * math.sin(t * 3)
        d.line([(x, y - r), (x, y - r * 0.2)], fill=MIDNIGHT, width=16)
        for s in (-1, 1):
            d.ellipse([x + s * r * 0.5 - r * 0.5 * a - 6, y - r * 0.5 * a - 6, x + s * r * 0.5 + r * 0.5 * a + 6,
                       y + r * 0.9 * a + 6], fill=MIDNIGHT)
            d.ellipse([x + s * r * 0.5 - r * 0.5 * a, y - r * 0.5 * a, x + s * r * 0.5 + r * 0.5 * a, y + r * 0.9 * a],
                      fill=(244, 180, 176))
    elif art == "druck":                                     # Hand drückt auf die Stelle
        d.ellipse([x - r * 0.5 - 7, y - r * 0.2 - 7, x + r * 0.5 + 7, y + r * 0.8 + 7], fill=MIDNIGHT)
        d.ellipse([x - r * 0.5, y - r * 0.2, x + r * 0.5, y + r * 0.8], fill=CORAL)
        dr = 10 * abs(math.sin(t * 4))
        for s in (-1, 1):
            xa = x + s * (r * 1.25 - dr)
            d.line([(xa, y + r * 0.3), (x + s * r * 0.72, y + r * 0.3)], fill=MIDNIGHT, width=14)
            d.polygon([(x + s * r * 0.6, y + r * 0.3), (x + s * r * 0.86, y + r * 0.08), (x + s * r * 0.86, y + r * 0.52)],
                      fill=MIDNIGHT)
    elif art == "beugen":                                    # Strichfigur beugt sich vor
        d.line([(x - r * 0.5, y + r), (x - r * 0.35, y + r * 0.2), (x + r * 0.45, y - r * 0.2)], fill=MIDNIGHT, width=18,
               joint="curve")
        d.line([(x + r * 0.2, y - r * 0.05), (x + r * 0.3, y + r * 0.55)], fill=MIDNIGHT, width=14)
        d.ellipse([x + r * 0.4, y - r * 0.62, x + r * 0.96, y - r * 0.06], fill=HAUT, outline=MIDNIGHT, width=8)
    elif art == "thermo":                                    # Thermometer
        d.rounded_rectangle([x - 20, y - r, x + 20, y + r * 0.5], radius=20, fill=CREME, outline=MIDNIGHT, width=7)
        d.ellipse([x - 38, y + r * 0.3, x + 38, y + r * 0.3 + 76], fill=CORAL, outline=MIDNIGHT, width=7)
        d.rectangle([x - 8, y - r * 0.4, x + 8, y + r * 0.45], fill=CORAL)
    elif art == "tropfen":
        d.polygon([(x, y - r), (x - r * 0.62, y + r * 0.2), (x + r * 0.62, y + r * 0.2)], fill=MIDNIGHT)
        d.ellipse([x - r * 0.66, y - r * 0.2, x + r * 0.66, y + r], fill=MIDNIGHT)
        d.polygon([(x, y - r + 16), (x - r * 0.5, y + r * 0.2), (x + r * 0.5, y + r * 0.2)], fill=SOFT_BLUE)
        d.ellipse([x - r * 0.55, y - r * 0.1, x + r * 0.55, y + r - 9], fill=SOFT_BLUE)


def sz_hilfen(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Kacheln mit Zeichen: `kacheln` = [[Zeichen, Zeile 1, Zeile 2], …] – zwei breite Kacheln
    untereinander oder vier im Quadrat; poppen nacheinander auf (`bei`)."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    ka = p.get("kacheln", [])
    bei = E._zeitpunkte(p, len(ka), dauer, 0.12, 0.85)
    vier = len(ka) > 2
    for i, eintrag in enumerate(ka[:4]):
        art, z1 = eintrag[0], eintrag[1]
        z2 = eintrag[2] if len(eintrag) > 2 else ""
        tt = t - bei[i]
        if tt <= 0:
            continue
        k = E.federn(tt / 0.35)
        if vier:
            cx, cy = B / 2 + (-245 if i % 2 == 0 else 245), 800 + (i // 2) * 400
            bw, bh = 222 * k, 180 * k
        else:
            cx, cy = B / 2, 790 + i * 400
            bw, bh = 460 * k, 175 * k
        farbe = p.get("farben", [GRUEN] * 4)[i] if p.get("farben") else None
        d.rounded_rectangle([cx - bw - 8, cy - bh - 8, cx + bw + 8, cy + bh + 8], radius=46, fill=MIDNIGHT)
        d.rounded_rectangle([cx - bw, cy - bh, cx + bw, cy + bh], radius=40, fill=CREME)
        if k < 0.98:
            continue
        if vier:
            _icon(d, art, cx, cy - 62, 78, tt)
            d.text((cx, cy + 82), z1, font=E.schrift(min(60, 60 * 400 / max(1, E.schrift(60).getlength(z1)))), fill=MIDNIGHT,
                   anchor="mm")
            if z2:
                d.text((cx, cy + 136), z2, font=E.schrift(40), fill=LINIE, anchor="mm")
        else:
            _icon(d, art, cx - 310, cy - 6, 100, tt)
            g1 = min(84, 84 * 560 / max(1, E.schrift(84).getlength(z1)))
            d.text((cx + 110, cy - (36 if z2 else 0)), z1, font=E.schrift(g1), fill=MIDNIGHT, anchor="mm")
            if z2:
                g2 = min(56, 56 * 560 / max(1, E.schrift(56).getlength(z2)))
                d.text((cx + 110, cy + 54), z2, font=E.schrift(g2), fill=tuple(farbe) if farbe else CORAL, anchor="mm")
    _zeile(d, p, t, dauer, y=1480, anteil=0.75)
    return img


def deko_stich(img, c, lage):
    """Titelbild Seitenstechen: Blitz und Schmerzringe an der Flanke der Figur."""
    d = ImageDraw.Draw(img)
    sx, sy = B / 2 + c.get("stich_dx", 150), lage["oben_fig"] + c.get("stich_dy", 430)
    hell = CREME if lage["farbe"] == "coral" else CORAL
    for r in (150, 110, 70):
        d.arc([sx - r, sy - r, sx + r, sy + r], -60, 60, fill=hell, width=12)
    bx, by, k = sx + 215, sy - 10, 1.5
    blitz = [(bx - 34 * k, by - 104 * k), (bx - 82 * k, by + 2 * k), (bx - 36 * k, by + 2 * k), (bx - 62 * k, by + 92 * k),
             (bx + 34 * k, by - 26 * k), (bx - 12 * k, by - 26 * k), (bx + 22 * k, by - 104 * k)]
    d.polygon(blitz, fill=GELB)
    d.line(blitz + blitz[:1], fill=MIDNIGHT, width=9, joint="curve")


# ================================================================ Herzdrift

def sz_drift(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Tempo und Puls über die Zeit: Das Tempo bleibt eine gerade Linie, der Puls läuft nach
    10–20 Minuten langsam nach oben weg."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    links, rechts, oben, unten = 150, 990, 620, 1170
    minuten = float(p.get("minuten", 60))
    X = lambda m: links + m / minuten * (rechts - links)
    d.line([(links, oben - 20), (links, unten), (rechts + 20, unten)], fill=CREME, width=8, joint="curve")
    for m in range(0, int(minuten) + 1, 15):
        x = X(m)
        d.line([(x, unten), (x, unten + 16)], fill=CREME, width=6)
        d.text((x, unten + 52), "START" if m == 0 else f"{m} MIN", font=E.schrift(44), fill=CREME, anchor="mm")
    y_tempo = unten - 150
    y_puls0 = oben + 300
    knick = float(p.get("knick", 15))
    anstieg = float(p.get("anstieg", 230))

    def puls(m):
        if m < 3:
            return unten - 60 - (unten - 60 - y_puls0) * (1 - math.exp(-m / 0.9))
        if m < knick:
            return y_puls0
        return y_puls0 - anstieg * ((m - knick) / (minuten - knick)) ** 1.15

    a = E.weich(t / max(1.2, _an(p, "linien", dauer, 0.55)))
    m_bis = minuten * a
    tz = t - _an(p, "zone", dauer, 9.0) if not p.get("zone") else t - _an(p, "zone", dauer, 0.3)
    if tz > 0:
        k = E.weich(tz / 0.4)
        eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(eb).rectangle([X(10), oben - 10, X(20), unten - 4], fill=GELB + (int(80 * k),))
        img.alpha_composite(eb)
        d = ImageDraw.Draw(img)
        _schild(d, X(15), oben + 20, p.get("zone", "AB 10–20 MIN") if isinstance(p.get("zone"), str) else "AB 10–20 MIN", 52,
                fill=GELB, farbe=MIDNIGHT, k=E.federn(tz / 0.3))
    d.line([(links, y_tempo), (X(m_bis), y_tempo)], fill=SOFT_BLUE, width=14)
    pts = [(X(i / 4), puls(i / 4)) for i in range(0, int(m_bis * 4) + 1)]
    if len(pts) > 1:
        d.line(pts, fill=CORAL, width=14, joint="curve")
    if a > 0.25:
        _schild(d, X(7), y_tempo + 56, p.get("tempo_text", "TEMPO: GLEICH"), 46, fill=SOFT_BLUE, farbe=MIDNIGHT)
    if a >= 1:
        xe, ye = X(minuten), puls(minuten)
        r = 20 * (1 + 0.15 * math.sin(t * 7))
        d.ellipse([xe - r, ye - r, xe + r, ye + r], fill=CORAL, outline=CREME, width=5)
        _schild(d, X(minuten) - 150, ye - 64, p.get("puls_text", "PULS: STEIGT"), 50, fill=CORAL, farbe=MIDNIGHT)
        if p.get("plus"):
            tp = t - _an(p, "plus", dauer, 0.6)
            if tp > 0:
                _pfeil_v(d, X(minuten) + 2, y_puls0 - 6, ye + 34, GELB, 10, 20)
                _schild(d, X(minuten) - 130, (y_puls0 + ye) / 2 + 26, p["plus"], 60, fill=GELB, farbe=MIDNIGHT,
                        k=E.federn(tp / 0.3))
    tn = t - _an(p, "name", dauer, 9.0) if not p.get("name") else t - _an(p, "name", dauer, 0.15)
    if tn > 0:
        _schild(d, X(minuten * 0.42), oben + 130, p["name"], 84, fill=MIDNIGHT, farbe=CORAL, rand=CORAL, k=E.federn(tn / 0.3))
    # Figur läuft mit – das Gesicht wird mit der Zeit angestrengter
    anteil = max(0.0, min(1.0, t / max(1.0, dauer - 0.4)))
    m_fig = 4 + (minuten - 8) * anteil
    spaet = m_fig > knick + 12
    d.rounded_rectangle([links - 60, 1456, rechts + 40, 1470], radius=7, fill=LINIE)
    E.aufkleben(img, E.lauf(t, tempo=1.5, hoehe=250, mund="angestrengt" if spaet else "laecheln"), X(m_fig), 1462)
    return img


def _herz(schlag: float, groesse: int = 420) -> Image.Image:
    """Herz von vorn, vereinfacht anatomisch: Kammern, Vorhöfe, Aortenbogen, Lungenschlagader,
    Hohlvene, Herzkranzgefäße. `schlag` 0–1: zieht sich zusammen."""
    S = 2
    w = h = 600
    img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    z = 1 - 0.07 * schlag                                    # zusammengezogen

    def P(pts):
        return [((300 + (x - 300) * z) * S, (330 + (y - 330) * z) * S) for x, y in pts]

    def rohr(pts, farbe, breite):
        pp = [(x * S, y * S) for x, y in pts]
        d.line(pp, fill=MIDNIGHT, width=(breite + 16) * S, joint="curve")
        for x, y in (pp[0], pp[-1]):
            r = (breite + 16) * S / 2
            d.ellipse([x - r, y - r, x + r, y + r], fill=MIDNIGHT)
        d.line(pp, fill=farbe, width=breite * S, joint="curve")
        for x, y in (pp[0], pp[-1]):
            r = breite * S / 2
            d.ellipse([x - r, y - r, x + r, y + r], fill=farbe)

    rot, blau = (214, 60, 76), (84, 130, 200)
    rohr(_glatt([(170, 250), (160, 120), (180, 40)], 2, zu=False), blau, 44)                 # obere Hohlvene
    rohr(_glatt([(330, 250), (320, 130), (390, 80), (460, 120), (470, 230)], 3, zu=False), rot, 56)   # Aortenbogen
    for dx in (-36, 0, 36):                                                                   # Abgänge
        rohr([(390 + dx, 84), (390 + dx * 1.3, 24)], rot, 20)
    rohr(_glatt([(250, 270), (260, 180), (200, 130), (120, 130)], 3, zu=False), blau, 46)    # Lungenschlagader
    # Vorhöfe
    for pts, f in (([(120, 230), (190, 200), (250, 240), (240, 320), (150, 320)], (150, 150, 214)),
                   ([(370, 240), (450, 210), (500, 260), (480, 330), (380, 330)], (236, 110, 120))):
        q = P(_glatt(pts, 3))
        d.polygon(q, fill=f)
        d.line(q + q[:1], fill=MIDNIGHT, width=9 * S, joint="curve")
    # Kammern (Herzkörper)
    koerper = P(_glatt([(130, 300), (250, 270), (330, 280), (480, 300), (510, 380), (440, 500), (330, 580),
                        (290, 584), (190, 500), (120, 400)], 3))
    d.polygon(koerper, fill=rot)
    d.line(koerper + koerper[:1], fill=MIDNIGHT, width=10 * S, joint="curve")
    # Furche zwischen den Kammern + Kranzgefäße
    d.line(P(_glatt([(300, 290), (280, 400), (300, 560)], 2, zu=False)), fill=(150, 30, 46), width=8 * S, joint="curve")
    for pts in ([(292, 330), (230, 380), (200, 450)], [(288, 420), (350, 450), (390, 500)], [(296, 310), (380, 330), (450, 380)]):
        d.line(P(_glatt(pts, 2, zu=False)), fill=(255, 150, 150), width=6 * S, joint="curve")
    d.ellipse(P([(170, 330)]) [0] + P([(230, 380)])[0], fill=(240, 110, 124))                # Glanz
    return img.resize((groesse, groesse), Image.LANCZOS)


def _becher(d, x, y, b, h, fuell, farbe=BLUTROT, text="", wert=""):
    """Messbecher: so viel Blut pumpt das Herz pro Schlag."""
    d.rounded_rectangle([x - b / 2 - 8, y - h - 8, x + b / 2 + 8, y + 8], radius=24, fill=MIDNIGHT)
    d.rounded_rectangle([x - b / 2, y - h, x + b / 2, y], radius=18, fill=CREME)
    hh = (h - 14) * max(0.0, min(1.0, fuell))
    d.rounded_rectangle([x - b / 2 + 8, y - hh - 6, x + b / 2 - 8, y - 6], radius=12, fill=farbe)
    for k in range(1, 5):
        yy = y - k * h / 5
        d.line([(x + b / 2 - 40, yy), (x + b / 2 - 8, yy)], fill=MIDNIGHT, width=5)
    if wert:
        d.text((x, y - h / 2), wert, font=E.schrift(60), fill=WEISS if fuell > 0.6 else MIDNIGHT, anchor="mm",
               stroke_width=5, stroke_fill=MIDNIGHT if fuell > 0.6 else CREME)
    if text:
        d.text((x, y + 44), text, font=E.schrift(40), fill=CREME, anchor="mm")


def sz_herz(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Das Herz und seine Rechnung: Blut pro Schlag × Schläge pro Minute. Mit `spalten`
    zwei Zeitpunkte nebeneinander (Name, ml pro Schlag, Schläge pro Minute)."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p, t)
    spalten = p.get("spalten")
    if spalten:
        tb = t - _an(p, "rechts", dauer, 0.35)
        werte_max = max(float(s[1]) for s in spalten)
        for i, (name, ml, hf) in enumerate(spalten[:2]):
            if i == 1 and tb <= 0:
                continue
            cx = B / 2 + (-250 if i == 0 else 250)
            k = E.federn((t - 0.1 if i == 0 else tb) / 0.35)
            if k < 0.98:
                _schild(d, cx, 610, name, 60, fill=CREME, farbe=MIDNIGHT, k=k)
                continue
            _schild(d, cx, 610, name, 60, fill=CREME, farbe=MIDNIGHT)
            freq = float(hf) / 60 * float(p.get("zeitlupe", 0.55))
            ph = (t * freq) % 1.0
            schlag = math.sin(ph * math.pi) ** 2 if ph < 0.45 else 0.0
            herz = _herz(round(schlag, 1), 330)
            img.alpha_composite(herz, (int(cx - 165), 660))
            d = ImageDraw.Draw(img)
            _becher(d, cx - 100, 1250, 150, 210, float(ml) / werte_max * 0.92, wert=str(ml), text="ML PRO SCHLAG")
            farbe = CORAL if i == 1 else SOFT_BLUE
            d.rounded_rectangle([cx + 10, 1050, cx + 214, 1250], radius=28, fill=MIDNIGHT, outline=farbe, width=7)
            d.text((cx + 112, 1130), str(hf), font=E.schrift(120 * (1 + 0.04 * schlag)), fill=farbe, anchor="mm")
            d.text((cx + 112, 1214), "SCHLÄGE", font=E.schrift(40), fill=CREME, anchor="mm")
            d.text((cx + 112, 1294), "PRO MINUTE", font=E.schrift(40), fill=CREME, anchor="mm")
        if tb > 0:
            d.line([(B / 2, 600), (B / 2, 1300)], fill=LINIE, width=6)
        tp = t - _an(p, "plus", dauer, 0.65)
        if p.get("plus") and tp > 0:
            _schild(d, B / 2, 1400, p["plus"], 96, fill=GELB, farbe=MIDNIGHT, rand=MIDNIGHT, k=E.federn(tp / 0.3))
        _zeile(d, p, t, dauer, y=1500, anteil=0.8)
        return img
    # Ein Herz: links die Ursache (Wärme, Schweiß), Mitte das Herz, rechts Becher und Zähler
    ts = t - _an(p, "sinkt", dauer, 9.0) if not p.get("sinkt") else t - _an(p, "sinkt", dauer, 0.3)
    th = t - _an(p, "oefter", dauer, 9.0) if not p.get("oefter") else t - _an(p, "oefter", dauer, 0.2)
    voll0 = 0.92 if not p.get("schon_weniger") else 0.62
    fuell = voll0 - 0.30 * E.weich(ts / 1.4) if ts > 0 else voll0
    schneller = E.weich(th / 1.5) if th > 0 else 0.0
    freq = 0.9 + 0.7 * schneller
    ph = (t * freq) % 1.0
    schlag = math.sin(ph * math.pi / 0.45) ** 2 if ph < 0.45 else 0.0
    herz = _herz(round(schlag, 1), 470)
    hx = B / 2 - 20
    img.alpha_composite(herz, (int(hx - 235), 600))
    d = ImageDraw.Draw(img)
    if p.get("ursachen", True):
        for i, (art, name) in enumerate((("thermo", "WÄRME"), ("tropfen", "SCHWEISS"))):
            tu = t - _an(p, "ursachen", dauer, 0.08) - i * 0.5
            if tu > 0:
                k = E.federn(tu / 0.3)
                ux, uy = 130, 720 + i * 250
                d.ellipse([ux - 92 * k, uy - 92 * k, ux + 92 * k, uy + 92 * k], fill=NACHT, outline=CREME, width=6)
                if k > 0.98:
                    _icon(d, art, ux, uy - 8, 56, t)
                    d.text((ux, uy + 128), name, font=E.schrift(44), fill=CREME, anchor="mm")
    # Becher rechts: Blut pro Schlag
    bx = 910
    _becher(d, bx, 1000, 170, 330, fuell)
    d.text((bx, 1050), "BLUT", font=E.schrift(46), fill=CREME, anchor="mm")
    d.text((bx, 1098), "PRO SCHLAG", font=E.schrift(46), fill=CREME, anchor="mm")
    if ts > 0.4:
        _pfeil_v(d, bx - 130, 700, 880, CORAL, 16, 30)
    # Blutstoß aus der Aorta Richtung Becher
    if schlag > 0.2:
        for k in range(3):
            u = (ph / 0.45 + k * 0.25) % 1.0
            sx_, sy_ = hx + 150 + (bx - 90 - hx - 150) * u, 660 - 60 * math.sin(u * math.pi)
            rr = (20 - 6 * k) * (0.6 + 0.5 * fuell)
            d.ellipse([sx_ - rr, sy_ - rr, sx_ + rr, sy_ + rr], fill=BLUTROT, outline=MIDNIGHT, width=4)
    # Rechnung unten
    tr = t - _an(p, "formel", dauer, 9.0) if not p.get("formel") else t - _an(p, "formel", dauer, 0.45)
    if tr > 0:
        k = E.federn(tr / 0.35)
        y = 1300
        teile = [("BLUT PRO SCHLAG", -1, CORAL), ("×", 0, CREME), ("SCHLÄGE", 1, GELB), ("=", 0, CREME), ("GLEICHE MENGE", 0, GRUEN)]
        fg = 40
        f = E.schrift(fg * k)
        breiten = [f.getlength(s) + (60 if r else 0) + (36 if len(s) > 1 else 0) for s, r, _ in teile]
        x = B / 2 - (sum(breiten) + 12 * (len(teile) - 1)) / 2
        for (s, r, farbe), bw in zip(teile, breiten):
            if len(s) > 1:
                d.rounded_rectangle([x, y - 46 * k, x + bw, y + 46 * k], radius=int(46 * k), fill=farbe)
                d.text((x + (bw - (60 if r else 0)) / 2, y), s, font=f, fill=MIDNIGHT if farbe != GRUEN else WEISS, anchor="mm")
                if r:
                    _pfeil_v(d, x + bw - 40, y + r * 24 * k, y - r * 24 * k, MIDNIGHT, 9, 14)
            else:
                d.text((x + bw / 2, y), s, font=E.schrift(72 * k), fill=farbe, anchor="mm")
            x += bw + 12
    if th > 0.5:
        _schild(d, hx, 1140, p.get("oefter_text", "SCHLÄGT ÖFTER"), 60, fill=GELB, farbe=MIDNIGHT, rand=MIDNIGHT,
                k=E.federn((th - 0.5) / 0.3))
    elif ts > 0.9:
        _schild(d, hx, 1140, p.get("sinkt_text", "PUMPT WENIGER"), 60, fill=CORAL, farbe=MIDNIGHT, rand=MIDNIGHT,
                k=E.federn((ts - 0.9) / 0.3))
    _zeile(d, p, t, dauer, y=1470, anteil=0.7)
    return img


NACHT = E.NACHT_HELL


def deko_pulslinie(img, c, lage):
    """Titelbild Herzdrift: Herz mit EKG-Linie, die nach rechts oben wegläuft."""
    d = ImageDraw.Draw(img)
    hell = CREME if lage["farbe"] == "coral" else CORAL
    y0 = lage["oben_fig"] + c.get("linie_dy", 360)
    pts, x = [], 40
    while x < B - 40:
        anstieg = max(0.0, (x - 300) / 700) * 240
        if abs(x - B / 2) < 200:                             # hinter der Figur Pause
            x += 20
            continue
        i = int(x / 150)
        lok = x - i * 150
        zacke = -130 if 60 <= lok < 75 else 60 if 75 <= lok < 90 else 0
        pts.append((x, y0 - anstieg + zacke))
        x += 15
    links = [q for q in pts if q[0] < B / 2]
    rechts = [q for q in pts if q[0] > B / 2]
    for teil in (links,):                                    # rechts steht das Herz
        if len(teil) > 1:
            d.line(teil, fill=MIDNIGHT, width=22, joint="curve")
            d.line(teil, fill=hell, width=12, joint="curve")
    herz = _herz(0.0, 220)
    img.alpha_composite(herz, (int(B / 2 + c.get("herz_dx", 250)), int(lage["oben_fig"] + c.get("herz_dy", 60))))


SZENEN = {"kopf": sz_kopf, "schranke": sz_schranke, "versuch": sz_versuch, "defizit": sz_defizit,
          "rumpf": sz_rumpf, "hilfen": sz_hilfen, "drift": sz_drift, "herz": sz_herz}

DEKOS = {"molekuele": deko_molekuele, "stoppuhr": deko_stoppuhr, "stich": deko_stich, "pulslinie": deko_pulslinie}
