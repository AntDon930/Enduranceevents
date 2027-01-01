"""Szenen der Gruppe D (25.12.2026): Quitter's Day, Hunger nach dem harten Lauf
(Lac-Phe), Toilette beim Laufen, Alter.

Geladen von insta_erklaer.lade_extra(). Feste Zeichnungen entstehen doppelt
so groß und werden verkleinert (`_ebene`), bewegt wird darüber.
"""
from __future__ import annotations

import math
import random
from functools import lru_cache

from PIL import Image, ImageDraw

import insta_erklaer as E

B, H = E.B, E.H
MIDNIGHT, SOFT_BLUE, CORAL, WEISS, CREME = E.MIDNIGHT, E.SOFT_BLUE, E.CORAL, E.WEISS, E.CREME
GELB, GRUEN = E.GELB, E.GRUEN
M = E.M
ROT = (226, 74, 82)
BLASS = (112, 124, 140)
HOLZ, HOLZ_D = (150, 104, 70), (112, 76, 52)
WAND = (214, 232, 240)
SS = 2


def _ebene(zeichne) -> Image.Image:
    """Zeichnet mit `zeichne(d, k)` auf doppelt großer Fläche und verkleinert."""
    img = Image.new("RGBA", (B * SS, H * SS), (0, 0, 0, 0))
    zeichne(ImageDraw.Draw(img), SS)
    return img.resize((B, H), Image.LANCZOS)


def _s(pts, k):
    return [(x * k, y * k) for x, y in pts]


def _r(box, k):
    return [v * k for v in box]


def _mitte_text(d, x, y, s, g, fill=CREME, rand=0, kontur=MIDNIGHT):
    d.text((x, y), s, font=E.schrift(g), fill=fill, anchor="mm", stroke_width=rand, stroke_fill=kontur)


def _pille(d, x, y, s, g, t, fill=MIDNIGHT, rand=CORAL, farbe=CREME):
    if t <= 0:
        return
    k = E.federn(t / 0.3)
    f = E.schrift(g * k)
    w, h = f.getlength(s) / 2 + 36 * k, (g * 0.6 + 16) * k
    d.rounded_rectangle([x - w, y - h, x + w, y + h], radius=h, fill=fill, outline=rand, width=7)
    d.text((x, y), s, font=f, fill=farbe, anchor="mm")


def _misch(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


# --- Quitter's Day ------------------------------------------------------------

@lru_cache(maxsize=None)
def _zimmer() -> Image.Image:
    img = Image.new("RGBA", (B, H), WAND + (255,))

    def z(d, k):
        for x in range(0, B, 135):                                   # Tapetenstreifen
            d.rectangle(_r([x, 0, x + 66, 1340], k), fill=(206, 226, 235))
        d.rectangle(_r([0, 1340, B, H], k), fill=HOLZ)
        d.rectangle(_r([0, 1322, B, 1350], k), fill=CREME, outline=MIDNIGHT, width=4 * k)   # Fußleiste
        for i, y in enumerate(range(1430, H, 110)):                 # Dielen
            d.line(_s([(0, y), (B, y)], k), fill=HOLZ_D, width=5 * k)
            for x in range(-200 + (i % 2) * 260, B, 520):
                d.line(_s([(x, y), (x, y + 110)], k), fill=HOLZ_D, width=5 * k)
    img.alpha_composite(_ebene(z))
    return img


@lru_cache(maxsize=None)
def _blatt(monat: str, zahl: str, tag: str) -> Image.Image:
    def z(d, k):
        x0, x1, y0, y1 = 270, 810, 560, 1230
        d.line(_s([(540, 470), (330, 580)], k), fill=MIDNIGHT, width=6 * k)            # Aufhängung
        d.line(_s([(540, 470), (750, 580)], k), fill=MIDNIGHT, width=6 * k)
        d.ellipse(_r([524, 454, 556, 486], k), fill=(120, 130, 140), outline=MIDNIGHT, width=4 * k)
        d.rounded_rectangle(_r([x0 + 18, y0 + 24, x1 + 18, y1 + 24], k), radius=30 * k, fill=(0, 30, 50, 70))
        for i in range(3):                                                             # Blätter dahinter
            d.rounded_rectangle(_r([x0 + 4 * i, y0 + 10 + 7 * (3 - i), x1 - 4 * i, y1 + 7 * (3 - i)], k),
                                radius=26 * k, fill=(236, 230, 216), outline=MIDNIGHT, width=5 * k)
        d.rounded_rectangle(_r([x0, y0, x1, y1], k), radius=26 * k, fill=CREME, outline=MIDNIGHT, width=8 * k)
        d.rounded_rectangle(_r([x0, y0, x1, y0 + 170], k), radius=26 * k, fill=CORAL, outline=MIDNIGHT, width=8 * k)
        d.rectangle(_r([x0 + 6, y0 + 120, x1 - 6, y0 + 170], k), fill=CORAL)
        d.line(_s([(x0, y0 + 170), (x1, y0 + 170)], k), fill=MIDNIGHT, width=8 * k)
        for x in range(x0 + 70, x1 - 40, 80):                                          # Ringbindung
            d.rounded_rectangle(_r([x - 11, y0 - 34, x + 11, y0 + 40], k), radius=11 * k, fill=(150, 160, 170),
                                outline=MIDNIGHT, width=5 * k)
        d.text((540 * k, (y0 + 92) * k), monat, font=E.schrift(104 * k), fill=CREME, anchor="mm")
        d.text((540 * k, (y0 + 232) * k), tag, font=E.schrift(80 * k), fill=CORAL, anchor="mm")
        d.text((540 * k, (y0 + 405) * k), zahl, font=E.schrift(320 * k), fill=MIDNIGHT, anchor="mm")
    return _ebene(z)


def sz_kalenderblatt(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Wandkalender im Zimmer: `monat`, `zahl`, `tag`; die Laufschuhe stehen in der Ecke.
    `stempel` (Text) wird ab `stempel_bei` quer über das Blatt gestempelt."""
    p = p or {}
    img = _zimmer().copy()
    wackel = 2.2 * math.sin(t * 2.2) * math.exp(-t * 0.5)
    blatt = _blatt(p.get("monat", "JANUAR"), str(p.get("zahl", "8")), p.get("tag", "FREITAG"))
    if abs(wackel) > 0.15:
        blatt = blatt.rotate(wackel, center=(540, 470), resample=Image.BICUBIC)
    img.alpha_composite(blatt)
    # Laufschuhe in der Ecke, verstaubt
    s = E.schuh(330, platt=0.0)
    img.alpha_composite(s, (int(700), int(1470 - s.height)))
    s2 = E.schuh(300, platt=0.0).transpose(Image.FLIP_LEFT_RIGHT)
    img.alpha_composite(s2, (int(470), int(1490 - s2.height)))
    d = ImageDraw.Draw(img)
    for i in range(3):                                                                 # Zzz über den Schuhen
        ph = (t * 0.45 + i * 0.33) % 1
        g = 44 + 44 * ph
        E.text(d, 930 + 26 * i - 30 * ph, 1290 - 150 * ph, "Z", g, fill=_misch(WAND, MIDNIGHT, 1 - ph * 0.7), kontur=None)
    E.pop(d, B / 2, 440, p.get("oben", ""), p.get("oben_g", 92), t - 0.1, fill=CORAL, kontur=CREME)
    tt = t - p.get("stempel_bei", dauer * 0.45)
    if p.get("stempel") and tt > 0:
        k = 1 + 1.4 * (1 - E.weich(tt / 0.22))
        f = E.schrift(118)
        w = int(f.getlength(p["stempel"]) + 90)
        st = Image.new("RGBA", (w + 40, 240), (0, 0, 0, 0))
        ds = ImageDraw.Draw(st)
        ds.rounded_rectangle([14, 24, w + 26, 216], radius=26, fill=(255, 249, 238, 235), outline=ROT, width=14)
        ds.rounded_rectangle([34, 44, w + 6, 196], radius=16, outline=ROT, width=5)
        ds.text((w / 2 + 20, 120), p["stempel"], font=f, fill=ROT, anchor="mm")
        st = st.rotate(-9, expand=True, resample=Image.BICUBIC)
        st = st.resize((max(1, int(st.width * k)), max(1, int(st.height * k))))
        img.alpha_composite(st, (int(540 - st.width / 2), int(1262 - st.height / 2)))
        d = ImageDraw.Draw(img)
    return img


def sz_einbruch(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Trainings je Januartag als Balken (schematisch); der markierte Tag bricht ein.
    `tage` Wochentagsbuchstaben, `werte` 0–1, `marke` Index, `marke_text`, `marke_bei`."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    werte = p.get("werte", [0.72, 0.86, 0.9, 0.84, 0.86, 0.85, 0.83, 0.5, 0.66, 0.7, 0.6, 0.62, 0.6, 0.58])
    tage = p.get("tage", list("FSSMDMDFSSMDMD"))
    marke = int(p.get("marke", 7))
    n = len(werte)
    x0, x1, boden, voll = 96, B - 96, 1250, 560
    bw = (x1 - x0) / n
    E.pop(d, B / 2, 470, p.get("oben", ""), p.get("oben_g", 92), t - 0.05, fill=CREME, kontur=None)
    E.pop(d, B / 2, 560, p.get("unter", ""), 56, t - 0.2, fill=SOFT_BLUE, kontur=None)
    d.rectangle([x0 - 10, boden, x1 + 10, boden + 8], fill=CREME)
    tm = t - p.get("marke_bei", dauer * 0.5)
    for i, w in enumerate(werte):
        tt = t - 0.25 - i * min(0.12, dauer * 0.3 / n)
        if tt <= 0:
            continue
        k = E.weich(tt / 0.45)
        cx = x0 + bw * (i + 0.5)
        ist = i == marke
        farbe = CORAL if ist and tm > 0 else (SOFT_BLUE if i < marke else (120, 170, 196))
        h = voll * w * k
        d.rounded_rectangle([cx - bw * 0.36 - 5, boden - h - 5, cx + bw * 0.36 + 5, boden], radius=14, fill=(0, 22, 36))
        d.rounded_rectangle([cx - bw * 0.36, boden - h, cx + bw * 0.36, boden], radius=10, fill=farbe)
        _mitte_text(d, cx, boden + 44, tage[i % len(tage)], 44, fill=CORAL if ist and tm > 0 else SOFT_BLUE)
        _mitte_text(d, cx, boden + 96, f"{i + 1}.", 32, fill=(90, 150, 180))
    if tm > 0:
        cx = x0 + bw * (marke + 0.5)
        oben = boden - voll * werte[marke]
        k = E.federn(tm / 0.3)
        ziel_y = oben - 40 - 8 * math.sin(t * 5)
        d.line([(cx, ziel_y - 150 * k), (cx, ziel_y - 30)], fill=CORAL, width=14)
        d.polygon([(cx - 30, ziel_y - 40), (cx + 30, ziel_y - 40), (cx, ziel_y)], fill=CORAL)
        _pille(d, min(max(cx, 300), B - 300), ziel_y - 150 * k - 60, p.get("marke_text", "2. FREITAG"), 76, tm)
    E.pop(d, B / 2, 1440, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", dauer * 0.65), fill=CORAL, kontur=None)
    return img


# --- Hunger: Teller, Lac-Phe, Mäuse ---------------------------------------------

def _teller(d, cx, cy, k=1.0, dampf_t: float | None = None):
    """Teller Nudeln mit Soße von schräg oben."""
    d.ellipse([cx - 190 * k, cy - 46 * k, cx + 190 * k, cy + 56 * k], fill=(0, 30, 50))
    d.ellipse([cx - 180 * k, cy - 50 * k, cx + 180 * k, cy + 44 * k], fill=WEISS, outline=MIDNIGHT, width=max(3, int(7 * k)))
    d.ellipse([cx - 128 * k, cy - 34 * k, cx + 128 * k, cy + 26 * k], fill=(232, 238, 242))
    rng = random.Random(3)
    d.chord([cx - 120 * k, cy - 120 * k, cx + 120 * k, cy + 30 * k], 180, 360, fill=(246, 208, 110), outline=MIDNIGHT, width=max(3, int(6 * k)))
    d.ellipse([cx - 120 * k, cy - 62 * k, cx + 120 * k, cy + 22 * k], fill=(246, 208, 110))
    for _ in range(16):                                                # Nudelschlaufen
        a = rng.uniform(-90, 90) * k
        b = rng.uniform(-100, 0) * k
        r = rng.uniform(18, 34) * k
        d.arc([cx + a - r, cy + b - r * 0.6, cx + a + r, cy + b + r * 0.6], rng.randint(0, 180), rng.randint(200, 360),
              fill=(214, 164, 70), width=max(2, int(6 * k)))
    d.ellipse([cx - 56 * k, cy - 124 * k, cx + 56 * k, cy - 66 * k], fill=ROT, outline=MIDNIGHT, width=max(3, int(5 * k)))
    d.ellipse([cx - 14 * k, cy - 112 * k, cx + 10 * k, cy - 96 * k], fill=(246, 130, 120))
    d.ellipse([cx + 16 * k, cy - 110 * k, cx + 34 * k, cy - 96 * k], fill=GRUEN)
    if dampf_t is not None:
        for i in range(3):
            ph = (dampf_t * 0.5 + i / 3) % 1
            x = cx + (i - 1) * 60 * k
            pts = [(x + 14 * k * math.sin(q * 1.4 + dampf_t * 3 + i), cy - (130 + ph * 150 + q * 22) * k) for q in range(5)]
            d.line(pts, fill=_misch(WAND, WEISS, 1 - ph), width=max(3, int(9 * k * (1 - ph * 0.6))), joint="curve")


@lru_cache(maxsize=None)
def _kueche() -> Image.Image:
    img = Image.new("RGBA", (B, H), WAND + (255,))

    def z(d, k):
        for y in range(420, 1100, 150):                               # Fliesen
            d.line(_s([(0, y), (B, y)], k), fill=(196, 218, 228), width=5 * k)
        for x in range(60, B, 150):
            d.line(_s([(x, 420), (x, 1020)], k), fill=(196, 218, 228), width=5 * k)
        d.rectangle(_r([0, 1470, B, H], k), fill=(176, 198, 208))
        # Fenster mit Abendlicht
        d.rounded_rectangle(_r([690, 520, 990, 860], k), radius=18 * k, fill=(250, 214, 150), outline=MIDNIGHT, width=8 * k)
        d.line(_s([(840, 520), (840, 860)], k), fill=MIDNIGHT, width=8 * k)
        d.line(_s([(690, 690), (990, 690)], k), fill=MIDNIGHT, width=8 * k)
        d.ellipse(_r([870, 560, 950, 640], k), fill=(255, 236, 190))
    img.alpha_composite(_ebene(z))
    return img


@lru_cache(maxsize=None)
def _tisch() -> Image.Image:
    def z(d, k):
        for x in (150, 880):                                           # Tischbeine
            d.rounded_rectangle(_r([x, 1250, x + 50, 1560], k), radius=10 * k, fill=HOLZ_D, outline=MIDNIGHT, width=6 * k)
        d.rounded_rectangle(_r([90, 1200, 990, 1268], k), radius=18 * k, fill=HOLZ, outline=MIDNIGHT, width=8 * k)
        d.line(_s([(130, 1234), (950, 1234)], k), fill=HOLZ_D, width=5 * k)
        # Gabel und Glas
        d.rounded_rectangle(_r([850, 1050, 930, 1196], k), radius=12 * k, fill=(214, 236, 246), outline=MIDNIGHT, width=6 * k)
        d.rectangle(_r([858, 1110, 922, 1188], k), fill=SOFT_BLUE)
        d.line(_s([(380, 1150), (300, 1196)], k), fill=(150, 160, 170), width=12 * k)
        for i in range(3):
            d.line(_s([(378 + i * 14, 1130 - i * 3), (404 + i * 14, 1112 - i * 3)], k), fill=(150, 160, 170), width=6 * k)
    return _ebene(z)


def sz_teller(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook Hunger: Küche, voller Teller auf dem Tisch, die Figur winkt ab."""
    p = p or {}
    img = _kueche().copy()
    atem = 1 + 0.012 * math.sin(t * 3.2)
    E.aufkleben(img, M.figur(p.get("pose", "stopp"), int(820 * atem)), 330, 1500)
    img.alpha_composite(_tisch())
    d = ImageDraw.Draw(img)
    _teller(d, 620, 1170, 1.0, dampf_t=t)
    E.pop(d, B / 2, 440, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=CORAL, kontur=CREME)
    E.blase(d, 700, 640, p.get("blase", "KEIN HUNGER"), p.get("blase_g", 84), t - p.get("blase_bei", dauer * 0.35), spitze_x=470)
    return img


def _sechseck(d, cx, cy, r, fill, rand=MIDNIGHT, breite=7):
    pts = [(cx + r * math.cos(math.radians(60 * i + 30)), cy + r * math.sin(math.radians(60 * i + 30))) for i in range(6)]
    d.polygon(pts, fill=fill, outline=rand)
    d.line(pts + pts[:1], fill=rand, width=breite, joint="curve")
    d.ellipse([cx - r * 0.52, cy - r * 0.52, cx + r * 0.52, cy + r * 0.52], outline=rand, width=max(3, breite - 2))


def _laktat(d, cx, cy, r, etikett=True):
    d.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], fill=MIDNIGHT)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CORAL)
    d.ellipse([cx - r * 0.55, cy - r * 0.6, cx - r * 0.05, cy - r * 0.15], fill=(255, 160, 160))
    if etikett:
        _mitte_text(d, cx, cy + 4, "LAKTAT", r * 0.52, fill=WEISS)


def _phe(d, cx, cy, r, etikett=True):
    _sechseck(d, cx, cy, r + 4, SOFT_BLUE)
    if etikett:
        _mitte_text(d, cx, cy + 2, "PHE", r * 0.5, fill=MIDNIGHT)


def _lacphe(d, cx, cy, r, glanz=0.0):
    if glanz > 0:
        for q in range(3):
            rr = r * (2.3 + q * 0.5) * glanz
            d.ellipse([cx - rr, cy - rr * 0.7, cx + rr, cy + rr * 0.7], outline=_misch(E.NACHT_HELL, GELB, 0.6 - q * 0.18), width=6)
    d.line([(cx - r * 0.5, cy), (cx + r * 0.5, cy)], fill=CREME, width=int(r * 0.34))
    _laktat(d, cx - r * 1.02, cy, r, etikett=r > 44)
    _phe(d, cx + r * 1.02, cy, r, etikett=r > 44)


@lru_cache(maxsize=None)
def _koerperteile() -> Image.Image:
    """Gehirn oben (mit Hungerzentrum), Oberschenkelmuskel unten links – fest."""
    def z(d, k):
        # --- Gehirn (Seitenansicht), Mitte 540 | 660
        cx, cy = 540, 650
        rosa, rosa_d = (246, 178, 170), (214, 130, 128)
        d.ellipse(_r([cx - 230, cy - 170, cx + 230, cy + 150], k), fill=(0, 22, 36))
        for (dx, dy, rx, ry) in ((-70, -20, 150, 140), (60, -40, 160, 130), (120, 30, 100, 100), (-130, 40, 90, 90), (0, 40, 150, 100)):
            d.ellipse(_r([cx + dx - rx, cy + dy - ry, cx + dx + rx, cy + dy + ry], k), fill=rosa)
        d.ellipse(_r([cx + 40, cy + 70, cx + 190, cy + 170], k), fill=rosa_d, outline=MIDNIGHT, width=6 * k)   # Kleinhirn
        for i in range(4):
            d.arc(_r([cx + 50, cy + 80 + i * 18, cx + 180, cy + 130 + i * 18], k), 200, 340, fill=MIDNIGHT, width=4 * k)
        d.rounded_rectangle(_r([cx - 30, cy + 120, cx + 30, cy + 230], k), radius=24 * k, fill=rosa_d, outline=MIDNIGHT, width=6 * k)  # Hirnstamm
        rng = random.Random(5)
        for _ in range(15):                                            # Windungen
            x, y = cx + rng.uniform(-170, 170), cy + rng.uniform(-130, 60)
            r = rng.uniform(34, 70)
            a0 = rng.randint(0, 360)
            d.arc(_r([x - r, y - r * 0.7, x + r, y + r * 0.7], k), a0, a0 + rng.randint(110, 200), fill=rosa_d, width=7 * k)
        d.arc(_r([cx - 225, cy - 165, cx + 225, cy + 145], k), 150, 400, fill=MIDNIGHT, width=8 * k)
        d.arc(_r([cx - 225, cy - 165, cx + 225, cy + 145], k), 40, 150, fill=MIDNIGHT, width=8 * k)
        # --- Oberschenkelmuskel, Mitte 250 | 1290
        mx, my = 250, 1290
        rot_m, rot_d = (206, 76, 84), (160, 48, 60)
        d.polygon(_s([(mx - 30, my - 190), (mx + 30, my - 190), (mx + 20, my - 130), (mx - 20, my - 130)], k), fill=CREME, outline=MIDNIGHT)
        d.polygon(_s([(mx - 24, my + 190), (mx + 24, my + 190), (mx + 16, my + 130), (mx - 16, my + 130)], k), fill=CREME, outline=MIDNIGHT)
        d.ellipse(_r([mx - 108, my - 158, mx + 108, my + 158], k), fill=MIDNIGHT)
        d.ellipse(_r([mx - 100, my - 150, mx + 100, my + 150], k), fill=rot_m)
        for i in range(-3, 4):                                         # Faserverlauf
            b = 96 * math.cos(i / 4.2)
            d.arc(_r([mx + i * 24 - 30, my - b * 1.5, mx + i * 24 + 30, my + b * 1.5], k), 90 if i < 0 else 270,
                  270 if i < 0 else 450, fill=rot_d, width=5 * k)
        d.ellipse(_r([mx - 70, my - 120, mx - 30, my - 30], k), fill=(236, 120, 124))
    return _ebene(z)


def sz_lacphe(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Wissenschaftliche Zeichnung: Muskel → Laktat, dazu Phenylalanin (Sechsring) → Lac-Phe
    (`stufe` 1); das Molekül wandert ins Gehirn zum Hungerzentrum (`stufe` 2).
    Einsätze in Sekunden: `laktat_bei`, `phe_bei`, `fusion_bei` bzw. `reise_bei`."""
    p = p or {}
    stufe = int(p.get("stufe", 1))
    img = E.nacht().copy()
    img.alpha_composite(_koerperteile())
    d = ImageDraw.Draw(img)
    treff = (540, 1120)
    hz = (500, 742)                                                    # Hungerzentrum (Hypothalamus)
    # Beschriftungen
    _mitte_text(d, 250, 1500, "MUSKEL", 60, fill=CREME)
    _mitte_text(d, 200, 600, "GEHIRN", 56, fill=CREME)
    an = 0.0
    if stufe == 1:
        tl = t - p.get("laktat_bei", dauer * 0.12)
        tp = t - p.get("phe_bei", dauer * 0.45)
        tf = t - p.get("fusion_bei", dauer * 0.75)
        if tl > 0:                                                     # Belastung: Muskel pulsiert
            for q in range(3):
                ph = (t * 1.3 + q / 3) % 1
                rr = 120 + 90 * ph
                d.arc([250 - rr, 1290 - rr * 1.3, 250 + rr, 1290 + rr * 1.3], -40, 40, fill=_misch(CORAL, E.NACHT_HELL, ph), width=7)
        if tf <= 0:
            if tl > 0:
                k = E.weich(tl / 0.7)
                x, y = 330 + (treff[0] - 70 - 330) * k, 1230 + (treff[1] - 1230) * k
                _laktat(d, x, y + 6 * math.sin(t * 4), 66 * E.federn(tl / 0.3))
            if tp > 0:
                k = E.weich(tp / 0.7)
                x, y = 900 + (treff[0] + 70 - 900) * k, 1330 + (treff[1] - 1330) * k
                _phe(d, x, y + 6 * math.sin(t * 4 + 1), 66 * E.federn(tp / 0.3))
                if k < 1:
                    _mitte_text(d, 800, 1450, "AMINOSÄURE", 46, fill=SOFT_BLUE)
                    _mitte_text(d, 800, 1500, "PHENYLALANIN", 46, fill=SOFT_BLUE)
        else:
            k = E.federn(tf / 0.35)
            _lacphe(d, treff[0], treff[1], 62 * (0.8 + 0.2 * k), glanz=min(1.0, tf / 0.4))
            _pille(d, 640, 1300, "LAC-PHE", 96, tf - 0.1, rand=GELB)
            _mitte_text(d, 640, 1400, "LAKTAT + PHENYLALANIN", 42, fill=SOFT_BLUE)
    else:
        tr = t - p.get("reise_bei", dauer * 0.15)
        k = E.weich(tr / p.get("reise_dauer", max(0.8, dauer * 0.4)))
        # Blutbahn als gestrichelter Weg
        weg = [(treff[0] + (hz[0] - treff[0]) * q / 20 + 46 * math.sin(q / 20 * math.pi), treff[1] + (hz[1] - treff[1]) * q / 20) for q in range(21)]
        for q in range(0, 20, 2):
            d.line([weg[q], weg[q + 1]], fill=(150, 60, 80), width=10)
        i = min(19, int(k * 20))
        f = k * 20 - i
        x = weg[i][0] + (weg[min(20, i + 1)][0] - weg[i][0]) * f
        y = weg[i][1] + (weg[min(20, i + 1)][1] - weg[i][1]) * f
        an = max(0.0, min(1.0, (k - 0.92) / 0.08)) if tr > 0 else 0.0
        _lacphe(d, x, y, 62 - 26 * k)
        if k < 0.5:
            _mitte_text(d, 800, 1120, "LAC-PHE", 64, fill=GELB)
            _mitte_text(d, 800, 1180, "IM BLUT", 46, fill=SOFT_BLUE)
    # Hungerzentrum: gelb (aktiv) → grau (gedämpft)
    puls = 1 + 0.12 * math.sin(t * 6) * (1 - an)
    r = 30 * puls
    d.ellipse([hz[0] - r - 6, hz[1] - r - 6, hz[0] + r + 6, hz[1] + r + 6], fill=MIDNIGHT)
    d.ellipse([hz[0] - r, hz[1] - r, hz[0] + r, hz[1] + r], fill=_misch(GELB, BLASS, an))
    d.line([(hz[0] - 34, hz[1] + 30), (220, 880)], fill=CREME, width=5)
    _mitte_text(d, 220, 910, "HUNGERZENTRUM", 46, fill=GELB if an < 0.5 else SOFT_BLUE)
    if stufe == 2 and an > 0:
        ta = t - p.get("reise_bei", dauer * 0.15) - p.get("reise_dauer", max(0.8, dauer * 0.4))
        _pille(d, 720, 960, p.get("meldung", "KEIN HUNGER"), 92, ta, rand=CORAL)
        # durchgestrichenes Besteck
        if ta > 0.15:
            bx, by, kk = 900, 620, E.federn((ta - 0.15) / 0.3)
            d.ellipse([bx - 80 * kk, by - 80 * kk, bx + 80 * kk, by + 80 * kk], fill=CREME, outline=CORAL, width=10)
            d.line([(bx - 22, by - 44 * kk), (bx - 22, by + 46 * kk)], fill=MIDNIGHT, width=9)
            for dx in (-36, -22, -8):
                d.line([(bx + dx, by - 46 * kk), (bx + dx, by - 12 * kk)], fill=MIDNIGHT, width=5)
            d.line([(bx + 24, by - 46 * kk), (bx + 24, by + 46 * kk)], fill=MIDNIGHT, width=9)
            d.chord([bx + 14, by - 48 * kk, bx + 46, by + 4 * kk], 270, 90, fill=MIDNIGHT)
            d.line([(bx - 56 * kk, by + 56 * kk), (bx + 56 * kk, by - 56 * kk)], fill=CORAL, width=12)
    E.pop(d, B / 2, 440, p.get("oben", ""), p.get("oben_g", 84), t - 0.05, fill=CREME, kontur=None)
    return img


def _maus(d, cx, cy, k=1.0, kauen: float = 0.0):
    """Maus von der Seite, Blick nach rechts."""
    grau, grau_d, rosa = (176, 184, 196), (130, 140, 154), (246, 172, 170)
    pts = [(cx - 150 * k + q * -9 * k, cy + 40 * k - 50 * k * math.sin(q / 14 * math.pi) * (1 if q < 14 else 0)) for q in range(15)]
    d.line(pts, fill=MIDNIGHT, width=int(20 * k), joint="curve")       # Schwanz
    d.line(pts, fill=rosa, width=int(10 * k), joint="curve")
    d.ellipse([cx - 180 * k, cy - 96 * k, cx + 70 * k, cy + 84 * k], fill=MIDNIGHT)
    d.ellipse([cx - 172 * k, cy - 88 * k, cx + 62 * k, cy + 76 * k], fill=grau)
    d.ellipse([cx - 130 * k, cy - 60 * k, cx - 20 * k, cy + 10 * k], fill=(196, 204, 214))
    for fx in (-110, 0):                                               # Pfoten
        d.ellipse([cx + fx * k - 26 * k, cy + 60 * k, cx + fx * k + 26 * k, cy + 92 * k], fill=rosa, outline=MIDNIGHT, width=max(2, int(5 * k)))
    hx, hy = cx + 80 * k, cy - 20 * k + 6 * k * math.sin(kauen)
    for ex, ey in ((-34, -66), (10, -74)):                             # Ohren
        d.ellipse([hx + ex * k - 34 * k, hy + ey * k - 34 * k, hx + ex * k + 34 * k, hy + ey * k + 34 * k], fill=grau_d, outline=MIDNIGHT, width=max(2, int(6 * k)))
        d.ellipse([hx + ex * k - 18 * k, hy + ey * k - 18 * k, hx + ex * k + 18 * k, hy + ey * k + 18 * k], fill=rosa)
    d.polygon([(hx - 70 * k, hy - 56 * k), (hx + 100 * k, hy + 14 * k), (hx - 60 * k, hy + 60 * k)], fill=MIDNIGHT)
    d.polygon([(hx - 62 * k, hy - 46 * k), (hx + 88 * k, hy + 14 * k), (hx - 54 * k, hy + 50 * k)], fill=grau)
    d.ellipse([hx - 84 * k, hy - 60 * k, hx + 10 * k, hy + 62 * k], fill=grau)
    d.ellipse([hx + 76 * k, hy, hx + 104 * k, hy + 26 * k], fill=rosa, outline=MIDNIGHT, width=max(2, int(4 * k)))   # Nase
    d.ellipse([hx + 6 * k, hy - 26 * k, hx + 30 * k, hy - 2 * k], fill=MIDNIGHT)
    d.ellipse([hx + 14 * k, hy - 22 * k, hx + 22 * k, hy - 14 * k], fill=WEISS)
    for a in (-18, 0, 18):                                             # Schnurrhaare
        w = math.radians(a + 200)
        d.line([(hx + 60 * k, hy + 22 * k), (hx + 60 * k - 70 * k * math.cos(w), hy + 22 * k - 70 * k * math.sin(w))], fill=MIDNIGHT, width=max(2, int(3 * k)))


def sz_maeuse(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zwei Mäuse im Vergleich: Futterkörner gefressen (links alle, rechts `anteil`)."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    E.pop(d, B / 2, 450, p.get("oben", "IM VERSUCH: MÄUSE"), p.get("oben_g", 88), t - 0.05, fill=CREME, kontur=None)
    n = 10
    anteil = float(p.get("anteil", 0.5))
    fress = E.weich((t - p.get("fress_bei", dauer * 0.2)) / max(0.8, dauer * 0.45))
    for i, (cx, name, soll, farbe) in enumerate(((290, p.get("links", "OHNE"), 1.0, SOFT_BLUE),
                                                 (790, p.get("rechts", "MIT LAC-PHE"), anteil, CORAL))):
        d.rounded_rectangle([cx - 220, 540, cx + 220, 1330], radius=40, fill=(0, 34, 54), outline=farbe, width=6)
        _pille(d, cx, 600, name, 60, t - 0.2 - i * 0.2, rand=farbe)
        gefressen = soll * fress * n
        _maus(d, cx + 20, 800, 0.9, kauen=t * 14 if gefressen < soll * n - 0.01 and fress > 0 else 0.0)
        _mitte_text(d, cx, 960, "FUTTER", 40, fill=SOFT_BLUE)
        for j in range(n):                                             # Körner: gefressen = nur Umriss
            x = cx - 160 + (j % 5) * 80
            y = 1040 + (j // 5) * 90
            weg = j < int(gefressen + 0.001)
            if weg:
                d.rounded_rectangle([x - 28, y - 28, x + 28, y + 28], radius=16, outline=(60, 96, 120), width=4)
                d.line([(x - 12, y - 12), (x + 12, y + 12)], fill=(60, 96, 120), width=4)
                d.line([(x - 12, y + 12), (x + 12, y - 12)], fill=(60, 96, 120), width=4)
            else:
                d.rounded_rectangle([x - 30, y - 30, x + 30, y + 30], radius=16, fill=(196, 150, 96), outline=MIDNIGHT, width=5)
                d.ellipse([x - 14, y - 16, x + 2, y - 4], fill=(224, 186, 130))
        if fress >= 1:
            _mitte_text(d, cx, 1260, f"{int(round(soll * 100))} % GEFRESSEN", 54, fill=CREME)
    E.pop(d, B / 2, 1420, p.get("zeile", ""), p.get("g", 110), t - p.get("zeile_bei", dauer * 0.7), fill=CORAL, kontur=None)
    E.pop(d, B / 2, 1510, p.get("klein", ""), 50, t - p.get("zeile_bei", dauer * 0.7) - 0.2, fill=SOFT_BLUE, kontur=None)
    return img


# --- Toilette -----------------------------------------------------------------

def _dixi(d, cx, boden, k=1.0, besetzt: bool = True, wackeln: float = 0.0):
    """Mobile Toilettenkabine."""
    blau, blau_d, hell = (58, 138, 176), (34, 96, 130), (150, 206, 226)
    w, h = 170 * k, 560 * k
    x0, x1 = cx - w + wackeln, cx + w + wackeln
    d.rounded_rectangle([cx - w - 14 * k, boden - 26 * k, cx + w + 14 * k, boden + 6 * k], radius=10 * k, fill=(70, 80, 92), outline=MIDNIGHT, width=max(3, int(6 * k)))
    d.rounded_rectangle([x0 - 7 * k, boden - h - 7 * k, x1 + 7 * k, boden - 14 * k], radius=22 * k, fill=MIDNIGHT)
    d.rounded_rectangle([x0, boden - h, x1, boden - 20 * k], radius=18 * k, fill=blau)
    d.pieslice([x0 - 14 * k, boden - h - 70 * k, x1 + 14 * k, boden - h + 90 * k], 180, 360, fill=hell, outline=MIDNIGHT, width=max(3, int(7 * k)))
    d.rectangle([x0 + 4 * k, boden - h + 6 * k, x1 - 4 * k, boden - h + 40 * k], fill=blau)
    d.rounded_rectangle([x0 + 34 * k, boden - h + 70 * k, x1 - 34 * k, boden - 44 * k], radius=12 * k, fill=hell, outline=MIDNIGHT, width=max(3, int(6 * k)))
    for i in range(4):                                                 # Lüftungsschlitze
        y = boden - h + 100 * k + i * 22 * k
        d.line([(x0 + 70 * k, y), (x1 - 70 * k, y)], fill=blau_d, width=max(3, int(8 * k)))
    d.rounded_rectangle([cx - 70 * k + wackeln, boden - h + 210 * k, cx + 70 * k + wackeln, boden - h + 300 * k], radius=14 * k, fill=CREME, outline=MIDNIGHT, width=max(3, int(6 * k)))
    d.text((cx + wackeln, boden - h + 256 * k), "WC", font=E.schrift(72 * k), fill=MIDNIGHT, anchor="mm")
    gx, gy = x1 - 62 * k, boden - 250 * k                              # Griff mit Besetzt-Anzeige
    d.rounded_rectangle([gx - 16 * k, gy - 44 * k, gx + 16 * k, gy + 44 * k], radius=12 * k, fill=(214, 224, 232), outline=MIDNIGHT, width=max(3, int(5 * k)))
    d.ellipse([gx - 18 * k, gy - 86 * k, gx + 18 * k, gy - 50 * k], fill=ROT if besetzt else GRUEN, outline=MIDNIGHT, width=max(3, int(5 * k)))


def sz_dixi(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook Toilette: Der Läufer hat es eilig, die Kabine ist besetzt."""
    p = p or {}
    img = E.tag(t * 0.25)
    d = ImageDraw.Draw(img)
    an = E.weich(t / max(0.8, dauer * 0.35))
    wackel = 5 * math.sin(t * 22) if (t * 1.1) % 1 < 0.35 else 0.0
    _dixi(d, 800, 1400, 1.0, besetzt=True, wackeln=wackel)
    x = 120 + 300 * an
    if an < 1:
        E.aufkleben(img, E.lauf(t, 2.4, hoehe=620, mund="angestrengt"), x, 1404)
    else:                                                              # tritt von einem Bein aufs andere
        E.aufkleben(img, E.laeufer(int(t * 9) % 4 + 8, 620, "o"), x + 8 * math.sin(t * 16), 1404)
    d = ImageDraw.Draw(img)
    if an >= 1:
        for i in range(3):
            E.text(d, x + 110 + i * 44, 760 - 10 * abs(math.sin(t * 9 + i)), "!", 110, fill=CORAL)
        _pille(d, 800, 720, p.get("schild", "BESETZT"), 70, t - dauer * 0.4, fill=ROT, rand=MIDNIGHT, farbe=WEISS)
    E.pop(d, B / 2, 460, p.get("titel", ""), p.get("titel_g", 120), t - 0.05, fill=CORAL, kontur=CREME)
    return img


def _darm_pfad(cx, cy, b, hh, wobble=0.0, t=0.0):
    pts = []
    reihen = 5
    for r_ in range(reihen):
        y = cy - hh / 2 + hh * r_ / (reihen - 1)
        xs = [cx - b / 2, cx + b / 2] if r_ % 2 == 0 else [cx + b / 2, cx - b / 2]
        for q in range(9):
            x = xs[0] + (xs[1] - xs[0]) * q / 8
            pts.append((x, y + 9 * math.sin(q * 1.6 + r_) + wobble * math.sin(t * 20 + q + r_)))
    return pts


def _koerper(d, cx, k, darm, muskel, hell, dy=0.0, t=0.0, wobble=0.0):
    """Schematischer Körper von vorn (Maßstab k): Darm im Bauch, Muskeln in den Beinen, Herz."""
    haut, rand = (236, 204, 176), MIDNIGHT

    def R(box, **kw):
        d.rounded_rectangle([cx * k + box[0] * k, (box[1] + dy) * k, cx * k + box[2] * k, (box[3] + dy) * k], **kw)

    def Ell(box, **kw):
        d.ellipse([cx * k + box[0] * k, (box[1] + dy) * k, cx * k + box[2] * k, (box[3] + dy) * k], **kw)
    for sx in (-1, 1):                                                 # Beine und Arme
        R([sx * 70 - 52, 1010, sx * 70 + 52, 1370], radius=44 * k, fill=haut, outline=rand, width=7 * k)
        Ell([sx * 70 - 34, 1050, sx * 70 + 34, 1210], fill=muskel)
        Ell([sx * 70 - 28, 1240, sx * 70 + 28, 1350], fill=muskel)
        R([sx * 70 - 60, 1350, sx * 70 + 60, 1396], radius=20 * k, fill=WEISS, outline=rand, width=6 * k)
        R([sx * 166 - 30, 700, sx * 166 + 30, 980], radius=30 * k, fill=haut, outline=rand, width=7 * k)
    R([-136, 680, 136, 1060], radius=60 * k, fill=hell, outline=rand, width=8 * k)          # Rumpf
    R([-116, 1010, 116, 1090], radius=30 * k, fill=M.HOSE, outline=rand, width=7 * k)
    Ell([-66, 540, 66, 672], fill=haut, outline=rand, width=8 * k)                           # Kopf
    d.chord([cx * k - 68 * k, (532 + dy) * k, cx * k + 68 * k, (640 + dy) * k], 180, 360, fill=M.HAAR)
    for sx in (-1, 1):
        Ell([sx * 24 - 7, 606, sx * 24 + 7, 622], fill=rand)
    # Darm (Schlinge) im Bauch
    pts = [(x * k, (y + dy) * k) for x, y in _darm_pfad(cx, 900, 170, 170, wobble, t)]
    d.line(pts, fill=rand, width=int(40 * k), joint="curve")
    d.line(pts, fill=darm, width=int(26 * k), joint="curve")
    # Herz
    hx, hy = cx * k - 30 * k, (742 + dy) * k
    p_ = 1 + 0.1 * abs(math.sin(t * 5))
    r = 26 * k * p_
    d.ellipse([hx - r * 1.5, hy - r, hx, hy + r * 0.6], fill=ROT, outline=rand, width=int(4 * k))
    d.ellipse([hx, hy - r, hx + r * 1.5, hy + r * 0.6], fill=ROT, outline=rand, width=int(4 * k))
    d.polygon([(hx - r * 1.4, hy + r * 0.1), (hx + r * 1.4, hy + r * 0.1), (hx, hy + r * 1.7)], fill=ROT)


@lru_cache(maxsize=64)
def _koerper_bild(cx: int, darm, muskel, wobble_i: int) -> Image.Image:
    return _ebene(lambda d, k: _koerper(d, cx, k, darm, muskel, (22, 70, 100), 0.0, wobble_i * 0.7, wobble_i * 5))


def sz_blut(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Blutverteilung: links in Ruhe (Darm gut durchblutet), rechts beim Laufen (Blut in den
    Beinmuskeln, Darm blass). `zahl_bei` blendet die Zahlen ein; `schuetteln`: der rechte
    Körper wird durchgeschüttelt (Erschütterung bei jedem Schritt)."""
    p = p or {}
    img = E.nacht().copy()
    wechsel = E.weich((t - p.get("wechsel_bei", dauer * 0.25)) / 0.9) if not p.get("fertig") else 1.0
    darm_r = _misch(ROT, BLASS, wechsel)
    musk_r = _misch((250, 176, 168), ROT, wechsel)
    sch = bool(p.get("schuetteln"))
    dy = int(round(22 * abs(math.sin(t * 9)))) if sch else 0
    img.alpha_composite(_koerper_bild(280, ROT, (250, 176, 168), 0))
    # Farben auf 16 Stufen runden, damit der Zwischenspeicher greift
    q = round(wechsel * 16) / 16
    rechts = _koerper_bild(800, _misch(ROT, BLASS, q), _misch((250, 176, 168), ROT, q), (1 + int(t * 9) % 2) if sch else 0)
    img.alpha_composite(rechts.crop((540, dy, B, H)), (540, 0))
    d = ImageDraw.Draw(img)
    _pille(d, 280, 470, p.get("links", "IN RUHE"), 64, t - 0.1, rand=SOFT_BLUE)
    _pille(d, 800, 470, p.get("rechts", "BEIM LAUFEN"), 64, t - 0.3, rand=CORAL)
    # Blutstrom: Punkte vom Herzen zum Darm (links) bzw. in die Beine (rechts)
    for j in range(4):
        ph = (t * 0.9 + j / 4) % 1
        d.ellipse([250 + 30 * ph - 9, 760 + 110 * ph - 9, 250 + 30 * ph + 9, 760 + 110 * ph + 9], fill=ROT, outline=MIDNIGHT, width=3)
    tz = t - p.get("zahl_bei", dauer * 0.6) if not p.get("fertig") else 1.0
    if sch:
        _pille(d, B / 2, 1450, p.get("schuettel_text", "+ ERSCHÜTTERUNG BEI JEDEM SCHRITT"), 60, t - p.get("schuettel_bei", 0.3), rand=GELB)
    elif tz > 0:
        _pille(d, 280, 1450, p.get("zahl_links", "DARM: 100 %"), 62, tz, rand=SOFT_BLUE)
        _pille(d, 800, 1450, p.get("zahl_rechts", "DARM: BIS −80 %"), 62, tz - 0.25, fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    if wechsel > 0.6:
        E.text(d, 545, 1130, "BLUT IN DIE", 44, fill=CREME, kontur=None)
        E.text(d, 545, 1184, "MUSKELN", 56, fill=CORAL, kontur=None)
        E._pfeil(d, 500, 1250, 620, 1250, CORAL, dick=22)
    if sch:
        for i in range(4):                                             # Bewegungsstriche
            y = 640 + i * 200
            for sx in (-1, 1):
                x = 800 + sx * (200 + 16 * math.sin(t * 18 + i))
                d.arc([x - 24, y - 50, x + 24, y + 50], 300 if sx > 0 else 120, 60 if sx > 0 else 240, fill=CREME, width=7)
    return img


# --- Alter --------------------------------------------------------------------

def _torte(d, cx, boden, k=1.0, zahl: str = "", t: float = 0.0):
    """Geburtstagstorte mit Kerzen; `zahl` steht vorn auf der Torte."""
    w = 210 * k
    d.ellipse([cx - w - 40 * k, boden - 40 * k, cx + w + 40 * k, boden + 30 * k], fill=WEISS, outline=MIDNIGHT, width=max(3, int(7 * k)))
    for i, (hh, farbe, br) in enumerate(((150, (246, 208, 150), 1.0), (120, (250, 226, 190), 0.72))):
        y1 = boden - 10 * k - (150 * k if i else 0)
        b = w * br
        d.rounded_rectangle([cx - b, y1 - hh * k, cx + b, y1], radius=26 * k, fill=farbe, outline=MIDNIGHT, width=max(3, int(7 * k)))
        for q in range(int(b * 2 // (56 * k))):                        # Zuckerguss-Tropfen
            x = cx - b + 28 * k + q * 56 * k
            d.ellipse([x - 26 * k, y1 - hh * k - 14 * k, x + 26 * k, y1 - hh * k + (30 + 16 * (q % 2)) * k], fill=CORAL)
        d.rectangle([cx - b + 8 * k, y1 - hh * k - 4 * k, cx + b - 8 * k, y1 - hh * k + 14 * k], fill=CORAL)
    oben = boden - 10 * k - 150 * k - 120 * k
    for i in range(5):                                                 # Kerzen
        x = cx + (i - 2) * 56 * k
        d.rounded_rectangle([x - 9 * k, oben - 70 * k, x + 9 * k, oben + 4 * k], radius=6 * k, fill=SOFT_BLUE, outline=MIDNIGHT, width=max(2, int(5 * k)))
        fl = 1 + 0.2 * math.sin(t * 11 + i * 2)
        d.ellipse([x - 13 * k, oben - (70 + 44 * fl) * k, x + 13 * k, oben - 66 * k], fill=GELB, outline=MIDNIGHT, width=max(2, int(4 * k)))
    if zahl:
        d.text((cx, boden - 84 * k), zahl, font=E.schrift(110 * k), fill=MIDNIGHT, anchor="mm")


def sz_torte(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook Alter: Der Läufer läuft, auf der Torte zählt das Alter hoch (`alter` Liste)."""
    p = p or {}
    img = E.tag(t)
    E.aufkleben(img, E.lauf(t, hoehe=620), 300, 1404)
    d = ImageDraw.Draw(img)
    alter = p.get("alter", [35, 36, 37, 38, 39, 40])
    takt = p.get("takt", max(0.35, dauer * 0.8 / len(alter)))
    i = min(len(alter) - 1, int(max(0.0, t - 0.3) / takt))
    seit = max(0.0, t - 0.3) - i * takt
    hopp = 1 + 0.08 * max(0.0, 1 - seit / 0.2)
    # Gedankenblase mit Torte
    d.ellipse([560, 640, 1040, 1180], fill=MIDNIGHT)
    d.ellipse([572, 652, 1028, 1168], fill=CREME)
    for (x, y, r) in ((560, 1200, 34), (500, 1250, 22)):
        d.ellipse([x - r - 6, y - r - 6, x + r + 6, y + r + 6], fill=MIDNIGHT)
        d.ellipse([x - r, y - r, x + r, y + r], fill=CREME)
    _torte(d, 800, 1090, 0.62 * hopp, str(alter[i]), t)
    E.pop(d, B / 2, 460, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=CORAL, kontur=CREME)
    E.pop(d, B / 2, 1500, p.get("zeile", ""), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.55), fill=CREME)
    return img


def _tempo(alter: float, knicke) -> float:
    """Tempo in Prozent des Bestwerts; `knicke` [[ab Alter, Verlust % je Jahr], …]."""
    wert, vor = 100.0, None
    for i, (ab, rate) in enumerate(knicke):
        bis = knicke[i + 1][0] if i + 1 < len(knicke) else 200
        if alter > ab:
            wert -= (min(alter, bis) - ab) * rate
    return wert


def sz_alterskurve(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Tempo über dem Alter (schematisch): Die Linie wächst von `von` bis `bis` Jahre, der Läufer
    läuft an der Spitze. `zone` [ab, bis, Text, Farbe] hebt einen Abschnitt hervor,
    `knicke` [[ab, % je Jahr], …] beschreibt den Verlauf."""
    p = p or {}
    img = E.nacht().copy()
    d = ImageDraw.Draw(img)
    knicke = p.get("knicke", [[35, 0.7], [60, 1.6]])
    a0, a1 = 20, 80
    x0, x1, yb, yo = 170, 980, 1290, 640

    def X(a):
        return x0 + (x1 - x0) * (a - a0) / (a1 - a0)

    def Y(w):                                                          # 100 % oben, 40 % unten
        return yo + 130 + (yb - yo - 130) * (100 - w) / 60
    E.pop(d, B / 2, 450, p.get("oben", ""), p.get("oben_g", 88), t - 0.05, fill=CREME, kontur=None)
    zone = p.get("zone")
    if zone:
        farbe = {"gruen": GRUEN, "coral": CORAL, "blau": SOFT_BLUE, "gelb": GELB}.get(zone[3] if len(zone) > 3 else "gruen", GRUEN)
        tz = t - p.get("zone_bei", 0.2)
        if tz > 0:
            k = E.weich(tz / 0.4)
            eb = Image.new("RGBA", img.size, (0, 0, 0, 0))
            ImageDraw.Draw(eb).rounded_rectangle([X(zone[0]), yo - 40, X(zone[1]), yb], radius=20, fill=farbe + (int(70 * k),))
            img.alpha_composite(eb)
            d = ImageDraw.Draw(img)
            halb = E.schrift(60).getlength(zone[2]) / 2 + 50
            _pille(d, min(max((X(zone[0]) + X(zone[1])) / 2, halb + 20), B - halb - 20), yo - 86, zone[2], 60, tz, rand=farbe)
    # Achsen
    d.line([(x0, yo - 30), (x0, yb), (x1 + 20, yb)], fill=CREME, width=8, joint="curve")
    for a in range(a0, a1 + 1, 10):
        d.line([(X(a), yb), (X(a), yb + 18)], fill=CREME, width=6)
        _mitte_text(d, X(a), yb + 56, str(a), 48, fill=SOFT_BLUE)
        for y in range(int(yo), int(yb), 36):
            d.line([(X(a), y), (X(a), y + 12)], fill=(24, 74, 104), width=3)
    _mitte_text(d, (x0 + x1) / 2, yb + 124, "ALTER IN JAHREN", 44, fill=CREME)
    _mitte_text(d, 84, yo + 60, "SCHNELL", 36, fill=SOFT_BLUE)
    _mitte_text(d, 84, yb - 40, "LANGSAM", 36, fill=SOFT_BLUE)
    d.line([(84, yo + 100), (84, yb - 80)], fill=(40, 100, 134), width=5)
    d.polygon([(70, yo + 110), (98, yo + 110), (84, yo + 84)], fill=(40, 100, 134))
    # nicht `von`/`bis`: so heißen die Szenenzeiten, die der Renderer einträgt
    von, bis = float(p.get("alter_von", a0)), float(p.get("alter_bis", a1))
    k = E.weich((t - p.get("start_bei", 0.3)) / max(0.8, p.get("lauf_dauer", dauer * 0.55)))
    stand = von + (bis - von) * k
    alt = [(X(a / 2), Y(_tempo(a / 2, knicke))) for a in range(a0 * 2, int(von * 2) + 1)]
    neu = [(X(a / 2), Y(_tempo(a / 2, knicke))) for a in range(int(von * 2), int(stand * 2) + 1)]
    neu.append((X(stand), Y(_tempo(stand, knicke))))
    lfarbe = {"gruen": GRUEN, "coral": CORAL, "blau": SOFT_BLUE, "gelb": GELB}.get(p.get("linie", "coral"), CORAL)
    if len(alt) > 1:
        d.line(alt, fill=MIDNIGHT, width=22, joint="curve")
        d.line(alt, fill=SOFT_BLUE, width=12, joint="curve")
    if len(neu) > 1:
        d.line(neu, fill=MIDNIGHT, width=24, joint="curve")
        d.line(neu, fill=lfarbe, width=14, joint="curve")
    sx, sy = neu[-1]
    f = E.laeufer(int(t * 26) % E.PHASEN, 170, "laecheln")
    img.alpha_composite(f, (int(sx - f.width / 2), int(sy - f.height + 12)))
    d = ImageDraw.Draw(img)
    _pille(d, min(max(sx, 160), B - 160), sy + 70, f"{int(round(stand))} J.", 46, t - 0.3, rand=lfarbe)
    for m in p.get("marken", []):                                      # [Alter, Text, Einsatz s]
        tm = t - (m[2] if len(m) > 2 else dauer * 0.6)
        if tm > 0:
            _pille(d, min(max(X(m[0]), 250), B - 250), Y(_tempo(m[0], knicke)) - 250, m[1], 60, tm, rand=GELB)
    E.pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 76), t - p.get("zeile_bei", dauer * 0.6), fill=GRUEN if p.get("zeile_farbe") != "coral" else CORAL, kontur=None)
    return img


# --- Titelbild-Dekos ------------------------------------------------------------

def _deko_teller(img, c, lage):
    d = ImageDraw.Draw(img)
    _teller(d, B / 2 + c.get("teller_dx", 250), lage["unten"] - 70, c.get("teller_k", 0.95))


def _deko_dixi(img, c, lage):
    d = ImageDraw.Draw(img)
    _dixi(d, B / 2 + c.get("dixi_dx", 270), lage["unten"], c.get("dixi_k", 0.9), besetzt=True)


def _deko_torte(img, c, lage):
    d = ImageDraw.Draw(img)
    _torte(d, B / 2 + c.get("torte_dx", 250), lage["unten"] - 20, c.get("torte_k", 0.8), str(c.get("torte_zahl", "")), 0.3)


SZENEN = {"kalenderblatt": sz_kalenderblatt, "einbruch": sz_einbruch, "teller": sz_teller, "lacphe": sz_lacphe,
          "maeuse": sz_maeuse, "dixi": sz_dixi, "blut": sz_blut, "torte": sz_torte, "alterskurve": sz_alterskurve}
DEKOS = {"teller": _deko_teller, "dixi": _deko_dixi, "torte": _deko_torte}
