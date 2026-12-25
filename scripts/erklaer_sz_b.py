#!/usr/bin/env python3
"""Szenen der Erklär-Reels, Gruppe B (25.12.2026): kalte Luft, Laufband,
Erkältung, „Ab wann wird Laufen leichter?“.

Geladen von insta_erklaer.lade_extra(); jede Routine ist `sz_name(t, dauer, p)`
wie dort. Zeichnungen doppelt so groß gezeichnet und verkleinert, Inhalt
zwischen y ≈ 420 und 1500 (darüber liegt die Untertitel-Pille).
"""
from __future__ import annotations

import math
import random
from functools import lru_cache

from PIL import Image, ImageDraw

import insta_erklaer as E
import insta_maskottchen as M

B, H = E.B, E.H
MIDNIGHT, SOFT_BLUE, CORAL, WEISS, CREME = E.MIDNIGHT, E.SOFT_BLUE, E.CORAL, E.WEISS, E.CREME
GRUEN, GELB = E.GRUEN, E.GELB
EIS = (150, 214, 255)
ROT = (226, 48, 54)
WAND = (236, 150, 140)


def _misch(a, b, k):
    k = max(0.0, min(1.0, k))
    return tuple(int(x + (y - x) * k) for x, y in zip(a, b))


def _titel(d, s, t, g=96, y=480, farbe=CREME):
    if s:
        g = min(g, 96 * 1000 / max(1, E.schrift(96).getlength(s)))
        E.pop(d, B / 2, y, s, g, t, fill=farbe, kontur=None)


def _schild(d, x, y, oben, wert, t, farbe=CREME, links=True, g=110):
    """Messwert-Schild: kleine Zeile, darunter der Wert groß."""
    if t <= 0:
        return
    k = E.federn(t / 0.35)
    fw, fo = E.schrift(g * k), E.schrift(44 * k)
    w = max(fw.getlength(wert), fo.getlength(oben)) + 56 * k
    h = (g * 0.5 + 62) * k
    x0 = x if links else x - w
    d.rounded_rectangle([x0, y - h, x0 + w, y + h], radius=int(26 * k), fill=MIDNIGHT, outline=farbe, width=6)
    d.text((x0 + w / 2, y - h + 40 * k), oben, font=fo, fill=SOFT_BLUE, anchor="mm")
    d.text((x0 + w / 2, y + 24 * k), wert, font=fw, fill=farbe, anchor="mm")


# --- Kalte Luft: Atemwege im Profil mit Temperaturverlauf --------------------

_PK = 1.35          # Maßstab des Profils


@lru_cache(maxsize=4)
def _profil(tuch: bool) -> Image.Image:
    """Oberkörper im Profil mit offenem Blick auf Luftröhre und Lunge (aus
    insta_erklaer), 1,2-fach; mit `tuch` liegt ein Schlauchtuch über Mund und Nase."""
    fig = E._seitenfigur(1.0, 0.0, (244, 190, 180), False)
    k = _PK
    fig = fig.resize((int(fig.width * k), int(fig.height * k)), Image.LANCZOS)
    d = ImageDraw.Draw(fig)
    # Mütze (Winter): über Scheitel und Hinterkopf
    kx, ky = 268 * k, 196 * k
    d.pieslice([kx - 126 * k, ky - 150 * k, kx + 122 * k, ky + 40 * k], 180, 360, fill=CORAL, outline=MIDNIGHT, width=9)
    d.rounded_rectangle([kx - 136 * k, ky - 72 * k, kx + 126 * k, ky - 36 * k], radius=22, fill=CREME, outline=MIDNIGHT, width=8)
    d.ellipse([kx - 34 * k, ky - 190 * k, kx + 22 * k, ky - 134 * k], fill=CREME, outline=MIDNIGHT, width=8)
    if tuch:
        pts = [(kx + 28 * k, ky + 20 * k), (kx + 142 * k, ky + 16 * k), (kx + 138 * k, ky + 74 * k), (kx + 96 * k, ky + 122 * k),
               (kx + 10 * k, ky + 150 * k), (kx - 70 * k, ky + 132 * k), (kx - 60 * k, ky + 70 * k)]
        d.polygon(pts, fill=SOFT_BLUE)
        d.line(pts + pts[:1], fill=MIDNIGHT, width=9, joint="curve")
        for i in range(3):
            y = ky + (50 + i * 30) * k
            d.line([(kx - 40 * k, y + 22 * k), (kx + 118 * k, y - 14 * k)], fill=(120, 180, 204), width=6)
    return fig


# Weg der Luft in Figur-Koordinaten (vor dem Skalieren): vor der Nase → Rachen → Luftröhre → Bronchien
_LUFTWEG = [(560, 214), (470, 220), (400, 226), (330, 246), (282, 276), (246, 312), (242, 404), (242, 470)]
_AESTE = ([(242, 470), (286, 520), (300, 580)], [(242, 470), (198, 526), (190, 590)])


def _auf_weg(pts, a):
    """Punkt bei Anteil a (0–1) der Länge eines Linienzugs."""
    laengen = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    ziel = max(0.0, min(1.0, a)) * sum(laengen)
    for (p0, p1), l in zip(zip(pts, pts[1:]), laengen):
        if ziel <= l:
            f = ziel / l if l else 0
            return (p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f)
        ziel -= l
    return pts[-1]


def sz_atemweg(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Die Atemwege als Heizung: Luft strömt ein und wird von eisig (blau) zu
    warm (coral). Schilder mit den Temperaturen poppen bei `bei` auf:
    `schilder` = [[oben, Wert, Farbe], …] für Nase, Luftröhre, Bronchien."""
    p = p or {}
    img = E.winter(t * 0.2, 0.5) if p.get("grund", "winter") == "winter" else E.nacht().copy()
    d = ImageDraw.Draw(img)
    k = _PK
    fig = _profil(bool(p.get("tuch")))
    fx, fy = 30, 1570 - fig.height
    img.alpha_composite(fig, (fx, fy))
    d = ImageDraw.Draw(img)
    # Schneewehe im Vordergrund: der Oberkörper steht dahinter
    d.rectangle([0, 1400, B, H], fill=(236, 244, 248))
    for i in range(-1, 5):
        d.ellipse([i * 300 - 60, 1350, i * 300 + 300, 1470], fill=(236, 244, 248))
    d.rectangle([0, 1470, B, H], fill=(236, 244, 248))

    def W(pt):
        return (fx + pt[0] * k, fy + pt[1] * k)

    # Luftteilchen: außen eisig, innen warm
    warm_start = 0.18 if p.get("tuch") else 0.36
    for weg, n, ende in ((_LUFTWEG, 16, 1.0), (_LUFTWEG + _AESTE[0][1:], 7, 1.0), (_LUFTWEG + _AESTE[1][1:], 7, 1.0)):
        for i in range(n):
            a = (t * 0.42 + i / n) % 1.0
            x, y = W(_auf_weg(weg, a * ende))
            waerme = (a - warm_start) / 0.5
            farbe = _misch(EIS, GELB, waerme * 2) if waerme < 0.5 else _misch(GELB, CORAL, waerme * 2 - 1)
            if a < warm_start:
                farbe = EIS
            r = 15 - 5 * a
            d.ellipse([x - r - 4, y - r - 4, x + r + 4, y + r + 4], fill=MIDNIGHT)
            d.ellipse([x - r, y - r, x + r, y + r], fill=farbe)
    # Eiskristalle vor dem Gesicht
    for i in range(5):
        a = (t * 0.3 + i / 5) % 1
        x, y = W((760 - 200 * a, 150 + 30 * math.sin(i * 2.1) + 60 * a))
        for w in range(3):
            wi = w * math.pi / 3 + t
            d.line([(x - 16 * math.cos(wi), y - 16 * math.sin(wi)), (x + 16 * math.cos(wi), y + 16 * math.sin(wi))],
                   fill=WEISS, width=5)
    farben = {"eis": EIS, "gelb": GELB, "coral": CORAL, "gruen": GRUEN, "creme": CREME}
    anker = (W((500, 218)), W((252, 352)), W((296, 560)))
    lagen = ((640, 540), (640, 900), (640, 1150))
    bei = p.get("bei") or [dauer * (0.15 + 0.28 * i) for i in range(3)]
    for i, s in enumerate(p.get("schilder", [])[:3]):
        tt = t - bei[i]
        if tt <= 0:
            continue
        farbe = farben.get(s[2] if len(s) > 2 else "creme", CREME)
        ax, ay = anker[i]
        lx, ly = lagen[i]
        d.line([(ax, ay), (lx, ly)], fill=MIDNIGHT, width=12)
        d.line([(ax, ay), (lx, ly)], fill=farbe, width=6)
        d.ellipse([ax - 16, ay - 16, ax + 16, ay + 16], fill=farbe, outline=MIDNIGHT, width=5)
        _schild(d, lx, ly, s[0], s[1], tt, farbe=farbe, g=s[3] if len(s) > 3 else 110)
    E._pille(d, B / 2, 1455, p.get("zeile", ""), p.get("g", 66), t - p.get("zeile_bei", dauer * 0.75))
    return img


def sz_bronchie(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Eine Bronchie im Längsschnitt: kalte, trockene Luft strömt durch, der
    Feuchtigkeitsfilm auf der Schleimhaut wird dünner, Tropfen gehen in die
    Luft über; ab `trocken_bei` ist die Wand gereizt."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p.get("titel", "TROCKEN, NICHT GEFROREN"), t - 0.1, g=p.get("titel_g", 92))
    trocken_bei = p.get("trocken_bei", dauer * 0.45)
    tr = E.weich((t - trocken_bei * 0.3) / max(0.5, trocken_bei))       # 0 feucht → 1 trocken
    x0, x1 = 70, B - 70
    yo, yu, dicke = 650, 1150, 92                                       # Innenkanten oben/unten, Wandstärke

    def welle(x, ph=0.0):
        return 16 * math.sin(x / 150 + ph)

    for oben in (True, False):                                           # Wand mit Zellen
        pts_a, pts_i = [], []
        for x in range(x0, x1 + 1, 20):
            yi = (yo if oben else yu) + welle(x, 0 if oben else 1.3)
            pts_i.append((x, yi))
            pts_a.append((x, yi - dicke if oben else yi + dicke))
        poly = pts_a + pts_i[::-1]
        d.polygon(poly, fill=_misch(WAND, (232, 110, 104), tr * 0.7))
        d.line(poly + poly[:1], fill=(120, 40, 44), width=8, joint="curve")
        for x in range(x0 + 60, x1 - 20, 104):                           # Zellgrenzen und Kerne
            yi = (yo if oben else yu) + welle(x, 0 if oben else 1.3)
            ya = yi - dicke if oben else yi + dicke
            d.line([(x, yi), (x, ya)], fill=(190, 100, 96), width=5)
            d.ellipse([x + 38, (yi + ya) / 2 - 14, x + 66, (yi + ya) / 2 + 14], fill=(190, 100, 96))
        # Flimmerhärchen
        for x in range(x0 + 10, x1, 22):
            yi = (yo if oben else yu) + welle(x, 0 if oben else 1.3)
            neig = 10 * math.sin(t * 5 + x / 40) * (1 - tr * 0.8)
            l = 26
            d.line([(x, yi), (x + neig, yi + (l if oben else -l))], fill=(150, 60, 62), width=4)
        # Feuchtigkeitsfilm
        film = 44 * (1 - tr) + 5
        pts_f = [(x, (yo if oben else yu) + welle(x, 0 if oben else 1.3) + (film if oben else -film) * (0.8 + 0.2 * math.sin(x / 60 + t * 2)))
                 for x in range(x0, x1 + 1, 20)]
        ebene = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(ebene).polygon(pts_i + pts_f[::-1], fill=(120, 200, 240, int(210 - 120 * tr)))
        img.alpha_composite(ebene)
        d = ImageDraw.Draw(img)
    # Luftstrom: eisige Teilchen von links nach rechts
    rng = random.Random(3)
    for i in range(26):
        y0 = rng.uniform(yo + 80, yu - 80)
        v = rng.uniform(380, 620)
        x = x0 + (rng.uniform(0, x1 - x0) + t * v) % (x1 - x0)
        d.line([(x - 46, y0), (x, y0)], fill=(60, 120, 160), width=6)
        d.ellipse([x - 11, y0 - 11, x + 11, y0 + 11], fill=EIS)
    E._pfeil(d, 150, (yo + yu) / 2, 400, (yo + yu) / 2, EIS, k=E.weich(t / 0.5), dick=30)
    d.text((290, (yo + yu) / 2 - 80), "KALTE, TROCKENE LUFT", font=E.schrift(50), fill=EIS, anchor="mm",
           stroke_width=10, stroke_fill=E.NACHT_HELL)
    # Tropfen lösen sich von der Wand und verschwinden im Luftstrom
    for i in range(12):
        a = (t * 0.55 + i / 12) % 1
        if a > 1 - tr * 0.15:
            continue
        xb = x0 + 90 + (i * 83) % (x1 - x0 - 160)
        oben = i % 2 == 0
        yb = (yo + 50 if oben else yu - 50) + (1 if oben else -1) * a * 150
        xb += a * 130
        r = 15 * (1 - a) + 4
        if tr < 0.97:
            d.ellipse([xb - r, yb - r * 1.2, xb + r, yb + r], fill=(150, 214, 255), outline=MIDNIGHT, width=4)
    # gereizte Schleimhaut
    if tr > 0.7:
        kk = E.federn((tr - 0.7) / 0.3)
        for i, x in enumerate(range(x0 + 150, x1 - 100, 230)):
            for oben in (True, False):
                y = (yo + 30 if oben else yu - 30)
                z = [(x, y), (x + 18 * kk, y - 20 * kk), (x + 30 * kk, y + 8 * kk), (x + 52 * kk, y - 16 * kk)]
                d.line(z, fill=ROT, width=8, joint="curve")
    E._pille(d, B / 2, 1330, p.get("zeile", ""), p.get("g", 66), t - p.get("zeile_bei", dauer * 0.35))
    E._pille(d, B / 2, 1455, p.get("zeile2", ""), p.get("g2", 66), t - p.get("zeile2_bei", dauer * 0.7),
             rand=GELB)
    return img


def sz_anteil(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """„Einer von n“: n Köpfe mit Mütze nebeneinander, `k` davon hervorgehoben."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    n, kk = int(p.get("n", 5)), int(p.get("k", 1))
    _titel(d, p.get("titel", ""), t - 0.1, g=p.get("titel_g", 100))
    r = min(92, (B - 140) / n / 2 - 14)
    y = 800
    einsatz = p.get("bei", dauer * 0.35)
    for i in range(n):
        tt = t - 0.15 - i * 0.12
        if tt <= 0:
            continue
        s = E.federn(tt / 0.3)
        cx = B / 2 + (i - (n - 1) / 2) * (2 * r + 28)
        betroffen = i >= n - kk and t > einsatz
        rr = r * s * (1.12 if betroffen else 1.0)
        if betroffen:
            d.ellipse([cx - rr - 26, y - rr - 40, cx + rr + 26, y + rr + 26], fill=CORAL)
        E._kopf_klein(d, cx, y, rr, "normal" if betroffen else "laecheln", t)
        # Mütze
        d.pieslice([cx - rr * 1.02, y - rr * 1.25, cx + rr * 1.02, y + rr * 0.55], 180, 360,
                   fill=SOFT_BLUE if not betroffen else MIDNIGHT, outline=MIDNIGHT, width=6)
        d.rounded_rectangle([cx - rr * 1.08, y - rr * 0.42, cx + rr * 1.08, y - rr * 0.16], radius=10, fill=CREME,
                            outline=MIDNIGHT, width=5)
        d.ellipse([cx - rr * 0.24, y - rr * 1.5, cx + rr * 0.24, y - rr * 1.04], fill=CREME, outline=MIDNIGHT, width=5)
    E.pop(d, B / 2, 1070, p.get("wert", "JEDER 5."), p.get("wert_g", 230), t - einsatz, fill=CORAL)
    E.pop(d, B / 2, 1270, p.get("unter", ""), p.get("unter_g", 110), t - einsatz - 0.3, fill=CREME, kontur=None)
    E._pille(d, B / 2, 1440, p.get("zeile", ""), p.get("g", 60), t - p.get("zeile_bei", dauer * 0.65))
    return img


def sz_minus15(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Faustregel kalte Luft: Thermometer mit Marke, daneben das Profil mit Tuch;
    die Luft hinter dem Tuch ist schon warm."""
    p = p or {}
    q = dict(p)
    q.update({"tuch": True, "schilder": [], "zeile": ""})
    img = sz_atemweg(t, dauer, q)
    d = ImageDraw.Draw(img)
    # Thermometer rechts
    x, yo, yu = 850, 760, 1130
    d.rounded_rectangle([x - 40, yo - 30, x + 40, yu + 20], radius=40, fill=MIDNIGHT)
    d.rounded_rectangle([x - 26, yo - 16, x + 26, yu + 10], radius=26, fill=CREME)
    d.ellipse([x - 74, yu - 20, x + 74, yu + 128], fill=MIDNIGHT)
    d.ellipse([x - 58, yu - 4, x + 58, yu + 112], fill=EIS)
    stand = yu - (yu - yo) * 0.22 * E.weich(t / 0.8)
    d.rounded_rectangle([x - 14, stand, x + 14, yu + 30], radius=14, fill=EIS)
    for i in range(6):
        yy = yo + i * (yu - yo) / 5
        d.line([(x + 44, yy), (x + 70, yy)], fill=MIDNIGHT, width=6)
    wert_bei = p.get("wert_bei", dauer * 0.12)
    _schild(d, 640, 560, p.get("oben", "AB"), p.get("wert", "−15 °C"), t - wert_bei, farbe=EIS, g=130)
    E._pille(d, B / 2, 1330, p.get("zeile", ""), p.get("g", 66), t - p.get("zeile_bei", dauer * 0.3))
    E._pille(d, B / 2, 1455, p.get("zeile2", ""), p.get("g2", 66), t - p.get("zeile2_bei", dauer * 0.6), rand=GRUEN)
    return img


# --- Laufband: 1 % Steigung --------------------------------------------------

def _band(t: float, tempo: float, anzeige: str, grad: float, mund: str = "laecheln", hoehe: int = 600) -> Image.Image:
    """Laufband mit Läufer auf eigener Ebene, um `grad` angehoben (vorn höher)."""
    eb = Image.new("RGBA", (B, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(eb)
    x0, x1, y = 150, 820, 1380
    d.rounded_rectangle([x0 - 20, y - 4, x1 + 40, y + 76], radius=38, fill=(10, 30, 46))
    d.rounded_rectangle([x0, y + 4, x1 + 20, y + 52], radius=24, fill=(60, 88, 112))
    for i in range(10):
        x = x0 + 20 + (i * 66 - t * 420 * tempo) % (x1 - x0 - 20)
        d.rectangle([x, y + 4, x + 16, y + 18], fill=(10, 30, 46))
    d.rounded_rectangle([x1 - 8, y - 390, x1 + 18, y + 10], radius=10, fill=(60, 88, 112))      # Holm
    d.rounded_rectangle([x1 - 90, y - 440, x1 + 110, y - 376], radius=14, fill=(60, 88, 112))
    d.rounded_rectangle([x1 - 60, y - 560, x1 + 130, y - 430], radius=18, fill=(10, 30, 46), outline=(60, 88, 112), width=10)
    d.text((x1 + 35, y - 495), anzeige, font=E.schrift(72), fill=GRUEN, anchor="mm")
    E.aufkleben(eb, E.lauf(t, tempo, hoehe=hoehe, mund=mund), 430, y + 22)
    if grad:
        eb = eb.rotate(grad, resample=Image.BICUBIC, center=(x0, y + 60))
    return eb


def sz_band(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Läufer auf dem Laufband im Studio. `grad` hebt das Band sichtbar an (die Anzeige
    zeigt `anzeige`), `wind`: „fehlt“ zeichnet den ausbleibenden Fahrtwind (durchgestrichen),
    `keil` den Steigungskeil unter dem Band."""
    p = p or {}
    img = E.gym().copy()
    d = ImageDraw.Draw(img)
    grad_bei = p.get("grad_bei", 0.0)
    grad = float(p.get("grad", 0)) * E.weich((t - grad_bei) / 0.8)
    if grad > 0.2:                                                    # Keil unter dem Band
        hub = math.tan(math.radians(grad)) * 720
        d.polygon([(130, 1462), (880, 1462), (880, 1462 - hub)], fill=CORAL, outline=MIDNIGHT)
    img.alpha_composite(_band(t, float(p.get("tempo", 1.6)), p.get("anzeige", "1 %"), grad, p.get("mund", "laecheln")))
    d = ImageDraw.Draw(img)
    E._pille(d, B / 2, 500, p.get("titel", ""), p.get("titel_g", 72), t - 0.1)
    if p.get("wind") == "fehlt":
        tt = t - p.get("wind_bei", dauer * 0.15)
        if tt > 0:                                                     # Schild: Wind, durchgestrichen
            sk = E.federn(tt / 0.35)
            cx, cy, r = 915, 650, 108 * sk
            d.ellipse([cx - r - 10, cy - r - 10, cx + r + 10, cy + r + 10], fill=MIDNIGHT)
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CREME)
            for i in range(3):                                         # drei Windlinien mit Schwung
                yy = cy + (i - 1) * 42 * sk
                ph = math.sin(t * 4 + i) * 8
                l = (110, 140, 90)[i] * sk
                d.line([(cx - l / 2 + ph, yy), (cx + l / 2 - 30 * sk + ph, yy)], fill=(96, 160, 196), width=int(12 * sk) + 1)
                d.arc([cx + l / 2 - 50 * sk + ph, yy - 34 * sk, cx + l / 2 + ph, yy + 2], 270, 90, fill=(96, 160, 196),
                      width=int(12 * sk) + 1)
            if tt > 0.45:
                s2 = E.weich((tt - 0.45) / 0.25)
                d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=CORAL, width=int(22 * sk) + 1)
                d.line([(cx - r * 0.7, cy - r * 0.7), (cx - r * 0.7 + r * 1.4 * s2, cy - r * 0.7 + r * 1.4 * s2)], fill=CORAL,
                       width=int(22 * sk) + 1)
            E._pille(d, cx - 300, cy, p.get("wind_text", "KEIN FAHRTWIND"), 56, tt - 0.6)
    E._pille(d, B / 2, 1500, p.get("zeile", ""), p.get("g", 66), t - p.get("zeile_bei", dauer * 0.5))
    return img


def sz_tempowahl(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zwei große Karten untereinander: `karten` = [[Tempo-Zeile, Wert, Unterzeile, Farbe], …].
    Je Karte ein kleines Laufband in passender Neigung. `bei` = Einsatz je Karte,
    `aktiv` = Index der Karte, um die es in dieser Szene geht (die andere steht ruhig da)."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p.get("titel", ""), t - 0.05, g=p.get("titel_g", 92))
    karten = p.get("karten", [])
    bei = p.get("bei") or [0.3 + i * dauer * 0.4 for i in range(len(karten))]
    farben = {"coral": CORAL, "gruen": GRUEN, "gelb": GELB, "blau": SOFT_BLUE}
    aktiv = p.get("aktiv")
    if p.get("platzhalter") and len(karten) < 2:                       # die zweite Karte kommt in der nächsten Szene
        tt = t - p.get("platzhalter_bei", dauer * 0.55)
        if tt > 0:
            cy = 1190
            for x in range(int(B / 2 - 480), int(B / 2 + 470), 60):
                for yy in (cy - 190, cy + 190):
                    d.line([(x, yy), (x + 34, yy)], fill=(60, 120, 150), width=8)
            for yy in range(cy - 190, cy + 180, 60):
                for x in (B / 2 - 480, B / 2 + 480):
                    d.line([(x, yy), (x, yy + 34)], fill=(60, 120, 150), width=8)
            E.pop(d, B / 2, cy, p["platzhalter"], 100, tt, fill=(90, 150, 180), kontur=None)
    for i, k in enumerate(karten[:2]):
        tt = t - bei[i]
        if tt <= 0:
            continue
        s = E.federn(tt / 0.35)
        farbe = farben.get(k[3] if len(k) > 3 else "coral", CORAL)
        cy = 760 + i * 430
        hh, bb = 190 * s, 480 * s
        matt = aktiv is not None and aktiv != i
        d.rounded_rectangle([B / 2 - bb - 8, cy - hh - 8, B / 2 + bb + 8, cy + hh + 8], radius=44, fill=(0, 22, 36))
        d.rounded_rectangle([B / 2 - bb, cy - hh, B / 2 + bb, cy + hh], radius=38,
                            fill=(0, 46, 72) if not matt else (0, 38, 60), outline=farbe, width=8 if not matt else 4)
        if s > 0.9:
            d.text((B / 2 - 430, cy - 118), k[0], font=E.schrift(64), fill=CREME, anchor="lm")
            puls = 1 + (0.03 * math.sin(t * 6) if not matt else 0)
            d.text((B / 2 - 430, cy + 18), k[1], font=E.schrift(210 * puls), fill=farbe, anchor="lm",
                   stroke_width=8, stroke_fill=MIDNIGHT)
            d.text((B / 2 - 430, cy + 138), k[2], font=E.schrift(52), fill=SOFT_BLUE, anchor="lm")
            # kleines Laufband rechts: Neigung nach Wert
            bx, by, bl = B / 2 + 130, cy + 96, 300
            grad = float(k[4]) if len(k) > 4 else 0.0
            hub = math.tan(math.radians(grad)) * bl
            d.line([(bx, by), (bx + bl, by - hub)], fill=MIDNIGHT, width=44)
            d.line([(bx, by), (bx + bl, by - hub)], fill=(60, 88, 112), width=28)
            for j in range(5):
                a = ((j / 5) - t * (0.9 if grad else 0.6)) % 1
                d.ellipse([bx + bl * a - 6, by - hub * a - 6, bx + bl * a + 6, by - hub * a + 6], fill=MIDNIGHT)
            if hub > 4:
                d.polygon([(bx, by + 26), (bx + bl, by + 26), (bx + bl, by + 26 - hub)], fill=farbe)
            lf = E.lauf(t, 2.2 if grad else 1.4, hoehe=230)
            E.aufkleben(img, lf, bx + bl * 0.5, by - hub * 0.5 - 4)
            d = ImageDraw.Draw(img)
    E._pille(d, B / 2, 1480, p.get("zeile", ""), p.get("g", 60), t - p.get("zeile_bei", dauer * 0.7))
    return img


# --- Erkältung: Nacken-Check -------------------------------------------------

def sz_nackencheck(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Die Figur von vorn, eine gestrichelte Linie am Hals. Darüber grün (`oben`:
    Beschwerden, `oben_urteil`), darunter rot (`unten`, `unten_urteil`).
    `stufe` 1 zeigt nur den oberen Teil, 2 beide (der untere im Blick)."""
    p = p or {}
    img = E.nacht().copy()
    stufe = int(p.get("stufe", 2))
    fig = M.figur(p.get("pose", "stehen"), 900)
    fx, unten_y = 290, 1500
    oben_fig = unten_y - fig.height
    hals_y = oben_fig + fig.height * float(p.get("hals", 0.5))
    # Zonen hinter der Figur
    zone = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dz = ImageDraw.Draw(zone)
    k1 = E.weich((t - 0.2) / 0.5)
    dz.rounded_rectangle([40, 560, B - 40, hals_y - 6], radius=40, fill=GRUEN + (int(120 * k1),))
    if stufe >= 2:
        k2 = E.weich((t - p.get("unten_bei", 0.3)) / 0.5)
        dz.rounded_rectangle([40, hals_y + 6, B - 40, 1500], radius=40, fill=ROT + (int(120 * k2),))
    img.alpha_composite(zone)
    E.aufkleben(img, fig, fx, unten_y)
    d = ImageDraw.Draw(img)
    for x in range(50, B - 60, 60):                                    # Linie am Hals
        d.line([(x, hals_y), (x + 34, hals_y)], fill=CREME, width=10)
    _titel(d, p.get("titel", "DER NACKEN-CHECK"), t - 0.05, g=p.get("titel_g", 100), y=475)

    def liste(eintraege, y0, farbe, bei, urteil, y_urteil, rand):
        for i, s in enumerate(eintraege):
            tt = t - (bei[i] if bei and i < len(bei) else 0.5 + i * 0.45)
            if tt <= 0:
                continue
            kk = E.federn(tt / 0.3)
            f = E.schrift(58 * kk)
            w = f.getlength(s) + 50 * kk
            x = 560
            d.rounded_rectangle([x, y0 + i * 96 - 38 * kk, x + w, y0 + i * 96 + 38 * kk], radius=int(38 * kk), fill=MIDNIGHT,
                                outline=farbe, width=5)
            d.text((x + w / 2, y0 + i * 96), s, font=f, fill=CREME, anchor="mm")
        return urteil, y_urteil, rand

    ob = p.get("oben", ["SCHNUPFEN", "NIESEN", "HALSKRATZEN"])
    liste(ob, 640, GRUEN, p.get("oben_listbei"), None, None, None)
    if stufe == 1:
        E._pille(d, 770, hals_y + 150, p.get("oben_urteil", "LOCKER LAUFEN: OK"), 62, t - p.get("urteil_bei", dauer * 0.6),
                 fill=GRUEN, rand=MIDNIGHT, farbe=MIDNIGHT)
    if stufe >= 2:
        un = p.get("unten", ["HUSTEN", "FIEBER", "GLIEDERSCHMERZEN"])
        y0 = hals_y + 110
        for i, s in enumerate(un):
            bei = p.get("unten_listbei")
            tt = t - (bei[i] if bei and i < len(bei) else 0.4 + i * 0.45)
            if tt <= 0:
                continue
            kk = E.federn(tt / 0.3)
            f = E.schrift(58 * kk)
            w = f.getlength(s) + 50 * kk
            x = 560
            d.rounded_rectangle([x, y0 + i * 96 - 38 * kk, x + w, y0 + i * 96 + 38 * kk], radius=int(38 * kk), fill=MIDNIGHT,
                                outline=ROT, width=5)
            d.text((x + w / 2, y0 + i * 96), s, font=f, fill=CREME, anchor="mm")
        E._pille(d, 790, y0 + len(un) * 96 + 30, p.get("unten_urteil", "PAUSE!"), 76, t - p.get("urteil_bei", dauer * 0.6),
                 fill=ROT, rand=CREME, farbe=CREME)
    return img


# --- Ab wann wird Laufen leichter? -------------------------------------------

def _herz(d, cx, cy, r, farbe, rand=MIDNIGHT):
    pts = []
    for i in range(60):
        a = i / 60 * 2 * math.pi
        x = 16 * math.sin(a) ** 3
        y = 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)
        pts.append((cx + x * r / 16, cy - y * r / 16))
    d.polygon(pts, fill=farbe)
    d.line(pts + pts[:1], fill=rand, width=max(4, int(r / 14)), joint="curve")


def _tropfen(d, x, y, r, farbe):
    d.polygon([(x, y - r * 1.7), (x - r * 0.86, y - r * 0.3), (x + r * 0.86, y - r * 0.3)], fill=farbe)
    d.ellipse([x - r, y - r, x + r, y + r], fill=farbe)


def sz_meilenstein(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Ein Schritt der Anpassung groß im Bild, darunter der Zeitstrahl.
    `art`: „blut“ (Herz und Gefäß füllen sich), „o2“ (Lunge, Sauerstoff zum Muskel),
    „puls“ (Uhr: Puls sinkt). `stufen` = Beschriftungen des Zeitstrahls, `stufe` = aktueller Index."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    art = p.get("art", "blut")
    _titel(d, p.get("titel", ""), t - 0.05, g=p.get("titel_g", 120), y=490, farbe=CORAL)
    my = 860
    if art == "blut":
        schlag = 1 + 0.07 * max(0.0, math.sin(t * 7.5)) ** 3
        fuell = E.weich((t - 0.4) / max(0.8, dauer * 0.5))
        # Gefäß: Rohr von links nach rechts durch das Herz
        for (x0, x1) in ((70, 400), (680, 1010)):
            d.rounded_rectangle([x0, my - 62, x1, my + 62], radius=62, fill=MIDNIGHT)
            d.rounded_rectangle([x0 + 10, my - 52, x1 - 10, my + 52], radius=52, fill=(120, 30, 40))
            hoehe = 40 + 54 * fuell
            d.rounded_rectangle([x0 + 10, my + 52 - hoehe, x1 - 10, my + 52], radius=30, fill=(232, 80, 84))
            for i in range(4):                                         # Blutkörperchen wandern
                xx = x0 + 30 + ((i * 83 + t * 180) % (x1 - x0 - 60))
                E._blutzelle(d, xx, my + 30 - 12 * math.sin(i + t * 2), 16, 0.3 * i)
        _herz(d, B / 2, my - 10, 190 * schlag, (232, 80, 84))
        d.arc([B / 2 - 110, my - 130, B / 2 - 10, my - 40], 180, 300, fill=(255, 170, 170), width=14)
        for i in range(6):                                             # Plasma kommt dazu (helle Tropfen)
            a = (t * 0.6 + i / 6) % 1
            if t > 0.4:
                x = 150 + i * 150
                y = 600 + a * 190
                _tropfen(d, x, y, 20 * (1 - a * 0.4), GELB)
        E._pille(d, B / 2, 1150, p.get("wert", "MEHR BLUTPLASMA"), p.get("wert_g", 84), t - p.get("wert_bei", dauer * 0.3),
                 rand=GELB)
    elif art == "o2":
        # Lunge links, Muskel rechts, O2-Bläschen wandern hinüber
        for s in (-1, 1):
            pts = [(260 + s * 30, 690), (260 + s * 150, 760), (260 + s * 190, 930), (260 + s * 150, 1040), (260 + s * 30, 1010)]
            d.polygon(pts, fill=(244, 170, 170))
            d.line(pts + pts[:1], fill=MIDNIGHT, width=10, joint="curve")
            d.line([(260 + s * 30, 800), (260 + s * 100, 860), (260 + s * 130, 960)], fill=(200, 100, 104), width=8)
            d.line([(260 + s * 70, 835), (260 + s * 120, 820)], fill=(200, 100, 104), width=8)
        d.rounded_rectangle([244, 640, 276, 790], radius=14, fill=(236, 170, 160), outline=MIDNIGHT, width=8)
        # Muskel (Bein von der Seite, stilisiert als Muskelbauch)
        mx = 830
        d.ellipse([mx - 120, 700, mx + 120, 1040], fill=(214, 86, 92), outline=MIDNIGHT, width=10)
        for i in (-66, -22, 22, 66):                                   # Muskelfasern
            d.line([(mx + i * 0.5, 748), (mx + i, 870), (mx + i * 0.5, 992)], fill=(160, 50, 60), width=6, joint="curve")
        d.rounded_rectangle([mx - 30, 640, mx + 30, 720], radius=20, fill=CREME, outline=MIDNIGHT, width=8)
        d.rounded_rectangle([mx - 30, 1020, mx + 30, 1100], radius=20, fill=CREME, outline=MIDNIGHT, width=8)
        mehr = E.weich((t - 0.3) / max(0.8, dauer * 0.5))
        n = 4 + int(8 * mehr)
        for i in range(n):
            a = (t * 0.5 + i / n) % 1
            x = 440 + a * 300
            y = 870 + 70 * math.sin(a * math.pi * 2 + i)
            r = 30
            d.ellipse([x - r, y - r, x + r, y + r], fill=MIDNIGHT, outline=SOFT_BLUE, width=6)
            d.text((x, y), "O2", font=E.schrift(32), fill=SOFT_BLUE, anchor="mm")
        d.text((260, 1088), "LUNGE", font=E.schrift(48), fill=SOFT_BLUE, anchor="mm")
        d.text((mx, 1130), "MUSKEL", font=E.schrift(48), fill=SOFT_BLUE, anchor="mm")
        E._pille(d, B / 2, 1218, p.get("wert", "MEHR SAUERSTOFF"), p.get("wert_g", 64), t - p.get("wert_bei", dauer * 0.3),
                 rand=SOFT_BLUE)
    else:                                                              # Pulsuhr
        cx = B / 2 - 140
        d.rounded_rectangle([cx - 120, 600, cx + 120, 1130], radius=50, fill=(20, 58, 82), outline=MIDNIGHT, width=10)   # Armband
        d.rounded_rectangle([cx - 250, 660, cx + 250, 1070], radius=90, fill=MIDNIGHT)
        d.rounded_rectangle([cx - 230, 680, cx + 230, 1050], radius=74, fill=(0, 40, 62), outline=SOFT_BLUE, width=8)
        ab = E.weich((t - p.get("wert_bei", dauer * 0.3)) / 1.0)
        von, bis = float(p.get("puls_von", 150)), float(p.get("puls_bis", 140))
        wert = von + (bis - von) * ab
        schlag = 1 + 0.14 * max(0.0, math.sin(t * (9 - 2 * ab))) ** 3
        _herz(d, cx - 140, 800, 46 * schlag, CORAL)
        d.text((cx + 50, 800), f"{wert:.0f}", font=E.schrift(180), fill=CREME, anchor="mm")
        # EKG-Linie
        pts = []
        for i in range(0, 400, 8):
            ph = (i / 400 * 3 + t * 1.5) % 1
            y = 960 - (70 * math.exp(-((ph - 0.5) * 18) ** 2) - 22 * math.exp(-((ph - 0.62) * 20) ** 2))
            pts.append((cx - 200 + i, y))
        d.line(pts, fill=GRUEN, width=8, joint="curve")
        d.text((cx, 1016), p.get("uhr_text", "GLEICHES TEMPO"), font=E.schrift(36), fill=SOFT_BLUE, anchor="mm")
        E.pop(d, cx + 420, 800, p.get("wert", "−10"), 200, t - p.get("wert_bei", dauer * 0.3) - 0.6, fill=GRUEN)
        E.pop(d, cx + 420, 930, p.get("wert_unter", "SCHLÄGE"), 64, t - p.get("wert_bei", dauer * 0.3) - 0.7, fill=CREME, kontur=None)
        E._pille(d, B / 2, 1205, p.get("zeile_uhr", ""), 60, t - p.get("wert_bei", dauer * 0.3) - 0.9, rand=GRUEN)
    # Zeitstrahl
    stufen = p.get("stufen", ["TAGE", "3 WOCHEN", "9 WOCHEN"])
    akt = int(p.get("stufe", 0))
    y = 1340
    xs = [170 + i * (B - 340) / max(1, len(stufen) - 1) for i in range(len(stufen))]
    d.line([(xs[0], y), (xs[-1], y)], fill=(30, 84, 116), width=16)
    fort = E.weich(t / 0.8)
    if akt > 0:
        d.line([(xs[0], y), (xs[akt - 1] + (xs[akt] - xs[akt - 1]) * fort, y)], fill=GRUEN, width=16)
    for i, s in enumerate(stufen):
        erreicht = i < akt or (i == akt and fort > 0.9)
        r = 34 if i != akt else 34 + 12 * E.federn((fort - 0.9) / 0.1 if fort > 0.9 else 0)
        farbe = CORAL if i == akt and erreicht else GRUEN if erreicht else (30, 84, 116)
        d.ellipse([xs[i] - r - 8, y - r - 8, xs[i] + r + 8, y + r + 8], fill=MIDNIGHT)
        d.ellipse([xs[i] - r, y - r, xs[i] + r, y + r], fill=farbe)
        d.text((xs[i], y + 92), s, font=E.schrift(56 if i == akt else 46), fill=CREME if i == akt else SOFT_BLUE, anchor="mm")
    return img


def sz_woche(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Eine Woche als sieben Kacheln, `tage` (Indizes) sind Lauftage mit `dauer_text`."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    _titel(d, p.get("titel", ""), t - 0.05, g=p.get("titel_g", 96))
    namen = ("MO", "DI", "MI", "DO", "FR", "SA", "SO")
    lauf = set(p.get("tage", [0, 2, 5]))
    bw, luecke = 128, 12
    x0 = (B - 7 * bw - 6 * luecke) / 2
    y0 = 640
    bei = p.get("bei", dauer * 0.25)
    nr = 0
    for i, nme in enumerate(namen):
        s = E.federn((t - 0.1 - i * 0.06) / 0.3)
        if s <= 0:
            continue
        x = x0 + i * (bw + luecke)
        an = i in lauf and t > bei + nr * 0.35
        if i in lauf:
            nr += 1
        hh = 330 * s
        d.rounded_rectangle([x - 5, y0 - 5, x + bw + 5, y0 + hh + 5], radius=26, fill=(0, 22, 36))
        d.rounded_rectangle([x, y0, x + bw, y0 + hh], radius=22, fill=CORAL if an else (0, 50, 76))
        if s > 0.9:
            d.text((x + bw / 2, y0 + 56), nme, font=E.schrift(52), fill=MIDNIGHT if an else SOFT_BLUE, anchor="mm")
            if an:
                d.text((x + bw / 2, y0 + 170), p.get("dauer_text", "45"), font=E.schrift(92), fill=CREME, anchor="mm",
                       stroke_width=6, stroke_fill=MIDNIGHT)
                d.text((x + bw / 2, y0 + 262), p.get("einheit", "MIN"), font=E.schrift(44), fill=MIDNIGHT, anchor="mm")
            else:
                d.line([(x + 40, y0 + 190), (x + bw - 40, y0 + 190)], fill=(30, 84, 116), width=10)
    E.pop(d, B / 2, 1120, p.get("wert", "3× PRO WOCHE"), p.get("wert_g", 170), t - bei - 0.9, fill=CORAL)
    E.pop(d, B / 2, 1290, p.get("unter", ""), p.get("unter_g", 84), t - bei - 1.2, fill=CREME, kontur=None)
    E._pille(d, B / 2, 1440, p.get("zeile", ""), p.get("g", 60), t - p.get("zeile_bei", dauer * 0.7), rand=GRUEN)
    return img


# --- Titelbild-Dekos ----------------------------------------------------------

def _deko_thermo(img, c, lage):
    """Thermometer mit Minusgraden rechts neben der Figur."""
    d = ImageDraw.Draw(img)
    x, yu = B / 2 + c.get("thermo_dx", 330), lage["unten"] - 150
    yo = yu - 420
    d.rounded_rectangle([x - 44, yo - 30, x + 44, yu + 20], radius=44, fill=MIDNIGHT)
    d.rounded_rectangle([x - 28, yo - 14, x + 28, yu + 10], radius=28, fill=CREME)
    d.ellipse([x - 84, yu - 30, x + 84, yu + 138], fill=MIDNIGHT)
    farbe = c.get("thermo_farbe") and tuple(c["thermo_farbe"]) or EIS
    d.ellipse([x - 66, yu - 12, x + 66, yu + 120], fill=farbe)
    d.rounded_rectangle([x - 15, yu - (yu - yo) * float(c.get("thermo_stand", 0.2)), x + 15, yu + 30], radius=15, fill=farbe)
    for i in range(6):
        yy = yo + i * (yu - yo) / 5
        d.line([(x + 46, yy), (x + 76, yy)], fill=MIDNIGHT, width=7)
    if c.get("thermo_text"):
        d.text((x, yo - 90), c["thermo_text"], font=E.schrift(92), fill=lage["schrift_farbe"], anchor="mm",
               stroke_width=8, stroke_fill=lage["grund"])


def _deko_keil(img, c, lage):
    """Steigungskeil mit Prozentzahl neben der Figur (Laufband)."""
    d = ImageDraw.Draw(img)
    x0, x1, y = 90, B - 90, lage["unten"] + 4
    hub = c.get("keil_hub", 120)
    d.polygon([(x0, y), (x1, y), (x1, y - hub)], fill=MIDNIGHT)
    d.text((x1 - 150, y - hub - 110), c.get("keil_text", "1 %"), font=E.schrift(170), fill=lage["akzent"], anchor="mm",
           stroke_width=10, stroke_fill=MIDNIGHT)


def _deko_stufen(img, c, lage):
    """Aufsteigende Punkte eines Zeitstrahls (leichter)."""
    d = ImageDraw.Draw(img)
    for i, s in enumerate(c.get("stufen_text", ["TAGE", "3 WO.", "9 WO."])):
        x = B / 2 + 130 + i * 155
        y = lage["oben_fig"] + 330 - i * 110
        r = 44 + i * 8
        d.ellipse([x - r - 8, y - r - 8, x + r + 8, y + r + 8], fill=MIDNIGHT)
        d.ellipse([x - r, y - r, x + r, y + r], fill=CORAL if i == 2 else CREME)
        d.text((x, y + r + 44), s, font=E.schrift(46), fill=lage["schrift_farbe"], anchor="mm", stroke_width=6,
               stroke_fill=lage["grund"])


SZENEN = {"atemweg": sz_atemweg, "bronchie": sz_bronchie, "anteil": sz_anteil, "minus15": sz_minus15,
          "band": sz_band, "tempowahl": sz_tempowahl, "nackencheck": sz_nackencheck,
          "meilenstein": sz_meilenstein, "woche": sz_woche}
DEKOS = {"thermo": _deko_thermo, "keil": _deko_keil, "stufen": _deko_stufen}
