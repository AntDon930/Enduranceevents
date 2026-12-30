/* Zuhause - „Dokumente erstellen“ für die Hausverwaltung: Aushänge fürs Treppenhaus aus Vorlagen.
 * Ein Aushang ist eine Bekanntmachung: Alle im Haus lesen ihn in der App, gedruckt hängt er im Treppenhaus.
 *
 * Das Blatt wird einmal als Liste von Texten, Flächen und Zeichen gesetzt (bogen) und daraus zweimal ausgegeben, als Vorschau (SVG) und
 * als PDF. So sieht der Druck genau aus wie auf dem Bildschirm. `x` sind die Bausteine aus app.js. */
(function () {
  'use strict';
  const D = window.ZuhauseDaten, R = window.ZuhauseRechte, BLAU = '#03203D', STEIN = '#639CC5', HELL = '#E7F0F6', ROT = '#D3262A', GRAU = '#4A5F70', WEISS = '#FFFFFF';
  /* Zeichen in einem Feld von 24 mal 24, nur M, L, C und Z mit absoluten Werten, damit PDF und SVG denselben Weg nehmen. */
  const kreis = (x, y, r) => { const k = r * .5523; return ['M', x + r, y, 'C', x + r, y + k, x + k, y + r, x, y + r, 'C', x - k, y + r, x - r, y + k, x - r, y, 'C', x - r, y - k, x - k, y - r, x, y - r, 'C', x + k, y - r, x + r, y - k, x + r, y, 'Z']; };
  const ZEICHEN = {
    tuer: ['M', 6, 21, 'L', 6, 3, 'L', 18, 3, 'L', 18, 21, 'M', 3, 21, 'L', 21, 21].concat(kreis(14.8, 12, .7)),
    paket: ['M', 3.5, 7.5, 'L', 12, 3, 'L', 20.5, 7.5, 'L', 20.5, 16.5, 'L', 12, 21, 'L', 3.5, 16.5, 'Z', 'M', 3.5, 7.5, 'L', 12, 12, 'L', 20.5, 7.5, 'M', 12, 12, 'L', 12, 21],
    tonne: ['M', 4, 6.5, 'L', 20, 6.5, 'M', 9, 6.5, 'L', 9, 3.5, 'L', 15, 3.5, 'L', 15, 6.5, 'M', 5.8, 6.5, 'L', 7, 21, 'L', 17, 21, 'L', 18.2, 6.5, 'M', 10, 10.5, 'L', 10.4, 17, 'M', 14, 10.5, 'L', 13.6, 17],
    flamme: ['M', 12, 2.5, 'C', 12.5, 6, 18, 9, 18, 14.500, 'C', 18, 18.500, 15.300, 21.500, 12, 21.500, 'C', 8.700, 21.500, 6, 18.500, 6, 14.500, 'C', 6, 12, 7.500, 10, 8.800, 8.800, 'C', 9.200, 10.500, 10, 11.300, 10.800, 11.500, 'C', 10.500, 8.500, 10.500, 5, 12, 2.5, 'Z'],
    termin: ['M', 4, 5.5, 'L', 20, 5.5, 'L', 20, 20.5, 'L', 4, 20.5, 'Z', 'M', 4, 10, 'L', 20, 10, 'M', 8, 3, 'L', 8, 7, 'M', 16, 3, 'L', 16, 7, 'M', 8.5, 15.2, 'L', 11, 17.6, 'L', 15.8, 13],
    tropfen: ['M', 12, 3, 'C', 15.5, 7.5, 18.5, 11, 18.5, 14.8, 'C', 18.5, 18.5, 15.6, 21, 12, 21, 'C', 8.4, 21, 5.5, 18.5, 5.5, 14.8, 'C', 5.5, 11, 8.5, 7.5, 12, 3, 'Z', 'M', 4, 4, 'L', 20, 20.5],
    mond: ['M', 20, 14.5, 'C', 18.8, 18.6, 15.2, 21, 11.5, 21, 'C', 6.8, 21, 3, 17.2, 3, 12.5, 'C', 3, 8.5, 5.6, 5.2, 9.5, 4, 'C', 8.6, 9.5, 12.800, 15, 20, 14.5, 'Z'],
    werkzeug: ['M', 14.5, 3.5, 'L', 20.5, 9.5, 'L', 17.5, 12.5, 'L', 11.5, 6.5, 'Z', 'M', 13.6, 8.6, 'L', 3.8, 18.4, 'L', 5.6, 20.2, 'L', 15.4, 10.4],
    info: kreis(12, 12, 9).concat(['M', 12, 11, 'L', 12, 16.5], kreis(12, 7.6, .5))
  };
  const HAUS = [[['M', 14, 31, 'L', 32, 16, 'L', 50, 31, 'L', 50, 49, 'L', 14, 49, 'Z'], WEISS, 0], [['M', 10, 33, 'L', 32, 14, 'L', 54, 33], STEIN, 5], [['M', 27, 49, 'L', 27, 37, 'L', 37, 37, 'L', 37, 49, 'Z'], '#EB2F33', 0]];

  /* Eigene Texte. Zeilen mit „- “ werden Punkte. `termin`: Der Aushang nennt einen Tag und eine Uhrzeit. */
  const VORLAGEN = {
    tuer: { name: 'Haustür schließen', bild: 'tuer', titel: 'Bitte die Haustür schließen', text: 'Eine offene Haustür lädt Fremde ein. Helfen Sie mit, dass sich im Haus alle sicher fühlen.\n\n- Tür nach dem Hinein- und Hinausgehen ins Schloss ziehen\n- Die Tür nicht verkeilen und das Schloss nicht feststellen\n- Niemanden einlassen, den Sie nicht kennen\n\nSchließt die Tür nicht richtig? Dann melden Sie es uns bitte in der App.', titelEn: 'Please keep the front door closed', textEn: 'An open front door invites strangers. Please help to keep everyone in the building safe.\n\n- Pull the door shut when you come and go\n- Do not wedge the door open or lock the latch back\n- Do not let in people you do not know' },
    paket: { name: 'Pakete im Eingang', bild: 'paket', titel: 'Pakete bitte zeitnah abholen', text: 'Im Eingang stehen oft viele Pakete. Sie versperren den Weg und beschädigen die Wände.\n\n- Eigene Pakete bitte noch am selben Tag mitnehmen\n- Kartons nicht im Eingang zurücklassen\n- Wer länger weg ist, bittet am besten jemanden aus dem Haus um Hilfe\n\nDanke, dass Sie den Eingang für alle frei halten.', titelEn: 'Please collect your parcels promptly', textEn: 'Parcels in the entrance block the way and damage the walls.\n\n- Please take your parcels with you the same day\n- Do not leave empty boxes in the entrance' },
    muell: { name: 'Mülltrennung', bild: 'tonne', titel: 'Müll bitte richtig trennen', text: 'Falsch befüllte Tonnen werden nicht geleert. Die Mehrkosten zahlen am Ende alle im Haus.\n\n- Bioabfall: nur Küchen- und Gartenabfälle, keine Plastiktüten, auch keine kompostierbaren\n- Papier: Kartons bitte zerkleinern\n- Restmüll: alles, was sich nicht trennen lässt\n- Sperrmüll und Elektrogeräte gehören zum Wertstoffhof\n\nBitte nichts neben die Tonnen stellen. Danke für Ihre Mithilfe.', titelEn: 'Please sort your waste correctly', textEn: 'Bins with the wrong contents are not emptied. Everyone in the building pays the extra cost.\n\n- Organic waste: kitchen and garden waste only, no plastic bags\n- Paper: please flatten boxes\n- Bulky waste and electrical items go to the recycling centre' },
    brand: { name: 'Rettungswege freihalten', bild: 'flamme', dringend: true, titel: 'Rettungswege freihalten', text: 'Bei einem Brand sind Treppenhaus und Flure der einzige Weg nach draußen, auch für die Feuerwehr. Dort darf nichts stehen.\n\nBitte entfernen Sie sofort:\n- Schuhe, Schuhregale und Garderoben\n- Möbel, Kartons und Dekoration\n- Fahrräder, Roller und Kinderwagen, die den Weg verengen\n\nVielen Dank. Es geht um die Sicherheit von allen im Haus.', titelEn: 'Keep escape routes clear', textEn: 'In a fire, the stairs and hallways are the only way out. Nothing may be left there.\n\n- Remove shoes, shelves, furniture and boxes\n- Remove bicycles, scooters and prams that narrow the way' },
    termin: { name: 'Handwerker kommt', bild: 'termin', termin: true, titel: 'Der Schornsteinfeger kommt', text: 'Der Schornsteinfeger prüft Thermen, Öfen und Abgaswege. Diese Prüfung ist gesetzlich vorgeschrieben.\n\n- Bitte seien Sie zu Hause oder geben Sie den Schlüssel jemandem im Haus\n- Bitte machen Sie den Zugang zur Therme und zum Ofen frei\n\nPasst der Termin nicht? Dann sagen Sie uns bitte rechtzeitig Bescheid.', titelEn: 'The chimney sweep is coming', textEn: 'The chimney sweep will check boilers, stoves and flues. This inspection is required by law.\n\n- Please be at home or leave your key with a neighbour\n- Please clear access to your boiler and stove' },
    wasser: { name: 'Wasser abgestellt', bild: 'tropfen', termin: true, dringend: true, titel: 'Das Wasser wird abgestellt', text: 'Wegen Arbeiten an der Leitung gibt es in dieser Zeit kein Wasser.\n\n- Bitte alle Wasserhähne schließen\n- Waschmaschine und Spülmaschine vorher ausschalten\n- Einen kleinen Vorrat an Wasser bereitstellen\n\nDanach kann das Wasser kurz trüb sein. Lassen Sie es dann ein paar Minuten laufen.', titelEn: 'The water will be turned off', textEn: 'There will be no water during this time because of work on the pipes.\n\n- Please close all taps\n- Turn off washing machines and dishwashers beforehand' },
    arbeiten: { name: 'Bauarbeiten', bild: 'werkzeug', termin: true, titel: 'Bauarbeiten im Haus', text: 'Im Haus wird gearbeitet. Es kann laut und staubig werden.\n\n- Bitte halten Sie Fenster und Türen in dieser Zeit geschlossen\n- Bitte lassen Sie den Eingang für das Material frei\n\nWir bemühen uns, dass alles schnell fertig wird. Danke für Ihre Geduld.', titelEn: 'Construction work in the building', textEn: 'Work is being carried out in the building. It may be noisy and dusty.\n\n- Please keep windows and doors closed during this time' },
    ruhe: { name: 'Ruhezeiten', bild: 'mond', titel: 'Bitte Rücksicht nehmen', text: 'Im Haus wohnen viele Menschen eng zusammen. Bitte achten Sie auf die Ruhezeiten.\n\n- Von 22 bis 6 Uhr ist Nachtruhe\n- An Sonn- und Feiertagen bitte nicht bohren oder hämmern\n- Musik und Fernseher auf Zimmerlautstärke stellen\n\nFeiern Sie? Ein kurzer Zettel an die Nachbarn hilft.', titelEn: 'Please be considerate', textEn: 'Many people live close together here. Please respect the quiet hours.\n\n- Quiet hours are from 10 pm to 6 am\n- No drilling or hammering on Sundays and public holidays' },
    frei: { name: 'Eigener Text', bild: 'info', titel: '', text: '', titelEn: '', textEn: '' }
  };

  /* ---------- Das Blatt ---------- */
  const stift = document.createElement('canvas').getContext('2d'), breite = (t, g, fett) => { stift.font = (fett ? 'bold ' : '') + g + 'px Helvetica, Arial, sans-serif'; return stift.measureText(t).width; }, rund = (n) => Math.round(n * 100) / 100;
  function umbrich(t, g, fett, weit) { const aus = []; let z = ''; String(t).split(/\s+/).filter(Boolean).forEach((w) => { const n = z ? z + ' ' + w : w; if (z && breite(n, g, fett) > weit) { aus.push(z); z = w; } else z = n; }); return z ? aus.concat(z) : aus; }
  const rechteck = (x, y, b, h) => ['M', x, y, 'L', x + b, y, 'L', x + b, y + h, 'L', x, y + h, 'Z'];
  /* Alle Maße von oben links in Punkten, A4 ist 595 mal 842. Passt der Text nicht, wird die Schrift kleiner, bis alles auf eine Seite geht. */
  function bogen(a, h, firma, fuss) {
    let aus; for (let g = 19; g >= 8; g -= .5) { aus = setze(a, h, firma, fuss, g); if (aus.ende <= 762) break; } return aus;
  }
  function setze(a, h, firma, fuss, g) {
    const el = [], L = 56, B = 483, form = (weg, farbe, strich, x, y, s) => el.push({ weg: weg, farbe: farbe, strich: strich, x: x || 0, y: y || 0, s: s || 1 }), schrift = (t, x, y, gr, fett, farbe) => el.push({ t: t, x: x, y: y, g: gr, fett: fett, farbe: farbe || BLAU });
    form(rechteck(0, 0, 595, 84), BLAU); HAUS.forEach((q) => form(q[0], q[1], q[2], L - 8, 14, .88)); schrift(firma.name, L + 56, 50, 20, true, WEISS);
    if (a.dringend) { const w = 'Wichtig', b = breite(w, 13, true); form(rechteck(539 - b - 24, 28, b + 24, 28), ROT); schrift(w, 539 - b - 12, 46.5, 13, true, WEISS); }
    schrift('An alle im Haus ' + h.strasse + ' ' + h.nr, L, 116, 12, true, GRAU);
    const bild = ZEICHEN[a.bild] || ZEICHEN.info, mitBild = 78; let gr = 38, zeilen; do { zeilen = umbrich(a.titel || 'Überschrift', gr, true, B - mitBild); gr -= 1; } while (gr > 17 && (zeilen.length > 2 || zeilen.some((z) => breite(z, gr + 1, true) > B - mitBild))); gr += 1;
    const oben = 138, hoch = Math.max(64, zeilen.length * gr * 1.18); form(rechteck(L, oben + (hoch - 60) / 2, 60, 60), HELL); form(bild, a.dringend ? ROT : BLAU, 1.5 * 1.75, L + 9, oben + (hoch - 60) / 2 + 9, 1.75);
    zeilen.forEach((z, i) => schrift(z, L + mitBild, oben + (hoch - zeilen.length * gr * 1.18) / 2 + gr * .92 + i * gr * 1.18, gr, true)); let y = oben + hoch + 20;
    const t = a.termin;
    if (t && t.tag) {
      const angaben = [['Wohnungen', t.betrifft], ['Wer kommt', t.wer], ['Fragen an', t.tel]].filter((q) => q[1]).map((q) => [q[0], umbrich(q[1], 13, false, B - 130)]), hk = 74 + angaben.reduce((n, q) => n + q[1].length * 18, 0) + (angaben.length ? 6 : 0);
      form(rechteck(L, y, B, hk), HELL); form(rechteck(L, y, 5, hk), a.dringend ? ROT : STEIN);
      const tag = new Date(t.tag + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); schrift(tag, L + 22, y + 32, 22, true); schrift(t.von ? (t.bis ? t.von + ' bis ' + t.bis + ' Uhr' : 'ab ' + t.von + ' Uhr') : 'ganztägig', L + 22, y + 57, 17, true, a.dringend ? ROT : BLAU);
      let ya = y + 80; angaben.forEach((q) => { schrift(q[0], L + 22, ya, 12, false, GRAU); q[1].forEach((z) => { schrift(z, L + 108, ya, 13, true); ya += 18; }); }); y += hk + 20;
    }
    const absaetze = (text, gr1) => { y += gr1 * .3; String(text || '').split('\n').forEach((zeile) => { const z0 = zeile.trim(); if (!z0) { y += gr1 * .55; return; } const punkt = /^[-•]\s*/.test(z0), z = z0.replace(/^[-•]\s*/, ''), ein = punkt ? 18 : 0; umbrich(z, gr1, false, B - ein).forEach((q, i) => { y += gr1 * 1.38; if (punkt && !i) form(kreis(L + 5, y - gr1 * .3, 2.6), a.dringend ? ROT : STEIN); schrift(q, L + ein, y, gr1); }); if (punkt) y += gr1 * .22; }); };
    absaetze(a.text, g);
    if (a.titelEn || a.textEn) { y += g * 1.5; form(rechteck(L, y, B, 1), '#C9DCE9'); y += g * .5; if (a.titelEn) umbrich(a.titelEn, g * 1.15, true, B).forEach((q) => { y += g * 1.5; schrift(q, L, y, rund(g * 1.15), true); }); absaetze(a.textEn, rund(g * .88)); }
    const ende = y; form(rechteck(L, 780, B, 1.2), STEIN); schrift(firma.name, L, 798, 10, true); schrift(firma.kontakt, L, 812, 9, false, GRAU); schrift(fuss, L, 825, 7.5, false, GRAU);
    return { el: el, ende: ende };
  }
  /* PDF rechnet von unten links, SVG von oben links. */
  const alsPdf = (el) => el.map((e) => { if (e.t !== undefined) return { t: e.t, x: rund(e.x), y: rund(842 - e.y), g: e.g, fett: e.fett, farbe: e.farbe }; const aus = []; let i = 0; while (i < e.weg.length) { const k = e.weg[i]; i += 1; const n = { M: 2, L: 2, C: 6, Z: 0 }[k]; for (let j = 0; j < n; j += 2) aus.push(rund(e.x + e.weg[i + j] * e.s), rund(842 - e.y - e.weg[i + j + 1] * e.s)); i += n; aus.push({ M: 'm', L: 'l', C: 'c', Z: 'h' }[k]); } return { weg: aus.join(' '), farbe: e.farbe, strich: e.strich ? rund(e.strich * (e.s === .88 ? .88 : 1)) : 0 }; });

  window.ZuhauseAushang = function (x) {
    const esc = x.esc, finde = x.finde, darf = () => R.verwalten(x.ich), kurz = (d) => x.datum(d);
    const alsSvg = (el, titel) => '<svg class="aushangblatt" viewBox="0 0 595 842" role="img" aria-label="' + esc(titel) + '" font-family="Helvetica, Arial, sans-serif"><rect width="595" height="842" fill="#fff"/>' + el.map((e) => (e.t !== undefined ? '<text x="' + rund(e.x) + '" y="' + rund(e.y) + '" font-size="' + e.g + '"' + (e.fett ? ' font-weight="700"' : '') + ' fill="' + e.farbe + '">' + esc(e.t) + '</text>' : '<path transform="translate(' + rund(e.x) + ' ' + rund(e.y) + ') scale(' + e.s + ')" d="' + e.weg.map((q) => (typeof q === 'number' ? rund(q) : q)).join(' ') + '"' + (e.strich ? ' fill="none" stroke="' + e.farbe + '" stroke-width="' + rund(e.strich / (e.s === .88 ? 1 : e.s)) + '" stroke-linecap="round" stroke-linejoin="round"' : ' fill="' + e.farbe + '"') + '/>')).join('') + '</svg>';
    const firma = () => { const v = x.S.personen.find((p) => p.rolle === 'verwaltung') || {}; return { name: v.firma || D.FIRMA.name, kontakt: [v.anschrift, v.tel, v.mail].filter(Boolean).join(' · ') }; };
    const fuss = (am, bis) => 'Ausgehängt am ' + kurz(am) + (bis ? ', bitte hängen lassen bis ' + kurz(bis) : '') + (x.nachweis ? ' · ' + x.nachweis : ''), blatt = (a, h, am, bis) => bogen(a, h, firma(), fuss(am, bis));
    const alle = () => x.S.dokumente.filter((d) => d.aushang), haengt = (d) => !d.bis || d.bis >= x.heute();

    /* ---------- Seiten ---------- */
    function seite(vorlage, hId, bezug) {
      if (!darf()) return null; if (vorlage) return bearbeiten(vorlage, hId, bezug);
      const zeile = (d) => '<button type="button" class="zeile" data-a="dokument" data-id="' + esc(d.id) + '">' + zeichenBild(d.aushang.bild) + '<div><b>' + esc(d.aushang.titel) + '</b><small>' + esc(x.hausName(finde(x.S.haeuser, d.haus)) + ' · seit ' + kurz(d.datum) + (d.bis ? (haengt(d) ? ', bis ' : ', abgelaufen am ') + kurz(d.bis) : '')) + '</small></div>' + x.I.weiter + '</button>';
      const da = alle().sort((a, b) => (a.datum < b.datum ? 1 : -1)), auf = da.filter(haengt), alt = da.filter((d) => !haengt(d)), geld = R.recht(x.S, x.ich, 'geld');
      const versammlungen = x.S.termine.filter((t) => t.titel === 'Eigentümerversammlung' && t.start > x.jetzt() && R.weg(x.S, x.ich, t.haus)).sort((a, b) => (a.start < b.start ? -1 : 1));
      const weg = (href, bild, titel, unter) => '<a class="zeile" href="' + href + '">' + bild + '<div><b>' + esc(titel) + '</b><small>' + esc(unter) + '</small></div>' + x.I.weiter + '</a>';
      return x.seite('Dokumente erstellen', 'Vorlage wählen, anpassen, aushängen') +
        x.abschnitt('Aushang fürs Treppenhaus', '<ul class="kacheln viele vorlagen">' + Object.keys(VORLAGEN).map((k) => '<li><a href="#/erstellen/' + k + '"><span class="kachel">' + zeichenBild(VORLAGEN[k].bild) + '</span><b>' + esc(VORLAGEN[k].name) + '</b></a></li>').join('') + '</ul>') +
        '<div class="spalten"><div>' + x.abschnitt('Hängt gerade', x.liste(auf.map(zeile), 'Noch kein Aushang.')) + (alt.length ? '<section><details class="weitere"><summary>Abgelaufene Aushänge (' + alt.length + ')</summary>' + x.liste(alt.map(zeile), '') + '</details></section>' : '') + '</div><div>' +
        x.abschnitt('Entsteht aus den Daten', x.liste(versammlungen.map((t) => weg('#/weg/' + esc(t.haus) + '/versammlung/' + esc(t.id), x.I.kalender, 'Einladung zur Versammlung', x.hausName(finde(x.S.haeuser, t.haus)) + ', ' + kurz(t.start))).concat(geld ? x.S.haeuser.filter((h) => h.weg).map((h) => weg('#/weg/' + esc(h.id) + '/abrechnung', x.I.abrechnung, 'Jahresabrechnung', x.hausName(h))) : []).concat(geld ? x.S.haeuser.map((h) => weg('#/weg/' + esc(h.id) + '/nebenkosten', x.I.abrechnung, 'Nebenkostenabrechnungen', x.hausName(h))) : []), 'Gerade nichts.')) + '</div></div>';
    }
    const zeichenBild = (k) => { const z = ZEICHEN[k] || ZEICHEN.info; return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="' + z.map((q) => (typeof q === 'number' ? rund(q) : q)).join(' ') + '"/></svg>'; };
    const plusMinuten = (start, n) => { const t = Object.assign({}, { start: start, minuten: n }); return D.terminEnde(t).slice(11); };
    /* Kennung am Ende: ein vorhandener Termin oder ein Aushang, der geändert wird. */
    function start(vorlage, hId, bezug) {
      const v = VORLAGEN[vorlage]; if (!v) return null; const d = bezug && finde(x.S.dokumente, bezug), t = bezug && finde(x.S.termine, bezug);
      if (d && d.aushang) return Object.assign({ aendern: d.id, bis: d.bis || '', haus: d.haus, en: !!(d.aushang.titelEn || d.aushang.textEn) }, d.aushang, d.aushang.titelEn || d.aushang.textEn ? {} : { titelEn: v.titelEn, textEn: v.textEn });
      const a = { vorlage: vorlage, bild: v.bild, dringend: !!v.dringend, titel: v.titel, text: v.text, titelEn: v.titelEn, textEn: v.textEn, haus: hId || (x.S.haeuser.length === 1 ? x.S.haeuser[0].id : ''), bis: '', en: false };
      if (v.termin) a.termin = { tag: '', von: '', bis: '', betrifft: 'Alle Wohnungen', wer: '', tel: '' };
      if (t && !t.eigen) {
        const p = finde(x.S.personen, t.handwerker), e = D.ERKLAERT.find((q) => q[0].test(t.titel)); a.ausTermin = t.id; a.haus = t.haus; a.termin = { tag: t.start.slice(0, 10), von: t.start.slice(11, 16), bis: plusMinuten(t.start, t.minuten), betrifft: t.fuer === 'mieter' ? t.ort && /wohnung/i.test(t.ort) ? t.ort.replace(/^In allen/, 'Alle').replace(/^Alle Wohnungen mit/, 'Alle Wohnungen mit') : 'Alle Wohnungen' : '', wer: p ? x.firmaVon(p) : '', tel: '' }; a.bis = a.termin.tag;
        if (!/schornstein/i.test(t.titel)) { a.titel = t.titel; a.text = [e ? e[1] : '', t.text, t.fuer === 'mieter' ? 'Bitte seien Sie zu Hause oder geben Sie den Schlüssel jemandem im Haus.\n\nPasst der Termin nicht? Dann sagen Sie uns bitte rechtzeitig Bescheid.' : 'Sie müssen dafür nicht zu Hause sein.'].filter(Boolean).join('\n\n'); a.titelEn = ''; a.textEn = ''; }
      }
      return a;
    }
    let entwurf = null;
    function bearbeiten(vorlage, hId, bezug) {
      if (hId && !finde(x.S.haeuser, hId)) return null; const a = start(vorlage, hId, bezug); if (!a || (bezug && !a.aendern && !a.ausTermin)) return null; const v = VORLAGEN[vorlage], t = a.termin; entwurf = a;
      const f = x.feld, firmen = [['', 'Nicht nennen']].concat(x.S.personen.filter((p) => p.rolle === 'handwerker').map((p) => [x.firmaVon(p), x.firmaVon(p)])); if (t && t.wer && !firmen.some((q) => q[0] === t.wer)) firmen.push([t.wer, t.wer]);
      const mitHausmeister = x.S.haeuser.some((h) => h.hausmeister);
      return x.zurueck('#/erstellen', 'Dokumente erstellen') + x.seite(a.aendern ? 'Aushang ändern' : 'Aushang: ' + v.name, 'Die Vorschau zeigt, wie er gedruckt aussieht', x.werkzeuge('aushang-pdf', 'entwurf')) +
        '<div class="aushang"><form id="aushangform" novalidate>' + (a.aendern ? '' : f({ n: 'haus', typ: 'wahl', label: 'Haus', opt: (a.haus ? [] : [['', 'Bitte wählen']]).concat(x.S.haeuser.map((h) => [h.id, x.hausName(h)])).concat(x.S.haeuser.length > 1 && !a.ausTermin ? [['alle', 'Alle Häuser']] : []), wert: a.haus })) +
        f({ n: 'titel', label: 'Überschrift', wert: a.titel }) + (t ? '<div class="nebeneinander">' + f({ n: 'tag', typ: 'date', label: 'Tag', wert: t.tag }) + f({ n: 'von', typ: 'time', label: 'Von', wert: t.von }) + f({ n: 'bisUhr', typ: 'time', label: 'Bis', wert: t.bis }) + '</div>' + f({ n: 'betrifft', label: 'Welche Wohnungen?', wert: t.betrifft }) + f({ n: 'wer', typ: 'wahl', label: 'Wer kommt?', opt: firmen, wert: t.wer }) + f({ n: 'tel', label: 'Fragen an', wert: t.tel, hilfe: 'Zum Beispiel eine Telefonnummer. Leer lassen, dann stehen unten nur unsere Kontaktdaten.' }) : '') +
        f({ n: 'text', typ: 'lang', label: 'Text', wert: a.text, hilfe: 'Zeilen mit einem Strich am Anfang werden Punkte.' }) + f({ n: 'dringend', typ: 'haken', label: 'Rot als „Wichtig“ kennzeichnen', wert: a.dringend }) +
        f({ n: 'en', typ: 'haken', label: 'Auch auf Englisch', wert: a.en }) + f({ n: 'titelEn', label: 'Überschrift auf Englisch', wert: a.titelEn, versteckt: !a.en }) + f({ n: 'textEn', typ: 'lang', label: 'Text auf Englisch', wert: a.textEn, versteckt: !a.en }) +
        f({ n: 'bis', typ: 'date', label: 'Hängt bis', wert: a.bis, hilfe: 'Freiwillig. Danach verschwindet er in der App von selbst.' }) + (t && !a.ausTermin && !a.aendern ? f({ n: 'eintragen', typ: 'haken', label: 'Auch als Termin für die Mieter/innen eintragen', wert: true }) : '') + (mitHausmeister && !a.aendern ? f({ n: 'hm', typ: 'haken', label: 'Hausmeister soll ihn aufhängen', wert: true }) : '') +
        '<p class="fehler" role="alert" hidden></p>' + x.knopf('aushang-fertig', a.aendern ? 'Speichern' : 'Veröffentlichen', { id: a.aendern || '' }) + '<p class="klein leise">Alle im Haus sehen den Aushang danach auch in der App unter Dokumente.</p></form><div class="aushangvorschau" id="aushangvorschau">' + vorschau(a) + '</div></div>';
    }
    const musterhaus = (id) => finde(x.S.haeuser, id) || Object.assign({}, x.S.haeuser[0]);
    const vorschau = (a) => { const b = blatt(a.en ? a : Object.assign({}, a, { titelEn: '', textEn: '' }), musterhaus(a.haus), x.heute(), a.bis); return alsSvg(b.el, 'Vorschau: ' + a.titel) + (b.ende > 762 ? '<p class="rot-text">Der Text ist zu lang für eine Seite.</p>' : ''); };
    /* Liest das Formular in den Entwurf. */
    function lies() {
      const e = document.getElementById('aushangform'); if (!e || !entwurf) return null; const w = (n) => (e.elements[n] ? e.elements[n].value.trim() : ''), an = (n) => !!(e.elements[n] && e.elements[n].checked);
      Object.assign(entwurf, { titel: w('titel'), text: e.elements.text.value.replace(/\s+$/, ''), dringend: an('dringend'), en: an('en'), titelEn: w('titelEn'), textEn: w('textEn'), bis: w('bis'), eintragen: an('eintragen'), hm: an('hm') }); if (e.elements.haus) entwurf.haus = w('haus');
      if (entwurf.termin) entwurf.termin = { tag: w('tag'), von: w('von'), bis: w('bisUhr'), betrifft: w('betrifft'), wer: w('wer'), tel: w('tel') };
      return entwurf;
    }
    document.addEventListener('input', (ev) => {
      if (!ev.target.closest || !ev.target.closest('#aushangform')) return; const a = lies(), form = document.getElementById('aushangform'); if (!a) return; form.querySelector('.fehler').hidden = true;
      ['titelEn', 'textEn'].forEach((k) => { form.querySelector('[data-feld=' + k + ']').hidden = !a.en; }); document.getElementById('aushangvorschau').innerHTML = vorschau(a);
    });
    document.addEventListener('submit', (ev) => { if (ev.target.id === 'aushangform') ev.preventDefault(); });

    /* Der gespeicherte Teil eines Aushangs, ohne die Angaben zur Verteilung. */
    const kern = (a) => ({ vorlage: a.vorlage, bild: a.bild, dringend: a.dringend || undefined, titel: a.titel, text: a.text, titelEn: a.en ? a.titelEn : undefined, textEn: a.en ? a.textEn : undefined, termin: a.termin });
    const pdfVon = (a, h, am, bis) => D.pdf(a.titel || 'Aushang', alsPdf(blatt(a, h, am, bis).el));
    const A = {
      'aushang-pdf'(id) {
        if (id === 'entwurf') { const a = darf() && lies(); if (a) x.alsDatei(pdfVon(kern(a), musterhaus(a.haus), x.heute(), a.bis), 'Aushang-' + x.dateiname(a.titel || 'Entwurf') + '.pdf'); return; }
        const d = finde(x.S.dokumente, id), h = d && finde(x.S.haeuser, d.haus); if (!d || !d.aushang || !R.dokument(x.S, x.ich, d)) return; x.alsDatei(pdfVon(d.aushang, h, d.datum, d.bis), 'Aushang-' + x.dateiname(d.aushang.titel + '-' + x.hausName(h)) + '.pdf');
      },
      'aushang-fertig'() {
        const a = darf() && lies(), form = document.getElementById('aushangform'); if (!a) return; const sag = (t) => { const f = form.querySelector('.fehler'); f.textContent = t; f.hidden = false; f.scrollIntoView({ block: 'nearest' }); }, t = a.termin;
        if (!a.aendern && !a.haus) return sag('Bitte ein Haus wählen.'); if (!a.titel) return sag('Bitte eine Überschrift eintragen.'); if (!a.text && !t) return sag('Bitte einen Text eintragen.');
        if (t) { if (!t.tag) return sag('Bitte den Tag eintragen.'); if (t.tag < x.heute() && !a.aendern) return sag('Dieser Tag liegt in der Vergangenheit.'); if (t.von && t.bis && t.bis <= t.von) return sag('Das Ende liegt vor dem Beginn.'); if (a.eintragen && !t.von) return sag('Für den Termin in der App fehlt der Beginn.'); }
        if (a.bis && a.bis < x.heute()) return sag('„Hängt bis“ liegt in der Vergangenheit.'); if (blatt(kern(a), musterhaus(a.haus), x.heute(), a.bis).ende > 762) return sag('Der Text ist zu lang für eine Seite. Bitte kürzen.');
        if (a.aendern) { x.aendern(() => { const d = finde(x.S.dokumente, a.aendern); if (d) Object.assign(d, { aushang: kern(a), titel: 'Aushang: ' + a.titel, bis: a.bis || undefined }); }, 'Gespeichert. Bitte im Treppenhaus austauschen.', '#/erstellen'); return; }
        const hs = a.haus === 'alle' ? x.S.haeuser : [finde(x.S.haeuser, a.haus)], person = x.S.personen.find((p) => p.rolle === 'handwerker' && t && x.firmaVon(p) === t.wer);
        x.aendern(() => hs.forEach((h) => {
          const id = x.neueId('d'); x.S.dokumente.push({ id: id, haus: h.id, titel: 'Aushang: ' + a.titel, art: 'Bekanntmachung', fuer: 'alle', datum: x.heute(), bis: a.bis || undefined, von: x.ich.id, neu: true, aushang: JSON.parse(JSON.stringify(kern(a))) });
          if (a.eintragen && t) { const n = t.bis ? (+t.bis.slice(0, 2) * 60 + +t.bis.slice(3)) - (+t.von.slice(0, 2) * 60 + +t.von.slice(3)) : 60; D.terminVereinbart(x.S, { id: x.neueId('e'), handwerker: person ? person.id : undefined, angelegt: x.jetzt(), haus: h.id, titel: /schornstein/i.test(a.titel) ? 'Schornsteinfeger' : a.titel, start: t.tag + 'T' + t.von, minuten: n, ort: t.betrifft, text: '', fuer: 'mieter' }); }
          if (a.hm && h.hausmeister) x.S.todos.push({ id: x.neueId('t'), haus: h.id, fuer: 'hausmeister', aushang: id, text: 'Aushang im Treppenhaus aufhängen', info: a.titel + (a.bis ? '. Hängt bis ' + kurz(a.bis) + '.' : ''), rhythmus: null, faellig: x.heute(), foto: false });
        }), hs.length > 1 ? 'Veröffentlicht in ' + hs.length + ' Häusern' : 'Veröffentlicht. Alle im Haus sehen ihn in der App.', '#/erstellen');
      }
    };
    /* Das geöffnete Dokument zeigt das Blatt selbst. */
    function imBlatt(d) { const h = finde(x.S.haeuser, d.haus); return '<div class="aushangvorschau">' + alsSvg(blatt(d.aushang, h, d.datum, d.bis).el, d.aushang.titel + '. ' + d.aushang.text) + '</div><div class="knoepfe">' + x.werkzeuge('aushang-pdf', d.id) + (darf() ? '<a class="knopf zwei" href="#/erstellen/' + esc(d.aushang.vorlage) + '/' + esc(d.haus) + '/' + esc(d.id) + '">Ändern</a>' : '') + '</div>'; }
    return { seite: seite, imBlatt: imBlatt, aktionen: A, VORLAGEN: VORLAGEN };
  };
})();
