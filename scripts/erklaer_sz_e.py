"""Szenen der Gruppe E (25.12.2026): zu schneller Start, Windschatten im
Peloton, Carbonschuhe bei langsamem Tempo, Gehen gegen Laufen am Berg.

Geladen von insta_erklaer.lade_extra(). Texte und Zahlen kommen aus der
Vorlage; hier steht nur, wie gezeichnet wird. Inhalt zwischen y ≈ 420 und
1500, die Untertitel liegen bei y 244–356.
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
ASPHALT = (46, 62, 76)
WIESE, WIESE_2 = (112, 176, 132), (92, 158, 116)


def _mix(a, b, f):
    f = max(0.0, min(1.0, f))
    return tuple(int(round(x + (y - x) * f)) for x, y in zip(a, b))


def _pille(d, x, y, s, g, t, farbe=CORAL, schrift_farbe=MIDNIGHT):
    """Beschriftete Pille, poppt ab t = 0 auf."""
    if t <= 0 or not s:
        return
    k = E.federn(t / 0.35)
    f = E.schrift(g * k)
    w, h = f.getlength(s) / 2 + 38 * k, (g * 0.56 + 22) * k
    d.rounded_rectangle([x - w - 7, y - h - 7, x + w + 7, y + h + 7], radius=int(h + 7), fill=MIDNIGHT)
    d.rounded_rectangle([x - w, y - h, x + w, y + h], radius=int(h), fill=farbe)
    d.text((x, y), s, font=f, fill=schrift_farbe, anchor="mm")


# --- Zu schneller Start -------------------------------------------------------

def _startbogen(d, x, boden, t):
    """Aufblasbarer Startbogen mit Schild und Uhr."""
    for sx in (x - 330, x + 330):
        d.rounded_rectangle([sx - 46, boden - 720, sx + 46, boden], radius=40, fill=CORAL, outline=MIDNIGHT, width=9)
        for k in range(5):
            d.line([(sx - 40, boden - 110 - k * 130), (sx + 40, boden - 150 - k * 130)], fill=(240, 92, 92), width=10)
    d.rounded_rectangle([x - 380, boden - 800, x + 380, boden - 640], radius=60, fill=CORAL, outline=MIDNIGHT, width=9)
    d.rounded_rectangle([x - 250, boden - 776, x + 250, boden - 664], radius=22, fill=CREME, outline=MIDNIGHT, width=7)
    d.text((x, boden - 722), "START", font=E.schrift(92), fill=MIDNIGHT, anchor="mm")
    # Uhr unter dem Bogen
    d.rounded_rectangle([x - 130, boden - 630, x + 130, boden - 552], radius=14, fill=MIDNIGHT)
    sek = int(t * 4) % 60
    d.text((x, boden - 592), f"0:00:{sek:02d}", font=E.schrift(56), fill=GELB, anchor="mm")
    # Fähnchenkette
    for k in range(9):
        fx = x - 300 + k * 75
        fy = boden - 548 + 26 * math.sin(k / 8 * math.pi)
        d.polygon([(fx - 20, fy), (fx + 20, fy), (fx, fy + 40 + 5 * math.sin(t * 6 + k))],
                  fill=(GELB, SOFT_BLUE, CREME)[k % 3], outline=MIDNIGHT)


def sz_start(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Start eines Marathons: Bogen, Absperrgitter, das Feld trabt los – einer
    schießt davon. `titel`, `pille` (über dem Sprinter), `pille_bei`."""
    p = p or {}
    img = E.tag(t * 0.15)
    d = ImageDraw.Draw(img)
    boden = 1392
    bx = 300 - t * 46                                         # der Bogen bleibt langsam zurück
    _startbogen(d, bx, boden, t)
    for i in range(-1, 9):                                    # Absperrgitter hinten
        gx = i * 190 - (t * 46) % 190
        d.rounded_rectangle([gx, boden - 150, gx + 170, boden - 40], radius=10, outline=MIDNIGHT, width=7)
        for k in range(1, 5):
            d.line([(gx + k * 34, boden - 146), (gx + k * 34, boden - 44)], fill=MIDNIGHT, width=5)
        d.rectangle([gx + 12, boden - 130, gx + 158, boden - 92], fill=SOFT_BLUE)
    d.rectangle([bx - 14, boden, bx + 14, boden + 230], fill=CREME)   # Startlinie
    vor = 560 + 300 * E.weich(t / max(0.6, dauer * 0.9))
    for k in range(3):                                        # Tempostriche hinter dem Schnellstarter
        y = boden - 330 + k * 90
        l = 70 + 30 * math.sin(t * 9 + k)
        d.line([(vor - 170 - l, y), (vor - 170, y)], fill=CREME, width=12)
    # das Feld: drei Läufer locker
    for i, (x0, gr, ph) in enumerate(((70, 420, 0.0), (220, 450, 0.37), (370, 430, 0.71))):
        fig = E.lauf(t + ph, tempo=1.25, hoehe=gr)
        x = x0 + 30 * E.weich(t / max(0.5, dauer))
        E.aufkleben(img, fig, x, boden + 14 + i * 3)
    # der Schnellstarter zieht weg
    E.aufkleben(img, E.lauf(t, tempo=2.5, hoehe=560), vor, boden + 18)
    d = ImageDraw.Draw(img)
    E.pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 100), t - 0.05, fill=CORAL)
    _pille(d, min(B - 250, vor + 20), boden - 640, p.get("pille", ""), p.get("pille_g", 64),
           t - p.get("pille_bei", dauer * 0.45))
    return img


def sz_tempoverlauf(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Tempo über die 42 km: eine gleichmäßige Linie und eine, die schnell
    beginnt und ab `einbruch_km` einbricht. `titel`, `gleich` / `schnell`
    (Namen der Linien), `einbruch_bei` (Sekunden), `marke` (Text am Einbruch),
    `marke2` (zweite Zeile), `zeile`, `zeile_bei`, `nur_schnell`."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    E.pop(d, B / 2, 470, p.get("titel", "TEMPO IM MARATHON"), p.get("titel_g", 92), t - 0.05, fill=CREME, kontur=None)
    x0, x1, y_oben, y_unten = 120, B - 90, 640, 1210
    d.rounded_rectangle([x0 - 60, y_oben - 60, x1 + 50, y_unten + 120], radius=36, fill=(0, 30, 48))
    for km in (0, 10, 20, 30, 42):                            # Achse
        x = x0 + (x1 - x0) * km / 42.2
        d.line([(x, y_oben - 20), (x, y_unten)], fill=(22, 70, 100), width=4)
        d.text((x, y_unten + 46), f"KM {km}" if km else "START", font=E.schrift(46), fill=SOFT_BLUE, anchor="mm")
    d.text((x0 - 30, y_oben - 26), "SCHNELL", font=E.schrift(40), fill=(90, 150, 180), anchor="lm")
    d.text((x0 - 30, y_unten - 22), "LANGSAM", font=E.schrift(40), fill=(90, 150, 180), anchor="lm")
    d.line([(x0, y_unten), (x1, y_unten)], fill=CREME, width=6)
    ek = float(p.get("einbruch_km", 30))
    mitte = (y_oben + y_unten) / 2 - 40

    def y_gleich(km):
        return mitte + 6 * math.sin(km / 4)

    def y_schnell(km):
        if km <= ek:
            return mitte - 120 + 70 * (km / ek) ** 1.6
        f = E.weich((km - ek) / 5.0)
        return mitte - 50 + 330 * f + 8 * math.sin(km * 1.3)

    eb = p.get("einbruch_bei", dauer * 0.55)                  # bis dahin läuft die Linie bis km `ek`
    if t < eb:
        km_s = ek * E.weich(t / max(0.4, eb)) if t > 0.2 else 0
    else:
        km_s = ek + (42.2 - ek) * E.weich((t - eb) / max(0.5, p.get("einbruch_dauer", 1.6)))
    km_g = 42.2 * min(1.0, (t - 0.2) / max(0.5, dauer * 0.8)) if t > 0.2 else 0
    if p.get("nur_schnell"):
        km_g = 0
    for km_max, fn, farbe in ((km_g, y_gleich, GRUEN), (km_s, y_schnell, CORAL)):
        if km_max <= 0:
            continue
        pts = [(x0 + (x1 - x0) * km / 42.2, fn(km)) for km in [i * 0.25 for i in range(int(km_max * 4) + 1)]]
        if len(pts) > 1:
            d.line(pts, fill=MIDNIGHT, width=26, joint="curve")
            d.line(pts, fill=farbe, width=14, joint="curve")
        kx, ky = pts[-1]
        d.ellipse([kx - 22, ky - 22, kx + 22, ky + 22], fill=farbe, outline=CREME, width=6)
    if km_g > 2 and not p.get("nur_schnell"):
        d.text((x0 + 70, mitte + 66), p.get("gleich", "GLEICHMÄSSIG"), font=E.schrift(56), fill=GRUEN, anchor="lm")
    if km_s > 2:
        d.text((x0 + 70, mitte - 176), p.get("schnell", "ZU SCHNELL GESTARTET"), font=E.schrift(48), fill=CORAL,
               anchor="lm")
    if t > eb:                                                # die Mauer bei km 30
        xe = x0 + (x1 - x0) * ek / 42.2
        k = E.federn((t - eb) / 0.35)
        for r_ in range(4):                                   # Ziegel
            for c_ in range(2):
                bx_ = xe - 34 + c_ * 36 + (18 if r_ % 2 else 0) - 9
                by_ = y_unten - (r_ + 1) * 30 * k
                d.rounded_rectangle([bx_, by_, bx_ + 32, by_ + 26 * k], radius=4, fill=(206, 96, 84), outline=MIDNIGHT,
                                    width=3)
        _pille(d, B - 250, y_oben + 4, p.get("marke", "EINBRUCH"), p.get("marke_g", 60), t - eb - 0.1)
        _pille(d, min(B - 200, xe + 170), mitte + 150, p.get("marke2", ""), p.get("marke2_g", 48),
               t - p.get("marke2_bei", eb + 1.0), farbe=CREME)
    E.pop(d, B / 2, 1430, p.get("zeile", ""), p.get("g", 76), t - p.get("zeile_bei", dauer * 0.75), fill=GRUEN,
          kontur=None)
    return img


# --- Peloton von oben ---------------------------------------------------------

def _fahrer_oben(d, x, y, farbe, k=1.0, wippen=0.0, rand=MIDNIGHT):
    """Rennradfahrer von oben, Fahrtrichtung nach oben."""
    x += wippen
    w = 5 * k
    d.line([(x, y - 62 * k), (x, y - 26 * k)], fill=rand, width=int(11 * k))          # Vorderrad
    d.line([(x, y + 30 * k), (x, y + 70 * k)], fill=rand, width=int(11 * k))          # Hinterrad
    d.line([(x - 30 * k, y - 34 * k), (x + 30 * k, y - 34 * k)], fill=rand, width=int(9 * k))   # Lenker
    for sx in (-1, 1):                                                                 # Arme
        d.line([(x + sx * 22 * k, y - 4 * k), (x + sx * 28 * k, y - 34 * k)], fill=rand, width=int(17 * k))
        d.line([(x + sx * 22 * k, y - 4 * k), (x + sx * 28 * k, y - 34 * k)], fill=farbe, width=int(9 * k))
        d.ellipse([x + sx * 28 * k - 8 * k, y + 20 * k - 8 * k, x + sx * 28 * k + 8 * k, y + 36 * k], fill=rand)   # Schuhe
    d.ellipse([x - 27 * k - w, y - 14 * k - w, x + 27 * k + w, y + 40 * k + w], fill=rand)   # Rücken
    d.ellipse([x - 27 * k, y - 14 * k, x + 27 * k, y + 40 * k], fill=farbe)
    d.ellipse([x - 9 * k, y + 2 * k, x + 9 * k, y + 28 * k], fill=_mix(farbe, WEISS, 0.35))    # Rückentasche/Nummer
    d.ellipse([x - 17 * k - w, y - 40 * k - w, x + 17 * k + w, y - 2 * k + w], fill=rand)      # Helm
    d.ellipse([x - 17 * k, y - 40 * k, x + 17 * k, y - 2 * k], fill=CREME)
    for sx in (-8, 0, 8):
        d.line([(x + sx * k, y - 34 * k), (x + sx * k, y - 10 * k)], fill=rand, width=max(2, int(3 * k)))


def _feld():
    """Plätze im Feld: (Reihe, Spalte-Versatz), tropfenförmig – vorn schmal."""
    plaetze = []
    breiten = (1, 3, 4, 5, 5, 5, 4, 3)
    for r, n in enumerate(breiten):
        for c in range(n):
            plaetze.append((r, c - (n - 1) / 2, n))
    return plaetze, len(breiten)


def _widerstand(r, c, n, reihen):
    """Grobe Verteilung nach Blocken et al. 2018 (qualitativ): vorn viel,
    in der Mitte und hinten sehr wenig, an den Flanken etwas mehr."""
    vorn = max(0.0, 1 - r / 2.6)
    rand = abs(c) / max(1, (n - 1) / 2) if n > 1 else 1
    return max(0.06, min(1.0, 0.06 + 0.94 * vorn ** 1.5 + 0.12 * rand * (1 - vorn)))


def _farbe_w(w):
    return _mix(GRUEN, GELB, w / 0.45) if w < 0.45 else _mix(GELB, CORAL, (w - 0.45) / 0.55)


def _strasse_oben(t, tempo=1.0):
    """Landstraße von oben: Wiese, Bankett, Asphalt mit laufendem Mittelstreifen, Büsche."""
    img = Image.new("RGBA", (B, H), WIESE + (255,))
    d = ImageDraw.Draw(img)
    rng = random.Random(21)
    for _ in range(70):                                       # Grasflecken
        x = rng.choice((rng.uniform(0, 110), rng.uniform(B - 110, B)))
        y = (rng.uniform(0, H) + t * 520 * tempo) % H
        d.ellipse([x - 16, y - 9, x + 16, y + 9], fill=WIESE_2)
    d.rectangle([118, 0, B - 118, H], fill=(196, 186, 160))   # Bankett
    d.rectangle([140, 0, B - 140, H], fill=ASPHALT)
    d.line([(160, 0), (160, H)], fill=CREME, width=8)
    d.line([(B - 160, 0), (B - 160, H)], fill=CREME, width=8)
    for i in range(-1, 12):
        y = i * 200 + (t * 520 * tempo) % 200
        d.rounded_rectangle([B / 2 - 7, y, B / 2 + 7, y + 110], radius=6, fill=(90, 108, 122))
    for i in range(-1, 6):                                    # Büsche am Rand
        y = i * 420 + (t * 520 * tempo) % 420
        for bx in (48, B - 52):
            for dx, dy, r in ((0, 0, 44), (-22, 26, 30), (24, 22, 32)):
                d.ellipse([bx + dx - r - 4, y + dy - r - 4, bx + dx + r + 4, y + dy + r + 4], fill=MIDNIGHT)
            for dx, dy, r, f in ((0, 0, 44, (70, 150, 120)), (-22, 26, 30, (58, 136, 108)), (24, 22, 32, (58, 136, 108))):
                d.ellipse([bx + dx - r, y + dy - r, bx + dx + r, y + dy + r], fill=f)
    return img


def sz_peloton(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Das Feld von oben, jeder Fahrer in der Farbe seines Luftwiderstands.

    `modus`: "frage" (alle neutral), "alt" (alle gleich – die alte Annahme),
    "karte" (Farbkarte: vorn rot, Mitte/hinten grün), "solo" (ein Ausreißer
    vorn allein). `titel`, `marken`: [[Text, x, y, Sekunden, Farbe]],
    `ring_bei` (kreist die besten Plätze ein), `feld_oben`, `feld_abstand`."""
    p = p or {}
    modus = p.get("modus", "karte")
    img = _strasse_oben(t)
    d = ImageDraw.Draw(img)
    plaetze, reihen = _feld()
    oben, abstand_y, abstand_x = p.get("feld_oben", 700), p.get("feld_abstand", 92), 98
    faerben = E.weich((t - p.get("farbe_bei", 0.5)) / 0.9) if modus == "karte" else 0.0
    rng = random.Random(4)
    # Wind von vorn: Striche, die am Feld abreißen
    for i in range(12):
        x = 190 + (i * 173) % (B - 380)
        y = (i * 211 + t * 900) % 560 + 380
        if y < (p.get("solo_y", 640) - 60 if modus == "solo" else oben - 40):
            d.line([(x, y), (x, y + 70)], fill=(120, 150, 170), width=7)
    for r, c, n in plaetze:
        w = _widerstand(r, c, n, reihen)
        wipp = 5 * math.sin(t * 5 + rng.uniform(0, 6))
        x, y = B / 2 + c * abstand_x, oben + r * abstand_y + 3 * math.sin(t * 3 + r)
        if modus == "karte":
            farbe = _mix(SOFT_BLUE, _farbe_w(w), E.weich(faerben * 1.6 - r / reihen * 0.6))
        elif modus == "alt":
            farbe = GELB if r else CORAL
        elif modus == "solo":
            farbe = _farbe_w(w)
        else:
            farbe = SOFT_BLUE
        _fahrer_oben(d, x, y, farbe, 1.0, wipp)
    if modus == "solo":                                       # der Ausreißer allein im Wind
        ay = p.get("solo_y", 640) + 10 * math.sin(t * 4)
        _fahrer_oben(d, B / 2, ay, CORAL, 1.15, 6 * math.sin(t * 7))
        for k in range(3):
            xx = B / 2 - 60 + k * 60
            yy = ay - 110 - (t * 300 + k * 40) % 50
            d.line([(xx, yy), (xx, yy + 46)], fill=CREME, width=9)
    if p.get("ring_bei") is not None and t > p["ring_bei"]:   # die besten Plätze einkreisen
        k = E.weich((t - p["ring_bei"]) / 0.4)
        r0, r1 = p.get("ring_reihen", [3, 7])
        ya, yb = oben + r0 * abstand_y - 60, oben + r1 * abstand_y + 84
        bw = 290 * k
        puls = 4 * math.sin(t * 6)
        d.rounded_rectangle([B / 2 - bw - puls, ya - puls, B / 2 + bw + puls, yb + puls], radius=90, outline=CREME, width=12)
    E.pop(d, B / 2, 440, p.get("titel", ""), p.get("titel_g", 96), t - 0.05, fill=CREME)
    for txt, x, y, bei, farbe in p.get("marken", []):
        _pille(d, x, y, txt, min(64, 760 / max(5, len(txt)) + 18), t - bei,
               farbe={"coral": CORAL, "gruen": GRUEN, "gelb": GELB, "creme": CREME}.get(farbe, CREME))
    return img


def sz_tachos(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zwei Tachos untereinander: was das Feld fährt und wie es sich anfühlt.
    `oben`: [Überschrift, km/h, Text], `unten`: [Überschrift, km/h, Text],
    `unten_bei`, `max` (Skalenende), `zeile`."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    vmax = float(p.get("max", 60))
    for (kopf, v, txt), cy, bei, farbe in ((p.get("oben", ["", 54, ""]), 800, 0.1, CORAL),
                                            (p.get("unten", ["", 15, ""]), 1330, p.get("unten_bei", dauer * 0.5), GRUEN)):
        tt = t - bei
        if tt <= 0:
            continue
        r = 250
        d.text((B / 2, cy - r - 62), kopf, font=E.schrift(56), fill=CREME, anchor="mm")
        d.pieslice([B / 2 - r - 12, cy - r - 12, B / 2 + r + 12, cy + r + 12], 180, 360, fill=(0, 22, 36))
        d.pieslice([B / 2 - r, cy - r, B / 2 + r, cy + r], 180, 360, fill=(0, 46, 70))
        anteil = float(v) / vmax * E.weich(tt / 0.9)
        d.pieslice([B / 2 - r, cy - r, B / 2 + r, cy + r], 180, 180 + 180 * anteil, fill=farbe)
        d.pieslice([B / 2 - r + 70, cy - r + 70, B / 2 + r - 70, cy + r - 70], 180, 360, fill=MIDNIGHT)
        for k in range(7):                                    # Skalenstriche
            a = math.radians(180 + 30 * k)
            d.line([(B / 2 + (r - 62) * math.cos(a), cy + (r - 62) * math.sin(a)),
                    (B / 2 + (r - 8) * math.cos(a), cy + (r - 8) * math.sin(a))], fill=MIDNIGHT, width=6)
        a = math.radians(180 + 180 * anteil)
        d.line([(B / 2, cy), (B / 2 + (r - 30) * math.cos(a), cy + (r - 30) * math.sin(a))], fill=CREME, width=14)
        d.ellipse([B / 2 - 24, cy - 24, B / 2 + 24, cy + 24], fill=CREME, outline=MIDNIGHT, width=6)
        d.text((B / 2, cy - 96), txt if tt > 0.9 else str(int(round(float(v) * E.weich(tt / 0.9)))),
               font=E.schrift(120), fill=farbe, anchor="mm", stroke_width=8, stroke_fill=MIDNIGHT)
        d.text((B / 2, cy + 44), "KM/H", font=E.schrift(48), fill=SOFT_BLUE, anchor="mm")
    return img


# --- Carbonschuh ---------------------------------------------------------------

@lru_cache(maxsize=None)
def carbonschuh(breite: int = 440, platte: bool = True) -> Image.Image:
    """Der Laufschuh aus insta_erklaer mit dicker Sohle; die Carbonplatte als
    geschwungene Linie in der Zwischensohle."""
    img = E.schuh(breite, 0.0).copy()
    if platte:
        s = breite / 440
        ty = 280 - 12 - 64
        d = ImageDraw.Draw(img)
        pts = []
        for i in range(41):
            x = 6 + 408 * i / 40
            f = i / 40
            y = ty + 14 + 36 * math.sin(f * math.pi) ** 1.3 - 10 * max(0, f - 0.8) / 0.2
            pts.append(((x + 20) * s, y * s))
        d.line(pts, fill=WEISS, width=max(3, int(13 * s)), joint="curve")
        d.line(pts, fill=(22, 26, 34), width=max(2, int(8 * s)), joint="curve")
    return img


def sz_carbonhook(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Großer Carbonschuh im Labor, federt; Pfeile auf Platte und Schaum.
    `titel`, `marken`: [[Text, "platte"/"schaum", Sekunden]], `zeile`."""
    p = p or {}
    img = E.labor().copy()
    d = ImageDraw.Draw(img)
    feder = abs(math.sin(t * 4.2))
    sch = carbonschuh(820)
    x0, unten = B / 2 - sch.width / 2, 1198 - 46 * feder
    schatten = Image.new("RGBA", img.size, (0, 0, 0, 0))
    br = 330 - 60 * feder
    ImageDraw.Draw(schatten).ellipse([B / 2 - br, 1186, B / 2 + br, 1226], fill=(0, 20, 34, 120))
    img.alpha_composite(schatten)
    img.alpha_composite(sch, (int(x0), int(unten - sch.height)))
    d = ImageDraw.Draw(img)
    s = 820 / 440
    ziele = {"platte": ((230 + 20) * s, (204 + 46) * s), "schaum": ((70 + 20) * s, (204 + 34) * s)}
    orte = {"platte": (760, 680), "schaum": (250, 760)}
    for txt, ziel, bei in p.get("marken", []):
        tt = t - bei
        if tt <= 0:
            continue
        zx, zy = x0 + ziele[ziel][0], unten - sch.height + ziele[ziel][1]
        ox, oy = orte[ziel]
        k = E.weich(tt / 0.25)
        d.line([(ox, oy), (ox + (zx - ox) * k, oy + (zy - oy) * k)], fill=MIDNIGHT, width=9)
        if k >= 1:
            d.ellipse([zx - 15, zy - 15, zx + 15, zy + 15], fill=GELB, outline=MIDNIGHT, width=5)
        E.blase(d, ox, oy, txt, min(72, 820 / max(6, len(txt))), tt)
    E.pop(d, B / 2, 470, p.get("titel", ""), p.get("titel_g", 96), t - 0.05, fill=CORAL)
    E.pop(d, B / 2, 1480, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", dauer * 0.6), fill=CREME)
    return img


def sz_tempozeilen(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zeilen untereinander: Tempo links, Balken mit Ersparnis rechts, davor
    ein kleiner Carbonschuh. `zeilen`: [[Tempo, Unterzeile, Wert, Text, Farbe]],
    `ab`: Sekunden je Zeile, `max`, `titel`, `zeile`."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    E.pop(d, B / 2, 470, p.get("titel", ""), p.get("titel_g", 92), t - 0.05, fill=CREME, kontur=None)
    zeilen = p.get("zeilen", [])
    vmax = float(p.get("max", max([z[2] for z in zeilen] or [1])))
    farben = {"coral": CORAL, "blau": SOFT_BLUE, "gruen": GRUEN, "gelb": GELB}
    n = max(1, len(zeilen))
    hoehe = min(250, 780 / n)
    y0 = 620
    for i, (tempo, unter, wert, txt, farbe) in enumerate(zeilen):
        ab = p.get("ab")
        tt = t - (ab[i] if ab and i < len(ab) else 0.3 + i * dauer * 0.25)
        if tt <= 0:
            continue
        y = y0 + i * hoehe
        d.rounded_rectangle([60, y, B - 60, y + hoehe - 26], radius=30, fill=(0, 30, 48))
        d.text((96, y + (hoehe - 26) * 0.36), tempo, font=E.schrift(76), fill=CREME, anchor="lm")
        d.text((96, y + (hoehe - 26) * 0.74), unter, font=E.schrift(40), fill=SOFT_BLUE, anchor="lm")
        bx0, bx1 = 430, B - 390
        k = E.weich(tt / 0.7)
        f_ = farben.get(farbe, SOFT_BLUE)
        by = y + (hoehe - 26) / 2
        d.rounded_rectangle([bx0, by - 34, bx1, by + 34], radius=34, fill=(0, 46, 70))
        laenge = max(68, (bx1 - bx0) * float(wert) / vmax * k)
        d.rounded_rectangle([bx0, by - 34, bx0 + laenge, by + 34], radius=34, fill=f_)
        sch = carbonschuh(150)
        img.alpha_composite(sch, (int(bx0 + laenge - sch.width * 0.72), int(by + 40 - sch.height)))
        d = ImageDraw.Draw(img)
        if k > 0.9:
            d.text((B - 96, by), txt, font=E.schrift(84), fill=f_, anchor="rm")
    E.pop(d, B / 2, 1450, p.get("zeile", ""), p.get("g", 72), t - p.get("zeile_bei", dauer * 0.75), fill=GRUEN,
          kontur=None)
    return img


def sz_streuung(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Mittelwert mit Streuband auf einer Achse um null: links „kein Vorteil“,
    rechts „spart Energie“. `mittel`, `streu` (± Standardabweichung), `titel`,
    `links`, `rechts`, `pille`, `pille_bei`, `spanne` (Achse ±)."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    E.pop(d, B / 2, 470, p.get("titel", ""), p.get("titel_g", 92), t - 0.05, fill=CREME, kontur=None)
    spanne = float(p.get("spanne", 4))
    x0, x1, y = 110, B - 110, 1010
    px = lambda v: (x0 + x1) / 2 + (x1 - x0) / 2 * v / spanne
    d.rounded_rectangle([x0 - 50, y - 350, x1 + 50, y + 230], radius=36, fill=(0, 30, 48))
    # Hälften einfärben
    d.rounded_rectangle([x0, y - 70, px(0), y + 70], radius=20, fill=(60, 34, 48))
    d.rounded_rectangle([px(0), y - 70, x1, y + 70], radius=20, fill=(0, 62, 66))
    d.text(((x0 + px(0)) / 2, y + 176), p.get("links", "KEIN VORTEIL"), font=E.schrift(46), fill=CORAL, anchor="mm")
    d.text(((x1 + px(0)) / 2, y + 176), p.get("rechts", "SPART ENERGIE"), font=E.schrift(46), fill=GRUEN, anchor="mm")
    for v in range(-int(spanne) + 1, int(spanne)):
        d.line([(px(v), y - 84), (px(v), y + 84)], fill=(22, 70, 100) if v else CREME, width=4 if v else 8)
        d.text((px(v), y + 112), f"{v:+d} %".replace("-", "−") if v else "0 %", font=E.schrift(38),
               fill=SOFT_BLUE if v else CREME, anchor="mm")
    m, s_ = float(p.get("mittel", 0.9)), float(p.get("streu", 1.8))
    k = E.weich((t - 0.4) / 0.8)
    if k > 0:
        a, b = px(m - s_ * k), px(m + s_ * k)
        d.rounded_rectangle([a, y - 46, b, y + 46], radius=46, fill=GELB, outline=MIDNIGHT, width=7)
        d.ellipse([px(m) - 30, y - 30, px(m) + 30, y + 30], fill=CORAL, outline=MIDNIGHT, width=7)
        if k >= 1:
            d.text((px(m), y - 286), p.get("mittel_text", ""), font=E.schrift(70), fill=CREME, anchor="mm")
            d.line([(px(m), y - 244), (px(m), y - 60)], fill=CREME, width=6)
    # kleine Läufer-Köpfe über dem Band: links enttäuscht, rechts zufrieden
    if t > p.get("koepfe_bei", dauer * 0.45):
        E._kopf_klein(d, px(m - s_), y - 140, 54, "normal", t)
        E._kopf_klein(d, px(m + s_), y - 140, 54, "laecheln", t)
    _pille(d, B / 2, 1400, p.get("pille", ""), p.get("pille_g", 70), t - p.get("pille_bei", dauer * 0.6))
    return img


# --- Gehen gegen Laufen am Hang ---------------------------------------------------

@lru_cache(maxsize=None)
def geher(phase_i: int, hoehe: int = 480) -> Image.Image:
    """Die Figur im Berggang (Power-Hiking): Oberkörper vorgebeugt, Hände auf
    den Oberschenkeln, kurze Schritte, immer ein Fuß am Boden. Blick nach rechts."""
    ss = 3
    k = hoehe / 300 * ss
    img = Image.new("RGBA", (int(300 * k), int(300 * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    p = 2 * math.pi * phase_i / E.PHASEN
    bob = 2.5 * math.cos(2 * p)
    hufte, schulter, kopf = (132, 172 + bob), (170, 112 + bob), (190, 76 + bob)
    knie_pos = {}

    def bein(q, hinten, name):
        a = 0.2 + 0.5 * math.sin(q)                           # Oberschenkel nach vorn/hinten
        heben = max(0.0, math.cos(q))                         # Schwungbein wird angehoben
        b = a - (0.15 + 0.75 * heben)
        knie = (hufte[0] + 56 * math.sin(a), hufte[1] + 56 * math.cos(a) - 6 * heben)
        fuss = (knie[0] + 58 * math.sin(b), knie[1] + 58 * math.cos(b))
        knie_pos[name] = knie
        haut = M.HAUT_SCHATTEN if hinten else M.HAUT
        E._glied(d, [hufte, knie, fuss], 19, haut, k)
        spitze = (fuss[0] + 21 * math.cos(b * 0.4), fuss[1] - 21 * math.sin(b * 0.4))
        E._glied(d, [fuss, spitze], 17, WEISS, k)
        E._glied(d, [fuss, spitze], 4, CORAL, k, kontur=False)
        E._glied(d, [hufte, (hufte[0] + 22 * math.sin(a), hufte[1] + 22 * math.cos(a))], 22, M.HOSE, k)

    def arm(name, hinten):
        kn = knie_pos[name]
        hand = (kn[0] - 4, kn[1] - 14)                        # Hand stützt auf dem Oberschenkel
        ell = ((schulter[0] + hand[0]) / 2 - 16, (schulter[1] + hand[1]) / 2 + 4)
        E._glied(d, [schulter, ell, hand], 16, M.HAUT_SCHATTEN if hinten else M.HAUT, k)
        E._glied(d, [schulter, ((schulter[0] * 2 + ell[0]) / 3, (schulter[1] * 2 + ell[1]) / 3)], 21, M.SHIRT, k)

    bein(p + math.pi, True, "h")
    arm("h", True)
    rumpf_unten = (hufte[0] + 2, hufte[1] - 12)
    E._glied(d, [schulter, rumpf_unten], 40, M.SHIRT, k)
    E._glied(d, [(schulter[0] + 5, schulter[1] + 14), (rumpf_unten[0] + 10, rumpf_unten[1] - 4)], 5, SOFT_BLUE, k,
             kontur=False)
    E._glied(d, [(hufte[0] + 4, hufte[1] - 4), (hufte[0] + 3, hufte[1] + 5)], 34, M.HOSE, k)
    bein(p, False, "v")
    kx, ky, r, o = kopf[0] * k, kopf[1] * k, 30 * k, 5 * k
    d.ellipse([kx - r - o, ky - r - o, kx + r + o, ky + r + o], fill=MIDNIGHT)
    d.ellipse([kx - r, ky - r, kx + r, ky + r], fill=M.HAUT)
    from PIL import ImageChops
    maske = Image.new("L", img.size, 0)
    ImageDraw.Draw(maske).ellipse([kx - r, ky - r, kx + r, ky + r], fill=255)
    haar = Image.new("L", img.size, 0)
    hd = ImageDraw.Draw(haar)
    hd.ellipse([kx - r * 1.25, ky - r * 1.35, kx + r * 0.95, ky - r * 0.05], fill=255)
    hd.ellipse([kx - r * 1.15, ky - r * 0.6, kx - r * 0.25, ky + r * 0.25], fill=255)
    img.paste(Image.new("RGBA", img.size, M.HAAR + (255,)), (0, 0), ImageChops.multiply(maske, haar))
    d.ellipse([kx - 8 * k, ky - 3 * k, kx + 2 * k, ky + 9 * k], fill=M.HAUT_SCHATTEN)
    d.ellipse([kx + 11 * k, ky - 4 * k, kx + 18 * k, ky + 5 * k], fill=MIDNIGHT)
    w = int(3.5 * k)
    d.line([(kx + 7 * k, ky - 12 * k), (kx + 20 * k, ky - 13 * k)], fill=MIDNIGHT, width=w)
    d.arc([kx + 9 * k, ky + 4 * k, kx + 27 * k, ky + 20 * k], 10, 120, fill=MIDNIGHT, width=w)
    arm("v", False)
    return img.resize((img.width // ss, img.height // ss), Image.LANCZOS)


def _tanne(d, x, y, g, schnee=False):
    d.rectangle([x - g * 0.07, y - g * 0.2, x + g * 0.07, y], fill=(92, 66, 50))
    for i in range(3):
        b = g * (0.42 - i * 0.1)
        yy = y - g * (0.18 + i * 0.27)
        d.polygon([(x - b, yy), (x, yy - g * 0.42), (x + b, yy)], fill=(40, 120, 96), outline=MIDNIGHT)
        if schnee:
            d.polygon([(x - b * 0.5, yy - g * 0.2), (x, yy - g * 0.42), (x + b * 0.5, yy - g * 0.2)], fill=WEISS)


def _akku(d, x, y, anteil, farbe, text_, t):
    """Energieanzeige als Akku mit Prozentwert darunter."""
    w, h = 230, 96
    d.rounded_rectangle([x - w / 2 - 8, y - h / 2 - 8, x + w / 2 + 8, y + h / 2 + 8], radius=22, fill=MIDNIGHT)
    d.rounded_rectangle([x + w / 2 + 8, y - 22, x + w / 2 + 26, y + 22], radius=8, fill=MIDNIGHT)
    d.rounded_rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], radius=16, fill=CREME)
    f = max(0.05, anteil) * E.weich(t / 0.8)
    d.rounded_rectangle([x - w / 2 + 8, y - h / 2 + 8, x - w / 2 + 8 + (w - 16) * f, y + h / 2 - 8], radius=10,
                        fill=farbe)
    d.text((x, y), text_, font=E.schrift(56), fill=MIDNIGHT, anchor="mm")


def sz_hang(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Ein Hang in echter Steigung, darauf Läufer (vorn) und Geher (dahinter),
    beide gleich schnell bergauf. `prozent` (Steigung), `titel`, `schild`,
    `akkus`: [[Name, Anteil 0–1, Text, Farbe], [..]] (erst Läufer, dann Geher),
    `akkus_bei`, `pille`, `pille_bei`, `piste` (rote Skipiste statt Wiese),
    `nur`: "laeufer"/"geher"."""
    p = p or {}
    piste = bool(p.get("piste"))
    img = Image.new("RGBA", (B, H), ((214, 230, 238) if piste else E.HIMMEL) + (255,))
    d = ImageDraw.Draw(img)
    for x0, y0, r in ((220, 600, 130), (840, 520, 160)):
        x = (x0 - t * 12) % 1400 - 150
        for dx, dr in ((0, 0), (r * 0.7, -30), (-r * 0.7, -40)):
            d.ellipse([x + dx - r - dr, y0 - (r + dr) * 0.55, x + dx + r + dr, y0 + (r + dr) * 0.55],
                      fill=WEISS if piste else CREME)
    # ferne Gipfel
    for gx, gy, gb in ((150, 760, 520), (620, 700, 640), (980, 780, 460)):
        d.polygon([(gx - gb / 2, 1300), (gx, gy), (gx + gb / 2, 1300)], fill=(236, 244, 248) if piste else E.HUEGEL_1)
        d.polygon([(gx - gb * 0.09, gy + 80), (gx, gy), (gx + gb * 0.09, gy + 80), (gx, gy + 60)], fill=WEISS)
    steig = float(p.get("prozent", 28)) / 100
    x1, x2 = -40, B + 40
    y_mitte = 1150
    y1 = y_mitte + steig * (B / 2 + 40)
    y2 = y_mitte - steig * (B / 2 + 40)
    hang = (250, 252, 253) if piste else E.HUEGEL_2
    d.polygon([(x1, y1), (x2, y2), (x2, H), (x1, H)], fill=hang)
    d.line([(x1, y1), (x2, y2)], fill=MIDNIGHT, width=12)
    yh = lambda x: y1 + (y2 - y1) * (x - x1) / (x2 - x1)
    winkel = math.degrees(math.atan(steig))
    for k_ in range(1, 4):                                    # Schichtlinien / Pistenspuren
        d.line([(x1, y1 + k_ * 120), (x2, y2 + k_ * 120)], fill=(226, 236, 242) if piste else E.HUEGEL_1, width=6)
    rng = random.Random(8)
    if piste:
        for x in (150, 520, 900):                             # Pistenmarkierung: rote Scheibe auf Stange
            y = yh(x)
            d.rectangle([x - 6, y - 150, x + 6, y], fill=MIDNIGHT)
            d.ellipse([x - 46, y - 236, x + 46, y - 144], fill=(214, 48, 60), outline=MIDNIGHT, width=7)
            d.text((x, y - 190), "7", font=E.schrift(56), fill=WEISS, anchor="mm")
        for x in (330, 720, 1010):
            _tanne(d, x, yh(x) + 6, 230, schnee=True)
        # Skifahrer als kleine Figur, fährt herunter
        sx = B - 100 - ((t * 240) % (B + 200))
        sy = yh(sx)
        if 0 < sx < B:
            d.line([(sx - 60, sy - 6 + 60 * steig), (sx + 60, sy - 6 - 60 * steig)], fill=MIDNIGHT, width=9)
            d.line([(sx, sy - 14), (sx - 16, sy - 80)], fill=MIDNIGHT, width=20)
            d.line([(sx, sy - 14), (sx - 16, sy - 80)], fill=CORAL, width=12)
            d.ellipse([sx - 40, sy - 130, sx + 4, sy - 86], fill=CREME, outline=MIDNIGHT, width=6)
            for k_ in range(3):
                d.line([(sx + 70 + k_ * 40, sy - 30 - (70 + k_ * 40) * steig),
                        (sx + 100 + k_ * 40, sy - 30 - (100 + k_ * 40) * steig)], fill=SOFT_BLUE, width=7)
    else:
        for _ in range(26):                                   # Grasbüschel und Steine
            x = rng.uniform(0, B)
            y = yh(x) + rng.uniform(30, 420)
            if rng.random() < 0.7:
                for dx, hh in ((-9, 16), (0, 26), (9, 18)):
                    d.line([(x + dx, y), (x + dx * 1.5, y - hh)], fill=(58, 126, 140), width=5)
            else:
                d.ellipse([x - 20, y - 12, x + 20, y + 12], fill=(170, 186, 196), outline=MIDNIGHT, width=4)
        for x in (60, 1010):
            _tanne(d, x, yh(x) + 6, 260)
        f = E.weich(t / max(0.5, dauer))
        nur = p.get("nur")
        for name, basis in (("geher", 250), ("laeufer", 640)):
            if nur and nur != name:
                continue
            x = basis + 70 * f
            if name == "laeufer":
                fig = E.lauf(t, tempo=1.5, hoehe=430, mund="angestrengt")
            else:
                fig = geher(int(t * 0.75 * E.PHASEN) % E.PHASEN, 430)
            fig = fig.rotate(winkel * 0.75, resample=Image.BICUBIC, expand=True)
            img.alpha_composite(fig, (int(x - fig.width / 2), int(yh(x) - fig.height * 0.86)))
        d = ImageDraw.Draw(img)
        akkus = p.get("akkus", [])
        ab = p.get("akkus_bei", dauer * 0.4)
        for (name, anteil, txt, farbe), basis in zip(akkus, (640, 250)):
            tt = t - ab
            if tt <= 0:
                continue
            x = basis + 70 * f
            y = yh(x) - 462
            d.text((x, y - 86), name, font=E.schrift(50), fill=MIDNIGHT, anchor="mm")
            _akku(d, x, y, float(anteil), {"coral": CORAL, "gruen": GRUEN, "gelb": GELB}.get(farbe, GELB), txt, tt)
    # Steigungsdreieck unten rechts: 100 m weit, x m hoch
    if p.get("dreieck", True):
        dx0, dy0, dw = 640, 1440, 340
        dh = dw * steig
        d.polygon([(dx0, dy0), (dx0 + dw, dy0), (dx0 + dw, dy0 - dh)], fill=CREME, outline=MIDNIGHT)
        d.line([(dx0, dy0), (dx0 + dw, dy0), (dx0 + dw, dy0 - dh), (dx0, dy0)], fill=MIDNIGHT, width=8, joint="curve")
        d.text((dx0 + dw / 2, dy0 + 40), "100 M WEIT", font=E.schrift(44), fill=MIDNIGHT, anchor="mm")
        d.text((dx0 + dw, dy0 - dh - 34), p.get("hoch", f"{int(round(steig * 100))} M HOCH"), font=E.schrift(44),
               fill=MIDNIGHT, anchor="rm")
    if p.get("schild"):
        sx = 930
        sy = yh(sx)
        d.rectangle([sx - 7, sy - 190, sx + 7, sy], fill=MIDNIGHT)
        d.polygon([(sx - 120, sy - 140), (sx, sy - 340), (sx + 120, sy - 140)], fill=CREME)
        d.line([(sx - 120, sy - 140), (sx, sy - 340), (sx + 120, sy - 140), (sx - 120, sy - 140)], fill=CORAL, width=14)
        d.text((sx, sy - 200), p["schild"], font=E.schrift(64), fill=MIDNIGHT, anchor="mm")
    E.pop(d, B / 2, 460, p.get("titel", ""), p.get("titel_g", 100), t - 0.05, fill=CORAL)
    _pille(d, p.get("pille_x", 330), p.get("pille_y", 1440), p.get("pille", ""), p.get("pille_g", 66),
           t - p.get("pille_bei", dauer * 0.65), farbe={"gruen": GRUEN, "creme": CREME}.get(p.get("pille_farbe"), CORAL))
    return img


# --- Titelbild-Dekos ----------------------------------------------------------------

def _deko_hang(img, c, lage):
    """Steiler Hang mit Steigungsschild neben der Figur."""
    d = ImageDraw.Draw(img)
    unten = lage["unten"]
    x0, x1 = E.B / 2 + c.get("hang_dx", 40), E.B - 20
    d.polygon([(x0, unten), (x1, unten), (x1, unten - (x1 - x0) * 0.62)], fill=MIDNIGHT)
    d.polygon([(x0 + 40, unten - 8), (x1 - 8, unten - 8), (x1 - 8, unten - (x1 - x0) * 0.62 + 36)],
              fill=CREME if lage["farbe"] != "blau" else E.HUEGEL_2)
    sx, sy = x1 - 150, unten - (x1 - 150 - x0) * 0.62
    d.rectangle([sx - 7, sy - 170, sx + 7, sy], fill=MIDNIGHT)
    d.polygon([(sx - 110, sy - 130), (sx, sy - 310), (sx + 110, sy - 130)], fill=CREME)
    d.line([(sx - 110, sy - 130), (sx, sy - 310), (sx + 110, sy - 130), (sx - 110, sy - 130)], fill=CORAL, width=14)
    d.text((sx, sy - 186), c.get("schild", "28 %"), font=E.schrift(60), fill=MIDNIGHT, anchor="mm")


def _deko_feld(img, c, lage):
    """Kleines Feld von oben (Farbkarte) neben der Figur."""
    d = ImageDraw.Draw(img)
    plaetze, reihen = _feld()
    mx, oben = E.B / 2 + c.get("feld_dx", 270), lage["oben_fig"] + c.get("feld_dy", 20)
    for r, cc, n in plaetze[:c.get("feld_n", 21)]:
        _fahrer_oben(d, mx + cc * 76, oben + r * 84, _farbe_w(_widerstand(r, cc, n, reihen)), 0.78)


def _deko_carbon(img, c, lage):
    """Großer Carbonschuh neben der Figur."""
    sch = carbonschuh(int(c.get("schuh_b", 520)))
    E.aufkleben(img, sch, E.B / 2 + c.get("schuh_dx", 220), lage["unten"] - 10)


SZENEN = {"start": sz_start, "tempoverlauf": sz_tempoverlauf, "peloton": sz_peloton, "tachos": sz_tachos,
          "carbonhook": sz_carbonhook, "tempozeilen": sz_tempozeilen, "streuung": sz_streuung, "hang": sz_hang}

DEKOS = {"hang": _deko_hang, "feld": _deko_feld, "carbon": _deko_carbon}
