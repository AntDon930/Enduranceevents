"""Szenen der Gruppe A (25.12.2026): Hügel von der Seite (bergab), Marathonkurs
von oben und eine Kurve im Detail (Ideallinie), Schuh auf der Waage
(Schuhgewicht). Geladen von insta_erklaer.lade_extra()."""
from __future__ import annotations

import math
import random

from PIL import Image, ImageDraw

import insta_erklaer as E

B, H = E.B, E.H
BLAU_LINIE = (60, 150, 235)
ASPHALT = (44, 62, 78)


def _pille(d, x, y, s, g, t, fill=E.MIDNIGHT, farbe=E.CREME, rand=E.CORAL):
    """Beschriftung in einer Pille, poppt ab t = 0 auf."""
    if t <= 0:
        return
    k = E.federn(t / 0.3)
    f = E.schrift(g * k)
    w, h = f.getlength(s) / 2 + 34 * k, (g * 0.6 + 22) * k
    d.rounded_rectangle([x - w, y - h, x + w, y + h], radius=h, fill=fill, outline=rand, width=7)
    d.text((x, y), s, font=f, fill=farbe, anchor="mm")


# --- Hügel von der Seite -------------------------------------------------------

def _profil(x: float) -> float:
    """Höhe der Strecke (y) an der Stelle x: flach – Anstieg – Kuppe – Gefälle – flach."""
    if x < 170 or x > 910:
        return 1380
    return 1380 - 190 * (1 - math.cos(2 * math.pi * (x - 170) / 740))


def sz_huegel(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Ein Hügel im Schnitt, der Läufer läuft darüber. `lauf` [von, bis] (x in px),
    `marken` [[x, Text, Farbe, Einsatz in s], …] als Schilder über der Strecke,
    `titel`, `zeile`, `pille` (+ `pille_bei`)."""
    p = p or {}
    img = Image.new("RGBA", (B, H), E.HIMMEL + (255,))
    d = ImageDraw.Draw(img)
    for x0, y0, r in ((220, 640, 120), (860, 580, 150)):                 # Wolken
        x = (x0 - t * 12) % 1400 - 150
        for dx, dr in ((0, 0), (r * 0.7, -30), (-r * 0.7, -40)):
            d.ellipse([x + dx - r - dr, y0 - (r + dr) * 0.5, x + dx + r + dr, y0 + (r + dr) * 0.5], fill=E.CREME)
    for i, (bx, bh) in enumerate(((60, 300), (330, 420), (700, 360), (980, 280))):   # ferne Berge
        d.polygon([(bx - 330, 1380), (bx, 1380 - bh), (bx + 330, 1380)], fill=E.HUEGEL_1)
    pts = [(x, _profil(x)) for x in range(-20, B + 40, 10)]
    d.polygon(pts + [(B + 40, H), (-20, H)], fill=E.HUEGEL_2)
    for k in range(1, 6):                                                # Schichtlinien im Hang
        d.line([(x, y + k * 90) for x, y in pts], fill=E.HUEGEL_1, width=5)
    for bx in (60, 990):                                                 # Bäume im Flachen
        d.rounded_rectangle([bx - 10, 1290, bx + 10, 1384], radius=6, fill=(92, 66, 50), outline=E.MIDNIGHT, width=4)
        for dx, dy, r in ((0, -70, 62), (-40, -20, 46), (40, -24, 48)):
            d.ellipse([bx + dx - r - 4, 1290 + dy - r - 4, bx + dx + r + 4, 1290 + dy + r + 4], fill=E.MIDNIGHT)
        for dx, dy, r in ((0, -70, 62), (-40, -20, 46), (40, -24, 48)):
            d.ellipse([bx + dx - r, 1290 + dy - r, bx + dx + r, 1290 + dy + r], fill=(70, 150, 120))
    d.line(pts, fill=E.MIDNIGHT, width=16, joint="curve")
    if p.get("farbig", True):                                            # Anstieg coral, Gefälle grün
        d.line([q for q in pts if 170 <= q[0] <= 540], fill=E.CORAL, width=8, joint="curve")
        d.line([q for q in pts if 540 <= q[0] <= 910], fill=E.GRUEN, width=8, joint="curve")
    # Gipfelfahne
    d.rectangle([536, 1000 - 150, 544, 1000], fill=E.MIDNIGHT)
    d.polygon([(544, 854), (640, 884), (544, 914)], fill=E.CORAL, outline=E.MIDNIGHT)
    # Läufer
    von, bis = p.get("lauf", [90, 990])
    lx = von + (bis - von) * E.weich(t / max(0.1, dauer))
    ly = _profil(lx)
    winkel = math.degrees(math.atan2(_profil(lx - 12) - _profil(lx + 12), 24))
    tempo = 1.2 if winkel > 5 else (2.0 if winkel < -5 else 1.6)
    fig = E.lauf(t, tempo=tempo, hoehe=330, mund="angestrengt" if winkel > 5 else "laecheln")
    fig = fig.rotate(max(-12, min(12, winkel * 0.25)), resample=Image.BICUBIC, expand=True)
    img.alpha_composite(fig, (int(lx - fig.width / 2), int(ly - fig.height * 0.86)))
    d = ImageDraw.Draw(img)
    farben = {"coral": E.CORAL, "gruen": E.GRUEN, "creme": E.CREME, "gelb": E.GELB}
    for m in p.get("marken", []):
        x, s, farbe, bei = m[0], m[1], farben.get(m[2], E.CREME), m[3]
        y = _profil(x) - (m[4] if len(m) > 4 else 400)
        if t > bei:
            d.line([(x, y + 40), (x, _profil(x) - 14)], fill=E.MIDNIGHT, width=6)
        _pille(d, x, y, s, m[5] if len(m) > 5 else 76, t - bei, rand=farbe, farbe=farbe)
    E.pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 100), t - 0.05, fill=E.CORAL)
    if p.get("pille"):
        _pille(d, B / 2, 1560, p["pille"], p.get("pille_g", 72), t - p.get("pille_bei", dauer * 0.5),
               rand=farben.get(p.get("pille_farbe", "coral")), farbe=E.CREME)
    else:
        E.pop(d, B / 2, 1560, p.get("zeile", ""), p.get("g", 84), t - dauer * 0.5, fill=E.CREME)
    return img


# --- Marathonkurs von oben -----------------------------------------------------

MITTE = [(260, 1500), (260, 1180), (820, 1180), (820, 860), (300, 860), (300, 590)]
IDEAL = [(322, 1500), (322, 1236), (760, 1122), (760, 918), (358, 802), (358, 590)]
ECHT = [(200, 1500), (202, 1128), (560, 1150), (878, 1236), (880, 806), (560, 880), (242, 918), (240, 590)]


def _laenge(pts):
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


def _teil(pts, anteil):
    """Die ersten `anteil` (0–1) der Linie als Punktliste."""
    rest = _laenge(pts) * max(0.0, min(1.0, anteil))
    aus = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        l = math.dist(a, b)
        if rest >= l:
            aus.append(b)
            rest -= l
        else:
            f = rest / l if l else 0
            aus.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
            break
    return aus


def _glatt(pts, n=8):
    """Ecken rund schleifen (Chaikin), damit der Weg wie gelaufen aussieht."""
    for _ in range(3):
        neu = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            neu += [(a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25),
                    (a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75)]
        pts = neu + [pts[-1]]
    return pts


def _stadt(t: float) -> Image.Image:
    img = Image.new("RGBA", (B, H), (176, 214, 190, 255))                # Grünfläche
    d = ImageDraw.Draw(img)
    rng = random.Random(3)
    bloecke = [(430, 1290, 1060, 1500), (370, 950, 710, 1090), (430, 590, 1060, 770), (-40, 590, 190, 1090),
               (930, 860, 1100, 1200), (-40, 1270, 150, 1500)]
    for x0, y0, x1, y1 in bloecke:                                       # Häuserblöcke von oben
        d.rounded_rectangle([x0, y0, x1, y1], radius=18, fill=(150, 188, 168))
        x = x0 + 22
        while x < x1 - 60:
            bw = rng.choice((90, 120, 150))
            y = y0 + 22
            while y < y1 - 60:
                bh = rng.choice((80, 110))
                ton = rng.choice(((236, 226, 208), (226, 204, 190), (214, 222, 230), (240, 214, 170)))
                d.rounded_rectangle([x, y, min(x + bw, x1 - 16), min(y + bh, y1 - 16)], radius=8, fill=ton,
                                    outline=E.MIDNIGHT, width=4)
                d.line([(x + 8, y + 8), (min(x + bw, x1 - 16) - 8, min(y + bh, y1 - 16) - 8)], fill=(190, 180, 168), width=3)
                y += bh + 14
            x += bw + 14
    for _ in range(26):                                                  # Bäume
        x, y, r = rng.uniform(0, B), rng.uniform(600, 1500), rng.uniform(16, 26)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(70, 150, 120), outline=E.MIDNIGHT, width=3)
    d.line(MITTE, fill=E.MIDNIGHT, width=176, joint="curve")             # Straße mit Bordstein
    for x, y in MITTE:
        d.ellipse([x - 88, y - 88, x + 88, y + 88], fill=E.MIDNIGHT)
    d.line(MITTE, fill=E.CREME, width=160, joint="curve")
    d.line(MITTE, fill=ASPHALT, width=146, joint="curve")
    for x, y in MITTE:
        d.ellipse([x - 73, y - 73, x + 73, y + 73], fill=ASPHALT)
    for a, b in zip(MITTE, MITTE[1:]):                                   # Zuschauer am Rand
        for i in range(int(math.dist(a, b) // 46)):
            f = (i + 0.5) * 46 / math.dist(a, b)
            x, y = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
            nx, ny = (b[1] - a[1]) / math.dist(a, b), -(b[0] - a[0]) / math.dist(a, b)
            for s in (-1, 1):
                if rng.random() < 0.7:
                    hx, hy = x + nx * 96 * s, y + ny * 96 * s + 2 * math.sin(t * 6 + i)
                    d.ellipse([hx - 9, hy - 9, hx + 9, hy + 9], fill=rng.choice((E.CORAL, E.GELB, E.SOFT_BLUE, E.CREME)),
                              outline=E.MIDNIGHT, width=3)
    return img


def sz_kurs(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Stadtkurs von oben. `ideal_bei` / `echt_bei` (s): die blaue Ideallinie bzw. der
    echte Weg (coral) zeichnen sich; `titel`, `links` / `rechts` (Legende), `zeile`."""
    p = p or {}
    img = _stadt(t)
    d = ImageDraw.Draw(img)
    for name, pts, farbe, breite in (("ideal", IDEAL, BLAU_LINIE, 14), ("echt", _glatt(ECHT), E.CORAL, 14)):
        bei = p.get(name + "_bei")
        if bei is None or t < bei:
            continue
        a = E.weich((t - bei) / max(0.8, p.get(name + "_dauer", dauer * 0.45)))
        linie = _teil(pts, a)
        if len(linie) > 1:
            d.line(linie, fill=E.MIDNIGHT, width=breite + 10, joint="curve")
            d.line(linie, fill=farbe, width=breite, joint="curve")
            x, y = linie[-1]
            d.ellipse([x - 24, y - 24, x + 24, y + 24], fill=farbe, outline=E.MIDNIGHT, width=6)
    # Start unten
    d.rounded_rectangle([170, 1452, 350, 1500], radius=12, fill=E.CREME, outline=E.MIDNIGHT, width=5)
    d.text((260, 1476), "START", font=E.schrift(40), fill=E.MIDNIGHT, anchor="mm")
    E.pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 100), t - 0.05, fill=E.CORAL)
    if p.get("links"):
        _pille(d, 640, 1010, p["links"], p.get("legende_g", 56), t - p.get("links_bei", p.get("ideal_bei", 0) + 0.4),
               rand=BLAU_LINIE, farbe=E.CREME)
    if p.get("rechts"):
        _pille(d, 700, 1390, p["rechts"], p.get("legende_g", 56), t - p.get("rechts_bei", (p.get("echt_bei") or 0) + 0.4),
               rand=E.CORAL, farbe=E.CREME)
    E.pop(d, B / 2, 1600, p.get("zeile", ""), p.get("g", 84), t - dauer * 0.55, fill=E.CREME)
    return img


def sz_kurve90(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Eine 90-Grad-Kurve groß von oben: innen die Ideallinie, außen der weitere Weg."""
    p = p or {}
    img = Image.new("RGBA", (B, H), (176, 214, 190, 255))
    d = ImageDraw.Draw(img)
    cx, cy = 190, 1400                                                   # Kurvenmittelpunkt unten links
    r_in, r_out = 330, 800
    d.pieslice([cx - r_out - 16, cy - r_out - 16, cx + r_out + 16, cy + r_out + 16], 270, 360, fill=E.MIDNIGHT)
    d.pieslice([cx - r_out, cy - r_out, cx + r_out, cy + r_out], 270, 360, fill=ASPHALT)
    d.pieslice([cx - r_in, cy - r_in, cx + r_in, cy + r_in], 270, 360, fill=E.MIDNIGHT)
    d.pieslice([cx - r_in + 16, cy - r_in + 16, cx + r_in - 16, cy + r_in - 16], 270, 360, fill=(150, 188, 168))
    # Hausecke innen und Bäume
    d.rounded_rectangle([cx + 20, cy - 220, cx + 220, cy - 30], radius=14, fill=(236, 226, 208), outline=E.MIDNIGHT, width=6)
    d.line([(cx + 34, cy - 206), (cx + 206, cy - 44)], fill=(190, 180, 168), width=4)
    for x, y, r in ((960, 600, 44), (880, 520, 36), (1010, 720, 30)):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(70, 150, 120), outline=E.MIDNIGHT, width=5)

    def bogen(r, farbe, bei, tempo):
        if t < bei:
            return
        a = E.weich((t - bei) / tempo)
        pts = [(cx + r * math.cos(math.radians(w)), cy + r * math.sin(math.radians(w)))
               for w in [360 - 90 * a * i / 40 for i in range(41)]]
        d.line(pts, fill=E.MIDNIGHT, width=30, joint="curve")
        d.line(pts, fill=farbe, width=18, joint="curve")
        x, y = pts[-1]
        d.ellipse([x - 34, y - 34, x + 34, y + 34], fill=farbe, outline=E.MIDNIGHT, width=8)

    r1, r2 = r_in + 60, r_in + 300
    bogen(r1, BLAU_LINIE, p.get("innen_bei", 0.3), 1.4)
    bogen(r2, E.CORAL, p.get("aussen_bei", 0.3), 1.4 * r2 / r1)
    tm = t - p.get("meter_bei", dauer * 0.35)
    if tm > 0:                                                           # Abstand zwischen den Linien
        w = math.radians(315)
        a_ = (cx + (r1 + 26) * math.cos(w), cy + (r1 + 26) * math.sin(w))
        b_ = (cx + (r2 - 26) * math.cos(w), cy + (r2 - 26) * math.sin(w))
        d.line([a_, b_], fill=E.CREME, width=10)
        for q, s in ((a_, 1), (b_, -1)):
            d.polygon([q, (q[0] + s * 34, q[1] - s * 6), (q[0] + s * 6, q[1] - s * 34)], fill=E.CREME)
        _pille(d, (a_[0] + b_[0]) / 2 + 150, (a_[1] + b_[1]) / 2 + 70, p.get("meter", "1 METER"), 64, tm, rand=E.CREME)
    _pille(d, 330, 900, p.get("innen", "IDEALLINIE"), 56, t - p.get("innen_bei", 0.3) - 0.5, rand=BLAU_LINIE)
    _pille(d, 760, 520 + 110, p.get("aussen", "DEIN WEG"), 56, t - p.get("aussen_bei", 0.3) - 0.8, rand=E.CORAL)
    E.pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 96), t - 0.05, fill=E.CORAL)
    tp = t - p.get("pille_bei", dauer * 0.6)
    if p.get("pille"):
        _pille(d, B / 2, 1560, p["pille"], p.get("pille_g", 96), tp, rand=E.CORAL)
    return img


# --- Schuh auf der Waage -------------------------------------------------------

def sz_schuhwaage(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Laufschuh auf einer Küchenwaage; bei `plus_bei` fällt ein Gewicht dazu und die
    Anzeige läuft von `gramm_a` auf `gramm_b`."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    E.pop(d, B / 2, 490, p.get("titel", ""), p.get("titel_g", 100), t - 0.05, fill=E.CREME, kontur=None)
    ga, gb = float(p.get("gramm_a", 250)), float(p.get("gramm_b", 350))
    bei = p.get("plus_bei", dauer * 0.35)
    fall = E.weich((t - bei) / 0.45)
    ruck = 14 * math.exp(-max(0.0, t - bei - 0.45) * 7) * math.sin(max(0.0, t - bei - 0.45) * 30) if t > bei + 0.45 else 0
    py = 1130 + ruck                                                     # Oberkante der Waagschale
    # Waage: Fuß, Korpus mit Anzeige, Schale
    d.rounded_rectangle([250, py + 60, 830, py + 300], radius=44, fill=(0, 22, 36))
    d.rounded_rectangle([262, py + 72, 818, py + 288], radius=36, fill=E.SOFT_BLUE)
    d.rounded_rectangle([170, py, 910, py + 70], radius=30, fill=E.MIDNIGHT)
    d.rounded_rectangle([182, py + 10, 898, py + 58], radius=22, fill=E.CREME)
    d.rounded_rectangle([370, py + 112, 710, py + 252], radius=24, fill=E.MIDNIGHT)
    wert = ga + (gb - ga) * E.weich((t - bei - 0.4) / 0.5)
    d.text((540, py + 182), f"{wert:.0f} g", font=E.schrift(104), fill=E.CORAL if wert > ga + 1 else E.GRUEN, anchor="mm")
    for x in (300, 780):
        d.ellipse([x - 16, py + 160, x + 16, py + 192], fill=E.MIDNIGHT)
    s = E.schuh(560)
    img.alpha_composite(s, (int(400 - s.width / 2), int(py + 14 - s.height)))
    d = ImageDraw.Draw(img)
    if t > bei:                                                          # das Zusatzgewicht fällt auf die Schale
        gx, gy = 770, py - 4 - (1 - fall) * 400
        d.polygon([(gx - 96, gy), (gx + 96, gy), (gx + 70, gy - 150), (gx - 70, gy - 150)], fill=E.GELB)
        d.line([(gx - 96, gy), (gx + 96, gy), (gx + 70, gy - 150), (gx - 70, gy - 150), (gx - 96, gy)], fill=E.MIDNIGHT, width=9,
               joint="curve")
        d.ellipse([gx - 30, gy - 206, gx + 30, gy - 146], outline=E.MIDNIGHT, width=12)
        d.text((gx, gy - 70), p.get("plus", "+100 g"), font=E.schrift(60), fill=E.MIDNIGHT, anchor="mm")
    E.pop(d, B / 2, 660, p.get("oben", ""), p.get("oben_g", 150), t - p.get("oben_bei", dauer * 0.55), fill=E.CORAL, kontur=None)
    E.pop(d, B / 2, 1500, p.get("zeile", ""), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.65), fill=E.CREME, kontur=None)
    return img


def _deko_linie(img, c, lage):
    """Titelbild Ideallinie: blaue gestrichelte Linie in einer Kurve hinter der Figur."""
    d = ImageDraw.Draw(img)
    unten = lage["unten"]
    pts = [(B / 2 - 470 + i * 9.4, unten - 40 - 190 * math.sin(i / 100 * math.pi) * (1 if i < 100 else 0)) for i in range(101)]
    for i in range(0, 96, 8):
        d.line(pts[i:i + 5], fill=E.MIDNIGHT, width=26)
        d.line(pts[i:i + 5], fill=BLAU_LINIE, width=16)


SZENEN = {"huegel": sz_huegel, "kurs": sz_kurs, "kurve90": sz_kurve90, "schuhwaage": sz_schuhwaage}
DEKOS = {"linie": _deko_linie}
