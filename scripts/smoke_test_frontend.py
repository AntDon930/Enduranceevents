#!/usr/bin/env python3
"""Rauchtest der Webseite: startet einen lokalen Server, öffnet die drei
Seiten in Chromium und prüft, was sich nur im echten Browser prüfen lässt.

`test_scraper_lib.py` prüft die Daten und den Python-Teil; hier geht es um
die Seite selbst: lädt sie ohne Fehler, bricht nichts auf Handybreite aus
seinem Kasten, klappen die zusammengefassten Veranstaltungen richtig auf,
öffnet sich das Filter-Panel, liegt hinter dem Kalender-Knopf eine echte
.ics-Datei, überleben die Filter den Weg Liste → Karte → Liste.

Aufruf:

    python3 scripts/smoke_test_frontend.py           # alles
    python3 scripts/smoke_test_frontend.py --sichtbar  # mit Browserfenster

Ohne Playwright oder ohne Chromium bricht das Skript mit Hinweis und
Rückgabewert 0 ab - so wie die übersprungenen Scraper. Es soll niemandem
den Weg versperren, der nur die Daten anfasst.

In dieser Sandbox blockt der Proxy die CDNs per TLS; Leaflet kommt dann
nicht an. Die Kartenprüfungen melden das und gelten als übersprungen,
nicht als Fehler - `--ignore-certificate-errors` ist deshalb gesetzt.
"""

from __future__ import annotations

import datetime
import functools
import glob
import json
import http.server
import subprocess
import re
import os
import socket
import socketserver
import sys
import threading
import urllib.parse

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Ergebnisse: (bestanden?, Text)
ergebnisse: list[tuple[bool, str]] = []
uebersprungen: list[str] = []


def pruefe(bedingung: bool, text: str) -> bool:
    ergebnisse.append((bool(bedingung), text))
    print(("  ✓ " if bedingung else "  ✗ ") + text)
    return bool(bedingung)


def ueberspringe(text: str) -> None:
    uebersprungen.append(text)
    print("  – übersprungen: " + text)


def starte_server() -> tuple[socketserver.TCPServer, int]:
    """Serviert das Repository auf einem freien Port (wie `python3 -m http.server`)."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    class Leise(http.server.SimpleHTTPRequestHandler):
        """Wie SimpleHTTPRequestHandler, nur ohne Zeile je Abruf."""

        # Chromium öffnet Verbindungen auf Vorrat und schickt darauf
        # nichts - ohne Frist wartete der Handler ewig auf die erste Zeile.
        timeout = 10

        def log_message(self, *args):   # noqa: A003 - Name kommt aus der Basisklasse
            pass

    class Server(socketserver.ThreadingTCPServer):
        # MEHRSPURIG (14.10.2026): Mit dem einspurigen TCPServer blockierte
        # eine solche Vorrats-Verbindung den ganzen Server - der nächste
        # Seitenaufruf (admin.html mit der Firebase-Attrappe) lief in den
        # 30-Sekunden-Timeout, der Serverthread stand in rfile.readline().
        # Jede Verbindung bekommt jetzt ihren eigenen Thread.
        daemon_threads = True

        # Bricht der Browser einen Abruf ab (die Wartungs-Umleitung
        # verlässt die Liste, während events.web.json noch läuft), wirft
        # der Handler BrokenPipe - kein Fehler der Seite, nur Lärm im Log.
        def handle_error(self, request, client_address):
            import sys as _sys
            typ = _sys.exc_info()[0]
            if typ is not None and issubclass(typ, (BrokenPipeError, ConnectionResetError)):
                return
            super().handle_error(request, client_address)

    handler = functools.partial(Leise, directory=WURZEL)
    srv = Server(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, port


def finde_chromium() -> str | None:
    """Chromium aus PLAYWRIGHT_BROWSERS_PATH, sonst Playwrights eigener Pfad."""
    basis = os.environ.get("PLAYWRIGHT_BROWSERS_PATH")
    if basis:
        # chrome-linux64 seit Chromium 1243 (neuere Playwright-Fassungen).
        treffer = sorted(glob.glob(os.path.join(basis, "chromium-*/chrome-linux/chrome"))
                         + glob.glob(os.path.join(basis, "chromium-*/chrome-linux64/chrome")))
        if treffer:
            return treffer[-1]
    return None


# ---------------------------------------------------------------- Prüfungen

def seite_oeffnen(ctx, url, warten=".top-bar"):
    """Öffnet eine Seite und sammelt dabei Seitenfehler und 404er ein."""
    seite = ctx.new_page()
    probleme: list[str] = []
    seite.on("pageerror", lambda e: probleme.append("Skriptfehler: %s" % e))
    # Nur die eigenen Dateien zählen: geprüft wird diese Seite, nicht
    # fremde Dienste. In der CI gibt es echtes Netz, und eine 4xx-Antwort
    # von Firebase oder einem CDN hätte den Rauchtest sonst rot gemacht,
    # ohne dass an der Seite etwas kaputt ist.
    seite.on("response", lambda r: probleme.append("HTTP %s %s" % (r.status, r.url))
             if r.status >= 400 and "127.0.0.1" in r.url else None)
    seite.goto(url, wait_until="domcontentloaded")
    seite.wait_for_selector(warten, timeout=30000)
    return seite, probleme


# Bis 900 px (seit dem 13.10.2026; vorher bis 699) ist die Liste ein
# Stapel von Kacheln, und die Detail-Box
# liegt als Blatt ÜBER der Liste (body.detail-offen, mit Schleier). Auf
# 390 px gilt das für jede Prüfung hier: Wer nach dem Tippen auf eine
# Zeile noch etwas anderes anklicken will, muss das Blatt erst schließen
# - der Schleier fängt den Klick sonst ab (und Playwright wartet auf ein
# Element, das "pointer events" bekommt, bis zum Timeout).
TABLET_BREITE = 1024  # Tablet quer: die Tabelle (die Kacheln enden bei 900 px)


def im_kachelmodus(seite) -> bool:
    return bool(seite.evaluate("() => matchMedia('(max-width: 900px)').matches"))


def schliesse_blatt(seite) -> None:
    """Schließt die Detail-Box über das ✕, falls sie als Blatt offen ist."""
    if seite.evaluate("() => document.body.classList.contains('detail-offen')"):
        seite.evaluate("""() => { const x = document.querySelector('#detail-panel .detail-close');
            if (x) x.click(); }""")
        seite.wait_for_timeout(250)


# Seit dem 13.10.2026 liegen die Filterpillen auf Handybreite im
# Filter-Blatt (filter-ui.js filterSheet, site.css .filter-sheet): Wer
# dort eine Pille anklicken will, öffnet erst das Blatt - und schließt
# es danach, denn sein Schleier fängt jeden Klick auf die Seite ab. Am
# Rechner gibt es den Knopf nicht, beide Helfer tun dann nichts.
def im_filterblatt(seite) -> bool:
    return bool(seite.evaluate("() => document.body.classList.contains('filter-sheet-offen')"))


def oeffne_filterblatt(seite) -> None:
    if not im_kachelmodus(seite) or im_filterblatt(seite):
        return
    seite.locator("#filter-sheet-btn").click()
    seite.wait_for_timeout(350)


def schliesse_filterblatt(seite) -> None:
    if not im_filterblatt(seite):
        return
    # Programmatisch: ein offenes Panel könnte über dem ✕ liegen. Der
    # Klick läuft bis zum Dokument und schließt das Panel gleich mit.
    seite.evaluate("() => document.getElementById('filter-sheet-close').click()")
    seite.wait_for_timeout(300)


def pruefe_kopf(seite, name):
    """Kopfangaben (Symbol, Vorschau) und die Knopfreihe im blauen Kasten."""
    kopf = seite.evaluate("""() => ({
        icon: !!document.querySelector('link[rel=icon]'),
        touch: !!document.querySelector('link[rel=apple-touch-icon]'),
        beschreibung: !!document.querySelector('meta[name=description]'),
        og: !!document.querySelector('meta[property="og:title"]')
    })""")
    pruefe(all(kopf.values()), "%s: Symbol und Vorschau-Angaben im Kopf (%s)"
           % (name, ", ".join(k for k, v in kopf.items() if not v) or "vollständig"))
    raus = seite.evaluate("""() => {
        const b = document.querySelector('.top-bar'), a = document.querySelector('.top-actions');
        if (!b || !a) return 0;
        return Math.round(a.getBoundingClientRect().right - b.getBoundingClientRect().right);
    }""")
    pruefe(raus <= 0, "%s: Knopfreihe bleibt im Kasten (%+d px)" % (name, raus))
    ueberlauf = seite.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
    pruefe(ueberlauf <= 0, "%s: kein waagerechter Überlauf der Seite (%d px)" % (name, ueberlauf))


def pruefe_liste(ctx, basis):
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    print("\nListe (events.html, 390 px)")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    pruefe_kopf(seite, "Liste")

    zeilen = seite.locator("tbody tr").count()
    pruefe(zeilen > 0, "Tabelle hat Zeilen (%d)" % zeilen)

    # Detailbereich und Kalenderdatei. Zusammenfassen ist die
    # Voreinstellung, und ein Tippen auf eine aufklappbare Veranstaltung
    # klappt sie AUF statt sie auszuwählen - dann scrollt absichtlich
    # nichts (man will die Strecken an dieser Stelle sehen). Getippt wird
    # deshalb auf die erste Zeile, die sich auswählen lässt: eine einzelne
    # Strecke (kein data-klapp).
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    # Das sanfte Scrollen braucht einen Moment.
    seite.wait_for_timeout(900)
    # Auf Handybreite kommt die Box als Blatt von unten über die Liste
    # (Kachelansicht, seit dem 22.09.2026). Vorher stand sie unter der
    # 78vh hohen Tabelle, und die Seite scrollte dorthin - auf dem Tablet
    # (pruefe_kacheln prüft den Wechsel) gilt das weiter.
    lage = seite.evaluate("""() => { const b = document.getElementById('detail-panel')
        .getBoundingClientRect();
        return {top: b.top, unten: b.bottom, vh: innerHeight, y: scrollY,
                blatt: document.body.classList.contains('detail-offen'),
                kachel: matchMedia('(max-width: 900px)').matches}; }""")
    if lage["kachel"]:
        pruefe(lage["blatt"] and lage["top"] >= 0 and lage["unten"] <= lage["vh"] + 1,
               "Tippen auf eine Kachel öffnet die Box als Blatt im Bild (oben %d, unten %d von %d)"
               % (lage["top"], lage["unten"], lage["vh"]))
    else:
        pruefe(lage["y"] > 0 and lage["top"] < lage["vh"] and lage["unten"] > 0,
               "Tippen auf eine Zeile holt den Detailbereich ins Bild (scrollY %d, oben %d von %d)"
               % (lage["y"], lage["top"], lage["vh"]))
    ics = seite.evaluate("""() => { const a = [...document.querySelectorAll('#detail-panel a')]
        .find(a => /kalender\\//.test(a.getAttribute('href') || ''));
        return a ? {href: a.getAttribute('href'), download: a.hasAttribute('download')} : null; }""")
    if pruefe(bool(ics), "Detailbereich verlinkt eine Kalenderdatei"):
        antwort = seite.request.get(basis + "/" + ics["href"].replace(" ", "%20"))
        pruefe(antwort.status == 200 and "text/calendar" in (antwort.headers.get("content-type") or ""),
               "Kalenderdatei liegt im Repo und kommt als text/calendar (HTTP %d)" % antwort.status)
        # Ohne download-Attribut - sonst reicht Safari die Datei nicht an den Kalender weiter.
        pruefe(not ics["download"], "Kalender-Link trägt kein download-Attribut")

    # Filter-Panel auf Handybreite (das Blatt vorher zu, es liegt über allem;
    # das Filter-Blatt dagegen auf - dort liegen die Pillen)
    schliesse_blatt(seite)
    oeffne_filterblatt(seite)
    knopf = seite.locator('.col-filter-btn[data-col="standort"]')
    if knopf.count():
        knopf.scroll_into_view_if_needed()
        knopf.click()
        seite.wait_for_timeout(600)
        lage = seite.evaluate("""() => { const p = document.querySelector('.filter-panel');
            if (!p) return null; const b = p.getBoundingClientRect();
            return {x: b.x, y: b.y, r: b.right, u: b.bottom, vw: innerWidth, vh: innerHeight}; }""")
        pruefe(bool(lage) and lage["x"] >= 0 and lage["r"] <= lage["vw"] + 1,
               "Filter-Panel öffnet sich und liegt im Bild")
        seite.keyboard.press("Escape")
    else:
        ueberspringe("Filterknopf Stadt/Ort nicht gefunden")
    schliesse_filterblatt(seite)
    seite.close()


def pruefe_chips_handy(ctx, basis):
    """Die Chips über der Liste auf dem Handy (18.10.2026, vom Nutzer:
    „in der Liste bitte drinnen lassen, aber einfach kleiner darstellen …
    nach 2 Zeilen … ein ‚…' und wenn man auf den … klickt dann kommt man
    auf den Filter Knopf"): klein, höchstens zwei Zeilen, der Knopf „…"
    öffnet das Filter-Blatt."""
    print("\nChips über der Liste (Handy)")
    viele = ("/events.html?sportart=Laufen,Fahrrad&land=Deutschland,%C3%96sterreich"
             "&kmmin=5&kmmax=50&s=lauf&art2=Stra%C3%9Fe")
    seite, _ = seite_oeffnen(ctx, basis + viele, "tbody tr")
    seite.wait_for_timeout(1200)
    if not im_kachelmodus(seite):
        ueberspringe("Chips auf dem Handy: Seite nicht in der Kachelansicht")
        seite.close()
        return
    stand = seite.evaluate("""() => {
        const el = document.getElementById('active-chips');
        const sichtbar = [...el.children].filter(c => !c.hidden && c.getBoundingClientRect().width > 0);
        const chip = el.querySelector('.chip:not(.chip-mehr)');
        return {
          zeilen: new Set(sichtbar.map(c => Math.round(c.getBoundingClientRect().top))).size,
          alle: el.querySelectorAll('.chip:not(.chip-mehr)').length,
          versteckt: el.querySelectorAll('.chip[hidden]').length,
          mehr: !!el.querySelector('.chip-mehr'),
          hoehe: chip ? Math.round(chip.getBoundingClientRect().height) : 0,
          ueberlauf: document.documentElement.scrollWidth - innerWidth
        }; }""")
    pruefe(stand["hoehe"] and stand["hoehe"] <= 30, "die Chips sind klein (%d px hoch)" % stand["hoehe"])
    pruefe(stand["zeilen"] <= 2 and stand["mehr"] and stand["versteckt"] > 0,
           "höchstens zwei Zeilen, danach „…“ (%d Zeilen, %d von %d Chips versteckt)"
           % (stand["zeilen"], stand["versteckt"], stand["alle"]))
    pruefe(stand["ueberlauf"] <= 1, "kein waagerechter Überlauf (%d px)" % stand["ueberlauf"])
    seite.locator("#active-chips .chip-mehr").click()
    seite.wait_for_timeout(400)
    pruefe(im_filterblatt(seite), "„…“ öffnet das Filter-Blatt")
    schliesse_filterblatt(seite)
    seite.close()


def pruefe_kacheln(ctx, basis):
    """Unter 700 px: Kacheln statt Tabelle, die Box als Blatt darüber.

    Die Tabelle ist 900 px breit; auf dem Handy lagen Länge, Kategorie
    und Land außerhalb des Bildes (vom Nutzer gefragt, 22.09.2026).
    Geprüft wird das ganze Muster: nichts steht außerhalb des Bildes,
    der Knopf "Sortieren" und sein Blatt, gleich breite Kacheln, das Blatt öffnet sich
    beim Tippen (und NICHT beim Aufklappen), ✕, Schleier und Escape
    schließen es, der Rahmen um die aufgeklappte Veranstaltung, und ab
    700 px ist es wieder die Tabelle - ohne dass der Seiten-Scroll
    gesperrt bleibt.
    """
    print("\nKachelansicht (events.html?gruppiert=1, 390 px)")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html?gruppiert=1", "tr.group-row")
    seite.wait_for_timeout(600)
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    if not pruefe(im_kachelmodus(seite), "bis 900 px gilt die Kachelansicht"):
        seite.close()
        return
    # Das Filter-Blatt (13.10.2026): In der Leiste stehen nur Suchfeld und
    # der Knopf "Filter", die Pillen liegen im Blatt, die erste Veranstaltung
    # steht im Bild (vorher begann sie bei 601 px, unter dem Bildrand).
    blatt = seite.evaluate("""() => {
        const sichtbar = el => { if (!el) return false; const s = getComputedStyle(el);
            return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().height > 0; };
        const erste = document.querySelector('tbody tr[data-idx]');
        const abo = document.getElementById('abo-open-btn');
        // Die drei Knöpfe der zweiten Zeile: Filter – Sortieren – E-Mail-Abo
        // (vom Nutzer am 14.10.2026 so gewünscht), in EINER Zeile, in
        // dieser Reihenfolge, keiner abgeschnitten.
        const knoepfe = ['filter-sheet-btn', 'sort-sheet-btn', 'abo-open-btn']
          .map(id => document.getElementById(id)).map(el => ({
            da: sichtbar(el), top: Math.round(el.getBoundingClientRect().top),
            left: Math.round(el.getBoundingClientRect().left),
            right: Math.round(el.getBoundingClientRect().right),
            knapp: el.scrollWidth > el.clientWidth + 1 }));
        return { knopf: sichtbar(document.getElementById('filter-sheet-btn')),
                 abo: sichtbar(abo) && !document.getElementById('filter-sheet').contains(abo),
                 aboText: abo.innerText.trim(),
                 pillenWeg: !sichtbar(document.querySelector('#filter-buttons .col-filter-btn')),
                 ersteTop: erste ? Math.round(erste.getBoundingClientRect().top) : null,
                 theadWeg: getComputedStyle(document.querySelector('thead')).display === 'none',
                 knoepfe, vw: document.documentElement.clientWidth }; }""")
    pruefe(blatt["knopf"] and blatt["pillenWeg"],
           "die Filterpillen liegen im Blatt, in der Leiste steht der Knopf „Filter“")
    pruefe(blatt["abo"], "… und „Abonnieren“ (der Abo-Knopf) steht sichtbar in der Leiste, nicht im Blatt")
    pruefe(blatt["aboText"] == "Abonnieren",
           "auf dem Handy trägt der Abo-Knopf die kurze Fassung „Abonnieren“ (%s)" % blatt["aboText"])
    pruefe(blatt["ersteTop"] is not None and blatt["ersteTop"] < 420,
           "die erste Veranstaltung beginnt im Bild (bei %s px)" % blatt["ersteTop"])
    k = blatt["knoepfe"]
    pruefe(all(x["da"] for x in k) and len({x["top"] for x in k}) == 1
           and k[0]["left"] < k[1]["left"] < k[2]["left"] and k[2]["right"] <= blatt["vw"] + 1
           and not any(x["knapp"] for x in k),
           "Filter – Sortieren – Abonnieren stehen in dieser Reihenfolge in EINER Zeile, nichts abgeschnitten")
    pruefe(blatt["theadWeg"], "die Spaltenköpfe (Sortierpillen) sind weg – sortiert wird über den Knopf")
    seite.locator("#filter-sheet-btn").click()
    seite.wait_for_timeout(450)
    offen = seite.evaluate("""() => {
        const p = document.querySelector('#filter-buttons .col-filter-btn');
        const r = p.getBoundingClientRect();
        return { klasse: document.body.classList.contains('filter-sheet-offen'),
                 pille: getComputedStyle(p).visibility === 'visible' && r.top >= 0 && r.bottom <= innerHeight,
                 fertig: (document.getElementById('filter-sheet-fertig').textContent || '').trim() }; }""")
    pruefe(offen["klasse"] and offen["pille"], "der Knopf öffnet das Blatt mit den Pillen")
    pruefe(any(ch.isdigit() for ch in offen["fertig"]),
           "der Knopf unten im Blatt nennt die Trefferzahl (%s)" % offen["fertig"])
    seite.locator('#filter-buttons .col-filter-btn[data-col="art1"]').click()
    seite.wait_for_timeout(450)
    panel = seite.evaluate("""() => { const p = document.querySelector('.filter-panel');
        if (!p || p.hidden) return { offen: false };
        const r = p.getBoundingClientRect();
        return { offen: true, imBlatt: document.getElementById('filter-sheet').contains(p),
                 imBild: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 }; }""")
    pruefe(panel["offen"] and panel["imBlatt"] and panel["imBild"],
           "eine Pille im Blatt öffnet ihr Panel ÜBER dem Blatt, im Bild")
    seite.evaluate("() => document.getElementById('filter-sheet-fertig').click()")
    seite.wait_for_timeout(400)
    pruefe(seite.evaluate("""() => !document.body.classList.contains('filter-sheet-offen')
               && !document.querySelector('.filter-panel:not([hidden])')"""),
           "„Events anzeigen“ schließt Blatt und Panel")
    stand = seite.evaluate("""() => {
        const vw = document.documentElement.clientWidth;
        const zeilen = [...document.querySelectorAll('tbody tr[data-idx]')].slice(0, 30);
        const breiten = [...new Set(zeilen.map(r => Math.round(r.getBoundingClientRect().width)))];
        const raus = zeilen.filter(r => r.getBoundingClientRect().right > vw + 1).length;
        // Länge und Sportart je Kachel: rechts im Bild, nicht abgeschnitten.
        const zellen = zeilen.flatMap(r => [...r.querySelectorAll('td.col-laenge_km, td.col-art1, td.col-land')]);
        const zellenRaus = zellen.filter(z => z.getBoundingClientRect().right > vw + 1).length;
        return {
          anzeige: getComputedStyle(zeilen[0]).display,
          tabelle: getComputedStyle(document.querySelector('table')).display,
          breiten, raus, zellen: zellen.length, zellenRaus,
          ueberlauf: document.documentElement.scrollWidth - vw,
          hoehen: [...new Set(zeilen.map(r => Math.round(r.getBoundingClientRect().height)))].length
        }; }""")
    pruefe(stand["anzeige"] == "grid" and stand["tabelle"] == "block",
           "jede Zeile ist eine Kachel (tr als Raster, keine Tabelle mehr)")
    pruefe(len(stand["breiten"]) == 1 and stand["raus"] == 0,
           "alle Kacheln sind gleich breit und liegen im Bild (%s px)"
           % ", ".join(str(b) for b in stand["breiten"]))
    pruefe(stand["zellen"] > 0 and stand["zellenRaus"] == 0,
           "Länge, Sportart und Land stehen in jeder Kachel im Bild (%d Zellen)" % stand["zellen"])
    pruefe(stand["ueberlauf"] <= 0, "kein waagerechter Überlauf (%+d px)" % stand["ueberlauf"])

    # Das Sortier-Blatt (14.10.2026): "Sortieren" öffnet ein Blatt mit
    # einer Zeile je sortierbare Spalte, die gewählte trägt die Richtung;
    # ein Tippen sortiert (derselbe toggleSort wie die Spaltenköpfe) und
    # schließt das Blatt, der Knopf ist dann gefüllt; Datum aufsteigend
    # (die Voreinstellung) nimmt die Füllung wieder weg.
    seite.locator("#sort-sheet-btn").click()
    seite.wait_for_timeout(450)
    sortiert = seite.evaluate("""() => {
        const aktiv = document.querySelector('.sort-option.active');
        const r = aktiv ? aktiv.getBoundingClientRect() : null;
        return { offen: document.body.classList.contains('sort-sheet-offen'),
                 optionen: document.querySelectorAll('#sort-sheet .sort-option').length,
                 aktiv: aktiv ? aktiv.dataset.key : null,
                 richtung: aktiv ? (aktiv.querySelector('.sort-richtung') || {}).textContent || '' : '',
                 imBild: !!r && r.top >= 0 && r.bottom <= innerHeight + 1,
                 fokus: document.activeElement === aktiv }; }""")
    pruefe(sortiert["offen"] and sortiert["optionen"] >= 5 and sortiert["imBild"],
           "„Sortieren“ öffnet das Blatt mit einer Zeile je Spalte (%d)" % sortiert["optionen"])
    pruefe(sortiert["aktiv"] == "datum" and "▲" in sortiert["richtung"] and sortiert["fokus"],
           "Datum ▲ ist gewählt und trägt den Fokus")
    seite.locator('#sort-sheet .sort-option[data-key="name"]').click()
    seite.wait_for_timeout(500)
    nach_name = seite.evaluate("""() => {
        const namen = [...document.querySelectorAll('tbody tr[data-idx] td.col-name')]
          .slice(0, 8).map(td => td.innerText.trim());
        return { zu: !document.body.classList.contains('sort-sheet-offen'),
                 gefuellt: document.getElementById('sort-sheet-btn').classList.contains('has-filter'),
                 fokus: document.activeElement.id,
                 sortiert: namen.every((n, i) => i === 0 || namen[i - 1].localeCompare(n, 'de') <= 0),
                 adresse: location.search }; }""")
    pruefe(nach_name["zu"] and nach_name["fokus"] == "sort-sheet-btn",
           "ein Tippen auf „Name“ schließt das Blatt, der Fokus steht wieder am Knopf")
    pruefe(nach_name["sortiert"] and "sort=name" in nach_name["adresse"] and nach_name["gefuellt"],
           "… die Liste ist nach Namen sortiert, die Adresse sagt es, der Knopf ist gefüllt")
    seite.locator("#sort-sheet-btn").click()
    seite.wait_for_timeout(300)
    seite.locator('#sort-sheet .sort-option[data-key="datum"]').click()
    seite.wait_for_timeout(500)
    pruefe(seite.evaluate("""() => !document.body.classList.contains('sort-sheet-offen')
               && !document.getElementById('sort-sheet-btn').classList.contains('has-filter')
               && !location.search.includes('sort=')"""),
           "zurück auf Datum ▲ (Voreinstellung): Knopf nicht mehr gefüllt, nichts in der Adresse")

    # Tippen auf eine Kachel öffnet das Blatt - ohne die Seite zu scrollen.
    # Die Kachel vorher ganz ins Bild holen: Liegt sie teils unter dem
    # unteren Rand, scrollt der BROWSER sie beim Klick auf ein
    # fokussierbares Element selbst nach oben (24.09.2026: 46 px, als die
    # erste einzelne Strecke hinter einer zweizeiligen Veranstaltung lag).
    # Gemessen wird das Verhalten der Seite, nicht das des Browsers.
    kachel = seite.locator("tbody tr[data-idx]:not([data-klapp])").first
    kachel.scroll_into_view_if_needed()
    seite.wait_for_timeout(200)
    y_vorher = seite.evaluate("() => scrollY")
    kachel.click()
    seite.wait_for_timeout(500)
    blatt = seite.evaluate("""() => {
        const b = document.getElementById('detail-panel').getBoundingClientRect();
        const sp = document.querySelector('.side-panel');
        return {offen: document.body.classList.contains('detail-offen'),
                fest: getComputedStyle(sp).position === 'fixed',
                unten: Math.round(b.bottom), vh: innerHeight, y: scrollY,
                titel: (document.querySelector('#detail-panel h2') || {}).textContent || '',
                schleier: getComputedStyle(document.body, '::after').position === 'fixed',
                gesperrt: getComputedStyle(document.body).overflow === 'hidden'}; }""")
    pruefe(blatt["offen"] and blatt["fest"] and abs(blatt["unten"] - blatt["vh"]) <= 1
           and bool(blatt["titel"].strip()),
           "Tippen öffnet die Box als Blatt am unteren Rand (%s)" % blatt["titel"][:30])
    pruefe(blatt["schleier"] and blatt["gesperrt"],
           "dahinter ein Schleier, die Seite scrollt derweil nicht")
    pruefe(blatt["y"] == y_vorher, "die Liste bleibt, wo sie war (scrollY %d)" % blatt["y"])
    # ✕ schließt, die Auswahl ist weg.
    seite.locator("#detail-panel .detail-close").click()
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("""() => !document.body.classList.contains('detail-offen')
               && !document.querySelector('tbody tr.active')"""),
           "das ✕ schließt das Blatt und hebt die Auswahl auf")
    # Tippen auf den Schleier schließt ebenfalls.
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(400)
    seite.mouse.click(195, 30)
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("() => !document.body.classList.contains('detail-offen')"),
           "ein Tippen auf den Schleier schließt das Blatt")
    # Escape schließt und gibt den Fokus an die Kachel zurück.
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(400)
    seite.keyboard.press("Escape")
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("""() => !document.body.classList.contains('detail-offen')
               && document.activeElement.matches('tbody tr[data-idx]')"""),
           "Escape schließt das Blatt, der Fokus steht auf der Kachel")

    # Aufgeklappt wird NUR über den Pfeil (18.10.2026); er trägt die Farbe
    # der Sportart. Aufklappen öffnet KEIN Blatt (man will die Strecken
    # sehen); der Block hängt als eine Kachel zusammen, Rahmen in --frame,
    # die Strecken wiederholen Datum und Ort nicht.
    pfeil = seite.evaluate("""() => {
        const c = document.querySelector('tr.group-row[data-klapp] .chevron');
        if (!c) return null;
        const art = [...c.classList].find(k => k.startsWith('sport-'));
        const soll = art ? getComputedStyle(document.documentElement).getPropertyValue('--' + art).trim() : '';
        const probe = document.createElement('i'); probe.style.color = soll;
        document.body.appendChild(probe); const sollRgb = getComputedStyle(probe).color; probe.remove();
        const cs = getComputedStyle(c);
        return { art, farbe: cs.color === sollRgb, rand: cs.borderTopColor === sollRgb }; }""")
    pruefe(bool(pfeil) and bool(pfeil["art"]) and pfeil["farbe"] and pfeil["rand"],
           "der Pfeil trägt Farbe und Rand seiner Sportart (%s)" % (pfeil or {}).get("art"))
    seite.evaluate("() => document.querySelector('tr.group-row[data-klapp] .chevron').click()")
    seite.wait_for_timeout(400)
    block = seite.evaluate("""() => {
        const r = document.querySelector('tr.group-row.open');
        if (!r) return null;
        const frame = getComputedStyle(document.documentElement).getPropertyValue('--frame').trim();
        const zeilen = [r];
        let n = r.nextElementSibling;
        while (n && n.classList.contains('sub-row')) { zeilen.push(n); n = n.nextElementSibling; }
        const letzte = zeilen[zeilen.length - 1];
        const cs = (el) => getComputedStyle(el);
        const px = (v) => Math.round(parseFloat(v));
        // Die Farbe des Rahmens gegen --frame: über ein Probeelement, damit
        // beide Schreibweisen (Hex, rgb) in derselben Form verglichen werden.
        const probe = document.createElement('i'); probe.style.color = frame;
        document.body.appendChild(probe); const frameRgb = cs(probe).color; probe.remove();
        return {
          blatt: document.body.classList.contains('detail-offen'),
          zeilen: zeilen.length,
          oben: px(cs(r).borderTopWidth), obenFarbe: cs(r).borderTopColor === frameRgb,
          seiten: zeilen.every(z => px(cs(z).borderLeftWidth) === 2 && px(cs(z).borderRightWidth) === 2
                                 && cs(z).borderLeftColor === frameRgb),
          unten: px(cs(letzte).borderBottomWidth), untenFarbe: cs(letzte).borderBottomColor === frameRgb,
          luecke: zeilen.slice(1).every((z, i) =>
            Math.abs(z.getBoundingClientRect().top - zeilen[i].getBoundingClientRect().bottom) <= 1),
          // Eine SERIE zeigt das Datum je Termin (tr.sub-row.serie) - so
          // gewollt; seit der Korrekturliste vom 13.10.2026 kann die erste
          // aufklappbare Veranstaltung eine sein (kein fester Fall).
          ohneDatum: zeilen.slice(1).filter(z => !z.classList.contains('serie'))
                       .every(z => cs(z.querySelector('td.col-datum')).display === 'none'),
          farben: [...new Set(zeilen.map(z => cs(z).backgroundColor))].length
        }; }""")
    if pruefe(bool(block) and block["zeilen"] > 1, "eine Veranstaltung lässt sich aufklappen"):
        pruefe(not block["blatt"], "Aufklappen öffnet kein Blatt")
        pruefe(block["oben"] == 2 and block["obenFarbe"] and block["unten"] == 2 and block["untenFarbe"],
               "der Rahmen: 2 px oben an der Veranstaltung, 2 px unten an der letzten Strecke")
        pruefe(block["seiten"], "… und 2 px links und rechts an allen %d Kacheln des Blocks" % block["zeilen"])
        pruefe(block["luecke"], "die Kacheln des Blocks hängen ohne Lücke aneinander")
        pruefe(block["ohneDatum"], "die Strecken wiederholen das Datum nicht (Serien: je Termin)")
        pruefe(block["farben"] == 1, "der Block ist in EINEM Ton hinterlegt")
        # Tippen auf eine Strecke öffnet das Blatt mit dieser Strecke.
        seite.locator("tr.sub-row").first.click()
        seite.wait_for_timeout(400)
        pruefe(seite.evaluate("() => document.body.classList.contains('detail-offen')"),
               "Tippen auf eine Strecke im Block öffnet das Blatt")
        # Und die ERSTE Strecke - sie ist die Veranstaltungszeile selbst.
        # Bis zum 18.10.2026 klappte ein Tippen darauf den Block nur zu
        # (vom Nutzer an den 100 km des Ultramarsch Leipzig gemeldet).
        schliesse_blatt(seite)
        seite.evaluate("() => document.querySelector('tr.group-row.open td.col-laenge_km').click()")
        seite.wait_for_timeout(400)
        erste = seite.evaluate("""() => ({
            blatt: document.body.classList.contains('detail-offen'),
            offen: !!document.querySelector('tr.group-row.open'),
            gewaehlt: !!document.querySelector('tr.group-row.open.active') })""")
        pruefe(erste["blatt"] and erste["offen"] and erste["gewaehlt"],
               "Tippen auf die erste Strecke öffnet das Blatt, der Block bleibt offen (%s)" % erste)
        schliesse_blatt(seite)

    # Ab 700 px (Tablet gedreht): wieder die Tabelle, der Seiten-Scroll
    # nicht mehr gesperrt, die Box steht neben bzw. unter der Liste.
    seite.set_viewport_size({"width": TABLET_BREITE, "height": 844})
    seite.wait_for_timeout(400)
    tablet = seite.evaluate("""() => ({
        tabelle: getComputedStyle(document.querySelector('table')).display,
        klasse: document.body.classList.contains('detail-offen'),
        gesperrt: getComputedStyle(document.body).overflow === 'hidden',
        fest: getComputedStyle(document.querySelector('.side-panel')).position === 'fixed'
    })""")
    pruefe(tablet["tabelle"] == "table" and not tablet["fest"],
           "ab %d px ist es wieder die Tabelle" % TABLET_BREITE)
    pruefe(not tablet["klasse"] and not tablet["gesperrt"],
           "… und der Seiten-Scroll ist nicht mehr gesperrt")
    seite.close()


def pruefe_karte_ipad(browser, basis):
    """Die Karte, direkt in iPad-Größen GEÖFFNET (19.10.2026, vom Nutzer
    gemeldet: „Ich seh auf dem iPad die Karte nicht mehr"). Passt die
    Region erst unter Zoom 6, zoomt setzeMinZoom() schon beim Laden; das
    zoomend lief in aktualisiereFlach(), bevor referenzLayer deklariert
    war, und das Skript brach ab. Die anderen Prüfungen öffnen die Karte
    auf 390 px und ändern die Größe erst danach - dort zoomt das Laden
    nicht, der Fehler war unsichtbar."""
    print("\nKarte auf dem iPad (Laden in Tablet-Größen)")
    for breite, hoehe in ((1366, 1024), (820, 1180), (1180, 820)):
        ctx = browser.new_context(viewport={"width": breite, "height": hoehe},
                                  has_touch=True)
        try:
            seite, probleme = seite_oeffnen(ctx, basis + "/karte.html")
            seite.wait_for_function(
                "() => /\\d/.test((document.getElementById('map-hint') || {}).textContent || '')",
                timeout=20000)
            stand = seite.evaluate("""() => ({
                marker: document.querySelectorAll('.leaflet-marker-icon').length,
                hint: document.getElementById('map-hint').textContent })""")
            fehler = [x for x in probleme if x.startswith("Skriptfehler")]
            pruefe(not fehler, "%d x %d: Karte lädt ohne Skriptfehler (%s)" % (breite, hoehe, "; ".join(fehler)[:120]))
            pruefe(stand["marker"] > 0, "%d x %d: Marker stehen auf der Karte (%d, %s)"
                   % (breite, hoehe, stand["marker"], stand["hint"]))
        except Exception as ex:                      # noqa: BLE001
            pruefe(False, "%d x %d: Karte lädt (%s)" % (breite, hoehe, str(ex).splitlines()[0]))
        finally:
            ctx.close()


def pruefe_plattformen(ctx, basis):
    """Android, Windows, Linux (14.10.2026): was auf dem iPhone schon stimmte,
    aber auf den häufigsten anderen Geräten nicht.

    - 360 px (Samsung Galaxy, häufigste Android-Breite): die Kopfzeile hat
      zwei Reihen, nicht drei ("Anmelden" rutschte in eine dritte).
    - Zurück-Taste (Android): schließt Detail-Blatt und Filter-Blatt
      (history.pushState beim Öffnen, popstate schließt); ✕ nimmt den
      Eintrag wieder aus dem Verlauf, und die Adresse stimmt danach.
    - 1366 x 641 und 1280 x 577 (Windows-Laptops, 100 bzw. 150 %): die
      Tabelle hat keinen waagerechten Scrollbalken (die Detail-Spalte
      gibt nach), und auf der Startseite liegen die Hero-Knöpfe im Bild.
    """
    print("\nAndroid, Windows, Linux (360 px, Zurück-Taste, 1366/1280 px)")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr[data-idx]")
    seite.set_viewport_size({"width": 360, "height": 740})
    seite.wait_for_timeout(400)
    kopf = seite.evaluate("""() => ({
        h: Math.round(document.querySelector('.site-header').getBoundingClientRect().height),
        breit: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
        reihen: new Set([...document.querySelectorAll('.top-actions > *')].map(e => Math.round(e.getBoundingClientRect().top))).size })""")
    pruefe(kopf["reihen"] == 1, "360 px: Teilen, Hell/Dunkel, DE/EN und Anmelden in EINER Reihe (%d)" % kopf["reihen"])
    pruefe(kopf["h"] <= 130, "360 px: Kopfzeile höchstens zwei Reihen (%d px)" % kopf["h"])
    pruefe(kopf["breit"] <= 0, "360 px: kein waagerechter Überlauf (%d px)" % kopf["breit"])

    # Zurück-Taste: Detail-Blatt
    seite.set_viewport_size({"width": 390, "height": 844})
    seite.wait_for_timeout(300)
    adresse_vorher = seite.evaluate("() => location.pathname + location.search")
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(400)
    if pruefe(seite.evaluate("() => document.body.classList.contains('detail-offen')"), "Tippen öffnet das Detail-Blatt"):
        pruefe(seite.evaluate("() => !!(history.state && history.state.eeDetailBlatt)"), "das offene Blatt steht als Eintrag im Verlauf")
        # (?event= steht nur nach einem geteilten Link in der Adresse, nicht
        # nach einem Tippen - siehe currentParams(); hier zählt nur, dass
        # die Adresse nach dem Zurück wieder die von vorher ist.)
        seite.go_back()
        seite.wait_for_timeout(500)
        pruefe(not seite.evaluate("() => document.body.classList.contains('detail-offen')"), "Zurück-Taste schließt das Detail-Blatt")
        pruefe(seite.evaluate("() => location.pathname").endswith("/events.html"), "… und bleibt auf der Liste")
        pruefe(seite.evaluate("() => location.pathname + location.search") == adresse_vorher,
               "… die Adresse ist wieder die von vorher")
    # ✕ nimmt den Eintrag wieder heraus
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(400)
    schliesse_blatt(seite)
    seite.wait_for_timeout(400)
    pruefe(seite.evaluate("() => !(history.state && history.state.eeDetailBlatt)"), "✕ nimmt den Verlaufseintrag des Blattes wieder heraus")
    pruefe(seite.evaluate("() => location.pathname + location.search") == adresse_vorher, "… und die Adresse stimmt danach")
    # Zurück-Taste: Filter-Blatt
    oeffne_filterblatt(seite)
    if pruefe(im_filterblatt(seite), "der Knopf öffnet das Filter-Blatt"):
        pruefe(seite.evaluate("() => !!(history.state && history.state.eeFilterBlatt)"), "das offene Filter-Blatt steht als Eintrag im Verlauf")
        seite.go_back()
        seite.wait_for_timeout(500)
        pruefe(not im_filterblatt(seite), "Zurück-Taste schließt das Filter-Blatt")
        pruefe(seite.evaluate("() => location.pathname").endswith("/events.html"), "… und bleibt auf der Liste")
    oeffne_filterblatt(seite)
    schliesse_filterblatt(seite)
    pruefe(seite.evaluate("() => !(history.state && history.state.eeFilterBlatt)"), "✕ nimmt den Eintrag des Filter-Blatts wieder heraus")
    # Zurück-Taste: Sortier-Blatt (dieselbe Mechanik, filterSheet mit bodyClass)
    seite.locator("#sort-sheet-btn").click()
    seite.wait_for_timeout(350)
    if pruefe(seite.evaluate("() => document.body.classList.contains('sort-sheet-offen')"), "der Knopf öffnet das Sortier-Blatt"):
        seite.go_back()
        seite.wait_for_timeout(500)
        pruefe(not seite.evaluate("() => document.body.classList.contains('sort-sheet-offen')"), "Zurück-Taste schließt das Sortier-Blatt")
        pruefe(seite.evaluate("() => location.pathname").endswith("/events.html"), "… und bleibt auf der Liste")
    pruefe(not probleme, "dabei keine Fehler (%s)" % (probleme[0] if probleme else "keine"))

    # Windows-Laptops: Tabelle ohne waagerechten Scrollbalken, Hero im Bild
    for breite, hoehe in ((1366, 641), (1280, 577)):
        seite.set_viewport_size({"width": breite, "height": hoehe})
        seite.wait_for_timeout(400)
        tw = seite.evaluate("() => { const t = document.querySelector('.table-wrap'); return { w: t.clientWidth, s: t.scrollWidth, seite: document.documentElement.scrollHeight - innerHeight }; }")
        pruefe(tw["s"] <= tw["w"] + 1, "%d x %d: die Tabelle hat keinen waagerechten Scrollbalken (%d von %d px)" % (breite, hoehe, tw["s"], tw["w"]))
        pruefe(tw["seite"] <= 0, "%d x %d: die Seite selbst scrollt nicht (%d px Überhang)" % (breite, hoehe, tw["seite"]))
        # Der Abo-Knopf (20.11.2026): „Updates abonnieren“ erst ab 1366 px,
        # darunter „Abonnieren“ - beide Male bleibt die Filterzeile EINE Zeile.
        abo = seite.evaluate("""() => {
            const bar = document.getElementById('filter-bar');
            const kids = [...bar.children].filter(k => k.getBoundingClientRect().height > 0);
            return { text: document.getElementById('abo-open-btn').innerText.trim(),
                     zeilen: new Set(kids.map(k => Math.round(k.getBoundingClientRect().top))).size }; }""")
        soll = "Updates abonnieren" if breite >= 1366 else "Abonnieren"
        pruefe(abo["text"] == soll and abo["zeilen"] == 1,
               "%d px: der Abo-Knopf heißt „%s“, die Filterzeile bleibt eine Zeile (%s, %d)"
               % (breite, soll, abo["text"], abo["zeilen"]))
    seite.close()
    start = ctx.new_page()
    for breite, hoehe in ((1366, 641), (1280, 577)):
        start.set_viewport_size({"width": breite, "height": hoehe})
        start.goto(basis + "/index.html", wait_until="domcontentloaded")
        start.wait_for_selector('.info[data-ziel="events"] .los')
        start.wait_for_timeout(500)
        # Seit der Reise (11.11.2026): die beiden ersten Infos der Strecke
        # (seit dem 25.11.2026 nur „3.548 Events“ und „457 Clubs“) samt „Klick hier“
        cta = start.evaluate("""() => Math.round(Math.max(...['.info[data-station="events"] .los', '.info[data-ziel="clubs"]:not([data-station]) .los']
            .map(s => document.querySelector(s).getBoundingClientRect().bottom)))""")
        pruefe(cta <= hoehe, "Startseite %d x %d: „Klick hier“ der ersten beiden Infos liegt im ersten Bild (Unterkante %d px)" % (breite, hoehe, cta))
    start.close()


def pruefe_startseite(ctx, basis):
    """Die Startseite als Reise (seit 11.11.2026).

    Geprüft wird, was beim Bau zählte: der Weg in die Liste oben im Kopf
    und in der ersten Info (dasselbe Ziel), die echten Zahlen (dieselben
    wie Liste, Clubs und Blog), die Karte mit Umriss und Punkten, der
    Menüpunkt, der im Abschnitt orange wird, die Ziele der Infos, der
    Zoom mit der Seite im SELBEN Fenster, der Rückweg (Seite wieder
    benutzbar) und dass ein Menüpunkt erst zur Station fährt.
    """
    print("\nStartseite (Reise)")
    seite, probleme = seite_oeffnen(ctx, basis + "/index.html", ".top-bar")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    try:
        seite.wait_for_function("() => !document.querySelector('[data-zahl]') || Array.from(document.querySelectorAll('[data-zahl]')).every(z => z.textContent !== '…')", timeout=15000)
    except Exception:  # noqa: BLE001
        pass
    seite.wait_for_timeout(600)
    stand = seite.evaluate("""() => {
        const oben = document.querySelector('.top-bar .events-btn');
        const mitte = document.querySelector('.info[data-station="events"]');
        const anmelden = document.querySelector('#auth-mount');
        const z = {};
        document.querySelectorAll('[data-zahl]').forEach(b => { z[b.dataset.zahl] = b.textContent; });
        return {
            text: oben ? oben.textContent.trim() : null,
            ziel: oben ? oben.getAttribute('href') : null,
            infoZiel: mitte ? mitte.getAttribute('href') : null,
            vorAnmelden: !!(oben && anmelden
                && (oben.getBoundingClientRect().left < anmelden.getBoundingClientRect().left
                    || oben.getBoundingClientRect().bottom <= anmelden.getBoundingClientRect().top)),
            zahlen: z,
            ziele: Array.from(document.querySelectorAll('.info')).map(a => a.dataset.ziel + '>' + a.getAttribute('href')),
            land: document.querySelectorAll('#streifen svg path[fill="#1e3558"]').length,
            punkte: Array.from(document.querySelectorAll('#streifen svg path[stroke-width="5.2"]')).reduce((n, p) => n + (p.getAttribute('d').match(/M/g) || []).length, 0),
            aktiv: Array.from(document.querySelectorAll('.site-nav .nav-link.aktiv')).map(a => a.dataset.station),
        };
    }""")
    pruefe(bool(stand["text"]), "im Kopf steht ein Events-Knopf (%s)" % stand["text"])
    pruefe(stand["ziel"] == stand["infoZiel"] == "events.html",
           "er führt zur Liste, wie die erste Info „… Events“ (%s / %s)"
           % (stand["ziel"], stand["infoZiel"]))
    pruefe(stand["vorAnmelden"], "er steht vor der Anmeldung (links davon oder in der Zeile darüber)")

    # Die Zahlen: dieselben wie auf den Zielseiten
    with open(os.path.join(WURZEL, "events.json"), encoding="utf-8") as f:
        heute = datetime.date.today().isoformat()
        ev = [e for e in json.load(f)
              if not e.get("pruefung_offen") and (e.get("datum_ende") or e.get("datum_start") or "9") >= heute]
    with open(os.path.join(WURZEL, "blog.json"), encoding="utf-8") as f:
        erwartet_blog = len(json.load(f))
    zahl = lambda s: int(re.sub(r"\D", "", s or "") or -1)  # noqa: E731
    pruefe(zahl(stand["zahlen"].get("blog")) == erwartet_blog,
           "Blog: so viele Beiträge wie blog.json (%s / %d)" % (stand["zahlen"].get("blog"), erwartet_blog))
    pruefe(0 < zahl(stand["zahlen"].get("gesamt")) <= len(ev),
           "Events: Veranstaltungen gezählt, höchstens so viele wie sichtbare Strecken (%s / %d)"
           % (stand["zahlen"].get("gesamt"), len(ev)))
    teile = sum(zahl(stand["zahlen"].get(k)) for k in ("Laufen", "Fahrrad", "Schwimmen", "Triathlon"))
    pruefe(teile == zahl(stand["zahlen"].get("gesamt")),
           "die vier Sportarten ergeben zusammen die Gesamtzahl (%d / %s)" % (teile, stand["zahlen"].get("gesamt")))
    pruefe(zahl(stand["zahlen"].get("clubs")) > 0, "Clubs: eine Zahl steht da (%s)" % stand["zahlen"].get("clubs"))
    # Am Start nur zwei Zahlen (25.11.2026, vom Nutzer: „zu kompliziert am
    # Anfang … so viele Zahlen“): „N Events“ und „N Clubs“, ohne Kennung und
    # Erklärzeile, und keine Zahl im Satz unter der Überschrift.
    start = seite.evaluate("""() => ({
        lead: document.getElementById('hero-lead').textContent,
        infos: Array.from(document.querySelectorAll('.info.start')).map(a => ({
            satz: a.querySelector('.satz').textContent.trim(),
            extra: a.querySelectorAll('.kennung, .zeile').length })) })""")
    pruefe(not re.search(r"\\d", start["lead"]), "unter der Überschrift steht keine Zahl („%s“)" % start["lead"])
    pruefe(len(start["infos"]) == 2
           and re.fullmatch(r"[\d.]+ Events", start["infos"][0]["satz"]) and re.fullmatch(r"[\d.]+ Clubs", start["infos"][1]["satz"])
           and all(i["extra"] == 0 for i in start["infos"]),
           "am Start nur „N Events“ und „N Clubs“, ohne Kennung und Erklärzeile (%s)" % [i["satz"] for i in start["infos"]])
    pruefe(stand["land"] == 1 and stand["punkte"] > 100,
           "die Karte hat Umriss und Punkte (%d Umriss, %d Punkte)" % (stand["land"], stand["punkte"]))
    pruefe(stand["aktiv"] == [], "oben ist kein Menüpunkt orange markiert (%s)" % stand["aktiv"])
    ende = seite.evaluate("""() => ({
        fuss: Math.round(document.querySelector('.site-footer').getBoundingClientRect().bottom + scrollY),
        hoehe: document.documentElement.scrollHeight,
        federn: getComputedStyle(document.documentElement).overscrollBehaviorY })""")
    pruefe(ende["hoehe"] <= ende["fuss"] + 1 and ende["federn"] == "none",
           "die Seite endet an der Fußzeile und federt nicht nach (%s)" % ende)
    # Am Ende ins Ziel (13.11.2026): Ohne Nachfedern kam die Bildmitte nie bis
    # zur Ziellinie - auf dem iPad quer blieb der Punkt am Ende der Karte
    # stehen. Er holt auf dem letzten Stück auf, steht am Ende hinter der
    # Ziellinie über der Fußzeile und läuft dabei nie zurück.
    vorher = seite.viewport_size
    for breite, hoehe in ((390, 844), (1000, 712), (820, 1180), (1366, 768), (1920, 1080)):
        seite.set_viewport_size({"width": breite, "height": hoehe})
        seite.wait_for_timeout(300)
        ziel = seite.evaluate("""async () => {
            const warte = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const halo = document.querySelector('#streifen svg circle[r="44"]');
            const max = document.documentElement.scrollHeight - innerHeight;
            let zurueck = false, vorher = -1;
            for (let pos = Math.max(0, max - 1500); pos <= max; pos += 50) {
                scrollTo(0, pos); await warte();
                const y = +halo.getAttribute('cy');
                // Erst hinter der Bahn: Auf der Runde im Clubs-Abschnitt (bis
                // Welt-y 3390) läuft der Punkt absichtlich auch nach oben.
                if (y < vorher - .01 && vorher > 3400) zurueck = true;
                vorher = y;
            }
            scrollTo(0, max); await warte();
            const r = halo.getBoundingClientRect();
            return { y: Math.round(+halo.getAttribute('cy')), zurueck,
                     bild: Math.round(r.top + r.height / 2),
                     fuss: Math.round(document.querySelector('.site-footer').getBoundingClientRect().top) };
        }""")
        pruefe(4860 <= ziel["y"] <= 5040 and not ziel["zurueck"] and ziel["bild"] < ziel["fuss"],
               "Startseite %d x %d: ganz unten steht der Punkt hinter der Ziellinie, über der Fußzeile (%s)"
               % (breite, hoehe, ziel))
    seite.set_viewport_size(vorher)
    # Was sich bewegt, liegt in einer eigenen Ebene (sonst zeichnete WebKit bei
    # jedem Bild Landschaft und Karte neu – auf dem iPad ruckelte es), und
    # ganz unten nimmt die Seite einen weiteren Zug nach unten nicht an (Chrome
    # auf iOS federte trotz overscroll-behavior nach); hoch wischen geht, und
    # oben auf der Reise hängt die Sperre gar nicht.
    ebene = seite.evaluate("""async () => {
        const warte = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const wisch = (y0, y1) => {
            const t0 = new Touch({ identifier: 1, target: document.body, clientX: 200, clientY: y0 });
            window.dispatchEvent(new TouchEvent('touchstart', { touches: [t0], cancelable: true }));
            const t1 = new Touch({ identifier: 1, target: document.body, clientX: 200, clientY: y1 });
            const ev = new TouchEvent('touchmove', { touches: [t1], cancelable: true });
            window.dispatchEvent(ev);
            return ev.defaultPrevented;
        };
        const oben = document.querySelector('#streifen svg.oben');
        const unten = document.querySelector('#streifen svg:not(.oben)');
        scrollTo(0, document.documentElement.scrollHeight - innerHeight); await warte();
        const r = { ebene: !!oben && !!oben.querySelector('circle[r="44"]') && !unten.querySelector('circle[r="44"]'),
                    weiterRunter: wisch(400, 360), zurueckHoch: wisch(400, 440) };
        scrollTo(0, 0); await warte();
        r.obenFrei = !wisch(400, 360);
        return r;
    }""")
    pruefe(ebene["ebene"] and ebene["weiterRunter"] and not ebene["zurueckHoch"] and ebene["obenFrei"],
           "Punkt und Linie in eigener Ebene; ganz unten kein Zug über die Fußzeile, hoch wischen geht (%s)" % ebene)
    seite.evaluate("scrollTo(0, 0)")
    seite.wait_for_timeout(300)
    erwartet = {"events>events.html", "clubs>clubs.html", "events-laufen>events.html?sportart=Laufen",
                "events-rad>events.html?sportart=Fahrrad", "events-schwimmen>events.html?sportart=Schwimmen",
                "events-triathlon>events.html?sportart=Triathlon", "karte>karte.html", "blog>blog.html"}
    pruefe(set(stand["ziele"]) == erwartet, "jede Info führt auf ihre Seite (%s)" % sorted(set(stand["ziele"]) ^ erwartet))

    # Scrollen: auch im Abschnitt wird KEIN Menüpunkt orange (25.11.2026)
    seite.evaluate("""() => { const t = document.querySelector('.info[data-station="clubs"]'); const r = t.getBoundingClientRect();
        scrollTo(0, r.top + scrollY + r.height / 2 - innerHeight / 2); }""")
    seite.wait_for_timeout(500)
    aktiv = seite.evaluate("() => Array.from(document.querySelectorAll('.site-nav .nav-link.aktiv')).map(a => a.dataset.station)")
    pruefe(aktiv == [], "beim Sportplatz ist kein Menüpunkt orange (%s)" % aktiv)

    # Die Runde auf der Bahn (20.11.2026, vom Nutzer: „die Laufgruppe soll
    # bitte einmal rumlaufen und danach auf die Karte“): Im Clubs-Abschnitt
    # läuft der Punkt einmal gegen den Uhrzeigersinn um die Bahn (unten nach
    # rechts, rechts hinauf), bleibt dabei im Bild, und die gelaufene Runde
    # steht danach ganz in Orange; vorher ist sie unsichtbar.
    runde = seite.evaluate("""async () => {
        const warte = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const halo = document.querySelector('#streifen svg.oben circle[r="44"]');
        const linie = document.querySelector('#streifen svg.oben path.runde');
        if (!halo || !linie) return null;
        const max = document.documentElement.scrollHeight - innerHeight;
        let vorher = null, nachher = null, unten = null, rechts = false, rechtsHoch = false, imBild = true, letztes = null;
        for (let pos = 0; pos <= max; pos += 10) {
            scrollTo(0, pos); await warte();
            const x = +halo.getAttribute('cx'), y = +halo.getAttribute('cy');
            if (y > 2860 && y < 2900 && vorher === null) vorher = linie.getAttribute('opacity');
            if (y > 3420 && nachher === null) nachher = +linie.getAttribute('stroke-dashoffset');
            if (+linie.getAttribute('opacity') > 0 && nachher === null) {
                if (y > 3250 && unten === null) unten = x;
                if (x > 640) { rechts = true; if (letztes && y < letztes[1] - 1) rechtsHoch = true; }
                const b = halo.getBoundingClientRect();
                if (b.top + b.height / 2 < 0 || b.top + b.height / 2 > innerHeight) imBild = false;
            }
            letztes = [x, y];
            if (y > 3500) break;
        }
        return { vorher, nachher, unten: unten === null ? null : Math.round(unten), rechts, rechtsHoch, imBild };
    }""")
    pruefe(bool(runde) and runde["vorher"] == "0" and runde["rechts"] and runde["rechtsHoch"]
           and runde["unten"] is not None and runde["unten"] < 640 and runde["imBild"]
           and runde["nachher"] is not None and runde["nachher"] < 5,
           "Clubs: der Punkt läuft einmal gegen den Uhrzeigersinn um die Bahn, bleibt im Bild, "
           "die Runde steht danach in Orange (%s)" % runde)

    # Klick auf eine Info: Zoom, dann die Seite im selben Fenster
    with seite.expect_navigation(timeout=10000):
        seite.click('.info[data-station="clubs"]')
    pruefe(seite.url.endswith("/clubs.html"), "ein Klick auf die Clubs-Info öffnet clubs.html im selben Fenster (%s)" % seite.url.rsplit("/", 1)[-1])
    seite.go_back()
    seite.wait_for_timeout(1200)
    zurueck = seite.evaluate("() => ({ ankunft: document.getElementById('ankunft').hidden, gesperrt: document.body.classList.contains('gesperrt') })")
    pruefe(zurueck["ankunft"] and not zurueck["gesperrt"], "zurück auf der Startseite ist sie wieder benutzbar (%s)" % zurueck)

    # Ein Menüpunkt fährt erst zur Station, dann öffnet sich die Seite
    seite.evaluate("scrollTo(0, 0)")
    seite.wait_for_timeout(300)
    with seite.expect_navigation(timeout=15000):
        seite.click('.site-nav .nav-link[data-station="blog"]')
    pruefe(seite.url.endswith("/blog.html"), "der Menüpunkt „Blog“ fährt zur Station und öffnet blog.html (%s)" % seite.url.rsplit("/", 1)[-1])
    seite.close()

    # Strg/Cmd-Klick und ohne Skript: ein ganz normaler Link
    seite, _ = seite_oeffnen(ctx, basis + "/index.html", ".top-bar")
    seite.wait_for_timeout(400)
    with ctx.expect_page(timeout=8000) as neu:
        seite.click('.info[data-ziel="events-rad"]', modifiers=["Control"])
    neu.value.wait_for_load_state("domcontentloaded")
    pruefe("events.html?sportart=Fahrrad" in neu.value.url and seite.url.endswith("/index.html"),
           "Strg-Klick öffnet die Rad-Events in einem neuen Tab, die Reise bleibt")
    neu.value.close()
    seite.close()


def pruefe_mastersuche(ctx, basis):
    """Die Mastersuche: EIN Feld über Eventname, Wettbewerb und Ort.

    Der Prüfstein ist, dass sie beides findet - einen Namen UND einen
    Ort - und dass sie in der Adresse steht (sonst überlebt sie den
    Seitenwechsel zur Karte nicht).
    """
    print("\nMastersuche")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    seite.wait_for_timeout(1400)
    feld = seite.locator("#master-search")
    if not pruefe(feld.count() == 1, "das Suchfeld steht in der Werkzeugleiste"):
        seite.close()
        return
    # Vor der Trefferzahl (so vom Nutzer gewünscht): auf breiten
    # Bildschirmen links daneben, auf Handybreite darüber - beides ist
    # dasselbe "davor". Geprüft wird deshalb die Reihenfolge, nicht die
    # x-Koordinate: Auf 390 px bricht die Zeile um, und dann haben beide
    # denselben linken Rand.
    lage = seite.evaluate("""() => {
        const feld = document.querySelector('.master-search');
        const zahl = document.getElementById('result-count');
        const s = feld.getBoundingClientRect();
        const z = zahl.getBoundingClientRect();
        return {
            davorImDom: !!(feld.compareDocumentPosition(zahl)
                           & Node.DOCUMENT_POSITION_FOLLOWING),
            davorImBild: s.top < z.top - 2 || (Math.abs(s.top - z.top) <= 2 && s.left < z.left)
        };
    }""")
    pruefe(lage["davorImDom"] and lage["davorImBild"],
           "es steht vor der Trefferzahl (%s)" % lage)

    seite.fill("#master-search", "münchen")
    seite.wait_for_timeout(700)
    # Die Mastersuche sucht über Name, Wettbewerb UND Ort (in beiden
    # Sprachen): Ein „Munich Marathon" in Oberschleißheim ist ein
    # richtiger Treffer, obwohl sein Ort das Wort nicht trägt. Geprüft
    # wird deshalb je Zeile, dass Name ODER Ort passt - und dass der Ort
    # mindestens einmal wirklich München ist.
    ort = seite.evaluate("""() => ({
        treffer: document.getElementById('result-count').textContent,
        zeilen: [...document.querySelectorAll('tbody tr[data-idx]')].slice(0, 8).map(tr => ({
            name: (tr.querySelector('td.col-name') || {}).textContent || '',
            ort: ((tr.querySelector('td.col-standort') || {}).textContent || '').trim()
        })),
        chip: [...document.querySelectorAll('#active-chips')].map(c => c.textContent).join(' '),
        url: location.search
    })""")
    passt = lambda z: any(w in (z["name"] + " " + z["ort"]).lower() for w in ("münchen", "munich"))
    orte = [z["ort"] for z in ort["zeilen"]]
    pruefe(bool(orte) and all(passt(z) for z in ort["zeilen"]) and any("ünchen" in o for o in orte),
           "eine Ortseingabe findet Events an diesem Ort (%s)" % ", ".join(orte[:3]))
    pruefe("Suche" in ort["chip"], "es entsteht ein Chip „Suche: …\u201c")
    pruefe("s=" in ort["url"], "die Suche steht in der Adresse (%s)" % ort["url"])

    seite.fill("#master-search", "marathon")
    seite.wait_for_timeout(700)
    namen = seite.evaluate("""() => [...document.querySelectorAll('tbody tr td.col-name')]
        .slice(0, 8).map(t => t.textContent.toLowerCase())""")
    pruefe(bool(namen), "eine Namenseingabe liefert Treffer (%d Zeilen)" % len(namen))

    # Das ✕ leert Feld und Filter.
    seite.evaluate("() => document.getElementById('master-search-clear').click()")
    seite.wait_for_timeout(500)
    pruefe(seite.evaluate("""() => document.getElementById('master-search').value === ''
               && !location.search.includes('s=')"""),
           "das ✕ leert Suche und Adresse")

    # Der Spaltenfilter "Name": Enter im Textfeld schließt das Panel und
    # behält den Filter (vom Nutzer gemeldet: der Filter griff, aber das
    # Fenster blieb stehen). Der Fokus geht zurück an den Knopf.
    oeffne_filterblatt(seite)
    knopf = seite.locator('.col-filter-btn[data-col="name"]')
    if pruefe(knopf.count() == 1, "der Spaltenfilter „Name“ hat einen Knopf"):
        knopf.click()
        seite.wait_for_timeout(300)
        feld_im_panel = seite.locator('.filter-panel:not([hidden]) input[type="text"]')
        pruefe(feld_im_panel.count() == 1, "das Namens-Panel öffnet ein Textfeld")
        feld_im_panel.fill("marathon")
        seite.wait_for_timeout(400)
        feld_im_panel.press("Enter")
        seite.wait_for_timeout(400)
        nach_enter = seite.evaluate("""() => ({
            zu: !document.querySelector('.filter-panel:not([hidden])'),
            filter: location.search.includes('q=marathon'),
            fokus: document.activeElement === document.querySelector('.col-filter-btn[data-col=name]'),
            zeilen: document.querySelectorAll('tbody tr[data-idx]').length
        })""")
        pruefe(nach_enter["zu"], "Enter im Namensfeld schließt das Panel")
        pruefe(nach_enter["filter"] and nach_enter["zeilen"] > 0,
               "… und der Filter bleibt gesetzt (q=marathon, %d Zeilen)" % nach_enter["zeilen"])
        pruefe(nach_enter["fokus"], "… der Fokus liegt wieder auf dem Knopf")
    schliesse_filterblatt(seite)
    seite.close()


def pruefe_such_vorschlaege(ctx, basis):
    """„Iron" muss „Ironman" anbieten.

    Entstanden aus der Frage nach einer VERANSTALTER-Spalte: Gemessen an
    den Daten lohnt die nicht (größte Serie 21 Veranstaltungen, rund elf
    nennenswerte), und eine Spalte kostete Platz, den die Werkzeugleiste
    auf dem Laptop nicht hat. Der Vorschlag im Suchfeld kostet keinen.

    Geprüft wird das Versprechen und die Tastatur - ein Auswahlfeld, das
    nur mit der Maus geht, ist keins.
    """
    print("\nVorschläge in der Mastersuche")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    feld = seite.locator("#master-search")
    liste = seite.locator("#master-search-list")

    # Ein Zeichen ist zu wenig - sonst poppt die Liste bei jedem Tippen auf.
    feld.click()
    feld.type("I", delay=40)
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("() => document.getElementById('master-search-list').hidden"),
           "bei einem Zeichen bleibt die Liste zu")

    feld.type("ron", delay=40)
    seite.wait_for_timeout(400)
    stand = seite.evaluate("""() => {
        const l = document.getElementById('master-search-list');
        const f = document.getElementById('master-search');
        return {offen: !l.hidden,
                texte: [...l.querySelectorAll('.vs-text')].map(e => e.textContent),
                zahlen: [...l.querySelectorAll('.vs-anzahl')].map(e => e.textContent),
                rolle: l.getAttribute('role'),
                expanded: f.getAttribute('aria-expanded')}; }""")
    pruefe(stand["offen"], "„Iron\u201c öffnet die Vorschlagsliste")
    pruefe("Ironman" in stand["texte"],
           "„Ironman\u201c wird vorgeschlagen (%s)" % ", ".join(stand["texte"][:3]))
    pruefe(stand["rolle"] == "listbox" and stand["expanded"] == "true",
           "die Liste ist ein listbox mit aria-expanded")
    pruefe(all(z.strip().isdigit() for z in stand["zahlen"]) and bool(stand["zahlen"]),
           "je Vorschlag steht die Zahl der Veranstaltungen dabei (%s)"
           % ", ".join(stand["zahlen"][:3]))

    # Tastatur: Pfeil nach unten hebt hervor, Enter übernimmt.
    seite.keyboard.press("ArrowDown")
    seite.wait_for_timeout(200)
    pruefe(seite.evaluate("""() => {
               const f = document.getElementById('master-search');
               const li = document.querySelector('#master-search-list li[aria-selected=true]');
               return !!li && f.getAttribute('aria-activedescendant') === li.id; }"""),
           "Pfeil nach unten hebt einen Vorschlag hervor (aria-activedescendant)")
    seite.keyboard.press("Enter")
    seite.wait_for_timeout(700)
    danach = seite.evaluate("""() => ({
        wert: document.getElementById('master-search').value,
        zu: document.getElementById('master-search-list').hidden,
        treffer: document.querySelector('.result-count').textContent.trim(),
        adresse: location.search})""")
    pruefe(danach["wert"] == "Ironman", "Enter übernimmt den Vorschlag (%s)" % danach["wert"])
    pruefe(danach["zu"], "und schließt die Liste")
    # Die Trefferzeile nennt die gefilterte UND die Gesamtzahl
    # („7 von 4331 Events"). Nicht mit dem Stand VOR dem Enter
    # vergleichen: Die 180-ms-Verzögerung hat da schon gezeichnet, die
    # Zahl ist also längst dieselbe - der erste Versuch dieser Prüfung
    # schlug genau daran an.
    zahlen = [int(z.replace(".", "")) for z in re.findall(r"\d[\d.]*", danach["treffer"])]
    pruefe(len(zahlen) >= 1 and 0 < zahlen[0] < 200,
           "die Liste ist auf die Serie gefiltert (%s)" % danach["treffer"])
    pruefe("s=Ironman" in danach["adresse"].replace("%20", " "),
           "die Suche steht in der Adresse (%s)" % danach["adresse"][:40])

    # Escape schließt, ohne die Suche zu ändern.
    feld.click()
    feld.fill("")
    feld.type("Wings", delay=30)
    seite.wait_for_timeout(400)
    pruefe(not seite.evaluate("() => document.getElementById('master-search-list').hidden"),
           "„Wings\u201c öffnet die Liste erneut")
    seite.keyboard.press("Escape")
    seite.wait_for_timeout(250)
    pruefe(seite.evaluate("""() => { const l = document.getElementById('master-search-list');
               return l.hidden && document.getElementById('master-search')
                        .getAttribute('aria-expanded') === 'false'; }"""),
           "Escape schließt die Liste")

    # Ein Ort OHNE eigenes Event wird zur Umkreissuche (14.10.2026, vom
    # Nutzer gemeldet: „Krailling" fand nichts). Der Ort kommt aus den
    # Daten, nicht fest aus dem Code - siehe ort_mit_zwei_veranstaltungen.
    ort = ort_ohne_event()
    if ort:
        feld.click()
        feld.fill("")
        # Erst ohne den letzten Buchstaben (places.json lädt in Ruhe),
        # dann vollständig und VOR der Tipp-Pause von 900 ms nachsehen -
        # danach hat die Ortserkennung das Feld schon geleert.
        feld.type(ort[:-1], delay=30)
        seite.wait_for_timeout(1500)
        feld.type(ort[-1])
        seite.wait_for_timeout(300)
        pruefe(seite.evaluate("""(ort) => [...document.querySelectorAll('#master-search-list .vs-umkreis .vs-text')]
                   .some(e => e.textContent.includes(ort))""", ort),
               "„%s\u201c wird als Umkreis-Ort vorgeschlagen" % ort)
        seite.keyboard.press("Enter")
        seite.wait_for_timeout(1200)
        nachher = seite.evaluate("""() => ({wert: document.getElementById('master-search').value,
                                             adresse: decodeURIComponent(location.search)})""")
        pruefe(nachher["wert"] == "" and "umkreis=" in nachher["adresse"]
               and ort in nachher["adresse"],
               "Enter macht aus „%s\u201c die Umkreissuche (%s)" % (ort, nachher["adresse"][:60]))
    seite.close()


def ort_ohne_event() -> str | None:
    """Der größte Ort aus places.json, dessen Name in keinem Event vorkommt
    (weder Name, Wettbewerb noch Ort) und den es nur einmal gibt - für die
    Ortserkennung der Mastersuche."""
    import json
    basis = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    with open(os.path.join(basis, "events.json"), encoding="utf-8") as f:
        heuhaufen = json.dumps(json.load(f), ensure_ascii=False).lower()
    with open(os.path.join(basis, "places.json"), encoding="utf-8") as f:
        orte = json.load(f)["orte"]
    namen: dict[str, int] = {}
    for zeile in orte:
        namen[zeile[0]] = namen.get(zeile[0], 0) + 1
    for zeile in orte:
        name = zeile[0]
        if (namen[name] == 1 and len(name) >= 5 and name.isalpha()
                and name.lower() not in heuhaufen):
            return name
    return None


def pruefe_datum_zweizeilig(ctx, basis):
    """Ein mehrtägiges Rennen steht in zwei Zeilen, nicht irgendwie umgebrochen.

    Vorher brach die Zelle dort um, wo gerade Platz war ("18 Sep 2026 –
    20" / "Sep 2026") - vom Nutzer gemeldet. Geprüft wird der
    Zeilenumbruch NACH dem Gedankenstrich und dass die Zeile dadurch
    nicht höher wird als jede andere.
    """
    print("\nDatum über mehrere Tage (Tabelle, %d px)" % TABLET_BREITE)
    seite, _ = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    # Die Zeilenhöhe ist eine Eigenschaft der TABELLE - unter 700 px
    # stehen Kacheln (eigene Prüfung), deshalb hier Tablet-Breite.
    seite.set_viewport_size({"width": TABLET_BREITE, "height": 844})
    seite.wait_for_timeout(1400)
    stand = seite.evaluate("""() => {
        const zellen = [...document.querySelectorAll('tbody tr td.col-datum')];
        const mehrtaegig = zellen.find(z => z.textContent.includes('–'));
        if (!mehrtaegig) return null;
        const alle = [...document.querySelectorAll('tbody tr')].slice(0, 30)
            .map(r => Math.round(r.getBoundingClientRect().height));
        return {
            html: mehrtaegig.querySelector('.cell-clamp').innerHTML,
            hoehe: Math.round(mehrtaegig.closest('tr').getBoundingClientRect().height),
            hoehen: [...new Set(alle)]
        };
    }""")
    if not pruefe(bool(stand), "es gibt ein mehrtägiges Event in der ersten Seite"):
        seite.close()
        return
    pruefe(stand["html"].count("<br>") == 1 and stand["html"].strip().split("<br>")[0].endswith("–"),
           "Anfangsdatum mit Gedankenstrich, Enddatum darunter (%s)" % stand["html"])
    pruefe(stand["hoehen"] == [stand["hoehe"]],
           "die zweizeilige Zelle macht die Zeile nicht höher (%s)"
           % ", ".join("%d px" % h for h in stand["hoehen"]))
    seite.close()


def pruefe_gruppierung(ctx, basis):
    """Datenregel der Anzeige: N Strecken = aufgeklappt N Zeilen."""
    print("\nZusammenfassen (events.html?gruppiert=1, Tabelle, %d px)" % TABLET_BREITE)
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html?gruppiert=1", "tr.group-row")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    # Rahmen aus box-shadow, Zeilenhöhe, Pfeil in der Namensspalte: alles
    # Eigenschaften der TABELLE. Unter 700 px stehen Kacheln - deren
    # Rahmen prüft pruefe_kacheln.
    seite.set_viewport_size({"width": TABLET_BREITE, "height": 844})
    seite.wait_for_timeout(500)
    # Die Spalte „#" gibt es nicht mehr (sie wurde als Durchnummerierung
    # der Events gelesen). Die Zahl der Strecken kommt deshalb aus der
    # Trefferzeile: Auf EINE Veranstaltung eingegrenzt steht dort
    # „1 Veranstaltung (N Strecken)" - und genau N Zeilen müssen sich
    # aufklappen.
    # Eine Veranstaltung mit SPANNE nehmen (zwei verschiedene Maßzahlen):
    # Am 16.10.2026 war die erste aufklappbare eine mit zweimal „60min“ -
    # dort gibt es keine Spanne, die Prüfung war rot, ohne dass sich an
    # der Seite etwas geändert hatte (sechste Begegnung, siehe CLAUDE.md
    # „Kein fester Zeilenindex in den Prüfungen“).
    zu = seite.evaluate("""() => {
        const alle = [...document.querySelectorAll('tr.group-row:not(.single)')];
        const r = alle.find(z => ((z.querySelector('.col-laenge_km') || {}).textContent || '').includes('–')) || alle[0];
        if (!r) return null;
        return {name: r.querySelector('.group-name-text').textContent.trim(),
                idx: Number(r.dataset.idx),
                datum: ((r.querySelector('.col-datum') || {}).textContent || '').trim(),
                ort: ((r.querySelector('.col-standort') || {}).textContent || '').trim(),
                laenge: (r.querySelector('.col-laenge_km') || {}).textContent || '',
                marken: r.querySelectorAll('.badge').length,
                hoehe: Math.round(r.getBoundingClientRect().height),
                spalten: [...document.querySelectorAll('thead th')].map(th => th.className),
                offen: r.classList.contains('open')}; }""")
    if not pruefe(bool(zu), "es gibt eine Veranstaltung mit mehreren Strecken"):
        seite.close()
        return
    pruefe(not any("col-anzahl" in k for k in zu["spalten"]),
           "es gibt keine „#\u201c-Spalte mehr (%d Spalten)" % len(zu["spalten"]))
    # Der Pfeil sitzt ganz links in der NAMENS-Spalte (seit dem Umbau vom
    # 21.09.2026 ist Datum die erste Spalte, der Name die zweite).
    pruefe(seite.evaluate("""() => { const r = document.querySelector('tr.group-row:not(.single)');
               const pfeil = r.querySelector('.chevron');
               const zelle = r.querySelector('td.col-name');
               if (!pfeil || !zelle) return false;
               return pfeil.getBoundingClientRect().left - zelle.getBoundingClientRect().left < 16; }"""),
           "der Aufklapp-Pfeil steht am linken Rand der Namensspalte")

    # Auf diese eine Veranstaltung eingrenzen (über die Mastersuche) und
    # ihre Strecken ZÄHLEN - einmal ohne Zusammenfassen, da steht je
    # Strecke eine Zeile. Die Trefferzeile nennt die Zahl nicht mehr
    # (sie ist kürzer geworden, damit die Werkzeugleiste in eine Zeile
    # passt), das Zählen ist ohnehin die direktere Probe.
    #
    # Gezählt wird NICHT alles, was die Suche zeigt, sondern nur die
    # Zeilen mit demselben Schlüssel (EF.groupKey: Name, Serienbeginn,
    # Ort), nach dem die Seite zusammenfasst. Der Name allein reicht
    # nicht: Nach dem Datenlauf vom 21.09.2026 war die erste aufklappbare
    # Veranstaltung „Fun & Erlebnis Marathons“, eine Serie mit 17 Zeilen
    # an acht Terminen - die Suche zeigte 17, aufgeklappt waren es 2, und
    # die Prüfung war rot, ohne dass sich an der Seite etwas geändert
    # hatte. Dieselbe Lehre wie beim festen Kartenort: kein Beispiel aus
    # den Daten darf die Prüfung tragen. Seit dem 06.10.2026 IST eine
    # Serie eine Veranstaltung (ihre Termine stehen aufgeklappt mit je
    # eigenem Datum) - deshalb zählt die Prüfung über den Schlüssel der
    # Seite selbst statt über Datum und Ort im Text.
    seite.fill("#master-search", zu["name"])
    seite.wait_for_timeout(700)
    seite.evaluate("() => document.getElementById('group-toggle').click()")   # aus
    seite.wait_for_timeout(500)
    # Die Seite kapselt ihre Daten in einer Funktion (kein Zugriff aus
    # dem Test) - gezählt wird deshalb in events.json mit dem Python-
    # Zwilling des Schlüssels (serien_schluessel), über Name, Ort und den
    # ersten Tag der zugeklappten Zeile.
    strecken = seite.evaluate("""() => ({
            zeilen: document.querySelectorAll('tbody tr[data-idx]').length,
            gruppiert: document.getElementById('group-toggle').checked })""")
    strecken["zeilen"] = min(strecken["zeilen"], anzahl_strecken(zu["name"], zu["datum"], zu["ort"]))
    seite.evaluate("() => document.getElementById('group-toggle').click()")   # wieder an
    seite.wait_for_timeout(500)
    if strecken["gruppiert"] or not strecken["zeilen"]:
        ueberspringe("Zusammenfassen ließ sich nicht umschalten")
        seite.close()
        return
    zu["anzahl"] = strecken["zeilen"]
    # Zugeklappt steht in der Länge-Spalte die SPANNE ("5–42,2 km"), keine
    # Marke je Strecke: Eine Veranstaltung mit vielen Wettbewerben machte
    # die Zeile sonst vielfach höher als alle anderen.
    pruefe(not zu["offen"] and "–" in zu["laenge"] and zu["marken"] == 0,
           "zugeklappt: die Länge steht als Spanne, ohne Marken (%s)" % zu["laenge"].strip())
    # Deutsches Dezimaltrennzeichen: im deutschen Text ein Komma.
    pruefe("." not in zu["laenge"],
           "deutsche Fassung schreibt die Distanz mit Komma (%s)" % zu["laenge"].strip())
    # Aufklappen - und zwar GENAU diese Veranstaltung, nicht die erste
    # aufklappbare Zeile der Suchtreffer: Bei einer Serie kann davor ein
    # anderer Termin mit demselben Namen stehen.
    # Der Name ohne die zweite Zeile: aufgeklappt steht unter dem Namen
    # der Wettbewerb bzw. die Länge (eigener Span), nur die Textknoten
    # sind der Name.
    # Gefunden wird die Zeile über data-idx (die Nummer ihrer ersten
    # Strecke in den Daten, stabil über Umschalten und Aufklappen) - der
    # Datumstext taugt dafür nicht mehr: Eine Serie zeigt zugeklappt die
    # Spanne ihrer Termine, aufgeklappt den Tag der ersten Strecke.
    finde_gruppe = """(zu) => [...document.querySelectorAll('tr.group-row:not(.single)')].find(r =>
        Number(r.dataset.idx) === zu.idx
        && [...r.querySelector('.group-name-text').childNodes].filter(n => n.nodeType === 3)
            .map(n => n.textContent).join('').trim() === zu.name)"""
    seite.evaluate("(zu) => { const r = (" + finde_gruppe + ")(zu); if (r) r.querySelector('.chevron').click(); }", zu)
    seite.wait_for_timeout(300)
    auf = seite.evaluate("""(zu) => { const r = (""" + finde_gruppe + """)(zu);
        if (!r) return {unter: -1, offen: false, marken: 0, aria: null, pfeil: false};
        let n = r.nextElementSibling, unter = 0;
        while (n && n.classList.contains('sub-row')) { unter++; n = n.nextElementSibling; }
        return {unter, offen: r.classList.contains('open'), marken: r.querySelectorAll('.badge').length,
                aria: r.getAttribute('aria-expanded'), pfeil: !!r.querySelector('.chevron.open')}; }""", zu)
    pruefe(auf["unter"] == zu["anzahl"] - 1 and auf["offen"],
           "aufgeklappt: %d Strecken = %d Zeilen (Veranstaltungszeile + %d %s)"
           % (zu["anzahl"], auf["unter"] + 1, auf["unter"],
              "Unterzeile" if auf["unter"] == 1 else "Unterzeilen"))
    pruefe(auf["marken"] == 0, "aufgeklappt: keine Marken (die Strecken stehen einzeln)")
    pruefe(auf["aria"] == "true" and auf["pfeil"], "aufgeklappt: Pfeil und aria-expanded stimmen")
    # Der Rahmen um die aufgeklappte Veranstaltung: Linie oben an der
    # Veranstaltungszeile, Linie unten an der letzten Strecke, senkrechter
    # Strich links UND rechts durch alle Zeilen dazwischen. Ohne ihn sah man den
    # Strecken einer Veranstaltung nicht an, dass sie zusammengehören
    # (vom Nutzer gemeldet). Geprüft wird der berechnete Stil, nicht die
    # Klasse - eine Klasse ohne passende CSS-Regel wäre unsichtbar.
    rahmen = seite.evaluate("""() => {
        const r = document.querySelector('tr.group-row:not(.single)');
        const schatten = (tr) => getComputedStyle(tr.querySelector('td')).boxShadow || 'none';
        const schattenRechts = (tr) => getComputedStyle(tr.querySelector('td:last-child')).boxShadow || 'none';
        // Der Strich links liegt bei x = +3px, der rechts bei -3px (inset).
        const strichRechts = (s) => /inset\s+-3px/.test(s) || /-3px\s+0px\s+0px\s+0px\s+inset/.test(s);
        const zeilen = [r];
        let n = r.nextElementSibling;
        while (n && n.classList.contains('sub-row')) { zeilen.push(n); n = n.nextElementSibling; }
        const letzte = zeilen[zeilen.length - 1];
        return {
          zeilen: zeilen.length,
          mitStrich: zeilen.filter(z => schatten(z).includes('inset')).length,
          mitStrichRechts: zeilen.filter(z => strichRechts(schattenRechts(z))).length,
          kopfLinie: schatten(r),
          fussKlasse: letzte.classList.contains('letzte'),
          fussLinie: schatten(letzte),
          fussLinieRechts: schattenRechts(letzte),
          nurEineLetzte: document.querySelectorAll('tr.sub-row.letzte').length
        }; }""")
    pruefe(rahmen["mitStrich"] == rahmen["zeilen"],
           "aufgeklappt: alle %d Zeilen des Blocks tragen den senkrechten Strich links"
           % rahmen["zeilen"])
    # Rechts das Gegenstück (vom Nutzer am 19.09.2026 nachgefordert) -
    # ohne ihn war der Rahmen eine offene Klammer.
    pruefe(rahmen["mitStrichRechts"] == rahmen["zeilen"],
           "aufgeklappt: alle %d Zeilen des Blocks tragen den senkrechten Strich rechts"
           % rahmen["zeilen"])
    pruefe("-2px" in rahmen["fussLinieRechts"].replace(" ", ""),
           "aufgeklappt: die untere Linie reicht bis in die rechte Eckzelle")
    pruefe(rahmen["fussKlasse"] and "-2px" in rahmen["fussLinie"].replace(" ", ""),
           "aufgeklappt: die letzte Strecke schließt den Rahmen unten ab")
    pruefe(rahmen["nurEineLetzte"] == 1,
           "genau EINE Zeile trägt „letzte\u201c (%d)" % rahmen["nurEineLetzte"])
    # Der ganze Block ist in EINEM Blau hinterlegt (vom Nutzer am
    # 19.09.2026 entschieden: "die gleiche blaue Farbe"), die gewählte
    # Strecke darin trägt dieselbe Farbe - ein kräftigerer Ton für sie
    # war gebaut und wieder verworfen. Als gewählt markiert (Klasse
    # `active`) ist trotzdem genau EINE Zeile: Die Veranstaltungszeile
    # wird aufgeklappt nicht mehr mitmarkiert, wenn eine andere Strecke
    # gewählt ist. Die Maus erst weg, sonst färbt :hover die Zeile.
    seite.mouse.move(0, 0)
    seite.wait_for_timeout(100)
    farben = seite.evaluate("""() => {
        const bg = (tr) => getComputedStyle(tr).backgroundColor;
        const r = document.querySelector('tr.group-row:not(.single)');
        const zeilen = [r];
        let n = r.nextElementSibling;
        while (n && n.classList.contains('sub-row')) { zeilen.push(n); n = n.nextElementSibling; }
        const aussen = [...document.querySelectorAll('tbody tr')]
          .filter(tr => !zeilen.includes(tr) && !tr.classList.contains('mehr-row')).slice(0, 2);
        const gewaehlt = zeilen.filter(z => z.classList.contains('active'));
        const rest = zeilen.filter(z => !z.classList.contains('active'));
        return {
          block: [...new Set(rest.map(bg))],
          gewaehlt: gewaehlt.length,
          gewaehltFarbe: gewaehlt.map(bg),
          aussen: aussen.map(bg)
        }; }""")
    pruefe(len(farben["block"]) == 1,
           "aufgeklappt: alle nicht gewählten Zeilen des Blocks tragen EINE Farbe (%s)"
           % ", ".join(farben["block"]))
    pruefe(all(f != farben["block"][0] for f in farben["aussen"]),
           "die Blockfarbe unterscheidet sich von den Zeilen außerhalb (Zebra)")
    pruefe(farben["gewaehlt"] == 1,
           "aufgeklappt: genau EINE Zeile des Blocks ist als gewählt markiert (%d)"
           % farben["gewaehlt"])
    pruefe(farben["gewaehlt"] == 1 and farben["gewaehltFarbe"][0] == farben["block"][0],
           "die gewählte Strecke trägt dieselbe Blockfarbe wie die anderen")
    # Der Rahmen darf die Zeilenhöhe nicht anfassen - deshalb box-shadow
    # und nicht border (border-collapse teilt sich die Ränder zwischen
    # zwei Zeilen, eine dickere Linie macht die Zeile höher).
    hoehen_offen = seite.evaluate("""() => {
        const r = document.querySelector('tr.group-row:not(.single)');
        const h = [Math.round(r.getBoundingClientRect().height)];
        let n = r.nextElementSibling;
        while (n && n.classList.contains('sub-row')) {
          h.push(Math.round(n.getBoundingClientRect().height)); n = n.nextElementSibling; }
        return h; }""")
    pruefe(len(set(hoehen_offen)) == 1,
           "der Rahmen ändert die Zeilenhöhe nicht (%s)"
           % ", ".join("%d px" % h for h in sorted(set(hoehen_offen))))
    # Ein Klick auf die Zeile (nicht den Pfeil) klappt NICHT zu, er wählt
    # die erste Strecke (18.10.2026).
    seite.locator("tr.group-row:not(.single) td.col-art2").first.click()
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("() => document.querySelector('tr.group-row:not(.single)').classList.contains('open')"),
           "ein Klick auf die Zeile neben dem Pfeil klappt nicht zu")
    seite.locator("tr.group-row:not(.single) .chevron").first.click()
    seite.wait_for_timeout(300)
    wieder = seite.evaluate("""() => { const r = document.querySelector('tr.group-row:not(.single)');
        let n = r.nextElementSibling, unter = 0;
        while (n && n.classList.contains('sub-row')) { unter++; n = n.nextElementSibling; }
        return {unter, marken: r.querySelectorAll('.badge').length}; }""")
    pruefe(wieder["unter"] == 0,
           "wieder zugeklappt: Unterzeilen weg")
    pruefe(seite.evaluate("""() => {
               const r = document.querySelector('tr.group-row:not(.single)');
               const s = getComputedStyle(r.querySelector('td')).boxShadow || 'none';
               return s === 'none' || !s.includes('inset'); }"""),
           "wieder zugeklappt: der Rahmen ist weg")

    # Alle Zeilen gleich hoch, und keine höher als zwei Textzeilen (so vom
    # Nutzer gewünscht). Geprüft wird über die ersten Zeilen im Fenster -
    # darunter sind Veranstaltungen mit einer und mit vielen Strecken.
    hoehen = seite.evaluate("""() => [...document.querySelectorAll('tbody tr')]
        .filter(r => !r.classList.contains('mehr-row'))
        .slice(0, 60)
        .map(r => Math.round(r.getBoundingClientRect().height))""")
    if hoehen:
        pruefe(len(set(hoehen)) == 1,
               "alle Zeilen sind gleich hoch (%s)"
               % ", ".join("%d px" % h for h in sorted(set(hoehen))[:4]))
    else:
        pruefe(False, "Zeilen zum Messen gefunden")
    seite.close()

    # Englische Fassung: Punkt als Dezimaltrennzeichen.
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?gruppiert=1&lang=en", "tr.group-row")
    seite.wait_for_timeout(600)
    seite.evaluate("() => document.querySelector('.lang-btn[data-lang=en]').click()")
    seite.wait_for_timeout(500)
    en_laenge = seite.evaluate("""() => { const r = document.querySelector('tr.group-row:not(.single)');
        return ((r.querySelector('.col-laenge_km') || {}).textContent || '').trim(); }""")
    pruefe("," not in en_laenge,
           "englische Fassung schreibt die Distanz mit Punkt (%s)" % en_laenge)
    # Sprache zurückstellen: Der Umschalter merkt sich die Wahl im
    # localStorage, und das gilt für ALLE weiteren Prüfungen dieses
    # Browser-Kontexts (die Prüfung der Rechtsseiten erwartet deutsche
    # Überschriften).
    seite.evaluate("() => document.querySelector('.lang-btn[data-lang=de]').click()")
    seite.wait_for_timeout(300)
    seite.close()


def pruefe_willkommen(ctx, basis):
    """Nach der Anmeldung sagt die Seite, wofür das Konto gut ist.

    Vom Nutzer am 16.10.2026 gewünscht: Wer sich einfach so anmeldet,
    sieht keinen Mehrwert. Eine echte Anmeldung gibt es hier nicht -
    geprüft wird die Ansicht über `EndauranceAuth.openModal('willkommen')`
    (derselbe Weg wie die Rückkehr von Google), dazu der Satz im
    Anmelde-Dialog, und dass der Hauptknopf in den Abo-Dialog führt bzw.
    auf der Startseite nach events.html?abos=1.
    """
    print("\nNach der Anmeldung: Willkommen mit Abo")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    seite.wait_for_function("() => window.EndauranceAuth && window.EndauranceAuth.openModal")
    seite.evaluate("() => window.EndauranceAuth.openModal('login')")
    nutzen = seite.evaluate("() => (document.querySelector('.ee-modal .ee-nutzen') || {}).textContent || ''")
    pruefe("E-Mail" in nutzen, "der Anmelde-Dialog sagt, wofür das Konto ist (%s)" % nutzen[:60])
    seite.evaluate("() => window.EndauranceAuth.openModal('willkommen')")
    stand = seite.evaluate("""() => ({
        titel: (document.querySelector('.ee-willkommen h2') || {}).textContent || '',
        punkte: document.querySelectorAll('.ee-willkommen li').length,
        abo: (document.getElementById('ee-willkommen-abo') || {}).textContent || '',
        spaeter: !!document.getElementById('ee-willkommen-spaeter')
    })""")
    pruefe(stand["titel"] == "Willkommen!" and stand["punkte"] == 3,
           "die Begrüßung nennt den Nutzen in drei Punkten (%s, %d)" % (stand["titel"], stand["punkte"]))
    pruefe(stand["abo"] == "Updates abonnieren" and stand["spaeter"],
           "Knöpfe „Updates abonnieren“ und „Später“ (%s)" % stand["abo"])
    seite.click("#ee-willkommen-abo")
    seite.wait_for_timeout(600)
    offen = seite.evaluate("""() => ({
        abo: !document.getElementById('abo-overlay').hidden,
        willkommen: !!document.querySelector('.ee-modal-overlay:not([hidden]) .ee-willkommen')
    })""")
    pruefe(offen["abo"] and not offen["willkommen"],
           "der Knopf schließt die Begrüßung und öffnet den Abo-Dialog")
    seite.close()

    start, probleme = seite_oeffnen(ctx, basis + "/index.html", ".top-bar")
    start.wait_for_function("() => window.EndauranceAuth && window.EndauranceAuth.openModal")
    start.evaluate("() => window.EndauranceAuth.openModal('willkommen')")
    with start.expect_navigation():
        start.click("#ee-willkommen-abo")
    # events.html liest ?abos=1 und schreibt die Adresse gleich um -
    # geprüft wird deshalb, dass dort der Abo-Dialog offen ist.
    try:
        start.wait_for_function("() => { const o = document.getElementById('abo-overlay'); return o && !o.hidden; }",
                                timeout=8000)
        offen = True
    except Exception:
        offen = False
    pruefe("events.html" in start.url and offen,
           "auf der Startseite führt er in die Liste mit offenem Abo-Dialog (%s)" % start.url)
    start.close()


def pruefe_abo(ctx, basis):
    """Der Abo-Dialog: erreichbar, Zusammenfassung, Rhythmus, Escape.

    Was ohne echtes Konto nicht prüfbar ist, ist das Speichern selbst -
    dafür braucht es eine Anmeldung. Prüfbar (und genau das, was beim
    Bauen dreimal schiefging) ist der Weg dorthin: der Knopf, die
    Zusammenfassung aus GENAU den Feldern, die gespeichert werden, die
    drei Rhythmen, und der Link `?abos=1` aus den E-Mails.
    """
    print("\nAbo: neue Events per E-Mail")
    seite, probleme = seite_oeffnen(
        ctx, basis + "/events.html?ort=48.1372,11.5755,M%C3%BCnchen&umkreis=25&sportart=Laufen",
        "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    seite.wait_for_timeout(1200)
    knopf = seite.locator("#abo-open-btn")
    if not pruefe(knopf.count() == 1, "der Abo-Knopf steht in der Werkzeugleiste"):
        seite.close()
        return
    knopf.scroll_into_view_if_needed()
    knopf.click()
    seite.wait_for_timeout(700)
    stand = seite.evaluate("""() => ({
        offen: !document.getElementById('abo-overlay').hidden,
        zusammenfassung: (document.querySelector('.abo-summary span') || {}).textContent || '',
        rhythmen: [...document.querySelectorAll('input[name=abo-rhythmus]')].map(i => i.value),
        gewaehlt: (document.querySelector('input[name=abo-rhythmus]:checked') || {}).value,
        fokus: document.getElementById('abo-overlay').contains(document.activeElement)
    })""")
    pruefe(stand["offen"], "Klick öffnet den Dialog")
    pruefe("München" in stand["zusammenfassung"] and "25" in stand["zusammenfassung"],
           "die Zusammenfassung nennt Filter und Umkreis (%s)" % stand["zusammenfassung"][:50])
    pruefe(stand["rhythmen"] == ["sofort", "woechentlich", "monatlich"],
           "drei Rhythmen zur Wahl (%s)" % ", ".join(stand["rhythmen"]))
    pruefe(bool(stand["gewaehlt"]), "einer ist vorausgewählt (%s)" % stand["gewaehlt"])
    pruefe(stand["fokus"], "der Fokus liegt im Dialog")

    # „Welche Events?" - dieselben Filterknöpfe wie in der Liste, aber auf
    # einem eigenen Zustand. Geprüft wird genau das, was daran schiefgehen
    # kann: der Dialog muss die laufende Suche vorbelegen, das Panel muss
    # VOR dem Dialog liegen (an <body> gehängt läge es dahinter) und darf
    # die Liste dahinter nicht anfassen.
    leiste = seite.evaluate("""() => ({
        knoepfe: [...document.querySelectorAll('#abo-filter-bar .col-filter-btn')]
                   .map(b => b.dataset.col),
        markiert: [...document.querySelectorAll('#abo-filter-bar .col-filter-btn.has-filter')]
                   .map(b => b.dataset.col)
    })""")
    pruefe(len(leiste["knoepfe"]) > 0 and "datum" not in leiste["knoepfe"],
           "der Dialog hat eine Filterleiste ohne Datum (%s)" % ", ".join(leiste["knoepfe"]))
    pruefe(set(leiste["markiert"]) >= {"standort", "art1"},
           "die Filter der Suche sind vorbelegt (%s)" % ", ".join(leiste["markiert"]))
    knopf_art1 = seite.locator("#abo-filter-bar .col-filter-btn[data-col=art1]")
    if knopf_art1.count() == 1:
        knopf_art1.click()
        seite.wait_for_timeout(400)
        panel = seite.evaluate("""() => {
            const p = document.querySelector('.filter-panel:not([hidden])');
            if (!p) return null;
            const r = p.getBoundingClientRect();
            const oben = document.elementFromPoint(r.left + r.width / 2, r.top + 12);
            return {
              imDialog: document.getElementById('abo-overlay').contains(p),
              davor: !!(oben && oben.closest('.filter-panel')),
              werte: [...p.querySelectorAll('input[type=checkbox]')].map(i => i.value)
            };
        }""")
        pruefe(bool(panel) and panel["imDialog"] and panel["davor"],
               "das Panel hängt im Dialog und liegt davor (%s)" % panel)
        # Ein Abo schaut in die Zukunft: „Fahrrad" muss zur Wahl stehen,
        # obwohl in events.json noch kein einziges Radrennen steht.
        pruefe(bool(panel) and "Fahrrad" in panel["werte"],
               "auch Sportarten ohne heutige Events stehen zur Wahl (%s)"
               % ", ".join(panel["werte"] if panel else []))
        treffer_vorher = seite.evaluate("() => document.getElementById('result-count').textContent")
        seite.evaluate("""() => {
            const p = document.querySelector('.filter-panel:not([hidden])');
            const kaesten = [...p.querySelectorAll('input[type=checkbox]')];
            const rad = kaesten.find(i => i.value === 'Fahrrad');
            const lauf = kaesten.find(i => i.value === 'Laufen');
            if (rad && !rad.checked) rad.click();
            if (lauf && lauf.checked) lauf.click();
        }""")
        seite.wait_for_timeout(400)
        danach = seite.evaluate("""() => ({
            umfasst: document.getElementById('abo-umfasst').textContent,
            treffer: document.getElementById('result-count').textContent
        })""")
        pruefe("Fahrrad" in danach["umfasst"],
               "die Zusammenfassung folgt der Auswahl (%s)" % danach["umfasst"][:60])
        pruefe(danach["treffer"] == treffer_vorher,
               "die Liste dahinter bleibt unverändert (%s)" % danach["treffer"])
        # Escape im Panel schließt nur das Panel - der Dialog bleibt offen.
        seite.evaluate("""() => { const p = document.querySelector('.filter-panel:not([hidden])');
            const el = p && p.querySelector('input'); if (el) el.focus(); }""")
        seite.keyboard.press("Escape")
        seite.wait_for_timeout(300)
        pruefe(seite.evaluate("""() => !document.querySelector('.filter-panel:not([hidden])')
                   && !document.getElementById('abo-overlay').hidden"""),
               "Escape im Panel schließt das Panel, nicht den Dialog")
    else:
        pruefe(False, "der Dialog hat einen Knopf für die Sportart")

    seite.keyboard.press("Escape")
    seite.wait_for_timeout(400)
    pruefe(seite.evaluate("""() => document.getElementById('abo-overlay').hidden
               && document.activeElement.id === 'abo-open-btn'"""),
           "Escape schließt und gibt den Fokus zurück")
    seite.close()

    # Der Weg aus der E-Mail: ?abos=1 öffnet die Verwaltung.
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?abos=1", "tbody tr")
    seite.wait_for_timeout(1600)
    pruefe(seite.evaluate("() => !document.getElementById('abo-overlay').hidden"),
           "?abos=1 öffnet die Abo-Verwaltung (Abmelde-Link der E-Mails)")
    seite.close()

    # Null Treffer: die Box führt in denselben Dialog.
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?q=zzzgibtesnicht", "body")
    seite.wait_for_timeout(1600)
    pruefe(seite.evaluate("""() => { const b = document.getElementById('notify-box');
               return !b.hidden && !!b.querySelector('#notify-open-btn'); }"""),
           "bei null Treffern führt die Box in denselben Dialog")
    seite.close()


def pruefe_fehlendes_event(ctx, basis):
    """„Wir haben dein Event nicht?" - der Weg für fehlende Veranstaltungen.

    Zwei Wege führen in denselben Dialog: die Leiste unter der Liste und
    die Box bei null Treffern. Prüfbar ist alles bis zum Absenden - das
    Speichern selbst ginge nach Firestore und gehört nicht in einen
    Rauchtest.
    """
    print("\nFehlendes Event melden")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    seite.wait_for_timeout(1000)
    knopf = seite.locator("#fehlt-open-btn")
    if not pruefe(knopf.count() == 1 and bool(knopf.text_content().strip()),
                  "unter der Liste steht ein Knopf mit Beschriftung"):
        seite.close()
        return
    knopf.scroll_into_view_if_needed()
    knopf.click()
    seite.wait_for_timeout(500)
    stand = seite.evaluate("""() => ({
        offen: !document.getElementById('suggest-overlay').hidden,
        felder: [...document.querySelectorAll('#suggest-form input, #suggest-form textarea')]
                  .map(el => el.id),
        fokus: document.getElementById('suggest-overlay').contains(document.activeElement)
    })""")
    pruefe(stand["offen"], "der Klick öffnet den Dialog")
    pruefe(stand["felder"] == ["suggest-url", "suggest-name", "suggest-hinweis"],
           "gefragt wird nach Adresse, Name und Hinweis (%s)" % ", ".join(stand["felder"]))
    pruefe(stand["fokus"], "der Fokus liegt im Dialog")

    # Leer abschicken: eigene Fehlermeldung, kein Absenden.
    seite.evaluate("() => document.getElementById('suggest-submit').click()")
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("""() => { const m = document.querySelector('#suggest-msg .ee-form-msg');
               return !!m && m.classList.contains('error'); }"""),
           "ohne Adresse kommt eine Fehlermeldung statt eines Absendens")
    # Adresse ohne http:// wird ergänzt, ein Name ohne Punkt bleibt Fehler.
    seite.fill("#suggest-url", "zuerichmarathon.ch")
    seite.evaluate("() => document.getElementById('suggest-submit').click()")
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("""() => { const m = document.querySelector('#suggest-msg .ee-form-msg');
               return !!m && m.classList.contains('error'); }"""),
           "ohne Namen kommt ebenfalls eine Fehlermeldung")
    seite.keyboard.press("Escape")
    seite.wait_for_timeout(300)
    pruefe(seite.evaluate("() => document.getElementById('suggest-overlay').hidden"),
           "Escape schließt den Dialog")
    seite.close()

    # Null Treffer: beide Wege stehen in der Box.
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?q=zzzgibtesnicht", "body")
    seite.wait_for_timeout(1600)
    pruefe(seite.evaluate("""() => { const b = document.getElementById('notify-box');
               return !b.hidden && !!b.querySelector('#notify-open-btn')
                      && !!b.querySelector('#notify-fehlt-btn'); }"""),
           "bei null Treffern führen beide Wege weiter (Abo und fehlendes Event)")
    seite.evaluate("() => document.getElementById('notify-fehlt-btn').click()")
    seite.wait_for_timeout(500)
    pruefe(seite.evaluate("() => !document.getElementById('suggest-overlay').hidden"),
           "der Knopf in der Box öffnet denselben Dialog")
    seite.close()


def pruefe_club_fehlt(ctx, basis):
    """„Dein Club fehlt?“ (16.11.2026): derselbe Kasten wie bei den Events.

    Am Rechner rechts unter der Club-Box (und dort auch bei einer langen
    Box im Bild), auf dem Handy unter der Liste. Der Dialog fragt Link,
    Name, Stadt und Hinweis, prüft mit eigenen Texten und gibt an
    suggestEvent() genau das weiter, was eventSuggestions annimmt – das
    Speichern selbst ersetzt eine Attrappe (kein Firestore im Rauchtest).
    """
    print("\nDein Club fehlt? (clubs.html)")
    seite, probleme = seite_oeffnen(ctx, basis + "/clubs.html", warten=".club-karte")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % ("; ".join(probleme[:3]) or "keine"))
    # Handy (390 px): unter der Liste, nicht im Blatt.
    stand = seite.evaluate("""() => {
        const sicht = (el) => !!el && el.getBoundingClientRect().height > 0;
        const unten = document.querySelector('.club-fehlt-unten');
        const liste = document.getElementById('club-liste');
        return { unten: sicht(unten), seite: sicht(document.querySelector('.club-fehlt-seite')),
                 unterDerListe: !!unten && unten.getBoundingClientRect().top >= liste.getBoundingClientRect().bottom,
                 titel: unten ? unten.querySelector('[data-fehlt-titel]').textContent : '' };
    }""")
    pruefe(stand["unten"] and not stand["seite"] and stand["unterDerListe"] and stand["titel"] == "Dein Club fehlt?",
           "Handy: der Kasten steht unter der Liste (%s)" % stand)
    seite.locator(".club-fehlt-unten [data-fehlt-btn]").scroll_into_view_if_needed()
    seite.locator(".club-fehlt-unten [data-fehlt-btn]").click()
    seite.wait_for_timeout(400)
    felder = seite.evaluate("() => [...document.querySelectorAll('#suggest-form input, #suggest-form textarea')].map(e => e.id)")
    pruefe(not seite.evaluate("() => document.getElementById('suggest-overlay').hidden")
           and felder == ["suggest-url", "suggest-name", "suggest-stadt", "suggest-hinweis"],
           "Handy: der Knopf öffnet den Dialog mit Link, Name, Stadt, Hinweis (%s)" % ", ".join(felder))

    def fehler():
        seite.evaluate("() => document.getElementById('suggest-submit').click()")
        seite.wait_for_timeout(200)
        return seite.evaluate("() => { const m = document.querySelector('#suggest-msg .ee-form-msg');"
                              " return m && m.classList.contains('error') ? m.textContent : null; }")
    pruefe(fehler() == "Bitte einen Link zum Club angeben.", "leer: eigene Fehlermeldung zum Link")
    seite.fill("#suggest-url", "@lauftreff_test")
    pruefe(fehler() == "Bitte den Namen des Clubs angeben.", "ohne Namen: eigene Fehlermeldung")
    seite.fill("#suggest-name", "Lauftreff Test")
    pruefe(fehler() == "Bitte die Stadt angeben.", "ohne Stadt: eigene Fehlermeldung")
    seite.fill("#suggest-stadt", "Augsburg")
    seite.fill("#suggest-hinweis", "Dienstag 19 Uhr")
    seite.evaluate("""() => { window.__vorschlag = null;
        window.EndauranceAuth.suggestEvent = (x) => { window.__vorschlag = x; return Promise.resolve(); }; }""")
    seite.evaluate("() => document.getElementById('suggest-submit').click()")
    seite.wait_for_timeout(300)
    gesendet = seite.evaluate("() => window.__vorschlag")
    pruefe(gesendet == {"url": "https://www.instagram.com/lauftreff_test/", "name": "Club: Lauftreff Test",
                        "hinweis": "Stadt: Augsburg\nDienstag 19 Uhr"},
           "gesendet wird Link (@name → Instagram), „Club: “ + Name, Stadt im Hinweis (%s)" % gesendet)
    pruefe(seite.evaluate("() => { const m = document.querySelector('#suggest-msg .ee-form-msg');"
                          " return !!m && m.classList.contains('success'); }"), "danach der Dank im Dialog")
    seite.keyboard.press("Escape")
    seite.wait_for_timeout(200)
    pruefe(seite.evaluate("() => document.getElementById('suggest-overlay').hidden"), "Escape schließt den Dialog")

    # Rechner: rechts unter der Club-Box. Die Box steht dabei immer GANZ da,
    # ohne eigenen Scrollbalken (vom Nutzer am 16.11.2026: „Die sollte immer
    # voll gezeigt werden“); ist die Spalte höher als das Fenster, wandert
    # sie mit der Seite – herunter bis der Kasten im Bild ist, hinauf bis
    # Datum und Name wieder da sind (passeSpalte in clubs.html).
    seite.set_viewport_size({"width": 1280, "height": 760})
    seite.wait_for_timeout(200)
    seite.locator(".club-karte").first.click()
    seite.wait_for_selector(".club-seite-box .detail-panel h2", timeout=5000)
    seite.wait_for_timeout(200)
    messen = """() => {
        const sicht = (el) => !!el && el.getBoundingClientRect().height > 0;
        const box = document.querySelector('.club-fehlt-seite'), panel = document.querySelector('.club-seite-box .detail-panel');
        const r = box.getBoundingClientRect(), p = panel.getBoundingClientRect();
        return { seite: sicht(box), unten: sicht(document.querySelector('.club-fehlt-unten')),
                 unterDerBox: r.top >= p.bottom, abgeschnitten: panel.scrollHeight - panel.clientHeight,
                 panelOben: Math.round(p.top), kastenUnten: Math.round(r.bottom), hoehe: innerHeight };
    }"""
    breit = seite.evaluate(messen)
    pruefe(breit["seite"] and not breit["unten"] and breit["unterDerBox"],
           "Rechner: der Kasten steht rechts unter der Club-Box (%s)" % breit)
    pruefe(breit["abgeschnitten"] <= 1, "Rechner: die Club-Box steht ganz da, ohne eigenen Scrollbalken (%s)" % breit)
    seite.evaluate("() => window.scrollTo(0, 5000)")
    seite.wait_for_timeout(250)
    runter = seite.evaluate(messen)
    pruefe(runter["kastenUnten"] <= runter["hoehe"] + 1,
           "Rechner: heruntergescrollt ist der Kasten unter der Box im Bild (%s)" % runter)
    seite.evaluate("() => window.scrollBy(0, -2000)")
    seite.wait_for_timeout(250)
    hoch = seite.evaluate(messen)
    pruefe(0 <= hoch["panelOben"] <= 20,
           "Rechner: hochgescrollt steht die Club-Box wieder ab ihrer Oberkante da (%s)" % hoch)
    seite.evaluate("() => window.scrollTo(0, 0)")
    seite.wait_for_timeout(200)
    seite.locator(".club-fehlt-seite [data-fehlt-btn]").click()
    seite.wait_for_timeout(300)
    pruefe(not seite.evaluate("() => document.getElementById('suggest-overlay').hidden"),
           "Rechner: der Knopf öffnet denselben Dialog")
    seite.keyboard.press("Escape")
    seite.wait_for_timeout(200)
    pruefe(seite.evaluate("() => !!document.querySelector('.club-seite-box .detail-panel h2')"),
           "Escape schließt nur den Dialog, die Club-Box bleibt")
    seite.click(".lang-btn[data-lang='en']")
    seite.wait_for_timeout(200)
    en = seite.evaluate("() => [...document.querySelectorAll('.club-fehlt-seite [data-fehlt-titel], .club-fehlt-seite [data-fehlt-btn]')].map(e => e.textContent)")
    pruefe(en == ["Missing your club?", "Report a club"], "EN: Titel und Knopf übersetzt (%s)" % en)
    seite.click(".lang-btn[data-lang='de']")
    seite.close()


def pruefe_rechtsseiten(ctx, basis):
    """Impressum und Datenschutz: erreichbar, lesbar, zweisprachig.

    Beide müssen von JEDER Seite aus unmittelbar erreichbar sein
    (§ 5 DDG) - geprüft wird deshalb der Link auf allen drei
    Hauptseiten, nicht nur die Seite selbst. Seit dem 05.10.2026 steht
    die Kontaktadresse (impressum@endurance-events.de) drin - geprüft
    wird deshalb umgekehrt: KEIN gelber Platzhalter mehr, und Name und
    Adresse sind da (bis dahin mussten die Platzhalter sichtbar sein,
    damit die Vorlage nicht als fertiges Impressum live geht).
    """
    print("\nImpressum und Datenschutz")
    for seite_name, kopf in (("impressum.html", "Impressum"),
                             ("datenschutz.html", "Datenschutzerklärung")):
        seite, probleme = seite_oeffnen(ctx, basis + "/" + seite_name, ".karte")
        pruefe(not probleme, "%s lädt ohne Fehler (%s)"
               % (seite_name, probleme[0] if probleme else "keine"))
        stand = seite.evaluate("""() => ({
            titel: document.querySelector('.top-bar h1').textContent.trim(),
            platzhalter: document.querySelectorAll('.platzhalter, .hinweis').length,
            name: /Anton Donauer/.test(document.querySelector('.karte').textContent),
            mail: !!document.querySelector('.karte a[href="mailto:impressum@endurance-events.de"]'),
            ueberschriften: document.querySelectorAll('.karte h2').length,
            ueberlauf: document.documentElement.scrollWidth - innerWidth
        })""")
        pruefe(stand["titel"] == kopf, "%s trägt den richtigen Kopf (%s)"
               % (seite_name, stand["titel"]))
        pruefe(stand["platzhalter"] == 0,
               "%s: keine Platzhalter und kein Hinweiskasten mehr (%d)"
               % (seite_name, stand["platzhalter"]))
        pruefe(stand["name"] and stand["mail"],
               "%s: Name und Kontaktadresse stehen (Name %s, mailto %s)"
               % (seite_name, stand["name"], stand["mail"]))
        pruefe(stand["ueberschriften"] >= 5, "%s: %d Abschnitte"
               % (seite_name, stand["ueberschriften"]))
        pruefe(stand["ueberlauf"] <= 0, "%s: kein waagerechter Überlauf (%+d px)"
               % (seite_name, stand["ueberlauf"]))
        # Sprachumschalter
        seite.click('.lang-btn[data-lang="en"]')
        seite.wait_for_timeout(300)
        englisch = seite.evaluate("""() => ({
            titel: document.querySelector('.top-bar h1').textContent.trim(),
            lang: document.documentElement.lang })""")
        pruefe(englisch["lang"] == "en" and englisch["titel"] != kopf,
               "%s: EN schaltet um (%s)" % (seite_name, englisch["titel"]))
        seite.click('.lang-btn[data-lang="de"]')
        seite.wait_for_timeout(200)
        seite.close()

    # Von jeder Hauptseite aus erreichbar
    for haupt in ("index.html", "events.html", "karte.html", "clubs.html"):
        seite, _ = seite_oeffnen(ctx, basis + "/" + haupt, "body")
        seite.wait_for_timeout(500)
        links = seite.evaluate("""() => ({
            impressum: !!document.querySelector('a[href="impressum.html"]'),
            datenschutz: !!document.querySelector('a[href="datenschutz.html"]') })""")
        pruefe(links["impressum"] and links["datenschutz"],
               "%s verlinkt Impressum und Datenschutz" % haupt)
        seite.close()



def pruefe_club_ausrichtung(ctx, basis):
    """Die Clubs-Seite am Rechner (vom Nutzer am 16.11.2026 auf dem iPad:
    „Hier ist nichts zentriert"): Die Zahl steht mittig neben den zwei
    Hinweiszeilen, ohne gewählten Club ist die leere Box so hoch wie die
    erste Kartenreihe und „Dein Club fehlt?" steht genau neben der zweiten,
    dazwischen eine feine Linie. Eine gewählte Club-Box behält ihre Höhe."""
    print("\nClubs am Rechner: Ausrichtung (clubs.html)")
    seite, probleme = seite_oeffnen(ctx, basis + "/clubs.html", warten=".club-karte")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % ("; ".join(probleme[:3]) or "keine"))
    for breite, hoehe in ((1366, 1024), (1024, 768), (1920, 1080)):
        seite.set_viewport_size({"width": breite, "height": hoehe})
        seite.wait_for_timeout(300)
        m = seite.evaluate("""() => {
            const r = (e) => e.getBoundingClientRect();
            const zahl = r(document.getElementById('result-count'));
            const hinweis = r(document.getElementById('club-hinweis'));
            const reihen = [];
            for (const li of document.getElementById('club-liste').children) {
              const b = r(li);
              if (reihen.length && Math.abs(b.top - reihen[reihen.length - 1].oben) < 2) continue;
              reihen.push({ oben: b.top, hoehe: b.height });
              if (reihen.length === 2) break;
            }
            const panel = r(document.querySelector('#club-box .detail-panel.club-box-leer'));
            const fehlt = r(document.querySelector('.club-fehlt-seite'));
            const linie = getComputedStyle(document.querySelector('.club-main > section'), '::after');
            return { zahl: (zahl.top + zahl.bottom) / 2, hinweis: (hinweis.top + hinweis.bottom) / 2,
                     reihen, panel: [panel.top, panel.height], fehlt: [fehlt.top, fehlt.height],
                     linie: linie.content !== 'none' && linie.width === '1px' };
        }""")
        eins, zwei = m["reihen"]
        pruefe(abs(m["zahl"] - m["hinweis"]) <= 2,
               "%d px: die Zahl steht mittig neben den Hinweiszeilen (%.0f / %.0f)" % (breite, m["zahl"], m["hinweis"]))
        pruefe(abs(m["panel"][0] - eins["oben"]) <= 1 and abs(m["panel"][1] - eins["hoehe"]) <= 1,
               "%d px: die leere Box steht genau neben der ersten Kartenreihe (%s / %s)" % (breite, m["panel"], eins))
        pruefe(abs(m["fehlt"][0] - zwei["oben"]) <= 1 and abs(m["fehlt"][1] - zwei["hoehe"]) <= 1,
               "%d px: „Dein Club fehlt?“ steht genau neben der zweiten Reihe (%s / %s)" % (breite, m["fehlt"], zwei))
        pruefe(m["linie"], "%d px: feine Linie zwischen Liste und rechter Spalte" % breite)
    seite.locator(".club-karte").first.click()
    seite.wait_for_selector(".club-seite-box .detail-panel h2", timeout=5000)
    seite.wait_for_timeout(200)
    frei = seite.evaluate("() => document.querySelector('.club-seite-box .detail-panel').style.minHeight === ''"
                          " && document.querySelector('.club-fehlt-seite').style.minHeight === ''")
    pruefe(frei, "eine gewählte Club-Box behält ihre eigene Höhe")
    seite.close()


def pruefe_clubs_neu(ctx, basis):
    """Launch der Clubs (04.11.2026): Menüpunkt „Clubs“ mit Schildchen
    „new“ auf jeder Seite mit Menü, hinter Events; das Schildchen bleibt
    nach dem Sprachwechsel stehen, und auf 360 px (Android) steht das Menü
    weiter in der Zeile der Marke."""
    print("\nClubs – new")
    for haupt in ("index.html", "events.html", "karte.html", "clubs.html", "blog.html"):
        seite, _ = seite_oeffnen(ctx, basis + "/" + haupt)
        if haupt == "clubs.html":
            seite.wait_for_timeout(300)
        seite.click('.lang-btn[data-lang="en"]')
        seite.click('.lang-btn[data-lang="de"]')
        menue = seite.evaluate("""() => {
            const a = document.querySelector('.site-nav a[href^="clubs.html"]');
            const reihe = Array.from(document.querySelectorAll('.site-nav .nav-link')).map(x => x.firstChild.textContent.trim());
            return { da: !!a, schild: a ? (a.querySelector('.nav-neu-text') || {}).textContent || '' : '', reihe }; }""")
        pruefe(menue["da"] and menue["schild"].lower() == "new" and menue["reihe"][:2] == ["Events", "Clubs"],
               "%s: Menüpunkt Clubs mit „new“ hinter Events, auch nach DE/EN (%s)" % (haupt, menue["reihe"]))
        if haupt == "clubs.html":
            seite.set_viewport_size({"width": 360, "height": 800})
            seite.wait_for_timeout(200)
            zeile = seite.evaluate("""() => {
                const m = document.querySelector('.brand').getBoundingClientRect();
                const n = document.querySelector('.site-nav').getBoundingClientRect();
                return { marke: Math.round(m.top + m.height / 2), menue: Math.round(n.top + n.height / 2) }; }""")
            pruefe(abs(zeile["marke"] - zeile["menue"]) <= 6,
                   "360 px: das Menü steht in der Zeile der Marke (Mitte %d / %d px)" % (zeile["marke"], zeile["menue"]))
        seite.close()

def pruefe_statistik(ctx, basis):
    """Besucherstatistik (13.10.2026): admin.html lädt und bleibt ohne
    Anmeldung verschlossen, stats.js sendet auf 127.0.0.1 nichts, und der
    Schalter in der Datenschutzerklärung schaltet die Zählung je Gerät
    ab und wieder an (derselbe localStorage-Eintrag, den stats.js liest).
    """
    print("\nStatistik-Seite und stats.js")
    seite, probleme = seite_oeffnen(ctx, basis + "/admin.html", ".top-bar")
    seite.wait_for_timeout(1500)
    pruefe(not probleme, "admin.html lädt ohne Fehler (%s)"
           % (probleme[0] if probleme else "keine"))
    stand = seite.evaluate("""() => ({
        titel: document.getElementById('stat-title').textContent.trim(),
        gate: (document.getElementById('stat-gate').textContent || '').trim(),
        verborgen: document.getElementById('stat-content').hidden,
        theme: !!document.querySelector('.theme-btn'),
        stumm: !!(window.EnduranceStats && window.EnduranceStats.aktiv() === false),
        ueberlauf: document.documentElement.scrollWidth - innerWidth })""")
    pruefe(stand["titel"] == "Statistik", "Kopf heißt Statistik (%s)" % stand["titel"])
    pruefe(stand["verborgen"], "ohne Anmeldung bleibt der Inhalt verborgen")
    pruefe(any(w in stand["gate"] for w in ("Betreiber", "Anmeldung", "eingerichtet")),
           "Zugangshinweis steht (%s)" % stand["gate"][:60])
    pruefe(stand["theme"], "Hell/Dunkel-Knopf in der Kopfzeile")
    pruefe(stand["stumm"], "stats.js sendet auf 127.0.0.1 nichts (aktiv() == false)")
    pruefe(stand["ueberlauf"] <= 0, "kein waagerechter Überlauf (%+d px)" % stand["ueberlauf"])
    seite.click('.lang-btn[data-lang="en"]')
    seite.wait_for_timeout(200)
    en = seite.evaluate("() => document.getElementById('stat-title').textContent.trim()")
    pruefe(en == "Statistics", "EN schaltet um (%s)" % en)
    seite.click('.lang-btn[data-lang="de"]')
    seite.close()

    seite, probleme = seite_oeffnen(ctx, basis + "/datenschutz.html", ".karte")
    seite.wait_for_timeout(500)
    vorher = seite.evaluate("() => document.getElementById('stats-schalter').textContent")
    seite.click('#stats-schalter')
    seite.wait_for_timeout(200)
    nachher = seite.evaluate("""() => ({
        text: document.getElementById('stats-schalter').textContent,
        wert: localStorage.getItem('endurance-stats'),
        aus: !!(window.EnduranceStats && window.EnduranceStats.istAus()) })""")
    pruefe(nachher["wert"] == "aus" and nachher["aus"] and nachher["text"] != vorher,
           "Datenschutz: der Schalter schaltet die Statistik ab (%s)" % nachher["wert"])
    seite.click('#stats-schalter')
    seite.wait_for_timeout(200)
    wieder = seite.evaluate("() => localStorage.getItem('endurance-stats')")
    pruefe(wieder is None, "… und wieder an")
    seite.close()


# Firebase-Attrappe für das Dashboard: statt der SDKs ein Skript, das
# `firebase.firestore()` mit erfundenen Tagesdokumenten beantwortet und die
# Anmeldung über EE_AUTH_QUEUE mit einem Admin-Konto durchwinkt. So lässt
# sich die ganze Zeichenlogik von admin.html prüfen (Monate, Wochentag,
# Zielgruppe, Bericht je Veranstaltung, Werbeplätze, Abo-Kennzahl), ohne
# Netz und ohne Konto - mit echtem Firestore ginge das in der CI nicht.
# Die Felder sind die aus functions/stats_aggregate.js (aggregiere) und
# aggregateStats (abos_aktiv) - ändert sich dort ein Name, hier nachziehen.
FIREBASE_ATTRAPPE = r"""
(function () {
  const heute = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  const EVENTS = ['Berlin Marathon', 'Ötztaler Radmarathon', 'Bodensee Openwater'];
  const SPORT = ['Laufen', 'Fahrrad', 'Schwimmen'];
  const REGION = ['DE', 'AT', 'CH'];
  const TAGE = 45;
  const stats_daily = {};
  for (let i = TAGE - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate() - i));
    const tag = iso(d);
    // Wochenmuster plus Trend - sonst wären zwei Monate über gleich viele
    // Tage exakt gleich, und kein Vergleich zeigte einen Text.
    const n = 20 + (i % 7) * 3 + Math.floor((TAGE - 1 - i) / 4);
    const stunden = new Array(24).fill(0); stunden[9] = n - 5; stunden[18] = 5;
    const ev = EVENTS.map((k, j) => ({ k, n: 6 - 2 * j + (i % 2) }));
    stats_daily[tag] = {
      d: tag, pv: n, besucher: Math.round(n * 0.6), besuche: Math.round(n * 0.7), absprung: Math.round(n * 0.3),
      dauer_sek: 900, dauer_n: 10, stunden,
      seiten: [{ k: 'index', n: 10 }, { k: 'events', n: n - 10 }],
      einstieg: [{ k: 'index', n: 10 }], ausstieg: [{ k: 'events', n: 10 }],
      referrer: [{ k: '(direkt)', n: 8 }, { k: 'google.com', n: 4 }],
      quellen: [], medien: [], kampagnen: [],
      laender: REGION.map((k, j) => ({ k, n: 8 - 2 * j })), sprachen: [{ k: 'de-DE', n: n }],
      seitensprache: [{ k: 'de', n: n }], schema: [{ k: 'dark', n: n }],
      geraete: [{ k: 'handy', n: 12 }, { k: 'rechner', n: 8 }], browser: [{ k: 'Safari', n: n }], systeme: [{ k: 'iOS', n: n }],
      aktionen: [{ k: 'detail', n: 12 }, { k: 'veranstalter', n: 4 }, { k: 'anzeige_sicht', n: 9 }, { k: 'anzeige_klick', n: 1 }],
      events: ev, veranstalter: ev.map(x => ({ k: x.k, n: Math.ceil(x.n / 3) })),
      events_kalender: [{ k: EVENTS[0], n: 2 }], events_teilen: [{ k: EVENTS[1], n: 1 }],
      sport_events: SPORT.map((k, j) => ({ k, n: 6 - 2 * j })),
      sport_veranstalter: [{ k: 'Laufen', n: 2 }],
      sport_region: [{ k: 'Laufen|DE', n: 4 }, { k: 'Laufen|AT', n: 2 }, { k: 'Fahrrad|CH', n: 3 }, { k: 'Schwimmen|??', n: 1 }],
      anzeige_sicht: [{ k: 'liste-oben', n: 9 }], anzeige_klick: [{ k: 'liste-oben', n: 1 }],
      kalender: [{ k: 'ics', n: 2 }], teilen: [{ k: 'dialog', n: 1 }], abo: [], melden: [], suche: [{ k: 'marathon', n: 3 }], filter: [],
      abos_aktiv: 10 + (TAGE - 1 - i), abos_rhythmus: [{ k: 'sofort', n: 10 }],
      // Instagram (14.10.2026): je Tag (i % 3) Besuche aus Instagram.
      kanaele: [{ k: 'direkt', n: 8 }, { k: 'suche', n: 4 }, { k: 'instagram', n: i % 3 }],
      instagram: { besucher: i % 3, besuche: i % 3, pv: 2 * (i % 3), absprung: 0, dauer_sek: 60 * (i % 3), dauer_n: i % 3 },
      instagram_medien: [{ k: 'bio', n: i % 3 }], instagram_kampagnen: [], instagram_einstieg: [{ k: 'index', n: i % 3 }],
      instagram_aktionen: [{ k: 'detail', n: i % 3 }],
      aktualisiert: { toMillis: () => Date.now() }
    };
  }
  // Instagram-Besuche der letzten 30 Tage (i = 0 … 29), wie oben je Tag i % 3.
  let ig30 = 0; for (let i = 0; i < 30; i++) ig30 += i % 3;
  window.__ATTRAPPE = { abosHeute: 10 + (TAGE - 1), topEvent: EVENTS[0], zweitesEvent: EVENTS[1], tage: TAGE, ig30 };
  const DOCS = { stats_daily, admins: { 'test-admin': { name: 'Test' } }, config: { wartung: { aktiv: false, text_de: 'Pause', text_en: 'Pause' } },
                 insta_freigaben: {} };
  const snap = (id, data) => ({ id, exists: data !== undefined, data: () => data });
  function sammlung(name) {
    return {
      filters: [],
      // set/delete schreiben wirklich (die Freigabe-Karte liest danach
      // zurück), update bleibt ein No-op.
      doc: (id) => ({ get: async () => snap(id, (DOCS[name] || {})[id]),
                      set: async (d) => { (DOCS[name] = DOCS[name] || {})[id] = d; },
                      update: async () => {},
                      delete: async () => { if (DOCS[name]) delete DOCS[name][id]; } }),
      where: function (feld, op, wert) { const q = Object.assign({}, this); q.filters = this.filters.concat([[feld, op, wert]]); return q; },
      get: async function () {
        const ids = Object.keys(DOCS[name] || {}).sort().filter(id => this.filters.every(([f, op, w]) =>
          f !== '__id__' ? true : op === '>=' ? id >= w : op === '<=' ? id <= w : true));
        const docs = ids.map(id => snap(id, DOCS[name][id]));
        return { empty: !docs.length, size: docs.length, docs, forEach: (fn) => docs.forEach(fn) };
      },
      add: async () => ({ id: 'neu' })
    };
  }
  const firestore = () => ({ collection: sammlung });
  firestore.FieldPath = { documentId: () => '__id__' };
  firestore.FieldValue = { serverTimestamp: () => new Date() };
  window.firebase = { firestore, initializeApp: () => ({}), apps: [], auth: () => ({}) };
  window.FIREBASE_CONFIGURED = true;
  window.EndauranceAuth = { getUser: () => ({ uid: 'test-admin' }), openModal: () => {}, onAuthChange: () => {} };
  document.addEventListener('DOMContentLoaded', () => {
    (window.EE_AUTH_QUEUE || []).forEach((fn) => fn({ uid: 'test-admin' }));
  });
})();
"""


def pruefe_statistik_dashboard(ctx, basis):
    """Das Dashboard mit erfundenen Tagesdokumenten (14.10.2026): die sechs
    Punkte für Werbekunden - Monatsansicht, Abo-Kennzahl, Wochentag,
    Zielgruppe nach Sportart und Region, Bericht je Veranstaltung,
    Werbeplätze - und dass alles in DE und EN zeichnet.
    """
    import json
    print("\nStatistik-Dashboard mit Firebase-Attrappe")
    # Eigener Kontext: Die Umleitungen der SDKs dürfen die anderen
    # Prüfungen (Abo-Dialog, Anmeldung) nicht treffen.
    kontext = ctx.browser.new_context(viewport={"width": 390, "height": 844},
                                      is_mobile=True, has_touch=True)
    try:
        def ersetze(route):
            url = route.request.url
            if url.endswith("firebase-app-compat.js"):
                route.fulfill(body=FIREBASE_ATTRAPPE, content_type="application/javascript")
            else:
                route.fulfill(body="/* Attrappe */", content_type="application/javascript")
        kontext.route("**/vendor/firebase-*/*.js", ersetze)
        kontext.route("**/firebase-config.js", ersetze)
        kontext.route("**/auth.js", ersetze)
        seite, probleme = seite_oeffnen(kontext, basis + "/admin.html", ".top-bar")
        seite.wait_for_selector("#stat-content:not([hidden])", timeout=15000)
        seite.wait_for_timeout(600)
        pruefe(not probleme, "admin.html zeichnet mit Daten ohne Fehler (%s)"
               % (probleme[0] if probleme else "keine"))
        stand = seite.evaluate("""() => {
            const kpis = Array.from(document.querySelectorAll('#stat-kpis .kpi'));
            const abo = kpis.find(k => k.querySelector('.label').textContent.includes('Abo'));
            const tabelle = document.getElementById('tabelle-monate');
            const matrix = document.querySelector('section[data-liste="sport_region"] table');
            const werbung = document.querySelector('section[data-liste="anzeige"] table');
            return {
              kpis: kpis.length,
              abo: abo ? abo.querySelector('.value').textContent.trim() : null,
              aboHint: abo ? abo.querySelector('.hint').textContent : '',
              monateZeilen: tabelle ? tabelle.querySelectorAll('tbody tr').length : -1,
              monateBalken: document.querySelectorAll('#chart-monate .balken-2').length,
              wochentagBalken: document.querySelectorAll('#chart-wochentage .balken').length,
              wochentagAchse: Array.from(document.querySelectorAll('#chart-wochentage .axis text')).map(t => t.textContent).slice(-7).join(' '),
              matrix: matrix ? matrix.textContent : '',
              berichtName: (document.querySelector('#bericht-card .bericht-name') || {}).textContent || '',
              berichtKpis: document.querySelectorAll('#bericht-card .bericht-kpis .kpi').length,
              werbung: werbung ? werbung.textContent : '',
              igKpis: document.querySelectorAll('#ig-kpis .kpi').length,
              igBesuche: (() => { const k = Array.from(document.querySelectorAll('#ig-kpis .kpi')).find(x => x.querySelector('.label').textContent === 'Besuche über Instagram'); return k ? k.querySelector('.value').textContent.trim() : null; })(),
              igBalken: document.querySelectorAll('#chart-ig .balken').length,
              igLink: (document.getElementById('ig-hinweis') || {}).textContent || '',
              kanaele: (document.querySelector('section[data-liste="kanaele"]') || {}).textContent || '',
              igMedien: (document.querySelector('section[data-liste="instagram_medien"]') || {}).textContent || '',
              zielgruppeVorSeiten: (() => { const t = Array.from(document.querySelectorAll('.stat-section-title')).map(x => x.textContent); return t.indexOf('Zielgruppe') >= 0 && t.indexOf('Zielgruppe') < t.indexOf('Seiten'); })(),
              bereiche: Array.from(document.querySelectorAll('#stat-content > .stat-bereich')).map(h => h.textContent + (h.previousElementSibling && h.previousElementSibling.matches('hr.stat-trenner') ? '|' : '')),
              igListenImIgBereich: !!document.querySelector('#stat-listen-ig section[data-liste="instagram_medien"]') && !document.querySelector('#stat-listen section[data-liste="instagram_medien"]'),
              erwartet: window.__ATTRAPPE,
              ueberlauf: document.documentElement.scrollWidth - innerWidth };
        }""")
        e = stand["erwartet"]
        pruefe(stand["kpis"] == 7, "sieben Kennzahlen, mit den E-Mail-Abos (%d)" % stand["kpis"])
        pruefe(stand["igKpis"] == 6 and stand["igBesuche"] == str(e["ig30"]),
               "Instagram-Karte: sechs Kennzahlen, Besuche der 30 Tage summiert (%s, erwartet %d)" % (stand["igBesuche"], e["ig30"]))
        pruefe(stand["igBalken"] > 0 and "utm_source=instagram" in stand["igLink"],
               "Instagram-Karte: Balken je Tag und der Link für die Bio (%d Balken)" % stand["igBalken"])
        pruefe("Instagram" in stand["kanaele"] and "Suchmaschinen" in stand["kanaele"] and "Link in der Bio" in stand["igMedien"],
               "Kanäle und Instagram-Links beschriftet")
        pruefe(stand["abo"] == str(e["abosHeute"]) and "Stand" in stand["aboHint"],
               "Abo-Kennzahl ist der jüngste Tagesstand (%s, %s)" % (stand["abo"], stand["aboHint"]))
        pruefe(stand["monateZeilen"] >= 2 and stand["monateBalken"] >= 2,
               "Monatstabelle und -balken (%d Zeilen, %d Balken)" % (stand["monateZeilen"], stand["monateBalken"]))
        pruefe(stand["wochentagBalken"] == 7 and stand["wochentagAchse"].startswith("Mo"),
               "Wochentag-Diagramm: sieben Balken, Montag zuerst (%s)" % stand["wochentagAchse"])
        pruefe("Laufen" in stand["matrix"] and "Deutschland" in stand["matrix"] and "Unbekannt" in stand["matrix"],
               "Zielgruppe: Sportart je Region als Kreuztabelle")
        pruefe(stand["bereiche"] == ["Was ansteht", "Dashboard|", "Graphen|", "Auswertungen|", "Instagram|", "Wartung|"],
               "sechs Bereiche: „Was ansteht“ zuerst, dann die fünf in der Reihenfolge des Nutzers, je mit Linie (%s)" % stand["bereiche"])
        pruefe(stand["igListenImIgBereich"], "Instagram-Auswertungen stehen im Bereich Instagram")
        pruefe(stand["zielgruppeVorSeiten"], "Zielgruppe steht vor den Seiten-Listen")
        pruefe(stand["berichtName"] == e["topEvent"] and stand["berichtKpis"] == 5,
               "Bericht je Veranstaltung zeigt das meistgeöffnete Event (%s)" % stand["berichtName"])
        pruefe("liste-oben" in stand["werbung"] and "%" in stand["werbung"],
               "Werbeplätze: Einblendungen, Klicks und Klickrate")
        pruefe(stand["ueberlauf"] <= 0, "kein waagerechter Überlauf (%+d px)" % stand["ueberlauf"])
        # Was ansteht (12.11.2026, seit dem 22.11.2026 nur heute und morgen –
        # vom Nutzer: „Der ist am Anfang so groß und unübersichtlich“, und
        # „Das laufend und danach kann man wegmachen“): zwei Tage aus
        # wochenplan.json, genau deren Termine, keine Listen darunter;
        # Antippen zeigt die Einzelheiten unter dem Tag.
        seite.wait_for_selector("#plan-card .plan-tag", state="attached", timeout=10000)
        plan = seite.evaluate("""async () => {
            const d = new Date();
            const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
            const heute = iso(d), morgen = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
            const wp = await (await fetch('wochenplan.json', { cache: 'no-store' })).json();
            const tage = Array.from(document.querySelectorAll('#plan-card .plan-tag'));
            const card = document.querySelector('#plan-card');
            return { tage: tage.map(t => t.dataset.tag), heute, morgen,
                     erstesHeute: tage[0] && tage[0].classList.contains('heute'),
                     termine: card.querySelectorAll('.plan-termin').length,
                     erwartet: wp.termine.filter(x => x.datum === heute || x.datum === morgen).length,
                     unten: card.querySelectorAll('.plan-unten, .plan-unten li').length,
                     legende: card.querySelectorAll('.plan-legende span').length,
                     artenImBild: new Set(wp.termine.filter(x => x.datum === heute || x.datum === morgen).map(x => x.art)).size,
                     ueberlauf: document.documentElement.scrollWidth - innerWidth }; }""")
        pruefe(plan["tage"] == [plan["heute"], plan["morgen"]] and plan["erstesHeute"]
               and plan["termine"] == plan["erwartet"],
               "Was ansteht: heute und morgen, genau deren Termine aus wochenplan.json (%s)" % plan)
        pruefe(plan["unten"] == 0, "Was ansteht: keine Listen „Laufend“/„Danach“ unter dem Kalender")
        pruefe(plan["legende"] == plan["artenImBild"],
               "Was ansteht: die Legende nennt genau die Arten von heute und morgen (%d/%d)" % (plan["legende"], plan["artenImBild"]))
        # Heute und morgen können leer sein (seit 25.12.2026 sind Freitag und
        # Samstag ohne Instagram-Beitrag) – dann gibt es nichts anzutippen.
        if plan["termine"] > 0:
            seite.click("#plan-card .plan-termin")
            seite.wait_for_selector("#plan-detail:not([hidden])", timeout=5000)
            detail = seite.evaluate("""() => { const d = document.getElementById('plan-detail');
                return { text: d.textContent.length, unterTag: d.previousElementSibling && d.previousElementSibling.classList.contains('plan-tag'),
                         ueberlauf: document.documentElement.scrollWidth - innerWidth }; }""")
            pruefe(detail["text"] > 20 and detail["unterTag"] and detail["ueberlauf"] <= 0 and plan["ueberlauf"] <= 0,
                   "Was ansteht: Antippen öffnet die Einzelheiten direkt unter dem Tag, kein Überlauf auf 390 px (%s)" % detail)
            # Am Rechner/iPad quer: die zwei Tage nebeneinander, die Einzelheiten
            # unter dem ganzen Kalender.
            seite.set_viewport_size({"width": 1180, "height": 820})
            seite.click("#plan-card .plan-termin")   # schließt
            seite.click("#plan-card .plan-termin")   # öffnet neu, jetzt breit
            breit = seite.evaluate("""() => { const t = Array.from(document.querySelectorAll('#plan-card .plan-tag'));
                const d = document.getElementById('plan-detail');
                return { reihe: new Set(t.map(x => Math.round(x.getBoundingClientRect().top))).size,
                         hoehe: Math.round(document.querySelector('#plan-card').getBoundingClientRect().height),
                         unterWoche: !d.hidden && d.previousElementSibling.classList.contains('plan-woche'),
                         ueberlauf: document.documentElement.scrollWidth - innerWidth }; }""")
            pruefe(breit["reihe"] == 1 and breit["unterWoche"] and breit["ueberlauf"] <= 0,
                   "Was ansteht auf 1180 px: beide Tage in einer Reihe, Einzelheiten darunter (%s)" % breit)
        seite.set_viewport_size({"width": 390, "height": 844})

        # Die Tagestabelle aufgeklappt (10.11.2026, vom Nutzer auf dem iPhone
        # gemeldet: „steht über" – 469 px Tabelle in der 358-px-Karte, die
        # Seite wurde breiter). Zugeklappt sah der Test das nie.
        tab = seite.evaluate("""() => {
            const t = document.getElementById('tabelle-verlauf');
            t.closest('details').open = true;
            const w = t.parentElement, kurz = t.querySelector('tbody td .nur-schmal');
            return { seite: document.documentElement.scrollWidth - innerWidth,
                     innen: w.scrollWidth - w.clientWidth,
                     kurz: kurz ? kurz.textContent : '' }; }""")
        pruefe(tab["seite"] <= 0 and tab["innen"] <= 1 and not re.search(r"\d{4}$", tab["kurz"]),
               "Tagestabelle aufgeklappt passt auf 390 px, Datum ohne Jahr (%+d/%+d px, %s)"
               % (tab["seite"], tab["innen"], tab["kurz"]))
        seite.evaluate("document.getElementById('tabelle-verlauf').closest('details').open = false")

        # Instagram-Freigabe (14.10.2026): Zeilen aus plan.json, ein Klick
        # schreibt das Dokument (die Attrappe speichert), Status wechselt;
        # Sperren und Zurücknehmen ebenso.
        seite.wait_for_selector("#insta-freigabe-card .frei-zeile", state="attached", timeout=10000)
        # Zugeklappt zum Start (16.10.2026), eine Zeile mit den Zahlen.
        zu = seite.evaluate("""() => { const d = document.querySelector('#insta-freigabe-card .frei-ausklapp');
            return { offen: d.open, zahlen: (d.querySelector('.frei-zahlen') || {}).textContent || '' }; }""")
        pruefe(not zu["offen"] and "freigegeben" in zu["zahlen"] and "offen" in zu["zahlen"],
               "Freigabe-Karte zugeklappt, Zahlen im Kopf (%s)" % zu["zahlen"])
        seite.click("#insta-freigabe-card .frei-ausklapp > summary")
        seite.wait_for_selector("#insta-freigabe-card .frei-zeile", state="visible", timeout=5000)
        frei = seite.evaluate("""() => {
            const z = document.querySelectorAll('#insta-freigabe-card .frei-zeile');
            const erste = z[0];
            return { zeilen: z.length,
                     status: erste.querySelector('.frei-status').textContent,
                     knoepfe: Array.from(erste.querySelectorAll('button')).map(b => b.textContent),
                     caption: (erste.querySelector('pre') || {}).textContent || '',
                     link: !!document.querySelector('#insta-freigabe-card a[href*="actions/workflows/instagram.yml"]') }; }""")
        # Die Karte zeigt jeden künftigen Beitrag aus plan.json – nicht
        # „mindestens 7“: Seit dem 27.10.2026 hat der Plan Pausentage
        # (Di/Do, vor dem Start am 04.11.2026 gar keine), die Zahl hängt
        # also am Datum. Verglichen wird mit der Datei selbst.
        with open(os.path.join(WURZEL, "marketing", "instagram", "plan.json"), encoding="utf-8") as f:
            heute_iso = datetime.date.today().isoformat()
            erwartet = sum(1 for b in json.load(f).get("beitraege", []) if b.get("datum", "") >= heute_iso)
        pruefe(erwartet >= 1 and frei["zeilen"] == erwartet and frei["status"] == "offen"
               and frei["knoepfe"] == ["Freigeben", "View", "Sperren"],
               "Freigabe-Karte: %d von %d Tagen aus plan.json, erste Zeile offen mit Freigeben/View/Sperren (%s)"
               % (frei["zeilen"], erwartet, frei["knoepfe"]))
        pruefe(len(frei["caption"]) > 40 and frei["link"], "… Caption aufklappbar, Link zu den Videos in GitHub Actions")
        seite.click("#insta-freigabe-card .frei-zeile:first-child button[data-frei]")
        seite.wait_for_function("() => document.querySelector('#insta-freigabe-card .frei-zeile').classList.contains('ist-frei')", timeout=5000)
        nach = seite.evaluate("""() => { const e = document.querySelector('#insta-freigabe-card .frei-zeile');
            return { status: e.querySelector('.frei-status').textContent, knoepfe: Array.from(e.querySelectorAll('button')).map(b => b.textContent) }; }""")
        pruefe(nach["status"] == "freigegeben" and nach["knoepfe"] == ["View", "Sperren", "Zurücknehmen"],
               "ein Klick gibt frei: Status 'freigegeben', Knöpfe Sperren/Zurücknehmen (%s)" % nach["knoepfe"])
        seite.click("#insta-freigabe-card .frei-zeile:first-child button[data-sperren]")
        seite.wait_for_function("() => document.querySelector('#insta-freigabe-card .frei-zeile').classList.contains('ist-gesperrt')", timeout=5000)
        seite.click("#insta-freigabe-card .frei-zeile:first-child button[data-zurueck]")
        seite.wait_for_function("() => document.querySelector('#insta-freigabe-card .frei-zeile').classList.contains('ist-offen')", timeout=5000)
        pruefe(True, "Sperren und Zurücknehmen wechseln den Status zurück auf offen")
        # „View": Fenster mit Video; ohne Vorschau im Speicher (hier 404)
        # erst die Kennung, dann „aktuell", dann der Hinweis. Escape schließt.
        abrufe = []
        def vorschau_404(route):
            abrufe.append(route.request.url)
            route.fulfill(status=404, body="")
        seite.route("https://storage.googleapis.com/**", vorschau_404)
        seite.click("#insta-freigabe-card .frei-zeile:first-child button[data-view]")
        seite.wait_for_selector("#reel-overlay .reel-hinweis:not([hidden])", timeout=8000)
        reel = seite.evaluate("""() => ({ hinweis: document.querySelector('#reel-overlay .reel-hinweis').textContent,
            fokus: document.activeElement && document.activeElement.classList.contains('reel-zu'),
            laden: document.querySelector('#reel-overlay .reel-laden').hidden ? '' : document.querySelector('#reel-overlay .reel-laden').getAttribute('href'),
            zeile: (document.querySelector('#insta-freigabe-card .frei-zeile:first-child a.frei-download') || {}).href || '',
            caption: (document.querySelector('#reel-overlay .reel-caption') || {}).textContent })""")
        mp4 = [u for u in abrufe if u.endswith(".mp4")]
        pruefe("Morgenlauf" in reel["hinweis"] and any("-aktuell.mp4" in u for u in mp4)
               and any("/vorschau/" in u and "-aktuell" not in u for u in mp4) and reel["fokus"],
               "View öffnet das Reel-Fenster: Kennung, dann aktuell, dann Hinweis (%d Abrufe)" % len(mp4))
        pruefe(reel["laden"].endswith("-aktuell.mp4") and reel["zeile"].endswith("-aktuell.mp4")
               and reel["caption"] == "Caption kopieren",
               "Posten von Hand: „Download“ in der Zeile, „Video herunterladen“ im Fenster sofort sichtbar "
               "(auch ohne geladenes Video), „Caption kopieren“")
        seite.keyboard.press("Escape")
        seite.wait_for_timeout(100)
        pruefe(seite.evaluate("() => document.getElementById('reel-overlay').hidden"), "Escape schließt das Reel-Fenster")
        seite.unroute("https://storage.googleapis.com/**")

        # Bericht: eine andere Veranstaltung wählen
        seite.fill("#bericht-suche", e["zweitesEvent"])
        seite.dispatch_event("#bericht-suche", "change")
        seite.wait_for_timeout(200)
        name = seite.evaluate("() => document.querySelector('#bericht-card .bericht-name').textContent")
        pruefe(name == e["zweitesEvent"], "Bericht wechselt die Veranstaltung (%s)" % name)
        seite.fill("#bericht-suche", "Gibt es nicht")
        seite.dispatch_event("#bericht-suche", "change")
        seite.wait_for_timeout(200)
        leer = seite.evaluate("() => (document.querySelector('#bericht-card .leer') || {}).textContent || ''")
        pruefe("keine Zahlen" in leer, "Bericht sagt, wenn es keine Zahlen gibt")

        # Monatsansicht: fester Monat mit ‹ ›, Vergleich mit dem Vormonat
        seite.click('button[data-z="monat"]')
        seite.wait_for_timeout(500)
        monat = seite.evaluate("""() => ({
            text: (document.querySelector('.stat-monat b') || {}).textContent || '',
            vor: !!document.querySelector('.stat-monat button[data-m="1"]:disabled'),
            delta: Array.from(document.querySelectorAll('#stat-kpis .delta')).map(d => d.textContent).join(' ') })""")
        pruefe(str(datetime.date.today().year) in monat["text"] and monat["vor"],
               "Monatsansicht zeigt den laufenden Monat, Folgemonat gesperrt (%s)" % monat["text"])
        pruefe("Vormonat" in monat["delta"], "Vergleich gegen den Vormonat")
        seite.click('.stat-monat button[data-m="-1"]')
        seite.wait_for_timeout(500)
        zurueck = seite.evaluate("""() => ({
            text: document.querySelector('.stat-monat b').textContent,
            vor: !!document.querySelector('.stat-monat button[data-m="1"]:disabled'),
            pv: document.querySelectorAll('#stat-kpis .kpi')[2].querySelector('.value').textContent })""")
        pruefe(zurueck["text"] != monat["text"] and not zurueck["vor"],
               "‹ wechselt zum Vormonat, › wieder frei (%s)" % zurueck["text"])
        seite.click('button[data-z="alles"]')
        seite.wait_for_timeout(500)
        alles = seite.evaluate("() => document.querySelector('#tabelle-verlauf tbody').querySelectorAll('tr').length")
        pruefe(alles == e["tage"], "„Alles“ lädt alle Tage (%d)" % alles)
        seite.click('button[data-z="30"]')
        seite.wait_for_timeout(300)

        # Englisch
        seite.click('.lang-btn[data-lang="en"]')
        seite.wait_for_timeout(300)
        en = seite.evaluate("""() => ({
            monate: document.getElementById('h-monate').textContent,
            matrix: document.querySelector('section[data-liste="sport_region"] table').textContent,
            abo: Array.from(document.querySelectorAll('#stat-kpis .label')).map(l => l.textContent).join(' '),
            ig: Array.from(document.querySelectorAll('#ig-kpis .label')).map(l => l.textContent).join(' ') })""")
        pruefe("Visits via Instagram" in en["ig"], "EN: Instagram-Karte übersetzt")
        pruefe(en["monate"] == "Months" and "Running" in en["matrix"] and "Germany" in en["matrix"]
               and "subscriptions" in en["abo"], "EN: Monate, Sportarten, Regionen und Abo-Kachel übersetzt")
        pruefe(not probleme, "keine Skriptfehler beim Umschalten (%s)"
               % (probleme[0] if probleme else "keine"))
        pruefe("not counted" in seite.evaluate("() => document.getElementById('geraet-btn').textContent"), "EN: Knopf „Dieses Gerät“ übersetzt")

        # Eigene Besuche (25.11.2026, vom Nutzer: „meine Besuche von meinem
        # iPad und meinem Handy ausschließen“): Die Anmeldung schließt diesen
        # Browser aus (localStorage endurance-stats = 'aus', derselbe Eintrag
        # wie der Schalter in der Datenschutzerklärung), der Knopf schaltet
        # um, und ein bewusstes „an“ überschreibt die nächste Anmeldung nicht.
        seite.click('.lang-btn[data-lang="de"]')
        geraet = seite.evaluate("""() => ({ wert: localStorage.getItem('endurance-stats'),
            text: document.getElementById('geraet-btn').textContent,
            gedrueckt: document.getElementById('geraet-btn').getAttribute('aria-pressed') })""")
        pruefe(geraet["wert"] == "aus" and "nicht mit" in geraet["text"] and geraet["gedrueckt"] == "true",
               "die Anmeldung nimmt dieses Gerät aus der Statistik (%s, „%s“)" % (geraet["wert"], geraet["text"]))
        seite.click("#geraet-btn")
        an = seite.evaluate("() => [localStorage.getItem('endurance-stats'), document.getElementById('geraet-btn').textContent]")
        pruefe(an[0] == "an" and "zählt mit" in an[1], "der Knopf zählt das Gerät wieder mit (%s, „%s“)" % tuple(an))
        seite.reload()
        seite.wait_for_selector("#stat-content:not([hidden])", timeout=15000)
        seite.wait_for_timeout(300)
        nach = seite.evaluate("() => localStorage.getItem('endurance-stats')")
        pruefe(nach == "an", "ein bewusstes Einschalten bleibt nach dem nächsten Anmelden (%s)" % nach)
        seite.click("#geraet-btn")
        pruefe(seite.evaluate("() => localStorage.getItem('endurance-stats')") == "aus",
               "und lässt sich wieder ausschließen")
        seite.close()
    finally:
        kontext.close()


def pruefe_teilen(ctx, basis):
    """Ein einzelnes Event teilen: Knopf, Teilen-Dialog, geteilter Link.

    Geteilt wird ein Link auf genau dieses Event (`?event=<slug>`) plus
    die Angaben aus der Box. Der Prüfstein ist der Rückweg: Wer dem Link
    folgt, muss dasselbe Event sehen - und auf Handybreite muss die Box
    dabei im Bild landen, sonst sieht der Empfänger nur eine Liste.
    """
    print("\nEin Event teilen")
    seite = ctx.new_page()
    probleme = []
    seite.on("pageerror", lambda e: probleme.append("Skriptfehler: %s" % e))
    # navigator.share gibt es in Chromium unter Linux nicht - hier
    # vorgetäuscht, damit geprüft werden kann, WAS übergeben wird.
    seite.add_init_script("""
        window.__geteilt = [];
        navigator.share = (daten) => { window.__geteilt.push(daten); return Promise.resolve(); };
    """)
    seite.goto(basis + "/events.html", wait_until="domcontentloaded")
    seite.wait_for_selector("tbody tr[data-idx]", timeout=30000)
    seite.wait_for_timeout(400)
    # Eine EINZELNE Strecke (kein data-klapp): Ein Tippen auf eine
    # aufklappbare Veranstaltung klappt nur auf und öffnet auf Handybreite
    # das Blatt nicht - der Teilen-Knopf bliebe unsichtbar. Bis zum
    # 22.09.2026 stand hier fest die dritte Zeile; nach dem Datenlauf lag
    # dort der Emsauen Rheine Ultramarathon mit drei Strecken, und die CI
    # war rot, ohne dass sich an der Seite etwas geändert hatte (vierte
    # Begegnung mit dieser Fehlerklasse, siehe CLAUDE.md).
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(900)
    name = seite.evaluate("() => document.querySelector('#detail-panel h2').textContent")
    if not pruefe(seite.locator("#detail-panel .event-share-btn").count() == 1,
                  "Teilen-Knopf steht in der Box (%s)" % name):
        seite.close()
        return
    seite.locator("#detail-panel .event-share-btn").click()
    seite.wait_for_timeout(400)
    daten = seite.evaluate("() => window.__geteilt[0] || null")
    if not pruefe(bool(daten), "Klick öffnet den Teilen-Dialog des Geräts"):
        seite.close()
        return
    pruefe(daten["title"] == name and name in daten["text"] and "·" in daten["text"],
           "geteilt werden die Angaben aus der Box (%s)"
           % daten["text"].replace("\n", " | ")[:70])
    pruefe("?event=" in daten["url"] and daten["url"].startswith("http"),
           "dazu ein absoluter Link auf genau dieses Event")
    geteilt = daten["url"]
    seite.close()

    # Der Rückweg: der Link zeigt dasselbe Event, und die Box ist im Bild.
    seite, probleme = seite_oeffnen(ctx, geteilt, "#detail-panel h2")
    seite.wait_for_timeout(1500)
    zurueck = seite.evaluate("""() => { const b = document.getElementById('detail-panel')
        .getBoundingClientRect();
        return {name: document.querySelector('#detail-panel h2').textContent,
                markiert: !!document.querySelector('tbody tr.active'),
                adresse: location.search,
                sichtbar: b.top < innerHeight && b.bottom > 0}; }""")
    pruefe(not probleme, "geteilter Link lädt ohne Fehler (%s)"
           % (probleme[0] if probleme else "keine"))
    pruefe(zurueck["name"] == name, "geteilter Link zeigt dasselbe Event (%s)" % zurueck["name"])
    pruefe(zurueck["markiert"], "die Zeile ist in der Tabelle markiert")
    pruefe("event=" in zurueck["adresse"], "der Parameter bleibt in der Adresse stehen")
    pruefe(zurueck["sichtbar"], "die Box steht im Bild (auf Handybreite wird hingescrollt)")
    seite.close()

    # Ohne navigator.share (Firefox am Rechner): kopieren statt Dialog.
    seite = ctx.new_page()
    seite.add_init_script("delete navigator.share;")
    seite.goto(basis + "/events.html", wait_until="domcontentloaded")
    seite.wait_for_selector("tbody tr[data-idx]", timeout=30000)
    seite.wait_for_timeout(400)
    # Auch hier eine EINZELNE Strecke (siehe oben): Am 24.09.2026 lag in
    # Zeile eins eine Veranstaltung mit mehreren Strecken, und die CI war
    # aus demselben Grund rot wie zwei Tage zuvor.
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(700)
    seite.locator("#detail-panel .event-share-btn").click()
    seite.wait_for_timeout(700)
    toast = seite.evaluate("() => (document.querySelector('.toast') || {}).textContent || ''")
    pruefe(bool(toast.strip()), "ohne Teilen-Dialog wird kopiert (%s)" % toast.strip())
    seite.close()


def event_fuer_instagram(mit_konto: bool) -> tuple[str, str | None] | None:
    """(Name, Konto) der ersten künftigen, sichtbaren Zeile mit eigener
    Veranstalterseite, die ein Instagram-Konto trägt (bzw. keines) - aus
    events.json gewählt, nicht fest eingetragen (siehe CLAUDE.md: kein
    festes Beispiel in den Prüfungen). Nur Namen, die die Mastersuche
    eindeutig findet: kein anderer sichtbarer Name enthält ihn."""
    import datetime
    import json
    heute = datetime.date.today().isoformat()
    pfad = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "events.json")
    with open(pfad, encoding="utf-8") as f:
        events = json.load(f)
    sichtbar = [e for e in events
                if not e.get("pruefung_offen")
                and (e.get("datum_ende") or e.get("datum_start") or "") >= heute]
    namen = [(e.get("name") or "").lower() for e in sichtbar]
    for e in sichtbar:
        name = e.get("name") or ""
        if bool(e.get("instagram")) != mit_konto or not e.get("veranstalter_url") or len(name) < 10:
            continue
        if sum(1 for n in namen if name.lower() in n) != sum(1 for n in namen if n == name.lower()):
            continue
        return name, e.get("instagram")
    return None


def pruefe_instagram(ctx, basis):
    """Das Instagram-Zeichen großer Veranstaltungen (seit 27.10.2026): klein
    rechts neben dem Veranstalter-Knopf, verlinkt auf das Konto des Events,
    gleich hoch wie der Knopf - und bei einem Event ohne eigenes Konto
    gar nicht da."""
    print("\nInstagram-Konto in der Detail-Box")
    for mit_konto in (True, False):
        wahl = event_fuer_instagram(mit_konto)
        if not wahl:
            print("  (kein passendes Event %s Instagram-Konto im Bestand - übersprungen)"
                  % ("mit" if mit_konto else "ohne"))
            continue
        name, konto = wahl
        seite, probleme = seite_oeffnen(ctx, basis + "/events.html?s=" + urllib.parse.quote(name), "tbody tr[data-idx]")
        seite.wait_for_timeout(500)
        seite.locator("tbody tr[data-idx]").first.click()
        seite.wait_for_timeout(800)
        info = seite.evaluate("""() => {
            const p = document.getElementById('detail-panel');
            const a = p.querySelector('.detail-insta'), l = p.querySelector('.detail-link');
            const r = (el) => el ? el.getBoundingClientRect() : null;
            return {name: (p.querySelector('h2') || {}).textContent || '',
                    href: a ? a.getAttribute('href') : null,
                    titel: a ? a.getAttribute('aria-label') : null,
                    insta: r(a), link: r(l)}; }""")
        pruefe(not probleme, "Seite lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
        if mit_konto:
            pruefe(info["href"] == "https://www.instagram.com/%s/" % konto,
                   "%s: Zeichen verlinkt @%s (%s)" % (name, konto, info["href"]))
            pruefe(bool(info["titel"]) and ("@" + konto) in info["titel"],
                   "Beschriftung nennt das Konto (%s)" % info["titel"])
            if info["insta"] and info["link"]:
                pruefe(abs(info["insta"]["top"] - info["link"]["top"]) < 2
                       and abs(info["insta"]["height"] - info["link"]["height"]) < 3
                       and info["insta"]["left"] > info["link"]["right"]
                       and info["insta"]["width"] < 60,
                       "klein, rechts neben dem Veranstalter-Knopf, gleich hoch (%dx%d)"
                       % (info["insta"]["width"], info["insta"]["height"]))
        else:
            pruefe(info["href"] is None, "%s: ohne eigenes Konto kein Zeichen" % name)
        seite.close()


def pruefe_fem(ctx, basis):
    """Der FEM-Marathon (Datenregel 26, seit dem 01.12.2026): In der Spalte
    Kategorie steht "FEM-Marathon (inoffiziell)", gefiltert wird er im
    Länge-Panel mit einem eigenen Haken unter "Marathon", "Marathon" allein
    lässt ihn aus, und er wird nicht über mehrere Termine zu einer Serie
    zusammengefasst."""
    import datetime
    import json
    print("\nFEM-Marathon (Kategorie-Spalte, Länge-Haken, keine Serie, %d px)" % TABLET_BREITE)
    heute = datetime.date.today().isoformat()
    pfad = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "events.json")
    with open(pfad, encoding="utf-8") as f:
        fem = [e for e in json.load(f) if e.get("inoffiziell") and not e.get("pruefung_offen")
               and (e.get("datum_ende") or e.get("datum_start") or "") >= heute]
    if not fem:
        print("  (kein sichtbarer FEM-Marathon im Bestand - übersprungen)")
        return
    mehrtaegig = any(e.get("datum_ende") and e["datum_ende"] != e["datum_start"] for e in fem)
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html?kat=Laufen:fem", "tbody tr[data-idx]")
    seite.set_viewport_size({"width": TABLET_BREITE, "height": 844})
    seite.wait_for_timeout(600)
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    info = seite.evaluate("""() => {
        const z = [...document.querySelectorAll('tbody tr.group-row')];
        return {n: z.length,
                kat: z.map(r => ((r.querySelector('.col-art2') || {}).textContent || '').trim()),
                datum: z.map(r => ((r.querySelector('.col-datum') || {}).textContent || '').trim())}; }""")
    pruefe(info["n"] > 0 and all(k.startswith("FEM-Marathon (inoffiziell)") for k in info["kat"]),
           "Haken 'FEM-Marathon': %d Veranstaltungen, Kategorie 'FEM-Marathon (inoffiziell)' (%s)"
           % (info["n"], next((k for k in info["kat"] if not k.startswith("FEM")), "alle")))
    if not mehrtaegig:
        pruefe(not any("–" in d for d in info["datum"]),
               "keine Serie: jede Zeile ein Termin (%s)" % next((d for d in info["datum"] if "–" in d), "keine Spanne"))
    seite.locator('#filter-buttons .col-filter-btn[data-col="laenge_km"]').click()
    seite.wait_for_timeout(400)
    haken = seite.evaluate("""() => {
        const labels = [...document.querySelectorAll('.distance-categories label')];
        const i = labels.findIndex(l => l.classList.contains('unterpunkt'));
        const l = labels[i];
        return l ? {text: l.textContent.trim(), an: l.querySelector('input').checked,
                    davor: labels[i - 1] ? labels[i - 1].textContent.trim() : '',
                    einzug: l.getBoundingClientRect().left - labels[i - 1].getBoundingClientRect().left} : null; }""")
    pruefe(bool(haken) and haken["text"] == "FEM-Marathon (inoffiziell)" and haken["an"]
           and haken["davor"] == "Marathon" and haken["einzug"] > 10,
           "Länge-Panel: Haken eingerückt unter 'Marathon', gesetzt (%s)" % haken)
    seite.close()
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html?kat=Laufen:marathon&gruppiert=0", "tbody tr[data-idx]")
    seite.wait_for_timeout(400)
    kat = seite.evaluate("""() => [...document.querySelectorAll('tbody tr[data-idx] .col-art2')]
        .map(td => td.textContent.trim())""")
    pruefe(len(kat) > 0 and not any("FEM" in k for k in kat),
           "Länge 'Marathon' allein: %d Zeilen, kein FEM-Marathon dabei" % len(kat))
    seite.close()


def pruefe_fenster(ctx, basis):
    """Die Tabelle zeichnet nur ein Fenster, filtert aber über alles.

    Mit 20.770 Events (synthetisch gemessen) kostete jede Änderung 4-8
    Sekunden, weil alle Zeilen neu in den DOM gingen. Geprüft wird
    deshalb: im DOM steht nur ein Schub, die Trefferzahl nennt trotzdem
    die volle Zahl, der Knopf sagt wie viel fehlt, und ein Klick hängt
    den nächsten Schub an.
    """
    print("\nFenster (nur ein Schub Zeilen im DOM)")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    seite.wait_for_timeout(600)
    stand = seite.evaluate("""() => ({
        zeilen: document.querySelectorAll('tbody tr[data-idx]').length,
        treffer: document.querySelector('.result-count').textContent.trim(),
        knopf: (document.querySelector('.mehr-btn') || {}).textContent || ''
    })""")
    gesamt = int(stand["treffer"].split(" ")[0].replace(".", "").replace(",", ""))
    pruefe(0 < stand["zeilen"] < gesamt,
           "nur ein Teil der Zeilen im DOM (%d von %d)" % (stand["zeilen"], gesamt))
    pruefe(str(gesamt - stand["zeilen"]) in stand["knopf"],
           "der Knopf nennt den Rest (%s)" % stand["knopf"])
    seite.locator(".mehr-btn").click()
    seite.wait_for_timeout(600)
    danach = seite.evaluate("""() => ({
        zeilen: document.querySelectorAll('tbody tr[data-idx]').length,
        treffer: document.querySelector('.result-count').textContent.trim()
    })""")
    pruefe(danach["zeilen"] > stand["zeilen"],
           "Klick hängt den nächsten Schub an (%d → %d)" % (stand["zeilen"], danach["zeilen"]))
    pruefe(danach["treffer"] == stand["treffer"],
           "die Trefferzahl bleibt die volle Zahl (%s)" % danach["treffer"])
    seite.close()
    # Filtern muss über ALLE Events gehen, nicht nur über das Fenster.
    # Der Namensfilter heißt in der Adresse `q` (siehe filters.js).
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?q=silvester", "tbody tr")
    seite.wait_for_timeout(600)
    gefiltert = seite.evaluate("""() => ({
        treffer: document.querySelector('.result-count').textContent.trim(),
        zeilen: document.querySelectorAll('tbody tr[data-idx]').length })""")
    # Die Trefferzeile nennt nur noch die Zahl ("1.889 Events") - gegen
    # die ungefilterte Zahl von oben gehalten.
    gefiltert_zahl = int(gefiltert["treffer"].split(" ")[0].replace(".", "").replace(",", "") or 0)
    pruefe(gefiltert["zeilen"] > 0 and 0 < gefiltert_zahl < gesamt,
           "Filter greift über alle Events, nicht nur über das Fenster (%s von %d)"
           % (gefiltert["treffer"], gesamt))
    seite.close()


def pruefe_tastatur(ctx, basis):
    """Die Liste ist ohne Maus bedienbar.

    Die Tabellenzeilen sind `<tr>` mit einem Listener am `<tbody>` - ohne
    Zutun also weder fokussierbar noch auslösbar. Geprüft wird das Muster
    dahinter: genau EIN Tab-Stopp (nicht 4.155), Pfeiltasten bewegen und
    wählen aus, Enter springt in die Angaben, Escape schließt Panel und
    Dialog und gibt den Fokus zurück.
    """
    print("\nTastaturbedienung")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    pruefe(not probleme, "lädt ohne Fehler (%s)" % (probleme[0] if probleme else "keine"))
    stopps = seite.evaluate("() => document.querySelectorAll('tbody tr[tabindex=\"0\"]').length")
    pruefe(stopps == 1, "genau eine Zeile ist per Tab erreichbar (%d)" % stopps)

    seite.evaluate("() => document.querySelector('tbody tr[tabindex=\"0\"]').focus()")
    vorher = seite.evaluate("() => document.activeElement.dataset.idx")
    seite.keyboard.press("ArrowDown")
    seite.wait_for_timeout(250)
    nachher = seite.evaluate("""() => ({
        idx: document.activeElement.dataset.idx,
        zeile: document.activeElement.tagName,
        aktiv: document.activeElement.classList.contains('active'),
        titel: (document.querySelector('#detail-panel h2') || {}).textContent || ''
    })""")
    pruefe(nachher["zeile"] == "TR" and nachher["idx"] != vorher and nachher["aktiv"]
           and bool(nachher["titel"]),
           "Pfeiltaste bewegt den Fokus und wählt aus (%s → %s, %s)"
           % (vorher, nachher["idx"], nachher["titel"][:30]))
    vorher = seite.evaluate("() => document.querySelectorAll('tbody tr[data-idx]').length")
    seite.keyboard.press("End")
    seite.wait_for_timeout(400)
    ende = seite.evaluate("""() => { const z = document.querySelectorAll('tbody tr[data-idx]');
        return {letzte: document.activeElement === z[z.length - 1], anzahl: z.length,
                zeile: document.activeElement.tagName}; }""")
    # Die Tabelle zeichnet nur ein Fenster (siehe zeigeMehr): End führt
    # ans Ende des Geladenen, und weil das den nächsten Schub anstößt,
    # kann danach schon wieder eine Zeile dahinter stehen.
    pruefe(ende["zeile"] == "TR" and (ende["letzte"] or ende["anzahl"] > vorher),
           "End springt ans Ende des Geladenen (%d → %d Zeilen)" % (vorher, ende["anzahl"]))

    seite.keyboard.press("Enter")
    seite.wait_for_timeout(900)
    im_detail = seite.evaluate("() => document.activeElement.id === 'detail-panel'")
    pruefe(im_detail, "Enter springt in die Angaben")
    seite.keyboard.press("Tab")
    seite.wait_for_timeout(200)
    pruefe(seite.evaluate("() => !!document.activeElement.closest('#detail-panel')"),
           "von dort erreicht Tab die Links im Detailbereich")
    seite.close()

    # Enter auf einer AUFKLAPPBAREN Veranstaltungszeile - der Fall, der
    # lange unentdeckt blieb. Bis zum 18.09.2026 klappte Enter dort nur
    # um (wie →/← und die Leertaste) und sprang NICHT in die Angaben;
    # ein Tastatur-Nutzer kam bei jeder Veranstaltung mit mehreren
    # Strecken also nie an Kalenderdatei und Veranstalter-Seite.
    #
    # Aufgefallen ist das nur, weil eine Datenänderung zufällig eine
    # solche Zeile ans Ende des Fensters geschoben hat, wo die Prüfung
    # oben Enter drückt. Deshalb steht der Fall jetzt AUSDRÜCKLICH hier
    # und nicht dem Zufall überlassen.
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?gruppiert=1", "tr.group-row")
    seite.wait_for_timeout(600)
    hat = seite.evaluate("""() => { const r =
        document.querySelector('tr.group-row[data-klapp]');
        if (!r) return null;
        r.tabIndex = 0; r.focus();
        return {idx: r.dataset.idx, offen: r.getAttribute('aria-expanded')}; }""")
    if hat:
        seite.keyboard.press("Enter")
        seite.wait_for_timeout(900)
        pruefe(seite.evaluate("() => document.activeElement.id === 'detail-panel'"),
               "Enter auf einer aufklappbaren Veranstaltung springt in die Angaben")
        pruefe(seite.evaluate("""() => { const h = document.querySelector('#detail-panel h2');
                   return !!h && !!h.textContent.trim(); }"""),
               "und die Angaben sind gefüllt")
        # Die Leertaste bleibt der Weg zum Umklappen.
        seite.evaluate("""() => document.querySelector('tr.group-row[data-klapp]').focus()""")
        vorher_offen = seite.evaluate(
            """() => document.querySelector('tr.group-row[data-klapp]')
                   .getAttribute('aria-expanded')""")
        seite.keyboard.press(" ")
        seite.wait_for_timeout(500)
        pruefe(seite.evaluate(
            """() => document.querySelector('tr.group-row[data-klapp]')
                   .getAttribute('aria-expanded')""") != vorher_offen,
            "die Leertaste klappt weiterhin um (%s → umgekehrt)" % vorher_offen)
    else:
        ueberspringe("keine aufklappbare Veranstaltung gefunden")

    # Filter-Panel: Enter öffnet, Escape schließt und gibt den Fokus zurück
    schliesse_blatt(seite)
    oeffne_filterblatt(seite)
    knopf = seite.locator('.col-filter-btn[data-col="land"]')
    if knopf.count():
        knopf.evaluate("el => el.focus()")
        seite.keyboard.press("Enter")
        seite.wait_for_timeout(400)
        offen = seite.evaluate("""() => { const p = document.querySelector('.filter-panel');
            const b = document.querySelector('.col-filter-btn[data-col=land]');
            return !!p && !p.hidden && b.getAttribute('aria-expanded') === 'true'; }""")
        pruefe(offen, "Enter auf dem Filterknopf öffnet das Panel (aria-expanded)")
        seite.keyboard.press("ArrowDown")
        seite.wait_for_timeout(300)
        pruefe(seite.evaluate("() => document.querySelector('.filter-panel').contains(document.activeElement)"),
               "Pfeil nach unten geht in das Panel hinein")
        seite.keyboard.press("Escape")
        seite.wait_for_timeout(300)
        zurueck = seite.evaluate("""() => document.querySelector('.filter-panel').hidden
            && document.activeElement === document.querySelector('.col-filter-btn[data-col=land]')""")
        pruefe(zurueck, "Escape schließt das Panel und gibt den Fokus zurück")
    else:
        ueberspringe("Filterknopf Land nicht gefunden")
    schliesse_filterblatt(seite)

    # Melde-Dialog: Fokus bleibt darin, Escape schließt und gibt zurück.
    # Enter oben hat auf Handybreite das Blatt geöffnet - erst zu.
    schliesse_blatt(seite)
    # Eine EINZELNE Strecke - eine aufklappbare Veranstaltung klappt nur
    # auf und öffnet auf Handybreite kein Blatt (24.09.2026, dieselbe
    # Fehlerklasse wie in pruefe_teilen).
    seite.locator("tbody tr[data-idx]:not([data-klapp])").first.click()
    seite.wait_for_timeout(900)
    melden = seite.locator("#detail-panel .report-open-btn")
    if melden.count():
        melden.click()
        seite.wait_for_timeout(600)
        drin = seite.evaluate("""() => { const o = document.getElementById('report-overlay');
            return !o.hidden && o.contains(document.activeElement); }""")
        for _ in range(15):
            if not drin:
                break
            seite.keyboard.press("Tab")
            drin = seite.evaluate("""() => document.getElementById('report-overlay')
                .contains(document.activeElement)""")
        pruefe(drin, "im Melde-Dialog bleibt der Fokus im Dialog (Fessel)")
        seite.keyboard.press("Escape")
        seite.wait_for_timeout(400)
        pruefe(seite.evaluate("""() => document.getElementById('report-overlay').hidden
                   && document.activeElement.classList.contains('report-open-btn')"""),
               "Escape schließt den Dialog und gibt den Fokus zurück")
    else:
        ueberspringe("Melde-Knopf nicht gefunden")
    seite.close()


def pruefe_cluster(seite):
    """Die Marker werden gebündelt, und die Zahlen darin gehen auf.

    Der eigentliche Prüfstein ist die Summe: Jedes Bündel trägt die Zahl
    der VERANSTALTUNGEN darunter (ein Punkt je Veranstaltung, seit dem
    21.09.2026 - nicht je Strecke, nicht je Ort). Addiert man alle Bündel
    und die einzeln stehenden Orte, muss genau die Zahl aus der Legende
    herauskommen - sonst zählt die Karte anders als sie beschriftet ist
    (der Fehler, der bei `eeCount` naheliegt).
    """
    zahlen = seite.evaluate("""() => {
        const summe = s => Array.from(document.querySelectorAll(s))
            .reduce((a, el) => a + (parseInt(el.textContent, 10) || 0), 0);
        return {
            buendel: document.querySelectorAll('.cluster-badge').length,
            orte: document.querySelectorAll('.marker-badge').length,
            events: summe('.cluster-badge') + summe('.marker-badge'),
            hinweis: (document.getElementById('map-hint') || {}).textContent || ''
        };
    }""")
    if not pruefe(zahlen["buendel"] > 0,
                  "Marker sind gebündelt (%d Bündel, %d einzelne Orte)"
                  % (zahlen["buendel"], zahlen["orte"])):
        return
    pruefe(zahlen["buendel"] + zahlen["orte"] < 1000,
           "aus vielen Orten werden wenige Zeichen (%d statt ~1.500)"
           % (zahlen["buendel"] + zahlen["orte"]))
    erwartet = int(zahlen["hinweis"].split(" ", 1)[0].replace(".", "") or 0)
    pruefe(zahlen["events"] == erwartet,
           "Summe der Bündel-Zahlen = Events der Kopfzeile (%d / %d)"
           % (zahlen["events"], erwartet))
    # Ein Klick auf ein Bündel zoomt hinein: danach steht ein ANDERES Bild
    # auf der Karte - geprüft an den Zahlen der Zeichen, nicht an ihrer
    # Anzahl. Am 07.10.2026 enthielt das erste Bündel 9 Veranstaltungen,
    # und aufgeklappt waren es 2 Bündel + 7 Orte = wieder 9 Zeichen; die
    # alte Prüfung „mehr Zeichen als vorher" war rot, obwohl die Karte
    # richtig hineinzoomte (fünfte Begegnung mit „ein festes Beispiel
    # trifft die Daten von heute nicht", siehe CLAUDE.md).
    bild = """() => Array.from(document.querySelectorAll('.cluster-badge, .marker-badge'))
        .map(el => el.textContent).sort().join(',')"""
    vorher_bild = seite.evaluate(bild)
    vorher = zahlen["buendel"] + zahlen["orte"]
    # Angeklickt wird das erste Bündel, das an seiner Mitte FREI liegt:
    # Am 22.11.2026 lag das erste im DOM unter einem Nachbarbündel bzw. unter
    # dem Schalter Events/Clubs, Playwright wartete 30 s auf einen Klick, und
    # vier Deploys hintereinander blieben hinter dem Gate (sechste Begegnung
    # mit „kein fester Index in den Prüfungen“, siehe CLAUDE.md).
    frei = seite.evaluate("""() => Array.from(document.querySelectorAll('.cluster-badge')).findIndex(el => {
        const r = el.getBoundingClientRect();
        const treffer = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const marker = el.closest('.leaflet-marker-icon');
        return !!(treffer && marker && marker.contains(treffer)); })""")
    pruefe(frei >= 0, "ein Bündel liegt frei und lässt sich anklicken (Index %d)" % frei)
    seite.locator(".cluster-badge").nth(max(frei, 0)).click()
    seite.wait_for_timeout(1500)
    nachher = (seite.locator(".cluster-badge").count()
               + seite.locator(".marker-badge").count())
    pruefe(seite.evaluate(bild) != vorher_bild,
           "Klick auf ein Bündel klappt es auf (%d → %d Zeichen, andere Zahlen)"
           % (vorher, nachher))


def pruefe_karten_aufbau(seite):
    """Der Aufbau der Karte nach der Vorlage des Nutzers (21.09.2026).

    Legende unten links mit der Trefferzahl (#map-hint) und den vier
    Sportfarben, "Mein Standort" unter den Zoom-Knöpfen (auf dem Handy seit
    dem 17.10.2026 beides in der Leiste: „Filter – Standort – E-Mail-Abo",
    darunter die Legende als Zeile ohne Zahl), die Werkzeugleiste
    nur mit gesetztem Filter, die Landfläche UNTER den Kacheln (sie ist die
    flache Karte, solange die Kacheln ausgeblendet sind), Bündel mit
    Ortsnamen, Orientierungsorte, "E-Mail-Abo" in die Liste - und beim
    Hineinzoomen kommen die Kacheln.
    """
    # Handy (13.10.2026): Die Karte bekommt den Bildschirm unter Kopf und
    # Suchzeile - vorher 398 px Karte bei 892 px Seite, die Filterpillen
    # schoben sie nach unten. Jetzt liegen die Pillen im Blatt.
    if im_kachelmodus(seite):
        masse = seite.evaluate("""() => { const r = document.getElementById('map').getBoundingClientRect();
            return { h: Math.round(r.height), vh: innerHeight, scroll: document.documentElement.scrollHeight }; }""")
        pruefe(masse["h"] >= masse["vh"] * 0.5,
               "auf dem Handy füllt die Karte mindestens die halbe Bildhöhe (%d von %d px)" % (masse["h"], masse["vh"]))
        pruefe(masse["scroll"] <= masse["vh"] + 2,
               "… und die Seite scrollt nicht hinter der Karte (%d/%d px)" % (masse["scroll"], masse["vh"]))
    stand = seite.evaluate("""() => {
        const legende = document.getElementById('map-legend');
        const wrap = document.querySelector('.map-wrap').getBoundingClientRect();
        const r = legende ? legende.getBoundingClientRect() : null;
        const landPane = document.querySelector('.leaflet-land-pane');
        const kacheln = document.querySelector('.leaflet-tile-pane');
        return {
          legende: !!legende && legende.contains(document.getElementById('map-hint')),
          sportarten: legende ? legende.querySelectorAll('.legend-item').length : 0,
          untenLinks: r ? (r.left - wrap.left < 40 && wrap.bottom - r.bottom < 60) : false,
          handy: matchMedia('(max-width: 900px)').matches,
          standort: !!document.querySelector('.standort-btn'),
          // Handy (17.10.2026, vom Nutzer): über der Karte liegt nur noch
          // der Zoom - die Legende ist eine Zeile unter den drei Knöpfen
          // „Filter – Standort – E-Mail-Abo", ohne Trefferzahl.
          handyLeiste: (() => {
            const box = id => { const e = document.getElementById(id); if (!e) return null;
              const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height, sichtbar: b.width > 0 }; };
            const f = box('filter-sheet-btn'), st = box('standort-bar-btn'), abo = box('abo-btn'), lz = box('legend-zeile');
            const zeile = document.getElementById('legend-zeile');
            return { f, st, abo, lz,
              legendeWeg: !r || r.width === 0,
              standortAufKarteWeg: !document.querySelector('.standort-control') || document.querySelector('.standort-control').getBoundingClientRect().width === 0,
              sportarten: zeile ? zeile.querySelectorAll('.legend-item').length : 0,
              ohneZahl: zeile ? !/\d/.test(zeile.textContent) : false,
              ueberKarte: lz ? lz.b <= wrap.top + 1 : false };
          })(),
          werkzeugleiste: !!document.getElementById('toolbar') && document.getElementById('toolbar').hidden,
          land: !!document.querySelector('path.land-pfad'),
          landZ: landPane ? parseInt(getComputedStyle(landPane).zIndex, 10) : null,
          flach: document.getElementById('map').classList.contains('map-flach'),
          kachelnUnsichtbar: kacheln ? getComputedStyle(kacheln).visibility === 'hidden' : false,
          beschriftet: document.querySelectorAll('.cluster-label').length,
          referenz: document.querySelectorAll('.ref-city:not(.ref-hidden)').length,
          abo: (document.getElementById('abo-btn') || {}).href || ''
        }; }""")
    pruefe(stand["legende"] and stand["sportarten"] == 4,
           "Legende mit Trefferzahl und vier Sportarten (%d)" % stand["sportarten"])
    if stand["handy"]:
        hl = stand["handyLeiste"]
        pruefe(hl["legendeWeg"] and hl["standortAufKarteWeg"],
               "Handy: über der Karte liegen weder Legende noch „Mein Standort“")
        reihe = all(hl[k] and hl[k]["sichtbar"] for k in ("f", "st", "abo"))
        pruefe(reihe and abs(hl["f"]["t"] - hl["st"]["t"]) < 2 and abs(hl["st"]["t"] - hl["abo"]["t"]) < 2
               and hl["f"]["r"] <= hl["st"]["l"] and hl["st"]["r"] <= hl["abo"]["l"],
               "Handy: „Filter – Standort – Abonnieren“ in einer Zeile")
        pruefe(bool(hl["lz"]) and hl["lz"]["sichtbar"] and reihe and hl["lz"]["t"] >= hl["f"]["b"]
               and hl["lz"]["h"] <= 24 and hl["ueberKarte"],
               "Handy: die Legende ist EINE Zeile unter den Knöpfen, über der Karte (%s px)"
               % (round(hl["lz"]["h"]) if hl["lz"] else "–"))
        pruefe(hl["sportarten"] == 4 and hl["ohneZahl"],
               "Handy: … mit den vier Sportarten und ohne Trefferzahl (%d)" % hl["sportarten"])
    else:
        pruefe(stand["untenLinks"], "… sie steht unten links auf der Karte")
    pruefe(stand["standort"], "„Mein Standort“ steht auf der Karte")
    pruefe(stand["werkzeugleiste"], "ohne Filter ist die Werkzeugleiste (Chips) ausgeblendet")
    pruefe(stand["land"] and stand["landZ"] is not None and stand["landZ"] < 200,
           "die Landfläche liegt unter den Kacheln (z %s)" % stand["landZ"])
    pruefe(stand["flach"] and stand["kachelnUnsichtbar"],
           "in der Übersicht ist die Karte flach (Kacheln ausgeblendet)")
    pruefe(stand["beschriftet"] > 0, "Bündel tragen Ortsnamen (%d)" % stand["beschriftet"])
    pruefe(stand["referenz"] > 0, "Orientierungsorte sind zu sehen (%d)" % stand["referenz"])
    pruefe("abos=1" in stand["abo"], "der Abo-Knopf führt in die Liste und öffnet dort den Abo-Dialog")
    # "Mein Standort" öffnet das Ort-Panel und drückt dort den
    # Standort-Knopf (ohne Erlaubnis bleibt es beim Status-Text).
    seite.locator("#standort-bar-btn" if stand["handy"] else ".standort-btn").click()
    seite.wait_for_timeout(700)
    panel = seite.evaluate("""() => { const p = document.querySelector('.filter-panel');
        return { offen: !!p && !p.hidden, geo: !!(p && p.querySelector('.geo-btn')) }; }""")
    pruefe(panel["offen"] and panel["geo"], "„Mein Standort“ öffnet das Ort-Panel mit dem Standort-Knopf")
    # Auf Handybreite hat es dazu das Filter-Blatt geöffnet (die Pille
    # liegt dort) - wieder zu, sonst fängt der Schleier den nächsten Klick.
    schliesse_filterblatt(seite)
    seite.locator("#legend-zeile" if stand["handy"] else "#map-legend").click()
    seite.wait_for_timeout(300)
    # Hineinzoomen: ab Zoom 8 kommen die Kacheln.
    for _ in range(4):
        seite.evaluate("() => document.querySelector('.leaflet-control-zoom-in').click()")
        seite.wait_for_timeout(400)
    seite.wait_for_timeout(1200)
    kacheln = seite.evaluate("""() => ({
        flach: document.getElementById('map').classList.contains('map-flach'),
        sichtbar: getComputedStyle(document.querySelector('.leaflet-tile-pane')).visibility !== 'hidden' })""")
    pruefe(not kacheln["flach"] and kacheln["sichtbar"], "beim Hineinzoomen kommen die Kacheln (ab Zoom 8)")
    # Zurück in die Übersicht - die folgenden Prüfungen (Bündel, Rahmen)
    # rechnen mit dem Ausgangszoom.
    for _ in range(4):
        seite.evaluate("() => document.querySelector('.leaflet-control-zoom-out').click()")
        seite.wait_for_timeout(400)
    seite.wait_for_timeout(1200)


def pruefe_farbschema(ctx, basis):
    """Hell/Dunkel (21.09.2026): der Knopf in der Kopfzeile schaltet um,
    die Wahl bleibt gespeichert und gilt auf der nächsten Seite."""
    print("\nFarbschema")
    seite, _ = seite_oeffnen(ctx, basis + "/index.html", ".theme-btn")
    stand = seite.evaluate("""() => {
        const s = () => document.documentElement.getAttribute('data-theme');
        const bg = () => getComputedStyle(document.body).backgroundColor;
        const kopf = () => getComputedStyle(document.querySelector('.site-header')).backgroundColor;
        const welt = () => getComputedStyle(document.getElementById('seite')).backgroundColor;
        const boden = () => { const r = document.querySelector('#streifen svg rect[style*="rf16294a"]'); return r ? getComputedStyle(r).fill : null; };
        const titel = () => getComputedStyle(document.querySelector('.hero h1')).color;
        const vorher = { schema: s(), bg: bg(), kopf: kopf(), welt: welt(), boden: boden(), titel: titel() };
        document.querySelector('.theme-btn').click();
        const nachher = { schema: s(), bg: bg(), kopf: kopf(), welt: welt(), boden: boden(), titel: titel() };
        let gespeichert = null;
        try { gespeichert = localStorage.getItem('endurance-theme'); } catch (e) { /* egal */ }
        return { vorher, nachher, gespeichert }; }""")
    pruefe(stand["vorher"]["schema"] in ("light", "dark") and stand["nachher"]["schema"] != stand["vorher"]["schema"],
           "der Knopf schaltet das Schema um (%s → %s)" % (stand["vorher"]["schema"], stand["nachher"]["schema"]))
    pruefe(stand["vorher"]["bg"] != stand["nachher"]["bg"], "… und die Seite wechselt die Farbe")
    # 13.10.2026, vom Nutzer gemeldet: Auf der Startseite "merkt man da
    # gar nichts" - der Hero ist in beiden Schemata dunkel, und die
    # Kopfzeile war fest Navy. Jetzt muss sich die KOPFZEILE sichtbar
    # ändern, sonst sieht der Knopf kaputt aus.
    pruefe(stand["vorher"]["kopf"] != stand["nachher"]["kopf"],
           "… und die Kopfzeile der Startseite wechselt sichtbar die Farbe (%s → %s)"
           % (stand["vorher"]["kopf"], stand["nachher"]["kopf"]))
    # 28.11.2026, vom Nutzer: „Kann man hier den Hintergrund im hell modus
    # nicht blau machen sondern eine helle Farbe … sonst sehen sie nicht wie
    # der funktioniert“ - seitdem wechselt die ganze Reise mit: Grund,
    # Landschaft (CSS-Variablen aus HELL) und Überschrift.
    pruefe(stand["vorher"]["welt"] != stand["nachher"]["welt"],
           "… und die Reise der Startseite wechselt den Grund (%s → %s)" % (stand["vorher"]["welt"], stand["nachher"]["welt"]))
    pruefe(stand["vorher"]["boden"] and stand["vorher"]["boden"] != stand["nachher"]["boden"],
           "… die Landschaft wechselt sofort mit, ohne neu zu laden (%s → %s)" % (stand["vorher"]["boden"], stand["nachher"]["boden"]))
    pruefe(stand["vorher"]["titel"] != stand["nachher"]["titel"],
           "… und die Überschrift wechselt die Farbe (%s → %s)" % (stand["vorher"]["titel"], stand["nachher"]["titel"]))
    pruefe(stand["gespeichert"] == stand["nachher"]["schema"], "die Wahl wird gespeichert (%s)" % stand["gespeichert"])
    seite.goto(basis + "/karte.html")
    seite.wait_for_selector(".filter-bar", timeout=30000)
    schema = seite.evaluate("() => document.documentElement.getAttribute('data-theme')")
    pruefe(schema == stand["nachher"]["schema"], "… und gilt auf der nächsten Seite (%s)" % schema)
    seite.evaluate("() => { try { localStorage.removeItem('endurance-theme'); } catch (e) { /* egal */ } }")
    seite.close()


def pruefe_wartung(ctx, basis):
    """Wartungsmodus (14.10.2026): Der Schalter ist das Firestore-Dokument
    config/wartung. Mit aktiv == true führt die Liste nach wartung.html,
    die den Text aus demselben Dokument zeigt und Impressum/Datenschutz
    verlinkt; mit aktiv == false bleibt alles beim Alten. Die Abfrage
    wird hier abgefangen (route) - der Test hängt so weder am Netz noch
    am echten Schalter: Wäre der Wartungsmodus live an, würde das Gate
    sonst jeden Deploy blockieren."""
    print("\nWartungsmodus")
    def antwort(aktiv, text_de="Testwartung läuft", text_en="Test maintenance running"):
        return ('{"name": "x", "fields": {"aktiv": {"booleanValue": %s}, '
                '"text_de": {"stringValue": "%s"}, "text_en": {"stringValue": "%s"}}}'
                % ("true" if aktiv else "false", text_de, text_en))
    seite = ctx.new_page()
    seite.route("**/documents/config/wartung*", lambda route: route.fulfill(
        status=200, content_type="application/json", body=antwort(True)))
    # Die Umleitung kann die laufende Navigation unterbrechen - dann wirft
    # goto, obwohl alles richtig läuft. Entscheidend ist die Adresse danach.
    try:
        seite.goto(basis + "/events.html", wait_until="domcontentloaded")
    except Exception:  # noqa: BLE001
        pass
    try:
        seite.wait_for_url("**/wartung.html", timeout=15000)
    except Exception:  # noqa: BLE001
        pass
    pruefe(seite.url.endswith("/wartung.html"), "aktiv: die Liste führt nach wartung.html (%s)" % seite.url.rsplit("/", 1)[-1])
    try:
        seite.wait_for_function("() => document.getElementById('wartung-text') && document.getElementById('wartung-text').textContent.indexOf('Testwartung') >= 0", timeout=10000)
    except Exception:  # noqa: BLE001
        pass
    text = seite.evaluate("() => (document.getElementById('wartung-text') || {}).textContent || ''")
    pruefe("Testwartung" in text, "… zeigt den Text aus dem Schalter-Dokument")
    pruefe(seite.locator('a[href="impressum.html"]').count() == 1 and seite.locator('a[href="datenschutz.html"]').count() == 1,
           "… und verlinkt Impressum und Datenschutz")
    seite.close()
    seite = ctx.new_page()
    probleme: list[str] = []
    seite.on("pageerror", lambda e: probleme.append("Skriptfehler: %s" % e))
    seite.route("**/documents/config/wartung*", lambda route: route.fulfill(
        status=200, content_type="application/json", body=antwort(False)))
    seite.goto(basis + "/index.html", wait_until="domcontentloaded")
    seite.wait_for_selector(".top-bar", timeout=30000)
    seite.wait_for_timeout(800)
    pruefe(seite.url.endswith("/index.html") and not probleme,
           "aus: Startseite bleibt stehen, keine Fehler (%s)" % ("; ".join(probleme) or "ok"))
    seite.goto(basis + "/wartung.html?vorschau", wait_until="domcontentloaded")
    seite.wait_for_timeout(800)
    pruefe(seite.url.endswith("/wartung.html?vorschau"), "aus: wartung.html?vorschau bleibt zum Ansehen stehen")
    seite.close()

def pruefe_kartenrahmen(seite):
    """Die Welt genau EINMAL, und nicht weiter heraus als unsere Regionen.

    Seit dem 18.10.2026 ist der kleinste Zoom der, bei dem Deutschland,
    Österreich, die Schweiz und Südtirol ganz im Bild stehen (vorher:
    Europa füllt die Breite – vom Nutzer gemeldet, so weit muss niemand
    heraus). Dazu Doppeltippen zoomt hinein, und zwar um die Mitte.

    Beim Herauszoomen zeichnete Leaflet die Weltkarte vorher beliebig oft
    nebeneinander (vom Nutzer gemeldet). Geprüft wird beides, was das
    behebt: `noWrap` an der Kachel-Ebene (keine zwei Kacheln, die
    dieselbe Stelle der Welt zeigen) und der kleinste Zoom (der
    Herauszoomen-Knopf muss irgendwann abschalten - sonst landet man
    wieder bei der ganzen Welt).
    """
    # Herausklicken, bis der Knopf abschaltet - und je Klick die
    # Zoom-Animation abwarten (Leaflet schluckt einen Klick, der mitten
    # in die Animation fällt). Eine feste Zahl von Klicken (vorher neun im
    # 160-ms-Takt) hängt davon ab, wie tief der Bündel-Klick davor
    # hineingezoomt hat - und das hängt an den Daten: Nach dem Datenlauf
    # vom 05.10.2026 reichten die neun nicht mehr, ohne dass sich an der
    # Karte etwas geändert hatte (sechste Begegnung mit dieser
    # Fehlerklasse, siehe CLAUDE.md "Der Rauchtest zählt die Strecken …").
    for _ in range(25):
        if seite.evaluate("() => !!document.querySelector('.leaflet-control-zoom-out.leaflet-disabled')"):
            break
        seite.evaluate("""() => { const b = document.querySelector('.leaflet-control-zoom-out');
            if (b) b.click(); }""")
        seite.wait_for_function(
            "() => !document.querySelector('#map.leaflet-zoom-anim')", timeout=3000)
        seite.wait_for_timeout(120)
    seite.wait_for_timeout(900)
    stand = seite.evaluate("""() => ({
        ende: !!document.querySelector('.leaflet-control-zoom-out.leaflet-disabled'),
        kacheln: [...document.querySelectorAll('img.leaflet-tile')].map(i => i.src)
    })""")
    pruefe(stand["ende"],
           "Herauszoomen hat eine Grenze (die Regionen, nicht die ganze Welt)")
    # Beim kleinsten Zoom: die Landfläche ganz im Bild und groß – sie
    # füllt die Breite oder die Höhe der Karte fast aus.
    land = seite.evaluate("""() => {
        const p = document.querySelector('path.land-pfad');
        const m = document.getElementById('map').getBoundingClientRect();
        if (!p) return null;
        const r = p.getBoundingClientRect();
        return {drin: r.left >= m.left - 2 && r.right <= m.right + 2 &&
                      r.top >= m.top - 2 && r.bottom <= m.bottom + 2,
                anteil: Math.max(r.width / m.width, r.height / m.height),
};
    }""")
    if land is None:
        ueberspringe("keine Landfläche (laender.json nicht geladen)")
    else:
        pruefe(land["drin"] and land["anteil"] > 0.8,
               "kleinster Zoom zeigt die ganzen Regionen, nicht mehr (Anteil %.2f)"
               % land["anteil"])
        # Doppeltippen auf eine leere Stelle: eine Stufe hinein, die Mitte
        # der Karte bleibt, wo sie war. Gemessen an zwei Orientierungsorten
        # (feste Koordinaten): ihr Abstand verdoppelt sich, und jeder rückt
        # mit Faktor 2 von der Kartenmitte weg. (Die Landfläche taugt dafür
        # nicht – der SVG-Renderer schneidet sie beim Hineinzoomen ab.)
        vorher = seite.evaluate("""() => [...document.querySelectorAll('.ref-dot')].slice(0, 2).map(d => {
                const r = d.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })""")
        punkt = seite.evaluate("""() => {
            const r = document.getElementById('map').getBoundingClientRect();
            // Weit weg von jedem Marker: Ein Tipp auf ein Bündel zoomt zu
            // Recht dorthin, und die Bündel ordnen sich nach dem Laden
            // noch einmal (dann läge ein knapper Punkt plötzlich darauf).
            const marker = [...document.querySelectorAll('.leaflet-marker-icon')]
                .map(m => m.getBoundingClientRect());
            const frei = (x, y) => marker.every(m =>
                x < m.left - 40 || x > m.right + 40 || y < m.top - 40 || y > m.bottom + 40);
            for (let fy = 0.9; fy > 0.3; fy -= 0.03) for (let fx = 0.08; fx < 0.92; fx += 0.03) {
                const x = r.left + r.width * fx, y = r.top + r.height * fy;
                const e = document.elementFromPoint(x, y);
                if (e && e.closest('#map') && frei(x, y) && !e.closest(
                    '.leaflet-marker-icon,.leaflet-control,#map-details,.leaflet-popup,.map-legend'))
                    return [x, y, (r.left + r.right) / 2, (r.top + r.bottom) / 2];
            }
            return null; }""")
        if not punkt:
            ueberspringe("keine freie Stelle zum Doppeltippen")
        else:
            seite.touchscreen.tap(punkt[0], punkt[1])
            seite.wait_for_timeout(120)
            seite.touchscreen.tap(punkt[0], punkt[1])
            seite.wait_for_timeout(1000)
            nach = seite.evaluate("""() => [...document.querySelectorAll('.ref-dot')].slice(0, 2).map(d => {
                const r = d.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })""")
            def abstand(a, b):
                return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5
            faktor = (abstand(nach[0], nach[1]) / abstand(vorher[0], vorher[1])
                      if len(vorher) == 2 and len(nach) == 2 else 0)
            erwartet = [punkt[2] + (vorher[0][0] - punkt[2]) * faktor,
                        punkt[3] + (vorher[0][1] - punkt[3]) * faktor] if faktor else [0, 0]
            pruefe(1.8 < faktor < 2.2 and abstand(nach[0], erwartet) < 6,
                   "Doppeltippen zoomt eine Stufe hinein, um die Kartenmitte (Faktor %.2f)"
                   % faktor)
    # Eine Kachel ist /{z}/{x}/{y}.png. Zwei Kacheln zeigen dieselbe
    # Stelle der Welt, wenn ihre x-Werte sich um genau 2^z unterscheiden -
    # genau das entsteht ohne noWrap.
    kacheln = set()
    doppelt = []
    for url in stand["kacheln"]:
        teile = url.rstrip(".png").split("/")[-3:]
        if len(teile) != 3 or not all(t.lstrip("-").isdigit() for t in teile):
            continue
        z, x, y = (int(t) for t in teile)
        schluessel = (z, x % (2 ** z), y)
        if schluessel in kacheln:
            doppelt.append(url)
        kacheln.add(schluessel)
    pruefe(bool(kacheln) and not doppelt,
           "die Weltkarte steht nur einmal da (%d Kacheln, %d doppelt)"
           % (len(kacheln), len(doppelt)))


def pruefe_maske(seite):
    """Die graue Maske über allem außerhalb der abgedeckten Länder.

    Drei Dinge können daran schiefgehen, und alle drei wären still:
    die Maske fehlt (laender.json nicht gefunden), sie liegt ÜBER den
    Markern (dann sind die Bündel-Zahlen matt), oder sie fängt Klicks ab
    (dann ist kein Marker mehr anklickbar). Dass Klicks durchgehen,
    prüft zusätzlich das Popup weiter unten.
    """
    stand = seite.evaluate("""() => {
        const pane = document.querySelector('.leaflet-maske-pane');
        const pfad = pane ? pane.querySelector('path') : null;
        const marker = document.querySelector('.leaflet-marker-pane');
        return {
            da: !!pfad,
            zIndex: pane ? parseInt(getComputedStyle(pane).zIndex, 10) : null,
            markerZ: marker ? parseInt(getComputedStyle(marker).zIndex, 10) : null,
            klicks: pane ? getComputedStyle(pane).pointerEvents : null,
            regel: pfad ? pfad.getAttribute('fill-rule') : null
        };
    }""")
    if not pruefe(stand["da"], "die graue Maske liegt auf der Karte (laender.json)"):
        return
    pruefe(stand["zIndex"] > 200 and stand["zIndex"] < stand["markerZ"],
           "sie liegt über den Kacheln und unter den Markern (%s < %s)"
           % (stand["zIndex"], stand["markerZ"]))
    pruefe(stand["klicks"] == "none", "sie fängt keine Klicks ab (%s)" % stand["klicks"])
    # Ohne evenodd wären die Länder nicht ausgespart, sondern die Maske
    # läge als eine große Fläche über allem.
    pruefe(stand["regel"] == "evenodd",
           "die Länder sind ausgespart (fill-rule: %s)" % stand["regel"])


def pruefe_ausgangspunkt(ctx, basis):
    """Ausgangspunkt und Umkreis bleiben ungebündelt.

    Sie liegen in einer eigenen Ebene (`overlayLayer`). Läge der rote Punkt
    in der Bündel-Ebene, verschwände er beim Herauszoomen in einem Bündel -
    und mit ihm die Antwort auf die Frage, warum außerhalb nichts steht.
    """
    seite, _ = seite_oeffnen(ctx, basis + "/karte.html?ort=48.7758,9.1829,Stuttgart&umkreis=50",
                             ".filter-bar")
    seite.wait_for_timeout(2500)
    pruefe(seite.locator(".origin-dot").count() == 1,
           "Ausgangspunkt steht einmal und ungebündelt auf der Karte")
    pruefe(seite.locator("path.leaflet-interactive").count() >= 1,
           "der Umkreis ist als Kreis zu sehen")
    # Filter entfernen: beide Ebenen müssen geleert werden, sonst bleibt
    # der Punkt liegen. Auf dem Handy gibt es seit dem 18.10.2026 keine
    # Chip-Zeile auf der Karte mehr (die Zahl am Knopf „Filter" zeigt die
    # gesetzten Filter) - dort geht es über „Filter löschen" im Blatt.
    if im_kachelmodus(seite):
        chips_weg = seite.evaluate("() => getComputedStyle(document.getElementById('toolbar')).display === 'none'")
        badge = seite.evaluate("() => (document.querySelector('#filter-sheet-btn .fsb-badge') || {}).textContent || ''")
        pruefe(chips_weg and badge.strip() == "1",
               "Handy: keine Chip-Zeile über der Karte, der Knopf „Filter“ zählt den Filter (%s)" % badge.strip())
        oeffne_filterblatt(seite)
        seite.locator("#filter-sheet-reset").click()
        seite.wait_for_timeout(1500)
        schliesse_filterblatt(seite)
        weg = "„Filter löschen“ im Blatt"
    else:
        seite.locator(".active-chips .chip button").first.click()
        seite.wait_for_timeout(1500)
        weg = "Chip entfernt"
    pruefe(seite.locator(".origin-dot").count() == 0,
           "%s: Ausgangspunkt und Umkreis sind weg" % weg)
    seite.close()


def pruefe_karten_suche(ctx, basis):
    """Die Mastersuche auf der Karte (vom Nutzer am 19.09.2026 gewünscht).

    Dasselbe Feld wie in der Liste (filter-ui.js baut es), vor den
    Filterknöpfen. Eine Eingabe filtert die Marker, steht als ?s= in der
    Adresse und geht so mit in die Liste.
    """
    seite, _ = seite_oeffnen(ctx, basis + "/karte.html", ".filter-bar")
    seite.wait_for_timeout(2500)
    feld = seite.locator("#master-search")
    if not pruefe(feld.count() == 1, "Karte: das Suchfeld steht in der Filterleiste"):
        seite.close()
        return
    lage = seite.evaluate("""() => {
        const f = document.querySelector('.master-search');
        const k = document.querySelector('#filter-buttons');
        return !!(f.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING); }""")
    pruefe(lage, "Karte: es steht vor den Filterknöpfen, wie in der Liste")
    vorher = seite.evaluate("() => document.getElementById('map-hint').textContent")
    seite.fill("#master-search", "ironman")
    seite.wait_for_timeout(900)
    nachher = seite.evaluate("""() => ({
        hinweis: document.getElementById('map-hint').textContent,
        url: location.search,
        chip: document.getElementById('active-chips').textContent,
        liste: document.getElementById('list-btn-label').getAttribute('href')
    })""")
    zahl = lambda txt: int(re.search(r"\d[\d.]*", txt).group(0).replace(".", "")) if re.search(r"\d", txt) else -1
    pruefe(0 < zahl(nachher["hinweis"]) < zahl(vorher),
           "Karte: die Suche filtert die Marker (%s → %s)" % (vorher, nachher["hinweis"]))
    pruefe("s=ironman" in nachher["url"], "Karte: die Suche steht in der Adresse (%s)" % nachher["url"])
    pruefe("Suche" in nachher["chip"], "Karte: es entsteht ein Chip „Suche: …“")
    pruefe("s=ironman" in (nachher["liste"] or ""), "Karte: der Listen-Knopf nimmt die Suche mit")
    seite.close()


# Der Schlüssel einer Veranstaltung (EF.groupKey in filters.js: Name
# ohne Auflage, Serienbeginn, Ort) - die Python-Fassung steht in
# scraper_lib (serien_schluessel), test_serien vergleicht beide.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scraper_lib import serien_schluessel as _serien_schluessel  # noqa: E402

_AUFLAGE_VORN = re.compile(r"^\s*\d{1,3}\.\s+")


def serien_schluessel(events: list[dict]) -> dict[int, str]:
    """Je Index in `events` der Schlüssel seiner Veranstaltung."""
    je_id = _serien_schluessel(events)
    return {i: je_id[id(e)] for i, e in enumerate(events) if id(e) in je_id}


def anzahl_strecken(name: str, datum_text: str, ort: str) -> int:
    """Wie viele künftige Zeilen in events.json zu der Veranstaltung
    gehören, die die Liste mit diesem Namen, diesem Datumstext (erster
    Tag, "So 13.12.2026 –So 21.02.2027") und diesem Ort zeigt - nach
    demselben Schlüssel, mit dem die Seite zusammenfasst."""
    import datetime
    import json
    treffer = re.search(r"(\d{2})\.(\d{2})\.(\d{4})", datum_text or "")
    if not treffer:
        return 0
    start = f"{treffer.group(3)}-{treffer.group(2)}-{treffer.group(1)}"
    heute = datetime.date.today().isoformat()
    pfad = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "events.json")
    with open(pfad, encoding="utf-8") as f:
        events = json.load(f)
    schluessel = serien_schluessel(events)
    name_norm = _AUFLAGE_VORN.sub("", name or "").lower()
    je_schluessel: dict[str, list[dict]] = {}
    for i, e in enumerate(events):
        ende = e.get("datum_ende") or e.get("datum_start") or ""
        if ende and ende < heute or e.get("pruefung_offen"):
            continue
        k = schluessel.get(i)
        if not k or not k.startswith(name_norm + "|") or not k.endswith("|" + (ort or "").lower()):
            continue
        je_schluessel.setdefault(k, []).append(e)
    # Der erste SICHTBARE Tag der Veranstaltung ist der der Liste - der
    # Serienbeginn selbst kann schon vergangen sein.
    for zeilen in je_schluessel.values():
        if min(e["datum_start"] for e in zeilen) == start:
            return len(zeilen)
    return 0


def ort_mit_zwei_veranstaltungen() -> str | None:
    """Der alphabetisch erste Ort, an dem genau zwei künftige
    VERANSTALTUNGEN liegen (Name + Serienbeginn + Ort, wie EED.groupKey) - für den
    Marker "2" auf der Karte. Die Karte zählt seit dem 21.09.2026
    Veranstaltungen, nicht Strecken (ein Punkt je Veranstaltung, die
    Strecken stehen als Pillen in der Box); ein Ort mit zwei Strecken
    EINER Veranstaltung wäre eine Nadel und öffnete nur eine Box.
    Vergangene Events zählen nicht: Die Seite wirft sie beim Laden weg
    (dropPastEvents), der Marker sähe sie nie."""
    import datetime
    import json
    heute = datetime.date.today().isoformat()
    pfad = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "events.json")
    with open(pfad, encoding="utf-8") as f:
        events = json.load(f)
    je_ort: dict[str, set[str]] = {}
    schluessel = serien_schluessel(events)
    for i, e in enumerate(events):
        ende = e.get("datum_ende") or e.get("datum_start") or ""
        # Ausgeblendete Zeilen (pruefung_offen) lädt die Seite nicht -
        # ein Ort, dessen zweite Veranstaltung nur dort steht, hätte eine Nadel.
        if ende and ende < heute or e.get("pruefung_offen"):
            continue
        if e.get("standort") and e.get("lat") is not None and i in schluessel:
            je_ort.setdefault(e["standort"], set()).add(schluessel[i])
    kandidaten = sorted(o for o, s in je_ort.items() if len(s) == 2)
    return kandidaten[0] if kandidaten else None


def pruefe_karten_details(ctx, basis):
    """Die Detail-Box auf der Karte (vom Nutzer am 19.09.2026 gewünscht).

    Ein Marker mit EINER Veranstaltung öffnet ihre Box DIREKT oben rechts
    - dieselbe Box wie in der Liste (event-detail.js), die Strecken als
    Pillen darin. Ab zwei Veranstaltungen listet das Popup sie (je
    Veranstaltung ein Eintrag), ein Klick öffnet die Box. Genau EINE Box
    zugleich (seit dem 05.10.2026 - vorher zwei, die sich auf dem iPad
    mit dem Popup überschnitten), ein weiteres Event ersetzt sie; ein ✕
    schließt; "Fehler melden" führt in die Liste und öffnet dort den
    Melde-Dialog.
    """
    print("\nDetail-Box auf der Karte")
    # Ein Ort mit genau zwei Veranstaltungen: der Marker "2" zeigt das
    # Popup mit beiden, ein Klick darin öffnet die Box, der zweite Klick
    # ersetzt sie. Der Ort wird aus events.json gesucht, nicht fest
    # eingetragen: Der frühere Ort (Mosnang, Schnebelhorn Panoramatrail)
    # fiel am 19.09.2026 als vergangenes Event aus der Liste, und die
    # Prüfung lief ins Leere.
    ort = ort_mit_zwei_veranstaltungen()
    if ort is None:
        pruefe(False, "kein Ort mit genau zwei künftigen Veranstaltungen in events.json")
        return
    seite, probleme = seite_oeffnen(ctx, basis + "/karte.html?standort=" + urllib.parse.quote(ort), ".filter-bar")
    seite.wait_for_timeout(2800)
    seite.evaluate("""() => { const m = document.querySelector('.leaflet-marker-icon');
        if (m) m.click(); }""")
    seite.wait_for_timeout(700)
    namen = lambda: seite.evaluate("""() => [...document.querySelectorAll('#map-details .detail-panel h2')]
        .map(h => h.textContent)""")
    eintraege = seite.locator(".leaflet-popup .popup-event")
    if not pruefe(eintraege.count() == 2 and len(namen()) == 0,
                  "Marker „2\u201c zeigt das Popup mit zwei Veranstaltungen, keine Box (%d Einträge, %d Boxen)"
                  % (eintraege.count(), len(namen()))):
        seite.close()
        return
    erster = eintraege.nth(0).locator(".pe-name").text_content()
    zweiter = eintraege.nth(1).locator(".pe-name").text_content()
    eintraege.nth(0).evaluate("b => b.click()")
    seite.wait_for_timeout(600)
    box = seite.evaluate("""() => {
        const b = [...document.querySelectorAll('#map-details .detail-panel')];
        const wrap = document.querySelector('.map-wrap').getBoundingClientRect();
        const r = b[0] ? b[0].getBoundingClientRect() : null;
        return {
          anzahl: b.length,
          felder: b[0] ? b[0].querySelectorAll('.detail-grid dt').length : 0,
          ics: b[0] ? !!b[0].querySelector('a.cal-ics[href^="kalender/"]') : false,
          teilen: b[0] ? !!b[0].querySelector('.event-share-btn') : false,
          melden: b[0] ? !!b[0].querySelector('.report-open-btn') : false,
          schliessen: b[0] ? !!b[0].querySelector('.detail-close') : false,
          obenRechts: r ? (r.top - wrap.top < 100 && wrap.right - r.right < 40) : false
        }; }""")
    if not pruefe(box["anzahl"] == 1 and namen()[0] == erster,
                  "ein Klick im Popup öffnet genau eine Box (%d Boxen)" % box["anzahl"]):
        seite.close()
        return
    # Vier Fakten mit Symbol (Ort, Strecke, Kategorie, Veranstalter) seit
    # dem Umbau vom 21.09.2026 - dieselbe Box wie in der Liste.
    pruefe(box["felder"] >= 4, "dieselbe Struktur wie in der Liste (%d Felder)" % box["felder"])
    pruefe(box["ics"] and box["teilen"] and box["melden"] and box["schliessen"],
           "Kalenderdatei, Teilen, Fehler melden und ✕ sind da")
    pruefe(box["obenRechts"], "die Box steht oben rechts über der Karte")
    pruefe(not probleme, "ohne Skriptfehler (%s)" % (probleme[0] if probleme else "keine"))
    # Das zweite Event ersetzt das erste - es bleibt EINE Box. Das Popup
    # ist noch offen (die Box liegt auf Handybreite darüber, deshalb der
    # Klick per JavaScript).
    seite.evaluate("""() => { const k = document.querySelectorAll('.leaflet-popup .popup-event')[1];
        if (k) k.click(); }""")
    seite.wait_for_timeout(500)
    zwei = namen()
    pruefe(len(zwei) == 1 and zwei[0] == zweiter,
           "das zweite Event ersetzt das erste - es bleibt eine Box (%s)" % (zwei or [''])[0])
    seite.locator("#map-details .detail-close").first.click()
    seite.wait_for_timeout(300)
    pruefe(len(namen()) == 0, "das ✕ schließt die Box")
    # Für "Fehler melden" die Box noch einmal öffnen.
    seite.evaluate("""() => { const k = document.querySelector('.leaflet-popup .popup-event');
        if (k) k.click(); }""")
    seite.wait_for_timeout(500)

    # "Fehler melden" führt in die Liste und öffnet dort den Dialog.
    seite.locator("#map-details .report-open-btn").first.click()
    seite.wait_for_load_state("domcontentloaded")
    seite.wait_for_selector("#detail-panel h2", timeout=30000)
    seite.wait_for_timeout(1200)
    melden = seite.evaluate("""() => ({
        liste: location.pathname.endsWith('events.html'),
        offen: !document.getElementById('report-overlay').hidden,
        adresse: location.search })""")
    pruefe(melden["liste"] and melden["offen"],
           "Fehler melden führt in die Liste und öffnet den Melde-Dialog")
    pruefe("melden=" not in melden["adresse"], "… und der Parameter bleibt nicht in der Adresse")
    seite.close()

    # Ein Ort mit vielen Events: das Popup listet sie, ein Klick öffnet
    # die Box, jedes weitere Event ersetzt sie - es bleibt eine.
    seite, _ = seite_oeffnen(ctx, basis + "/karte.html?standort=Berlin", ".filter-bar")
    seite.wait_for_timeout(2800)
    seite.evaluate("""() => { const m = document.querySelector('.leaflet-marker-icon');
        if (m) m.click(); }""")
    seite.wait_for_timeout(700)
    knoepfe = seite.locator(".leaflet-popup .popup-event")
    if not pruefe(knoepfe.count() >= 3, "ab drei Events listet das Popup sie (%d)" % knoepfe.count()):
        seite.close()
        return
    # Auf Handybreite liegt die Box ÜBER dem Popup (die Karte ist nur
    # 390 px breit) - ein Nutzer schiebt die Karte kurz beiseite, der
    # Test klickt die Einträge deshalb direkt an.
    klick = lambda i: knoepfe.nth(i).evaluate("b => b.click()")
    erster = knoepfe.nth(0).locator(".pe-name").text_content()
    zweiter = knoepfe.nth(1).locator(".pe-name").text_content()
    klick(0)
    seite.wait_for_timeout(400)
    eins = namen()
    pruefe(len(eins) == 1 and eins[0] == erster, "ein Klick im Popup öffnet die Box (%s)" % (eins or [''])[0])
    klick(1)
    seite.wait_for_timeout(400)
    zwei = namen()
    pruefe(len(zwei) == 1 and zwei[0] == zweiter, "das zweite Event ersetzt die Box (eine Box)")
    klick(2)
    seite.wait_for_timeout(400)
    pruefe(len(namen()) == 1, "auch ein drittes Event - es bleibt genau eine Box")
    seite.close()


def pruefe_karten_filterpanels(ctx, basis):
    """Jedes Filter-Panel der Karte öffnet sich ohne Skriptfehler, und im
    Datums-Panel lässt sich ein Tag wählen (20.11.2026, vom Nutzer auf dem
    iPad gemeldet: „Ich kann bei der Datumsangabe … kein Datum auswählen“).
    Der Aufklapp-Zustand des Baums stand nur im Filterzustand der Liste;
    auf der Karte brach das Panel nach den Zeitraum-Knöpfen ab. Geprüft in
    Tablet-Breite (Pillen in der Leiste) und auf dem Handy (im Blatt)."""
    zahl = lambda txt: int(re.search(r"\d[\d.]*", txt).group(0).replace(".", "")) if re.search(r"\d", txt) else -1
    for breite, hoehe in ((TABLET_BREITE, 768), (390, 844)):
        seite, probleme = seite_oeffnen(ctx, basis + "/karte.html", ".filter-bar")
        seite.set_viewport_size({"width": breite, "height": hoehe})
        seite.wait_for_timeout(2500)
        knoepfe = seite.locator("#filter-buttons .col-filter-btn")
        anzahl = knoepfe.count()
        for i in range(anzahl):
            oeffne_filterblatt(seite)
            knoepfe.nth(i).click()
            seite.wait_for_timeout(200)
            seite.keyboard.press("Escape")
            seite.wait_for_timeout(150)
        fehler = [p for p in probleme if p.startswith("Skriptfehler")]
        pruefe(not fehler, "Karte %d px: alle %d Filter-Panels öffnen ohne Skriptfehler (%s)"
               % (breite, anzahl, fehler[0] if fehler else "keine"))
        vorher = seite.evaluate("() => document.getElementById('map-hint').textContent")
        oeffne_filterblatt(seite)
        knoepfe.first.click()
        seite.wait_for_timeout(300)
        panel = ".filter-panel:not([hidden])"
        jahre = seite.locator(panel + " .date-tree > .tree-node").count()
        if not pruefe(jahre > 0, "Karte %d px: das Datums-Panel zeigt den Baum (%d Jahre)" % (breite, jahre)):
            seite.close()
            continue
        seite.locator(panel + " .date-tree > .tree-node > .tree-row .tree-toggle").first.click()
        seite.locator(panel + " .date-tree .tree-children:not([hidden]) .tree-toggle").first.click()
        seite.wait_for_timeout(200)
        seite.locator(panel + " .tree-children:not([hidden]) .tree-children:not([hidden]) input[type=checkbox]").first.check()
        seite.wait_for_timeout(700)
        nachher = seite.evaluate("""() => ({ hinweis: document.getElementById('map-hint').textContent,
            chip: document.getElementById('active-chips').textContent })""")
        pruefe(0 <= zahl(nachher["hinweis"]) < zahl(vorher) and "Datum" in nachher["chip"],
               "Karte %d px: ein Tag im Baum filtert die Marker (%s → %s, Chip „Datum“)"
               % (breite, vorher, nachher["hinweis"]))
        seite.close()


def pruefe_karte_und_rundweg(ctx, basis):
    print("\nKarte und Seitenwechsel")
    seite, probleme = seite_oeffnen(ctx, basis + "/karte.html", ".filter-bar")
    echte = [p for p in probleme if "unpkg.com" not in p]
    pruefe(not echte, "Karte lädt ohne Fehler (%s)" % (echte[0] if echte else "keine"))
    pruefe_kopf(seite, "Karte")
    seite.wait_for_timeout(2500)
    marker = seite.locator(".leaflet-marker-icon").count()
    if marker:
        pruefe(marker > 0, "Marker auf der Karte (%d)" % marker)
        # Der Aufbau zuerst: pruefe_cluster klickt ein Bündel an und zoomt
        # damit hinein - die flache Übersicht gibt es nur davor.
        pruefe_karten_aufbau(seite)
        pruefe_cluster(seite)
        pruefe_maske(seite)
        pruefe_kartenrahmen(seite)
    else:
        ueberspringe("keine Marker - Leaflet kam nicht durch (CDN blockiert?)")
    seite.close()

    if marker:
        pruefe_ausgangspunkt(ctx, basis)
        pruefe_karten_suche(ctx, basis)
        pruefe_karten_filterpanels(ctx, basis)
        pruefe_karten_details(ctx, basis)

        # Der Link im Popup: ohne "↗" (der Pfeil sah aus wie ein
        # Stempel - vom Nutzer gemeldet). Ein einzelner Ort, damit kein
        # Bündel den Klick abfängt - und einer mit mehr als zwei Events,
        # denn bei ein oder zwei öffnet der Marker die Boxen direkt und
        # kein Popup (siehe pruefe_karten_details).
        seite, _ = seite_oeffnen(ctx, basis + "/karte.html?standort=Berlin", ".filter-bar")
        seite.wait_for_timeout(2800)
        seite.evaluate("""() => { const m = document.querySelector('.leaflet-marker-icon');
            if (m) m.click(); }""")
        seite.wait_for_timeout(700)
        link = seite.evaluate("""() => { const a = document.querySelector('.popup-link');
            return a ? a.textContent.trim() : null; }""")
        pruefe(bool(link) and "↗" not in link and "Liste" in link,
               "Popup verlinkt die Liste, ohne Pfeil-Symbol (%s)" % link)
        seite.close()

    # Filter über den Seitenwechsel: Liste → Karte → Liste. Zusammenfassen
    # ist die Voreinstellung; in der Adresse steht nur die ABWEICHUNG
    # davon ("gruppiert=0"), und genau die muss den Weg über die Karte
    # überleben - sonst käme man mit einzelnen Strecken hin und mit
    # zusammengefassten zurück.
    seite, _ = seite_oeffnen(ctx, basis + "/events.html?land=Deutschland&gruppiert=0", "tbody tr")
    vorher = seite.evaluate("() => document.querySelector('.result-count').textContent.trim()")
    seite.click('a[href^="karte.html"]')
    seite.wait_for_load_state("domcontentloaded")
    seite.wait_for_selector(".filter-bar", timeout=30000)
    mit = seite.evaluate("() => location.search")
    seite.click('a[href^="events.html"]')
    seite.wait_for_selector("tbody tr", timeout=30000)
    nachher = seite.evaluate("() => document.querySelector('.result-count').textContent.trim()")
    pruefe("land=Deutschland" in mit and "gruppiert=0" in mit,
           "Karte übernimmt Filter und die abgeschaltete Gruppierung aus der Adresse")
    pruefe(vorher == nachher, "Rückweg zur Liste behält die Trefferzahl (%s)" % nachher)
    pruefe(not seite.evaluate("() => document.getElementById('group-toggle').checked"),
           "Rückweg zur Liste behält die Ansicht: Zusammenfassen bleibt aus")
    seite.close()

    # Erster Besuch: Zusammenfassen ist AN (so vom Nutzer gewünscht), ohne
    # dass etwas im Speicher liegt oder in der Adresse steht. Nachgestellt
    # wird das im vorhandenen Kontext: gemerkte Wahl löschen und neu laden
    # (ein zweiter Browser-Kontext neben dem ersten ließ den
    # Ein-Thread-Server der Prüfung hängen - Page.goto lief in den
    # Timeout).
    seite, _ = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    seite.evaluate("() => { try { localStorage.removeItem('endurance-gruppiert'); } catch (e) {} }")
    seite.reload(wait_until="domcontentloaded")
    seite.wait_for_selector("tbody tr", timeout=30000)
    erster = seite.evaluate("""() => ({
        an: document.getElementById('group-toggle').checked,
        gruppen: document.querySelectorAll('tr.group-row').length,
        gemerkt: (() => { try { return localStorage.getItem('endurance-gruppiert'); } catch (e) { return 'x'; } })(),
        adresse: location.search })""")
    pruefe(erster["an"] and erster["gruppen"] > 0,
           "erster Besuch: Zusammenfassen ist an (%d Veranstaltungszeilen)" % erster["gruppen"])
    pruefe(erster["gemerkt"] is None,
           "erster Besuch: nichts im Speicher - die Voreinstellung gilt, nicht ein gemerkter Wert")
    pruefe("gruppiert" not in erster["adresse"],
           "erster Besuch: die Voreinstellung steht nicht in der Adresse (%s)" % (erster["adresse"] or "leer"))
    # Selbst abschalten: das wird gemerkt und überlebt ein Neuladen.
    seite.evaluate("() => document.getElementById('group-toggle').click()")
    seite.wait_for_timeout(400)
    seite.reload(wait_until="domcontentloaded")
    seite.wait_for_selector("tbody tr", timeout=30000)
    pruefe(not seite.evaluate("() => document.getElementById('group-toggle').checked"),
           "selbst abgeschaltet: bleibt nach dem Neuladen aus")
    # Aufräumen: die Wahl gilt für den ganzen Browser-Kontext.
    seite.evaluate("() => { try { localStorage.removeItem('endurance-gruppiert'); } catch (e) {} }")
    seite.close()


def pruefe_datenrueckfall(ctx, basis, web_daten):
    """Ohne events.web.json (lokal mit `python3 -m http.server`) lädt die
    Liste events.json - und zeigt dieselbe Zahl. Die eine 404 der
    kompakten Datei ist dabei erwartet und wird nicht als Fehler gezählt."""
    print("\nRückfall auf events.json:")
    seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
    seite.wait_for_function("() => /\\d/.test(document.querySelector('#result-count')?.textContent || '')")
    mit = seite.evaluate("() => document.querySelector('#result-count').textContent")
    quelle_mit = seite.evaluate("() => fetch('events.web.json').then(r => r.status)")
    pruefe(quelle_mit == 200, "events.web.json wird ausgeliefert (HTTP %s)" % quelle_mit)
    seite.close()
    os.rename(web_daten, web_daten + ".weg")
    try:
        seite, probleme = seite_oeffnen(ctx, basis + "/events.html", "tbody tr")
        seite.wait_for_function("() => /\\d/.test(document.querySelector('#result-count')?.textContent || '')")
        ohne = seite.evaluate("() => document.querySelector('#result-count').textContent")
        rest = [p for p in probleme if "events.web.json" not in p]
        pruefe(not rest, "ohne events.web.json lädt die Liste ohne andere Fehler (%s)" % ("; ".join(rest) or "keine"))
        pruefe(ohne == mit and mit.strip() != "", "gleiche Trefferzahl mit und ohne kompakte Datei (%s / %s)" % (mit.strip(), ohne.strip()))
        seite.close()
    finally:
        os.rename(web_daten + ".weg", web_daten)


def pruefe_blog_suche(seite, basis, beitraege):
    """Suchfeld der Blog-Übersicht (20.11.2026, vom Nutzer: „ein Suchfeld …,
    wo man nach Blogs (also Stichwörtern) suchen kann“): ein Wort, das nur im
    TEXT genau eines Beitrags steht, findet genau diesen – mit Ausschnitt und
    Markierung –, ein Unsinnswort zeigt den Hinweis, das ✕ bringt alles
    zurück, und ?q= in der Adresse sucht gleich beim Laden. Das Wort wird aus
    blog-suche.json gesucht, nicht fest eingetragen."""
    import re as _re
    with open(os.path.join(WURZEL, "blog-suche.json"), encoding="utf-8") as f:
        index = json.load(f)
    def heu(b):
        t = index.get(b["slug"], {})
        return " ".join([b["titel"], b.get("titel_en", ""), b["teaser"], b.get("teaser_en", ""),
                         t.get("de", ""), t.get("en", "")]).lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    heuhaufen = {b["slug"]: heu(b) for b in beitraege}
    wort, ziel = None, None
    for w in sorted(set(_re.findall(r"\b[a-z]{9,}\b", " ".join(t.get("de", "") for t in index.values()).lower()))):
        treffer = [s for s, h in heuhaufen.items() if w in h]
        if len(treffer) == 1 and w not in (next(b for b in beitraege if b["slug"] == treffer[0])["titel"]).lower():
            wort, ziel = w, treffer[0]
            break
    if not wort:
        ueberspringe("Blog-Suche: kein Wort, das nur in einem Beitrag steht")
        return
    seite.fill("#blog-suche", wort)
    seite.wait_for_function("() => !document.getElementById('blog-treffer').hidden", timeout=8000)
    stand = seite.evaluate("""() => ({ karten: [...document.querySelectorAll('.blog-karte a')].map(a => a.getAttribute('href')),
        mark: !!document.querySelector('.blog-ausschnitt mark'), auf: document.querySelectorAll('.ist-aufmacher').length,
        q: new URLSearchParams(location.search).get('q') })""")
    pruefe(stand["karten"] == ["blog/%s.html" % ziel] and stand["mark"] and stand["auf"] == 0 and stand["q"] == wort,
           "Blog-Suche: „%s“ (nur im Text) findet genau %s, mit markiertem Ausschnitt, ?q= in der Adresse (%s)" % (wort, ziel, stand))
    seite.fill("#blog-suche", "xqzvwk")
    seite.wait_for_selector(".blog-leer", timeout=5000)
    pruefe("xqzvwk" in seite.locator(".blog-leer").inner_text(), "Blog-Suche: Unsinnswort zeigt „Kein Beitrag zu …“")
    seite.click("#blog-suche-leeren")
    seite.wait_for_function("(n) => document.querySelectorAll('.blog-karte').length === n", arg=len(beitraege), timeout=5000)
    pruefe(seite.evaluate("() => [document.querySelectorAll('.ist-aufmacher').length, location.search, document.getElementById('blog-treffer').hidden]") == [1, "", True],
           "Blog-Suche: ✕ zeigt wieder alle Beiträge mit Aufmacher, ?q= weg")
    seite.goto(basis + "/blog.html?q=" + wort, wait_until="domcontentloaded")
    seite.wait_for_function("() => !document.getElementById('blog-treffer').hidden", timeout=8000)
    pruefe(seite.locator(".blog-karte").count() == 1 and seite.input_value("#blog-suche") == wort,
           "Blog-Suche: ?q=%s sucht gleich beim Laden" % wort)


def pruefe_blog(ctx, basis):
    """Blog (04.11.2026): blog.html zeigt jeden Beitrag aus blog.json als
    Kachel, ein Klick öffnet die Beitragsseite unter blog/, die ohne
    Fehler und 404 lädt (Pfade eine Ebene höher), und „Alle Beiträge"
    führt zurück. Die Kopfzeile bleibt auf 390 px in zwei Reihen."""
    print("\nBlog (blog.html, blog/<slug>.html):")
    with open(os.path.join(WURZEL, "blog.json"), encoding="utf-8") as f:
        beitraege = json.load(f)
    if not beitraege:
        ueberspringe("blog.json ist leer")
        return
    seite, probleme = seite_oeffnen(ctx, basis + "/blog.html", warten=".blog-karte")
    # Die Sprache gilt für den ganzen Kontext (localStorage): Andere
    # Prüfungen schalten auf EN, und eine deutsche Beitragsseite leitet bei
    # gewählter EN-Sprache zur englischen weiter (seit dem 10.11.2026).
    if seite.evaluate("() => localStorage.getItem('endurance-lang')") != "de":
        seite.evaluate("() => localStorage.setItem('endurance-lang', 'de')")
        seite.reload(wait_until="domcontentloaded")
        seite.wait_for_selector(".blog-karte", timeout=15000)
    pruefe_kopf(seite, "blog.html")
    pruefe(not probleme, "blog.html: lädt ohne Fehler (%s)" % ("; ".join(probleme[:3]) or "keine"))
    pruefe(seite.locator(".blog-karte").count() == len(beitraege),
           "blog.html: jeder Beitrag eine Kachel (%d von %d)" % (seite.locator(".blog-karte").count(), len(beitraege)))
    nav = seite.evaluate("() => Array.from(document.querySelectorAll('.site-nav .nav-link')).map(a => a.firstChild.textContent.trim())")
    pruefe(nav == ["Events", "Clubs", "Karte", "Blog"], "blog.html: Navigation Events – Clubs – Karte – Blog (%s)" % " – ".join(nav))
    reihen = seite.evaluate("() => Math.round(document.querySelector('.site-nav').getBoundingClientRect().top - document.querySelector('.brand').getBoundingClientRect().top)")
    pruefe(abs(reihen) <= 8, "blog.html: Menü steht neben der Marke, keine eigene Zeile (%+d px)" % reihen)
    pruefe_blog_suche(seite, basis, beitraege)
    seite.close()
    erster = sorted(beitraege, key=lambda b: b["datum"], reverse=True)[0]
    seite, probleme = seite_oeffnen(ctx, basis + "/blog/%s.html" % erster["slug"], warten=".beitrag h1")
    pruefe_kopf(seite, "Beitrag")
    pruefe(not probleme, "Beitrag: lädt ohne Fehler und ohne 404 (%s)" % ("; ".join(probleme[:3]) or "keine"))
    titel = seite.locator(".beitrag h1").inner_text().strip()
    pruefe(titel == erster["titel"], "Beitrag: Überschrift aus blog.json (%s)" % titel)
    hell = seite.evaluate("() => getComputedStyle(document.body).backgroundColor")
    pruefe(hell not in ("", "rgba(0, 0, 0, 0)"), "Beitrag: site.css geladen (Hintergrund %s)" % hell)
    seite.click("#blog-zurueck")
    seite.wait_for_selector(".blog-karte", timeout=15000)
    pruefe(seite.url.endswith("/blog.html"), "Beitrag: „Alle Beiträge“ führt zur Übersicht")

    # Englisch (10.11.2026, vom Nutzer: „Alles auf Englisch“): EN in der
    # Übersicht zeigt die englischen Titel und verlinkt blog/en/<slug>.html;
    # dort steht alles auf Englisch, DE führt zurück zur deutschen Fassung,
    # und wer EN gewählt hat, landet von der deutschen Adresse auf der
    # englischen.
    if not erster.get("titel_en"):
        ueberspringe("Blog englisch: der neueste Beitrag hat noch keine englische Fassung")
        seite.close()
        return
    seite.click('.lang-btn[data-lang="en"]')
    seite.wait_for_function("() => document.documentElement.lang === 'en'", timeout=5000)
    kachel = seite.evaluate("""() => { const a = document.querySelector('.blog-karte a');
        return { titel: a.querySelector('h3').textContent.trim(), href: a.getAttribute('href'),
                 hinweis: !document.getElementById('blog-sprache').hidden }; }""")
    pruefe(kachel["titel"] == erster["titel_en"] and kachel["href"] == "blog/en/%s.html" % erster["slug"],
           "Blog EN: Kachel mit englischem Titel, Link auf blog/en/ (%s)" % kachel)
    alle_en = all(b.get("titel_en") for b in beitraege)
    pruefe(kachel["hinweis"] != alle_en, "Blog EN: Hinweis „only in German“ nur, wenn ein Beitrag ohne englische Fassung ist")
    seite.close()
    seite, probleme = seite_oeffnen(ctx, basis + "/blog.html", warten=".blog-karte")
    seite.click(".blog-karte a")
    seite.wait_for_selector(".beitrag h1", timeout=15000)
    stand = seite.evaluate("""() => ({ url: location.pathname, lang: document.documentElement.lang,
        h1: document.querySelector('.beitrag h1').textContent.trim(),
        karte: document.getElementById('nav-map').textContent.trim(),
        zurueck: document.getElementById('blog-zurueck').textContent.trim(),
        aktiv: (document.querySelector('.lang-btn.active') || {}).textContent,
        hreflang: document.querySelectorAll('link[rel=alternate][hreflang]').length })""")
    pruefe(stand["url"].endswith("/blog/en/%s.html" % erster["slug"]) and stand["lang"] == "en"
           and stand["h1"] == erster["titel_en"] and stand["karte"] == "Map"
           and stand["zurueck"] == "← All articles" and stand["aktiv"] == "EN" and stand["hreflang"] == 3,
           "Blog EN: Beitragsseite englisch (%s)" % stand)
    pruefe(not probleme, "Blog EN: lädt ohne Fehler und ohne 404 (%s)" % ("; ".join(probleme[:3]) or "keine"))
    with seite.expect_navigation(timeout=10000):
        seite.click('.lang-btn[data-lang="de"]')
    seite.wait_for_selector(".beitrag h1", timeout=10000)
    titel = seite.locator(".beitrag h1").inner_text().strip()
    pruefe(seite.url.endswith("/blog/%s.html" % erster["slug"]) and titel == erster["titel"],
           "Blog: DE auf der englischen Seite führt zur deutschen Fassung (%s)" % seite.url)
    seite.evaluate("() => localStorage.setItem('endurance-lang', 'en')")
    seite.goto(basis + "/blog/%s.html" % erster["slug"], wait_until="domcontentloaded")
    seite.wait_for_url("**/blog/en/%s.html" % erster["slug"], timeout=10000)
    pruefe(seite.url.endswith("/blog/en/%s.html" % erster["slug"]),
           "Blog: mit gewählter Sprache EN führt die deutsche Adresse zur englischen (%s)" % seite.url)
    seite.evaluate("() => localStorage.setItem('endurance-lang', 'de')")
    seite.close()


def pruefe_clubs(ctx, basis):
    """Clubs (19.10.2026): clubs.html und der Schalter auf der Karte.

    Die Liste zeigt ohne Filter jeden Club aus clubs.json, ein Tippen
    öffnet die Box als Blatt (Escape schließt), der Sportart-Knopf
    filtert; die Karte zeigt mit ?ebene=clubs nur Club-Marker (Summe der
    Quadrate und Club-Bündel = Zahl der Clubs), „Events" schaltet sie
    wieder aus, ?club= öffnet die Box.
    """
    print("\nClubs (clubs.html, Schalter auf der Karte):")
    with open(os.path.join(WURZEL, "clubs.json"), encoding="utf-8") as f:
        clubs = json.load(f)
    # Sichtbar ist, was nicht zur Prüfung steht und noch einen Termin hat
    # (nur vergangene Einzeltermine = ausgeblendet, clubs.js loadClubs).
    # Wie clubs.js (termineImZeitraum): Ein Einzeltermin von HEUTE ist
    # vorbei, sobald seine Uhrzeit verstrichen ist – nach dem Datum allein
    # zählte der Test am Abend einen Club zu viel (16.11.2026, Social Run
    # Club Vienna um 18:30). Ortszeit wie im Browser des Tests.
    jetzt = datetime.datetime.now()
    heute, uhr = jetzt.date().isoformat(), jetzt.strftime("%H:%M")

    def vorbei(t):
        d = t.get("datum", "")
        return d < heute or (d == heute and bool(t.get("uhrzeit")) and t["uhrzeit"] < uhr)
    clubs = [c for c in clubs if not c.get("pruefung_offen")
             and not all(t.get("rhythmus") == "einmalig" and vorbei(t) for t in c.get("termine", []))]
    if not clubs:
        ueberspringe("clubs.json ist leer")
        return
    seite, probleme = seite_oeffnen(ctx, basis + "/clubs.html", warten=".club-karte")
    pruefe_kopf(seite, "clubs.html")
    pruefe(not probleme, "clubs.html: lädt ohne Fehler (%s)" % ("; ".join(probleme[:3]) or "keine"))
    karten = seite.locator(".club-karte").count()
    pruefe(karten == len(clubs), "clubs.html: jeder Club eine Kachel (%d von %d)" % (karten, len(clubs)))
    nav = seite.evaluate("() => Array.from(document.querySelectorAll('.site-nav .nav-link')).map(a => a.firstChild.textContent.trim())")
    pruefe(nav == ["Events", "Clubs", "Karte", "Blog"], "clubs.html: Navigation Events – Clubs – Karte – Blog (%s)" % " – ".join(nav))
    hinweis = seite.evaluate("() => { const h = document.getElementById('club-hinweis');"
                             " return h ? { text: h.textContent.trim(), sichtbar: h.getBoundingClientRect().height > 0 } : null; }")
    pruefe(bool(hinweis) and hinweis["sichtbar"] and "jede Woche neue Clubs" in hinweis["text"],
           "clubs.html: Hinweis „jede Woche neue Clubs“ neben der Zahl (%s)" % hinweis)
    zeilen = seite.evaluate("""() => ['club-hinweis-neu', 'club-hinweis-aenderung'].map(id => {
        const e = document.getElementById(id), r = e.getBoundingClientRect();
        return { text: e.textContent.trim(), oben: r.top, unten: r.bottom }; })""")
    pruefe(len(zeilen) == 2 and "kurzfristig ändern" in zeilen[1]["text"] and "Strava" in zeilen[1]["text"]
           and zeilen[1]["oben"] >= zeilen[0]["unten"] - 1,
           "clubs.html: darunter der Hinweis auf kurzfristige Änderungen (%s)" % [z["text"][:40] for z in zeilen])
    erster = seite.locator(".club-karte").first
    name = erster.locator(".ck-name").inner_text().strip()
    erster.click()
    seite.wait_for_selector(".club-seite-box .detail-panel h2", timeout=5000)
    box = seite.evaluate("() => ({ offen: document.body.classList.contains('club-offen'),"
                         " titel: (document.querySelector('.club-seite-box h2') || {}).textContent || '',"
                         " fakten: document.querySelectorAll('.club-seite-box dt').length })")
    pruefe(box["offen"] and box["titel"].strip() == name and box["fakten"] == 6,
           "clubs.html: Tippen öffnet die Box als Blatt mit sechs Fakten (%s)" % box)
    pruefe("club=" in seite.url, "clubs.html: der offene Club steht in der Adresse")
    seite.keyboard.press("Escape")
    seite.wait_for_timeout(200)
    pruefe(not seite.evaluate("() => document.body.classList.contains('club-offen')"), "clubs.html: Escape schließt das Blatt")
    # Breit (iPad quer, Rechner): die Angaben paarweise nebeneinander, ein
    # Paar mit mehr als zwei Zeilen untereinander (.breit, 04.11.2026).
    seite.set_viewport_size({"width": 1180, "height": 820})
    seite.wait_for_timeout(200)
    paare = {"nebeneinander": 0, "untereinander": 0, "zu_lang": []}
    for i in range(min(30, karten)):
        seite.locator(".club-karte").nth(i).click()
        seite.wait_for_timeout(80)
        r = seite.evaluate("""() => {
            const g = document.querySelector('.club-seite-box .club-grid');
            if (!g) return null;
            return { spalten: getComputedStyle(g).gridTemplateColumns.split(' ').length,
                     name: (document.querySelector('.club-seite-box h2') || {}).textContent,
                     fakten: Array.from(g.children).map(f => {
                       const dd = f.querySelector('dd');
                       return { breit: f.classList.contains('breit'),
                                zeilen: Math.round(dd.getBoundingClientRect().height / parseFloat(getComputedStyle(dd).lineHeight)) };
                     }) };
        }""")
        if not r or r["spalten"] != 2:
            paare["zu_lang"].append("keine zwei Spalten (%s)" % r)
            continue
        f = r["fakten"]
        for j in range(0, len(f), 2):
            if f[j]["breit"]:
                paare["untereinander"] += 1
            else:
                paare["nebeneinander"] += 1
                if max(x["zeilen"] for x in f[j:j + 2]) > 2:
                    paare["zu_lang"].append(r["name"])
    pruefe(not paare["zu_lang"] and paare["nebeneinander"] > 0 and paare["untereinander"] > 0,
           "clubs.html breit: kurze Angaben nebeneinander, lange untereinander (%s)" % paare)
    seite.set_viewport_size({"width": 390, "height": 844})
    seite.wait_for_timeout(200)
    art = clubs[0]["art"]
    seite.click("#seg-art .seg-btn[data-w='%s']" % art)
    seite.wait_for_timeout(200)
    arten = seite.evaluate("() => Array.from(document.querySelectorAll('.club-karte')).map(k => k.dataset.id)")
    soll = sorted(c["id"] for c in clubs if c["art"] == art)
    pruefe(sorted(arten) == soll, "clubs.html: Filter %s zeigt genau diese Clubs (%d)" % (art, len(soll)))
    pruefe("art=" in seite.url, "clubs.html: der Filter steht in der Adresse")
    seite.close()

    seite, probleme = seite_oeffnen(ctx, basis + "/karte.html?ebene=clubs", warten="#map")
    seite.wait_for_function("() => document.querySelectorAll('.club-pin, .club-bundle').length > 0", timeout=20000)
    seite.wait_for_timeout(1500)
    zahl = seite.evaluate("""() => {
        let n = document.querySelectorAll('.club-pin').length;
        document.querySelectorAll('.club-bundle').forEach(b => { n += parseInt(b.textContent, 10) || 0; });
        return { n, events: document.querySelectorAll('.cluster-badge, .marker-pin').length,
                 hinweis: document.getElementById('map-hint').textContent };
    }""")
    mit_ort = sum(1 for c in clubs if c.get("lat") is not None)
    pruefe(zahl["n"] == mit_ort and zahl["events"] == 0,
           "karte.html?ebene=clubs: nur Clubs, alle %d (%s)" % (mit_ort, zahl))
    pruefe(str(mit_ort) in zahl["hinweis"], "karte.html: die Legende zählt die Clubs (%s)" % zahl["hinweis"])
    pruefe(seite.locator("#wann-switch").is_visible(), "karte.html: „Wann“ für die Clubs sichtbar")
    seite.click("#ebene-switch .seg-btn[data-ebene='events']")
    seite.wait_for_timeout(600)
    danach = seite.evaluate("() => ({ clubs: document.querySelectorAll('.club-pin, .club-bundle').length,"
                            " events: document.querySelectorAll('.cluster-badge, .marker-pin').length })")
    pruefe(danach["clubs"] == 0 and danach["events"] > 0, "karte.html: „Events“ blendet die Clubs aus (%s)" % danach)
    pruefe(not seite.locator("#wann-switch").is_visible(), "karte.html: „Wann“ nur bei Clubs")
    pruefe(not probleme, "karte.html mit Clubs: lädt ohne Fehler (%s)" % ("; ".join(probleme[:3]) or "keine"))
    seite.close()

    c = next(x for x in clubs if x.get("lat") is not None)
    seite, probleme = seite_oeffnen(ctx, basis + "/karte.html?ebene=clubs&club=" + c["id"], warten="#map")
    seite.wait_for_selector("#map-details .detail-panel h2", timeout=20000)
    titel = seite.locator("#map-details .detail-panel h2").inner_text().strip()
    pruefe(titel == c["name"], "karte.html?club=: die Box zeigt den Club (%s)" % titel)
    seite.close()


def main() -> int:
    sichtbar = "--sichtbar" in sys.argv
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Playwright fehlt - Rauchtest übersprungen "
              "(pip install playwright && playwright install chromium).")
        return 0

    # Die kompakte Datenfassung liegt nicht im Repo (Pages-Workflow
    # erzeugt sie, .gitignore) - für den Rauchtest wird sie gebaut, damit
    # derselbe Weg geprüft wird, den die Seite live nimmt. Eine schon
    # vorhandene Datei bleibt danach stehen, eine hier erzeugte wird
    # wieder entfernt.
    web_daten = os.path.join(WURZEL, "events.web.json")
    web_daten_war_da = os.path.exists(web_daten)
    subprocess.run([sys.executable, os.path.join(WURZEL, "scripts", "build_web_data.py")],
                   check=True, capture_output=True)
    # Dasselbe für den Instagram-Freigabe-Plan (Dashboard-Karte).
    plan_datei = os.path.join(WURZEL, "marketing", "instagram", "plan.json")
    plan_war_da = os.path.exists(plan_datei)
    subprocess.run([sys.executable, os.path.join(WURZEL, "scripts", "insta_inhalte.py"),
                    "--plan", "14", "--json", plan_datei], check=True, capture_output=True)
    # Und der Wochenplan des Dashboards (Bereich „Was ansteht“), NACH dem
    # Instagram-Plan - er liest ihn.
    wochenplan_datei = os.path.join(WURZEL, "wochenplan.json")
    wochenplan_war_da = os.path.exists(wochenplan_datei)
    subprocess.run([sys.executable, os.path.join(WURZEL, "scripts", "wochenplan.py"),
                    "--json", wochenplan_datei], check=True, capture_output=True)
    srv, port = starte_server()
    basis = "http://127.0.0.1:%d" % port
    print("Rauchtest gegen %s (Handybreite 390 px)" % basis)
    pfad = finde_chromium()
    try:
        with sync_playwright() as pw:
            try:
                browser = pw.chromium.launch(
                    executable_path=pfad,
                    headless=not sichtbar,
                    # In der Sandbox blockt der Proxy die CDNs per TLS.
                    args=["--ignore-certificate-errors"])
            except Exception as ex:                      # noqa: BLE001
                print("Chromium lässt sich nicht starten - Rauchtest übersprungen.\n  %s"
                      % str(ex).splitlines()[0])
                return 0
            ctx = browser.new_context(viewport={"width": 390, "height": 844},
                                      is_mobile=True, has_touch=True)
            try:
                pruefe_liste(ctx, basis)
                pruefe_kacheln(ctx, basis)
                pruefe_chips_handy(ctx, basis)
                pruefe_plattformen(ctx, basis)
                pruefe_karte_ipad(browser, basis)
                pruefe_startseite(ctx, basis)
                pruefe_mastersuche(ctx, basis)
                pruefe_such_vorschlaege(ctx, basis)
                pruefe_datum_zweizeilig(ctx, basis)
                pruefe_gruppierung(ctx, basis)
                pruefe_fenster(ctx, basis)
                pruefe_teilen(ctx, basis)
                pruefe_instagram(ctx, basis)
                pruefe_fem(ctx, basis)
                pruefe_fehlendes_event(ctx, basis)
                pruefe_rechtsseiten(ctx, basis)
                pruefe_statistik(ctx, basis)
                pruefe_statistik_dashboard(ctx, basis)
                pruefe_abo(ctx, basis)
                pruefe_willkommen(ctx, basis)
                pruefe_tastatur(ctx, basis)
                pruefe_karte_und_rundweg(ctx, basis)
                pruefe_farbschema(ctx, basis)
                pruefe_wartung(ctx, basis)
                pruefe_clubs(ctx, basis)
                pruefe_clubs_neu(ctx, basis)
                pruefe_club_fehlt(ctx, basis)
                pruefe_club_ausrichtung(ctx, basis)
                pruefe_blog(ctx, basis)
                pruefe_datenrueckfall(ctx, basis, web_daten)
            finally:
                browser.close()
    finally:
        srv.shutdown()
        if not web_daten_war_da and os.path.exists(web_daten):
            os.remove(web_daten)
        if not plan_war_da and os.path.exists(plan_datei):
            os.remove(plan_datei)
        if not wochenplan_war_da and os.path.exists(wochenplan_datei):
            os.remove(wochenplan_datei)

    schlecht = [t for ok, t in ergebnisse if not ok]
    print("\n%d Prüfungen, %d übersprungen" % (len(ergebnisse), len(uebersprungen)))
    if schlecht:
        print("❌ %d Prüfung(en) fehlgeschlagen:" % len(schlecht))
        for t in schlecht:
            print("   - " + t)
        return 1
    print("✅ Rauchtest bestanden.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
