#!/usr/bin/env python3
"""Erklär-Reel „Zahl als Bild“ (seit 22.11.2026, vom Nutzer gewünscht).

Eine Frage als Hook, raten lassen, die Entwarnung, die echte Antwort als
Bild, etwas zum Mitnehmen, Schluss mit Frage – gezeichnet in flachen
Flächen mit unserem Maskottchen, Untertitel Wort für Wort. Die Bilder
entstehen hier (Pillow → ffmpeg), nichts davon kommt aus einem KI-Video:
Zahlen und Schrift müssen exakt sein, und die Figur soll in jeder Szene
dieselbe bleiben. Nur die Sprecherstimme kommt von Runway (`--stimme`).

Die Vorlage ist `marketing/instagram/erklaer/<thema>.json`:

    {"seed": 5, "szenen": [{"bild": "hook", "text": "…"}, …]}

`bild` wählt die Zeichenroutine (`SZENEN`), `text` ist der Sprechertext
und zugleich der Untertitel. Ohne Stimme wird die Dauer je Szene aus der
Textlänge geschätzt; mit `--stimme` und `"zeiten": [[von, bis], …]` in der
Vorlage (Sprechpausen aus `ffmpeg … silencedetect`) liegt sie genau.

    python3 scripts/insta_erklaer.py marketing/instagram/erklaer/schwelle.json --aus reel.mp4
"""
from __future__ import annotations

import argparse
import json
import math
import random
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import insta_maskottchen as M  # noqa: E402
import insta_musik  # noqa: E402
from insta_video import kondensiert, text_schrift  # noqa: E402

B, H, FPS = 1080, 1920, 30
MIDNIGHT, SOFT_BLUE, CORAL, WEISS = M.MIDNIGHT, M.SOFT_BLUE, M.CORAL, M.WEISS
CREME = (255, 249, 238)
NACHT_HELL = (0, 58, 88)
HIMMEL = (196, 230, 242)
HUEGEL_1, HUEGEL_2 = (132, 190, 208), (88, 156, 180)
STRASSE = (20, 58, 82)
GRUEN = (70, 170, 130)
GELB = (250, 196, 84)
HAUT_E, HAUT_SCHATTEN, HAAR_E = (240, 200, 166), (222, 176, 140), (64, 44, 34)
ZEICHEN_JE_S = 16.5     # geschätztes Sprechtempo ohne Stimme
PAUSE_S = 0.35
# Untertitel einen Hauch vor dem Ton (30.11.2026, vom Nutzer: „Der Untertitel hinkt hinterher“):
# das Auge liest das Wort, bevor das Ohr es fertig gehört hat
UNTERTITEL_VORLAUF = 0.2


# --- Helfer ---------------------------------------------------------------

def weich(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def federn(t: float) -> float:
    """0 → 1 mit kleinem Überschwinger (für alles, was „aufpoppt“)."""
    t = max(0.0, min(1.0, t))
    return 1 - math.cos(t * math.pi * 1.5) * (1 - t) ** 2 if t < 1 else 1.0


def schrift(g: float, fett: bool = True):
    return kondensiert(max(8, int(round(g / 4) * 4)), fett)


def text(d: ImageDraw.ImageDraw, x: float, y: float, s: str, g: float, fill=WEISS, kontur=MIDNIGHT,
         rand: int = 8) -> None:
    d.text((x, y), s, font=schrift(g), fill=fill, anchor="mm",
           stroke_width=rand if kontur else 0, stroke_fill=kontur)


def pop(d, x, y, s, g, t, **kw) -> None:
    """Text, der ab t = 0 aufpoppt (t in Sekunden seit seinem Einsatz)."""
    if t > 0:
        text(d, x, y, s, g * federn(t / 0.35), **kw)


def aufkleben(bild: Image.Image, teil: Image.Image, mx: float, unten: float) -> None:
    bild.alpha_composite(teil, (int(mx - teil.width / 2), int(unten - teil.height)))


def hinstellen(bild: Image.Image, teil: Image.Image, mx: float, boden: float = 1404) -> None:
    """Stellt die Figur wirklich auf den Boden: Der weiche Rand unter den Schuhen zählt nicht mit,
    darunter liegt ein Schatten auf der Straße."""
    kasten = teil.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox() or (0, 0, teil.width, teil.height)
    cx = mx - teil.width / 2 + (kasten[0] + kasten[2]) / 2
    br = (kasten[2] - kasten[0]) * 0.56
    schatten = Image.new("RGBA", bild.size, (0, 0, 0, 0))
    ImageDraw.Draw(schatten).ellipse([cx - br, boden - 16, cx + br, boden + 22], fill=(0, 20, 34, 150))
    bild.alpha_composite(schatten)
    bild.alpha_composite(teil, (int(mx - teil.width / 2), int(boden - kasten[3])))


def blase(d, x, y, s, g, t, spitze_x: float | None = None) -> None:
    """Sprechblase (Creme, Midnight-Kontur), poppt ab t = 0 auf."""
    if t <= 0:
        return
    k = federn(t / 0.3)
    f = schrift(g * k)
    w, h = f.getlength(s) / 2 + 46 * k, (g * 0.62 + 30) * k
    d.rounded_rectangle([x - w - 7, y - h - 7, x + w + 7, y + h + 7], radius=h + 7, fill=MIDNIGHT)
    if spitze_x is not None:
        d.polygon([(x - 30 * k, y + h - 4), (x + 22 * k, y + h - 4), (spitze_x, y + h + 62 * k)], fill=MIDNIGHT)
        d.polygon([(x - 18 * k, y + h - 8), (x + 12 * k, y + h - 8), (spitze_x, y + h + 44 * k)], fill=CREME)
    d.rounded_rectangle([x - w, y - h, x + w, y + h], radius=h, fill=CREME)
    d.text((x, y), s, font=f, fill=MIDNIGHT, anchor="mm")


# --- Die Figur von der Seite (läuft) -----------------------------------------

PHASEN = 20


def _glied(d, pts, w, fill, k, kontur=True):
    pts = [(x * k, y * k) for x, y in pts]
    for farbe, extra in (((MIDNIGHT, 5 * k),) if kontur else ()) + ((fill, 0),):
        b = w * k + 2 * extra
        if len(pts) > 1:
            d.line(pts, fill=farbe, width=int(round(b)), joint="curve")
        for x, y in pts:
            d.ellipse([x - b / 2, y - b / 2, x + b / 2, y + b / 2], fill=farbe)


@lru_cache(maxsize=None)
def laeufer(phase_i: int, hoehe: int = 560, mund: str = "laecheln") -> Image.Image:
    """Unser Maskottchen im Laufschritt, Blick nach rechts (RGBA).

    `mund`: "laecheln" (lockerer Lauf), "angestrengt" (schnell – Brauen
    gerade, Mund leicht offen, kein böser Blick) oder "o" (fliegt vom Band).
    Kurze Haare nur oben am Kopf (bis zum Ohr, nicht in den Nacken – sonst
    liest man einen Bob), Oberkörper schlank und leicht nach vorn geneigt.
    """
    ss = 3
    k = hoehe / 300 * ss
    img = Image.new("RGBA", (int(300 * k), int(300 * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    p = 2 * math.pi * phase_i / PHASEN
    bob = 5 * math.cos(2 * p)
    hufte, schulter, kopf = (140, 170 + bob), (158, 100 + bob), (170, 60 + bob)

    def bein(q, hinten):
        a = 0.85 * math.sin(q)
        b = a - (0.2 + 1.2 * max(0.0, math.cos(q)))
        knie = (hufte[0] + 55 * math.sin(a), hufte[1] + 55 * math.cos(a))
        fuss = (knie[0] + 58 * math.sin(b), knie[1] + 58 * math.cos(b))
        haut = M.HAUT_SCHATTEN if hinten else M.HAUT
        _glied(d, [hufte, knie, fuss], 19, haut, k)
        spitze = (fuss[0] + 20 * math.cos(b), fuss[1] - 20 * math.sin(b))
        _glied(d, [fuss, spitze], 17, WEISS, k)
        _glied(d, [fuss, spitze], 4, CORAL, k, kontur=False)
        _glied(d, [hufte, (hufte[0] + 20 * math.sin(a), hufte[1] + 20 * math.cos(a))], 22, M.HOSE, k)

    def arm(q, hinten):
        ua = -0.9 * math.sin(q)
        fa = ua + 1.5
        e = (schulter[0] + 34 * math.sin(ua), schulter[1] + 34 * math.cos(ua))
        h = (e[0] + 30 * math.sin(fa), e[1] + 30 * math.cos(fa))
        _glied(d, [schulter, e, h], 16, M.HAUT_SCHATTEN if hinten else M.HAUT, k)
        _glied(d, [schulter, (schulter[0] + 12 * math.sin(ua), schulter[1] + 12 * math.cos(ua))], 21,
               M.SHIRT, k)

    arm(p, True)
    bein(p + math.pi, True)
    rumpf_unten = (hufte[0] + 2, hufte[1] - 12)
    _glied(d, [schulter, rumpf_unten], 40, M.SHIRT, k)
    # Seitenstreifen vorn an der Flanke (nicht am Rücken)
    _glied(d, [(schulter[0] + 7, schulter[1] + 12), (rumpf_unten[0] + 9, rumpf_unten[1] - 6)], 5, SOFT_BLUE, k,
           kontur=False)
    _glied(d, [(hufte[0] + 4, hufte[1] - 4), (hufte[0] + 3, hufte[1] + 5)], 34, M.HOSE, k)
    bein(p, False)
    kx, ky, r, o = kopf[0] * k, kopf[1] * k, 30 * k, 5 * k
    d.ellipse([kx - r - o, ky - r - o, kx + r + o, ky + r + o], fill=MIDNIGHT)
    d.ellipse([kx - r, ky - r, kx + r, ky + r], fill=M.HAUT)
    # kurze Haare: auf den Kopf beschnitten, runder Ansatz über der Stirn,
    # hinten nur bis Ohrhöhe – kein Dutt, kein Bob
    maske = Image.new("L", img.size, 0)
    ImageDraw.Draw(maske).ellipse([kx - r, ky - r, kx + r, ky + r], fill=255)
    haar = Image.new("L", img.size, 0)
    hd = ImageDraw.Draw(haar)
    hd.ellipse([kx - r * 1.25, ky - r * 1.35, kx + r * 0.95, ky - r * 0.05], fill=255)
    hd.ellipse([kx - r * 1.15, ky - r * 0.6, kx - r * 0.25, ky + r * 0.25], fill=255)
    from PIL import ImageChops
    img.paste(Image.new("RGBA", img.size, M.HAAR + (255,)), (0, 0), ImageChops.multiply(maske, haar))
    # Ohr
    d.ellipse([kx - 8 * k, ky - 3 * k, kx + 2 * k, ky + 9 * k], fill=M.HAUT_SCHATTEN)
    d.ellipse([kx + 11 * k, ky - 4 * k, kx + 18 * k, ky + 5 * k], fill=MIDNIGHT)
    w = int(3.5 * k)
    if mund == "laecheln":
        d.line([(kx + 7 * k, ky - 12 * k), (kx + 20 * k, ky - 13 * k)], fill=MIDNIGHT, width=w)
        d.arc([kx + 9 * k, ky + 4 * k, kx + 27 * k, ky + 20 * k], 10, 120, fill=MIDNIGHT, width=w)
    elif mund == "angestrengt":
        d.line([(kx + 7 * k, ky - 11 * k), (kx + 21 * k, ky - 13 * k)], fill=MIDNIGHT, width=w)
        d.ellipse([kx + 15 * k, ky + 10 * k, kx + 24 * k, ky + 18 * k], fill=MIDNIGHT)
        # ein Schweißtropfen hinten an der Stirn
        tx, ty = kx + 38 * k, ky - 18 * k
        d.polygon([(tx, ty - 10 * k), (tx - 5 * k, ty), (tx + 5 * k, ty)], fill=SOFT_BLUE)
        d.ellipse([tx - 5 * k, ty - 4 * k, tx + 5 * k, ty + 6 * k], fill=SOFT_BLUE)
    else:
        d.line([(kx + 7 * k, ky - 14 * k), (kx + 20 * k, ky - 16 * k)], fill=MIDNIGHT, width=w)
        d.ellipse([kx + 12 * k, ky + 8 * k, kx + 24 * k, ky + 21 * k], fill=MIDNIGHT)
    arm(p + math.pi, False)
    return img.resize((img.width // ss, img.height // ss), Image.LANCZOS)


def lauf(t: float, tempo: float = 1.6, **kw) -> Image.Image:
    """Laufschritt im Takt; locker (tempo <= 1.6) mit Lächeln, schneller angestrengt."""
    kw.setdefault("mund", "laecheln" if tempo <= 1.6 else "angestrengt")
    return laeufer(int(t * tempo * PHASEN) % PHASEN, **kw)


# --- Hintergründe -----------------------------------------------------------

@lru_cache(maxsize=None)
def nacht() -> Image.Image:
    img = Image.new("RGBA", (B, H), MIDNIGHT + (255,))
    ImageDraw.Draw(img).ellipse([B / 2 - 520, 980 - 520, B / 2 + 520, 980 + 520], fill=NACHT_HELL)
    return img


def tag(t: float, tempo: float = 1.0) -> Image.Image:
    img = Image.new("RGBA", (B, H), HIMMEL + (255,))
    d = ImageDraw.Draw(img)
    for i, (x0, y0, r) in enumerate(((180, 300, 150), (760, 190, 190), (1300, 380, 130))):
        x = (x0 - t * 22 * tempo) % 1500 - 200
        for dx, dr in ((0, 0), (r * 0.7, -30), (-r * 0.7, -40)):
            d.ellipse([x + dx - r - dr, y0 - (r + dr) * 0.55, x + dx + r + dr, y0 + (r + dr) * 0.55], fill=CREME)
    for farbe, basis, hoehe_, breite, speed in ((HUEGEL_1, 1250, 420, 900, 40), (HUEGEL_2, 1330, 300, 640, 90)):
        for i in range(-1, 4):
            x = i * breite * 0.8 - (t * speed * tempo) % (breite * 0.8)
            d.polygon([(x, basis), (x + breite / 2, basis - hoehe_), (x + breite, basis)], fill=farbe)
        d.rectangle([0, basis, B, H], fill=farbe)
    d.rectangle([0, 1380, B, H], fill=STRASSE)
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    for i in range(-1, 6):
        x = i * 300 - (t * 620 * tempo) % 300
        d.rounded_rectangle([x, 1590, x + 150, 1606], radius=8, fill=CREME)
    return img


def _sonne(d, sx, sy, sr, t, strahlen=12):
    """Sonne mit drehenden, abwechselnd langen und kurzen Strahlen."""
    for k in range(strahlen * 2):
        a_ = k * math.pi / strahlen + t * 0.5
        lang = sr * (0.75 if k % 2 == 0 else 0.4)
        d.line([(sx + (sr + 16) * math.cos(a_), sy + (sr + 16) * math.sin(a_)),
                (sx + (sr + 16 + lang) * math.cos(a_), sy + (sr + 16 + lang) * math.sin(a_))], fill=GELB, width=max(6, int(sr * 0.16)))
    d.ellipse([sx - sr - 8, sy - sr - 8, sx + sr + 8, sy + sr + 8], fill=MIDNIGHT)
    d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=GELB)
    d.ellipse([sx - sr * 0.62, sy - sr * 0.66, sx + sr * 0.2, sy + sr * 0.1], fill=(255, 220, 130))


def sommertag(t: float, tempo: float = 1.0) -> Image.Image:
    """Der Tag-Hintergrund als heißer Sommertag: große Sonne, Bäume und Laternen am Straßenrand,
    Grasbüschel, Vögel, flirrende Luft über dem Asphalt."""
    img = tag(t, tempo)
    d = ImageDraw.Draw(img)
    schein = Image.new("RGBA", (B, H), (0, 0, 0, 0))
    ds = ImageDraw.Draw(schein)
    for r, a in ((330, 26), (250, 34), (180, 44)):
        ds.ellipse([860 - r, 760 - r, 860 + r, 760 + r], fill=(255, 226, 130, a))
    img.alpha_composite(schein)
    d = ImageDraw.Draw(img)
    _sonne(d, 860, 760, 96 + 4 * math.sin(t * 3), t)
    for k in range(3):                                       # Vögel
        x = (300 + k * 170 + t * 60 * tempo * 4) % (B + 200) - 100
        y = 700 + k * 46 + 10 * math.sin(t * 3 + k)
        fl = 12 * math.sin(t * 9 + k * 2)
        d.line([(x - 24, y - fl), (x, y), (x + 24, y - fl)], fill=MIDNIGHT, width=6, joint="curve")
    for i in range(-1, 4):                                   # Bäume am Straßenrand
        x = i * 520 + 180 - (t * 300 * tempo) % 520
        d.rounded_rectangle([x - 14, 1200, x + 14, 1384], radius=8, fill=(92, 66, 50), outline=MIDNIGHT, width=5)
        for (dx, dy, r) in ((0, -150, 92), (-62, -84, 70), (62, -90, 74), (0, -60, 80)):
            d.ellipse([x + dx - r - 5, 1200 + dy - r - 5, x + dx + r + 5, 1200 + dy + r + 5], fill=MIDNIGHT)
        for (dx, dy, r, f) in ((0, -150, 92, (70, 150, 120)), (-62, -84, 70, (58, 136, 108)), (62, -90, 74, (58, 136, 108)), (0, -60, 80, (70, 150, 120))):
            d.ellipse([x + dx - r, 1200 + dy - r, x + dx + r, 1200 + dy + r], fill=f)
        d.arc([x - 50, 1010, x + 20, 1080], 190, 280, fill=(120, 190, 150), width=8)
    for i in range(-1, 12):                                  # Grasbüschel an der Bordsteinkante
        x = i * 110 - (t * 620 * tempo) % 110
        for dx, hh in ((-10, 20), (0, 32), (10, 22)):
            d.line([(x + dx, 1382), (x + dx * 1.6, 1382 - hh)], fill=(58, 136, 108), width=6)
    for k in range(5):                                       # Hitzeflimmern
        y = 1440 + k * 26
        pts = [(x, y + 5 * math.sin(x / 60 + t * 6 + k)) for x in range(0, B + 40, 40)]
        d.line(pts, fill=(40, 84, 110), width=4)
    return img


def _funkeln(d, x, y, r, t):
    """Lichtblitz (vierzackiger Stern), pulsiert."""
    k = 0.55 + 0.45 * abs(math.sin(t * 4))
    r *= k
    d.polygon([(x, y - r), (x + r * 0.22, y - r * 0.22), (x + r, y), (x + r * 0.22, y + r * 0.22),
               (x, y + r), (x - r * 0.22, y + r * 0.22), (x - r, y), (x - r * 0.22, y - r * 0.22)], fill=WEISS)


def _kopf_klein(d, cx, cy, r, laune: str, t: float = 0.0):
    """Kleiner Kopf von vorn (Stil der Figur) mit Laune: laecheln, normal, stirn."""
    d.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], fill=MIDNIGHT)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=HAUT_E)
    d.chord([cx - r - 2, cy - r - 4, cx + r + 2, cy + r * 0.5], 190, 350, fill=HAAR_E)
    for sx in (-1, 1):
        d.ellipse([cx + sx * r - 12, cy - 8, cx + sx * r + 12, cy + 20], fill=HAUT_E, outline=MIDNIGHT, width=5)
        ax, ay = cx + sx * r * 0.36, cy + r * 0.06
        if laune == "stirn":
            d.line([(ax - 11, ay - 4), (ax, ay + 4), (ax + 11, ay - 4)], fill=MIDNIGHT, width=6, joint="curve")
            d.line([(ax - sx * 14, ay - 24), (ax + sx * 12, ay - 14)], fill=HAAR_E, width=7)
        else:
            d.ellipse([ax - 7, ay - 9, ax + 7, ay + 9], fill=MIDNIGHT)
            d.ellipse([ax - 1, ay - 7, ax + 4, ay - 2], fill=WEISS)
            d.line([(ax - 12, ay - 22), (ax + 12, ay - 22 - (4 if laune == "laecheln" else 0))], fill=HAAR_E, width=6)
    my = cy + r * 0.5
    if laune == "laecheln":
        d.chord([cx - 24, my - 22, cx + 24, my + 16], 10, 170, fill=MIDNIGHT)
        d.chord([cx - 14, my + 2, cx + 14, my + 14], 10, 170, fill=CORAL)
        for sx in (-1, 1):
            d.ellipse([cx + sx * r * 0.62 - 12, my - 16, cx + sx * r * 0.62 + 12, my - 2], fill=(246, 172, 156))
    elif laune == "normal":
        d.line([(cx - 18, my), (cx + 18, my)], fill=MIDNIGHT, width=7)
    else:
        d.arc([cx - 22, my - 6, cx + 22, my + 26], 200, 340, fill=MIDNIGHT, width=7)
        for k in range(2):
            d.line([(cx - 16, cy - r * 0.52 - k * 11), (cx, cy - r * 0.46 - k * 11), (cx + 16, cy - r * 0.52 - k * 11)], fill=HAUT_SCHATTEN, width=4, joint="curve")
        tr = (t * 60) % 40                                   # Schweißtropfen
        d.ellipse([cx + r * 0.78, cy - r * 0.3 + tr, cx + r * 0.78 + 14, cy - r * 0.3 + tr + 20], fill=SOFT_BLUE, outline=MIDNIGHT, width=3)


# --- Szenen: f(bild, t, dauer) ----------------------------------------------

def sz_hook(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = tag(t)
    d = ImageDraw.Draw(img)
    aufkleben(img, lauf(t, hoehe=640), B / 2 - 40, 1404)
    # Tacho mit Fragezeichen
    mx, my, r = B / 2, 720, 240
    d.pieslice([mx - r - 12, my - r - 12, mx + r + 12, my + r + 12], 180, 360, fill=MIDNIGHT)
    d.pieslice([mx - r, my - r, mx + r, my + r], 180, 360, fill=CREME)
    d.pieslice([mx - r, my - r, mx + r, my + r], 300, 360, fill=CORAL)
    d.pieslice([mx - r + 70, my - r + 70, mx + r - 70, my + r - 70], 180, 360, fill=MIDNIGHT)
    w = math.radians(200 + 140 * (0.5 + 0.5 * math.sin(t * 2.3)) * weich(t / 0.8))
    d.line([(mx, my), (mx + (r - 30) * math.cos(w), my + (r - 30) * math.sin(w))], fill=CORAL, width=18)
    d.ellipse([mx - 30, my - 30, mx + 30, my + 30], fill=CREME, outline=MIDNIGHT, width=8)
    pop(d, mx, my - 95, "?", 150, t - dauer * 0.5, fill=CREME, kontur=None)
    pop(d, B / 2, 1490, p.get("zeile", "DEINE SCHWELLE?"), p.get("g", 120), t - dauer * 0.55, fill=CORAL)
    return img


def laufband(d: ImageDraw.ImageDraw, t: float, tempo: float, anzeige: str) -> None:
    d.rounded_rectangle([150, 1396, 860, 1476], radius=40, fill=(10, 30, 46))
    d.rounded_rectangle([170, 1404, 840, 1452], radius=24, fill=(48, 74, 96))
    for i in range(10):
        x = 190 + (i * 66 - t * 420 * tempo) % 640
        d.rectangle([x, 1404, x + 16, 1418], fill=(10, 30, 46))
    d.rounded_rectangle([812, 1010, 838, 1410], radius=10, fill=(48, 74, 96))
    d.rounded_rectangle([730, 960, 930, 1024], radius=14, fill=(48, 74, 96))
    d.rounded_rectangle([760, 870, 930, 980], radius=18, fill=(10, 30, 46), outline=(48, 74, 96), width=10)
    d.text((845, 925), anzeige, font=schrift(64), fill=GRUEN, anchor="mm")
    for i in range(7):
        d.rectangle([i * 170, 1476, i * 170 + 85, H], fill=(0, 50, 76))


def sz_raten(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    stufe = min(2, int(t / (dauer / 3)))
    lt = t - stufe * dauer / 3
    tempo = (1.4, 2.0, 3.0)[stufe]
    abflug = t - dauer * 0.86
    anz = p.get("anzeigen", ["12", "16", "25"])
    laufband(d, t, tempo, anz[stufe] if abflug < 0 else anz[2])
    w3 = p.get("worte", ["VOLLGAS?", "5-KM-TEMPO?", "PULS 180?!"])
    wort, farbe, g = ((w3[0], CREME, 170), (w3[1], CREME, 150), (w3[2], CORAL, 190))[stufe]
    g = min(g, 1700 / max(1, len(wort)) + 20)
    pop(d, B / 2, 620, wort, g, lt, fill=farbe, kontur=None)
    if abflug < 0:
        aufkleben(img, lauf(t, tempo), 470 - 90 * stufe, 1420)
    else:
        f = lauf(t, 3.0, mund="o").rotate(60 + abflug * 520, resample=Image.BICUBIC, expand=True)
        x, y = 290 - abflug * 1500, 1280 - abflug * 700 + abflug * abflug * 2600
        img.alpha_composite(f, (int(x - f.width / 2), int(y - f.height / 2)))
        for i in range(5):
            w = i * 1.3 + abflug * 4
            rr = 44 + 30 * abflug + 8 * math.sin(i)
            cx, cy = 200 + 52 * math.cos(w), 1400 + 34 * math.sin(w)
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=CREME)
    return img


def sz_entwarnung(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = tag(t * 0.25)
    d = ImageDraw.Draw(img)
    atem = 1 + 0.015 * math.sin(t * 3.2)
    f = M.figur(p.get("pose", "daumen"), int(840 * atem))
    aufkleben(img, f, B / 2 - 60, 1410)
    blase(d, 770, 560, p.get("blase", "PUH!"), p.get("blase_g", 130), t - 0.25, spitze_x=650)
    pop(d, B / 2, 1490, p.get("zeile", "VIEL ENTSPANNTER"), p.get("g", 118), t - dauer * 0.45, fill=CREME)
    return img


def sz_stunde(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    mx, my, r = B / 2, 880, 320
    k = federn(t / 0.4)
    r = max(130.0, r * k)
    d.rounded_rectangle([mx - 44, my - r - 92, mx + 44, my - r + 10], radius=16, fill=CORAL, outline=MIDNIGHT, width=10)
    d.ellipse([mx - r - 26, my - r - 26, mx + r + 26, my + r + 26], fill=MIDNIGHT)
    d.ellipse([mx - r - 12, my - r - 12, mx + r + 12, my + r + 12], fill=CORAL)
    d.ellipse([mx - r + 22, my - r + 22, mx + r - 22, my + r - 22], fill=CREME)
    for i in range(12):
        w = math.radians(i * 30)
        d.line([(mx + (r - 50) * math.sin(w), my - (r - 50) * math.cos(w)),
                (mx + (r - 82) * math.sin(w), my - (r - 82) * math.cos(w))], fill=MIDNIGHT, width=10)
    anteil = weich((t - 0.4) / (dauer * 0.6))
    d.pieslice([mx - r + 90, my - r + 90, mx + r - 90, my + r - 90], -90, -90 + 360 * anteil, fill=SOFT_BLUE)
    w = math.radians(360 * anteil)
    d.line([(mx, my), (mx + (r - 110) * math.sin(w), my - (r - 110) * math.cos(w))], fill=CORAL, width=16)
    minuten = int(round(60 * anteil))
    d.rounded_rectangle([mx - 190, my - 70, mx + 190, my + 70], radius=24, fill=MIDNIGHT)
    d.text((mx, my), f"{minuten:02d}:00", font=schrift(124), fill=GRUEN, anchor="mm")
    pop(d, B / 2, 1350, "CA. 60 MINUTEN", 150, t - dauer * 0.5, fill=CORAL)
    pop(d, B / 2, 1470, "SO LANGE HÄLTST DU ES DURCH", 62, t - dauer * 0.6, fill=CREME, kontur=None)
    return img


def sz_fass(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    ueber = weich((t - dauer * 0.58) / 0.6)                 # 0 = an der Schwelle, 1 = darüber
    x0, x1, oben, unten = 320, 760, 620, 1280
    stand = 0.48 + 0.02 * math.sin(t * 3) + 0.52 * weich((t - dauer * 0.58) / (dauer * 0.22))
    y = unten - (unten - oben) * min(1.0, stand)
    zu = 26 + 46 * ueber
    # Zulauf
    d.rounded_rectangle([120, 420, 470, 500], radius=24, fill=(48, 74, 96), outline=MIDNIGHT, width=8)
    d.rectangle([430 - zu / 2, 500, 430 + zu / 2, max(500, y)], fill=CORAL)
    # Fass
    d.rounded_rectangle([x0 - 14, oben - 14, x1 + 14, unten + 14], radius=44, fill=MIDNIGHT)
    d.rounded_rectangle([x0, oben, x1, unten], radius=32, fill=CREME)
    pts = [(x0 + 6, unten - 6), (x0 + 6, y)]
    for i in range(0, 21):
        px = x0 + 6 + (x1 - x0 - 12) * i / 20
        pts.append((px, y + 9 * math.sin(i * 0.9 + t * 5)))
    pts += [(x1 - 6, unten - 6)]
    d.polygon(pts, fill=CORAL)
    for yy in (oben + 150, unten - 150):
        d.rectangle([x0 - 14, yy - 9, x1 + 14, yy + 9], fill=MIDNIGHT)
    d.text(((x0 + x1) / 2, unten - 250), "LAKTAT", font=schrift(96), fill=CREME, anchor="mm",
           stroke_width=6, stroke_fill=MIDNIGHT)
    # Abfluss
    d.rounded_rectangle([x1 - 4, unten - 110, x1 + 150, unten - 50], radius=18, fill=(48, 74, 96),
                        outline=MIDNIGHT, width=8)
    d.rectangle([x1 + 104, unten - 50, x1 + 130, 1420], fill=CORAL)
    if stand >= 0.97:
        s = weich((t - dauer * 0.8) / 0.4)
        for xx in (x0 - 40, x1 + 14):
            d.rounded_rectangle([xx, oben - 10, xx + 26, oben - 10 + 700 * s], radius=13, fill=CORAL)
        d.rounded_rectangle([x0 - 40, oben - 34, x1 + 40, oben + 4], radius=19, fill=CORAL)
    d.ellipse([x1 + 20, 1400, x1 + 220, 1450], fill=CORAL)
    if ueber < 0.5:
        pop(d, B / 2, 1500, "ZULAUF = ABFLUSS", 104, t - 0.5, fill=GRUEN)
    else:
        pop(d, B / 2, 1500, "ZU SCHNELL: ES LÄUFT ÜBER", 88, t - dauer * 0.62, fill=CORAL)
    return img


def sz_test(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    k = federn(t / 0.4)
    x0, x1, y0, y1 = 130, 950, 520, 1500
    y1 = y0 + (y1 - y0) * k
    d.rounded_rectangle([x0 + 22, y0 + 26, x1 + 22, y1 + 26], radius=40, fill=(0, 22, 36))
    d.rounded_rectangle([x0, y0, x1, y1], radius=40, fill=CREME)
    d.rounded_rectangle([x0, y0, x1, y0 + 170], radius=40, fill=CORAL)
    d.rectangle([x0, y0 + 120, x1, y0 + 170], fill=CORAL)
    for i in range(6):
        cx = x0 + 90 + i * 128
        d.rounded_rectangle([cx - 11, y0 - 44, cx + 11, y0 + 36], radius=11, fill=CREME, outline=MIDNIGHT, width=6)
    titel = p.get("titel", "DEIN TEST")
    d.text(((x0 + x1) / 2, y0 + 96), titel, font=schrift(min(120, 1450 / len(titel))), fill=WEISS, anchor="mm")
    zeilen = p.get("zeilen", (("30", "MINUTEN"), ("1", "ALLEIN LAUFEN"), ("=", "GLEICHMÄSSIG")))
    for i, (z, wort) in enumerate(zeilen):
        tt = t - dauer * (0.12 + 0.17 * i)
        if tt <= 0 or k < 1:
            continue
        yy = y0 + 280 + i * 180
        if i % 2:
            d.rectangle([x0 + 16, yy - 86, x1 - 16, yy + 86], fill=(244, 234, 216))
        s = federn(tt / 0.3)
        d.ellipse([x0 + 60, yy - 62 * s, x0 + 60 + 124 * s, yy + 62 * s], fill=MIDNIGHT)
        d.text((x0 + 60 + 62 * s, yy), z, font=schrift(76 * s), fill=CREME, anchor="mm")
        d.text((x0 + 220, yy), wort, font=schrift(min(76, 1250 / max(1, len(wort)))), fill=MIDNIGHT, anchor="lm")
    tt = t - dauer * 0.66
    if tt > 0:
        s = federn(tt / 0.35)
        d.rounded_rectangle([B / 2 - 400 * s, 1385 - 74 * s, B / 2 + 400 * s, 1385 + 74 * s], radius=74, fill=GRUEN,
                            outline=MIDNIGHT, width=8)
        fz = p.get("fazit", "DEIN SCHNITT = SCHWELLE")
        d.text((B / 2, 1385), fz, font=schrift(min(76, 1800 / len(fz)) * s), fill=WEISS, anchor="mm")
    return img


def sz_gefuehl(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = tag(t * 0.25)
    d = ImageDraw.Draw(img)
    aufkleben(img, M.figur("winken", 800), B / 2 - 170, 1410)
    pop(d, B / 2, 520, "ANGENEHM HART", 150, t - dauer * 0.12, fill=CORAL)
    a = dauer * 0.42
    for i, (wort, x, y) in enumerate((("Ein", 700, 700), ("paar", 850, 840), ("Worte", 790, 990))):
        blase(d, x, y, wort, 84, t - a - i * 0.3, spitze_x=600 if i == 0 else None)
    tt = t - dauer * 0.74
    if tt > 0:
        blase(d, 880, 1150, "…", 84, tt)
        s = federn(tt / 0.3 - 0.6)
        if s > 0:
            d.line([(810, 1090), (810 + 140 * s, 1090 + 120 * s)], fill=CORAL, width=16)
            d.line([(950, 1090), (950 - 140 * s, 1090 + 120 * s)], fill=CORAL, width=16)
    return img


def sz_schluss(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    p = p or {}
    img = sommertag(t * 0.4) if p.get("grund") == "sommer" else tag(t * 0.4)
    d = ImageDraw.Draw(img)
    sprung = abs(math.sin(t * 5.2)) * 46
    if p.get("paar"):                                        # zwei Figuren nebeneinander, hüpfen im Wechsel
        for i, pose in enumerate(p["paar"][:2]):
            atem_ = 1 + 0.012 * math.sin(t * 3.2 + i * 1.6)
            hinstellen(img, M.figur(pose, int(640 * atem_)), B / 2 + (-230 if i == 0 else 230))
        d = ImageDraw.Draw(img)
        if p.get("paar_worte"):
            for i, w in enumerate(p["paar_worte"][:2]):
                x = B / 2 + (-230 if i == 0 else 230)
                bw = schrift(60).getlength(w) / 2 + 30
                d.rounded_rectangle([x - bw, 700, x + bw, 790], radius=45, fill=MIDNIGHT, outline=GRUEN if i == 0 else CORAL, width=6)
                d.text((x, 745), w, font=schrift(60), fill=CREME, anchor="mm")
    else:
        aufkleben(img, M.figur("jubeln", 650), B / 2, 1410 - sprung)
    rng = random.Random(7)
    for i in range(46):
        x = rng.uniform(40, B - 40)
        y = (rng.uniform(-400, 900) + t * rng.uniform(260, 520)) % 1500
        w = rng.uniform(0, 3.1) + t * 4
        farbe = (CORAL, CREME, GELB, GRUEN, MIDNIGHT)[i % 5]
        d.line([(x - 15 * math.cos(w), y - 15 * math.sin(w)), (x + 15 * math.cos(w), y + 15 * math.sin(w))],
               fill=farbe, width=11)
    pop(d, B / 2, 500, p.get("frage", "KENNST DU DEINE?"), p.get("g", 132), t - 0.2, fill=CORAL)
    blase(d, B / 2, 1490, p.get("blase", "4:45 /km – und du?"), p.get("blase_g", 88), t - dauer * 0.45)
    folgen_zeile(d, t - dauer * 0.25, p.get("folgen", FOLGEN_TEXT))
    return img


# Am Schluss jedes Erklär-Reels (25.11.2026, vom Nutzer nach 2.000 Aufrufen
# und 0 neuen Followern beim Zwiebel-Reel: „Folg uns für tägliche Tipps oder so“).
FOLGEN_TEXT = "FOLG UNS FÜR TÄGLICHES WISSEN"


def folgen_zeile(d: ImageDraw.ImageDraw, t: float, text: str) -> None:
    """Pille in Midnight Navy unter der Frage: Aufruf zum Folgen."""
    if not text or t <= 0:
        return
    k = federn(t / 0.35)
    f = schrift(62 * k)
    breite = d.textlength(text, font=f)
    x, y = B / 2, 640
    d.rounded_rectangle([x - breite / 2 - 34, y - 48 * k, x + breite / 2 + 34, y + 48 * k],
                        radius=int(48 * k), fill=MIDNIGHT, outline=CORAL, width=5)
    d.text((x, y), text, font=f, fill=CREME, anchor="mm")


# --- Allgemeine Szenen (Texte und Zahlen kommen aus der Vorlage) -------------

METALL_E = (176, 188, 202)


@lru_cache(maxsize=None)
def gym() -> Image.Image:
    """Kraftraum: Wand mit Streifen, Gummiboden, Hantelständer mit Scheiben."""
    img = Image.new("RGBA", (B, H), (210, 232, 240, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 760, B, 820], fill=SOFT_BLUE)
    d.rectangle([0, 1380, B, H], fill=(38, 52, 66))
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    for x in range(0, B, 180):
        d.line([(x, 1394), (x - 120, H)], fill=(52, 68, 84), width=6)
    # Kurzhanteln im Regal rechts
    d.rounded_rectangle([780, 1250, 1060, 1272], radius=8, fill=MIDNIGHT)
    for x in (800, 1040):
        d.rounded_rectangle([x - 10, 1262, x + 10, 1390], radius=6, fill=MIDNIGHT)
    for i, x in enumerate((830, 905, 980)):
        g = 26 + i * 6
        d.rounded_rectangle([x - 30, 1222, x + 30, 1234], radius=5, fill=METALL_E, outline=MIDNIGHT, width=4)
        for dx in (-30, 30):
            d.rounded_rectangle([x + dx - 11, 1228 - g, x + dx + 11, 1228 + g * 0.4], radius=6,
                                fill=CORAL if i != 1 else MIDNIGHT, outline=MIDNIGHT, width=4)
    # Wandscheiben links
    for i, (x, r) in enumerate(((120, 70), (260, 56))):
        d.ellipse([x - r, 560 - r, x + r, 560 + r], fill=MIDNIGHT)
        d.ellipse([x - r + 12, 560 - r + 12, x + r - 12, 560 + r - 12], fill=CORAL if i == 0 else SOFT_BLUE)
        d.ellipse([x - 12, 548, x + 12, 572], fill=MIDNIGHT)
    return img


@lru_cache(maxsize=None)
def bad() -> Image.Image:
    """Badezimmer: Fliesenwand, Boden – für die Waage am Morgen."""
    img = Image.new("RGBA", (B, H), (232, 242, 246, 255))
    d = ImageDraw.Draw(img)
    for y in range(0, 1380, 120):
        d.line([(0, y), (B, y)], fill=(200, 222, 232), width=5)
    for x in range(0, B, 120):
        d.line([(x, 0), (x, 1380)], fill=(200, 222, 232), width=5)
    d.rectangle([0, 1380, B, H], fill=(120, 160, 180))
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    for x in range(-60, B, 160):
        d.line([(x, 1394), (x - 80, H)], fill=(104, 144, 166), width=6)
    # runder Spiegel mit Glanz, daneben ein Handtuch am Haken
    d.ellipse([40, 440, 320, 800], fill=(214, 236, 244), outline=MIDNIGHT, width=10)
    d.line([(110, 540), (170, 480)], fill=CREME, width=14)
    d.line([(120, 600), (220, 500)], fill=CREME, width=8)
    d.ellipse([168, 880, 192, 904], fill=MIDNIGHT)
    d.rounded_rectangle([120, 896, 240, 1140], radius=16, fill=CORAL, outline=MIDNIGHT, width=6)
    for y in (1080, 1104):
        d.line([(124, y), (236, y)], fill=CREME, width=6)
    return img


def winter(t: float, tempo: float = 1.0) -> Image.Image:
    """Wintertag: blasser Himmel, verschneite Hügel, Schneefall, Straße mit Schnee am Rand."""
    img = tag(t, tempo)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, B, 1250], fill=(214, 230, 238))
    for farbe, basis, hoehe_, breite, speed in (((236, 244, 248), 1250, 420, 900, 40), ((250, 252, 253), 1330, 300, 640, 90)):
        for i in range(-1, 4):
            x = i * breite * 0.8 - (t * speed * tempo) % (breite * 0.8)
            d.polygon([(x, basis), (x + breite / 2, basis - hoehe_), (x + breite, basis)], fill=farbe,
                      outline=(176, 200, 214), width=4)
        d.rectangle([0, basis, B, 1380], fill=farbe)
    d.rectangle([0, 1366, B, 1384], fill=WEISS)
    rng = random.Random(11)
    for _ in range(90):
        x0, y0, r, v = rng.uniform(0, B), rng.uniform(0, 1500), rng.uniform(5, 13), rng.uniform(90, 200)
        x = (x0 - t * 60 * tempo + 18 * math.sin(t * 1.3 + y0)) % B
        y = (y0 + t * v) % 1500
        d.ellipse([x - r, y - r, x + r, y + r], fill=WEISS)
    return img


# Die Figur im Hook passt zum Thema: läuft (Standard), hebt die Langhantel,
# hält den Countdown-Kalender, steht auf der Waage, läuft durch den Schnee.
AKTIONEN = ("lauf", "boeden", "hantel", "kalender", "waage", "winter", "nudeln", "nacht")


def sz_frage(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook: die Figur tut, worum es geht; darüber ein großes Fragezeichen und die Frage."""
    p = p or {}
    aktion = p.get("aktion", "lauf")
    if aktion == "lauf":
        img = tag(t)
        aufkleben(img, lauf(t, hoehe=640), B / 2 - 40, 1404)
    elif aktion == "boeden":                     # der Boden unter dem Läufer wechselt
        img = tag(t)
        arten = p.get("boeden", ["asphalt", "trail", "sand", "schotter", "tartan"])
        sw, oben_, luft = 560, 1388, 40           # Boden im Schnitt: die Figur läuft auf der Oberfläche
        lauf_x = t * 620
        for i in range(int(lauf_x // sw), int((lauf_x + B) // sw) + 1):
            st = _belag_seite(arten[i % len(arten)], sw, H - oben_, luft)
            img.paste(st, (int(i * sw - lauf_x), oben_ - luft), st)
        aufkleben(img, lauf(t, hoehe=640), B / 2 - 40, 1404)
    elif aktion == "hantel":
        img = gym().copy()
        # eine Wiederholung je Sekunde, oben kurz halten
        w = 0.5 - 0.5 * math.cos(t * 2 * math.pi * 0.9)
        stufe = min(4, int(w * 5))
        aufkleben(img, M.figur(f"curl{stufe}", 760), B / 2 - 130, 1420)
    elif aktion == "kalender":
        img = tag(t * 0.25)
        von = int(p.get("tage", p.get("von", 14)))   # `tage`: der Renderer belegt `von` mit der Szenenzeit
        tag_ = max(1, von - int(t / max(0.2, dauer * 0.8) * (von - 1)))
        aufkleben(img, M.figur("kalender", 760, text=str(tag_)), B / 2 - 130, 1420)
    elif aktion == "winter":
        img = winter(t, 0.8)
        aufkleben(img, lauf(t, tempo=1.3, hoehe=640), B / 2 - 40, 1404)
        d0 = ImageDraw.Draw(img)
        for i in range(3):                       # Atemwolken vor dem Gesicht
            a = (t * 1.4 + i / 3) % 1
            r = 18 + 40 * a
            x, y = B / 2 + 150 + 120 * a, 880 - 40 * a
            d0.ellipse([x - r, y - r * 0.7, x + r, y + r * 0.7], fill=WEISS)
    elif aktion == "nudeln":                     # Nudelparty am Vorabend
        img = tag(t * 0.25)
        aufkleben(img, M.figur("nudeln", 760), B / 2 - 60, 1420 + int(4 * abs(math.sin(t * 6))))
    elif aktion == "nacht":                      # Schlaf: Nachthimmel, Mond, Sterne, Zzz
        img = nacht().copy()
        d0 = ImageDraw.Draw(img)
        rng = random.Random(9)
        for _ in range(40):
            x, y = rng.uniform(30, B - 30), rng.uniform(200, 1100)
            r0 = 3 + 3 * (0.5 + 0.5 * math.sin(t * 3 + x))
            d0.ellipse([x - r0, y - r0, x + r0, y + r0], fill=CREME)
        d0.ellipse([120, 260, 340, 480], fill=GELB)
        d0.ellipse([180, 230, 400, 450], fill=MIDNIGHT)
        aufkleben(img, M.figur("denken", 760), B / 2 - 60, 1420)
        for i in range(3):
            a_ = (t * 0.6 + i / 3) % 1
            d0.text((B / 2 + 170 + 90 * a_, 900 - 260 * a_), "Z", font=schrift(70 + 50 * a_), fill=SOFT_BLUE,
                    anchor="mm")
    elif aktion == "waage":
        img = bad().copy()
        wippen = int(6 * abs(math.sin(t * 5))) if t < 1.2 else 0
        aufkleben(img, M.figur("waage", 760), B / 2 - 40, 1420 + wippen)
    else:
        raise KeyError(f"unbekannte Aktion: {aktion} (bekannt: {', '.join(AKTIONEN)})")
    d = ImageDraw.Draw(img)
    k = federn(t / 0.4)
    wackeln = 14 * math.sin(t * 3.4)
    r = 170 * k
    mx, my = B / 2 + 250, 560 if aktion in ("lauf", "boeden") else 440
    if p.get("symbol", "?"):                     # leeres Symbol: keine Sprechblase
        d.ellipse([mx - r - 12, my - r - 12, mx + r + 12, my + r + 12], fill=MIDNIGHT)
        d.ellipse([mx - r, my - r, mx + r, my + r], fill=CORAL)
        d.polygon([(mx - 130 * k, my + 90 * k), (mx - 50 * k, my + 150 * k), (mx - 200 * k, my + 240 * k)], fill=MIDNIGHT)
        d.text((mx + wackeln * 0.3, my), p.get("symbol", "?"), font=schrift(min(280, 520 / len(p.get("symbol", "?")) + 20) * k), fill=CREME, anchor="mm")
    pop(d, B / 2, 1490, p.get("zeile", "?"), p.get("g", 110), t - dauer * 0.5, fill=CORAL)
    return img


def sz_denken(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Raten lassen: die Figur überlegt, drei Antworten poppen nacheinander auf."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    aufkleben(img, M.figur(p.get("pose", "denken"), 720), 230, 1500)
    worte = p.get("worte", ["?", "?", "?"])
    n = len(worte)
    for i, w in enumerate(worte):
        tt = t - dauer * (0.06 + 0.9 * i / n)
        letzte = i == n - 1
        blase(d, 730 - 40 * (i % 2), 560 + i * 230, w, min(100, 1250 / max(6, len(w))), tt,
              spitze_x=420 if i == 0 else None)
        if letzte and tt > 0.5 and p.get("kreuz", True):
            s = federn((tt - 0.5) / 0.3)
            for j in range(n):
                y = 560 + j * 230
                x = 730 - 40 * (j % 2)
                d.line([(x - 250 * s, y - 60 * s), (x + 250 * s, y + 60 * s)], fill=CORAL, width=18)
    return img


def sz_zahl(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Die Zahl als Bild: zählt hoch, darunter Einheit und eine Zeile."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    ziel = float(p.get("zahl", 0))
    anteil = weich((t - 0.2) / (p["zaehlen"] if p.get("zaehlen") else max(0.6, dauer * 0.45)))
    wert = ziel * anteil
    fmt = p.get("format", "{:.0f}")
    if fmt == "min":
        s = f"{int(wert // 60)}:{int(wert % 60):02d}"
    elif fmt == "tausend":
        s = f"{int(round(wert)):,}".replace(",", ".")
    else:
        s = fmt.format(wert).replace(".", ",")
    s = p.get("vor", "") + s + p.get("nach", "")
    # Größe am Endwert ausrichten (fest während des Hochzählens), passt immer in 980 px
    voll = p.get("vor", "") + (fmt.format(ziel).replace(".", ",") if fmt not in ("min", "tausend") else s) + p.get("nach", "")
    g = min(430, 1750 / max(1, len(s)) * 1.75, 430 * 980 / max(1, schrift(430).getlength(voll) + 40))
    pop(d, B / 2, 560, p.get("oben", ""), 84, t - 0.1, fill=CREME, kontur=None)
    puls = 1 + 0.03 * math.sin(t * 6) * (anteil >= 1)
    d.text((B / 2, 860), s, font=schrift(g * puls), fill=CORAL, anchor="mm", stroke_width=10, stroke_fill=MIDNIGHT)
    pop(d, B / 2, 1120, p.get("einheit", ""), min(140, 1750 / max(1, len(p.get("einheit", "")))), t - dauer * 0.3, fill=CREME, kontur=None)
    pop(d, B / 2, 1330, p.get("zeile", ""), p.get("g", 84), t - dauer * 0.5, fill=GRUEN, kontur=None)
    pop(d, B / 2, 1450, p.get("klein", ""), 60, t - dauer * 0.6, fill=SOFT_BLUE, kontur=None)
    return img


def sz_kacheln(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zehn Läufe als Kacheln: die meisten locker (blau), wenige hart (coral)."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    n, hart = int(p.get("n", 10)), int(p.get("hart", 2))
    spalten = 5
    kb, luecke = 168, 24
    x0 = (B - spalten * kb - (spalten - 1) * luecke) / 2
    y0 = 560
    pop(d, B / 2, 470, p.get("oben", "10 LÄUFE"), 96, t - 0.05, fill=CREME, kontur=None)
    for i in range(n):
        tt = t - 0.15 - i * dauer * 0.045
        if tt <= 0:
            continue
        k = federn(tt / 0.3)
        cx = x0 + (i % spalten) * (kb + luecke) + kb / 2
        cy = y0 + (i // spalten) * (kb + luecke + 60) + kb / 2
        ist_hart = i >= n - hart
        farbe = CORAL if ist_hart else SOFT_BLUE
        h = kb / 2 * k
        d.rounded_rectangle([cx - h - 8, cy - h - 8, cx + h + 8, cy + h + 8], radius=36, fill=(0, 22, 36))
        d.rounded_rectangle([cx - h, cy - h, cx + h, cy + h], radius=30, fill=farbe)
        f = laeufer((i * 3 + int(t * (30 if ist_hart else 14))) % PHASEN, hoehe=150,
                    mund="angestrengt" if ist_hart else "laecheln")
        f = f.resize((int(f.width * k) or 1, int(f.height * k) or 1))
        img.alpha_composite(f, (int(cx - f.width / 2), int(cy - f.height / 2)))
    tt = t - dauer * 0.55
    if tt > 0:
        s = federn(tt / 0.35)
        d.rounded_rectangle([110, 1090 - 0, 110 + 520 * s, 1090 + 150], radius=40, fill=SOFT_BLUE, outline=MIDNIGHT, width=8)
        if s > 0.9:
            d.text((370, 1165), p.get("links", "8 LOCKER"), font=schrift(96), fill=MIDNIGHT, anchor="mm")
    tt = t - dauer * 0.7
    if tt > 0:
        s = federn(tt / 0.35)
        d.rounded_rectangle([970 - 310 * s, 1090, 970, 1090 + 150], radius=40, fill=CORAL, outline=MIDNIGHT, width=8)
        if s > 0.9:
            d.text((815, 1165), p.get("rechts", "2 HART"), font=schrift(96), fill=WEISS, anchor="mm")
    pop(d, B / 2, 1400, p.get("zeile", ""), p.get("g", 88), t - dauer * 0.8, fill=CREME, kontur=None)
    return img


def sz_balken(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Balken nebeneinander: [[Beschriftung, Wert, Text am Balken, Farbe], …]."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    balken = p.get("balken", [])
    n = max(1, len(balken))
    hoechst = max([b[1] for b in balken] or [1])
    gesichter = p.get("gesichter")
    boden, voll = 1280, 470 if gesichter else 640
    breite = min(220, (B - 200) / n - 40)
    if p.get("raster"):                                      # Hilfslinien mit Achsenbeschriftung
        for k, wort in enumerate(p["raster"]):
            y = boden - voll * (k + 1) / len(p["raster"])
            for x in range(110, B - 100, 44):
                d.line([(x, y), (x + 22, y)], fill=(30, 84, 116), width=4)
            d.text((104, y - 26), wort, font=schrift(34), fill=(90, 150, 180), anchor="lm")
    pop(d, B / 2, 480, p.get("oben", ""), p.get("oben_g", 96), t - 0.05, fill=CREME, kontur=None)
    d.rectangle([90, boden, B - 90, boden + 10], fill=CREME)
    farben = {"coral": CORAL, "blau": SOFT_BLUE, "gruen": GRUEN, "gelb": GELB}
    for i, b in enumerate(balken):
        ab = p.get("ab")                       # Sekunden in der Szene je Balken (zum Sprecher)
        tt = t - (ab[i] if ab and i < len(ab) else 0.3 + i * dauer * 0.16)
        if tt <= 0:
            continue
        k = weich(tt / 0.6)
        cx = B / 2 + (i - (n - 1) / 2) * (breite + 90)
        h = voll * b[1] / hoechst * k
        farbe = farben.get(b[3] if len(b) > 3 else "blau", SOFT_BLUE)
        d.rounded_rectangle([cx - breite / 2 - 8, boden - h - 8, cx + breite / 2 + 8, boden], radius=26, fill=(0, 22, 36))
        d.rounded_rectangle([cx - breite / 2, boden - h, cx + breite / 2, boden], radius=20, fill=farbe)
        for q in range(3):                                   # Glanzstreifen und Skala am Balken
            yy = boden - h * (q + 1) / 4
            if h > 80:
                d.line([(cx - breite / 2 + 14, yy), (cx - breite / 2 + 44, yy)], fill=tuple(max(0, c - 50) for c in farbe), width=5)
        if h > 60:
            d.rounded_rectangle([cx + breite / 2 - 44, boden - h + 18, cx + breite / 2 - 24, boden - 18], radius=10,
                                fill=tuple(min(255, c + 34) for c in farbe))
        if gesichter and i < len(gesichter):
            _kopf_klein(d, cx, boden - h - 92, 70, gesichter[i], t)
            if k > 0.95:
                d.text((cx, boden - h - 222), b[2], font=schrift(80), fill=CREME, anchor="mm")
            if gesichter[i] != "laecheln":                   # verbrauchter Sauerstoff steigt auf
                for q in range(2 if gesichter[i] == "normal" else 4):
                    ph = (t * 0.5 + q * 0.27 + i * 0.1) % 1
                    bx = cx + (-1) ** q * (breite / 2 + 30 + 14 * math.sin(t * 3 + q))
                    by = boden - 40 - ph * (h + 60)
                    rr = 20 + 8 * (q % 2)
                    d.ellipse([bx - rr, by - rr, bx + rr, by + rr], outline=SOFT_BLUE, width=5)
                    d.text((bx, by), "O2", font=schrift(rr * 0.9), fill=SOFT_BLUE, anchor="mm")
        elif k > 0.95:
            d.text((cx, boden - h - 60), b[2], font=schrift(84), fill=CREME, anchor="mm")
        d.text((cx, boden + 62), b[0], font=schrift(52), fill=SOFT_BLUE, anchor="mm")
    pop(d, B / 2, 1450, p.get("zeile", ""), p.get("g", 88), t - p.get("zeile_bei", dauer * 0.7), fill=GRUEN, kontur=None)
    if p.get("klein"):
        d.text((B / 2, 1530), p["klein"], font=schrift(34), fill=SOFT_BLUE, anchor="mm")
    return img


@lru_cache(maxsize=None)
def _bahn_textur(art: str, w: int, h: int) -> Image.Image:
    """Eine Bahn von oben: Asphalt, Rasen, Trail, Sand oder Schnee – gezeichnet, fest gewürfelt."""
    import random
    r = random.Random(art)
    grund = {"asphalt": (72, 78, 88), "rasen": (74, 150, 78), "trail": (136, 98, 66),
             "sand": (232, 204, 148), "schnee": (236, 242, 248), "tartan": (190, 72, 60),
             "laufband": (34, 38, 46), "schotter": (150, 146, 136)}.get(art, (90, 96, 104))
    img = Image.new("RGB", (w, h), grund)
    d = ImageDraw.Draw(img)
    if art == "asphalt":
        for _ in range(520):
            x, y = r.randrange(w), r.randrange(h)
            g = r.choice([58, 64, 90, 98])
            d.ellipse([x, y, x + 3, y + 3], fill=(g, g + 5, g + 14))
        for y in range(30, h, 150):
            d.rounded_rectangle([w / 2 - 6, y, w / 2 + 6, y + 80], radius=6, fill=(236, 236, 228))
    elif art == "rasen":
        for y in range(0, h, 120):
            d.rectangle([0, y, w, y + 60], fill=(84, 162, 86))
        for _ in range(420):
            x, y = r.randrange(w), r.randrange(h)
            n = r.randrange(-5, 6)
            d.line([x, y, x + n, y - r.randrange(10, 20)], fill=r.choice([(48, 118, 58), (120, 190, 110)]), width=3)
    elif art == "trail":
        for _ in range(260):
            x, y = r.randrange(w), r.randrange(h)
            d.ellipse([x, y, x + 4, y + 4], fill=r.choice([(112, 80, 54), (160, 122, 86)]))
        for _ in range(16):
            x, y, a, b = r.randrange(10, w - 50), r.randrange(10, h - 40), r.randrange(22, 46), r.randrange(16, 30)
            d.ellipse([x, y, x + a, y + b], fill=(150, 150, 150), outline=(84, 70, 60), width=3)
        for _ in range(7):
            x, y = r.randrange(0, w - 90), r.randrange(20, h - 20)
            d.line([x, y, x + 45, y - 12, x + 95, y + 6], fill=(84, 58, 38), width=7, joint="curve")
    elif art == "sand":
        for y in range(20, h, 46):
            pts = [(x, y + 7 * math.sin(x / 26 + y)) for x in range(0, w + 8, 8)]
            d.line(pts, fill=(208, 178, 122), width=4)
        for _ in range(300):
            x, y = r.randrange(w), r.randrange(h)
            d.ellipse([x, y, x + 3, y + 3], fill=r.choice([(196, 166, 110), (246, 226, 180)]))
    elif art == "tartan":
        img.paste((190, 72, 60), [0, 0, w, h])
        for _ in range(700):
            x, y = r.randrange(w), r.randrange(h)
            d.ellipse([x, y, x + 3, y + 3], fill=r.choice([(168, 58, 48), (214, 96, 82)]))
        for x in (w * 0.2, w * 0.8):
            d.rectangle([x - 4, 0, x + 4, h], fill=(244, 240, 232))
    elif art == "laufband":
        img.paste((34, 38, 46), [0, 0, w, h])
        for y in range(0, h, 26):
            d.line([26, y, w - 26, y], fill=(52, 58, 68), width=3)
        d.rectangle([0, 0, 22, h], fill=(150, 158, 170))
        d.rectangle([w - 22, 0, w, h], fill=(150, 158, 170))
        for y in range(40, h, 170):
            d.polygon([(w / 2, y), (w / 2 - 26, y + 34), (w / 2 + 26, y + 34)], fill=(90, 98, 112))
    elif art == "schotter":
        for _ in range(900):
            x, y = r.randrange(w), r.randrange(h)
            g = r.choice([120, 136, 164, 184, 204])
            a_, b_ = r.randrange(5, 13), r.randrange(4, 10)
            d.ellipse([x, y, x + a_, y + b_], fill=(g, g - 4, g - 12))
    elif art == "schnee":
        for _ in range(240):
            x, y = r.randrange(w), r.randrange(h)
            d.ellipse([x, y, x + 5, y + 5], fill=r.choice([(206, 220, 236), (255, 255, 255)]))
    return img


BELAG_NAME = {"asphalt": "ASPHALT", "trail": "TRAIL", "sand": "SAND", "schotter": "SCHOTTER", "tartan": "TARTAN",
              "rasen": "RASEN", "schnee": "SCHNEE"}


@lru_cache(maxsize=None)
def _belag_seite(art: str, w: int, h: int, luft: int = 40) -> Image.Image:
    """Ein Stück Boden im Schnitt, von der Seite: oben die Oberfläche, auf der die Figur läuft
    (Trail bucklig mit Steinen, Wurzeln und Gras, Sand in Wellen, Schotter aus Kieseln, Tartan
    mit weißer Linie), darunter das Material. `luft` Pixel über der Lauflinie bleiben frei."""
    r = random.Random("seite" + art)
    grund = {"asphalt": (72, 78, 88), "trail": (136, 98, 66), "sand": (232, 204, 148), "schotter": (150, 146, 136),
             "tartan": (190, 72, 60), "rasen": (74, 150, 78), "schnee": (236, 242, 248)}.get(art, (90, 96, 104))
    hell = tuple(min(255, c + 28) for c in grund)
    dunkel = tuple(max(0, c - 30) for c in grund)
    img = Image.new("RGBA", (w, h + luft), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    welle = {"trail": 9, "sand": 12, "schotter": 4}.get(art, 0)
    kante = [(x, luft + welle * (math.sin(x / 38 + len(art)) + 0.5 * math.sin(x / 15))) for x in range(0, w + 8, 8)]
    kante[0] = (0, luft)
    kante[-1] = (w, luft)                                          # Stücke schließen bündig an
    d.polygon(kante + [(w, h + luft), (0, h + luft)], fill=grund)
    d.rectangle([0, luft + h * 0.72, w, h + luft], fill=dunkel)      # nach unten dunkler
    for _ in range(int(w * h / 420)):
        x, y = r.randrange(w), r.randrange(luft + 26, h + luft)
        g = r.randrange(4, 14 if art in ("schotter", "trail") else 7)
        d.ellipse([x, y, x + g, y + g * 0.7], fill=r.choice([hell, dunkel, grund]))
    d.line(kante, fill=hell, width=12)
    if art == "asphalt":
        d.rectangle([0, luft, w, luft + 16], fill=(52, 58, 68))
        d.rectangle([0, luft + 16, w, luft + 22], fill=hell)
    elif art == "tartan":
        d.rectangle([0, luft, w, luft + 12], fill=(244, 240, 232))
        d.rectangle([0, luft + 64, w, luft + 76], fill=(60, 64, 72))   # Gummibelag auf Asphalt
        d.rectangle([0, luft + 76, w, h + luft], fill=(88, 94, 104))
    elif art == "trail":
        for _ in range(4):                                          # Steine, halb im Boden
            x, b_ = r.randrange(20, w - 90), r.randrange(44, 84)
            y = luft + welle * math.sin(x / 38 + len(art))
            d.ellipse([x, y - b_ * 0.35, x + b_, y + b_ * 0.4], fill=(156, 156, 156), outline=(70, 62, 58), width=5)
        for _ in range(3):                                          # Wurzeln
            x = r.randrange(10, w - 120)
            d.arc([x, luft - 20, x + 110, luft + 44], 180, 360, fill=(84, 58, 38), width=10)
        for _ in range(9):                                          # Grasbüschel
            x = r.randrange(w)
            for n in (-10, 0, 10):
                d.line([x, luft + 6, x + n, luft - r.randrange(16, 34)], fill=(74, 150, 78), width=5)
    elif art == "sand":
        for y in range(luft + 40, h + luft, 54):
            d.line([(x, y + 8 * math.sin(x / 30 + y)) for x in range(0, w + 8, 8)], fill=(208, 178, 122), width=5)
    elif art == "schotter":
        for _ in range(60):                                         # Kiesel obenauf
            x, g = r.randrange(w - 30), r.randrange(14, 30)
            y = luft + r.randrange(-8, 22)
            c = r.choice([120, 150, 176, 200])
            d.ellipse([x, y, x + g, y + g * 0.7], fill=(c, c - 4, c - 12), outline=(84, 82, 78), width=3)
    f = schrift(96)
    d.text((w / 2, luft + h * 0.5), BELAG_NAME.get(art, art.upper()), font=f, fill=CREME if art != "sand" else (120, 92, 50), anchor="mm")
    return img


def sz_bahnen(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Untergründe als Bahnen nebeneinander, von oben gesehen, die Zahl steht in der Bahn:
    `bahnen` [[Name, Art (asphalt/rasen/trail/sand/schnee), Text, Farbe], …], `ab` Sekunden je Bahn."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    bahnen = p.get("bahnen", [])
    n = max(1, len(bahnen))
    pop(d, B / 2, 455 if "krone" in p else 480, p.get("oben", ""), p.get("oben_g", 96), t - 0.05, fill=CREME, kontur=None)
    merk = any(len(x) > 4 for x in bahnen)                  # Merkmale als Punkte unter der Bahn
    links, rechts, oben, unten, luecke = 70, B - 70, (570 if merk else 600), (1180 if merk else 1370), 18
    w = int((rechts - links - luecke * (n - 1)) / n)
    h = unten - oben
    farben = {"coral": CORAL, "blau": SOFT_BLUE, "gruen": GRUEN, "gelb": GELB, "creme": CREME}
    ab = p.get("ab")
    for i, b in enumerate(bahnen):
        x = int(links + i * (w + luecke))
        tt = t - (ab[i] if ab and i < len(ab) else 0.3 + i * dauer * 0.16)
        d.rounded_rectangle([x - 6, oben - 6, x + w + 6, unten + 6], radius=30, fill=(0, 22, 36))
        if tt <= 0:
            d.rounded_rectangle([x, oben, x + w, unten], radius=24, fill=(8, 46, 70))
            continue
        k = weich(tt / 0.6)
        tex = _bahn_textur(b[1], w, h)
        maske = Image.new("L", (w, h), 0)
        sicht = int(h * k)                                   # die Bahn rollt von unten herein
        ImageDraw.Draw(maske).rounded_rectangle([0, h - sicht, w, h], radius=24, fill=255)
        img.paste(tex, (x, oben), maske)
        d = ImageDraw.Draw(img)
        if k > 0.95:
            kk = weich((tt - 0.55) / 0.3)
            farbe = farben.get(b[3] if len(b) > 3 else "creme", CREME)
            d.rounded_rectangle([x + 12, oben + 22, x + w - 12, oben + 96], radius=22, fill=MIDNIGHT)
            d.text((x + w / 2, oben + 59), b[0], font=schrift(50), fill=CREME, anchor="mm")
            g = p.get("zahl_g", 92)
            while g > 40 and d.textlength(b[2], font=schrift(g)) > w - 44:
                g -= 4
            g = int(g * (0.7 + 0.3 * kk))
            cy = oben + h * 0.55
            d.rounded_rectangle([x + 8, cy - 78, x + w - 8, cy + 78], radius=30, fill=MIDNIGHT, outline=farbe, width=7)
            d.text((x + w / 2, cy), b[2], font=schrift(g), fill=farbe, anchor="mm")
            if p.get("krone") == i:                           # die anspruchsvollste Bahn trägt eine Krone
                kr = weich((tt - 0.7) / 0.35)
                if kr > 0:
                    cx, fuss, kb, kh = x + w / 2, oben + 6, 66 * kr, 62 * kr
                    zacken = [(cx - kb, fuss), (cx - kb - 8, fuss - kh), (cx - kb / 2, fuss - kh * 0.45),
                              (cx, fuss - kh - 14), (cx + kb / 2, fuss - kh * 0.45), (cx + kb + 8, fuss - kh),
                              (cx + kb, fuss)]
                    d.polygon(zacken, fill=GELB, outline=MIDNIGHT, width=6)
                    for zx, zy in (zacken[1], zacken[3], zacken[5]):
                        d.ellipse([zx - 11, zy - 11, zx + 11, zy + 11], fill=CORAL, outline=MIDNIGHT, width=5)
            for j, punkt in enumerate(b[4] if len(b) > 4 else []):
                if tt < 0.9 + j * 0.35:
                    break
                y = unten + 62 + j * 62
                gp = 40
                while gp > 26 and d.textlength(punkt, font=schrift(gp, False)) > w - 46:
                    gp -= 2
                d.ellipse([x + 8, y - 8, x + 24, y + 8], fill=farbe)
                d.text((x + 38, y), punkt, font=schrift(gp, False), fill=CREME, anchor="lm")
    if p.get("zeile"):
        pop(d, B / 2, 1450, p["zeile"], p.get("g", 88), t - p.get("zeile_bei", dauer * 0.7), fill=GRUEN, kontur=None)
    if p.get("klein"):
        d.text((B / 2, 1530), p["klein"], font=schrift(34), fill=SOFT_BLUE, anchor="mm")
    return img


def _pfeil(d, x0, y0, x1, y1, farbe, k=1.0, dick=34):
    """Dicker Pfeil von (x0, y0) nach (x1, y1); `k` 0–1 lässt ihn wachsen."""
    x1, y1 = x0 + (x1 - x0) * k, y0 + (y1 - y0) * k
    l = math.hypot(x1 - x0, y1 - y0)
    if l < 30:
        return
    ux, uy = (x1 - x0) / l, (y1 - y0) / l
    bx, by = x1 - ux * 56, y1 - uy * 56
    d.line([(x0, y0), (bx, by)], fill=farbe, width=dick)
    d.polygon([(x1, y1), (bx - uy * 44, by + ux * 44), (bx + uy * 44, by - ux * 44)], fill=farbe)


def sz_gesicht(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Das Gesicht groß: Pfeile zeigen nacheinander, wo die Anspannung sitzt.
    `pfeile`: [[Wort, Seite (l/r), Höhe (stirn/augen/kiefer/nacken)], …], `bei` Sekunden je Pfeil."""
    p = p or {}
    img = nacht().copy()
    fig = M.figur(p.get("pose", "blinzeln"), 1500, p.get("person", "er"))
    zittern = int(3 * math.sin(t * 22)) if p.get("pose", "blinzeln") in ("blinzeln", "leiden") else 0
    img.paste(fig, (B // 2 - int(fig.size[0] * 0.5) + zittern, 430), fig)
    d = ImageDraw.Draw(img)
    brille_auf = M.POSEN.get(p.get("pose", "blinzeln"), {}).get("brille")
    if p.get("sonne", True):                                 # die Sonne blendet von oben rechts
        sx, sy, sr = 930, 650, 70 + 5 * math.sin(t * 4)
        for k in range(4):                                   # Blendstrahlen zum Gesicht (prallen an der Brille ab)
            ziel = (B / 2 + 150, 930 + k * 30)
            lauf_ = (t * 1.6 + k * 0.25) % 1
            x0, y0 = sx - 70, sy + 50 + k * 14
            xa, ya = x0 + (ziel[0] - x0) * lauf_, y0 + (ziel[1] - y0) * lauf_
            xb, yb = x0 + (ziel[0] - x0) * min(1, lauf_ + 0.3), y0 + (ziel[1] - y0) * min(1, lauf_ + 0.3)
            d.line([(x0, y0), ziel], fill=(250, 196, 84, 255), width=3)
            d.line([(xa, ya), (xb, yb)], fill=GELB, width=10)
        _sonne(d, sx, sy, sr, t)
        if brille_auf:
            _funkeln(d, B / 2 + 190, 930, 90, t)
            _funkeln(d, B / 2 - 110, 960, 46, t + 0.4)
    if p.get("schweiss"):                                    # Schweißtropfen fliegen von der Stirn
        for q in range(7):
            ph = (t * 1.1 + q * 0.19) % 1
            seite = -1 if q % 2 else 1
            x = B / 2 + seite * (250 + 150 * ph + 16 * q)
            y = 800 + q * 34 + 260 * ph * ph
            r_ = 22 - 8 * ph
            d.polygon([(x, y - r_ * 2.2), (x - r_, y), (x + r_, y)], fill=SOFT_BLUE)
            d.ellipse([x - r_, y - r_, x + r_, y + r_], fill=SOFT_BLUE, outline=MIDNIGHT, width=4)
    pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=CORAL)
    pf = {"gruen": GRUEN, "coral": CORAL, "blau": SOFT_BLUE}.get(p.get("farbe", "coral"), CORAL)
    hoehen = {"stirn": 815, "augen": 975, "kiefer": 1150, "nacken": 1290}
    for i, (wort, seite, wo) in enumerate(p.get("pfeile", [])):
        bei = p["bei"][i] if p.get("bei") else 0.6 + i * 0.6
        if t < bei:
            continue
        k = weich((t - bei) / 0.3)
        y = hoehen.get(wo, 975)
        innen = {"stirn": 40, "augen": 215, "kiefer": 200, "nacken": 120}.get(wo, 200)
        if seite == "l":
            _pfeil(d, 40, y, B / 2 - innen, y, pf, k)
            anker, tx = "lm", 44
        else:
            _pfeil(d, B - 40, y, B / 2 + innen, y, pf, k)
            anker, tx = "rm", B - 44
        if k > 0.9:
            d.text((tx, y - 62), wort, font=schrift(60), fill=CREME, anchor=anker, stroke_width=6, stroke_fill=MIDNIGHT)
    pop(d, B / 2, 1540, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", dauer * 0.4), fill=CREME)
    return img




def _seitenfigur(lunge: float, verkrampft: float, farbe, brille: bool) -> Image.Image:
    """Oberkörper im Profil (Blick nach rechts) mit Blick ins Innere: Luftröhre, Lunge mit
    Bronchien, Rippen und Zwerchfell. `verkrampft` 0–1: Schultern hoch, Rücken rund, Kopf
    vorgeschoben, Augen zugekniffen. Doppelt so groß gezeichnet und verkleinert."""
    S = 2
    w, h = 620, 860
    img = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    v = verkrampft

    def P(pts, dx=0.0, dy=0.0):
        return [((x + dx) * S, (y + dy) * S) for x, y in pts]

    def form(pts, fill, rand=MIDNIGHT, breite=10):
        d.polygon(P(pts), fill=fill)
        d.line(P(pts + pts[:1]), fill=rand, width=breite * S, joint="curve")

    def glatt(pts, n=2):                                     # Ecken abrunden (Chaikin)
        for _ in range(n):
            neu = []
            for k in range(len(pts)):
                a, b = pts[k], pts[(k + 1) % len(pts)]
                neu += [(a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25),
                        (a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75)]
            pts = neu
        return pts

    # Rumpf: verkrampft wölbt sich der obere Rücken, die Brust sinkt ein
    ru = 34 * v                                              # Rundrücken
    eb = 30 * v                                              # eingefallene Brust
    sh = 22 * v                                              # hochgezogene Schulter
    # hinterer Arm, nach hinten geschwungen (liegt hinter dem Rumpf)
    arm = [(178 - ru * 0.6, 400 - sh), (96 - ru, 548 - sh), (168 - ru, 640 - sh)]
    d.line(P(arm), fill=MIDNIGHT, width=58 * S, joint="curve")
    d.line(P(arm), fill=HAUT_E, width=40 * S, joint="curve")
    d.ellipse([(168 - ru - 34) * S, (640 - sh - 34) * S, (168 - ru + 34) * S, (640 - sh + 34) * S], fill=HAUT_E, outline=MIDNIGHT, width=9 * S)
    rumpf = glatt([(178, 850), (166, 700), (150 - ru * 0.3, 580), (138 - ru, 470), (146 - ru, 392 - sh),
                   (180 - ru * 0.5, 346 - sh), (262 + 8 * v, 340 - sh * 0.5), (318 + 8 * v, 362), (368 - eb * 0.6, 430),
                   (384 - eb, 520), (372 - eb * 0.7, 630), (350, 740), (342, 850)])
    form(rumpf, (250, 240, 226))
    d.line(P([(150 - ru, 430 - sh), (176 - ru, 452 - sh)]), fill=SOFT_BLUE, width=8 * S)   # Ärmelkante
    # Laufshirt als Saum und Ärmelkante – der Körper bleibt „durchsichtig“
    d.line(P([(176, 800), (344, 800)]), fill=SOFT_BLUE, width=8 * S)
    # Rippen (hinter der Lunge angedeutet)
    for k in range(5):
        y = 440 + k * 42
        d.arc([(160 - ru * 0.5) * S, (y - 30) * S, (372 - eb) * S, (y + 46) * S], 200, 340, fill=(226, 208, 188), width=5 * S)
    # Luftröhre
    form([(232 + 10 * v, 300), (252 + 10 * v, 300), (252 + 6 * v, 404), (232 + 6 * v, 404)], (236, 170, 160), breite=6)
    # Lunge: Spitze oben, unten breit – unten vom Zwerchfell begrenzt
    oben, unten = 396, 396 + 236 * lunge
    lu = glatt([(240 + 4 * v, oben - 6), (300 - eb * 0.4, oben + 30), (346 - eb, oben + (unten - oben) * 0.5),
                (352 - eb, unten - 6), (256, unten + 10), (176 - ru * 0.3, unten - 6),
                (164 - ru * 0.5, oben + (unten - oben) * 0.5), (188 - ru * 0.4, oben + 26)], 2)
    form(lu, farbe, breite=8)
    dunkel = tuple(max(0, c - 60) for c in farbe)
    mitte_y = oben + (unten - oben) * 0.42
    for (x0, y0, x1, y1) in ((242, oben + 10, 242, mitte_y), (242, mitte_y, 290 - eb * 0.6, mitte_y + 44 * lunge),
                             (242, mitte_y, 196, mitte_y + 50 * lunge), (242, oben + 44, 276 - eb * 0.4, oben + 76),
                             (242, oben + 50, 206, oben + 84), (290 - eb * 0.6, mitte_y + 44 * lunge, 300 - eb, unten - 44),
                             (196, mitte_y + 50 * lunge, 190, unten - 40)):
        d.line(P([(x0, y0), (x1, y1)]), fill=dunkel, width=6 * S)
    # Zwerchfell: Kuppel unter der Lunge
    d.arc([(152 - ru * 0.3) * S, (unten - 30) * S, (372 - eb) * S, (unten + 74) * S], 198, 342, fill=(150, 70, 60), width=13 * S)
    # Hals und Kopf: verkrampft nach vorn geschoben und gesenkt. Alles um die Kopfmitte gedreht
    # gerechnet, damit der Hals sauber im Rumpf sitzt.
    hx, hy = 268 + 52 * v, 196 + 30 * v
    wk = math.radians(14 * v)
    cw, sw = math.cos(wk), math.sin(wk)

    def R(dx, dy):
        return (hx + dx * cw - dy * sw, hy + dx * sw + dy * cw)

    hals = [(236 + 4 * v, 372 - sh * 0.5), R(-22, 86)]
    d.line(P(hals), fill=MIDNIGHT, width=84 * S)
    d.line(P(hals), fill=HAUT_SCHATTEN, width=64 * S)
    d.line(P([(196, 350 - sh * 0.6), (236, 372 - sh * 0.4), (286 + 6 * v, 352 - sh * 0.3)]), fill=SOFT_BLUE, width=12 * S, joint="curve")  # Kragen
    rx, ry = 112, 116
    kreis = [R(rx * math.cos(math.radians(a)), ry * math.sin(math.radians(a))) for a in range(0, 360, 6)]
    form(kreis, HAUT_E)
    form(glatt([R(100, -6), R(134, 26), R(128, 40), R(98, 44)], 1), HAUT_E, breite=9)      # Nase
    d.line(P([R(98, 0), R(98, 40)]), fill=HAUT_E, width=12 * S)
    # Haare: Kappe von hinten unten über den Scheitel bis zur Stirn, mit Pony und Koteletten
    aussen = [R((rx + 6) * math.cos(math.radians(a)), (ry + 6) * math.sin(math.radians(a))) for a in range(158, 312, 6)]
    innen = [R(86, -62), R(52, -50), R(18, -58), R(-20, -44), R(-44, -8), R(-40, 30), R(-66, 34), R(-80, 4)]
    form(aussen + innen, HAAR_E, breite=9)
    for (a0, a1) in ((-70, -96), (-30, -100), (8, -92)):                                    # Strähnen
        d.line(P([R(a0, a1), R(a0 + 26, a1 + 30)]), fill=(92, 66, 50), width=6 * S)
    form(glatt([R(-34, -8), R(-10, -4), R(-6, 28), R(-24, 44), R(-40, 30)], 2), HAUT_SCHATTEN, breite=7)  # Ohr
    d.arc([(R(-24, 16)[0] - 12) * S, (R(-24, 16)[1] - 14) * S, (R(-24, 16)[0] + 12) * S, (R(-24, 16)[1] + 14) * S], 200, 60, fill=MIDNIGHT, width=5 * S)
    if brille:
        form(glatt([R(34, -40), R(104, -36), R(108, -4), R(88, 14), R(46, 12), R(30, -8)], 2), MIDNIGHT, breite=6)
        d.line(P([R(34, -26), R(-14, -10)]), fill=MIDNIGHT, width=9 * S)                     # Bügel
        d.line(P([R(52, -28), R(70, -4)]), fill=SOFT_BLUE, width=6 * S)                      # Glanz
        d.line(P([R(66, -30), R(78, -14)]), fill=SOFT_BLUE, width=4 * S)
        d.line(P(glatt([R(52, 58), R(70, 72), R(92, 68), R(102, 54)], 1)[1:-1]), fill=MIDNIGHT, width=8 * S, joint="curve")  # Lächeln
        d.ellipse([(R(40, 40)[0] - 16) * S, (R(40, 40)[1] - 10) * S, (R(40, 40)[0] + 16) * S, (R(40, 40)[1] + 10) * S], fill=(246, 172, 156))
    else:
        d.line(P([R(52, -22), R(88, -6), R(54, 4)]), fill=MIDNIGHT, width=9 * S, joint="curve")   # zugekniffenes Auge
        d.line(P([R(40, -52), R(100, -30)]), fill=HAAR_E, width=12 * S)                      # Braue, zusammengezogen
        for k in range(2):
            d.line(P([R(46, -78 - k * 16), R(66, -72 - k * 16), R(88, -78 - k * 16)]), fill=HAUT_SCHATTEN, width=5 * S, joint="curve")
        d.line(P([R(30, 18), R(44, 30)]), fill=HAUT_SCHATTEN, width=5 * S)                   # Fältchen am Auge
        d.line(P([R(22, 4), R(38, 4)]), fill=HAUT_SCHATTEN, width=5 * S)
        d.line(P([R(60, 68), R(100, 62)]), fill=MIDNIGHT, width=9 * S)                       # Mund, zusammengepresst
        d.line(P([R(56, 60), R(58, 76)]), fill=MIDNIGHT, width=6 * S)
    if v > 0.6:                                              # Anspannung: Zacken an Nacken und Schulter
        for (x, y) in ((176, 268), (108, 356), (330, 372)):
            d.line(P([(x, y), (x + 14, y - 16), (x + 22, y + 4), (x + 38, y - 14)]), fill=CORAL, width=7 * S, joint="curve")
    return img.resize((w, h), Image.LANCZOS)


def sz_haltung(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zwei Oberkörper im Profil: locker mit Brille und voller Lunge, verkrampft mit Rundrücken
    und weniger Platz zum Atmen. Die Lungen atmen, Luftpfeile zeigen, wie viel hineingeht."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=CORAL)
    atem = 0.5 + 0.5 * math.sin(t * 3.0)
    for i, (x, lunge, v, farbe, wort, gut) in enumerate((
            (250, 0.84 + 0.16 * atem, 0.0, (150, 214, 190), p.get("links", "LOCKER"), True),
            (740, 0.56 + 0.07 * atem, 1.0, (250, 150, 140), p.get("rechts", "VERKRAMPFT"), False))):
        bei = p["bei"][i] if p.get("bei") else 0.2 + i * dauer * 0.35
        if t < bei:
            continue
        k = weich((t - bei) / 0.5)
        fig = _seitenfigur(round(lunge, 2), round(v * k, 2), farbe, gut)
        img.alpha_composite(fig, (int(x - 250), 540))
        d = ImageDraw.Draw(img)
        # Luft: Pfeil vor dem Mund, groß bei voller Lunge, klein bei flacher Atmung
        mx = x + (170 if gut else 196)
        laenge = (110 if gut else 50) * (0.6 + 0.4 * atem)
        _pfeil(d, mx + laenge, 800 if gut else 836, mx, 800 if gut else 836, SOFT_BLUE, 1.0, dick=22 if gut else 14)
        if gut:
            d.line([(x - 216, 600), (x - 180, 644), (x - 116, 556)], fill=GRUEN, width=24, joint="curve")
        else:
            d.line([(x - 220, 560), (x - 140, 640)], fill=CORAL, width=24)
            d.line([(x - 140, 560), (x - 220, 640)], fill=CORAL, width=24)
        d.text((x, 1420), wort, font=schrift(64), fill=GRUEN if gut else CORAL, anchor="mm")
    pop(d, B / 2, 1500, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", dauer * 0.6), fill=CREME, kontur=None)
    return img


def sz_flutlicht(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Abends im Stadion: Tribüne mit Publikum, zwei Flutlichtmasten, Lichtkegel, Tartanbahn –
    die Figur trägt trotzdem Sonnenbrille."""
    p = p or {}
    img = Image.new("RGBA", (B, H), (6, 24, 44, 255))
    d = ImageDraw.Draw(img)
    rng = random.Random(21)
    for _ in range(70):                                      # Sterne, funkelnd
        x, y = rng.uniform(0, B), rng.uniform(120, 900)
        r0 = 2 + 2.5 * (0.5 + 0.5 * math.sin(t * 2.4 + x))
        d.ellipse([x - r0, y - r0, x + r0, y + r0], fill=CREME)
    # Tribüne mit Dach und Publikum
    d.polygon([(0, 1010), (B, 930), (B, 1410), (0, 1410)], fill=(14, 40, 66))
    d.polygon([(0, 960), (B, 880), (B, 916), (0, 1000)], fill=(30, 62, 92))
    for reihe in range(7):
        for k in range(30):
            x = 18 + k * 36 + (reihe % 2) * 18
            y = 1048 + reihe * 50 - x * 0.074
            wippen = 4 * math.sin(t * 5 + k * 1.7 + reihe)
            farbe = rng.choice([(250, 150, 140), SOFT_BLUE, CREME, (250, 196, 84), (150, 214, 190)])
            d.ellipse([x - 10, y - 10 + wippen, x + 10, y + 10 + wippen], fill=farbe)
            d.rounded_rectangle([x - 12, y + 10 + wippen, x + 12, y + 34 + wippen], radius=6, fill=tuple(int(c * 0.55) for c in farbe))
    d.rectangle([0, 1380, B, 1412], fill=(22, 52, 80))        # Bande
    ebene = Image.new("RGBA", (B, H), (0, 0, 0, 0))
    de = ImageDraw.Draw(ebene)
    flackern = 0.88 + 0.12 * math.sin(t * 5)
    for (fx, fy, gr) in ((800, 600, 1.0), (150, 700, 0.62)):
        de.polygon([(fx - 170 * gr, fy + 100 * gr), (fx + 170 * gr, fy + 100 * gr), (B / 2 + 330, 1560), (B / 2 - 380, 1560)],
                   fill=(255, 226, 130, int(46 * flackern)))
    img.alpha_composite(ebene)
    d = ImageDraw.Draw(img)
    for (fx, fy, gr) in ((800, 600, 1.0), (150, 700, 0.62)):
        d.line([(fx, fy + 110 * gr), (fx, 1400)], fill=(120, 132, 148), width=int(22 * gr))
        for k in range(4):                                   # Gitterstreben am Mast
            y0 = fy + 160 * gr + k * 130 * gr
            d.line([(fx - 22 * gr, y0), (fx + 22 * gr, y0 + 90 * gr)], fill=(84, 96, 112), width=int(6 * gr))
        d.rounded_rectangle([fx - 190 * gr, fy - 130 * gr, fx + 190 * gr, fy + 130 * gr], radius=int(18 * gr),
                            fill=(120, 132, 148), outline=MIDNIGHT, width=int(10 * gr))
        for a in range(4):
            for b in range(3):
                cx, cy = fx + (-135 + a * 90) * gr, fy + (-84 + b * 84) * gr
                hell = (a + b + int(t * 6)) % 7 == 0
                d.ellipse([cx - 44 * gr, cy - 44 * gr, cx + 44 * gr, cy + 44 * gr], fill=(255, 240, 180) if not hell else (255, 250, 220))
                d.ellipse([cx - 32 * gr, cy - 32 * gr, cx + 32 * gr, cy + 32 * gr], fill=(255, 226, 120) if not hell else CREME,
                          outline=MIDNIGHT, width=max(2, int(5 * gr)))
    # Tartanbahn mit Linien, Nummern und Körnung
    d.rectangle([0, 1410, B, H], fill=(190, 72, 60))
    for _ in range(500):
        x, y = rng.uniform(0, B), rng.uniform(1414, H)
        d.ellipse([x, y, x + 4, y + 3], fill=rng.choice([(168, 58, 48), (214, 96, 82)]))
    for k, y in enumerate((1412, 1530, 1660, 1800)):
        d.line([(0, y), (B, y)], fill=CREME, width=8)
        if k < 3:
            d.text((70, y + 60), str(k + 1), font=schrift(64), fill=CREME, anchor="mm")
    d.ellipse([200, 1400, 480, 1446], fill=(120, 40, 34))     # Schatten der Figur
    aufkleben(img, M.figur(p.get("pose", "cool"), 780, p.get("person", "er")), 340, 1424)
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 440, p.get("titel", ""), p.get("titel_g", 96), t - 0.1, fill=CORAL)
    pop(d, B / 2, 1590, p.get("zeile", ""), p.get("g", 84), t - dauer * 0.45, fill=CREME)
    return img


def sz_schichten(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Das Zwiebelprinzip im Schnitt: unten die Haut, darüber drei Schichten, die
    nacheinander auftauchen – Schweiß wandert nach außen.
    `schichten`: [[Titel, Zeile, Farbe, Anteil der Dauer], …] von innen nach außen."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    farben = {"coral": CORAL, "blau": SOFT_BLUE, "gruen": GRUEN, "gelb": GELB, "creme": CREME}
    pop(d, B / 2, 420, p.get("oben", "DAS ZWIEBELPRINZIP"), p.get("oben_g", 110), t - 0.05, fill=CORAL)
    links, rechts, hoehe, unten = 120, B - 120, 200, 1300
    d.rounded_rectangle([links, unten, rechts, unten + 90], radius=28, fill=(232, 190, 160), outline=MIDNIGHT, width=8)
    d.text((B / 2, unten + 45), p.get("haut", "HAUT"), font=schrift(56), fill=MIDNIGHT, anchor="mm")
    schichten = p.get("schichten", [])
    sichtbar = 0
    etiketten = []
    for i, (titel, zeile, farbe, ab, *mat) in enumerate(schichten):
        tt = t - dauer * ab
        if tt <= 0:
            continue
        sichtbar = i + 1
        k = federn(tt / 0.4)
        y1 = unten - 14 - i * (hoehe + 14)
        y0 = y1 - hoehe * k
        f = farben.get(farbe, SOFT_BLUE)
        d.rounded_rectangle([links, y0, rechts, y1], radius=30, fill=f, outline=MIDNIGHT, width=8)
        if k > 0.9:
            schrift_farbe = MIDNIGHT if farbe in ("blau", "creme", "gelb") else WEISS
            d.text((links + 50, y1 - hoehe + 62), titel, font=schrift(74), fill=schrift_farbe, anchor="lm")
            d.text((links + 50, y1 - hoehe + 142), zeile, font=schrift(50, fett=False), fill=schrift_farbe, anchor="lm")
            if mat:                              # Material als Etikett rechts oben (vom Nutzer: „welcher Stoff“)
                f_m = schrift(42)
                wm = f_m.getlength(mat[0])
                xr, ym = rechts - 34, y1 - hoehe + 62
                hint = MIDNIGHT if farbe in ("blau", "creme", "gelb") else CREME
                etiketten.append(((xr - wm - 28, ym - 32, xr, ym + 32), hint, (xr - 14, ym), mat[0], f_m,
                                  f if hint == MIDNIGHT else MIDNIGHT))
    oben_rand = unten - 14 - sichtbar * (hoehe + 14) + 14
    # Schweißtropfen wandern von der Haut nach außen (nur durch sichtbare Schichten)
    for j in range(4):
        a = (t * 0.45 + j / 4) % 1
        y = unten - a * (unten - oben_rand + 60)
        x = rechts - 120 - 46 * j
        r = 16
        d.polygon([(x, y - r * 1.8), (x - r, y), (x + r, y)], fill=CREME)
        d.ellipse([x - r, y - r, x + r, y + r], fill=CREME)
    for box, hint, xy, txt, f_m, fg in etiketten:   # Etiketten über den Tropfen
        d.rounded_rectangle(box, radius=32, fill=hint)
        d.text(xy, txt, font=f_m, fill=fg, anchor="rm")
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 88), t - dauer * 0.9, fill=GRUEN, kontur=None)
    return img


def sz_figur(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Die Figur in einer Pose, Titel oben, Sprechblasen nacheinander, Zeile unten."""
    p = p or {}
    img = sommertag(t * 0.25) if p.get("grund") == "sommer" else tag(t * 0.25) if p.get("grund", "tag") == "tag" else nacht().copy()
    d = ImageDraw.Draw(img)
    atem = 1 + 0.012 * math.sin(t * 3.2)
    if p.get("pose") == "kampf":
        regenlauf(img, t, knie=p.get("knie", True))
    else:
        (hinstellen if p.get("grund") == "sommer" else aufkleben)(
            img, M.figur(p.get("pose", "zeigen"), int(800 * atem), p.get("person", "er")), B / 2 - 190, 1404 if p.get("grund") == "sommer" else 1410)
    if p.get("funkeln"):
        d = ImageDraw.Draw(img)
        _funkeln(d, B / 2 - 120, 818, 64, t)
    pop(d, B / 2, 500, p.get("titel", ""), p.get("titel_g", 130), t - dauer * 0.08, fill=CORAL)
    blasen = p.get("blasen", [])
    for i, w in enumerate(blasen):
        einsatz = p["blasen_bei"][i] if p.get("blasen_bei") else dauer * (0.3 + 0.5 * i / max(1, len(blasen)))
        blase(d, 750 + 20 * (i % 2), 720 + i * 170, w, p.get("blasen_g") or min(84, 960 / max(6, len(w))),
              t - einsatz, spitze_x=590 if i == 0 and p.get("pose") != "kampf" else None)
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 96), t - dauer * 0.6, fill=CREME)
    return img


def radler(t: float, hoehe: int = 620) -> Image.Image:
    """Unser Maskottchen auf dem Rennrad, Blick nach rechts (RGBA): Helm mit
    Mütze darunter, Jacke vorn in Coral (winddicht), hinten Soft Blue
    (luftig), dunkle Überschuhe; die Kurbel dreht sich."""
    ss = 2
    k = hoehe / 520 * ss
    img = Image.new("RGBA", (int(620 * k), int(520 * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    hinten_rad, vorn_rad, tretlager = (130, 400), (470, 400), (285, 400)
    sattel, lenker, steuer = (235, 245), (440, 238), (420, 262)
    r = 100
    for cx, cy in (hinten_rad, vorn_rad):
        X, Y = cx * k, cy * k
        d.ellipse([X - (r + 8) * k, Y - (r + 8) * k, X + (r + 8) * k, Y + (r + 8) * k], fill=MIDNIGHT)
        d.ellipse([X - (r - 6) * k, Y - (r - 6) * k, X + (r - 6) * k, Y + (r - 6) * k], fill=(214, 230, 238))
        for i in range(6):
            a = t * 9 + i * math.pi / 3
            d.line([(X, Y), (X + (r - 8) * k * math.cos(a), Y + (r - 8) * k * math.sin(a))],
                   fill=(150, 176, 190), width=int(3 * k))
        d.ellipse([X - 9 * k, Y - 9 * k, X + 9 * k, Y + 9 * k], fill=MIDNIGHT)
    rahmen = [(hinten_rad, tretlager), (tretlager, sattel), (sattel, hinten_rad), (sattel, steuer),
              (tretlager, steuer), (steuer, vorn_rad)]
    for a, b in rahmen:
        _glied(d, [a, b], 9, CORAL, k)
    _glied(d, [steuer, lenker, (452, 262)], 7, MIDNIGHT, k, kontur=False)
    huefte, schulter, kopf = (232, 228), (360, 168), (405, 128)
    a = t * 9

    def bein(q, hinten):
        pedal = (tretlager[0] + 42 * math.cos(q), tretlager[1] + 42 * math.sin(q))
        dx, dy = pedal[0] - huefte[0], pedal[1] - huefte[1]
        dist = min(math.hypot(dx, dy), 238)
        winkel = math.atan2(dy, dx)
        beuge = math.acos(max(-1, min(1, dist / 240)))
        knie = (huefte[0] + 120 * math.cos(winkel - beuge), huefte[1] + 120 * math.sin(winkel - beuge))
        _glied(d, [huefte, knie, pedal], 26, (40, 46, 56) if hinten else M.HOSE, k)
        _glied(d, [(pedal[0] - 18, pedal[1] + 2), (pedal[0] + 26, pedal[1] + 4)], 22,
               (20, 30, 44) if hinten else MIDNIGHT, k)

    bein(a + math.pi, True)
    _glied(d, [huefte, schulter], 58, SOFT_BLUE, k)                   # Rücken: luftig
    _glied(d, [(huefte[0] + 22, huefte[1] + 14), (schulter[0] + 14, schulter[1] + 20)], 30, CORAL, k,
           kontur=False)                                               # Front: winddicht
    bein(a, False)
    _glied(d, [schulter, (402, 214), lenker], 20, CORAL, k)
    _glied(d, [lenker], 18, MIDNIGHT, k)                               # Handschuh
    kx, ky, rk = kopf[0] * k, kopf[1] * k, 36 * k
    d.ellipse([kx - rk - 5 * k, ky - rk - 5 * k, kx + rk + 5 * k, ky + rk + 5 * k], fill=MIDNIGHT)
    d.ellipse([kx - rk, ky - rk, kx + rk, ky + rk], fill=M.HAUT)
    d.chord([kx - rk - 4 * k, ky - rk - 2 * k, kx + rk + 4 * k, ky + rk], 180, 360, fill=SOFT_BLUE)   # Mütze
    d.chord([kx - rk - 12 * k, ky - rk - 22 * k, kx + rk + 10 * k, ky + rk - 18 * k], 180, 360,
            fill=CORAL, outline=MIDNIGHT, width=int(5 * k))                                         # Helm
    d.ellipse([kx + 14 * k, ky + 2 * k, kx + 22 * k, ky + 10 * k], fill=MIDNIGHT)
    d.arc([kx + 12 * k, ky + 12 * k, kx + 30 * k, ky + 26 * k], 10, 120, fill=MIDNIGHT, width=int(4 * k))
    return img.resize((img.width // ss, img.height // ss), Image.LANCZOS)


def sz_rad(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Auf dem Rad: Fahrtwind von vorn, Hinweise zeigen auf Brust, Rücken, Kopf, Füße.
    `hinweise`: [[Text, Ziel (brust/ruecken/kopf/fuss), Anteil der Dauer], …]."""
    p = p or {}
    img = winter(t, 1.8)
    d = ImageDraw.Draw(img)
    rng = random.Random(3)
    for _ in range(9):                                   # Fahrtwind
        y, l, v = rng.uniform(700, 1250), rng.uniform(80, 200), rng.uniform(900, 1400)
        x = B - (rng.uniform(0, B) + t * v) % (B + 300)
        d.line([(x, y), (x + l, y)], fill=WEISS, width=10)
    fahrer = radler(t, 700)
    x0, unten = B / 2 - fahrer.width / 2, 1420
    img.alpha_composite(fahrer, (int(x0), int(unten - fahrer.height)))
    s = fahrer.width / 620
    ziele = {"kopf": (405, 85), "brust": (390, 205), "ruecken": (250, 190), "fuss": (300, 440)}
    orte = {"kopf": (780, 580), "brust": (830, 1010), "ruecken": (230, 760), "fuss": (210, 1150)}
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 440, p.get("titel", "AUF DEM RAD"), p.get("titel_g", 110), t - 0.05, fill=CORAL)
    for txt, ziel, ab in p.get("hinweise", []):
        tt = t - dauer * ab
        if tt <= 0:
            continue
        zx, zy = x0 + ziele[ziel][0] * s, unten - fahrer.height + ziele[ziel][1] * s
        ox, oy = orte[ziel]
        k = weich(tt / 0.25)
        d.line([(ox, oy), (ox + (zx - ox) * k, oy + (zy - oy) * k)], fill=MIDNIGHT, width=8)
        d.ellipse([zx - 14, zy - 14, zx + 14, zy + 14], fill=CORAL, outline=MIDNIGHT, width=5) if k >= 1 else None
        blase(d, ox, oy, txt, min(70, 820 / max(6, len(txt))), tt)
    return img


# --- Titelbild (Cover) für die Profilseite ------------------------------------
# Vom Nutzer am 23.11.2026: „Nur damit die Uploads nicht alle gleich aussehen
# müssen wir das Startbild ein bisschen anders gestalten … Vielleicht kann man
# das so gestalten, das es gut auf der Profilseite aussieht“. Das Profil zeigt
# ein Reel im Format 3:4 (Mitte von 1080 × 1920: y 240–1680) – alles Wichtige
# steht darin. Ein Titelbild je Thema: Grundfarbe aus drei (blau/navy/coral,
# `cover.farbe` der Vorlage, sonst reihum), oben das Thema groß, unten die Figur
# in der Pose des Themas. So ergibt das Raster ein ruhiges Muster und jedes
# Reel ist an Titel und Bild zu erkennen.

COVER_FARBEN = {
    "blau": (SOFT_BLUE, MIDNIGHT, CORAL, (160, 206, 224)),
    "navy": (MIDNIGHT, CREME, CORAL, NACHT_HELL),
    "coral": (CORAL, MIDNIGHT, CREME, (240, 92, 92)),
}
COVER_OBEN, COVER_UNTEN = 240, 1680


def _cover_figur(c: dict, hoehe: int) -> Image.Image:
    art = c.get("figur", "daumen")
    if art == "laeufer":
        return laeufer(5, hoehe, c.get("mund", "laecheln"))
    if art == "radler":
        return radler(0.2, int(hoehe * 0.9))
    return M.figur(art, hoehe, c.get("person", "er"), c.get("text", ""))


def titelbild(spec: dict) -> Image.Image:
    lade_extra()
    c = spec.get("cover") or {}
    farbe = c.get("farbe") or list(COVER_FARBEN)[sum(map(ord, spec.get("thema", ""))) % 3]
    grund, schrift_farbe, akzent, kreis = COVER_FARBEN[farbe]
    img = Image.new("RGBA", (B, H), grund + (255,))
    d = ImageDraw.Draw(img)
    # Punktraster als Struktur
    for y in range(COVER_OBEN + 20, COVER_UNTEN, 60):
        for x in range(30, B, 60):
            d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=kreis)
    # Etikett oben
    etikett = c.get("etikett", "ERKLÄRT IN 30 SEKUNDEN")
    f = schrift(44)
    w = f.getlength(etikett) / 2 + 30
    d.rounded_rectangle([B / 2 - w, COVER_OBEN + 40, B / 2 + w, COVER_OBEN + 112], radius=36, fill=akzent)
    d.text((B / 2, COVER_OBEN + 76), etikett, font=f, fill=grund if farbe != "coral" else MIDNIGHT, anchor="mm")
    # Titel: 1–3 Zeilen, so groß wie möglich
    zeilen = c.get("titel") or [spec.get("thema", "").upper()]
    g = min(200 if len(zeilen) < 3 else 160, min(960 / max(1, schrift(100).getlength(z) / 100) for z in zeilen))
    y = COVER_OBEN + 150 + g * 0.55
    for i, z in enumerate(zeilen):
        hervor = i == c.get("hervor", len(zeilen) - 1)
        d.text((B / 2, y), z, font=schrift(g), anchor="mm",
               fill=akzent if hervor else schrift_farbe,
               stroke_width=8 if farbe != "navy" else 0, stroke_fill=grund)
        y += g * 0.95
    titel_unten = y - g * 0.45
    unten = COVER_UNTEN - 30
    platz = unten - titel_unten - 40
    fig = _cover_figur(c, int(min(c.get("hoehe", 760), platz)))
    # Kreis hinter der Figur (unter ihr gezeichnet: die Figur kommt danach)
    my = unten - fig.height * 0.5
    r = max(200, min(430, my - titel_unten - 50))
    mx0 = B / 2 + c.get("dx", 0) * 0.5
    d.ellipse([mx0 - r, my - r, mx0 + r, my + r], fill=kreis)
    if c.get("deko") == "schnee":
        rng = random.Random(4)
        for _ in range(40):
            x0, y0, rr = rng.uniform(40, B - 40), rng.uniform(titel_unten, unten), rng.uniform(6, 14)
            d.ellipse([x0 - rr, y0 - rr, x0 + rr, y0 + rr], fill=WEISS)
    aufkleben(img, fig, B / 2 + c.get("dx", 0), unten)
    d = ImageDraw.Draw(img)
    oben_fig = unten - fig.height
    if c.get("deko") == "partikel":              # Schwebeteilchen und ein Atemzug – dezent
        rng = random.Random(11)
        ebene = Image.new("RGBA", img.size, (0, 0, 0, 0))
        de = ImageDraw.Draw(ebene)
        for _ in range(46):
            x0, y0 = rng.uniform(50, B - 50), rng.uniform(titel_unten + 20, unten - 40)
            rr = rng.uniform(5, 15)
            ton = rng.choice(((172, 160, 138), (140, 134, 120), (196, 184, 160)))
            de.ellipse([x0 - rr, y0 - rr, x0 + rr, y0 + rr], fill=ton + (rng.randint(120, 215),))
        mx, my = B / 2 + c.get("dx", 0) + c.get("atem_dx", 150), oben_fig + c.get("atem_dy", 190)
        for i in range(3):                       # Atemwölkchen vor dem Mund
            rr = 34 + i * 16
            de.ellipse([mx + i * 70 - rr, my - i * 26 - rr * 0.8, mx + i * 70 + rr, my - i * 26 + rr * 0.8],
                       fill=(255, 249, 238, 200 - i * 45))
        img.alpha_composite(ebene)
        d = ImageDraw.Draw(img)
    if c.get("deko") == "schuh":                 # großer Laufschuh neben der Figur
        aufkleben(img, schuh(int(c.get("schuh_b", 520)), platt=float(c.get("platt", 0.5))), B / 2 + c.get("schuh_dx", 220), unten - 10)
        d = ImageDraw.Draw(img)
    if c.get("deko") == "balken":                # Läufe eines Monats, der letzte schießt heraus
        d = ImageDraw.Draw(img)
        bx0, bb = B / 2 + c.get("balken_dx", 60), 46
        for i, a_ in enumerate((0.34, 0.5, 0.4, 0.62, 1.5)):
            x = bx0 + i * (bb + 20)
            hell = i == 4
            d.rounded_rectangle([x, unten - 330 * a_, x + bb, unten], radius=10,
                                fill=(CREME if farbe == "coral" else CORAL) if hell else MIDNIGHT if farbe != "navy" else SOFT_BLUE,
                                outline=MIDNIGHT, width=4)
    if c.get("deko") == "tacho":                 # Tacho, Nadel genau an der Grenze zum roten Bereich
        mx, my, r = B / 2 + 250, oben_fig + 230, 165
        d.pieslice([mx - r - 10, my - r - 10, mx + r + 10, my + r + 10], 180, 360, fill=MIDNIGHT)
        d.pieslice([mx - r, my - r, mx + r, my + r], 180, 360, fill=CREME)
        d.pieslice([mx - r, my - r, mx + r, my + r], 300, 360, fill=CORAL if farbe != "coral" else (196, 36, 58))
        d.pieslice([mx - r + 50, my - r + 50, mx + r - 50, my + r - 50], 180, 360, fill=MIDNIGHT)
        w = math.radians(298)
        d.line([(mx, my), (mx + (r - 20) * math.cos(w), my + (r - 20) * math.sin(w))], fill=GELB, width=14)
        d.ellipse([mx - 22, my - 22, mx + 22, my + 22], fill=CREME, outline=MIDNIGHT, width=6)
        d.text((mx, my + 60), c.get("tacho_text", "SCHWELLE"), font=schrift(56), fill=schrift_farbe, anchor="mm",
               stroke_width=6, stroke_fill=grund)
    if c.get("deko") == "schnecke":              # Schnecke vorneweg – „so langsam ist locker“
        sx, sy, k = B / 2 + 280, unten - 20, 1.25
        rand = MIDNIGHT
        d.rounded_rectangle([sx - 170 * k, sy - 60 * k, sx + 120 * k, sy], radius=int(30 * k), fill=GELB,
                            outline=rand, width=8)                                            # Körper
        hx = sx + 105 * k
        for dx_, l in ((-18, 95), (18, 85)):                                              # Fühler
            d.line([(hx + dx_ * k * 0.6, sy - 50 * k), (hx + dx_ * k, sy - (50 + l) * k)], fill=rand, width=8)
            d.ellipse([hx + dx_ * k - 14, sy - (50 + l) * k - 14, hx + dx_ * k + 14, sy - (50 + l) * k + 14],
                      fill=rand)
        d.ellipse([hx - 30 * k, sy - 95 * k, hx + 25 * k, sy - 40 * k], fill=GELB, outline=rand, width=8)   # Kopf
        d.ellipse([hx - 2, sy - 75 * k - 6, hx + 10, sy - 75 * k + 6], fill=rand)
        d.arc([hx - 15 * k, sy - 75 * k, hx + 12 * k, sy - 52 * k], 20, 160, fill=rand, width=6)
        cx, cy, R = sx - 50 * k, sy - 125 * k, 105 * k                                    # Haus
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=CORAL, outline=rand, width=9)
        pts = []
        for i in range(160):
            a_ = i / 160 * math.pi * 5
            rr = R * 0.82 * (1 - i / 175)
            pts.append((cx + rr * math.cos(a_), cy + rr * math.sin(a_)))
        d.line(pts, fill=rand, width=9, joint="curve")
    if c.get("deko") == "zzz":                   # Schlaf: Mond und Zzz
        mx, my = B / 2 + 300, oben_fig + 150
        d.ellipse([mx - 90, my - 90, mx + 90, my + 90], fill=GELB)
        d.ellipse([mx - 40, my - 120, mx + 140, my + 60], fill=grund)
        for i, (dx_, dy_, gz) in enumerate(((-230, 160, 70), (-180, 70, 95), (-110, -40, 125))):
            d.text((mx + dx_, my + dy_), "Z", font=schrift(gz), fill=akzent, anchor="mm",
                   stroke_width=6, stroke_fill=grund)
    if c.get("deko") in DEKOS:                   # Dekos aus erklaer_sz_*.py
        DEKOS[c["deko"]](img, c, {"unten": unten, "oben_fig": oben_fig, "titel_unten": titel_unten, "farbe": farbe,
                                  "grund": grund, "akzent": akzent, "schrift_farbe": schrift_farbe, "kreis": kreis})
        d = ImageDraw.Draw(img)
    for i, txt in enumerate(c.get("blasen", [])):  # Sprechblasen rechts neben der Figur
        blase(d, B / 2 + 230 + 20 * (i % 2), oben_fig + 110 + i * 150, txt, min(70, 700 / max(6, len(txt))), 1.0,
              spitze_x=B / 2 + 40 if i == 0 else None)
    return img



# --- Dawg Factor (28.11.2026): Aufzählung, Wette, Honorable Mentions ----------

def _zeitpunkte(p: dict, n: int, dauer: float, von: float = 0.12, bis: float = 0.9) -> list[float]:
    """Einsatz je Eintrag: `bei` (Sekunden ab Szenenbeginn) oder gleichmäßig verteilt."""
    if p.get("bei"):
        return [float(x) for x in p["bei"]][:n] + [dauer] * max(0, n - len(p["bei"]))
    return [dauer * (von + (bis - von) * i / max(1, n)) for i in range(n)]


def sz_liste(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Wörter poppen nacheinander auf. `wut`: groß, Coral, das Bild wackelt."""
    p = p or {}
    wut = p.get("wut", False)
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    eintraege = p.get("eintraege", [])
    n = max(1, len(eintraege))
    bei = _zeitpunkte(p, n, dauer)
    titel = p.get("titel", "")
    if titel:
        pop(d, B / 2, 500, titel, p.get("titel_g", 110), t - 0.05, fill=CORAL if not wut else CREME)
    unter = p.get("unter", "")
    if unter:
        pop(d, B / 2, 620, unter, p.get("unter_g", min(76, 1700 / max(6, len(unter)))), t - p.get("unter_bei", 0.9),
            fill=CREME, kontur=None)
    oben = (740 if unter else 640) if titel else 560
    abstand = min(150, (1440 - oben) / n) if not wut else (1400 - oben) / n
    for i, w in enumerate(eintraege):
        tt = t - bei[i]
        if tt <= 0:
            continue
        y = oben + abstand * (i + 0.5)
        if wut:
            zittern = 10 * math.sin(tt * 60) * max(0.0, 1 - tt / 0.4)
            g = min(170, 170 * 960 / max(1, schrift(170).getlength(w)))
            text(d, B / 2 + zittern, y, w, g * federn(tt / 0.25), fill=CORAL, rand=10)
        else:
            g = p.get("g", min(104, 1500 / max(6, len(w))))
            x = B / 2 + (i % 2 * 2 - 1) * 60
            text(d, x, y, w, g * federn(tt / 0.3), fill=CREME if i % 2 else SOFT_BLUE, rand=8)
    if wut and p.get("blitz"):
        # roter Puls am Rand bei jedem neuen Wort
        puls = max([max(0.0, 1 - (t - b) / 0.35) for b in bei if t >= b] or [0.0])
        if puls > 0:
            rahmen = Image.new("RGBA", img.size, (0, 0, 0, 0))
            dr = ImageDraw.Draw(rahmen)
            for k in range(6):
                dr.rectangle([k * 14, k * 14, B - k * 14, H - k * 14], outline=CORAL + (int(140 * puls * (1 - k / 6)),),
                             width=14)
            img.alpha_composite(rahmen)
    return img


def _uhr(img: Image.Image, mx: float, my: float, oben: str, zeit: str, farbe=CREME) -> None:
    d = ImageDraw.Draw(img)
    for dy, h in ((-330, 140), (330, 140)):            # Armband
        d.rounded_rectangle([mx - 150, my + dy - h / 2 - (40 if dy < 0 else -40), mx + 150, my + dy + h / 2],
                            radius=30, fill=(28, 40, 52), outline=MIDNIGHT, width=8)
    r = 300
    d.ellipse([mx - r - 18, my - r - 18, mx + r + 18, my + r + 18], fill=(150, 162, 176), outline=MIDNIGHT, width=10)
    d.ellipse([mx - r, my - r, mx + r, my + r], fill=(10, 18, 26))
    d.rounded_rectangle([mx + r + 4, my - 50, mx + r + 40, my + 50], radius=12, fill=(150, 162, 176), outline=MIDNIGHT,
                        width=6)
    d.text((mx, my - 120), oben, font=schrift(64), fill=SOFT_BLUE, anchor="mm")
    d.text((mx, my + 20), zeit, font=schrift(170), fill=farbe, anchor="mm")
    d.text((mx, my + 150), "MARATHON", font=schrift(52), fill=(150, 176, 190), anchor="mm")


def sz_wette(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Erst die Uhr mit der Prognose, dann der Schnitt ins Ziel: schneller als vorhergesagt."""
    p = p or {}
    wechsel = float(p.get("wechsel", dauer * 0.45))
    if t < wechsel:
        img = nacht().copy()
        k = federn(t / 0.4)
        _uhr(img, B / 2, 900, p.get("uhr_oben", "PROGNOSE"), p.get("prognose", "3:13:00"))
        d = ImageDraw.Draw(img)
        if k < 1:
            pass
        pop(d, B / 2, 1450, p.get("zeile_uhr", "SAGT DIE UHR"), 92, t - wechsel * 0.4, fill=SOFT_BLUE, kontur=None)
        return img
    tt = t - wechsel
    img = tag(tt * 0.3)
    d = ImageDraw.Draw(img)
    # Zielbogen
    d.rectangle([120, 520, 170, 1395], fill=MIDNIGHT)
    d.rectangle([910, 520, 960, 1395], fill=MIDNIGHT)
    d.rounded_rectangle([90, 470, 990, 640], radius=30, fill=CORAL, outline=MIDNIGHT, width=10)
    d.text((B / 2, 555), "ZIEL", font=schrift(120), fill=CREME, anchor="mm")
    sprung = abs(math.sin(tt * 5.5)) * 40
    aufkleben(img, M.figur("jubeln", 620), B / 2, 1405 - sprung)
    rng = random.Random(3)
    for i in range(36):
        x = rng.uniform(40, B - 40)
        y = (rng.uniform(-300, 700) + tt * rng.uniform(260, 480)) % 1400
        w = rng.uniform(0, 3.1) + tt * 4
        d.line([(x - 14 * math.cos(w), y - 14 * math.sin(w)), (x + 14 * math.cos(w), y + 14 * math.sin(w))],
               fill=(CORAL, CREME, GELB, GRUEN, MIDNIGHT)[i % 5], width=10)
    # Ergebnis-Tafel, die Zeit zählt hoch
    ziel_s = sum(int(x) * f for x, f in zip(p.get("ergebnis", "2:59:41").split(":"), (3600, 60, 1)))
    jetzt = ziel_s * weich(tt / 0.9)
    zeit = f"{int(jetzt // 3600)}:{int(jetzt % 3600 // 60):02d}:{int(jetzt % 60):02d}"
    d.rounded_rectangle([170, 1480, 910, 1700], radius=40, fill=MIDNIGHT, outline=CORAL, width=8)
    d.text((B / 2, 1530), p.get("strecke", "42,2 KM"), font=schrift(56), fill=SOFT_BLUE, anchor="mm")
    d.text((B / 2, 1625), zeit, font=schrift(140), fill=CORAL, anchor="mm")
    return img


def sz_mentions(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Honorable Mentions: Titel, dann je Person eine Karte mit Name, @Konto und einer Zeile."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 480, p.get("titel", "HONORABLE MENTIONS"), p.get("titel_g", 104), t - 0.05, fill=CORAL)
    unter = p.get("unter", "")
    if unter:
        pop(d, B / 2, 575, unter, 64, t - 0.35, fill=GELB, kontur=None)
    leute = p.get("leute", [])
    n = max(1, len(leute))
    bei = _zeitpunkte(p, n, dauer, 0.15, 0.85)
    oben = 640 if unter else 570
    hoehe = min(220, (1590 - oben) / n - 16)
    fk = hoehe / 220
    for i, person in enumerate(leute):
        tt = t - bei[i]
        if tt <= 0:
            continue
        k = weich(tt / 0.3)
        y = oben + i * (hoehe + 16)
        x0 = B + 40 - (B - 60) * k
        d.rounded_rectangle([x0, y, x0 + B - 120, y + hoehe], radius=34, fill=NACHT_HELL, outline=CORAL, width=6)
        d.ellipse([x0 + 34, y + hoehe / 2 - 50, x0 + 134, y + hoehe / 2 + 50], fill=CORAL)
        d.text((x0 + 84, y + hoehe / 2), str(i + 1), font=schrift(76), fill=MIDNIGHT, anchor="mm")
        gn = min(72 * fk, 72 * fk * (B - 340) / max(1, schrift(72 * fk).getlength(person[0])))
        d.text((x0 + 170, y + hoehe * 0.27), person[0], font=schrift(gn), fill=CREME, anchor="lm")
        if len(person) > 1 and person[1]:
            d.text((x0 + 170, y + hoehe * 0.58), person[1], font=schrift(48 * fk), fill=SOFT_BLUE, anchor="lm")
        if len(person) > 2 and person[2]:
            d.text((x0 + 170, y + hoehe * 0.82), person[2], font=schrift(42 * fk), fill=GELB, anchor="lm")
    pop(d, B / 2, 1660, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", dauer * 0.5), fill=GELB, kontur=None)
    return img



ROT_SCHMERZ = (226, 48, 54)


def regenlauf(img: Image.Image, t: float, knie: bool = True, mx: float = B / 2 - 230, unten: float = 1416,
              hoehe: int = 640, tempo: float = 1.5) -> None:
    """Dawg-Modus: Regen von schräg vorn, die Figur läuft angestrengt dagegen an,
    auf Wunsch mit pochendem Knieschmerz am vorderen Knie."""
    d = ImageDraw.Draw(img)
    rng = random.Random(5)
    for _ in range(70):
        x0, y0, v = rng.uniform(-200, B + 200), rng.uniform(0, 1500), rng.uniform(1300, 1900)
        y = (y0 + t * v) % 1300 + 560
        x = (x0 - (y - 560) * 0.35) % (B + 200) - 100
        d.line([(x, y), (x - 18, y + 52)], fill=SOFT_BLUE, width=5)
    d.rectangle([0, unten - 6, B, unten + 8], fill=CREME)
    phase = int(t * tempo * PHASEN) % PHASEN
    fig = laeufer(phase, hoehe, "angestrengt")
    links, oben = mx - fig.width / 2, unten - fig.height
    img.alpha_composite(fig, (int(links), int(oben)))
    for i in range(3):                            # Tempo-Striche hinter der Figur
        yy = unten - 356 + i * 80
        dx = (t * 700 + i * 90) % 140
        d.line([(30 + dx, yy), (110 + dx, yy)], fill=CREME, width=9)
    if knie:                                      # Schmerzblitz am vorderen Knie (wie in laeufer() gerechnet)
        k = hoehe / 300
        q = 2 * math.pi * phase / PHASEN
        a = 0.85 * math.sin(q)
        bob = 5 * math.cos(2 * q)
        kx = links + (140 + 55 * math.sin(a)) * k
        ky = oben + (170 + bob + 55 * math.cos(a)) * k
        puls = 0.5 + 0.5 * abs(math.sin(t * 6))
        glut = Image.new("RGBA", img.size, (0, 0, 0, 0))
        dg = ImageDraw.Draw(glut)
        for r, a in ((60, 70), (42, 110), (26, 160)):          # pochender roter Schein ums Knie
            r *= 0.85 + 0.25 * puls
            dg.ellipse([kx - r, ky - r, kx + r, ky + r], fill=ROT_SCHMERZ + (int(a * (0.6 + 0.4 * puls)),))
        img.alpha_composite(glut)
        d = ImageDraw.Draw(img)
        for w in (150, 195, 240):                              # drei Zickzack-Blitze vom Knie weg nach außen
            ww = math.radians(w)
            ux, uy = math.cos(ww), math.sin(ww)
            nx, ny = -uy, ux
            r0, r1 = 66, 66 + 70 * (0.8 + 0.2 * puls)
            pts = []
            for k_ in range(4):
                f = r0 + (r1 - r0) * k_ / 3
                seite = 14 if k_ % 2 else -14
                pts.append((kx + ux * f + nx * seite, ky + uy * f + ny * seite))
            d.line(pts, fill=ROT_SCHMERZ, width=10, joint="curve")


def sz_dawghook(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook ab dem ersten Bild: die Uhr sagt „keine Bestzeit“ (rot gestempelt),
    dann Schnitt in den Regen – die Figur läuft trotzdem, „WART'S AB.“ knallt rein."""
    p = p or {}
    wechsel = float(p.get("wechsel", dauer * 0.5))
    if t < wechsel:
        img = nacht().copy()
        _uhr(img, B / 2, 940, "PROGNOSE", p.get("prognose", "3:13:00"))
        d = ImageDraw.Draw(img)
        text(d, B / 2, 520, p.get("oben", "DER DAWG FACTOR"), 120 * federn(min(1.0, (t + 0.35) / 0.35)), fill=CORAL)
        tt = t - p.get("stempel_bei", 0.9)
        if tt > 0:
            k = federn(tt / 0.25)
            stempel = Image.new("RGBA", (900, 220), (0, 0, 0, 0))
            ds = ImageDraw.Draw(stempel)
            ds.rounded_rectangle([10, 10, 890, 210], radius=26, outline=ROT_SCHMERZ, width=14)
            ds.text((450, 112), p.get("stempel", "KEINE BESTZEIT"), font=schrift(130), fill=ROT_SCHMERZ, anchor="mm")
            stempel = stempel.rotate(-9, expand=True, resample=Image.BICUBIC)
            g = max(1, int(stempel.width * (2.2 - 1.2 * k)))
            stempel = stempel.resize((g, int(stempel.height * g / stempel.width)))
            img.alpha_composite(stempel, (int(B / 2 - stempel.width / 2), int(1440 - stempel.height / 2)))
        return img
    tt = t - wechsel
    img = nacht().copy()
    regenlauf(img, tt, knie=p.get("knie", False), mx=B / 2 - 40, hoehe=700)
    d = ImageDraw.Draw(img)
    oben = p.get("oben", "DER DAWG FACTOR")
    og = min(120, 120 * 980 / max(1, schrift(120).getlength(oben)))
    text(d, B / 2, 520, oben, og * federn(min(1.0, (t + 0.3) / 0.3)), fill=CORAL)
    zittern = 12 * math.sin(tt * 55) * max(0.0, 1 - tt / 0.35)
    tz = tt - p.get("zeile_bei", 0.15)
    zittern = 12 * math.sin(tz * 55) * max(0.0, 1 - tz / 0.35) if tz > 0 else 0
    pop(d, B / 2 + zittern, 700, p.get("zeile", "WART'S AB."), p.get("zeile_g", 190), tz, fill=CREME)
    return img



# --- Fahrplan (30.11.2026): Zeitstrahl bis zum Start mit gezeichnetem Essen ---

HONIG, BROT, BANANE_G = (236, 168, 48), (214, 160, 98), (250, 214, 74)


def _essen(d: ImageDraw.ImageDraw, art: str, cx: float, cy: float, k: float = 1.0) -> None:
    """Kleines Essens-Symbol (ca. 120 px breit): teller, pasta, brot, banane, baer, gel."""
    r = 58 * k
    if art in ("pasta", "teller", "brot"):
        d.ellipse([cx - r, cy - r * 0.62, cx + r, cy + r * 0.62], fill=CREME, outline=MIDNIGHT, width=6)
    if art == "pasta":
        for i in range(7):
            x0 = cx - 34 * k + (i % 4) * 22 * k
            y0 = cy - 14 * k + (i // 4) * 18 * k
            d.arc([x0 - 12 * k, y0 - 9 * k, x0 + 12 * k, y0 + 9 * k], 0, 300, fill=BANANE_G, width=int(7 * k))
    elif art == "teller":
        for i, (dx, dy) in enumerate(((-22, -6), (4, 4), (24, -8), (-6, 14))):
            d.ellipse([cx + dx * k - 13 * k, cy + dy * k - 9 * k, cx + dx * k + 13 * k, cy + dy * k + 9 * k],
                      fill=(BROT, BANANE_G, CORAL, GRUEN)[i])
    elif art == "brot":
        d.rounded_rectangle([cx - 36 * k, cy - 26 * k, cx + 36 * k, cy + 18 * k], radius=int(16 * k), fill=BROT,
                            outline=MIDNIGHT, width=5)
        for dx in (-18, 0, 18):
            d.ellipse([cx + dx * k - 9 * k, cy - 12 * k, cx + dx * k + 9 * k, cy + 4 * k], fill=(250, 238, 190),
                      outline=MIDNIGHT, width=3)
        d.polygon([(cx + 24 * k, cy - 26 * k), (cx + 32 * k, cy - 6 * k), (cx + 16 * k, cy - 6 * k)], fill=HONIG)
    elif art == "banane":
        d.arc([cx - 60 * k, cy - 70 * k, cx + 50 * k, cy + 30 * k], 25, 155, fill=MIDNIGHT, width=int(30 * k))
        d.arc([cx - 56 * k, cy - 66 * k, cx + 46 * k, cy + 26 * k], 28, 152, fill=BANANE_G, width=int(20 * k))
        d.ellipse([cx + 34 * k, cy - 18 * k, cx + 46 * k, cy - 6 * k], fill=MIDNIGHT)
    elif art == "baer":
        for i, (dx, farbe) in enumerate(((-36, CORAL), (0, GRUEN), (36, GELB))):
            x, y = cx + dx * k, cy + (6 if i % 2 else -4) * k
            d.ellipse([x - 15 * k, y - 4 * k, x + 15 * k, y + 30 * k], fill=farbe, outline=MIDNIGHT, width=3)
            d.ellipse([x - 12 * k, y - 26 * k, x + 12 * k, y - 2 * k], fill=farbe, outline=MIDNIGHT, width=3)
            for ox in (-9, 9):
                d.ellipse([x + ox * k - 5 * k, y - 30 * k, x + ox * k + 5 * k, y - 20 * k], fill=farbe,
                          outline=MIDNIGHT, width=2)
    elif art == "gel":
        d.polygon([(cx - 26 * k, cy - 40 * k), (cx + 26 * k, cy - 40 * k), (cx + 30 * k, cy + 36 * k),
                   (cx - 30 * k, cy + 36 * k)], fill=SOFT_BLUE, outline=MIDNIGHT)
        d.rectangle([cx - 10 * k, cy - 52 * k, cx + 10 * k, cy - 40 * k], fill=MIDNIGHT)
        d.text((cx, cy), "GEL", font=schrift(30 * k), fill=MIDNIGHT, anchor="mm")


def sz_fahrplan(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zeitstrahl von oben nach unten: [[Zeit, Essen, Symbol], …], jede Station poppt bei `bei` auf,
    die gerade gesprochene ist hervorgehoben."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 470, p.get("titel", "DEIN FAHRPLAN"), p.get("titel_g", 104), t - 0.05, fill=CORAL)
    stationen = p.get("stationen", [])
    n = max(1, len(stationen))
    bei = _zeitpunkte(p, n, dauer, 0.05, 0.85)
    oben, unten = 600, 1560
    schritt = (unten - oben) / n
    lx = 200
    jetzt = max([i for i, b in enumerate(bei) if t >= b] or [-1])
    if jetzt >= 0:
        ende = oben + schritt * (jetzt + 0.5)
        d.line([(lx, oben + schritt * 0.5), (lx, ende)], fill=CORAL, width=10)
    for i, (zeit, essen, art) in enumerate(stationen):
        tt = t - bei[i]
        if tt <= 0:
            continue
        k = federn(tt / 0.3)
        y = oben + schritt * (i + 0.5)
        aktiv = i == jetzt
        r = (30 if aktiv else 22) * k
        d.ellipse([lx - r - 6, y - r - 6, lx + r + 6, y + r + 6], fill=MIDNIGHT)
        d.ellipse([lx - r, y - r, lx + r, y + r], fill=CORAL if aktiv else SOFT_BLUE)
        d.text((lx + 70, y - 30), zeit, font=schrift(54 * k), fill=CORAL if aktiv else SOFT_BLUE, anchor="lm")
        d.text((lx + 70, y + 28), essen, font=schrift(62 * k), fill=CREME, anchor="lm")
        _essen(d, art, 950, y, 1.3 * k * (1.12 if aktiv else 1.0))
    return img



# --- Höhenmeter (30.11.2026): Berg mit Läufer, Energiekurve nach Minetti 2002 ---

def minetti(i: float) -> float:
    """Energiekosten des Laufens in J/kg/m bei Steigung i (0.1 = 10 %), Minetti et al. 2002."""
    return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6


def sz_berg(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Der Läufer kämpft sich einen Hang hinauf. Optional eine Tempo-Anzeige, die von
    `pace_von` auf `pace_bis` (Sekunden je km) läuft, und ein Schild mit der Steigung."""
    p = p or {}
    img = Image.new("RGBA", (B, H), HIMMEL + (255,))
    d = ImageDraw.Draw(img)
    for x0, y0, r in ((200, 330, 150), (820, 250, 180)):
        x = (x0 - t * 14) % 1400 - 150
        for dx, dr in ((0, 0), (r * 0.7, -30), (-r * 0.7, -40)):
            d.ellipse([x + dx - r - dr, y0 - (r + dr) * 0.55, x + dx + r + dr, y0 + (r + dr) * 0.55], fill=CREME)
    # Hang: von links unten nach rechts oben (überhöht gezeichnet)
    x1, y1, x2, y2 = -40, 1500, B + 40, 900
    d.polygon([(x1, y1), (x2, y2), (x2, H), (x1, H)], fill=HUEGEL_2)
    d.line([(x1, y1), (x2, y2)], fill=MIDNIGHT, width=14)
    winkel = math.degrees(math.atan2(y1 - y2, x2 - x1))
    # Höhenlinien im Hang
    for k in range(1, 5):
        yy = k * 130
        d.line([(x1, y1 + yy), (x2, y2 + yy)], fill=HUEGEL_1, width=6)
    f = t / max(0.1, dauer)
    lx = 200 + 330 * weich(f)
    ly = y1 + (y2 - y1) * (lx - x1) / (x2 - x1)
    fig = lauf(t, tempo=p.get("tempo", 1.3), hoehe=440, mund="angestrengt").rotate(winkel, resample=Image.BICUBIC,
                                                                                 expand=True)
    img.alpha_composite(fig, (int(lx - fig.width / 2), int(ly - fig.height * 0.83)))
    d = ImageDraw.Draw(img)
    # Schild mit der Steigung oben am Hang
    schild = p.get("schild", "")
    if schild:
        sx = 900
        sy = y1 + (y2 - y1) * (sx - x1) / (x2 - x1)
        d.rectangle([sx - 7, sy - 210, sx + 7, sy], fill=MIDNIGHT)
        d.polygon([(sx - 110, sy - 150), (sx, sy - 330), (sx + 110, sy - 150)], fill=CREME, outline=CORAL)
        d.line([(sx - 110, sy - 150), (sx, sy - 330), (sx + 110, sy - 150), (sx - 110, sy - 150)], fill=CORAL, width=14)
        d.text((sx, sy - 205), schild, font=schrift(60), fill=MIDNIGHT, anchor="mm")
    pop(d, B / 2, 500, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=CORAL)
    if p.get("pace_bis"):
        von, bis = float(p.get("pace_von", 300)), float(p["pace_bis"])
        a = weich((t - p.get("pace_bei", dauer * 0.3)) / max(0.5, dauer * 0.35))
        wert = von + (bis - von) * a
        d.rounded_rectangle([110, 600, 600, 810], radius=40, fill=MIDNIGHT, outline=CORAL, width=8)
        d.text((355, 648), "TEMPO PRO KM", font=schrift(46), fill=SOFT_BLUE, anchor="mm")
        d.text((355, 735), f"{int(wert // 60)}:{int(wert % 60):02d}", font=schrift(130),
               fill=CORAL if a > 0.05 else CREME, anchor="mm")
    pop(d, B / 2, 1660, p.get("zeile", ""), p.get("g", 84), t - dauer * 0.5, fill=CREME)
    return img


def sz_kurve(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Energie je Kilometer über der Steigung (−40 % bis +30 %), nach Minetti 2002:
    die Kurve zeichnet sich von rechts (bergauf) nach links (bergab), das Minimum bei −20 % leuchtet."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 470, p.get("titel", "ENERGIE PRO KILOMETER"), p.get("titel_g", 92), t - 0.05, fill=CORAL)
    links, rechts, oben, unten = 110, 980, 620, 1330
    i0, i1, c1 = -0.40, 0.30, minetti(0.30)
    X = lambda i: links + (i - i0) / (i1 - i0) * (rechts - links)
    Y = lambda c: unten - c / c1 * (unten - oben)
    d.line([(links, unten), (rechts, unten)], fill=CREME, width=8)
    d.line([(X(0), unten + 14), (X(0), oben)], fill=(60, 96, 120), width=5)
    d.text((X(0), unten + 56), "FLACH", font=schrift(46), fill=CREME, anchor="mm")
    d.text((X(-0.26), unten + 56), "BERGAB", font=schrift(46), fill=SOFT_BLUE, anchor="mm")
    d.text((X(0.18), unten + 56), "BERGAUF", font=schrift(46), fill=SOFT_BLUE, anchor="mm")
    # Kurve: erst von flach nach rechts, dann nach links
    a = weich(t / max(0.5, dauer * 0.3))
    b = weich((t - p.get("bergab_bei", dauer * 0.25)) / max(0.5, dauer * 0.3))
    pts = [(X(i / 200), Y(minetti(i / 200))) for i in range(int(i0 * 200), int(i1 * 200) + 1)]
    null = -int(i0 * 200)
    rechts_pts = pts[null:null + max(2, int((len(pts) - null) * a))]
    d.line(rechts_pts, fill=CORAL, width=14, joint="curve")
    if b > 0:
        links_pts = pts[max(0, null - int(null * b)):null + 1]
        if len(links_pts) > 1:
            d.line(links_pts, fill=GRUEN, width=14, joint="curve")
    d.ellipse([X(0) - 18, Y(minetti(0)) - 18, X(0) + 18, Y(minetti(0)) + 18], fill=CREME, outline=MIDNIGHT, width=5)
    if a > 0.6:
        x10, y10 = X(0.10), Y(minetti(0.10))
        d.ellipse([x10 - 16, y10 - 16, x10 + 16, y10 + 16], fill=CORAL, outline=CREME, width=5)
        d.text((x10 + 40, y10 + 10), "+10 %", font=schrift(64), fill=CORAL, anchor="lm")
        d.text((x10 + 40, y10 + 64), "2/3 mehr", font=schrift(44), fill=CREME, anchor="lm")
    tm = t - p.get("minimum_bei", dauer * 0.5)
    if tm > 0:
        k = federn(tm / 0.35)
        xm, ym = X(-0.20), Y(minetti(-0.20))
        r = 26 * k * (1 + 0.15 * math.sin(t * 7))
        d.ellipse([xm - r - 6, ym - r - 6, xm + r + 6, ym + r + 6], fill=MIDNIGHT)
        d.ellipse([xm - r, ym - r, xm + r, ym + r], fill=GELB)
        d.text((xm, ym - 90 * k), "−20 %", font=schrift(84 * k), fill=GELB, anchor="mm")
        d.text((xm, ym - 160 * k), "AM SPARSAMSTEN", font=schrift(44 * k), fill=CREME, anchor="mm")
    ts = t - p.get("steil_bei", dauer * 0.7)
    if ts > 0:
        xs, ys = X(-0.36), Y(minetti(-0.36))
        pop(d, xs + 30, ys + 80, "BREMSEN!", 60, ts, fill=CORAL, kontur=None)
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 72), t - dauer * 0.75, fill=CREME, kontur=None)
    pop(d, B / 2, 1570, p.get("klein", ""), 44, t - 0.3, fill=SOFT_BLUE, kontur=None)
    return img


# --- Wind (01.12.2026): Gegenwind, Rückenwind, Windschatten ---

def sz_wind(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Der Läufer im Wind: Striche ziehen von vorn (`richtung` "gegen") oder von hinten
    ("rueck") durchs Bild, je stärker (`staerke` 1–3), desto mehr und schneller, und er
    lehnt sich hinein. `schatten`: ein zweiter Läufer läuft einen Meter davor, dahinter
    ist es windstill. `box`: bis zu zwei Zeilen [[Name, Wert], …], die nacheinander aufspringen."""
    p = p or {}
    img = Image.new("RGBA", (B, H), HIMMEL + (255,))
    d = ImageDraw.Draw(img)
    gegen = p.get("richtung", "gegen") != "rueck"
    staerke = float(p.get("staerke", 2))
    if p.get("staerke_bis"):
        staerke += (float(p["staerke_bis"]) - staerke) * weich((t - p.get("staerke_bei", dauer * 0.3)) / 0.8)
    boden = 1420
    d.rectangle([0, boden, B, H], fill=HUEGEL_2)
    d.line([(0, boden), (B, boden)], fill=MIDNIGHT, width=14)
    for i in range(8):                                  # Bodenmarken laufen nach hinten weg
        x = (i * 190 - t * 420) % (B + 190) - 95
        d.line([(x, boden + 70), (x + 80, boden + 70)], fill=HUEGEL_1, width=8)
    schatten = bool(p.get("schatten"))
    mx = B / 2 - (150 if schatten else 40)
    vx = mx + 330                                       # der Vordermann
    rng = random.Random(11)
    for _ in range(int(14 + 16 * staerke)):
        x0, y, v, l = rng.uniform(0, B + 300), rng.uniform(640, boden - 40), rng.uniform(700, 1100), rng.uniform(90, 220)
        v *= 0.6 + 0.4 * staerke
        x = (x0 - t * v) % (B + 300) - 150 if gegen else (x0 + t * v) % (B + 300) - 150
        if schatten and boden - 520 < y and mx - 260 < x < vx + 60:
            continue                                    # im Windschatten ist Ruhe
        d.line([(x, y), (x + l, y)], fill=WEISS, width=6)
    neigung = (-5 * staerke if gegen else -2) if not schatten else -2
    fig = lauf(t, tempo=p.get("tempo", 1.3), hoehe=520,
               mund=p.get("mund", "angestrengt" if gegen and not schatten else "laecheln"))
    fig = fig.rotate(neigung, resample=Image.BICUBIC, expand=True)
    if schatten:
        vorn = lauf(t + 0.21, tempo=p.get("tempo", 1.3), hoehe=520, mund="angestrengt").rotate(
            -9, resample=Image.BICUBIC, expand=True)
        img.alpha_composite(vorn, (int(vx - vorn.width / 2), int(boden - vorn.height * 0.97)))
    img.alpha_composite(fig, (int(mx - fig.width / 2), int(boden - fig.height * 0.97)))
    d = ImageDraw.Draw(img)
    if schatten:
        ty = boden + 96
        tt = t - p.get("meter_bei", dauer * 0.35)
        if tt > 0:
            d.line([(mx, ty), (vx, ty)], fill=CREME, width=8)
            for x in (mx, vx):
                d.line([(x, ty - 22), (x, ty + 22)], fill=CREME, width=8)
            pop(d, (mx + vx) / 2, ty + 58, "1 METER", 60, tt, fill=CREME, kontur=None)
    pop(d, B / 2, 500, p.get("titel", ""), p.get("titel_g", 100), t - 0.05, fill=CORAL)
    box = p.get("box") or []
    for i, (name, wert) in enumerate(box[:2]):
        tb = t - _zeitpunkte({"bei": p.get("box_bei")}, len(box), dauer, 0.25, 0.6)[i]
        if tb <= 0:
            continue
        k = federn(min(1.0, tb / 0.3))
        cx, cy = (300, 760) if i == 0 else (780, 760)
        bw, bh = 400 * k, 200 * k
        d.rounded_rectangle([cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2], radius=40, fill=MIDNIGHT,
                            outline=CORAL if i else SOFT_BLUE, width=8)
        d.text((cx, cy - 48 * k), name, font=schrift(46 * k), fill=SOFT_BLUE, anchor="mm")
        d.text((cx, cy + 34 * k), wert, font=schrift(118 * k), fill=CORAL if i else CREME, anchor="mm")
    pop(d, B / 2, 1680, p.get("zeile", ""), p.get("g", 72), t - p.get("zeile_bei", dauer * 0.45), fill=CREME)
    pop(d, B / 2, 1770, p.get("klein", ""), 44, t - 0.3, fill=SOFT_BLUE, kontur=None)
    return img


# --- Temperatur (01.12.2026): Tempo über der Lufttemperatur, El Helou et al. 2012 ---

def sz_temp(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Tempo über der Temperatur (−5 bis 30 °C) als umgekehrtes U, grünes Band = Optimum.
    `gross`: nur eine große Gradzahl, die von `marke_von` nach `marke_bis` läuft (Hook).
    Sonst: Kurve (`kurve_bei`), Band `band` [von, bis] (`band_bei`), Marke auf der Kurve."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 470, p.get("titel", ""), p.get("titel_g", 92), t - 0.05, fill=CORAL)
    von, bis = p.get("marke_von"), p.get("marke_bis")
    grad = None
    if von is not None:
        a = weich((t - p.get("marke_bei", 0.3)) / max(0.4, p.get("marke_dauer", dauer * 0.6)))
        grad = von + ((bis if bis is not None else von) - von) * a
    if p.get("gross"):
        # Thermometer links, große Zahl rechts
        x, oben, unten = 250, 640, 1300
        d.rounded_rectangle([x - 46, oben - 30, x + 46, unten], radius=46, fill=(0, 22, 36), outline=CREME, width=8)
        d.ellipse([x - 96, unten - 60, x + 96, unten + 132], fill=(0, 22, 36), outline=CREME, width=8)
        anteil = (grad + 5) / 35
        farbe = CORAL if grad > 15 else (GRUEN if grad >= 4 else SOFT_BLUE)
        d.ellipse([x - 74, unten - 38, x + 74, unten + 110], fill=farbe)
        d.rounded_rectangle([x - 24, unten - (unten - oben) * anteil, x + 24, unten + 20], radius=24, fill=farbe)
        for g in range(0, 31, 10):
            y = unten - (unten - oben) * (g + 5) / 35
            d.line([(x + 60, y), (x + 100, y)], fill=CREME, width=6)
            d.text((x + 118, y), str(g), font=schrift(46), fill=SOFT_BLUE, anchor="lm")
        d.text((690, 900), f"{grad:.0f}°", font=schrift(360), fill=farbe, anchor="mm", stroke_width=10, stroke_fill=MIDNIGHT)
        if p.get("frage", True):
            pop(d, 690, 1140, "?", 200, t - p.get("frage_bei", dauer * 0.55), fill=CREME, kontur=None)
    else:
        links, rechts, oben, unten = 120, 970, 640, 1300
        g0, g1, opt = -5.0, 30.0, 7.0
        X = lambda g: links + (g - g0) / (g1 - g0) * (rechts - links)
        Y = lambda g: oben + 60 + ((g - opt) / 23.0) ** 2 * (unten - oben - 120)
        band = p.get("band")
        tb = t - p.get("band_bei", dauer * 0.35)
        if band and tb > 0:
            k = weich(tb / 0.5)
            d.rectangle([X(band[0]), unten - (unten - oben) * k, X(band[1]), unten], fill=(24, 84, 76))
            if k > 0.9:
                d.text(((X(band[0]) + X(band[1])) / 2, oben - 44), f"{band[0]}–{band[1]} °C", font=schrift(72), fill=GRUEN, anchor="mm")
        d.line([(links, unten), (rechts, unten)], fill=CREME, width=8)
        for g in range(0, 31, 10):
            d.line([(X(g), unten), (X(g), unten + 18)], fill=CREME, width=6)
            d.text((X(g), unten + 58), f"{g}°", font=schrift(50), fill=SOFT_BLUE, anchor="mm")
        d.text((links - 10, oben - 10), "SCHNELL", font=schrift(40), fill=SOFT_BLUE, anchor="lm")
        d.text((links - 10, unten - 34), "LANGSAM", font=schrift(40), fill=SOFT_BLUE, anchor="lm")
        a = weich((t - p.get("kurve_bei", 0.2)) / max(0.5, p.get("kurve_dauer", dauer * 0.35)))
        pts = [(X(g0 + i * (g1 - g0) / 140), Y(g0 + i * (g1 - g0) / 140)) for i in range(141)]
        teil = pts[:max(2, int(len(pts) * a))]
        d.line(teil, fill=CORAL, width=14, joint="curve")
        if grad is not None and t > p.get("marke_bei", 0.3) - 0.05:
            xm, ym = X(grad), Y(grad)
            r = 26 * (1 + 0.12 * math.sin(t * 7))
            farbe = GELB
            d.ellipse([xm - r - 6, ym - r - 6, xm + r + 6, ym + r + 6], fill=MIDNIGHT)
            d.ellipse([xm - r, ym - r, xm + r, ym + r], fill=farbe)
            d.text((xm, ym + 84), f"{grad:.0f} °C", font=schrift(72), fill=farbe, anchor="mm", stroke_width=6, stroke_fill=MIDNIGHT)
    pop(d, B / 2, 1470, p.get("zeile", ""), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.6), fill=CREME, kontur=None)
    pop(d, B / 2, 1560, p.get("klein", ""), 44, t - 0.3, fill=SOFT_BLUE, kontur=None)
    return img


# --- Verlauf über Tage (02.12.2026): Muskelkater – Schmerz über den Tagen nach der Belastung ---

def sz_verlauf(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Schmerz über den Tagen (Training, Tag 1 … Tag 5): Kurve mit Gipfel bei Tag `gipfel` (Vorgabe 2).
    `tag_bis`: bis zu welchem Tag die Kurve gezeichnet wird (`kurve_bei`, `kurve_dauer`),
    `band`: Gipfel 48–72 h hervorheben, `zweite`: flache zweite Kurve („2. Mal“, `zweite_bei`),
    `marken`: [[Tag, Text, Einsatz in s], …] als Punkt mit Beschriftung."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 470, p.get("titel", ""), p.get("titel_g", 92), t - 0.05, fill=CORAL)
    links, rechts, oben, unten = 130, 970, p.get("oben", 660), p.get("unten", 1280)
    X = lambda tag: links + tag / 5.2 * (rechts - links)
    gipfel = p.get("gipfel", 2.0)
    f = lambda tag, h=1.0: h * (tag / gipfel) ** 2.2 * math.exp(2.2 * (1 - tag / gipfel))
    Y = lambda w: unten - 20 - w * (unten - oben - 60)
    if p.get("band") and t > p.get("band_bei", 0.3):
        k = weich((t - p.get("band_bei", 0.3)) / 0.5)
        d.rectangle([X(gipfel - 0.4), unten - (unten - oben) * k, X(gipfel + 0.4), unten], fill=(70, 44, 60))
        if k > 0.9:
            d.text((X(gipfel), unten - 40), p.get("band_text", ""), font=schrift(48), fill=CREME, anchor="mm")
    d.line([(links, unten), (rechts, unten)], fill=CREME, width=8)
    for tag in range(6):
        d.line([(X(tag), unten), (X(tag), unten + 18)], fill=CREME, width=6)
        d.text((X(tag), unten + 58), "SPORT" if tag == 0 else f"TAG {tag}", font=schrift(44), fill=CORAL if tag == 0 else SOFT_BLUE, anchor="mm")
    d.text((links - 20, oben - 20), "SCHMERZ", font=schrift(40), fill=SOFT_BLUE, anchor="lm")
    bis = p.get("tag_bis", 5.2)
    a = weich((t - p.get("kurve_bei", 0.2)) / max(0.5, p.get("kurve_dauer", dauer * 0.5)))
    von = p.get("tag_von", 0.0)
    if p.get("stetig"):                       # gleichmäßig über die ganze Szene, ohne Halt am Szenenwechsel
        a = max(0.0, min(1.0, t / max(0.1, dauer)))
    ende = von + (bis - von) * a
    n = max(2, int(ende * 40))
    pts = [(X(i / 40), Y(f(i / 40))) for i in range(n + 1)]
    d.line(pts, fill=CORAL, width=14, joint="curve")
    xm, ym = pts[-1]
    if a < 1 or p.get("punkt", True):
        d.ellipse([xm - 22, ym - 22, xm + 22, ym + 22], fill=GELB, outline=MIDNIGHT, width=5)
    tz = t - p.get("zweite_bei", dauer * 0.4)
    if p.get("zweite") and tz > 0:
        b = weich(tz / max(0.5, p.get("zweite_dauer", 1.2)))
        pts2 = [(X(i / 40), Y(f(i / 40, 0.35))) for i in range(max(2, int(5.2 * 40 * b)) + 1)]
        d.line(pts2, fill=GRUEN, width=14, joint="curve")
        if b > 0.6:
            d.text((X(gipfel + 1.0), Y(f(gipfel + 1.0)) - 60), "1. MAL", font=schrift(56), fill=CORAL, anchor="lm")
            d.text((X(gipfel + 0.8), Y(f(gipfel + 0.8, 0.35)) + 60), "2. MAL", font=schrift(56), fill=GRUEN, anchor="lm")
    for tag, wort, bei in p.get("marken", []):
        tt = t - bei
        if tt > 0:
            k = federn(tt / 0.35)
            x, y = X(tag), Y(f(tag))
            d.ellipse([x - 20 * k, y - 20 * k, x + 20 * k, y + 20 * k], fill=CREME, outline=MIDNIGHT, width=5)
            d.text((x, y - 70 * k), wort, font=schrift(60 * k), fill=CREME, anchor="mm", stroke_width=6, stroke_fill=MIDNIGHT)
    for pf in p.get("pfeile", []):
        tag, kopf, unter, bei, lx, ly = pf[:6]
        sk = pf[6] if len(pf) > 6 else 1.0             # 7. Wert: Maßstab des Kastens (0,6 = klein)
        tt = t - bei
        if p.get("stetig"):                         # Kasten kommt, wenn die Linie seinen Punkt erreicht
            tt = 9.0 if tag <= von else t - (tag - von) / max(0.01, bis - von) * dauer
        if tt <= 0:
            continue
        kk = weich(tt / 0.3)
        px, py = X(tag), Y(f(tag))
        dx, dy = px - lx, py - ly
        lang = math.hypot(dx, dy) or 1
        ux, uy = dx / lang, dy / lang
        ab = 30 * sk
        ex, ey = lx + dx * kk - ux * ab, ly + dy * kk - uy * ab
        d.line([(lx, ly), (ex, ey)], fill=GELB, width=max(5, int(8 * sk)))
        if kk > 0.95:
            for w in (2.6, -2.6):
                wk = math.atan2(uy, ux) + w / 6
                d.line([(ex, ey), (ex - 34 * sk * math.cos(wk), ey - 34 * sk * math.sin(wk))], fill=GELB,
                       width=max(5, int(8 * sk)))
            d.ellipse([px - 16, py - 16, px + 16, py + 16], fill=GELB, outline=MIDNIGHT, width=5)
        g1, g2 = 60 * sk, 40 * sk
        bk = schrift(g1).getlength(kopf)
        bu = schrift(g2).getlength(unter) if unter else 0
        bw = max(bk, bu) / 2 + 26 * sk
        hh = (76 if unter else 48) * sk
        d.rounded_rectangle([lx - bw, ly - hh, lx + bw, ly + hh], radius=int(22 * sk), fill=MIDNIGHT, outline=GELB,
                            width=max(3, int(5 * sk)))
        d.text((lx, ly - (24 * sk if unter else 0)), kopf, font=schrift(g1), fill=GELB, anchor="mm")
        if unter:
            d.text((lx, ly + 34 * sk), unter, font=schrift(g2), fill=CREME, anchor="mm")
    py0 = p.get("punkte_y", unten + 150)
    for i, (wort, bei) in enumerate(p.get("punkte", [])):
        tt = t - bei
        if tt <= 0:
            continue
        kk = weich(tt / 0.3)
        y = py0 + i * p.get("punkte_abstand", 74)
        x = 100 - 40 * (1 - kk)
        d.ellipse([x - 26, y - 26, x + 26, y + 26], fill=CORAL, outline=MIDNIGHT, width=4)
        d.text((x, y - 2), str(i + 1), font=schrift(38), fill=WEISS, anchor="mm")
        d.text((x + 46, y), wort, font=schrift(p.get("punkte_g", 44)), fill=CREME, anchor="lm")
    pop(d, B / 2, 1460, p.get("zeile", ""), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.6), fill=CREME, kontur=None)
    pop(d, B / 2, 1550, p.get("klein", ""), 44, t - 0.3, fill=SOFT_BLUE, kontur=None)
    return img


def sz_hilft(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Liste untereinander mit Haken oder Kreuz: `eintraege` [[Text, "ja"|"nein"], …],
    Einsatz je Zeile in `bei` (Sekunden), sonst gleichmäßig."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 480, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=CORAL)
    eintraege = p.get("eintraege", [])
    n = max(1, len(eintraege))
    bei = p.get("bei") or [0.3 + i * (dauer - 0.8) / n for i in range(n)]
    abstand = min(190, 840 / n)
    oben = 1040 - n * abstand / 2          # senkrecht mittig, auch bei zwei Zeilen
    for i, (wort, art) in enumerate(eintraege):
        tt = t - bei[i]
        if tt <= 0:
            continue
        k = federn(tt / 0.3)
        y = oben + abstand * (i + 0.5)
        ja = art == "ja"
        farbe = GRUEN if ja else CORAL
        cx, r = 200, 46 * k
        d.ellipse([cx - r, y - r, cx + r, y + r], fill=farbe, outline=MIDNIGHT, width=6)
        if ja:
            d.line([(cx - 22 * k, y + 2 * k), (cx - 6 * k, y + 18 * k), (cx + 24 * k, y - 18 * k)], fill=WEISS, width=10, joint="curve")
        else:
            d.line([(cx - 18 * k, y - 18 * k), (cx + 18 * k, y + 18 * k)], fill=WEISS, width=10)
            d.line([(cx - 18 * k, y + 18 * k), (cx + 18 * k, y - 18 * k)], fill=WEISS, width=10)
        d.text((290, y), wort, font=schrift(p.get("g", 88) * k), fill=CREME if ja else SOFT_BLUE, anchor="lm",
               stroke_width=6, stroke_fill=MIDNIGHT)
    pop(d, B / 2, 1500, p.get("klein", ""), p.get("klein_g", 44), t - p.get("klein_bei", 0.3), fill=p.get("klein_farbe") == "coral" and CORAL or SOFT_BLUE, kontur=None)
    return img


def sz_kalender(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook mit Abreißkalender: Die Figur hält den Kalender, das Blatt springt durch `blaetter`
    ([[Zahl auf dem Blatt, Etikett, Schmerz 0–1], …], Einsatz in `bei`), rechts steigt die
    Schmerz-Säule mit; unten die Frage (`zeile`)."""
    p = p or {}
    img = tag(t * 0.25)
    d = ImageDraw.Draw(img)
    blaetter = p.get("blaetter", [["0", "LAUFTAG", 0.06], ["1", "TAG 1", 0.45], ["2", "TAG 2", 1.0]])
    bei = p.get("bei") or [i * dauer * 0.3 for i in range(len(blaetter))]
    i = max([k for k, b in enumerate(bei) if t >= b] or [0])
    seit = t - bei[i]
    hopp = 1 + 0.06 * max(0.0, 1 - seit / 0.25)                 # kurzer Ruck beim Umblättern
    aufkleben(img, M.figur("kalender", int(780 * hopp), text=blaetter[i][0]), B / 2 - 150, 1420)
    pop(d, B / 2, 480, p.get("titel", "MUSKELKATER"), p.get("titel_g", 130), t - 0.05, fill=CORAL)
    # Etikett des Tages über der Figur
    text(d, B / 2 - 150, 640, blaetter[i][1], 84 * federn(seit / 0.25), fill=CREME)
    # Schmerz-Säule rechts
    x0, x1, oben, unten = 850, 930, 720, 1380
    vor = blaetter[i - 1][2] if i else 0.0
    stand = vor + (blaetter[i][2] - vor) * weich(seit / 0.35)
    d.rounded_rectangle([x0 - 8, oben - 8, x1 + 8, unten + 8], radius=48, fill=MIDNIGHT)
    d.rounded_rectangle([x0, oben, x1, unten], radius=40, fill=(214, 230, 238))
    farbe = SOFT_BLUE if stand < 0.25 else (GELB if stand < 0.7 else CORAL)
    y = unten - (unten - oben) * stand
    d.rounded_rectangle([x0, min(y, unten - 40), x1, unten], radius=40, fill=farbe)
    text(d, (x0 + x1) / 2, oben - 60, "SCHMERZ", 52, fill=CREME)
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", bei[-1] + 0.2), fill=CREME)
    return img


def sz_ziel(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zieleinlauf: Der Läufer rennt bei kühlem Wetter durchs Zielband, die Uhr läuft –
    beim Durchlauf (`ziel_bei`, Anteil der Dauer) bleibt sie stehen und „NEUE BESTZEIT“ springt auf.
    `grad` = Anzeige am Thermometer, `titel`, `uhr_von`/`uhr_bis` (Sekunden), `zeile`."""
    p = p or {}
    zb = dauer * p.get("ziel_bei", 0.55)
    img = tag(t * 0.9, tempo=1.6)
    d = ImageDraw.Draw(img)
    # Zielbogen wandert von rechts herein und bleibt hinter dem Läufer stehen
    bx = 1500 - (1500 - 420) * weich(t / zb)
    for x in (bx - 250, bx + 250):
        d.rounded_rectangle([x - 22, 760, x + 22, 1410], radius=12, fill=CREME, outline=MIDNIGHT, width=8)
    d.rounded_rectangle([bx - 300, 700, bx + 300, 850], radius=26, fill=CORAL, outline=MIDNIGHT, width=10)
    d.text((bx, 775), "ZIEL", font=schrift(110), fill=CREME, anchor="mm")
    durch = t >= zb
    if not durch:                                   # Zielband
        d.line([(bx - 228, 1150), (bx + 228, 1150)], fill=GELB, width=14)
    aufkleben(img, lauf(t, 2.0, hoehe=620, mund="laecheln"), 420, 1416)
    pop(d, B / 2, 470, p.get("titel", "KÜHL + GUTES GEFÜHL"), p.get("titel_g", 104), t - 0.05, fill=CORAL)
    # Thermometer-Marke links
    d.rounded_rectangle([60, 880, 290, 1010], radius=40, fill=MIDNIGHT, outline=GRUEN, width=8)
    d.text((175, 945), p.get("grad", "7 °C"), font=schrift(84), fill=GRUEN, anchor="mm")
    # Uhr rechts
    a, b_ = p.get("uhr_von", 3 * 3600 + 58 * 60 + 40), p.get("uhr_bis", 3 * 3600 + 58 * 60 + 52)
    sek = int(a + (b_ - a) * min(1.0, t / zb))
    zeit = f"{sek // 3600}:{sek % 3600 // 60:02d}:{sek % 60:02d}"
    d.rounded_rectangle([690, 880, 1030, 1010], radius=40, fill=MIDNIGHT, outline=GELB if durch else CREME, width=8)
    d.text((860, 945), zeit, font=schrift(84), fill=GELB if durch else CREME, anchor="mm")
    if durch:
        rng = random.Random(11)
        for i in range(40):
            x = rng.uniform(40, B - 40)
            y = (rng.uniform(-300, 700) + (t - zb) * rng.uniform(300, 560)) % 1450
            w = rng.uniform(0, 3.1) + t * 4
            farbe = (CORAL, CREME, GELB, GRUEN)[i % 4]
            d.line([(x - 15 * math.cos(w), y - 15 * math.sin(w)), (x + 15 * math.cos(w), y + 15 * math.sin(w))],
                   fill=farbe, width=11)
        pop(d, B / 2, 620, p.get("stempel", "NEUE BESTZEIT!"), 120, t - zb, fill=GELB)
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 84), t - dauer * 0.25, fill=CREME)
    return img


def sz_treppe(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Treppe: Stufen wachsen nacheinander (`stufen` [[Text auf der Stufe, Wert, Schild darüber], …]),
    der Läufer steht jeweils auf der neuesten; `titel`, `zeile`, `klein`."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    stufen = p.get("stufen", [])
    n = max(1, len(stufen))
    hoechst = max([s_[1] for s_ in stufen] or [1])
    tief = p.get("sockel", min([s_[1] for s_ in stufen] or [0]) * 0.75)
    boden, voll = 1330, 560
    links, rechts = 90, B - 90
    bw = (rechts - links) / n
    pop(d, B / 2, 430, p.get("titel", ""), p.get("titel_g", 96), t - 0.05, fill=CORAL)
    takt = p.get("takt", dauer * 0.8 / n)
    oben_auf = None
    for i, st in enumerate(stufen):
        tt = t - 0.2 - i * takt
        if tt <= 0:
            break
        k = weich(tt / 0.35)
        h = (80 + (st[1] - tief) / max(0.01, hoechst - tief) * (voll - 80)) * k
        x0, x1 = links + i * bw + 6, links + (i + 1) * bw - 6
        farbe = SOFT_BLUE if i == 0 else (GRUEN if i < n - 1 else GELB)
        d.rounded_rectangle([x0 - 6, boden - h - 6, x1 + 6, boden + 6], radius=22, fill=(0, 22, 36))
        d.rounded_rectangle([x0, boden - h, x1, boden], radius=16, fill=farbe)
        d.text(((x0 + x1) / 2, boden - 60), st[0], font=schrift(min(76, bw * 0.42)), fill=MIDNIGHT, anchor="mm")
        d.text(((x0 + x1) / 2, boden + 56), "KM", font=schrift(40), fill=SOFT_BLUE, anchor="mm")
        if len(st) > 2 and st[2] and k > 0.9:
            d.text(((x0 + x1) / 2, boden - h + 46), st[2], font=schrift(min(46, bw * 0.26)), fill=MIDNIGHT, anchor="mm")
        oben_auf = ((x0 + x1) / 2, boden - h)
    if oben_auf:
        aufkleben(img, lauf(t, 1.4, hoehe=270, mund="laecheln"), oben_auf[0], oben_auf[1] + 6)
    pop(d, B / 2, 1470, p.get("zeile", ""), p.get("g", 80), t - dauer * 0.55, fill=CREME)
    if p.get("klein") and t > dauer * 0.55:
        d.text((B / 2, 1560), p["klein"], font=schrift(40), fill=SOFT_BLUE, anchor="mm")
    return img


def sz_wahrheit(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Serie „Gefühlte Wahrheiten“: Etikett mit Folge (`part`), der Läufer trabt locker,
    in der Sprechblase der Satz (`satz`: Liste von Zeilen, Einsatz `satz_bei`)."""
    p = p or {}
    img = tag(t * 0.6)
    d = ImageDraw.Draw(img)
    aufkleben(img, lauf(t, 1.2, hoehe=470, mund=p.get("mund", "laecheln")), B / 2 - 60, 1408)
    k = federn(t / 0.3)
    d.rounded_rectangle([B / 2 - 430 * k, 395, B / 2 + 430 * k, 545], radius=40, fill=MIDNIGHT, outline=CORAL, width=8)
    if k > 0.9:
        d.text((B / 2, 470), p.get("serie", "GEFÜHLTE WAHRHEITEN"), font=schrift(88), fill=CREME, anchor="mm")
    tp = t - 0.45
    if tp > 0 and p.get("part", 1) is not None:
        kp = federn(tp / 0.25)
        d.rounded_rectangle([B / 2 - 150 * kp, 560, B / 2 + 150 * kp, 650], radius=45, fill=CORAL, outline=MIDNIGHT, width=8)
        if kp > 0.9:
            d.text((B / 2, 605), "PART " + str(p.get("part", 1)), font=schrift(64), fill=CREME, anchor="mm")
    zeilen = p.get("satz", [])
    ts = t - p.get("satz_bei", dauer * 0.35)
    if zeilen and ts > 0:
        ks = federn(ts / 0.3)
        g = p.get("g", 76)
        breit = max(schrift(g).getlength(z) for z in zeilen) / 2 + 50
        hoch = len(zeilen) * (g + 14) / 2 + 34
        mx, my = B / 2 + 30, 790
        d.polygon([(mx - 60, my + hoch - 6), (mx + 20, my + hoch - 6), (mx - 90, my + hoch + 70)], fill=CREME, outline=MIDNIGHT)
        d.rounded_rectangle([mx - breit * ks, my - hoch * ks, mx + breit * ks, my + hoch * ks], radius=44, fill=CREME,
                            outline=MIDNIGHT, width=8)
        if ks > 0.9:
            for i, z in enumerate(zeilen):
                d.text((mx, my + (i - (len(zeilen) - 1) / 2) * (g + 14)), z, font=schrift(g), fill=MIDNIGHT, anchor="mm")
    return img


def sz_urteil(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """„Wahrheit oder frei erfunden?“: zwei Karten wechseln sich ab, dann (`urteil_bei`, Sekunden)
    knallt der Stempel auf die richtige (`urteil`: 0 oder 1); `satz` klein darüber, `zeile` am Ende."""
    p = p or {}
    img = nacht().copy()
    d = ImageDraw.Draw(img)
    karten = p.get("karten", ["WAHRHEIT", "FREI ERFUNDEN"])
    ub = p.get("urteil_bei", dauer * 0.5)
    sieger = p.get("urteil", 0)
    pop(d, B / 2, 440, p.get("titel", "WAHRHEIT ODER FREI ERFUNDEN?"), p.get("titel_g", 72), t - 0.05, fill=CREME, kontur=None)
    for i, z in enumerate(p.get("satz", [])):
        d.text((B / 2, 560 + i * 62), z, font=schrift(52), fill=SOFT_BLUE, anchor="mm")
    entschieden = t >= ub
    for i, name in enumerate(karten):
        cy = 860 + i * 250
        an = (i == sieger) if entschieden else (int(t / 0.22) % 2 == i)
        if entschieden and i != sieger:
            rand, flaeche, schriftfarbe = (60, 90, 110), (10, 40, 60), (90, 120, 140)
        else:
            rand = GELB if an else CREME
            flaeche = (GRUEN if entschieden else NACHT_HELL) if an else MIDNIGHT
            schriftfarbe = CREME
        w = 400 * (1.06 if an and not entschieden else 1.0)
        d.rounded_rectangle([B / 2 - w, cy - 95, B / 2 + w, cy + 95], radius=44, fill=flaeche, outline=rand, width=10)
        d.text((B / 2, cy), name, font=schrift(104), fill=schriftfarbe, anchor="mm")
    if entschieden:
        k = federn((t - ub) / 0.25)
        cy = 860 + sieger * 250
        ebene = Image.new("RGBA", (520, 220), (0, 0, 0, 0))
        e = ImageDraw.Draw(ebene)
        e.rounded_rectangle([10, 10, 510, 210], radius=30, outline=CORAL, width=14)
        e.text((260, 110), p.get("stempel", "STIMMT!"), font=schrift(120), fill=CORAL, anchor="mm")
        ebene = ebene.rotate(-12, expand=True, resample=Image.BICUBIC)
        gr = max(0.05, k)
        ebene = ebene.resize((int(ebene.width * gr), int(ebene.height * gr)))
        img.alpha_composite(ebene, (int(B / 2 + 250 - ebene.width / 2), int(cy - 130 - ebene.height / 2)))
        pop(d, B / 2, 1450, p.get("zeile", ""), p.get("g", 80), t - ub - 0.6, fill=GELB)
    return img


# --- Reel „Was kostet dich die Luft?“ (08.12.2026): Höhe, Höhentraining, Smog, Gym ----------

def _pille(d, x, y, s, g, t, fill=MIDNIGHT, rand=CORAL, farbe=CREME) -> None:
    """Beschriftete Pille, poppt ab t = 0 auf."""
    if t <= 0 or not s:
        return
    k = federn(t / 0.3)
    f = schrift(g * k)
    w, h = f.getlength(s) / 2 + 34 * k, (g * 0.6 + 18) * k
    d.rounded_rectangle([x - w, y - h, x + w, y + h], radius=int(h), fill=fill, outline=rand, width=6)
    d.text((x, y), s, font=f, fill=farbe, anchor="mm")


def _tanne(d, x, y, h, farbe=(52, 120, 100)) -> None:
    d.rectangle([x - h * 0.05, y - h * 0.18, x + h * 0.05, y], fill=(92, 64, 44))
    for k in range(3):
        b = h * (0.34 - k * 0.07)
        yy = y - h * (0.14 + k * 0.26)
        d.polygon([(x - b, yy), (x, yy - h * 0.36), (x + b, yy)], fill=farbe, outline=MIDNIGHT)


def _wolke(d, x, y, r, farbe=CREME) -> None:
    for dx, dr in ((0, 0), (r * 0.7, -r * 0.2), (-r * 0.7, -r * 0.27)):
        d.ellipse([x + dx - r - dr, y - (r + dr) * 0.55, x + dx + r + dr, y + (r + dr) * 0.55], fill=farbe)


def _verlauf_bild(oben, unten, von=0, bis=H) -> Image.Image:
    img = Image.new("RGBA", (B, H), tuple(unten) + (255,))
    d = ImageDraw.Draw(img)
    for y in range(von, bis, 6):
        a = (y - von) / max(1, bis - von)
        d.rectangle([0, y, B, y + 6], fill=tuple(int(o + (u - o) * a) for o, u in zip(oben, unten)))
    return img


def sz_lufthook(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hook: Der Läufer atmet sichtbar, darüber die Frage und drei Kacheln (Höhe, Smog, Gym)."""
    p = p or {}
    img = tag(t)
    aufkleben(img, lauf(t, hoehe=500), B / 2 - 60, 1404)
    d = ImageDraw.Draw(img)
    for i in range(4):                                    # Atemwölkchen vor dem Mund
        ph = (t * 0.9 + i * 0.25) % 1
        r = 14 + 34 * ph
        ebene = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(ebene).ellipse([620 + 150 * ph - r, 1010 - 70 * ph - r, 620 + 150 * ph + r, 1010 - 70 * ph + r],
                                      fill=CREME + (int(210 * (1 - ph)),))
        img.alpha_composite(ebene)
    d = ImageDraw.Draw(img)
    zeilen = p.get("zeilen", ["WAS KOSTET DICH", "DIE LUFT?"])
    pop(d, B / 2, 430, zeilen[0], 110, t - 0.05, fill=CREME)
    pop(d, B / 2, 540, zeilen[1], 140, t - 0.3, fill=CORAL)
    bei = _zeitpunkte(p, 3, dauer, 0.35, 0.95)
    namen = p.get("kacheln", ["HÖHE", "SMOG", "GYM"])
    symbole = p.get("symbole", list(range(len(namen))))
    xs = {1: (540,), 2: (360, 720)}.get(len(namen), (220, 540, 860))
    for nr, (x, name) in enumerate(zip(xs, namen)):
        i = symbole[nr]
        tt = t - bei[nr]
        if tt <= 0:
            continue
        k = federn(tt / 0.3)
        s = 110 * k
        y = 740
        d.rounded_rectangle([x - s, y - s, x + s, y + s], radius=int(34 * k), fill=MIDNIGHT, outline=CORAL, width=7)
        if k > 0.9:
            if i == 0:                                    # Berg mit Schneekappe
                d.polygon([(x - 96, y + 70), (x - 10, y - 74), (x + 44, y + 4), (x + 66, y - 26), (x + 100, y + 70)], fill=SOFT_BLUE)
                d.polygon([(x - 34, y - 34), (x - 10, y - 74), (x + 14, y - 38), (x - 4, y - 22), (x - 14, y - 38)], fill=CREME)
            elif i == 1:                                  # Skyline im Dunst
                for bx, bh in ((-84, 90), (-44, 140), (0, 70), (40, 120), (78, 96)):
                    d.rectangle([x + bx - 17, y + 72 - bh, x + bx + 17, y + 72], fill=SOFT_BLUE)
                for wy in (-50, -14, 22):
                    d.rounded_rectangle([x - 100, y + wy, x + 100, y + wy + 16], radius=8, fill=(190, 160, 120))
            else:                                         # Hantel
                d.rounded_rectangle([x - 70, y - 10, x + 70, y + 10], radius=8, fill=METALL_E)
                for dx in (-78, -52, 52, 78):
                    hh = 62 if abs(dx) == 52 else 44
                    d.rounded_rectangle([x + dx - 12, y - hh, x + dx + 12, y + hh], radius=8, fill=CORAL)
            d.text((x, y + 150), name, font=schrift(60), fill=MIDNIGHT, anchor="mm", stroke_width=6, stroke_fill=CREME)
    return img


def sz_hoehe(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Ein Berg mit Höhenmarken: Der Läufer steigt, die Sauerstoff-Anzeige fällt (6 % je 1.000 m)."""
    p = p or {}
    img = _verlauf_bild((84, 150, 196), HIMMEL, 0, 1300)
    d = ImageDraw.Draw(img)
    for x0, y0, r in ((230, 700, 90), (900, 560, 110), (1250, 820, 80)):
        _wolke(d, (x0 - t * 12) % 1500 - 200, y0, r)
    # ferne Kette
    d.polygon([(-40, 1260), (120, 1010), (260, 1120), (420, 930), (560, 1090), (1120, 1260)], fill=HUEGEL_1)
    d.polygon([(700, 1260), (880, 980), (980, 1060), (1120, 900), (1120, 1260)], fill=HUEGEL_1)
    # Hauptberg: Grat links, Gipfel, Schattenflanke rechts
    grat = [(-40, 1420), (130, 1400), (280, 1262), (430, 1147), (540, 1010), (610, 893), (700, 760), (780, 640)]
    rechts = [(860, 800), (960, 930), (1120, 1090)]
    d.polygon(grat + rechts + [(1120, 1500), (-40, 1500)], fill=HUEGEL_2)
    d.polygon([(780, 640)] + rechts + [(1120, 1500), (840, 1500), (760, 1100)], fill=(64, 128, 152))
    d.polygon([(700, 760), (780, 640), (860, 800), (820, 770), (790, 830), (752, 770), (722, 812)], fill=CREME)
    d.line(grat + rechts, fill=MIDNIGHT, width=12, joint="curve")
    for fx, fy in ((640, 1180), (520, 1300), (700, 1330), (380, 1380)):       # Felsbänder
        d.line([(fx - 70, fy + 14), (fx, fy), (fx + 80, fy + 22)], fill=HUEGEL_1, width=7)
    d.rectangle([776, 560, 784, 644], fill=MIDNIGHT)                            # Gipfelfahne
    d.polygon([(784, 562), (848 + 8 * math.sin(t * 5), 584), (784, 606)], fill=CORAL)
    d.rectangle([0, 1420, B, H], fill=(70, 150, 120))
    d.rectangle([0, 1420, B, 1432], fill=MIDNIGHT)
    for tx, th in ((60, 150), (170, 110), (930, 170), (1030, 120), (840, 110)):
        _tanne(d, tx, 1426, th)
    # Sauerstoff: Punkte, nach oben immer dünner
    rng = random.Random(11)
    for _ in range(150):
        x, hh = rng.uniform(20, B - 20), rng.random()
        if rng.random() > (1 - hh) ** 1.6 + 0.08:
            continue
        y = 1400 - hh * 800 + 10 * math.sin(t * 1.4 + x)
        if 640 < x < 1050 and 1120 < y < 1420:
            continue
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=WEISS, outline=(60, 130, 180), width=3)
    # Höhenmarken
    y_von = lambda m: 1400 - m / 1000 * 253.5
    f = weich((t - dauer * 0.06) / max(0.5, dauer * 0.8))
    hoehe_m = 2000 * f
    for m, name in ((0, "0 M"), (1000, "1.000 M"), (2000, "2.000 M")):
        yy = y_von(m)
        for x in range(0, B, 44):
            d.line([(x, yy), (x + 22, yy)], fill=MIDNIGHT if hoehe_m >= m - 1 else (90, 130, 160), width=5)
        d.rounded_rectangle([20, yy - 34, 230, yy + 34], radius=30, fill=MIDNIGHT)
        d.text((125, yy), name, font=schrift(52), fill=CREME, anchor="mm")
    # Läufer auf dem Grat
    weg = grat[1:6]
    laengen = [math.dist(a, b) for a, b in zip(weg, weg[1:])]
    s = f * sum(laengen)
    for (a, b), l in zip(zip(weg, weg[1:]), laengen):
        if s <= l:
            break
        s -= l
    k = min(1.0, s / l)
    lx, ly = a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k
    winkel = math.degrees(math.atan2(a[1] - b[1], b[0] - a[0])) * 0.55
    fig = lauf(t, tempo=1.5 - 0.5 * f, hoehe=250, mund="angestrengt" if f > 0.45 else "laecheln").rotate(
        winkel, resample=Image.BICUBIC, expand=True)
    kasten = fig.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox() or (0, 0, fig.width, fig.height)
    img.alpha_composite(fig, (int(lx - 34 - (kasten[0] + kasten[2]) / 2), int(ly + 8 - kasten[3])))
    d = ImageDraw.Draw(img)
    for m, wort in ((1000, "−6 %"), (2000, "−12 %")):
        if hoehe_m >= m - 5:
            seit = (hoehe_m - m + 5) / 2000 * dauer * 0.8 if m < 2000 else (t - dauer * 0.86)
            _pille(d, 350 if m == 1000 else 380, y_von(m) - 2, wort, 64, max(0.01, seit + 0.3), fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    # Anzeige: maximale Sauerstoffaufnahme
    wert = 100 - 6 * hoehe_m / 1000
    d.rounded_rectangle([630, 1130, 1050, 1410], radius=36, fill=MIDNIGHT, outline=CORAL, width=8)
    d.text((840, 1176), "SAUERSTOFF-AUFNAHME", font=schrift(40), fill=SOFT_BLUE, anchor="mm")
    d.text((840, 1262), f"{wert:.0f} %", font=schrift(124), fill=CORAL if wert < 99.5 else CREME, anchor="mm")
    d.rounded_rectangle([670, 1338, 1010, 1378], radius=20, fill=(20, 60, 84))
    d.rounded_rectangle([670, 1338, 670 + 340 * wert / 100, 1378], radius=20, fill=GRUEN if wert > 93 else GELB if wert > 89 else CORAL)
    for m in (94, 88):
        d.line([(670 + 340 * m / 100, 1330), (670 + 340 * m / 100, 1386)], fill=CREME, width=4)
    pop(d, B / 2, 460, p.get("titel", "DÜNNE LUFT"), p.get("titel_g", 124), t - 0.05, fill=CREME)
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 84), t - p.get("zeile_bei", dauer * 0.55), fill=CREME)
    return img


def _blutzelle(d, x, y, r, w) -> None:
    b = r * (0.55 + 0.45 * abs(math.cos(w)))
    d.ellipse([x - r, y - b, x + r, y + b], fill=(214, 60, 60), outline=(120, 20, 30), width=4)
    d.ellipse([x - r * 0.45, y - b * 0.45, x + r * 0.45, y + b * 0.45], fill=(176, 36, 44))


def sz_hoehenlager(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Hütte auf der Alm, daneben der Blick ins Blut: Die roten Blutkörperchen werden mehr."""
    p = p or {}
    img = _verlauf_bild((120, 180, 216), HIMMEL, 0, 1100)
    d = ImageDraw.Draw(img)
    _sonne(d, 960, 620, 48, t)
    for x0, y0, r in ((260, 760, 80), (1200, 700, 70)):
        _wolke(d, (x0 - t * 10) % 1500 - 200, y0, r)
    for pts, schnee in (([(-40, 1180), (150, 820), (330, 1180)], (150, 820)), ([(180, 1180), (430, 700), (700, 1180)], (430, 700)),
                        ([(560, 1180), (820, 860), (1120, 1180)], (820, 860))):
        d.polygon(pts, fill=HUEGEL_1, outline=MIDNIGHT)
        sx, sy = schnee
        d.polygon([(sx - 52, sy + 100), (sx, sy), (sx + 54, sy + 100), (sx + 24, sy + 78), (sx, sy + 112), (sx - 24, sy + 80)], fill=CREME)
    # Alm
    d.pieslice([-300, 1090, 1380, 1900], 180, 360, fill=(92, 176, 132))
    d.rectangle([0, 1480, B, H], fill=(92, 176, 132))
    d.arc([-300, 1090, 1380, 1900], 180, 360, fill=MIDNIGHT, width=10)
    rng = random.Random(5)
    for _ in range(40):
        gx, gy = rng.uniform(20, B - 20), rng.uniform(1290, 1700)
        d.line([(gx, gy), (gx - 6, gy - 20)], fill=(60, 140, 104), width=5)
        d.line([(gx + 8, gy), (gx + 14, gy - 16)], fill=(60, 140, 104), width=5)
    for bx, by, farbe in ((600, 1330, CORAL), (700, 1420, GELB), (90, 1400, CREME), (960, 1380, CORAL)):
        d.ellipse([bx - 9, by - 9, bx + 9, by + 9], fill=farbe, outline=MIDNIGHT, width=3)
    _tanne(d, 560, 1240, 210)
    _tanne(d, 40, 1260, 170)
    # Hütte
    hx, hy = 70, 1000
    d.rectangle([hx, hy, hx + 380, hy + 250], fill=(150, 104, 70), outline=MIDNIGHT, width=8)
    for yy in range(hy + 42, hy + 250, 42):
        d.line([(hx + 6, yy), (hx + 374, yy)], fill=(120, 80, 54), width=5)
    d.rectangle([hx - 16, hy + 244, hx + 396, hy + 268], fill=(120, 126, 134), outline=MIDNIGHT, width=6)
    d.rectangle([hx + 290, hy - 150, hx + 330, hy - 60], fill=(120, 126, 134), outline=MIDNIGHT, width=6)
    d.polygon([(hx - 40, hy + 6), (hx + 190, hy - 150), (hx + 420, hy + 6)], fill=(96, 52, 44), outline=MIDNIGHT)
    d.line([(hx - 40, hy + 6), (hx + 190, hy - 150), (hx + 420, hy + 6)], fill=MIDNIGHT, width=10)
    d.polygon([(hx - 20, hy - 6), (hx + 190, hy - 146), (hx + 400, hy - 6), (hx + 360, hy - 14), (hx + 190, hy - 122), (hx + 20, hy - 14)], fill=CREME)
    for i in range(4):
        ph = (t * 0.35 + i * 0.25) % 1
        r = 16 + 30 * ph
        d.ellipse([hx + 310 + 30 * ph - r, hy - 170 - 150 * ph - r, hx + 310 + 30 * ph + r, hy - 170 - 150 * ph + r], fill=CREME)
    d.rounded_rectangle([hx + 150, hy + 110, hx + 230, hy + 246], radius=8, fill=(96, 52, 44), outline=MIDNIGHT, width=6)
    d.ellipse([hx + 210, hy + 176, hx + 222, hy + 188], fill=GELB)
    for fx in (hx + 40, hx + 268):
        d.rectangle([fx, hy + 70, fx + 76, hy + 150], fill=GELB, outline=MIDNIGHT, width=6)
        d.line([(fx + 38, hy + 70), (fx + 38, hy + 150)], fill=MIDNIGHT, width=5)
        d.line([(fx, hy + 110), (fx + 76, hy + 110)], fill=MIDNIGHT, width=5)
        d.rectangle([fx - 6, hy + 150, fx + 82, hy + 166], fill=CORAL, outline=MIDNIGHT, width=4)
    # Höhenschild
    d.rectangle([648, 1260, 662, 1420], fill=(92, 64, 44), outline=MIDNIGHT, width=4)
    d.polygon([(560, 1236), (740, 1236), (772, 1274), (740, 1312), (560, 1312)], fill=GELB, outline=MIDNIGHT)
    d.line([(560, 1236), (740, 1236), (772, 1274), (740, 1312), (560, 1312), (560, 1236)], fill=MIDNIGHT, width=6)
    d.text((656, 1274), p.get("schild", "2.300 M"), font=schrift(52), fill=MIDNIGHT, anchor="mm")
    hinstellen(img, M.figur(p.get("pose", "daumen"), int(400 * (1 + 0.012 * math.sin(t * 3.2)))), 330, 1420)
    d = ImageDraw.Draw(img)
    bei = _zeitpunkte(p, 3, dauer, 0.2, 0.95)
    _pille(d, 300, 640, p.get("wochen", "3–4 WOCHEN"), 76, t - bei[0], fill=MIDNIGHT, rand=CORAL)
    # Lupe: Blick ins Blut
    tt = t - bei[1]
    if tt > 0:
        k = federn(tt / 0.35)
        cx, cy, r = 810, 900, 190 * k
        d.line([(cx - r * 0.7, cy + r * 0.7), (cx - r * 1.25, cy + r * 1.25)], fill=MIDNIGHT, width=int(34 * k))
        d.ellipse([cx - r - 14, cy - r - 14, cx + r + 14, cy + r + 14], fill=MIDNIGHT)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(250, 214, 206))
        if k > 0.95:
            n = 6 + int(9 * weich(tt / max(1.0, dauer - bei[1] - 0.6)))
            rz = random.Random(3)
            for i in range(15):
                a_, rr = rz.uniform(0, 6.28), rz.uniform(0, 150) ** 0.5 * 12.2
                zx = cx + rr * math.cos(a_ + t * 0.25) * 1.0
                zy = cy + rr * math.sin(a_ + t * 0.25)
                if i < n:
                    _blutzelle(d, zx, zy, 34, t * 1.3 + i)
            d.arc([cx - r + 16, cy - r + 16, cx + r - 16, cy + r - 16], 200, 250, fill=WEISS, width=12)
            d.text((cx, cy + r + 56), "ROTE BLUTKÖRPERCHEN", font=schrift(46), fill=MIDNIGHT, anchor="mm", stroke_width=6, stroke_fill=CREME)
            d.text((cx + 150, cy - r + 6), "+", font=schrift(150), fill=GRUEN, anchor="mm", stroke_width=8, stroke_fill=MIDNIGHT)
    pop(d, B / 2, 460, p.get("titel", "HÖHENTRAINING"), p.get("titel_g", 118), t - 0.05, fill=CREME)
    _pille(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 76), t - bei[2], fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    return img


@lru_cache(maxsize=None)
def _skyline() -> Image.Image:
    img = _verlauf_bild((150, 150, 140), (214, 186, 150), 0, 1380)
    d = ImageDraw.Draw(img)
    d.ellipse([760, 520, 900, 660], fill=(244, 214, 160))
    rng = random.Random(21)
    x = -20
    while x < B:                                           # hintere Reihe, im Dunst
        w, h = rng.randint(70, 130), rng.randint(260, 520)
        d.rectangle([x, 1380 - h, x + w, 1380], fill=(150, 146, 140))
        x += w + rng.randint(0, 16)
    d.polygon([(596, 1380), (604, 760), (612, 1380)], fill=(128, 126, 124))       # Fernsehturm
    d.ellipse([570, 880, 638, 930], fill=(128, 126, 124))
    d.line([(604, 760), (604, 660)], fill=(128, 126, 124), width=5)
    x = -30
    while x < B:                                           # vordere Reihe mit Fenstern
        w, h = rng.randint(110, 190), rng.randint(180, 400)
        if 380 < x < 520:
            h = 150
        farbe = rng.choice(((64, 78, 92), (78, 88, 100), (52, 66, 82)))
        d.rectangle([x, 1380 - h, x + w, 1380], fill=farbe, outline=MIDNIGHT, width=5)
        d.rectangle([x - 6, 1380 - h - 12, x + w + 6, 1380 - h + 4], fill=MIDNIGHT)
        if rng.random() < 0.4:
            d.rectangle([x + w * 0.3, 1380 - h - 50, x + w * 0.3 + 10, 1380 - h - 12], fill=MIDNIGHT)
        for fy in range(1380 - h + 30, 1350, 46):
            for fx in range(int(x) + 18, int(x + w) - 26, 36):
                d.rectangle([fx, fy, fx + 18, fy + 26], fill=GELB if rng.random() < 0.3 else (120, 140, 152))
        x += w + rng.randint(4, 20)
    for sx in (60, 132):                                   # Fabrikschlote
        d.polygon([(sx - 22, 1380), (sx - 15, 880), (sx + 15, 880), (sx + 22, 1380)], fill=(120, 80, 70), outline=MIDNIGHT)
        d.rectangle([sx - 18, 900, sx + 18, 930], fill=CREME, outline=MIDNIGHT)
    d.rectangle([0, 1380, B, H], fill=STRASSE)
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    return img


def _auto(d, x, y, farbe, t) -> None:
    d.rounded_rectangle([x, y - 62, x + 230, y - 8], radius=18, fill=farbe, outline=MIDNIGHT, width=6)
    d.polygon([(x + 44, y - 62), (x + 70, y - 112), (x + 160, y - 112), (x + 190, y - 62)], fill=farbe, outline=MIDNIGHT)
    d.polygon([(x + 58, y - 66), (x + 76, y - 102), (x + 112, y - 102), (x + 112, y - 66)], fill=SOFT_BLUE)
    d.polygon([(x + 122, y - 66), (x + 122, y - 102), (x + 154, y - 102), (x + 176, y - 66)], fill=SOFT_BLUE)
    for rx in (x + 52, x + 178):
        d.ellipse([rx - 26, y - 34, rx + 26, y + 18], fill=MIDNIGHT)
        d.ellipse([rx - 10, y - 18, rx + 10, y + 2], fill=METALL_E)
    for i in range(3):                                     # Abgas hinter dem Auto (fährt nach links)
        ph = (t * 1.2 + i / 3) % 1
        r = 12 + 26 * ph
        d.ellipse([x + 240 + 70 * ph - r, y - 26 - 30 * ph - r, x + 240 + 70 * ph + r, y - 26 - 30 * ph + r], fill=(120, 110, 100))


def sz_smog(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Großstadt im Dunst: Schlote, Autos, Feinstaub – und was er im Marathon kostet."""
    p = p or {}
    img = _skyline().copy()
    d = ImageDraw.Draw(img)
    for sx in (60, 132):
        for i in range(5):
            ph = (t * 0.22 + i / 5 + sx * 0.01) % 1
            r = 22 + 60 * ph
            d.ellipse([sx + 120 * ph - r, 870 - 260 * ph - r, sx + 120 * ph + r, 870 - 260 * ph + r], fill=(118, 108, 100))
    for i in range(-1, 6):
        x = i * 300 - (t * 420) % 300
        d.rounded_rectangle([x, 1640, x + 150, 1656], radius=8, fill=CREME)
    _auto(d, B + 260 - (t * 260) % (B + 700), 1560, CORAL, t)
    _auto(d, B + 900 - (t * 200) % (B + 1300), 1760, (90, 120, 140), t)
    # Dunstglocke
    dunst = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dd = ImageDraw.Draw(dunst)
    for y in range(400, 1500, 8):
        a_ = int(120 * math.sin(math.pi * (y - 400) / 1100) ** 0.8)
        dd.rectangle([0, y, B, y + 8], fill=(170, 136, 96, a_))
    img.alpha_composite(dunst)
    d = ImageDraw.Draw(img)
    rng = random.Random(9)
    for _ in range(90):                                    # Feinstaub
        x = (rng.uniform(0, B) - t * rng.uniform(20, 60)) % B
        y = rng.uniform(640, 1500) + 12 * math.sin(t * 1.2 + x * 0.02)
        r = rng.choice((4, 5, 7))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(96, 78, 62))
    aufkleben(img, lauf(t, tempo=1.25, hoehe=520, mund="angestrengt"), 300, 1404)
    d = ImageDraw.Draw(img)
    for i in range(3):                                     # Husten-Wölkchen
        ph = (t * 0.8 + i / 3) % 1
        r = 10 + 22 * ph
        d.ellipse([430 + 110 * ph - r, 1010 - 40 * ph - r, 430 + 110 * ph + r, 1010 - 40 * ph + r], fill=(150, 136, 120))
    bei = _zeitpunkte(p, 2, dauer, 0.3, 0.9)
    for i, (oben, gross, farbe) in enumerate(((p.get("oben1", "FEINSTAUB"), p.get("wert1", "+1 µg/m³"), SOFT_BLUE),
                                               (p.get("oben2", "IM MARATHON"), p.get("wert2", "+30 SEK."), CORAL))):
        tt = t - bei[i]
        if tt <= 0:
            continue
        k = federn(tt / 0.3)
        cx, cy = 770, 700 + i * 300
        w, h = 270 * k, 120 * k
        d.rounded_rectangle([cx - w, cy - h, cx + w, cy + h], radius=int(36 * k), fill=MIDNIGHT, outline=farbe, width=8)
        d.text((cx, cy - 62 * k), oben, font=schrift(48 * k), fill=SOFT_BLUE, anchor="mm")
        d.text((cx, cy + 26 * k), gross, font=schrift(112 * k), fill=farbe if i else CREME, anchor="mm")
        if i == 1 and k > 0.9:
            _pfeil(d, 770, 832, 770, 872, CORAL, 1.0, 22)
    pop(d, B / 2, 460, p.get("titel", "GROSSSTADT-LUFT"), p.get("titel_g", 118), t - 0.05, fill=CREME)
    pop(d, B / 2, 1490, p.get("zeile", ""), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.8), fill=CREME)
    return img


def sz_gymluft(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Volles Studio: Die CO2-Anzeige steigt, die Luft wird trüb – dann geht das Fenster auf."""
    p = p or {}
    img = gym().copy()
    d = ImageDraw.Draw(img)
    auf_bei = p.get("auf_bei", dauer * 0.78)
    offen = weich((t - auf_bei) / 0.5)
    steig = weich((t - p.get("steig_bei", dauer * 0.2)) / max(0.6, p.get("steig_dauer", dauer * 0.3)))
    ppm = 600 + (float(p.get("ppm", 1400)) - 600) * steig - 700 * weich((t - auf_bei - 0.2) / 1.2)
    ppm = max(480, ppm)
    # Spiegel an der Wand
    d.rounded_rectangle([420, 560, 640, 840], radius=12, fill=(226, 242, 248), outline=MIDNIGHT, width=8)
    d.line([(450, 800), (560, 590)], fill=WEISS, width=10)
    d.line([(500, 810), (590, 640)], fill=WEISS, width=6)
    # Fenster rechts
    fx0, fy0, fx1, fy1 = 700, 540, 1010, 810
    d.rectangle([fx0 - 12, fy0 - 12, fx1 + 12, fy1 + 12], fill=MIDNIGHT)
    d.rectangle([fx0, fy0, fx1, fy1], fill=(150, 210, 236))
    _wolke(d, 800, 620, 40)
    d.polygon([(fx0, fy1), (780, 700), (860, 760), (940, 680), (fx1, fy1)], fill=(92, 176, 132))
    if offen < 1:                                          # geschlossene, beschlagene Scheibe
        scheibe = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ds = ImageDraw.Draw(scheibe)
        bw = (fx1 - fx0) * (1 - offen)
        ds.rectangle([fx0, fy0, fx0 + bw, fy1], fill=(214, 224, 228, 215))
        ds.line([(fx0 + bw * 0.5, fy0), (fx0 + bw * 0.5, fy1)], fill=MIDNIGHT + (255,), width=8)
        ds.line([(fx0, (fy0 + fy1) / 2), (fx0 + bw, (fy0 + fy1) / 2)], fill=MIDNIGHT + (255,), width=8)
        ds.rectangle([fx0 + bw - 8, fy0, fx0 + bw, fy1], fill=MIDNIGHT + (255,))
        img.alpha_composite(scheibe)
        d = ImageDraw.Draw(img)
    d.rectangle([fx0 - 24, fy1 + 10, fx1 + 24, fy1 + 30], fill=CREME, outline=MIDNIGHT, width=5)
    # Wanduhr
    d.ellipse([318, 420, 398, 500], fill=CREME, outline=MIDNIGHT, width=7)
    d.line([(358, 460), (358, 436)], fill=MIDNIGHT, width=5)
    d.line([(358, 460), (376, 468)], fill=MIDNIGHT, width=5)
    # CO2-Messgerät
    farbe = GRUEN if ppm < 800 else GELB if ppm < 1000 else CORAL
    d.rounded_rectangle([50, 700, 400, 960], radius=30, fill=CREME, outline=MIDNIGHT, width=8)
    d.rounded_rectangle([74, 760, 376, 890], radius=18, fill=MIDNIGHT)
    d.text((110, 730), "CO2", font=schrift(44), fill=MIDNIGHT, anchor="lm")
    d.text((360, 730), "ppm", font=schrift(40), fill=MIDNIGHT, anchor="rm")
    d.text((225, 826), f"{int(round(ppm, -1)):,}".replace(",", "."), font=schrift(108), fill=farbe, anchor="mm")
    for i, lf in enumerate((GRUEN, GELB, CORAL)):
        an = lf == farbe
        d.ellipse([150 + i * 60, 906, 190 + i * 60, 946], fill=lf if an else (200, 204, 206), outline=MIDNIGHT, width=5)
    # Laufband mit Läufer
    tempo = 1.7 - 0.6 * steig + 0.5 * offen
    laufband(d, t, tempo, f"{8 + 4 * (1 - steig) + 3 * offen:.0f}")
    aufkleben(img, lauf(t, tempo, hoehe=520, mund="angestrengt" if steig > 0.5 and offen < 0.6 else "laecheln"), 470, 1420)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([930, 1300, 980, 1392], radius=12, fill=SOFT_BLUE, outline=MIDNIGHT, width=6)     # Trinkflasche
    d.rectangle([942, 1280, 968, 1302], fill=CORAL, outline=MIDNIGHT, width=5)
    # verbrauchte Luft
    truebe = steig * (1 - offen)
    if truebe > 0.02:
        ebene = Image.new("RGBA", img.size, (0, 0, 0, 0))
        de = ImageDraw.Draw(ebene)
        de.rectangle([0, 0, B, 1380], fill=(150, 150, 130, int(70 * truebe)))
        rng = random.Random(4)
        for i in range(9):
            ph = (t * 0.25 + i / 9) % 1
            x = rng.uniform(460, B - 80) + 30 * math.sin(t + i)
            y = 1250 - 700 * ph
            r = 46 + 30 * math.sin(i)
            de.ellipse([x - r, y - r * 0.7, x + r, y + r * 0.7], fill=(120, 124, 110, int(150 * truebe * math.sin(math.pi * ph))))
            de.text((x, y), "CO2", font=schrift(40), fill=(255, 249, 238, int(230 * truebe * math.sin(math.pi * ph))), anchor="mm")
        img.alpha_composite(ebene)
        d = ImageDraw.Draw(img)
    if offen > 0.05:                                       # frische Luft strömt herein
        for i in range(3):
            ph = (t * 0.9 + i / 3) % 1
            x1 = 720 - 260 * ph
            y = 620 + i * 70 + 14 * math.sin(t * 3 + i)
            _pfeil(d, x1 + 110, y, x1, y + 30, GRUEN, offen, 20)
    pop(d, B / 2, 450, p.get("titel", "VOLLES STUDIO"), p.get("titel_g", 110), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    for i, (w, wb) in enumerate(p.get("wirkungen", [])[:5]):   # was die Luft mit dem Körper macht
        if t < auf_bei + 0.3:
            _pille(d, 826, 880 + i * 94, w, p.get("wirkung_g", 54), t - wb,
                   fill=CORAL if i < 3 else MIDNIGHT, rand=MIDNIGHT if i < 3 else CORAL, farbe=WEISS if i < 3 else CREME)
    wort = p.get("muede", "MÜDE")
    if wort and steig > 0.9 and offen < 0.3:
        blase(d, 300, 1040, wort, 72, t - p.get("muede_bei", dauer * 0.55), spitze_x=400)
    _pille(d, B / 2, 1500, p.get("zeile", "FENSTER AUF!"), p.get("g", 84), t - auf_bei, fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    return img


def sz_luftmerk(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Faustregel: Der Läufer läuft durch klare Luft, darüber zwei Merk-Schilder."""
    p = p or {}
    img = sommertag(t * 0.6)
    aufkleben(img, lauf(t, tempo=1.5, hoehe=520 if len(p.get("eintraege", [])) < 3 else 400), B / 2 - 40, 1404)
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 450, p.get("titel", "MERK DIR"), p.get("titel_g", 130), t - 0.05, fill=CORAL)
    eintraege = p.get("eintraege", ["", ""])
    bei = _zeitpunkte(p, len(eintraege), dauer, 0.15, 0.9)
    abstand = 170 if len(eintraege) < 3 else 140
    for i, w in enumerate(eintraege[:3]):
        if i == 0:
            _pille(d, B / 2, 640, w, p.get("g", 96), t - bei[0], fill=MIDNIGHT, rand=CORAL)
        else:
            _pille(d, B / 2, 640 + i * abstand, w, p.get("g", 96), t - bei[i], fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    return img


def sz_atmung(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Ruhe gegen Laufen: links eine Luftblase, rechts zehn – mit dem Dreck darin."""
    p = p or {}
    img = tag(t * 0.3)
    d = ImageDraw.Draw(img)
    d.line([(B / 2, 560), (B / 2, 1360)], fill=MIDNIGHT, width=6)
    # Bank links
    d.rounded_rectangle([110, 1250, 430, 1276], radius=10, fill=(150, 104, 70), outline=MIDNIGHT, width=6)
    d.rounded_rectangle([110, 1150, 430, 1176], radius=10, fill=(150, 104, 70), outline=MIDNIGHT, width=6)
    for bx in (140, 400):
        d.rectangle([bx - 8, 1150, bx + 8, 1384], fill=MIDNIGHT)
    hinstellen(img, M.figur("stehen", int(430 * (1 + 0.012 * math.sin(t * 2.2)))), 270, 1400)
    aufkleben(img, lauf(t, tempo=1.7, hoehe=400), 800, 1404)
    d = ImageDraw.Draw(img)
    bei = _zeitpunkte(p, 2, dauer, 0.15, 0.5)
    n_rechts = int(p.get("faktor", 10))

    def luftblase(x, y, r, k):
        r *= k
        d.ellipse([x - r, y - r, x + r, y + r], fill=(232, 246, 252), outline=MIDNIGHT, width=6)
        rz = random.Random(int(x * 7 + y))
        for _ in range(5):
            a_, rr = rz.uniform(0, 6.28), rz.uniform(0, r * 0.7)
            d.ellipse([x + rr * math.cos(a_) - 5, y + rr * math.sin(a_) - 5, x + rr * math.cos(a_) + 5, y + rr * math.sin(a_) + 5], fill=(96, 78, 62))
        d.arc([x - r * 0.7, y - r * 0.7, x + r * 0.7, y + r * 0.7], 200, 250, fill=WEISS, width=7)

    tt = t - bei[0]
    if tt > 0:
        _pille(d, 270, 640, p.get("links", "RUHE"), 72, tt)
        luftblase(270, 800, 62, federn((tt - 0.2) / 0.3) if tt > 0.2 else 0)
        pop(d, 270, 920, "1×", 96, tt - 0.4, fill=CREME)
    tt = t - bei[1]
    if tt > 0:
        _pille(d, 810, 640, p.get("rechts", "LAUFEN"), 72, tt, rand=CORAL)
        for i in range(n_rechts):
            ti = tt - 0.25 - i * p.get("takt", 0.16)
            if ti > 0:
                luftblase(640 + (i % 5) * 86, 760 + (i // 5) * 92, 40, federn(ti / 0.25))
        pop(d, 940, 990, f"{n_rechts}×", 120, tt - 0.25 - n_rechts * p.get("takt", 0.16), fill=CORAL)
    t2 = p.get("titel2_bei", dauer + 1)
    if p.get("titel2") and t >= t2:                        # die Frage des Reels löst den Titel ab
        for i, z in enumerate(p["titel2"][:2]):
            pop(d, B / 2, 420 + i * 92, z, p.get("titel2_g", 86), t - t2 - i * 0.12,
                fill=CORAL if i else CREME)
    else:
        pop(d, B / 2, 460, p.get("titel", "WIE VIEL LUFT?"), p.get("titel_g", 120), t - 0.05, fill=CREME)
    _pille(d, B / 2, 1500, p.get("zeile", ""), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.75), fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    return img


def sz_strasse(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Schnitt von der Hauptstraße in den Park: Die Partikel werden mit jedem Meter weniger."""
    p = p or {}
    img = _verlauf_bild((170, 206, 226), HIMMEL, 0, 1380)
    d = ImageDraw.Draw(img)
    _wolke(d, (700 - t * 10) % 1500 - 100, 640, 90)
    # links Häuser an der Straße
    for bx, bw, bh, farbe in ((-20, 150, 420, (78, 88, 100)), (140, 170, 330, (64, 78, 92)), (316, 90, 250, (96, 104, 116))):
        d.rectangle([bx, 1380 - bh, bx + bw, 1380], fill=farbe, outline=MIDNIGHT, width=5)
        for fy in range(1380 - bh + 30, 1340, 50):
            for fx in range(bx + 20, bx + bw - 26, 40):
                d.rectangle([fx, fy, fx + 20, fy + 28], fill=GELB if (fx + fy) % 3 == 0 else (130, 150, 162))
    # links Straße mit Autos, rechts Park (der Park deckt die Autos am Rand ab)
    d.rectangle([0, 1380, 430, H], fill=STRASSE)
    for i in range(-1, 3):
        x = i * 300 - (t * 300) % 300
        d.rounded_rectangle([x, 1640, x + 150, 1656], radius=8, fill=CREME)
    _auto(d, 430 - (t * 240) % 760, 1580, CORAL, t)
    _auto(d, 760 - (t * 180) % 1100, 1790, (90, 120, 140), t)
    d.rectangle([430, 1380, B, H], fill=(92, 176, 132))
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    for tx, th in ((520, 250), (720, 330), (1010, 300)):
        d.rectangle([tx - 12, 1380 - th * 0.5, tx + 12, 1384], fill=(92, 64, 44), outline=MIDNIGHT, width=4)
        for dx, dy, r in ((0, -0.78, 0.3), (-0.2, -0.6, 0.24), (0.2, -0.6, 0.24)):
            d.ellipse([tx + dx * th - r * th, 1380 + dy * th - r * th, tx + dx * th + r * th, 1380 + dy * th + r * th],
                      fill=(70, 150, 110), outline=MIDNIGHT, width=5)
    rg = random.Random(8)
    for _ in range(26):
        gx, gy = rg.uniform(450, B - 10), rg.uniform(1420, 1700)
        d.line([(gx, gy), (gx - 6, gy - 20)], fill=(60, 140, 104), width=5)
    # Partikel: dicht an der Straße, nach rechts immer weniger
    rng = random.Random(13)
    for _ in range(260):
        x = rng.expovariate(1 / 190)
        if x > B:
            continue
        y = rng.uniform(900, 1370) - 30 * math.exp(-x / 300) + 10 * math.sin(t * 1.3 + x * 0.03)
        xx = x + 8 * math.sin(t * 0.9 + y * 0.05)
        r = rng.choice((4, 5, 6))
        d.ellipse([xx - r, y - r, xx + r, y + r], fill=(96, 78, 62))
    aufkleben(img, lauf(t, tempo=1.5, hoehe=330), 880, 1400)
    d = ImageDraw.Draw(img)
    # Entfernungsmarken
    for x, name in ((430, "0 M"), (640, "100 M"), (1000, "300 M")):
        d.line([(x, 1394), (x, 1470)], fill=MIDNIGHT, width=8)
        d.rounded_rectangle([x - 78, 1470, x + 78, 1536], radius=30, fill=MIDNIGHT)
        d.text((x, 1503), name, font=schrift(48), fill=CREME, anchor="mm")
    # Kurve: Partikelzahl gegen Entfernung
    a = weich((t - p.get("kurve_bei", dauer * 0.15)) / max(0.6, p.get("kurve_dauer", dauer * 0.5)))
    kx0, kx1, ky0, ky1 = 430, 1000, 620, 860
    pts = []
    for i in range(61):
        f = i / 60
        if f > a:
            break
        pts.append((kx0 + (kx1 - kx0) * f, ky1 - (ky1 - ky0) * math.exp(-f * 4.2)))
    if len(pts) > 1:
        d.line(pts, fill=MIDNIGHT, width=22, joint="curve")
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            f = (x0 - kx0) / (kx1 - kx0)
            farbe = tuple(int(c + (g - c) * min(1, f * 1.6)) for c, g in zip(CORAL, GRUEN))
            d.line([(x0, y0), (x1, y1)], fill=farbe, width=12)
        d.ellipse([pts[-1][0] - 16, pts[-1][1] - 16, pts[-1][0] + 16, pts[-1][1] + 16], fill=CREME, outline=MIDNIGHT, width=6)
    bei = _zeitpunkte(p, 2, dauer, 0.2, 0.8)
    _pille(d, 300, 640, p.get("nah", "BIS 25×"), 92, t - bei[0], fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    if t - bei[0] > 0.2:
        d.text((300, 740), p.get("nah_unter", "ULTRAFEINE PARTIKEL"), font=schrift(44), fill=MIDNIGHT, anchor="mm", stroke_width=6, stroke_fill=CREME)
    _pille(d, 860, 960, p.get("fern", "WIEDER NORMAL"), 64, t - bei[1], fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    pop(d, B / 2, 460, p.get("titel", "HAUPTSTRASSE"), p.get("titel_g", 120), t - 0.05, fill=CREME)
    return img


def sz_ozon(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Tagesgang des Ozons: Kurve über die Uhrzeit, der Nachmittag rot, der frühe Morgen grün."""
    p = p or {}
    img = sommertag(t * 0.5)
    aufkleben(img, lauf(t, tempo=1.4, hoehe=250), 300, 1402)
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = 70, 580, 1010, 1130
    d.rounded_rectangle([x0, y0, x1, y1], radius=40, fill=MIDNIGHT, outline=CREME, width=8)
    ax0, ax1, ay0, ay1 = x0 + 70, x1 - 50, y1 - 110, y0 + 110
    xu = lambda h: ax0 + (ax1 - ax0) * (h - 6) / 16
    wert = lambda h: 0.16 + 0.84 * math.exp(-((h - 15.5) / 3.4) ** 2)
    d.text(((x0 + x1) / 2, y0 + 52), p.get("achse", "OZON ÜBER DEN TAG"), font=schrift(46), fill=SOFT_BLUE, anchor="mm")
    bei = _zeitpunkte(p, 2, dauer, 0.45, 0.8)
    if t > bei[0]:                                         # roter Bereich 14–17 Uhr
        k = weich((t - bei[0]) / 0.3)
        d.rounded_rectangle([xu(14), ay1 - 20, xu(17), ay0], radius=14, fill=(110, 44, 60))
        d.text(((xu(14) + xu(17)) / 2, ay1 + 14), p.get("spitze", "14–17 UHR"), font=schrift(50 * k), fill=CORAL, anchor="mm")
    if t > bei[1]:                                         # grüner Bereich früh
        d.rounded_rectangle([xu(6), ay1 + 60, xu(9), ay0], radius=14, fill=(24, 86, 84))
    d.line([(ax0, ay0), (ax1, ay0)], fill=SOFT_BLUE, width=6)
    for h in range(6, 23, 4):
        d.line([(xu(h), ay0), (xu(h), ay0 + 14)], fill=SOFT_BLUE, width=5)
        d.text((xu(h), ay0 + 50), f"{h} UHR", font=schrift(40), fill=CREME, anchor="mm")
    a = weich((t - p.get("kurve_bei", 0.3)) / max(0.6, p.get("kurve_dauer", dauer * 0.45)))
    pts = [(xu(6 + 16 * i / 80), ay0 - (ay0 - ay1 - 20) * wert(6 + 16 * i / 80) * 0.92) for i in range(81) if i / 80 <= a]
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        w = (ay0 - ya) / (ay0 - ay1)
        d.line([(xa, ya), (xb, yb)], fill=CORAL if w > 0.62 else GELB if w > 0.36 else GRUEN, width=14)
    if pts:
        sx, sy = pts[-1]
        _sonne(d, sx, sy - 6, 22, t, strahlen=8)
    if t > bei[1]:
        _pille(d, xu(7.5) + 60, ay1 + 20, p.get("frueh", "FRÜH LAUFEN"), 56, t - bei[1], fill=GRUEN, rand=CREME, farbe=WEISS)
    pop(d, B / 2, 460, p.get("titel", "OZON IM SOMMER"), p.get("titel_g", 118), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    return img


def _wahrzeichen(d, art: str, x: float, y: float, farbe) -> None:
    """Kleine Stadtansicht mit einem Wahrzeichen, Unterkante y."""
    for bx, bw, bh in ((-130, 50, 70), (-76, 44, 110), (74, 48, 90), (124, 40, 60)):
        d.rectangle([x + bx, y - bh, x + bx + bw, y], fill=farbe, outline=MIDNIGHT, width=4)
    if art == "muenchen":                                  # zwei Türme mit Hauben
        for tx in (-22, 22):
            d.rectangle([x + tx - 15, y - 150, x + tx + 15, y], fill=farbe, outline=MIDNIGHT, width=4)
            d.pieslice([x + tx - 19, y - 186, x + tx + 19, y - 130], 180, 360, fill=(70, 150, 110), outline=MIDNIGHT, width=4)
            d.line([(x + tx, y - 186), (x + tx, y - 200)], fill=MIDNIGHT, width=4)
        d.polygon([(x - 8, y - 70), (x + 60, y - 70), (x + 26, y - 104)], fill=farbe, outline=MIDNIGHT)
    elif art == "delhi":                                   # Torbogen
        d.rectangle([x - 46, y - 150, x + 46, y], fill=farbe, outline=MIDNIGHT, width=4)
        d.rectangle([x - 56, y - 164, x + 56, y - 146], fill=farbe, outline=MIDNIGHT, width=4)
        d.pieslice([x - 22, y - 110, x + 22, y - 66], 180, 360, fill=MIDNIGHT)
        d.rectangle([x - 22, y - 88, x + 22, y], fill=MIDNIGHT)
    else:                                                  # Kuppel mit Minaretten
        d.rectangle([x - 44, y - 84, x + 44, y], fill=farbe, outline=MIDNIGHT, width=4)
        d.pieslice([x - 40, y - 140, x + 40, y - 40], 180, 360, fill=farbe, outline=MIDNIGHT, width=4)
        d.line([(x, y - 140), (x, y - 160)], fill=MIDNIGHT, width=4)
        for tx in (-62, 62):
            d.rectangle([x + tx - 7, y - 170, x + tx + 7, y], fill=farbe, outline=MIDNIGHT, width=4)
            d.ellipse([x + tx - 11, y - 186, x + tx + 11, y - 164], fill=farbe, outline=MIDNIGHT, width=4)


def sz_staedte(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Feinstaub im Jahresmittel: je Stadt ein Balken voller Partikel, unten die Stadtansichten."""
    p = p or {}
    img = _verlauf_bild((176, 196, 204), (226, 208, 180), 0, 1380)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 1380, B, H], fill=STRASSE)
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    for art, x in (("muenchen", 200), ("delhi", 540), ("lahore", 880)):
        _wahrzeichen(d, art, x, 1380, (120, 132, 142))
    staedte = p.get("staedte", [["MÜNCHEN", 9], ["DELHI", 82], ["LAHORE", 89]])
    n = len(staedte)
    bei = _zeitpunkte(p, n, dauer, 0.1, 0.8)
    groesster = max(s[1] for s in staedte)
    oben, zh = 590, min(92, 560 / n)
    x0, voll = 380, 500
    d.rounded_rectangle([40, oben - 24, B - 40, oben + n * zh + 16], radius=34, fill=MIDNIGHT, outline=CREME, width=6)
    wx = x0 + voll * 5 / groesster                          # WHO-Richtwert
    for i, (name, wert) in enumerate(staedte):
        y = oben + zh * (i + 0.5)
        tt = t - bei[i]
        if tt <= 0:
            continue
        a_ = weich(tt / 0.5)
        hoch = wert >= 15
        farbe = CORAL if hoch else GRUEN
        d.text((x0 - 26, y), name, font=schrift(54), fill=CREME, anchor="rm")
        br = max(16, voll * wert / groesster * a_)
        d.rounded_rectangle([x0, y - zh * 0.34, x0 + br, y + zh * 0.34], radius=14, fill=(150, 110, 70) if hoch else (120, 200, 170))
        rz = random.Random(i)
        for _ in range(int(wert * 0.7)):
            px = x0 + 8 + rz.random() * max(1, br - 16)
            py = y + rz.uniform(-zh * 0.24, zh * 0.24) + 3 * math.sin(t * 1.5 + px)
            d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(70, 50, 38))
        d.text((x0 + br + 22, y), f"{wert * a_:.0f}", font=schrift(70), fill=farbe, anchor="lm")
    for yy in range(int(oben - 10), int(oben + n * zh), 24):
        d.line([(wx, yy), (wx, yy + 12)], fill=CREME, width=4)
    pop(d, B / 2, 440, p.get("titel", "FEINSTAUB"), p.get("titel_g", 124), t - 0.05, fill=CREME)
    d.text((B / 2, 528), p.get("unter", "JAHRESMITTEL IN µg/m³"), font=schrift(50), fill=MIDNIGHT, anchor="mm", stroke_width=6, stroke_fill=CREME)
    if t < p.get("zeile_bis", dauer):
        _pille(d, B / 2, 1500, p.get("zeile", ""), p.get("g", 76), t - p.get("zeile_bei", dauer * 0.85), fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    return img


# --- Laufschuhe (14.12.2026): Prüfstand, Kilometerzähler, weich gegen hart ------

def _schaum(d, x0, y0, x1, y1, druck: float, farbe=SOFT_BLUE, seed: int = 3) -> None:
    """Schaum im Querschnitt: Bläschen, die unter Druck (0–1) flach werden."""
    d.rounded_rectangle([x0, y0, x1, y1], radius=int(min(22, (y1 - y0) / 2)), fill=farbe, outline=MIDNIGHT, width=6)
    rng = random.Random(seed)
    h = y1 - y0
    for _ in range(int((x1 - x0) / 16)):
        cx, cy = rng.uniform(x0 + 18, x1 - 18), rng.uniform(y0 + 12, y1 - 12)
        r = rng.uniform(6, 13)
        ry = max(2.0, min(r, h / 4) * (1 - 0.75 * druck))
        d.ellipse([cx - r, cy - ry, cx + r, cy + ry], fill=WEISS, outline=(120, 176, 198), width=2)


def schuh(breite: int = 440, platt: float = 0.0, farbe=CORAL, sohle=SOFT_BLUE, hart: bool = False) -> Image.Image:
    """Laufschuh von der Seite. `platt` 0–1 drückt die Zwischensohle zusammen."""
    k = 2 * breite / 440                       # doppelt groß zeichnen, dann verkleinern
    img = Image.new("RGBA", (int(480 * k), int(300 * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    hs = (64 if not hart else 34) * (1 - 0.5 * platt)
    by = 280                                   # Boden
    ty = by - 12 - hs                          # Oberkante der Zwischensohle
    P = lambda pts: [((x + 20) * k, y * k) for x, y in pts]
    r = MIDNIGHT
    # Schaft
    schaft = [(8, ty), (0, ty - 104), (14, ty - 150), (64, ty - 152), (92, ty - 124), (150, ty - 130),
              (176, ty - 170), (206, ty - 156), (300, ty - 70), (384, ty - 46), (428, ty - 12), (424, ty)]
    d.polygon(P(schaft), fill=farbe)
    d.line(P(schaft + [schaft[0]]), fill=r, width=int(7 * k), joint="curve")
    d.polygon(P([(0, ty - 104), (14, ty - 150), (64, ty - 152), (58, ty - 96)]), fill=MIDNIGHT)          # Fersenkappe
    d.polygon(P([(330, ty - 58), (384, ty - 46), (428, ty - 12), (424, ty), (336, ty)]), fill=CREME)   # Zehenkappe
    d.line(P([(330, ty - 58), (336, ty)]), fill=r, width=int(5 * k))
    for i in range(2):                                                                                  # Streifen
        d.line(P([(120 + i * 44, ty - 6), (176 + i * 44, ty - 96 + i * 16)]), fill=CREME, width=int(16 * k))
    for i in range(4):                                                                                  # Schnürung
        x = 196 + i * 28
        y = ty - 150 + i * 26
        d.line(P([(x - 16, y + 24), (x + 16, y - 2)]), fill=WEISS, width=int(8 * k))
    # Zwischensohle
    zw = [(-6, ty), (432, ty - 4), (444, ty + hs * 0.35), (404, ty + hs - 10), (340, ty + hs), (0, ty + hs), (-10, ty + hs * 0.5)]
    d.polygon(P(zw), fill=sohle if not hart else (176, 188, 202))
    d.line(P(zw + [zw[0]]), fill=r, width=int(7 * k), joint="curve")
    if not hart:
        rng = random.Random(5)
        for _ in range(26):
            cx, cy = rng.uniform(14, 400), rng.uniform(ty + 12, ty + hs - 10)
            rr = rng.uniform(5, 9)
            ry = max(1.5, rr * (1 - 0.8 * platt))
            d.ellipse([(cx - rr + 20) * k, (cy - ry) * k, (cx + rr + 20) * k, (cy + ry) * k], fill=WEISS)
    d.rounded_rectangle([(20 - 8) * k, (ty + hs) * k, (20 + 342) * k, by * k], radius=int(5 * k), fill=MIDNIGHT)   # Laufsohle
    d.polygon(P([(340, ty + hs), (404, ty + hs - 10), (444, ty + hs * 0.35), (446, ty + hs * 0.35 + 12), (408, ty + hs + 2), (342, by)]), fill=MIDNIGHT)
    return img.resize((img.width // 2, img.height // 2), Image.LANCZOS)


@lru_cache(maxsize=None)
def labor() -> Image.Image:
    """Prüflabor: geflieste Wand, Regal mit Schuhkartons, Werkbank."""
    img = Image.new("RGBA", (B, H), (226, 238, 242, 255))
    d = ImageDraw.Draw(img)
    for x in range(0, B, 120):
        d.line([(x, 0), (x, 1380)], fill=(208, 224, 230), width=4)
    for y in range(0, 1380, 120):
        d.line([(0, y), (B, y)], fill=(208, 224, 230), width=4)
    d.rectangle([0, 1380, B, H], fill=(38, 52, 66))
    d.rectangle([0, 1380, B, 1394], fill=MIDNIGHT)
    for x in range(0, B, 180):
        d.line([(x, 1394), (x - 120, H)], fill=(52, 68, 84), width=6)
    d.rounded_rectangle([40, 1200, B - 40, 1240], radius=10, fill=(150, 112, 84), outline=MIDNIGHT, width=6)    # Werkbank
    for x in (90, B - 110):
        d.rectangle([x, 1240, x + 26, 1384], fill=MIDNIGHT)
    return img


def _anzeige(d, x0, y0, x1, y1, oben: str, wert: str, farbe=CREME, g: float = 120) -> None:
    d.rounded_rectangle([x0, y0, x1, y1], radius=26, fill=MIDNIGHT, outline=CREME, width=6)
    d.text(((x0 + x1) / 2, y0 + 40), oben, font=schrift(40), fill=SOFT_BLUE, anchor="mm")
    d.text(((x0 + x1) / 2, (y0 + y1) / 2 + 22), wert, font=schrift(g), fill=farbe, anchor="mm")


def _daempfbalken(d, x0, y, x1, anteil: float, t_auf: float) -> None:
    """Balken „Dämpfung“: Blau solange voll, Coral sobald er sinkt."""
    if t_auf <= 0:
        return
    farbe = SOFT_BLUE if anteil > 0.97 else CORAL
    d.rounded_rectangle([x0, y - 26, x1, y + 26], radius=26, fill=(24, 62, 84), outline=CREME, width=5)
    d.rounded_rectangle([x0 + 6, y - 20, x0 + 6 + (x1 - x0 - 12) * anteil, y + 20], radius=20, fill=farbe)


def sz_pruefstand(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Maschinentest: Ein Stempel drückt auf die Ferse, Kilometer laufen hoch, die Dämpfung sinkt."""
    p = p or {}
    img = labor().copy()
    d = ImageDraw.Draw(img)
    lauf_k = weich((t - p.get("start_bei", 0.3)) / max(0.5, p.get("lauf_dauer", dauer * 0.5)))
    km = float(p.get("km", 80)) * lauf_k
    rest = 1 - (1 - float(p.get("rest", 0.75))) * lauf_k
    schlag = abs(math.sin(t * 9)) if lauf_k < 1 else 0.0
    # Maschine
    d.rounded_rectangle([150, 560, 930, 620], radius=14, fill=METALL_E, outline=MIDNIGHT, width=7)
    for x in (170, 880):
        d.rectangle([x, 620, x + 34, 1204], fill=METALL_E, outline=MIDNIGHT, width=6)
    d.rounded_rectangle([110, 1160, 970, 1206], radius=12, fill=METALL_E, outline=MIDNIGHT, width=7)
    d.rounded_rectangle([540, 640, 820, 700], radius=10, fill=MIDNIGHT)
    d.text((680, 670), p.get("schild", "PRÜFSTAND"), font=schrift(40), fill=CREME, anchor="mm")
    sy = 810 + 58 * schlag                                      # Stempel
    d.rectangle([336, 620, 364, sy - 40], fill=CREME, outline=MIDNIGHT, width=5)
    d.rounded_rectangle([280, sy - 44, 420, sy + 6], radius=12, fill=CORAL, outline=MIDNIGHT, width=7)
    sch = schuh(520, platt=(1 - rest) * 1.6 + 0.25 * schlag)
    aufkleben(img, sch, 560, 1166)
    d = ImageDraw.Draw(img)
    if schlag > 0.7:                                            # kleine Stoßlinien
        for dx in (-110, 110):
            d.line([(400 + dx, 1100), (400 + dx * 1.3, 1080)], fill=MIDNIGHT, width=6)
    pop(d, B / 2, 450, p.get("titel", "TEST AN DER MASCHINE"), p.get("titel_g", 96), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    _anzeige(d, 60, 1250, 420, 1470, "KILOMETER", f"{km:.0f}")
    _anzeige(d, 450, 1250, B - 60, 1470, "DÄMPFUNG", f"{rest * 100:.0f} %", farbe=SOFT_BLUE if rest > 0.97 else CORAL)
    _pille(d, 760, 760, p.get("pille", "−25 %"), p.get("g", 96), t - p.get("pille_bei", dauer * 0.6), fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    return img


def sz_schuhkm(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Am Fuß echter Läufer: Kilometerzähler bis 800, Dämpfung sinkt langsamer; dann teuer = günstig."""
    p = p or {}
    img = sommertag(t * 0.6)
    lauf_k = weich((t - p.get("start_bei", 0.4)) / max(0.5, p.get("lauf_dauer", dauer * 0.45)))
    km = float(p.get("km", 800)) * lauf_k
    rest = 1 - (1 - float(p.get("rest", 0.70))) * lauf_k
    aufkleben(img, lauf(t, tempo=1.6, hoehe=440), 300, 1404)
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 450, p.get("titel", "AM FUSS"), p.get("titel_g", 120), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    _anzeige(d, 60, 560, 500, 800, "KILOMETER", f"{km:.0f}", g=140)
    _anzeige(d, 530, 560, B - 60, 800, "DÄMPFUNG ÜBRIG", f"{rest * 100:.0f} %", farbe=SOFT_BLUE if rest > 0.97 else CORAL, g=140)
    _daempfbalken(d, 60, 850, B - 60, rest, 1)
    tb = t - p.get("preis_bei", dauer * 0.75)                  # teuer = günstig
    if tb > 0:
        d.rounded_rectangle([540, 920, B - 50, 1372], radius=28, fill=MIDNIGHT, outline=CREME, width=6)
        for i, farbe in enumerate((GELB, SOFT_BLUE)):
            cy = 1040 + i * 210
            if tb - i * 0.25 <= 0:
                continue
            aufkleben(img, schuh(max(40, int(270 * federn((tb - i * 0.25) / 0.35))), farbe=CORAL if i == 0 else (112, 160, 190)), 700, cy + 96)
            d = ImageDraw.Draw(img)
            d.polygon([(870, cy), (906, cy - 34), (1006, cy - 34), (1006, cy + 34), (906, cy + 34)], fill=farbe, outline=MIDNIGHT)
            d.ellipse([896, cy - 8, 912, cy + 8], fill=MIDNIGHT)
            d.text((960, cy), "€€€" if i == 0 else "€", font=schrift(44), fill=MIDNIGHT, anchor="mm")
        _pille(d, B / 2, 1500, p.get("gleich", "TEUER = GÜNSTIG"), 76, tb - 0.6, fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    return img


def sz_ausgleich(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Der Körper gleicht aus: Die Sohle wird flacher, der Schritt passt sich an, die Belastung bleibt."""
    p = p or {}
    img = tag(t * 0.6)
    k = weich((t - p.get("start_bei", 0.5)) / max(0.5, p.get("dauer_platt", dauer * 0.4)))
    aufkleben(img, lauf(t, tempo=1.6 - 0.25 * k, hoehe=520), B / 2 - 20, 1404)
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 440, p.get("titel", "DEIN KÖRPER GLEICHT AUS"), p.get("titel_g", 84), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    d.rounded_rectangle([50, 540, 520, 860], radius=28, fill=MIDNIGHT, outline=CREME, width=6)
    d.text((285, 580), p.get("links", "DÄMPFUNG SINKT"), font=schrift(42), fill=SOFT_BLUE, anchor="mm")
    aufkleben(img, schuh(380, platt=k * 0.9), 285, 830)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([560, 540, B - 50, 860], radius=28, fill=MIDNIGHT, outline=CREME, width=6)
    d.text((795, 580), p.get("rechts", "BELASTUNG"), font=schrift(42), fill=SOFT_BLUE, anchor="mm")
    for i in range(7):                                         # Messkurve: bleibt auf gleicher Höhe
        x = 600 + i * 62
        h = 100 + 8 * math.sin(t * 5 + i * 1.3)
        d.rounded_rectangle([x, 834 - h, x + 40, 834], radius=8, fill=GELB)
    d.line([(590, 726), (B - 80, 726)], fill=CREME, width=4)
    _pille(d, 795, 662, p.get("gleich", "BLEIBT GLEICH"), 44, t - p.get("gleich_bei", dauer * 0.7), fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    _pille(d, B / 2, 1500, p.get("zeile", "SCHRITT ANGEPASST"), p.get("g", 80), t - p.get("zeile_bei", dauer * 0.45), fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    return img


def _pflaster(d, cx, cy, s: float = 1.0) -> None:
    w, h = 74 * s, 26 * s
    d.rounded_rectangle([cx - w, cy - h, cx + w, cy + h], radius=int(h), fill=(240, 200, 160), outline=MIDNIGHT, width=6)
    d.rounded_rectangle([cx - w * 0.36, cy - h + 6, cx + w * 0.36, cy + h - 6], radius=8, fill=CREME, outline=MIDNIGHT, width=4)
    for dx in (-0.68, 0.68):
        for dy in (-0.35, 0.35):
            d.ellipse([cx + w * dx - 4, cy + h * dy - 4, cx + w * dx + 4, cy + h * dy + 4], fill=MIDNIGHT)


def sz_weichhart(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Zwei Gruppen, weiche und härtere Schuhe: Die Pflaster stapeln sich rechts höher."""
    p = p or {}
    img = labor().copy()
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 440, p.get("titel", "848 LÄUFER"), p.get("titel_g", 120), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    pop(d, B / 2, 540, p.get("unter", "6 MONATE · ZUFÄLLIG VERTEILT"), 50, t - 0.5, fill=MIDNIGHT, kontur=CREME, rand=6)
    bei = _zeitpunkte(p, 2, dauer, 0.25, 0.6)
    spalten = ((290, p.get("links", "WEICH"), int(p.get("n_links", 2)), False, SOFT_BLUE),
               (790, p.get("rechts", "HÄRTER"), int(p.get("n_rechts", 3)), True, CORAL))
    for i, (cx, name, n, hart, farbe) in enumerate(spalten):
        d.rounded_rectangle([cx - 220, 1020, cx + 220, 1204], radius=24, fill=MIDNIGHT, outline=farbe, width=8)
        d.text((cx, 1112), name, font=schrift(72), fill=farbe, anchor="mm")
        aufkleben(img, schuh(340, hart=hart, farbe=CORAL if not hart else (112, 160, 190)), cx, 1026)
        d = ImageDraw.Draw(img)
        for j in range(n):
            tj = t - bei[1] - j * 0.3 - i * 0.15
            if tj > 0:
                _pflaster(d, cx + (18 if j % 2 else -18), 760 - j * 70 - 60 * (1 - federn(tj / 0.3)), 1.0)
    _pille(d, B / 2, 1330, p.get("zeile", "HÄRTER: MEHR VERLETZUNGEN"), p.get("g", 64), t - p.get("zeile_bei", dauer * 0.7), fill=CORAL, rand=MIDNIGHT, farbe=WEISS)
    return img


def sz_schuhcheck(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Woran du es merkst: großer Schuh mit Hinweisen, dann „Tauschen“."""
    p = p or {}
    img = sommertag(0.0).copy()
    d = ImageDraw.Draw(img)
    bei = _zeitpunkte(p, 3, dauer, 0.15, 0.8)
    platt = 0.9 * weich((t - bei[0] + 0.3) / 0.8)
    aufkleben(img, schuh(760, platt=platt), B / 2, 1400)
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 450, p.get("titel", "WORAN DU ES MERKST"), p.get("titel_g", 96), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    hinweise = p.get("hinweise", ["HART & PLATT", "ES ZWICKT"])
    if t > bei[0]:
        _pille(d, 300, 1470, hinweise[0], 60, t - bei[0], fill=MIDNIGHT, rand=CORAL)
    if t > bei[1]:
        _pille(d, 300, 800, hinweise[1], 60, t - bei[1], fill=MIDNIGHT, rand=CORAL)
        bx, by_ = 250, 940                                     # Blitz an der Ferse
        d.polygon([(bx, by_ - 70), (bx - 50, by_ + 10), (bx - 8, by_ + 10), (bx - 30, by_ + 80), (bx + 44, by_ - 12), (bx, by_ - 12)],
                  fill=GELB, outline=MIDNIGHT)
    _pille(d, 760, 700, p.get("zeile", "TAUSCHEN!"), p.get("g", 92), t - bei[2], fill=GRUEN, rand=MIDNIGHT, farbe=WEISS)
    return img


# Läufe eines Monats (Anteil am längsten Lauf); der vorletzte ist der längste
_MONAT = (0.42, 0.55, 0.36, 0.78, 0.44, 0.52, 0.38, 0.86, 0.46, 0.58, 0.40, 1.0, 0.50)


def sz_laufbalken(t: float, dauer: float, p: dict | None = None) -> Image.Image:
    """Wenige, große Balken mit Kilometerzahl – eine Aussage je Szene.
    `wochen` [[Name, km], [Name, km]]: zwei Wochen nebeneinander; `woche_neu` lässt die zweite ab
    `woche_bei` weiterwachsen, darüber steht der Sprung in Prozent.
    Sonst `laeufe` (km der letzten Läufe) und rechts der Lauf von HEUTE: `neu_km` (wächst ab
    `neu_bei` von `neu_von_km`), `neu_farbe`, `marke`; `laengster_bei` hebt den längsten hervor;
    `linie_km` + `linie_text` zeichnen die Grenze. `kopf` oben in der Karte, `pille` darunter."""
    p = p or {}
    img = tag(t * 0.6)
    aufkleben(img, lauf(t, tempo=1.5, hoehe=300), p.get("lauf_x", 150), 1404)
    d = ImageDraw.Draw(img)
    pop(d, B / 2, 430, p.get("titel", ""), p.get("titel_g", 110), t - 0.05, fill=MIDNIGHT, kontur=CREME)
    x0, y0, x1, y1 = 50, 500, B - 50, 1080
    d.rounded_rectangle([x0, y0, x1, y1], radius=30, fill=MIDNIGHT, outline=CREME, width=6)
    grund_y = y1 - 96
    hoch = grund_y - y0 - 150                                  # Platz für den höchsten Balken
    skala = float(p.get("skala", 32))
    d.line([(x0 + 30, grund_y), (x1 - 30, grund_y)], fill=CREME, width=4)
    if p.get("kopf") and t >= p.get("kopf_bei", 0):
        d.text((x0 + 40, y0 + 48), p["kopf"], font=schrift(38), fill=SOFT_BLUE, anchor="lm")

    def balken(xm, bw, km, farbe, unten_text="", oben_text=None, g=52, text_farbe=CREME, innen=False):
        h = hoch * km / skala
        d.rounded_rectangle([xm - bw / 2, grund_y - h, xm + bw / 2, grund_y], radius=14, fill=farbe)
        if innen:                                              # Zahl im Balken (wenn darüber die Grenzlinie läuft)
            d.text((xm, grund_y - h + 36), f"{km:.0f} KM", font=schrift(min(g, 42)), fill=MIDNIGHT, anchor="mm")
            return grund_y - h
        d.text((xm, grund_y - h - 36), oben_text if oben_text is not None else f"{km:.0f} KM".replace(".", ","),
               font=schrift(g), fill=text_farbe, anchor="mm")
        if unten_text:
            d.text((xm, grund_y + 44), unten_text, font=schrift(34), fill=SOFT_BLUE, anchor="mm")
        return grund_y - h

    grau = (96, 134, 160)
    if p.get("wochen"):                                        # zwei Wochen im Vergleich
        (n1, k1), (n2, k2) = p["wochen"][:2]
        skala = float(p.get("skala", 50))
        balken(330, 230, k1 * federn((t - 0.2) / 0.4), grau, n1, f"{k1:.0f} KM")
        tw = t - p.get("woche_bei", dauer * 0.6)
        ziel = float(p.get("woche_neu", k2))
        km2 = (k2 + (ziel - k2) * weich(tw / 0.8)) * federn((t - 0.7) / 0.4)
        if t > 0.7:
            balken(750, 230, km2, CORAL, n2, f"{km2:.0f} KM")
            sprung = (km2 / k1 - 1) * 100
            _pille(d, 540, y0 + 130, f"+{sprung:.0f} %", 64, t - 1.1, fill=GELB, rand=MIDNIGHT, farbe=MIDNIGHT)
    else:                                                      # die letzten Läufe und der Lauf von heute
        laeufe = p.get("laeufe", [8, 10, 6, 15, 9])
        n = len(laeufe) + 1
        schritt = (x1 - x0 - 80) / n
        bw = schritt * 0.66
        lang_i = max(range(len(laeufe)), key=lambda i: laeufe[i])
        hervor = p.get("laengster_bei") is not None and t >= p["laengster_bei"]
        for i, km in enumerate(laeufe):
            k = 1.0 if p.get("fertig") else federn((t - 0.1 - i * 0.1) / 0.3)
            if k <= 0:
                continue
            xm = x0 + 40 + schritt * (i + 0.5)
            ist = hervor and i == lang_i
            innen = bool(p.get("linie_km")) and km >= 12
            oben = balken(xm, bw, km * k, SOFT_BLUE if ist else grau, g=56 if ist else 44,
                          text_farbe=CREME if ist or not hervor else (150, 176, 196), innen=innen)
            if ist:
                d.text((xm, oben - (130 if innen else 96)), "LÄNGSTER", font=schrift(38), fill=GELB, anchor="mm")
        xh = x0 + 40 + schritt * (n - 0.5)
        d.text((xh, grund_y + 44), "HEUTE", font=schrift(34), fill=SOFT_BLUE, anchor="mm")
        if p.get("linie_km"):                                  # Grenze: längster Lauf plus zehn Prozent
            tl = t - p.get("linie_bei", dauer * 0.5)
            if tl > 0:
                yl = grund_y - hoch * float(p["linie_km"]) / skala
                ende = x0 + 30 + (x1 - x0 - 60) * weich(tl / 0.5)
                x = x0 + 30
                while x < ende:
                    d.line([(x, yl), (min(x + 24, ende), yl)], fill=GELB, width=6)
                    x += 40
                if tl > 0.3 and p.get("linie_text"):
                    d.text((x0 + 44, yl - 40), p["linie_text"], font=schrift(48), fill=GELB, anchor="lm")
        if p.get("neu_km") is not None:
            tn = t - p.get("neu_bei", dauer * 0.3)
            if tn > 0 or p.get("neu_von_km") is not None:
                von = float(p.get("neu_von_km", 0))
                km = von + (float(p["neu_km"]) - von) * weich(max(0, tn) / p.get("neu_dauer", 0.7))
                farbe = GRUEN if p.get("neu_farbe") == "gruen" else CORAL
                oben = balken(xh, bw, km, farbe, g=60, innen=bool(p.get("linie_km")))
                if p.get("marke") and tn > p.get("neu_dauer", 0.7):
                    _pille(d, xh - 20, oben - 110, p["marke"], 44, tn - p.get("neu_dauer", 0.7), fill=farbe, rand=CREME, farbe=WEISS)
    _pille(d, B / 2 + 110, 1240, p.get("pille", ""), p.get("pille_g", 78), t - p.get("pille_bei", dauer * 0.6),
           fill=GRUEN if p.get("pille_farbe") == "gruen" else CORAL, rand=MIDNIGHT, farbe=WEISS)
    return img


SZENEN = {"laufbalken": sz_laufbalken, "pruefstand": sz_pruefstand, "schuhkm": sz_schuhkm, "ausgleich": sz_ausgleich, "weichhart": sz_weichhart, "schuhcheck": sz_schuhcheck, "staedte": sz_staedte, "atmung": sz_atmung, "strasse": sz_strasse, "ozon": sz_ozon, "luftmerk": sz_luftmerk, "lufthook": sz_lufthook, "hoehe": sz_hoehe, "hoehenlager": sz_hoehenlager, "smog": sz_smog, "gymluft": sz_gymluft, "frage": sz_frage, "denken": sz_denken, "zahl": sz_zahl, "kacheln": sz_kacheln,
          "balken": sz_balken, "gesicht": sz_gesicht, "haltung": sz_haltung, "flutlicht": sz_flutlicht, "bahnen": sz_bahnen, "figur": sz_figur, "schichten": sz_schichten, "rad": sz_rad, "hook": sz_hook, "raten": sz_raten, "entwarnung": sz_entwarnung, "stunde": sz_stunde,
          "fass": sz_fass, "test": sz_test, "gefuehl": sz_gefuehl, "schluss": sz_schluss,
          "liste": sz_liste, "wette": sz_wette, "mentions": sz_mentions,
          "dawghook": sz_dawghook, "fahrplan": sz_fahrplan, "berg": sz_berg, "kurve": sz_kurve, "wind": sz_wind, "temp": sz_temp, "verlauf": sz_verlauf, "hilft": sz_hilft, "kalender": sz_kalender, "ziel": sz_ziel, "treppe": sz_treppe, "wahrheit": sz_wahrheit, "urteil": sz_urteil}


# Weitere Szenen und Titelbild-Dekos liegen in eigenen Dateien
# scripts/erklaer_sz_*.py (25.12.2026: 20 Reels auf einmal – eine Datei je
# Themengruppe statt einer immer längeren hier). Jede Datei nennt
# `SZENEN = {"name": sz_name, …}` und optional `DEKOS = {"name": fn}` mit
# fn(img, c, lage) für das Titelbild (lage: unten, oben_fig, titel_unten,
# farbe, grund, akzent, schrift_farbe). Geladen wird beim ersten Gebrauch,
# nicht beim Import: Die Dateien importieren dieses Modul selbst.
DEKOS: dict = {}
_EXTRA_GELADEN = False


def lade_extra() -> None:
    global _EXTRA_GELADEN
    if _EXTRA_GELADEN:
        return
    _EXTRA_GELADEN = True
    import importlib
    ordner = Path(__file__).resolve().parent
    if str(ordner) not in sys.path:
        sys.path.insert(0, str(ordner))
    for datei in sorted(ordner.glob("erklaer_sz_*.py")):
        m = importlib.import_module(datei.stem)
        SZENEN.update(getattr(m, "SZENEN", {}))
        DEKOS.update(getattr(m, "DEKOS", {}))


# --- Untertitel: Wort für Wort ----------------------------------------------

def _sprechgewicht(w: str) -> float:
    """Sprechdauer eines Worts grob nach Silben (Vokalgruppen) statt nach Buchstaben –
    „Pasta-Party“ hat 4 Silben, nicht 11 Zeichen (30.11.2026: Untertitel hinkten am Anfang)."""
    import re as _re
    silben = len(_re.findall(r"[aeiouäöüyAEIOUÄÖÜY]+", w))
    pause = 0.6 if w[-1:] in ".?!:," else 0.0
    return max(1, silben) + 0.4 + pause


def wortzeiten(szenen: list[dict]) -> list[tuple[str, float, float, int]]:
    """(Wort, von, bis, Gruppe) – die Zeit je Wort nach seiner Länge verteilt.

    Mit Sprecher nennt die Vorlage je Szene `teile`: [[von, bis, Wörter], …] –
    die Satzstücke der Aufnahme (aus `ffmpeg … silencedetect`), damit das
    markierte Wort auch nach einer Sprechpause stimmt.
    """
    aus, gruppe = [], 0
    for s in szenen:
        woerter = s["text"].split()
        teile = s.get("teile") or [[s["von"], s["sprech_bis"], len(woerter)]]
        if sum(t[2] for t in teile) != len(woerter):
            raise ValueError(f"teile passen nicht zum Text: {s['text']!r}")
        zeile, i = 0, 0
        for von, bis, n in teile:
            stueck = woerter[i:i + n]
            i += n
            gesamt = sum(_sprechgewicht(w) for w in stueck)
            t = von
            for w in stueck:
                dt = (bis - von) * _sprechgewicht(w) / gesamt
                if zeile + len(w) > 17 and zeile:
                    gruppe, zeile = gruppe + 1, 0
                aus.append((w, t, t + dt, gruppe))
                zeile += len(w) + 1
                t += dt
                if w[-1] in ".?!:":
                    gruppe, zeile = gruppe + 1, 0
        gruppe += 1
    return aus


def untertitel(img: Image.Image, woerter, t: float) -> None:
    aktiv = [w for w in woerter if w[1] <= t < w[2]] or [w for w in woerter if w[1] <= t][-1:]
    if not aktiv:
        return
    zeile = [w for w in woerter if w[3] == aktiv[0][3]]
    f = text_schrift(64, True)
    breiten = [f.getlength(w[0]) for w in zeile]
    luecke = 22
    gesamt = sum(breiten) + luecke * (len(zeile) - 1)
    x, y = (B - gesamt) / 2, 300
    ebene = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ebene)
    d.rounded_rectangle([x - 34, y - 56, x + gesamt + 34, y + 56], radius=30, fill=MIDNIGHT + (200,))
    for w, b in zip(zeile, breiten):
        if w is aktiv[0]:
            d.rounded_rectangle([x - 12, y - 42, x + b + 12, y + 42], radius=20, fill=CORAL + (255,))
        farbe = WEISS if w[1] <= t else (150, 176, 190)
        d.text((x, y), w[0], font=f, fill=farbe, anchor="lm")
        x += b + luecke
    img.alpha_composite(ebene)


# --- Rendern ----------------------------------------------------------------

def plane(spec: dict) -> list[dict]:
    szenen, t = [], 0.0
    zeiten = spec.get("zeiten")
    for i, s in enumerate(spec["szenen"]):
        ende = None
        if zeiten:
            # [von, bis] oder [von, bis, Ende des Sprechens] aus der Aufnahme
            von, bis, *rest = zeiten[i]
            ende = rest[0] if rest else None
        else:
            von, bis = t, t + len(s["text"]) / ZEICHEN_JE_S + PAUSE_S
        szenen.append({**s, "von": von, "bis": bis, "sprech_bis": ende or bis - PAUSE_S * 0.6})
        t = bis
    return szenen


def bild_bei(szenen: list[dict], woerter, t: float) -> Image.Image:
    lade_extra()
    s = next((x for x in szenen if x["von"] <= t < x["bis"]), szenen[-1])
    img = SZENEN[s["bild"]](t - s["von"], s["bis"] - s["von"], s)
    untertitel(img, woerter, t + UNTERTITEL_VORLAUF)
    return img


def rendere(vorlage: Path, ziel: Path, stimme: Path | None = None) -> float:
    spec = json.loads(vorlage.read_text(encoding="utf-8"))
    szenen = plane(spec)
    woerter = wortzeiten(szenen)
    gesamt = szenen[-1]["bis"] + 0.6
    with tempfile.TemporaryDirectory() as tmp:
        beat = Path(tmp) / "beat.wav"
        insta_musik.schreibe_wav(beat, gesamt + 0.2, int(spec.get("seed", 5)),
                                 schnitte=[s["von"] for s in szenen[1:]])
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{B}x{H}",
               "-r", str(FPS), "-i", "-", "-i", str(beat)]
        if stimme:
            cmd += ["-i", str(stimme), "-filter_complex",
                    "[1:a]volume=0.16[b];[2:a]volume=1.0[s];[s][b]amix=inputs=2:duration=longest:normalize=0[a]",
                    "-map", "0:v", "-map", "[a]"]
        else:
            cmd += ["-filter_complex", "[1:a]volume=0.5[a]", "-map", "0:v", "-map", "[a]"]
        cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac",
                "-b:a", "192k", "-t", f"{gesamt:.2f}", "-movflags", "+faststart", str(ziel)]
        p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for i in range(int(gesamt * FPS)):
            p.stdin.write(bild_bei(szenen, woerter, i / FPS).convert("RGB").tobytes())
        p.stdin.close()
        if p.wait():
            raise RuntimeError("ffmpeg ist gescheitert")
    return gesamt


def rendere_beitrag(thema: str, ordner: Path) -> dict:
    """Für den täglichen Lauf (insta_lauf.rendere_beitrag): reel.mp4 und
    cover.jpg nach `ordner`, Metadaten wie insta_video.rendere. Die
    Sprecheraufnahme liegt neben der Vorlage (<thema>.mp3); ohne sie läuft
    nur der Beat."""
    vorlage = Path(__file__).resolve().parent.parent / "marketing" / "instagram" / "erklaer" / f"{thema}.json"
    stimme = vorlage.with_suffix(".mp3")
    ordner.mkdir(parents=True, exist_ok=True)
    dauer = rendere(vorlage, ordner / "reel.mp4", stimme if stimme.exists() else None)
    szenen = plane(json.loads(vorlage.read_text(encoding="utf-8")))
    t = szenen[0]["von"] + (szenen[0]["bis"] - szenen[0]["von"]) * 0.9
    titelbild(json.loads(vorlage.read_text(encoding="utf-8"))).convert("RGB").save(ordner / "cover.jpg", quality=92)
    return {"dauer_s": round(dauer, 1), "thumb_offset_ms": int(t * 1000), "hintergrund": {"art": "gezeichnet"},
            "nachweis": None, "musik": "Sprecher + Beat" if stimme.exists() else "Beat",
            "einstieg": None, "uebergang": None, "cover": "cover.jpg"}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("vorlage", type=Path)
    ap.add_argument("--aus", type=Path, required=True)
    ap.add_argument("--stimme", type=Path, help="Sprachaufnahme (mp3/wav)")
    ap.add_argument("--bogen", type=Path, help="statt des Videos: ein Bild je Szene als Übersicht")
    a = ap.parse_args(argv)
    if a.bogen:
        spec = json.loads(a.vorlage.read_text(encoding="utf-8"))
        szenen = plane(spec)
        woerter = wortzeiten(szenen)
        zeiten = [s["von"] + (s["bis"] - s["von"]) * f for s in szenen for f in (0.35, 0.9)]
        bogen = Image.new("RGB", (270 * 8, 480 * math.ceil(len(zeiten) / 8)), MIDNIGHT)
        for i, t in enumerate(zeiten):
            bogen.paste(bild_bei(szenen, woerter, t).convert("RGB").resize((270, 480)), (i % 8 * 270, i // 8 * 480))
        bogen.save(a.bogen)
        print(a.bogen)
        return 0
    t = rendere(a.vorlage, a.aus, a.stimme)
    print(f"{a.aus} ({t:.1f} s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
