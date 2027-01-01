/* Zuhause - die Seiten einer Wohnungseigentümergemeinschaft: Wirtschaftsplan, Hausgeld, Rücklage, Jahresabrechnung,
 * Versammlung und Eigentümer. Gerechnet wird in weg.js, hier wird nur gezeigt und eingetragen.
 * `x` sind die Bausteine aus app.js; x.S und x.ich sind immer der aktuelle Stand. */
(function () {
  'use strict';
  const W = window.ZuhauseWeg, R = window.ZuhauseRechte, D = window.ZuhauseDaten;
  window.ZuhauseWegSeiten = function (x) {
    const esc = x.esc, finde = x.finde, geld = (c) => (c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), euro = (c) => geld(c) + ' €';
    const REITER = [['', 'Übersicht'], ['hausprotokoll', 'Hausprotokoll'], ['wohnungsprotokoll', 'Wohnungsprotokoll'], ['plan', 'Wirtschaftsplan'], ['hausgeld', 'Hausgeld'], ['ruecklage', 'Rücklage'], ['abrechnung', 'Jahresabrechnung'], ['nebenkosten', 'Nebenkosten'], ['steuer', 'Steuer, § 35a'], ['versammlung', 'Versammlung'], ['eigentuemer', 'Eigentümer']];
    const PROTOKOLLE = ['hausprotokoll', 'wohnungsprotokoll'];
    const link = (h, r) => (PROTOKOLLE.includes(r) ? '#/protokoll/' + esc(h) + '/' + r : r ? '#/weg/' + esc(h) + '/' + r : '#/haus/' + esc(h));
    const verwaltet = () => R.verwalten(x.ich), darf = (h) => verwaltet() && R.weg(x.S, x.ich, h);
    const wohnung = (id) => finde(x.S.wohnungen, id) || { lage: '' }, person = (id) => (finde(x.S.personen, id) || { name: '' }).name;
    const vorjahr = () => String(+x.heute().slice(0, 4) - 1), dieses = () => x.heute().slice(0, 4);
    /* Eine Überschrift mit „<“ davor macht aus der Spalte eine Textspalte, linksbündig; mit „<<“ fehlt sie auf dem Handy. */
    const tafel = (kopf0, zeilen, breit) => { const links = kopf0.map((k) => (k.startsWith('<<') ? 'links nur-breit' : k[0] === '<' ? 'links' : '')), kopf = kopf0.map((k) => k.replace(/^<+/, '')); return '<div class="tafel' + (breit ? ' breit' : '') + '"><table><thead><tr>' + kopf.map((k, i) => '<th scope="col"' + (links[i] ? ' class="' + links[i] + '"' : '') + '>' + esc(k) + '</th>').join('') + '</tr></thead><tbody>' + zeilen.map((z) => '<tr' + (z.summe ? ' class="summe"' : '') + '><th scope="row">' + esc(z[0]) + (z.klein ? '<small>' + esc(z.klein) + '</small>' : '') + '</th>' + z.slice(1).map((c, i) => '<td' + (links[i + 1] ? ' class="' + links[i + 1] + '"' : '') + '>' + (c && c.html ? c.html : esc(c)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'; };
    const summe = (z) => Object.assign(z, { summe: true }), mitName = (z, klein) => Object.assign(z, { klein: klein });
    /* Die Verwaltung liest, wem die Wohnung gehört, der Eigentümer, wer darin wohnt. */
    const dazu = (w) => (verwaltet() ? person(wohnung(w).vermieter) : (x.mieterVon(w) || { name: 'Zurzeit frei' }).name);
    const meine = (zeilen) => zeilen.filter((z) => verwaltet() || z.vermieter === x.ich.id);
    /* Jede Wohnung lässt sich einzeln betrachten. Die Wahl gilt für alle Bereiche dieses Hauses. */
    const wahl = {}, EURO = '<span class="spalte">in Euro</span>', stand = () => 'Stand ' + x.datum(x.heute()) + ', ' + x.jetzt().slice(11) + ' Uhr';
    const eigene = (h, alle) => meine(alle ? x.S.wohnungen.filter((w) => w.haus === h) : W.einheiten(x.S, h));
    /* Für eine Datei gilt kurz die Auswahl aus der Abfrage. Eine leere Liste heißt: alle. */
    let fuerDatei = null;
    const gewaehlt = (h, alle) => { if (fuerDatei && fuerDatei.haus === h) return fuerDatei.ids; const w = wahl[h]; return w && eigene(h, alle).some((y) => y.id === w) ? [w] : []; };
    const passt = (ids, w) => !ids.length || ids.includes(w);
    const nurWahl = (h, zeilen, alle) => { const w = gewaehlt(h, alle); return meine(zeilen).filter((z) => passt(w, z.wohnung)); };
    function leiste(h, alle) {
      const ws = eigene(h, alle), w = gewaehlt(h, alle)[0] || ''; if (ws.length < 2) return '';
      if (ws.length > 4) return '<div class="auswahl"><label><span>Wohnung</span><select class="filter" data-wohnung="' + esc(h) + '"><option value="">Alle Wohnungen</option>' + ws.map((y) => '<option value="' + esc(y.id) + '"' + (y.id === w ? ' selected' : '') + '>' + esc(y.lage + ', ' + dazu(y.id)) + '</option>').join('') + '</select></label></div>';
      const k = (id, text, unter) => '<button type="button" data-a="wohnung-waehlen" data-id="' + esc(h + '/' + id) + '" aria-pressed="' + (id === w) + '"><b>' + esc(text) + '</b><small>' + esc(unter) + '</small></button>';
      return '<div class="wohnungswahl" role="group" aria-label="Wohnung wählen">' + k('', 'Alle', ws.length + ' Einheiten') + ws.map((y) => k(y.id, y.lage, dazu(y.id))).join('') + '</div>';
    }
    const jahre = (h, r, jahr, alle) => '<nav class="jahre" aria-label="Jahr">' + alle.map((j) => '<a href="' + link(h, r) + '/' + j + '"' + (j === jahr ? ' aria-current="page"' : '') + '>' + j + '</a>').join('') + '</nav>';
    const schluessel = (k) => D.SCHLUESSEL[k];

    /* ---------- Reiter ---------- */
    const reiter = (h, jetzt, klasse) => '<div class="' + klasse + '" role="navigation" aria-label="Bereiche des Hauses">' + REITER.filter((r) => !r[0] || PROTOKOLLE.includes(r[0]) || ((R.weg(x.S, x.ich, h) || r[0] === 'nebenkosten') && R.seite(x.S, x.ich, ['weg', h, r[0]]))).map((r) => '<a href="' + link(h, r[0]) + '"' + (r[0] === jetzt ? ' aria-current="page"' : '') + '>' + r[1] + '</a>').join('') + '</div>';

    /* ---------- Wirtschaftsplan ---------- */
    const planTabelle = (h, p) => { const w = gewaehlt(h), ws = W.einheiten(x.S, h), zeige = ws.map((y, i) => [y, i]).filter((q) => (w.length ? w.includes(q[0].id) : !verwaltet() && q[0].vermieter === x.ich.id)), ps = W.planTeile(x.S, p), zusammen = (f) => ps.reduce((n, q) => n + f(q), 0);
      return tafel(['Kostenart', '<<Verteilt nach', 'Ganzes Haus'].concat(zeige.map((q) => q[0].lage)), ps.map((q) => [q.art, q.schluessel === 'heizung' ? 'Wohnfläche, geschätzt' : schluessel(q.schluessel), geld(q.betrag)].concat(zeige.map((y) => geld(q.je[y[1]])))).concat([summe(['Zusammen', '', geld(zusammen((q) => q.betrag))].concat(zeige.map((y) => geld(zusammen((q) => q.je[y[1]])))))]), true); };
    function plan(h, jahr0) {
      const v = verwaltet(), ps = x.S.plaene.filter((p) => p.haus === h.id && (v || p.beschlossenAm)), naechstes = String(+dieses() + 1), alle = [...new Set(ps.map((p) => p.jahr).concat(v ? [naechstes, dieses()] : []))].sort().reverse();
      const jahr = alle.includes(jahr0) ? jahr0 : ps.some((p) => p.jahr === dieses()) ? dieses() : alle[0] || dieses(), p = ps.find((q) => q.jahr === jahr);
      const kopf = x.seite('Wirtschaftsplan ' + jahr, x.hausName(h) + (p ? p.beschlossenAm ? ', beschlossen am ' + x.datum(p.beschlossenAm) : ', noch nicht beschlossen' : ''), (v ? p ? p.beschlossenAm ? '' : x.knopf('plan', 'Ändern', { id: h.id + '/' + jahr, k: 'knopf zwei' }) + x.knopf('plan-beschluss', 'Beschluss eintragen', { id: p.id, k: 'knopf zwei' }) : x.knopf('plan', 'Plan erstellen', { i: x.I.plus, id: h.id + '/' + jahr }) : '') + (p ? x.werkzeuge('plan-pdf', p.id) : '')) + (alle.length > 1 ? jahre(h.id, 'plan', jahr, alle) : '') + (p ? leiste(h.id) : '');
      if (!p) return kopf + '<p class="leer">Für ' + jahr + ' gibt es noch keinen Plan.' + (v ? ' Die App schlägt die Kosten des letzten abgerechneten Jahres vor.' : '') + '</p>';
      const vs = nurWahl(h.id, W.vorschuesse(x.S, p)), ru = v && !gewaehlt(h.id).length ? W.rundung(x.S, p) : { summe: 0 };
      return kopf + x.abschnitt('Geplante Kosten im Jahr', planTabelle(h.id, p), EURO) +
        x.abschnitt(v ? 'Hausgeld je Wohnung' : 'Mein Hausgeld', tafel(['Wohnung', 'Kosten im Monat', 'Rücklage im Monat', 'Hausgeld im Monat', 'Im Jahr'], vs.map((z) => mitName([wohnung(z.wohnung).lage, geld(z.kosten), geld(z.ruecklage), { html: '<b>' + geld(z.monat) + '</b>' }, geld(z.jahr)], dazu(z.wohnung))).concat(vs.length > 1 ? [summe(['Zusammen'].concat(['kosten', 'ruecklage', 'monat', 'jahr'].map((k) => geld(vs.reduce((n, z) => n + z[k], 0)))))] : []).concat(ru.summe ? [['davon Rundung', '', '', '', geld(ru.summe)], ['laut Plan', '', '', '', geld(ru.plan)]] : []), true) +
          (ru.summe ? '<p class="klein leise">Die Monatsbeträge sind auf ganze Cent aufgerundet, deshalb kommen im Jahr ' + euro(ru.summe) + ' mehr zusammen als geplant. ' + (ru.kosten ? 'Mit der Jahresabrechnung bekommen die Eigentümer ' + (ru.ruecklage ? 'davon ' + euro(ru.kosten) : 'das') + ' zurück.' : '') + (ru.ruecklage ? ' In der Rücklage bleiben ' + euro(ru.ruecklage) + '.' : '') + '</p>' : ''), EURO) +
        (v && p.beschlossenAm ? '<p>' + x.knopf('plan-oeffnen', 'Beschluss zurücknehmen und ändern', { id: p.id, k: 'textknopf' }) + '</p>' : '');
    }

    const monatsname = (n) => new Date(2026, n - 1, 1).toLocaleDateString('de-DE', { month: 'long' });

    /* ---------- Hausgeld ---------- */
    function hausgeld(h, jahr0) {
      const v = verwaltet(), alle = [...new Set(x.S.plaene.filter((p) => p.haus === h.id && p.beschlossenAm).map((p) => p.jahr))].filter((j) => j <= dieses()).sort().reverse(), jahr = alle.includes(jahr0) ? jahr0 : alle[0];
      if (!jahr) return x.seite('Hausgeld', x.hausName(h)) + '<p class="leer">Dafür braucht es zuerst einen beschlossenen Wirtschaftsplan.</p>' + (v ? '<a class="knopf" href="' + link(h.id, 'plan') + '">Zum Wirtschaftsplan</a>' : '');
      const zs = nurWahl(h.id, W.hausgeld(x.S, h.id, jahr, x.heute())), offen = zs.reduce((n, z) => n + z.offen, 0), zahlungen = x.S.zahlungen.filter((z) => z.haus === h.id && z.jahr === jahr && R.zahlung(x.S, x.ich, z) && passt(gewaehlt(h.id), z.wohnung)).sort((a, b) => (a.datum < b.datum ? 1 : -1));
      return x.seite('Hausgeld ' + jahr, x.hausName(h) + ', ' + stand(), (v ? x.knopf('monat-verbuchen', 'Monat verbuchen', { i: x.I.plus, id: h.id + '/' + jahr }) + x.knopf('zahlung', 'Einzelne Zahlung', { id: h.id + '/' + jahr, k: 'knopf zwei' }) : '') + x.werkzeuge('seite-pdf', '')) + (alle.length > 1 ? jahre(h.id, 'hausgeld', jahr, alle) : '') + leiste(h.id) +
        '<div class="summen"><div><b>' + euro(zs.reduce((n, z) => n + z.soll, 0)) + '</b><span>fällig</span></div><div><b>' + euro(zs.reduce((n, z) => n + z.gezahlt, 0)) + '</b><span>bezahlt</span></div><div><b' + (offen > 0 ? ' class="rot-text"' : '') + '>' + euro(Math.max(0, offen)) + '</b><span>offen</span></div></div>' +
        x.abschnitt(v ? 'Je Wohnung' : 'Meine Wohnungen', !zs.length ? '<p class="leer">In diesem Jahr ist hier kein Hausgeld zu zahlen.</p>' : tafel(['Wohnung', 'Im Monat', 'Fällig', 'Bezahlt', 'Offen'], zs.map((z) => mitName([wohnung(z.wohnung).lage, geld(z.monat), geld(z.soll), geld(z.gezahlt), { html: z.offen > 0 ? '<b class="rot-text">' + geld(z.offen) + '</b>' : z.offen < 0 ? 'Guthaben ' + geld(-z.offen) : '0,00' }], z.geteilt ? person(z.vermieter) + ', ' + monatsname(z.abMonat) + ' bis ' + monatsname(z.bisMonat) : dazu(z.wohnung))), true) + (zs.some((z) => z.geteilt) ? '<p class="klein leise">Bei einem Verkauf zahlt jeder die Monate, an deren Erstem er im Grundbuch stand.</p>' : ''), EURO) + U.offenePosten(h, jahr) +
        '<section><details class="weitere"><summary>Alle Zahlungen (' + zahlungen.length + ')</summary>' + x.liste(zahlungen.map((z) => { const t = '<div><b>' + esc(wohnung(z.wohnung).lage) + '</b><small>' + esc(x.datum(z.datum) + (z.text ? ' · ' + z.text : '')) + '</small></div><span>' + euro(W.cent(z.betrag)) + '</span>'; return v ? '<div class="zeile">' + t + x.knopf('zahlung-weg', 'Entfernen', { id: z.id, k: 'textknopf' }) + '</div>' : '<div class="zeile">' + t + '</div>'; }), 'Noch keine.') + '</details></section>';
    }

    /* ---------- Rücklage ---------- */
    const RARTEN = { zufuehrung: 'Einzahlung aller Eigentümer', entnahme: 'Bezahlt aus der Rücklage', zinsen: 'Zinsen' }, mitZeichen = (c) => (c > 0 ? '+' : c < 0 ? '−' : '') + geld(Math.abs(c));
    function ruecklage(h, jahr0) {
      const v = verwaltet(), rl = W.ruecklageJe(x.S, h.id), knoepfe = v ? x.knopf('ruecklage-neu', 'Ein- oder Auszahlung eintragen', { i: x.I.plus, id: h.id }) + x.knopf('kontostand', 'Kontostand', { id: h.id, k: 'knopf zwei' }) : '';
      if (!rl) return x.seite('Erhaltungsrücklage', x.hausName(h)) + '<p class="leer">Es fehlt noch der Kontostand, mit dem es losgeht.</p>' + (v ? x.knopf('kontostand', 'Kontostand eintragen', { i: x.I.plus, id: h.id }) : '');
      const alle = [...new Set(rl.zeilen.filter((z) => z.art !== 'anfang').map((z) => z.datum.slice(0, 4)).concat(dieses()))].sort().reverse(), jahr = alle.includes(jahr0) ? jahr0 : alle[0], w = gewaehlt(h.id);
      const zeige = rl.einheiten.map((y, i) => [y, i]).filter((q) => (w.length ? w.includes(q[0].id) : v || q[0].vermieter === x.ich.id)), im = rl.zeilen.filter((z) => z.art !== 'anfang' && z.datum.slice(0, 4) === jahr), vor = rl.zeilen.filter((z) => z.datum.slice(0, 4) < jahr).pop() || rl.zeilen[0], ende = im[im.length - 1] || vor;
      const ber = (f) => { const art = (a) => im.filter((z) => z.art === a).reduce((n, z) => n + f(z.je, z.betrag), 0); return [geld(f(vor.anteile, vor.stand)), mitZeichen(art('zufuehrung')), mitZeichen(art('zinsen')), mitZeichen(art('entnahme')), { html: '<b>' + geld(f(ende.anteile, ende.stand)) + '</b>' }]; }, je = (i) => (teile) => teile[i], summeVon = (teile) => zeige.reduce((n, q) => n + teile[q[1]], 0);
      const bis = jahr === dieses() ? 'Anteil heute' : 'Anteil am 31.12.' + jahr, spalten = zeige.length <= 3 ? zeige : [];
      return x.seite('Erhaltungsrücklage ' + jahr, x.hausName(h) + ', ' + stand(), knoepfe + x.werkzeuge('seite-pdf', '')) + (alle.length > 1 ? jahre(h.id, 'ruecklage', jahr, alle) : '') + leiste(h.id) +
        '<div class="summen"><div><b>' + euro(rl.stand) + '</b><span>auf dem Konto, alle Eigentümer</span></div>' + (zeige.length <= 3 ? zeige.map((q) => '<div><b>' + euro(rl.anteile[q[1]]) + '</b><span>Anteil ' + esc(q[0].lage) + '</span></div>').join('') : '') + '</div>' +
        x.abschnitt(w.length === 1 ? 'Diese Wohnung ' + jahr : v ? 'Je Wohnung ' + jahr : 'Meine Wohnungen ' + jahr, tafel(['Wohnung', 'Anteil am ' + (vor.art === 'anfang' && vor.datum.slice(0, 4) >= jahr ? x.datum(vor.datum) : '31.12.' + (+jahr - 1)), 'Eingezahlt', 'Zinsen', 'Ausgegeben', bis], zeige.map((q) => mitName([q[0].lage].concat(ber(je(q[1]))), dazu(q[0].id))).concat(zeige.length > 1 ? [summe(['Zusammen'].concat(ber(summeVon)))] : [], v && !w.length ? [] : [mitName(['Ganzes Haus'].concat(ber((teile, ganz) => ganz)), 'Alle Eigentümer')]), true) +
          '<p class="klein leise">Das Geld gehört der Gemeinschaft. Der Anteil je Wohnung ist nach dem Miteigentumsanteil gerechnet und wird bei einem Verkauf nicht ausgezahlt.</p>', EURO) +
        x.abschnitt('Ein- und Auszahlungen ' + jahr, im.length ? tafel(['Datum', '<Wofür', 'Ganzes Haus'].concat(spalten.map((q) => q[0].lage), 'Kontostand'), im.slice().reverse().map((z) => [x.datum(z.datum), RARTEN[z.art] + (z.text ? ', ' + z.text : ''), mitZeichen(z.betrag)].concat(spalten.map((q) => mitZeichen(z.je[q[1]])), geld(z.stand))), true) : '<p class="leer">In diesem Jahr noch nichts.</p>', EURO);
    }

    /* ---------- Jahresabrechnung ---------- */
    const ergebnis = (c) => (c > 0 ? 'Nachzahlung ' : c < 0 ? 'Guthaben ' : 'Ausgeglichen ') + (c ? euro(Math.abs(c)) : '');
    const zahlenTeil = (a) => { const v = verwaltet(), es = nurWahl(a.haus, a.einzeln), gKopf = a.gruppen.map((g) => g.art);
      return x.abschnitt(v ? 'Ergebnis je Wohnung' : 'Mein Ergebnis', tafel(['Wohnung', 'Anteil an den Kosten', 'Vorschüsse laut Plan', 'Ergebnis'].concat(v ? ['Rückstand Hausgeld'] : []), es.map((e) => mitName([wohnung(e.wohnung).lage || e.lage, geld(e.kosten), geld(e.sollKosten), { html: '<b>' + esc(ergebnis(e.ergebnis)) + '</b>' }].concat(v ? [{ html: e.rueckstand > 0 ? '<b class="rot-text">' + geld(e.rueckstand) + '</b>' : geld(e.rueckstand) }] : []), dazu(e.wohnung))).concat(!v && es.length > 1 ? [summe(['Zusammen', geld(es.reduce((n, e) => n + e.kosten, 0)), geld(es.reduce((n, e) => n + e.sollKosten, 0)), ergebnis(es.reduce((n, e) => n + e.ergebnis, 0))])] : []), true) + (v ? es.filter((e) => (e.frueher || []).length).map((e) => e.frueher.map((q) => '<p class="leise">' + esc(e.lage + ', früherer Eigentümer ' + person(q.vermieter) + ': ' + (q.betrag > 0 ? 'Hausgeld offen ' : 'Hausgeld zu viel gezahlt ') + euro(Math.abs(q.betrag))) + '</p>').join('')).join('') : es.filter((e) => e.rueckstand > 0).map((e) => '<p class="rot-text">Dazu ist Hausgeld offen, ' + esc(e.lage) + ': ' + euro(e.rueckstand) + '</p>').join('')), EURO) +
        x.abschnitt('Kosten der Gemeinschaft', tafel(['Kostenart', '<<Verteilt nach', 'Ganzes Haus'].concat(v ? [] : es.map((e) => e.lage)), a.gruppen.map((g, i) => [g.art, schluessel(g.schluessel) + (g.vorlaeufig ? ', vorläufig' : ''), geld(g.betrag)].concat(v ? [] : es.map((e) => geld(e.je[i])))).concat([summe(['Zusammen', '', geld(a.kosten)].concat(v ? [] : es.map((e) => geld(e.kosten))))]), !v), EURO) +
        (v ? '<section><details class="weitere"><summary>Verteilung auf jede Wohnung</summary>' + tafel(['Wohnung'].concat(gKopf, 'Zusammen'), es.map((e) => [e.lage].concat(e.je.map(geld), geld(e.kosten))).concat([summe(['Zusammen'].concat(a.gruppen.map((g) => geld(g.betrag)), geld(a.kosten)))]), true) + '</details></section>' : '') +
        '<section><details class="weitere"><summary>Vergleich mit dem Wirtschaftsplan</summary>' + tafel(['Kostenart', 'Geplant', 'Tatsächlich', 'Unterschied'], W.planVergleich(a).map((q) => [q.art, geld(q.plan), geld(q.ist), mitZeichen(q.mehr)]), true) + '</details></section>' +
        '<div class="spalten">' + x.abschnitt('Hausgeldkonto', tafel(['Bewegung', 'Betrag'], [['Stand am 31.12.' + (+a.jahr - 1), a.giro.anfang == null ? 'fehlt' : geld(a.giro.anfang)], ['Hausgeld eingegangen', '+' + geld(a.giro.hausgeld)]].concat(a.giro.abrechnung ? [['Nachzahlungen minus Guthaben', mitZeichen(a.giro.abrechnung)]] : [], [ ['Aus der Rücklage entnommen', '+' + geld(a.giro.entnahme)], ['Rechnungen bezahlt', '−' + geld(a.giro.ausgaben)], ['In die Rücklage überwiesen', '−' + geld(a.giro.zufuehrung)], summe(['Stand am 31.12.' + a.jahr, a.giro.ende == null ? 'offen' : geld(a.giro.ende)])])), EURO) +
        x.abschnitt('Rücklagenkonto', tafel(['Bewegung', 'Betrag'], [['Stand am 31.12.' + (+a.jahr - 1), a.ruecklage.anfang == null ? 'fehlt' : geld(a.ruecklage.anfang)], ['Beiträge der Eigentümer', '+' + geld(a.ruecklage.zufuehrung)], ['Zinsen', '+' + geld(a.ruecklage.zinsen)], ['Entnommen', '−' + geld(a.ruecklage.entnahme)], summe(['Stand am 31.12.' + a.jahr, a.ruecklage.ende == null ? 'offen' : geld(a.ruecklage.ende)])]), EURO) + '</div>' +
        '<section><details class="weitere"><summary>Alle bezahlten Rechnungen (' + a.rechnungen.length + ')</summary>' + tafel(['Rechnung', '<Kostenart', 'Bezahlt am', 'Euro'], a.rechnungen.map((r) => [r.text, r.art + (r.ausRuecklage ? ', aus der Rücklage' : ''), x.datum(r.bezahltAm), geld(r.betrag)]).concat([summe(['Zusammen', '', '', geld(a.giro.ausgaben)])]), true) + '</details></section>'; };
    const kontrollListe = (k) => '<ul class="kontrollen">' + k.filter((q) => !q.ok).concat(k.filter((q) => q.hinweis), k.filter((q) => q.ok && !q.hinweis)).map((q) => '<li class="' + (q.ok ? q.hinweis ? 'hinweis' : 'gut' : 'falsch') + '">' + (q.ok ? q.hinweis ? '<span aria-hidden="true">i</span>' : x.I.haken : '<span aria-hidden="true">!</span>') + '<div><b>' + esc(q.text) + '</b>' + (q.warum ? '<small>' + esc(q.warum) + '</small>' : '') + '</div></li>').join('') + '</ul>';
    const verlauf = (z) => x.abschnitt('Verlauf', '<ul class="verlauf">' + z.verlauf.slice().reverse().map((e) => '<li><b>' + esc(e.text) + '</b><small>' + esc(x.wann(e.am) + ' · ' + person(e.wer)) + '</small></li>').join('') + '</ul>');
    const vergleichTafel = (z) => tafel(['Vom Kontoauszug und aus den Belegen', 'Von Hand', 'App', ''], W.vergleiche(z.werte, z.hand).map((q) => { const f = q.k === 'anzahl' ? String : geld; return [q.text, f(q.hand), f(q.app), { html: q.ok ? '<span class="gut-text">' + 'Stimmt</span>' : '<b class="rot-text">Weicht ab</b>' }]; }), true);

    /* Bis zur Prüfung frei änderbar, danach gehört der Text zur Fassung. */
    const erlaeuterungVon = (z, hId, jahr) => { const e = (z && ['pruefung', 'freigegeben', 'ersetzt'].includes(z.status) ? z.erlaeuterung : (x.S.erlaeuterungen || []).find((q) => q.haus === hId && q.jahr === jahr)) || {}; return { allgemein: e.allgemein || '', texte: e.texte || {} }; };
    const erlaeuterungTeil = (z, hId, jahr) => { const e = erlaeuterungVon(z, hId, jahr), arten = D.ARTEN.filter((q) => e.texte[q]); return e.allgemein || arten.length ? x.abschnitt('Erläuterungen', (e.allgemein ? '<p>' + esc(e.allgemein) + '</p>' : '') + arten.map((q) => '<p class="zu-kosten"><b>' + esc(q) + '</b><br>' + esc(e.texte[q]) + '</p>').join('')) : ''; };
    function abrechnung(h, jahr0) {
      const v = verwaltet(), da = x.S.abrechnungen.filter((a) => a.haus === h.id && R.abrechnung(x.S, x.ich, a)), alle = [...new Set((v ? x.S.plaene.filter((p) => p.haus === h.id && p.jahr < dieses()).map((p) => p.jahr).concat(vorjahr()) : []).concat(da.map((a) => a.jahr)))].sort().reverse(), jahr = alle.includes(jahr0) ? jahr0 : alle[0];
      const titel = (unter, rechts) => x.seite('Jahresabrechnung' + (jahr ? ' ' + jahr : ''), x.hausName(h) + (unter ? ', ' + unter : ''), rechts) + (alle.length > 1 ? jahre(h.id, 'abrechnung', jahr, alle) : '');
      if (!v) {
        const f = jahr && W.freigegebene(x.S, h.id, jahr); if (!f) return titel('') + '<p class="leer">Es liegt noch keine freigegebene Abrechnung vor.</p>';
        return titel('freigegeben am ' + x.datum(f.freigegeben.am), x.werkzeuge('abrechnung-pdf', f.id)) + leiste(h.id) + (f.version > 1 ? '<p class="leise">' + f.version + '. Fassung. Geändert wurde: ' + esc(f.grund) + '</p>' : '') + U.beschlussStand(f) + zahlenTeil(W.mitEmpfaenger(x.S, f)) + erlaeuterungTeil(f, h.id, jahr) + '<p class="klein leise">Erstellt von ' + esc(person(f.erstellt.wer)) + ', unabhängig geprüft und freigegeben von ' + esc(person(f.freigegeben.wer)) + '.</p>';
      }
      const jetzt = W.rechne(x.S, h.id, jahr), z = W.aktuelle(x.S, h.id, jahr), k = W.kontrollen(x.S, h.id, jahr, jetzt), fehler = k.filter((q) => !q.ok).length, id = h.id + '/' + jahr;
      const kBlock = x.abschnitt('Automatische Kontrollen', '<p class="leise">' + (fehler ? (fehler === 1 ? 'Eine Kontrolle schlägt' : fehler + ' Kontrollen schlagen') + ' an. Erst danach geht es weiter.' : k.filter((q) => !q.hinweis).length + ' Kontrollen, alle in Ordnung.') + '</p>' + kontrollListe(k)), eingaben = '<p class="textwege">' + x.knopf('kontostand', 'Kontostände', { id: h.id, k: 'textknopf' }) + '<a class="textknopf" href="#/geld">Rechnungen</a>' + x.knopf('heizkosten', 'Heizkostenabrechnung', { id: id, k: 'textknopf' }) + x.knopf('erlaeuterung', 'Erläuterungen schreiben', { id: id, k: 'textknopf' }) + '</p>';
      if (!z || ['entwurf', 'zurueck'].includes(z.status)) return titel(z && z.version > 1 ? 'Korrektur, ' + z.version + '. Fassung' : 'Entwurf', x.knopf('einreichen', 'Zur Prüfung geben', { id: id }) + x.werkzeuge('abrechnung-pdf', id)) +
        (z && z.status === 'zurueck' ? '<div class="kasten still"><b>Zurückgegeben von ' + esc(person(z.pruefer)) + '</b><span>' + esc(z.warum) + '</span></div>' : '') + (z && z.grund ? '<p class="leise">Grund der Korrektur: ' + esc(z.grund) + '</p>' : '') + kBlock + eingaben + zahlenTeil(jetzt) + erlaeuterungTeil(z, h.id, jahr) + (z ? verlauf(z) : '');
      const geaendert = !W.gleich(z.werte, jetzt);
      if (z.status === 'pruefung') {
        const ich = R.pruefen(x.S, x.ich, z), gut = z.hand && W.vergleiche(z.werte, z.hand).every((q) => q.ok);
        const anders = geaendert ? '<div class="kasten"><b>Die Daten haben sich geändert</b><span>Seit dem Einreichen wurde etwas geändert. Bitte zurückgeben und neu einreichen.</span></div>' : '';
        if (!ich) return titel('wartet auf Prüfung', x.knopf('zurueckziehen', 'Zurückziehen', { id: z.id, k: 'knopf zwei' })) + anders + '<div class="kasten still"><b>Jetzt prüft eine zweite Person</b><span>Eingereicht von ' + esc(person(z.erstellt.wer)) + '. Freigeben kann nur jemand anderes aus der Hausverwaltung.</span></div>' + (z.hand ? x.abschnitt('Eingaben der prüfenden Person', vergleichTafel(z)) : '') + zahlenTeil(z.werte) + erlaeuterungTeil(z, h.id, jahr) + verlauf(z);
        /* Erst selbst ablesen, dann sehen, was die App gerechnet hat. Sonst schreibt man nur ab. */
        if (!z.hand) return titel('bitte prüfen', x.knopf('handzahlen', 'Zahlen eintragen', { id: z.id }) + x.knopf('zurueckgeben', 'Zurückgeben', { id: z.id, k: 'knopf zwei' })) + anders + '<div class="spalten">' + x.abschnitt('So geht die Prüfung', '<ol class="punkte"><li>Kontoauszüge und Belege zur Hand nehmen.</li><li>Die gefragten Zahlen von dort eintragen. Die Zahlen der App bleiben so lange verborgen.</li><li>Die App vergleicht auf den Cent. Nur wenn alles passt, lässt sich die Abrechnung freigeben.</li></ol>') + x.abschnitt('Belege', x.liste(x.belege(h.id, jahr), 'Kontoauszüge liegen noch nicht in der App.')) + '</div>' + verlauf(z);
        return titel(gut ? 'geprüft, bereit zur Freigabe' : 'Zahlen weichen ab', (gut && !geaendert ? x.knopf('freigabe-weg', 'Freigeben', { id: z.id }) : x.knopf('handzahlen', 'Zahlen ändern', { id: z.id })) + x.knopf('zurueckgeben', 'Zurückgeben', { id: z.id, k: 'knopf zwei' })) + anders + x.abschnitt('Vergleich auf den Cent', vergleichTafel(z)) + zahlenTeil(z.werte) + erlaeuterungTeil(z, h.id, jahr) + verlauf(z);
      }
      return titel('freigegeben am ' + x.datum(z.freigegeben.am), x.knopf('korrektur', 'Korrigieren', { id: z.id, k: 'knopf zwei' }) + x.werkzeuge('abrechnung-pdf', z.id)) + (geaendert ? '<div class="kasten"><b>Seit der Freigabe wurde etwas geändert</b><span>Die freigegebene Fassung bleibt, wie sie ist. Soll die Änderung gelten, bitte korrigieren.</span></div>' : '') +
        '<p class="beruhigt">' + x.I.haken + '<span>Erstellt von ' + esc(person(z.erstellt.wer)) + ', geprüft und freigegeben von ' + esc(person(z.freigegeben.wer)) + (z.version > 1 ? '. ' + z.version + '. Fassung: ' + esc(z.grund) : '') + '</span></p>' + U.beschlussStand(z) + x.abschnitt('PDF je Eigentümer', x.liste([...new Set(W.mitEmpfaenger(x.S, z).einzeln.map((e) => e.vermieter))].map((w) => '<button type="button" class="zeile" data-a="abrechnung-pdf" data-id="' + esc(z.id + '/' + w) + '">' + x.I.dokument + '<div><b>' + esc(person(w)) + '</b><small>' + esc(W.mitEmpfaenger(x.S, z).einzeln.filter((e) => e.vermieter === w).map((e) => e.lage).join(', ')) + '</small></div></button>'), '')) + zahlenTeil(W.mitEmpfaenger(x.S, z)) + erlaeuterungTeil(z, h.id, jahr) + verlauf(z);
    }

    /* ---------- Versammlung und Eigentümer ---------- */
    function versammlung(h, jahr) {
      if (jahr) return U.einladungSeite(h, jahr);
      const v = verwaltet(), bs = x.S.beschluesse.filter((b) => b.haus === h.id).sort((a, b) => b.nr - a.nr);
      return x.seite('Versammlung und Beschlüsse', x.hausName(h), v ? (x.knopf('beschluss', 'Beschluss eintragen', { i: x.I.plus, id: h.id })) + x.werkzeuge('seite-pdf', '') : x.werkzeuge('seite-pdf', '')) + '<div class="spalten"><div>' + x.versammlungen(h.id) + '</div><div>' + x.abschnitt('Dokumente', x.liste(x.versammlungsDokumente(h.id), 'Noch keine.')) + '</div></div>' +
        x.abschnitt('Beschluss-Sammlung', x.liste(bs.map((b) => '<div class="beschluss"><b>Nr. ' + b.nr + ' · ' + esc(x.datum(b.datum)) + '</b><p>' + esc(b.text) + '</p><small>' + esc([b.ergebnis, b.stimmen, b.ort, b.vermerk].filter(Boolean).join(' · ')) + '</small>' + (v ? x.knopf('beschluss-vermerk', b.vermerk ? 'Vermerk ändern' : 'Vermerk', { id: b.id, k: 'textknopf' }) : '') + '</div>'), 'Noch keine Beschlüsse.'));
    }
    function eigentuemer(h) {
      const v = verwaltet(), ws = W.einheiten(x.S, h.id), je = [...new Set(ws.map((w) => w.vermieter))], nenner = h.nenner || 1000, z = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
      return x.seite('Eigentümer', x.hausName(h) + ', ' + je.length + (je.length === 1 ? ' Eigentümer' : ' Eigentümer, ') + (je.length === 1 ? '' : ws.length + ' Einheiten'), (v && R.recht(x.S, x.ich, 'personen') ? x.knopf('eigentuemerwechsel', 'Eigentümerwechsel eintragen', { i: x.I.plus, id: h.id }) : '') + x.werkzeuge('seite-pdf', '')) + je.filter((id) => v || id === x.ich.id).map((id) => { const p = finde(x.S.personen, id), eigene = ws.filter((w) => w.vermieter === id); return x.abschnitt(p ? p.name : 'Ohne Namen', tafel(['Einheit', 'Miteigentumsanteil', 'Wohnfläche'], eigene.map((w) => [w.lage, z(w.mea || 0) + '/' + z(nenner), w.qm ? z(w.qm) + ' m²' : '']).concat([summe(['Zusammen', z(eigene.reduce((n, w) => n + (w.mea || 0), 0)) + '/' + z(nenner), ''])])) + (v && p ? '<div class="wege">' + x.anrufen(p) + x.mailen(p) + '</div>' : '')); }).join('') + U.wechselListe(h);
    }

    const SEITEN = { plan: plan, hausgeld: hausgeld, ruecklage: ruecklage, abrechnung: abrechnung, versammlung: versammlung, eigentuemer: eigentuemer, nebenkosten: (h, jahr, wer) => U.nebenkosten(h, jahr, wer), steuer: (h, jahr) => U.steuer(h, jahr) };

    /* ---------- PDF ---------- */
    /* Ein kleiner Satz: Absätze und Tabellen mit rechtsbündigen Zahlen, Seitenumbruch und Seitenzahl. */
    const stift = document.createElement('canvas').getContext('2d'), breite = (t, g, fett) => { stift.font = (fett ? 'bold ' : '') + g + 'px Helvetica, Arial, sans-serif'; return stift.measureText(t).width; };
    function satz() {
      const seiten = [[]], L = 56, RAND = 539; let y = 786; const r = (n) => Math.round(n * 10) / 10, blatt = () => seiten[seiten.length - 1], neu = () => { seiten.push([]); y = 786; }, platz = (n) => { if (y - n < 64) neu(); };
      const umbrich = (t, g, fett, weit) => { const aus = []; let z = ''; String(t).split(' ').forEach((w) => { const n = z ? z + ' ' + w : w; if (z && breite(n, g, fett) > weit) { aus.push(z); z = w; } else z = n; }); return aus.concat(z); };
      const text = (t, o) => { o = Object.assign({ g: 10, ab: 6 }, o); y -= o.ab; umbrich(t, o.g, o.fett, RAND - L).forEach((z) => { platz(o.g * 1.35); y -= o.g * 1.35; blatt().push({ t: z, x: L, y: r(y), g: o.g, fett: o.fett }); }); };
      /* spalten: rechte Kante je Zahlenspalte; die erste Spalte ist Text und bricht um. */
      const tabelle = (kopf, zeilen, kanten, g) => { g = g || 9; const eins = (kopf.length > 1 && kanten[0].links ? kanten[0].links : Math.min(...kanten.map((k, i) => (k.links ? k.links : k - 72)))) - L - 8;
        const reihe = (z, fett, linie) => { const zs = umbrich(z[0], g, fett, eins); platz(zs.length * g * 1.3 + 8); y -= 4; const oben = y; zs.forEach((q) => { y -= g * 1.3; blatt().push({ t: q, x: L, y: r(y), g: g, fett: fett }); }); z.slice(1).forEach((q, i) => { const k = kanten[i]; blatt().push({ t: q, x: r(k.links ? k.links : k - breite(q, g, fett)), y: r(oben - g * 1.3), g: g, fett: fett }); }); y -= 3; if (linie) blatt().push({ linie: [L, r(y - 1), RAND] }); };
        /* Reicht der Platz nicht, beginnt die Tabelle auf einer neuen Seite oder wiederholt dort ihren Kopf. */
        const hoch = g * 1.3 + 7; y -= 6; platz(hoch * 2); reihe(kopf, true, true); zeilen.forEach((z) => { const n = seiten.length; platz(hoch + 4); if (seiten.length > n) reihe(kopf, true, true); reihe(z, z.summe, false); }); y -= 2; };
      return { text: text, tabelle: tabelle, linie: (n, bis) => { platz(n); y -= n; blatt().push({ linie: [L, r(y), bis || RAND] }); }, neu: neu, block: (n) => { if (y - n < 64) neu(); }, luft: (n) => { y -= n; }, fertig: (titel) => { const fuss = x.stempel(); seiten.forEach((s, i) => { s.push({ t: fuss, x: L, y: 36, g: 8 }, { t: 'Seite ' + (i + 1) + ' von ' + seiten.length, x: r(RAND - breite('Seite ' + (i + 1) + ' von ' + seiten.length, 8)), y: 36, g: 8 }); }); return D.pdf(titel, seiten); } };
    }
    const absender = () => { const v = x.S.personen.find((p) => p.rolle === 'verwaltung') || {}; return [v.firma || v.name, v.anschrift, v.tel, v.mail].filter(Boolean).join(' · '); };
    const anschrift = (s, id) => { const p = finde(x.S.personen, id) || { name: '' }; s.text(absender(), { g: 8, ab: 0 }); s.luft(24); s.text(p.name, { g: 11 }); (p.anschrift || '').split(', ').filter(Boolean).forEach((t) => s.text(t, { g: 11, ab: 0 })); s.luft(26); };

    /* Eine Mappe je Eigentümer: Anschreiben mit Ergebnis, Einzelabrechnung, Gesamtabrechnung, Vermögen, § 35a und Erläuterungen. */
    const WORTE = { mea: 'Miteigentumsanteil: nach dem Anteil aus der Teilungserklärung.', flaeche: 'Wohnfläche: nach Quadratmetern.', einheit: 'Gleich je Wohnung: Garagen zählen nicht mit.', heizung: 'Heizkostenabrechnung: so, wie der Messdienst nach Verbrauch und Grundkosten abgerechnet hat.' };
    const plusminus = (c) => (c > 0 ? '+ ' : c < 0 ? '- ' : '') + euro(Math.abs(c));
    function abrechnungPdf(a, wer, kopf, ids) {
      const s = satz(), h = finde(x.S.haeuser, a.haus), ort = D.adresse(h), pr = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 }), st = U.steuerVon(h.id, a.jahr), er = erlaeuterungVon(kopf, a.haus, a.jahr), titel = (t, neu) => { if (neu) s.neu(); s.text(t, { g: 14, fett: true, ab: neu ? 0 : 20 }); };
      wer.forEach((id, nr) => {
        if (nr) s.neu(); const es = a.einzeln.filter((e) => e.vermieter === id && passt(ids, e.wohnung)), steuer = st.einzeln.filter((e) => es.some((q) => q.wohnung === e.wohnung)).map((e) => Object.assign({}, e, { vermieter: id })), z = (f) => es.reduce((n, e) => n + f(e), 0); anschrift(s, id);
        s.text(x.datum((kopf.freigegeben || { am: x.heute() }).am), { ab: 0 });
        s.text('Jahresabrechnung ' + a.jahr + (kopf.entwurf ? ' - Entwurf, nicht geprüft' : ''), { g: 17, fett: true, ab: 12 }); s.text('Wohnungseigentümergemeinschaft ' + ort + ', ' + es.map((e) => e.lage).join(', ') + (kopf.version > 1 ? '. ' + kopf.version + '. Fassung, geändert: ' + kopf.grund : ''), { ab: 3 });
        s.text('Guten Tag ' + person(id) + ',', { ab: 18 }); s.text('hier ist die Abrechnung für die Zeit vom 01.01. bis zum 31.12.' + a.jahr + '. Das Ergebnis vorweg:');
        s.tabelle(['Wohnung', 'Anteil an den Kosten', 'Vorschüsse laut Plan', 'Ergebnis'], es.map((e) => [e.lage, euro(e.kosten), euro(e.sollKosten), ergebnis(e.ergebnis)]).concat(es.length > 1 ? [summe(['Zusammen', euro(z((e) => e.kosten)), euro(z((e) => e.sollKosten)), ergebnis(z((e) => e.ergebnis))])] : []), [290, 400, 539]);
        s.text(kopf.beschluss ? 'Die Eigentümer haben das am ' + x.datum(kopf.beschluss.datum) + ' beschlossen. Eine Nachzahlung ist bis zum ' + x.datum(kopf.beschluss.faellig) + ' fällig, ein Guthaben wird ausgezahlt.' : 'Eine Nachzahlung wird fällig und ein Guthaben ausgezahlt, sobald die Eigentümer darüber beschlossen haben.');
        es.filter((e) => e.rueckstand > 0).forEach((e) => s.text('Unabhängig davon ist für ' + a.jahr + ' noch Hausgeld offen, ' + e.lage + ': ' + euro(e.rueckstand) + '.', { fett: true }));
        s.text('Das finden Sie auf den nächsten Seiten:', { ab: 14 }); ['Einzelabrechnung: Ihre Kosten je Wohnung', 'Gesamtabrechnung: die Kosten der Gemeinschaft, verglichen mit dem Plan', 'Konten und Vermögen am 31.12.' + a.jahr].concat(steuer.length ? ['Bescheinigung nach § 35a für die Steuererklärung'] : [], 'Erläuterungen').forEach((t, i) => s.text((i + 1) + '.  ' + t, { ab: 3 }));
        s.text('Alle Belege können Sie jederzeit einsehen (§ 18 Abs. 4 WEG). Bei Fragen melden Sie sich gern.', { ab: 14 }); s.text('Freundliche Grüße', { ab: 16 }); s.text((x.S.personen.find((p) => p.rolle === 'verwaltung') || {}).firma || '', { ab: 3 });

        titel('1. Einzelabrechnung', true);
        es.forEach((e, n) => { if (n) s.block((a.gruppen.length + 2) * 19 + 50); s.text(e.lage + ', Miteigentumsanteil ' + pr(e.mea || 0) + '/' + pr(h.nenner || 1000) + (e.qm ? ', ' + pr(e.qm) + ' m²' : ''), { g: 12, fett: true, ab: n ? 18 : 10 });
          s.tabelle(['Kostenart', 'Verteilt nach', 'Ihr Teil', 'Ganzes Haus', 'Ihr Anteil'], a.gruppen.map((g, i) => { const w = a.einzeln.findIndex((q) => q.wohnung === e.wohnung), t = g.teile && g.teile[w], ganz = g.gesamtteile, f = g.schluessel === 'einheit' ? 1 : 100; return [g.art, schluessel(g.schluessel), g.teile ? pr(t / f) + ' von ' + pr(ganz / f) : 'laut Messdienst', euro(g.betrag), euro(e.je[i])]; }).concat([summe(['Zusammen', '', '', euro(a.kosten), euro(e.kosten)]), ['Vorschüsse laut Wirtschaftsplan', '', '', '', '- ' + euro(e.sollKosten)], summe([e.ergebnis > 0 ? 'Nachzahlung' : e.ergebnis < 0 ? 'Guthaben' : 'Ausgeglichen', '', '', '', euro(Math.abs(e.ergebnis))])]), [{ links: 205 }, { links: 312 }, 470, 539]);
          if (e.ruecklage != null) s.text('Ihr rechnerischer Anteil an der Erhaltungsrücklage am 31.12.' + a.jahr + ': ' + euro(e.ruecklage) + '.', { g: 9 }); });

        titel('2. Gesamtabrechnung', true);
        s.text('Kosten: Plan und Ergebnis', { g: 11, fett: true, ab: 10 }); const pv = W.planVergleich(a); s.tabelle(['Kostenart', 'Geplant', 'Tatsächlich', 'Unterschied'], pv.map((q) => [q.art, euro(q.plan), euro(q.ist), plusminus(q.mehr)]).concat([summe(['Zusammen', euro(pv.reduce((n, q) => n + q.plan, 0)), euro(a.kosten), plusminus(pv.reduce((n, q) => n + q.mehr, 0))])]), [345, 442, 539]);
        s.text('Bezahlte Rechnungen', { g: 11, fett: true, ab: 16 }); s.tabelle(['Rechnung', 'Kostenart', 'Bezahlt am', 'Betrag'], a.rechnungen.map((q) => [q.text, q.art + (q.ausRuecklage ? ' (Rücklage)' : ''), x.datum(q.bezahltAm), euro(q.betrag)]).concat([summe(['Zusammen, ' + a.rechnungen.length + ' Rechnungen', '', '', euro(a.giro.ausgaben)])]), [{ links: 300 }, 460, 539], 8.5);

        titel('3. Konten und Vermögen', true);
        s.text('Hausgeldkonto', { g: 11, fett: true, ab: 10 }); s.tabelle(['Bewegung', 'Betrag'], [['Stand am 31.12.' + (+a.jahr - 1), euro(a.giro.anfang || 0)], ['Hausgeld eingegangen', '+ ' + euro(a.giro.hausgeld)]].concat(a.giro.abrechnung ? [['Nachzahlungen minus Guthaben', (a.giro.abrechnung < 0 ? '- ' : '+ ') + euro(Math.abs(a.giro.abrechnung))]] : [], [['Aus der Rücklage entnommen', '+ ' + euro(a.giro.entnahme)], ['Rechnungen bezahlt', '- ' + euro(a.giro.ausgaben)], ['In die Rücklage überwiesen', '- ' + euro(a.giro.zufuehrung)], summe(['Stand am 31.12.' + a.jahr, euro(a.giro.ende || 0)])]), [539]);
        s.text('Erhaltungsrücklage', { g: 11, fett: true, ab: 14 }); s.tabelle(['Bewegung', 'Betrag'], [['Stand am 31.12.' + (+a.jahr - 1), euro(a.ruecklage.anfang || 0)], ['Beiträge der Eigentümer', '+ ' + euro(a.ruecklage.zufuehrung)], ['Zinsen', '+ ' + euro(a.ruecklage.zinsen)], ['Entnommen', '- ' + euro(a.ruecklage.entnahme)], summe(['Stand am 31.12.' + a.jahr, euro(a.ruecklage.ende || 0)])], [539]);
        const rueck = a.einzeln.reduce((n, e) => n + (e.rueckstaende || [{ betrag: e.rueckstand }]).reduce((k, q) => k + Math.max(0, q.betrag), 0), 0), offen = a.unbezahlt || [];
        s.text('Vermögen der Gemeinschaft am 31.12.' + a.jahr, { g: 11, fett: true, ab: 14 }); s.tabelle(['Was', 'Betrag'], [['Hausgeldkonto', euro(a.giro.ende || 0)], ['Rücklagenkonto', euro(a.ruecklage.ende || 0)], ['Offenes Hausgeld aus ' + a.jahr, euro(rueck)]].concat(offen.length ? offen.map((q) => ['Noch nicht bezahlt: ' + q.text, '- ' + euro(q.betrag)]) : [['Noch nicht bezahlte Rechnungen', 'keine']]), [539]);

        if (steuer.length) { s.neu(); U.steuerTeil(s, h, a.jahr, steuer, '4. '); }

        titel((steuer.length ? 5 : 4) + '. Erläuterungen', true); const punkt = (t, text) => { s.text(t, { g: 11, fett: true, ab: 12 }); s.text(text, { ab: 3 }); };
        if (er.allgemein) punkt('Das Jahr ' + a.jahr, er.allgemein);
        punkt('Was gezählt wird', 'Es zählt, was im Jahr ' + a.jahr + ' vom Konto bezahlt wurde. Eine Rechnung, die erst später bezahlt wurde, steht in der Abrechnung des nächsten Jahres.' + (a.abgrenzung ? ' Heizkosten: Abgerechnet wurden ' + euro(a.gruppen.find((g) => g.abgrenzung).betrag) + ', im Jahr gezahlt ' + euro(a.gruppen.find((g) => g.abgrenzung).gezahlt) + '. Der Unterschied von ' + euro(a.abgrenzung) + ' betrifft Zahlungen in anderen Jahren.' : ''));
        s.text('Wie verteilt wird', { g: 11, fett: true, ab: 12 }); [...new Set(a.gruppen.map((g) => g.schluessel))].forEach((k) => s.text((WORTE[k] || schluessel(k) + '.') + ' Gilt für: ' + a.gruppen.filter((g) => g.schluessel === k).map((g) => g.art).join(', ') + '.', { ab: 3 })); s.text('Beim Teilen bleiben einzelne Cent übrig. Sie gehen an die Wohnungen mit den größten Bruchteilen, damit die Summe genau stimmt.', { ab: 3 });
        punkt('Rücklage', 'Beiträge zur Erhaltungsrücklage sind keine Kosten. Was aus der Rücklage bezahlt wurde, belastet niemanden noch einmal.');
        const mit = a.gruppen.map((g) => g.art).filter((q, i, l) => l.indexOf(q) === i && er.texte[q]); if (mit.length) { s.text('Zu einzelnen Kosten', { g: 11, fett: true, ab: 12 }); mit.forEach((q) => s.text(q + ': ' + er.texte[q], { ab: 3 })); }
        s.text(kopf.entwurf ? 'Entwurf. Noch nicht von einer zweiten Person geprüft.' : 'Erstellt von ' + person(kopf.erstellt.wer) + ' am ' + x.datum(kopf.erstellt.am) + ', geprüft und freigegeben von ' + person(kopf.freigegeben.wer) + ' am ' + x.datum(kopf.freigegeben.am) + '.', { g: 9, ab: 20 });
      });
      return s.fertig('Jahresabrechnung ' + a.jahr);
    }
    function planPdf(p, wer, ids) {
      const s = satz(), h = finde(x.S.haeuser, p.haus), vs = W.vorschuesse(x.S, p);
      wer.forEach((id, nr) => { if (nr) s.neu(); const es = vs.filter((v) => v.vermieter === id && passt(ids, v.wohnung)); anschrift(s, id);
        s.text('Wirtschaftsplan ' + p.jahr + (p.beschlossenAm ? '' : ' - Entwurf'), { g: 17, fett: true, ab: 0 }); s.text('Wohnungseigentümergemeinschaft ' + D.adresse(h) + (p.beschlossenAm ? ', beschlossen am ' + x.datum(p.beschlossenAm) : ''), { ab: 3 });
        s.text('Ihr Hausgeld', { g: 12, fett: true, ab: 16 }); s.tabelle(['Wohnung', 'Kosten im Monat', 'Rücklage im Monat', 'Hausgeld im Monat'], es.map((e) => [wohnung(e.wohnung).lage, euro(e.kosten), euro(e.ruecklage), euro(e.monat)]).concat(es.length > 1 ? [summe(['Zusammen', euro(es.reduce((n, e) => n + e.kosten, 0)), euro(es.reduce((n, e) => n + e.ruecklage, 0)), euro(es.reduce((n, e) => n + e.monat, 0))])] : []), [290, 415, 539]);
        s.text('Geplante Kosten der Gemeinschaft im Jahr', { g: 12, fett: true, ab: 18 }); s.tabelle(['Kostenart', 'Verteilt nach', 'Betrag'], p.positionen.map((q) => [q.art, D.standardSchluessel(x.S, p.haus, q.art) === 'heizung' ? 'Wohnfläche, geschätzt' : schluessel(D.standardSchluessel(x.S, p.haus, q.art)), euro(W.cent(q.betrag))]).concat([['Erhaltungsrücklage', schluessel('mea'), euro(W.cent(p.ruecklage))], summe(['Zusammen', '', euro(p.positionen.reduce((n, q) => n + W.cent(q.betrag), 0) + W.cent(p.ruecklage))])]), [{ links: 260 }, 539]);
        const ru = W.rundung(x.S, p); s.text('Die Monatsbeträge sind auf ganze Cent aufgerundet.' + (ru.summe ? ' In der Gemeinschaft kommen dadurch im Jahr ' + euro(ru.jahr) + ' zusammen, ' + euro(ru.summe) + ' mehr als geplant.' + (ru.kosten ? ' Was bei den Kosten zu viel gezahlt wird, kommt mit der Jahresabrechnung zurück.' : '') : ''), { g: 9 }); });
      return s.fertig('Wirtschaftsplan ' + p.jahr);
    }

    /* Jede andere Seite als PDF, genau so, wie sie gerade zu sehen ist: mit der gewählten Wohnung und dem gewählten Jahr. */
    function seitenPdf(main) {
      const s = satz(), t = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : ''), zahl = /^[+\-−]?[\d.,/]+( [€m²]+)?$|^$|^–$/;
      s.text(absender(), { g: 8, ab: 0 }); s.text(t(main.querySelector('h1')), { g: 17, fett: true, ab: 16 }); if (main.querySelector('.titel p')) s.text(t(main.querySelector('.titel p')), { ab: 3 });
      /* „Gestern“ stimmt auf Papier nur einen Tag lang. */
      const ohneHeute = (q) => q.replace(/\b(Gestern|Heute|Morgen)\b/, (z) => x.datum(D.tag({ Gestern: -1, Heute: 0, Morgen: 1 }[z])));
      if (fuerDatei && fuerDatei.ids.length) s.text('Nur ' + fuerDatei.ids.map((id) => wohnung(id).lage).join(', '), { ab: 3, fett: true });
      const tabelle = (tab) => { const zeilen = [...tab.querySelectorAll('tbody tr')].map((z) => Object.assign([...z.children].map((c, i) => (i ? t(c) : t(c).replace(t(c.querySelector('small')), '').trim() + (c.querySelector('small') ? ', ' + t(c.querySelector('small')) : ''))), { summe: z.classList.contains('summe') })), kopf = [...tab.querySelectorAll('thead th')].map(t);
        let g = 9, weiten; do { weiten = kopf.map((k, i) => Math.max(breite(k, g, true), ...zeilen.map((z) => breite(z[i] || '', g, z.summe))) + 10); g -= .5; } while (g > 5.5 && weiten.slice(1).reduce((n, b) => n + b, 0) > 483 - Math.min(150, weiten[0])); g += .5;
        const kanten = []; let kante = 539; for (let i = kopf.length - 1; i > 0; i -= 1) { kanten[i - 1] = zeilen.some((z) => !zahl.test(z[i] || '')) && tab.querySelectorAll('thead th')[i].classList.contains('links') ? { links: kante - weiten[i] + 10 } : kante; kante -= weiten[i]; }
        s.tabelle(kopf, zeilen, kanten.length ? kanten : [539], g); };
      main.querySelectorAll('.summen > div, h2, h3, table, .balken li, .gesamt-zeile, .zeile, .beschluss, .leer, p.klein').forEach((e) => {
        if (e.closest('details:not([open])')) return;
        if (e.tagName === 'TABLE') tabelle(e); else if (e.parentNode.classList.contains('summen')) s.text(t(e.querySelector('span')) + ': ' + t(e.querySelector('b')), { fett: true, ab: 4 }); else if (e.tagName === 'H2') s.text(t(e) + (t(e.parentNode.querySelector('.spalte')) === 'in Euro' ? ' (in Euro)' : ''), { g: 12, fett: true, ab: 18 }); else if (e.tagName === 'H3') s.text(t(e), { fett: true, ab: 10 });
        else if (e.closest('.balken') || e.classList.contains('gesamt-zeile')) s.text(t(e.querySelector('span')) + ': ' + t(e.querySelector('b')), { fett: !e.querySelector('button'), ab: 2 }); else if (e.classList.contains('zeile')) s.text([t(e.querySelector('b')), ohneHeute(t(e.querySelector('small'))), t(e.querySelector('.status, .mit-foto')), t(e.querySelector(':scope > span:not(.status):not(.mit-foto)'))].filter(Boolean).join(' · '), { ab: 5 }); else if (e.classList.contains('beschluss')) { s.text(t(e.querySelector('b')), { fett: true, ab: 8 }); s.text(t(e.querySelector('p')), { ab: 1 }); s.text(t(e.querySelector('small')), { g: 8, ab: 1 }); } else s.text(t(e), { g: 9 }); });
      return s.fertig(t(main.querySelector('h1')));
    }

    /* ---------- Aktionen ---------- */
    const notiz = (z, text) => z.verlauf.push({ am: x.jetzt(), wer: x.ich.id, text: text });
    const todoWeg = (id) => { x.S.todos = x.S.todos.filter((t) => t.abrechnung !== id); };
    const datei = (h, was, jahr, wer, lage) => was + '-' + jahr + '-' + x.dateiname(x.hausName(h)) + (wer ? '-' + x.dateiname(person(wer)) : '') + (lage || '') + '.pdf';
    /* Vor dem Herunterladen oder Teilen: für welche Wohnungen? Bei nur einer Wohnung wird nicht gefragt. */
    function fuerWelche(h, ws, tu) {
      if (ws.length < 2) { tu([], ''); return; }
      const mit = x.dateiweg(), vor = gewaehlt(h, true), da = (id) => passt(vor.filter((v) => ws.some((w) => w.id === v)), id); let alleVorher;
      x.formular('Für welche Wohnungen?', [{ n: 'alle', typ: 'haken', label: 'Alle Wohnungen', wert: ws.every((w) => da(w.id)) }].concat(ws.map((w, i) => ({ n: 'w' + i, typ: 'haken', label: w.lage + ', ' + dazu(w.id), wert: da(w.id) }))), mit.teilen ? 'Teilen' : 'Herunterladen', (f) => {
        const ids = ws.filter((w, i) => f['w' + i]).map((w) => w.id); if (!ids.length) return 'Bitte mindestens eine Wohnung anhaken.';
        mit.tu(() => { fuerDatei = { haus: h, ids: ids.length === ws.length ? [] : ids }; try { tu(fuerDatei.ids, ids.length === 1 ? '-' + x.dateiname(wohnung(ids[0]).lage) : ''); } finally { fuerDatei = null; } });
      }, (form) => {
        const alle = form.elements.alle, einzeln = ws.map((w, i) => form.elements['w' + i]);
        if (alleVorher !== undefined && alle.checked !== alleVorher) einzeln.forEach((e) => { e.checked = alle.checked; }); else alle.checked = einzeln.every((e) => e.checked);
        alleVorher = alle.checked;
      });
    }
    /* Die Seite wird für die Datei kurz mit der Auswahl gezeichnet und danach wieder wie vorher. */
    const seiteFuer = (h, alle, tu) => fuerWelche(h, eigene(h, alle), (ids, name) => {
      const offen = () => [...document.querySelectorAll('main details')], auf = offen().map((d) => d.open), zeige = () => { x.zeichne(); offen().forEach((d, i) => { d.open = !!auf[i]; }); };
      zeige(); try { tu(name); } finally { fuerDatei = null; zeige(); }
    });
    const JAHR = /^20\d\d$/, betragFehlt = (n) => n == null || n < 0;
    const A = {
      'wohnung-waehlen'(kennung) { const i = kennung.indexOf('/'); wahl[kennung.slice(0, i)] = kennung.slice(i + 1); x.zeichne(); const k = document.querySelector('.wohnungswahl [aria-pressed=true]'); if (k) k.focus({ preventScroll: true }); },
      plan(kennung) {
        const [hId, jahr] = kennung.split('/'), h = finde(x.S.haeuser, hId); if (!h || !darf(hId) || !JAHR.test(jahr)) return;
        const p0 = W.planVon(x.S, hId, jahr); if (p0 && p0.beschlossenAm) return;
        const arten = D.ARTEN.filter((a) => a !== 'Kauf der Immobilie'), alt = p0 ? null : ['1', '2'].map((n) => W.rechne(x.S, hId, String(+jahr - n))).find((a) => a.gruppen.length), letzter = W.planVon(x.S, hId, String(+jahr - 1));
        const wert = (a) => { if (p0) return (p0.positionen.find((q) => q.art === a) || {}).betrag || ''; const c = alt ? alt.gruppen.filter((g) => g.art === a).reduce((n, g) => n + g.betrag, 0) : 0; return c ? Math.ceil(c / 5000) * 50 : ''; };
        x.formular('Wirtschaftsplan ' + jahr, (alt ? [{ n: 'info', typ: 'html', html: '<p class="leise">Vorgeschlagen sind die Kosten aus ' + alt.jahr + ', auf 50 € aufgerundet.</p>' }] : []).concat(arten.map((a, i) => ({ n: 'a' + i, typ: 'geld', label: a, wert: wert(a) })), [{ n: 'rl', typ: 'geld', label: 'Beitrag zur Erhaltungsrücklage', wert: p0 ? p0.ruecklage : letzter ? letzter.ruecklage : '', pflicht: true }]), 'Speichern', (f) => {
          const p = W.planVon(x.S, hId, jahr); if (p && p.beschlossenAm) return x.VERALTET;
          const pos = arten.map((a, i) => ({ art: a, betrag: f['a' + i] })).filter((q) => q.betrag > 0); if (!pos.length) return 'Bitte mindestens eine Kostenart eintragen.';
          x.aendern(() => { if (p) { p.positionen = pos; p.ruecklage = f.rl; } else x.S.plaene.push({ id: x.neueId('pl'), haus: hId, jahr: jahr, positionen: pos, ruecklage: f.rl }); }, 'Plan gespeichert', '#/weg/' + hId + '/plan/' + jahr);
        });
      },
      'plan-beschluss'(id) {
        const p0 = finde(x.S.plaene, id); if (!p0 || !darf(p0.haus)) return;
        x.formular('Beschluss zum Wirtschaftsplan ' + p0.jahr, [{ n: 'am', typ: 'date', label: 'Beschlossen am', wert: x.heute(), pflicht: true, hilfe: 'Danach steht der Plan fest, und die Eigentümer sehen ihn.' }], 'Eintragen', (f) => { const p = finde(x.S.plaene, id); if (!p) return x.VERALTET; if (f.am > x.heute()) return 'Das Datum liegt in der Zukunft.'; x.aendern(() => { p.beschlossenAm = f.am; }, 'Beschlossen. Die Eigentümer sehen den Plan.'); });
      },
      'plan-oeffnen'(id) { const p = finde(x.S.plaene, id); if (!p || !darf(p.haus)) return; x.aendern(() => { delete p.beschlossenAm; }, 'Der Plan lässt sich wieder ändern. Bis zum neuen Beschluss sehen ihn die Eigentümer nicht.'); },
      'plan-pdf'(id) { const p = finde(x.S.plaene, id); if (!p || !R.weg(x.S, x.ich, p.haus) || !(verwaltet() || p.beschlossenAm)) return; const h = finde(x.S.haeuser, p.haus); fuerWelche(h.id, eigene(h.id), (ids, name) => x.alsDatei(planPdf(p, [...new Set(eigene(h.id).filter((w) => passt(ids, w.id)).map((w) => w.vermieter))], ids), datei(h, 'Wirtschaftsplan', p.jahr, verwaltet() ? '' : x.ich.id, name))); },
      zahlung(kennung) {
        const [hId, jahr] = kennung.split('/'); if (!darf(hId) || !W.planVon(x.S, hId, jahr)) return; const vs = W.hausgeld(x.S, hId, jahr, x.heute());
        x.formular('Zahlung eintragen', [{ n: 'w', typ: 'wahl', label: 'Wohnung', opt: vs.map((v, i) => [i, wohnung(v.wohnung).lage + ', ' + person(v.vermieter) + (v.offen > 0 ? ', offen ' + euro(v.offen) : '')]), wert: Math.max(0, vs.findIndex((v) => v.offen > 0)) }, { n: 'betrag', typ: 'geld', label: 'Betrag in Euro', pflicht: true, wert: (vs.find((v) => v.offen > 0) || { monat: vs[0].monat }).monat / 100 }, { n: 'datum', typ: 'date', label: 'Eingegangen am', wert: x.heute(), pflicht: true }, { n: 'text', label: 'Vermerk' }], 'Eintragen', (f) => {
          if (!f.betrag) return 'Bitte einen Betrag eintragen.'; if (f.datum > x.heute()) return 'Das Datum liegt in der Zukunft.';
          x.aendern(() => x.S.zahlungen.push({ id: x.neueId('z'), haus: hId, wohnung: vs[+f.w].wohnung, von: vs[+f.w].geteilt ? vs[+f.w].vermieter : undefined, jahr: jahr, datum: f.datum, betrag: f.betrag, text: f.text || undefined }), 'Zahlung eingetragen');
        });
      },
      /* Ohne Bankanbindung: einmal im Monat den Kontoauszug daneben legen und abhaken, wer bezahlt hat. */
      'monat-verbuchen'(kennung) {
        const [hId, jahr] = kennung.split('/'); if (!darf(hId) || !W.planVon(x.S, hId, jahr)) return; const vs = W.hausgeld(x.S, hId, jahr, x.heute()), fehlt = vs.filter((v) => v.offen >= v.monat);
        if (!fehlt.length) { x.hinweis('Bis heute ist alles bezahlt.'); return; }
        x.formular('Monat verbuchen', [{ n: 'info', typ: 'html', html: '<p class="leise">Bitte abhaken, wer laut Kontoauszug bezahlt hat. Gezeigt wird, wem noch mindestens ein Monat fehlt.</p>' }, { n: 'datum', typ: 'date', label: 'Eingegangen am', wert: x.heute(), pflicht: true }].concat(fehlt.map((v, i) => ({ n: 'w-' + i, typ: 'haken', label: wohnung(v.wohnung).lage + ', ' + person(v.vermieter) + ', ' + euro(v.monat) }))), 'Eintragen', (f) => {
          const da = fehlt.filter((v, i) => f['w-' + i]); if (!da.length) return 'Bitte mindestens eine Wohnung abhaken.'; if (f.datum > x.heute()) return 'Das Datum liegt in der Zukunft.';
          x.aendern(() => da.forEach((v) => x.S.zahlungen.push({ id: x.neueId('z'), haus: hId, wohnung: v.wohnung, von: v.geteilt ? v.vermieter : undefined, jahr: jahr, datum: f.datum, betrag: v.monat / 100 })), da.length === 1 ? 'Eine Zahlung eingetragen' : da.length + ' Zahlungen eingetragen');
        });
      },
      'zahlung-weg'(id) { const z = finde(x.S.zahlungen, id); if (!z || !darf(z.haus)) return; x.aendern(() => { x.S.zahlungen = x.S.zahlungen.filter((q) => q !== z); }, 'Zahlung entfernt'); },
      'ruecklage-neu'(hId) {
        if (!darf(hId)) return;
        x.formular('Bewegung auf dem Rücklagenkonto', [{ n: 'art', typ: 'wahl', label: 'Art', opt: [['zufuehrung', 'Beitrag vom Hausgeldkonto'], ['entnahme', 'Entnahme auf das Hausgeldkonto'], ['zinsen', 'Zinsen']] }, { n: 'betrag', typ: 'geld', label: 'Betrag in Euro', pflicht: true }, { n: 'datum', typ: 'date', label: 'Datum', wert: x.heute(), pflicht: true }, { n: 'text', label: 'Wofür?', hilfe: 'Zum Beispiel: Dach über dem Eingang' }], 'Eintragen', (f) => { if (!f.betrag) return 'Bitte einen Betrag eintragen.'; if (f.datum > x.heute()) return 'Das Datum liegt in der Zukunft.'; x.aendern(() => x.S.ruecklage.push({ id: x.neueId('b'), haus: hId, datum: f.datum, art: f.art, betrag: f.betrag, text: f.text }), 'Eingetragen'); });
      },
      kontostand(hId) {
        if (!darf(hId)) return; const da = (k, j) => (x.S.kontostaende.find((q) => q.haus === hId && q.konto === k && q.datum === j + '-12-31') || {}).betrag, j0 = String(+vorjahr() - 1);
        x.formular('Kontostände am Jahresende', [{ n: 'jahr', typ: 'wahl', label: 'Stand am 31.12.', opt: [j0, vorjahr()].map((j) => [j, j]), wert: j0 }, { n: 'giro', typ: 'geld', label: 'Hausgeldkonto in Euro', wert: da('giro', j0), pflicht: true }, { n: 'rl', typ: 'geld', label: 'Rücklagenkonto in Euro', wert: da('ruecklage', j0), pflicht: true, hilfe: 'So, wie es auf dem Kontoauszug steht.' }], 'Speichern', (f) => {
          x.aendern(() => { [['giro', f.giro], ['ruecklage', f.rl]].forEach((q) => { x.S.kontostaende = x.S.kontostaende.filter((k) => !(k.haus === hId && k.konto === q[0] && k.datum === f.jahr + '-12-31')); x.S.kontostaende.push({ id: x.neueId('k'), haus: hId, konto: q[0], datum: f.jahr + '-12-31', betrag: q[1] }); }); }, 'Gespeichert');
        }, (form) => { const e = form.elements; if (form.dataset.jahr && form.dataset.jahr !== e.jahr.value) [['giro', 'giro'], ['rl', 'ruecklage']].forEach((q) => { const b = da(q[1], e.jahr.value); e[q[0]].value = b == null ? '' : String(b).replace('.', ','); }); form.dataset.jahr = e.jahr.value; });
      },
      erlaeuterung(kennung) {
        const [hId, jahr] = kennung.split('/'), frei = () => { const z = W.aktuelle(x.S, hId, jahr); return darf(hId) && JAHR.test(jahr) && (!z || ['entwurf', 'zurueck'].includes(z.status)); }; if (!frei()) return;
        const e = erlaeuterungVon(null, hId, jahr), pv = W.planVergleich(W.rechne(x.S, hId, jahr));
        x.formular('Erläuterungen ' + jahr, [{ n: 'allgemein', typ: 'lang', label: 'Was war besonders in diesem Jahr?', wert: e.allgemein, hilfe: 'Steht am Ende der Abrechnung. Alles hier ist freiwillig.' }].concat(pv.map((q, i) => ({ n: 't' + i, typ: 'lang', label: q.art, wert: e.texte[q.art], hilfe: 'Geplant ' + euro(q.plan) + ', tatsächlich ' + euro(q.ist) }))), 'Speichern', (f) => {
          if (!frei()) return x.VERALTET; const texte = {}; pv.forEach((q, i) => { const t = (f['t' + i] || '').trim(); if (t) texte[q.art] = t; });
          x.aendern(() => { x.S.erlaeuterungen = (x.S.erlaeuterungen || []).filter((q) => !(q.haus === hId && q.jahr === jahr)).concat({ haus: hId, jahr: jahr, allgemein: (f.allgemein || '').trim(), texte: texte }); }, 'Gespeichert');
        });
      },
      einreichen(kennung) {
        const [hId, jahr] = kennung.split('/'); if (!darf(hId)) return; const a = W.rechne(x.S, hId, jahr), f = W.kontrollen(x.S, hId, jahr, a).filter((q) => !q.ok), z = W.aktuelle(x.S, hId, jahr);
        if (z && !['entwurf', 'zurueck'].includes(z.status)) return;
        if (f.length) { x.hinweis('Noch nicht möglich: ' + f[0].text + '. ' + f[0].warum); return; }
        x.aendern(() => { let n = z; if (!n) { n = { id: x.neueId('ab'), haus: hId, jahr: jahr, version: 1, verlauf: [] }; x.S.abrechnungen.push(n); } n.status = 'pruefung'; n.werte = a; n.erlaeuterung = JSON.parse(JSON.stringify(erlaeuterungVon(null, hId, jahr))); n.erstellt = { wer: x.ich.id, am: x.heute() }; delete n.hand; delete n.warum; delete n.pruefer; notiz(n, 'Zur Prüfung gegeben'); todoWeg(n.id);
          x.S.todos.push({ id: x.neueId('t'), haus: hId, abrechnung: n.id, text: 'Jahresabrechnung ' + jahr + ' prüfen', info: 'Eingereicht von ' + x.ich.name + '. Prüfen kann nur eine zweite Person: Häuser, ' + x.hausName(finde(x.S.haeuser, hId)) + ', Jahresabrechnung.', rhythmus: null, faellig: x.heute(), foto: false }); }, 'Eingereicht. Jetzt prüft eine zweite Person.');
      },
      zurueckziehen(id) { const z = finde(x.S.abrechnungen, id); if (!z || z.status !== 'pruefung' || z.erstellt.wer !== x.ich.id) return; x.aendern(() => { z.status = 'entwurf'; delete z.hand; notiz(z, 'Zurückgezogen'); todoWeg(id); }, 'Zurückgezogen'); },
      handzahlen(id) {
        const z0 = finde(x.S.abrechnungen, id); if (!z0 || !R.pruefen(x.S, x.ich, z0)) return; const b = z0.hand || {};
        x.formular('Vom Kontoauszug und aus den Belegen', W.handzahlen(z0.werte).map((q) => ({ n: q[0], typ: q[0] === 'anzahl' ? 'number' : 'geld', label: q[1] + (q[0] === 'anzahl' ? '' : ' in Euro'), wert: b[q[0]], pflicht: true })), 'Vergleichen', (f) => {
          const z = finde(x.S.abrechnungen, id); if (!z || !R.pruefen(x.S, x.ich, z)) return x.VERALTET; const hand = Object.fromEntries(W.handzahlen(z.werte).map((q) => [q[0], q[0] === 'anzahl' ? Math.round(+f.anzahl) : f[q[0]]])); if (Object.values(hand).some(betragFehlt)) return 'Bitte alle Zahlen eintragen.';
          const falsch = W.vergleiche(z.werte, hand).filter((q) => !q.ok).length; x.aendern(() => { z.hand = hand; notiz(z, falsch ? 'Zahlen eingetragen, ' + falsch + (falsch === 1 ? ' weicht ab' : ' weichen ab') : 'Zahlen eingetragen, alle stimmen'); }, falsch ? 'Es gibt Abweichungen' : 'Alles stimmt auf den Cent');
        });
      },
      zurueckgeben(id) {
        const z0 = finde(x.S.abrechnungen, id); if (!z0 || !R.pruefen(x.S, x.ich, z0)) return;
        x.formular('Zurückgeben an ' + person(z0.erstellt.wer), [{ n: 'warum', typ: 'lang', label: 'Was stimmt nicht?', pflicht: true }], 'Zurückgeben', (f) => { const z = finde(x.S.abrechnungen, id); if (!z || !R.pruefen(x.S, x.ich, z)) return x.VERALTET; x.aendern(() => { z.status = 'zurueck'; z.warum = f.warum; z.pruefer = x.ich.id; notiz(z, 'Zurückgegeben: ' + f.warum); todoWeg(id); x.S.todos.push({ id: x.neueId('t'), haus: z.haus, abrechnung: id, text: 'Jahresabrechnung ' + z.jahr + ' überarbeiten', info: 'Zurückgegeben von ' + x.ich.name + ': ' + f.warum, rhythmus: null, faellig: x.heute(), foto: false }); }, 'Zurückgegeben'); });
      },
      'freigabe-weg'(id) {
        const z0 = finde(x.S.abrechnungen, id); if (!z0 || !R.pruefen(x.S, x.ich, z0)) return;
        x.formular('Jahresabrechnung ' + z0.jahr + ' freigeben', [{ n: 'info', typ: 'html', html: '<p>Danach sehen alle Eigentümer die Abrechnung, und diese Fassung lässt sich nicht mehr ändern.</p>' }, { n: 'gesehen', typ: 'haken', label: 'Ich habe die Einzelabrechnungen durchgesehen' }], 'Freigeben', (f) => {
          const z = finde(x.S.abrechnungen, id); if (!f.gesehen) return 'Bitte zuerst bestätigen.';
          if (!z || !R.pruefen(x.S, x.ich, z) || !z.hand || !W.vergleiche(z.werte, z.hand).every((q) => q.ok) || !W.gleich(z.werte, W.rechne(x.S, z.haus, z.jahr)) || W.kontrollen(x.S, z.haus, z.jahr, z.werte).some((q) => !q.ok)) return x.VERALTET;
          x.aendern(() => { x.S.abrechnungen.forEach((q) => { if (q.haus === z.haus && q.jahr === z.jahr && q.status === 'freigegeben') q.status = 'ersetzt'; }); z.status = 'freigegeben'; z.freigegeben = { wer: x.ich.id, am: x.heute() }; notiz(z, 'Geprüft und freigegeben'); todoWeg(id); }, 'Freigegeben. Die Eigentümer sehen die Abrechnung jetzt.');
        });
      },
      korrektur(id) {
        const z0 = finde(x.S.abrechnungen, id); if (!z0 || !darf(z0.haus) || z0.status !== 'freigegeben') return;
        x.formular('Freigegebene Abrechnung korrigieren', [{ n: 'grund', typ: 'lang', label: 'Was wird korrigiert und warum?', pflicht: true, hilfe: 'Die Eigentümer lesen das. Die bisherige Fassung bleibt gültig, bis die neue geprüft und freigegeben ist.' }], 'Neue Fassung beginnen', (f) => { const z = finde(x.S.abrechnungen, id); if (!z || W.aktuelle(x.S, z.haus, z.jahr) !== z) return x.VERALTET; x.aendern(() => { const n = { id: x.neueId('ab'), haus: z.haus, jahr: z.jahr, version: z.version + 1, status: 'entwurf', grund: f.grund, verlauf: z.verlauf.slice() }; notiz(n, 'Korrektur begonnen: ' + f.grund); x.S.abrechnungen.push(n); }, 'Neue Fassung begonnen'); });
      },
      /* Kennung: Fassung, Fassung/Eigentümer oder Haus/Jahr für den Entwurf. */
      'abrechnung-pdf'(kennung) {
        const [id, wer] = kennung.split('/'), z = finde(x.S.abrechnungen, id);
        if (z) { if (!R.abrechnung(x.S, x.ich, z) || !z.freigegeben) return; const wz = W.mitEmpfaenger(x.S, z), h = finde(x.S.haeuser, z.haus), alle = [...new Set(wz.einzeln.map((e) => e.vermieter))], einer = verwaltet() ? wer : x.ich.id; if (einer && !alle.includes(einer)) return; const es = wz.einzeln.filter((e) => !einer || e.vermieter === einer); fuerWelche(h.id, es.map((e) => ({ id: e.wohnung, lage: e.lage })), (ids, name) => x.alsDatei(abrechnungPdf(wz, alle.filter((w) => es.some((e) => e.vermieter === w && passt(ids, e.wohnung))), z, ids), datei(h, 'Jahresabrechnung', z.jahr, einer, name))); return; }
        const h = finde(x.S.haeuser, id); if (!h || !darf(id) || !JAHR.test(wer)) return; const a = W.rechne(x.S, id, wer); fuerWelche(id, a.einzeln.map((e) => ({ id: e.wohnung, lage: e.lage })), (ids, name) => x.alsDatei(abrechnungPdf(a, [...new Set(a.einzeln.filter((e) => passt(ids, e.wohnung)).map((e) => e.vermieter))], { entwurf: true }, ids), datei(h, 'Entwurf-Jahresabrechnung', wer, '', name)));
      },
      beschluss(hId) {
        if (!darf(hId)) return;
        x.formular('Beschluss eintragen', [{ n: 'datum', typ: 'date', label: 'Datum der Versammlung', wert: x.heute(), pflicht: true }, { n: 'ort', label: 'Ort', pflicht: true }, { n: 'text', typ: 'lang', label: 'Wortlaut des Beschlusses', pflicht: true, hilfe: 'So, wie er verkündet wurde.' }, { n: 'ergebnis', typ: 'wahl', label: 'Ergebnis', opt: ['Angenommen', 'Abgelehnt'].map((a) => [a, a]) }, { n: 'stimmen', label: 'Stimmen', hilfe: 'Zum Beispiel: 746 von 1.000 Anteilen dafür' }], 'Eintragen', (f) => { x.aendern(() => x.S.beschluesse.push({ id: x.neueId('bs'), haus: hId, nr: Math.max(0, ...x.S.beschluesse.filter((b) => b.haus === hId).map((b) => b.nr)) + 1, datum: f.datum, ort: f.ort, text: f.text, ergebnis: f.ergebnis, stimmen: f.stimmen, eingetragen: x.heute() }), 'In die Beschluss-Sammlung aufgenommen'); });
      },
      'beschluss-vermerk'(id) { const b0 = finde(x.S.beschluesse, id); if (!b0 || !darf(b0.haus)) return; x.formular('Vermerk zu Nr. ' + b0.nr, [{ n: 'vermerk', label: 'Vermerk', wert: b0.vermerk, hilfe: 'Zum Beispiel: angefochten am …, aufgehoben am …' }], 'Speichern', (f) => { const b = finde(x.S.beschluesse, id); if (!b) return x.VERALTET; x.aendern(() => { b.vermerk = f.vermerk || undefined; }, 'Gespeichert'); }); }
    };

    const U = window.ZuhauseUmlageSeiten(x, { tafel: tafel, summe: summe, mitName: mitName, geld: geld, euro: euro, EURO: EURO, ergebnis: ergebnis, satz: satz, absender: absender, anschrift: anschrift, datei: datei, jahre: jahre, link: link, leiste: leiste, nurWahl: nurWahl, gewaehlt: gewaehlt, passt: passt, fuerWelche: fuerWelche, eigene: eigene, person: person, wohnung: wohnung, verwaltet: verwaltet, darf: darf, schluessel: schluessel, mitZeichen: mitZeichen });
    Object.keys(U.aktionen).forEach((k) => { if (A[k]) throw new Error('Doppelte Aktion: ' + k); }); Object.assign(A, U.aktionen);

    return { umlage: U, reiter: reiter, leiste: leiste, gewaehlt: gewaehlt, seitenPdf: seitenPdf, seiteFuer: seiteFuer, passt: passt, seite: (hId, r, jahr, wer) => { const h = finde(x.S.haeuser, hId); return h && (R.weg(x.S, x.ich, hId) || (r === 'nebenkosten' && ['verwaltung', 'vermieter'].includes(x.ich.rolle) && R.haus(x.S, x.ich, hId))) && SEITEN[r] ? SEITEN[r](h, jahr, wer) : null; }, aktionen: A };
  };
})();
