/* Zuhause - was aus der Jahresabrechnung folgt: Nebenkostenabrechnung für die Mieter, Bescheinigung nach § 35a, gebuchte Nachzahlungen,
 * Eigentümerwechsel und die Einladung zur Versammlung. Gerechnet wird in umlage.js und weg.js.
 * `x` sind die Bausteine aus app.js, `b` die aus weg-seiten.js; x.S und x.ich sind immer der aktuelle Stand. */
(function () {
  'use strict';
  const M = window.ZuhauseUmlage, W = window.ZuhauseWeg, R = window.ZuhauseRechte, D = window.ZuhauseDaten;
  window.ZuhauseUmlageSeiten = function (x, b) {
    const esc = x.esc, finde = x.finde, geld = b.geld, euro = b.euro, tafel = b.tafel, person = b.person, wohnung = b.wohnung, verwaltet = b.verwaltet, link = b.link, summe = b.summe, mitName = b.mitName, dieses = () => x.heute().slice(0, 4), vorjahr = () => String(+dieses() - 1), JAHR = /^20\d\d$/;
    const cent = W.cent, hausVon = (id) => finde(x.S.haeuser, id), haus = (h) => x.hausName(h), leise = (t) => '<p class="klein leise">' + esc(t) + '</p>', kasten = (titel, text) => '<div class="kasten still"><b>' + esc(titel) + '</b><span>' + esc(text) + '</span></div>';
    const grundVoll = () => verwaltet() && R.recht(x.S, x.ich, 'geld');

    /* ---------- Nebenkostenabrechnung ---------- */
    const darfNk = (wId, jahr) => { const w = finde(x.S.wohnungen, wId); return !!w && w.art !== 'garage' && JAHR.test(jahr) && (grundVoll() || (x.ich.rolle === 'vermieter' && D.eigentuemerAm(w, jahr + '-12-31') === x.ich.id)); };
    /* Eigene Kosten des Vermieters sieht die Verwaltung nicht, dann kann auch nur er fertigstellen. */
    const eigene = (wId, jahr) => { const w = finde(x.S.wohnungen, wId), p = finde(x.S.personen, D.eigentuemerAm(w, jahr + '-12-31')) || {}; return verwaltet() && M.direkte(x.S, w, jahr, p).some((r) => r.eigen); };
    const sicht = () => (verwaltet() ? Object.assign({}, x.S, { rechnungen: x.S.rechnungen.filter((r) => !r.eigen) }) : x.S);
    const eintrag = (wId, jahr, m) => M.eintragVon(x.S, wId, jahr, m), rechne = (wId, jahr, m) => M.rechne(sicht(), wId, jahr, m), stand = (wId, jahr, m) => { const n = eintrag(wId, jahr, m); return n && n.werte ? n.werte : rechne(wId, jahr, m); };
    const kurz = (d) => x.datum(d), zeit = (a) => kurz(a.von) + ' bis ' + kurz(a.bis), zuviel = (c) => (c > 0 ? 'Nachzahlung ' + euro(c) : c < 0 ? 'Guthaben ' + euro(-c) : 'Ausgeglichen');
    const teilt = (z) => (z.zusatz ? 'Direkt' : z.schluessel === 'direkt' ? 'Nur diese Wohnung' : z.schluessel === 'heizung' ? 'Messdienst' : D.SCHLUESSEL[z.schluessel] + (z.teile && z.schluessel !== 'einheit' ? ', ' + (z.teil / 100).toLocaleString('de-DE') + ' von ' + (z.teile / 100).toLocaleString('de-DE') : ''));
    const name = (z) => (z.text ? z.art + ': ' + z.text : z.art);
    const tageBis = (d) => Math.round((new Date(d + 'T12:00') - new Date(x.heute() + 'T12:00')) / 86400000);
    function fristText(jahr, offen, eine) {
      const f = M.frist(jahr), n = tageBis(f); if (!offen) return '';
      return n < 0 ? '<p class="rot-text frist">Die Frist ist am ' + kurz(f) + ' abgelaufen. Nachzahlungen lassen sich danach in der Regel nicht mehr verlangen, Guthaben müssen trotzdem ausgezahlt werden.</p>' : '<p class="' + (n <= 30 ? 'rot-text' : 'leise') + ' frist">' + (eine ? 'Diese Abrechnung muss' : offen === 1 ? 'Eine Abrechnung muss' : offen + ' Abrechnungen müssen') + ' bis zum ' + kurz(f) + (eine ? ' angekommen sein' : ' bei den Mieter/innen sein') + (n <= 30 ? n ? ', noch ' + n + (n === 1 ? ' Tag' : ' Tage') : ', das ist heute' : '') + '.</p>';
    }
    function nebenkosten(h, jahr0, wer) {
      const da = new Set(x.S.rechnungen.filter((r) => r.haus === h.id && !r.eigen && r.bezahltAm).map((r) => r.bezahltAm.slice(0, 4)).concat((x.S.nebenkosten || []).filter((n) => n.haus === h.id).map((n) => n.jahr), vorjahr())), alle = [...da].filter((j) => j < dieses() && j >= String(+dieses() - 4)).sort().reverse(), jahr = alle.includes(jahr0) ? jahr0 : alle[0];
      if (wer) return nkSeite(h, jahr, wer);
      const zeilen = M.uebersicht(x.S, h.id, jahr).filter((z) => darfNk(z.wohnung, jahr)), offen = zeilen.filter((z) => !(eintrag(z.wohnung, jahr, z.mieter) || {}).werte).length, g = M.grundlage(sicht(), h.id, jahr);
      return x.seite('Nebenkosten ' + jahr, haus(h) + ', Abrechnung für die Mieter/innen') + (alle.length > 1 ? b.jahre(h.id, 'nebenkosten', jahr, alle) : '') + (zeilen.length ? fristText(jahr, offen) : '') +
        (g.fehlt.length ? '<div class="kasten still"><b>Noch nicht möglich</b>' + g.fehlt.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' : '') +
        x.abschnitt('Mieter/innen', x.liste(zeilen.map((z) => { const n = eintrag(z.wohnung, jahr, z.mieter), a = stand(z.wohnung, jahr, z.mieter), fertig = n && n.werte; return '<a class="zeile" href="' + link(h.id, 'nebenkosten') + '/' + jahr + '/' + esc(z.wohnung + '~' + z.mieter) + '"><div><b>' + esc(z.name) + '</b><small>' + esc(wohnung(z.wohnung).lage + (a.tage < a.jahrestage ? ', ' + zeit(a) : '') + (verwaltet() ? ' · ' + person(z.vermieter) : '')) + '</small></div>' + (g.fehlt.length && !fertig ? '' : '<span>' + esc(zuviel(a.ergebnis)) + '</span>') + '<span class="status">' + (fertig ? 'Fertig' : 'Entwurf') + '</span>' + x.I.weiter + '</a>'; }), 'In diesem Jahr war hier nichts vermietet.')) +
        leise('Weitergegeben wird nur, was laut Mietvertrag umlegbar ist. Verwaltung, Reparaturen und Rücklage bleiben beim Eigentümer.');
    }
    const nkTafel = (a) => { const geteilt = a.zeilen.some((z) => z.geteilt); return tafel(['Kostenart', '<<Verteilt nach', 'Insgesamt'].concat(geteilt ? ['Wohnung, ganzes Jahr'] : [], 'Anteil'), a.zeilen.map((z) => [name(z), teilt(z), geld(z.gesamt)].concat(geteilt ? [geld(z.betrag)] : [], geld(z.anteil))).concat([summe(['Zusammen', '', ''].concat(geteilt ? [''] : [], geld(a.kosten)))]), true); };
    const steuerTafel = (s) => tafel(['Arbeit im Haus', '<<Art', 'Davon Arbeitskosten', 'Anteil'], s.zeilen.map((z) => [z.art, M.NAMEN[z.kat], geld(z.lohn), geld(z.anteil)]).concat([summe(['Zusammen', '', '', geld(s.summen.dienst + s.summen.handwerk)])]), true);
    function nkSeite(h, jahr, kennung) {
      const [wId, m] = kennung.split('~'), zurueck = x.zurueck(link(h.id, 'nebenkosten') + '/' + jahr, 'Nebenkosten ' + jahr); if (!darfNk(wId, jahr) || wohnung(wId).haus !== h.id) return null; const a = stand(wId, jahr, m); if (!a) return null;
      const id = esc(jahr + '/' + wId + '~' + m), n = eintrag(wId, jahr, m) || {}, fertig = !!n.werte, nurEr = !fertig && eigene(wId, jahr), geht = !a.fehlt.length && !nurEr, v = verwaltet();
      const neu = fertig ? rechne(wId, jahr, m) : null, anders = neu && !nurVerborgen(wId, jahr) && (neu.kosten !== a.kosten || neu.ergebnis !== a.ergebnis);
      return zurueck + x.seite('Nebenkostenabrechnung ' + jahr, a.name + ', ' + a.lage + ', ' + zeit(a), (fertig ? x.knopf('nk-korrigieren', 'Korrigieren', { id: id, k: 'knopf zwei' }) : geht ? x.knopf('nk-fertig', 'Fertig machen', { id: id }) : '') + x.werkzeuge('nk-pdf', id)) +
        (fertig ? '<p class="beruhigt">' + x.I.haken + '<span>Fertig seit ' + kurz(n.fertig.am) + ', von ' + esc(person(n.fertig.wer)) + '. ' + esc(a.name) + ' findet sie unter Dokumente.</span></p>' : fristText(jahr, 1, true)) +
        (anders ? kasten('Seitdem hat sich etwas geändert', 'Neu gerechnet käme heraus: ' + zuviel(neu.ergebnis) + '. Soll das gelten, bitte korrigieren.') : '') + (a.fehlt.length && !fertig ? '<div class="kasten still"><b>Noch nicht möglich</b>' + a.fehlt.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' : '') + (nurEr ? kasten('Fertig machen kann hier nur der Vermieter', person(a.vermieter) + ' hat eigene Kosten eingetragen, die weitergegeben werden und die nur dort zu sehen sind, zum Beispiel die Grundsteuer.') : '') +
        '<div class="summen"><div><b>' + euro(a.kosten) + '</b><span>Kosten</span></div><div><b>' + euro(a.voraus) + '</b><span>vorausgezahlt' + (a.bestaetigt ? '' : ', laut Mietvertrag') + '</span></div><div><b>' + euro(Math.abs(a.ergebnis)) + '</b><span>' + (a.ergebnis > 0 ? 'Nachzahlung' : a.ergebnis < 0 ? 'Guthaben' : 'Ausgeglichen') + '</span></div></div>' +
        x.abschnitt('Das zahlt ' + a.name, nkTafel(a) + (a.zeilen.some((z) => z.gradtage) ? leise('Heizung: nach Gradtagszahlen auf den Zeitraum verteilt. Nennt der Messdienst einen Betrag für die Zeit bis zum Auszug, bitte diesen eintragen.') : '') + (a.hinweise || []).map(leise).join('') +
          (fertig ? '' : '<p class="textwege">' + x.knopf('nk-arten', 'Was wird umgelegt?', { id: a.vermieter, k: 'textknopf' }) + x.knopf('nk-kosten', 'Weitere Kosten', { id: id, k: 'textknopf' }) + (a.tage < a.jahrestage ? x.knopf('nk-zahlen', 'Heizkosten vom Messdienst', { id: id, k: 'textknopf' }) : '') + '</p>' + (n.zusatz || []).map((z) => '<div class="zeile"><div><b>' + esc(z.text) + '</b></div><span>' + euro(cent(z.betrag)) + '</span>' + x.knopf('nk-kosten-weg', 'Entfernen', { id: n.id + '/' + z.id, k: 'textknopf' }) + '</div>').join('')), b.EURO) +
        '<div class="spalten">' + x.abschnitt('Das bleibt beim Eigentümer', a.bleibt.length || a.leer ? tafel(['Kostenart', 'Betrag'], a.bleibt.map((z) => [z.art, geld(z.betrag)]).concat(a.leer ? [['Zeit ohne Mieter/in', geld(a.leer)]] : [], [summe(['Zusammen', geld(a.bleibt.reduce((k, z) => k + z.betrag, 0) + a.leer)])])) : '<p class="leer">Nichts.</p>', b.EURO) +
        x.abschnitt('Für die Steuer, § 35a', a.steuer.zeilen.length ? tafel(['Art', 'Arbeitskosten'], [[M.NAMEN.dienst, geld(a.steuer.summen.dienst)], [M.NAMEN.handwerk, geld(a.steuer.summen.handwerk)]]) + leise('Steht als Bescheinigung in der PDF.') : '<p class="leer">Keine Arbeitskosten dabei.</p>', b.EURO) + '</div>' + (a.steuer.fehlt && v ? leise('Bei ' + a.steuer.fehlt + (a.steuer.fehlt === 1 ? ' Rechnung fehlen' : ' Rechnungen fehlen') + ' die Arbeitskosten. Eintragen unter „Steuer, § 35a“.') : '') +
        ((finde(x.S.personen, m) || {}).wohnung === wId && a.kuenftig && a.kuenftig !== cent(neben(wId, m)) ? leise('Bei gleichen Kosten würden künftig ' + euro(a.kuenftig) + ' im Monat als Vorauszahlung reichen, zurzeit sind es ' + euro(cent(neben(wId, m))) + '.') : '');
    }
    const nurVerborgen = (wId, jahr) => eigene(wId, jahr);
    const neben = (wId, m) => { const f = (wohnung(wId).frueher || []).find((y) => y.mieter === m); return (finde(x.S.personen, m) || {}).wohnung === wId ? finde(x.S.personen, m).neben || 0 : f ? f.neben || 0 : 0; };
    /* Ändert den Eintrag zu diesem Mietverhältnis oder legt ihn an. Nur innerhalb von aendern() aufrufen. */
    function merke(wId, jahr, m, was) {
      let n = eintrag(wId, jahr, m); if (!n) { n = { id: x.neueId('nk'), haus: wohnung(wId).haus, wohnung: wId, jahr: jahr, mieter: m, vermieter: D.eigentuemerAm(finde(x.S.wohnungen, wId), jahr + '-12-31') }; x.S.nebenkosten = (x.S.nebenkosten || []).concat(n); } return Object.assign(n, was);
    }
    const teile = (k) => { const i = k.indexOf('/'), [w, m] = k.slice(i + 1).split('~'); return [w, k.slice(0, i), m]; };

    function briefAn(s, a) {
      const p = finde(x.S.personen, a.mieter) || { name: a.name }, f = (wohnung(a.wohnung).frueher || []).find((y) => y.mieter === a.mieter), h = hausVon(a.haus), hier = p.wohnung === a.wohnung;
      s.text(b.absender(), { g: 8, ab: 0 }); s.luft(24); s.text(a.name, { g: 11 }); (hier || !f || !f.anschrift ? D.adresse(h) : f.anschrift).split(', ').forEach((t) => s.text(t, { g: 11, ab: 0 })); s.luft(26);
    }
    function bescheinigung(s, titel, unter, zeilen) {
      s.text(titel, { g: 15, fett: true, ab: 0 }); s.text(unter, { ab: 4 });
      s.text('In der Abrechnung sind Ausgaben enthalten, die nach § 35a Einkommensteuergesetz begünstigt sein können. Sie teilen sich so auf:', { ab: 8 });
      s.text('A) Beschäftigungen im Haushalt (§ 35a Abs. 1 und Abs. 2 Satz 1 EStG)', { g: 11, fett: true, ab: 14 }); s.text('Keine.');
      [['dienst', 'B) Haushaltsnahe Dienstleistungen (§ 35a Abs. 2 EStG)'], ['handwerk', 'C) Handwerkerleistungen (§ 35a Abs. 3 EStG)']].forEach((q) => {
        const zs = zeilen.filter((z) => z.kat === q[0]); s.text(q[1], { g: 11, fett: true, ab: 14 }); if (!zs.length) { s.text('Keine.'); return; }
        s.tabelle(['Bezeichnung', 'Gesamtbetrag', 'Nicht begünstigt', 'Arbeitskosten', 'Ihr Anteil'], zs.map((z) => [z.art + (z.ruecklage ? ', aus der Rücklage bezahlt' : ''), euro(z.gesamt), euro(z.gesamt - z.lohn), euro(z.lohn), euro(z.anteil)]).concat([summe(['Zusammen', euro(zs.reduce((n, z) => n + z.gesamt, 0)), euro(zs.reduce((n, z) => n + z.gesamt - z.lohn, 0)), euro(zs.reduce((n, z) => n + z.lohn, 0)), euro(zs.reduce((n, z) => n + z.anteil, 0))])]), [270, 360, 450, 539], 8.5);
      });
      s.text('Arbeitskosten schließen Fahrt und Umsatzsteuer ein. Nicht begünstigt sind vor allem Material und Entsorgung. Was bar bezahlt wurde, zählt nicht.', { g: 9, ab: 14 });
      s.text('Hinweis: Welche Beträge bei der Steuererklärung zählen, entscheidet das Finanzamt.', { g: 9 });
    }
    function nkPdf(a, n) {
      const s = b.satz(), h = hausVon(a.haus), geteilt = a.zeilen.some((z) => z.geteilt); briefAn(s, a);
      s.text('Nebenkostenabrechnung ' + a.jahr + (n && n.werte ? n.korrigiert ? ', korrigiert' : '' : ' - Entwurf'), { g: 17, fett: true, ab: 0 }); s.text(D.adresse(h) + ', ' + a.lage + (a.qm ? ', ' + a.qm.toLocaleString('de-DE') + ' m²' : '') + '. Zeitraum ' + zeit(a) + (a.tage < a.jahrestage ? ', ' + a.tage + ' von ' + a.jahrestage + ' Tagen' : '') + '. Vermieter: ' + person(a.vermieter) + '.', { ab: 3 });
      s.text('Ihr Ergebnis', { g: 12, fett: true, ab: 16 }); s.tabelle(['Was', 'Betrag'], [['Ihr Anteil an den Kosten', euro(a.kosten)], ['Ihre Vorauszahlungen', '- ' + euro(a.voraus)], summe([a.ergebnis > 0 ? 'Nachzahlung' : a.ergebnis < 0 ? 'Guthaben für Sie' : 'Ausgeglichen', euro(Math.abs(a.ergebnis))])], [539]);
      s.text('So setzen sich die Kosten zusammen', { g: 12, fett: true, ab: 18 }); s.tabelle(['Kostenart', 'Verteilt nach', 'Insgesamt'].concat(geteilt ? ['Wohnung'] : [], 'Ihr Anteil'), a.zeilen.map((z) => [name(z), teilt(z), euro(z.gesamt)].concat(geteilt ? [euro(z.betrag)] : [], euro(z.anteil))).concat([summe(['Zusammen', '', ''].concat(geteilt ? [''] : [], euro(a.kosten)))]), [{ links: 200 }].concat(geteilt ? [400, 470, 539] : [450, 539]), 8.5);
      if (geteilt) s.text('Sie haben nicht das ganze Jahr hier gewohnt. Die Kosten sind nach Tagen aufgeteilt' + (a.zeilen.some((z) => z.gradtage) ? ', die Heizkosten nach Gradtagszahlen, weil im Winter mehr geheizt wird als im Sommer' : a.zeilen.some((z) => z.heizung) ? ', die Heizkosten nach der Angabe des Messdienstes' : '') + '.', { g: 9 });
      s.text(a.ergebnis > 0 ? 'Bitte überweisen Sie die Nachzahlung innerhalb von 30 Tagen auf das Konto, auf das Sie auch die Miete zahlen.' : a.ergebnis < 0 ? 'Das Guthaben wird Ihnen überwiesen oder mit der nächsten Miete verrechnet.' : '', { ab: 14 });
      s.text('Die Belege können Sie nach Absprache einsehen. Einwände sind innerhalb von zwölf Monaten nach Erhalt möglich.', { g: 9 });
      if (n && n.werte) s.text('Erstellt von ' + person(n.fertig.wer) + ' am ' + kurz(n.fertig.am) + '.', { g: 9 });
      if (a.steuer.zeilen.length) { s.neu(); bescheinigung(s, 'Bescheinigung nach § 35a EStG für ' + a.jahr, a.name + ', ' + D.adresse(h) + ', ' + a.lage + '. Anlage zur Nebenkostenabrechnung.', a.steuer.zeilen); }
      return s.fertig('Nebenkostenabrechnung ' + a.jahr);
    }

    /* ---------- § 35a für die Eigentümer ---------- */
    const steuerJahre = (h) => (grundVoll() ? [...new Set(x.S.rechnungen.filter((r) => r.haus === h.id && R.gemeinschaft(r) && r.bezahltAm).map((r) => r.bezahltAm.slice(0, 4)))].filter((j) => j >= String(+dieses() - 3)) : [...new Set(x.S.abrechnungen.filter((a) => a.haus === h.id && a.status === 'freigegeben').map((a) => a.jahr))]).sort().reverse();
    function steuer(h, jahr0) {
      const v = verwaltet(), alle = steuerJahre(h), jahr = alle.includes(jahr0) ? jahr0 : alle.includes(vorjahr()) ? vorjahr() : alle[0]; if (!jahr) return x.seite('Steuer, § 35a', haus(h)) + '<p class="leer">Die Bescheinigung gibt es, sobald die Jahresabrechnung freigegeben ist.</p>';
      const s = M.steuer(x.S, h.id, jahr), es = b.nurWahl(h.id, s.einzeln), z = (k) => es.reduce((n, e) => n + e.summen[k], 0), fertig = !!W.freigegebene(x.S, h.id, jahr);
      const vermietet = es.filter((e) => !e.selbst), selbst = es.filter((e) => e.selbst), er = M.ermaessigung({ dienst: selbst.reduce((n, e) => n + e.summen.dienst, 0), handwerk: selbst.reduce((n, e) => n + e.summen.handwerk, 0) });
      return x.seite('Bescheinigung nach § 35a, ' + jahr, haus(h) + ', Arbeitskosten für die Steuererklärung', x.werkzeuge('steuer-pdf', h.id + '/' + jahr)) + (alle.length > 1 ? b.jahre(h.id, 'steuer', jahr, alle) : '') + b.leiste(h.id) + (fertig ? '' : kasten('Vorläufig', 'Die Jahresabrechnung ' + jahr + ' ist noch nicht freigegeben. Die Eigentümer sehen die Bescheinigung erst danach.')) +
        '<div class="summen"><div><b>' + euro(z('dienst')) + '</b><span>Dienstleistungen, zum Beispiel Reinigung und Garten</span></div><div><b>' + euro(z('handwerk')) + '</b><span>Handwerker, nur die Arbeit</span></div></div>' +
        (v && s.fehlt.length ? x.abschnitt('Hier fehlen die Arbeitskosten', x.liste(s.fehlt.map((r) => lohnZeile(r)), '') + leise('Sie stehen auf der Rechnung. Ohne Angabe fehlt der Betrag in der Bescheinigung.')) : '') +
        x.abschnitt(v ? 'Je Wohnung' : 'Meine Wohnungen', tafel(['Wohnung', 'Dienstleistungen', 'Handwerker', 'Nutzung'], es.map((e) => mitName([e.lage, geld(e.summen.dienst), geld(e.summen.handwerk), e.selbst ? 'Selbst bewohnt' : 'Vermietet oder frei'], v ? person(e.vermieter) : (x.mieterVon(e.wohnung) || { name: '' }).name)), true) +
          (selbst.length && !v ? '<p>Für die selbst bewohnte Wohnung senkt das die Steuer um bis zu <b>' + euro(er.dienst + er.handwerk) + '</b> (20 Prozent der Arbeitskosten).</p>' : '') + (vermietet.length ? leise('Bei vermieteten Wohnungen können die Mieter/innen den umgelegten Teil ansetzen. Er steht in ihrer Nebenkostenabrechnung. Für den Eigentümer sind diese Kosten Werbungskosten.') : ''), b.EURO) +
        x.abschnitt('Daraus gerechnet', s.gruppen.length ? tafel(['Arbeit am Haus', '<<Art', 'Gesamtbetrag', 'Davon Arbeitskosten'].concat(v ? [] : es.map((e) => e.lage)), s.gruppen.map((g, i) => [g.art + (g.ruecklage ? ', aus der Rücklage' : ''), M.NAMEN[g.kat], geld(g.gesamt), geld(g.lohn)].concat(v ? [] : es.map((e) => geld(e.zeilen[i].anteil)))), true) : '<p class="leer">Keine Rechnung mit Arbeitskosten bezahlt.</p>', b.EURO) +
        (v ? '<section><details class="weitere"><summary>Arbeitskosten je Rechnung ändern</summary>' + x.liste(W.bezahltIm(x.S, h.id, jahr).filter((r) => D.kat35(r) || r.p35 === '').map((r) => lohnZeile(r)), 'Keine.') + '</details></section>' : '');
    }
    const lohnZeile = (r) => '<button type="button" class="zeile" data-a="lohn" data-id="' + esc(r.id) + '"><div><b>' + esc(r.text) + '</b><small>' + esc(kurz(r.datum) + ' · ' + euro(cent(r.betrag))) + '</small></div><span>' + (r.lohn == null ? '<span class="rot-text">Bitte eintragen</span>' : r.p35 === '' ? 'Zählt nicht' : 'Arbeit ' + euro(cent(r.lohn))) + '</span>' + x.I.weiter + '</button>';
    function steuerTeil(s, h, jahr, meine, nummer) {
      const gs = meine[0].zeilen.map((z, n) => Object.assign({}, z, { anteil: meine.reduce((k, e) => k + e.zeilen[n].anteil, 0) }));
        bescheinigung(s, (nummer || '') + 'Bescheinigung nach § 35a EStG für ' + jahr + (W.freigegebene(x.S, h.id, jahr) ? '' : ' - vorläufig'), 'Wohnungseigentümergemeinschaft ' + D.adresse(h) + ', ' + meine.map((e) => e.lage).join(', ') + '. Anlage zur Jahresabrechnung ' + jahr + '.', gs);
        if (meine.length > 1) { s.text('Davon je Wohnung', { g: 11, fett: true, ab: 14 }); s.tabelle(['Wohnung', 'Dienstleistungen', 'Handwerker'], meine.map((e) => [e.lage, euro(e.summen.dienst), euro(e.summen.handwerk)]), [420, 539]); }
        s.text('Für selbst bewohnte Wohnungen gibt es 20 Prozent der Arbeitskosten zurück, im Jahr höchstens 4.000 Euro für Dienstleistungen und 1.200 Euro für Handwerker. Bei vermieteten Wohnungen gehören die Kosten stattdessen zu den Werbungskosten.', { g: 9 });
    }
    function steuerPdf(h, jahr, es) {
      const s = b.satz();
      [...new Set(es.map((e) => e.vermieter))].forEach((id, i) => { if (i) s.neu(); b.anschrift(s, id); steuerTeil(s, h, jahr, es.filter((e) => e.vermieter === id)); });
      return s.fertig('Bescheinigung nach § 35a EStG ' + jahr);
    }

    /* ---------- Beschluss über Nachzahlungen und Guthaben ---------- */
    function beschlussStand(z) {
      const v = grundVoll(), gebucht = z.beschluss;
      if (gebucht) return '<p class="beruhigt">' + x.I.haken + '<span>Beschlossen am ' + kurz(gebucht.datum) + '. Nachzahlungen sind bis ' + kurz(gebucht.faellig) + ' fällig. <a href="' + link(z.haus, 'hausgeld') + '">Wer hat schon gezahlt?</a></span></p>' + (v && !W.nachzahlungen(x.S, z.haus, z.jahr).zeilen.some((q) => q.gezahlt) ? '<p>' + x.knopf('nachzahlung-zurueck', 'Beschluss zurücknehmen', { id: z.id, k: 'textknopf' }) + '</p>' : '');
      const alt = W.beschlossene(x.S, z.haus, z.jahr);
      return v ? '<div class="kasten still"><b>' + (alt ? 'Die korrigierte Fassung ist noch nicht beschlossen' : 'Noch nicht beschlossen') + '</b><span>Nachzahlungen und Guthaben gelten erst, wenn die Eigentümer sie beschlossen haben. Danach hier eintragen, dann stehen die Beträge beim Hausgeld.</span></div><p class="frist">' + x.knopf('nachzahlung-beschluss', 'Beschluss eintragen', { id: z.id }) + '</p>' : '<p class="leise">Nachzahlung oder Guthaben gelten erst nach dem Beschluss in der Versammlung.</p>';
    }
    /* Abrechnungen, deren Beträge in diesem Jahr fällig wurden oder im laufenden Jahr noch offen sind. */
    const gebuchte = (hId) => [...new Set(x.S.abrechnungen.filter((a) => a.haus === hId && a.beschluss).map((a) => a.jahr))].map((j) => Object.assign({ jahr: j }, W.nachzahlungen(x.S, hId, j)));
    const meine = (zs) => zs.filter((q) => verwaltet() || q.vermieter === x.ich.id);
    function offenePosten(h, jahr) {
      return gebuchte(h.id).filter((g) => g.abrechnung.beschluss.faellig.slice(0, 4) === jahr || g.abrechnung.beschluss.datum.slice(0, 4) === jahr || (jahr === dieses() && g.zeilen.some((q) => q.offen))).map((g) => {
        const zs = b.nurWahl(h.id, g.zeilen), auf = meine(g.zeilen).some((q) => q.offen), spaet = g.abrechnung.beschluss.faellig < x.heute();
        return x.abschnitt('Aus der Jahresabrechnung ' + g.jahr, tafel(['Wohnung', '<Ergebnis', 'Betrag', 'Erledigt', 'Offen'], zs.map((q) => mitName([q.lage, q.betrag > 0 ? 'Nachzahlung' : q.betrag < 0 ? 'Guthaben' : 'Ausgeglichen', geld(Math.abs(q.betrag)), geld(Math.abs(q.gezahlt)), { html: q.offen > 0 && spaet ? '<b class="rot-text">' + geld(q.offen) + '</b>' : geld(Math.abs(q.offen)) }], verwaltet() ? person(q.vermieter) : '')), true) + leise('Beschlossen am ' + kurz(g.abrechnung.beschluss.datum) + ', fällig bis ' + kurz(g.abrechnung.beschluss.faellig) + '.'), '<span class="textwege">' + b.EURO + (grundVoll() && auf ? x.knopf('nachzahlung-verbuchen', 'Zahlung verbuchen', { id: h.id + '/' + g.jahr, k: 'textknopf' }) : '') + '</span>');
      }).join('');
    }
    /* Auf der Startseite des Eigentümers: nur, was noch zu zahlen ist. */
    function faellig() {
      return [].concat(...x.S.haeuser.filter((h) => R.weg(x.S, x.ich, h.id)).map((h) => gebuchte(h.id).map((g) => ({ h: h, g: g, offen: meine(g.zeilen).reduce((n, q) => n + Math.max(0, q.offen), 0) })))).filter((q) => q.offen > 0).map((q) => '<a class="kasten" href="' + link(q.h.id, 'hausgeld') + '"><b>Nachzahlung ' + esc(q.g.jahr + ', ' + haus(q.h)) + ': ' + euro(q.offen) + '</b><span>Bis ' + kurz(q.g.abrechnung.beschluss.faellig) + ' auf das Hausgeldkonto überweisen.</span></a>').join('');
    }

    /* ---------- Eigentümerwechsel ---------- */
    function wechselListe(h) {
      const v = verwaltet(), alle = [].concat(...x.S.wohnungen.filter((w) => w.haus === h.id && (v || w.vermieter === x.ich.id)).map((w) => (w.vorher || []).map((q) => { const spaeter = w.vorher.filter((y) => y.bis > q.bis).sort((a, c) => (a.bis < c.bis ? -1 : 1))[0]; return { w: w, q: q, neu: spaeter ? spaeter.vermieter : w.vermieter, letzter: !spaeter }; }))).sort((a, c) => (a.q.bis < c.q.bis ? 1 : -1));
      if (!alle.length) return '';
      return x.abschnitt('Eigentümerwechsel', x.liste(alle.map((e) => '<div class="zeile"><div><b>' + esc(e.w.lage) + ': ' + esc((v ? person(e.q.vermieter) + ' an ' : 'Seit ' + kurz(D.plusTage(e.q.bis, 1)) + ' ') + person(e.neu)) + '</b><small>' + esc('Im Grundbuch umgeschrieben am ' + kurz(D.plusTage(e.q.bis, 1))) + '</small></div>' + (v && e.letzter && R.recht(x.S, x.ich, 'personen') ? x.knopf('eigentuemerwechsel-zurueck', 'Zurücknehmen', { id: e.w.id, k: 'textknopf' }) : '') + '</div>'), ''));
    }

    /* ---------- Einladung zur Eigentümerversammlung ---------- */
    const tops = (t) => x.S.dokumente.find((d) => d.termin === t.id && d.punkte), termin = (id) => { const t = finde(x.S.termine, id); return t && t.titel === 'Eigentümerversammlung' && R.weg(x.S, x.ich, t.haus) ? t : null; };
    const empfaenger = (hId) => [...new Set(W.einheiten(x.S, hId).map((w) => w.vermieter))].map((id) => finde(x.S.personen, id)).filter(Boolean), einheitenVon = (hId, id) => x.S.wohnungen.filter((w) => w.haus === hId && w.vermieter === id).map((w) => w.lage);
    const wannText = (t) => new Date(t.start.slice(0, 10) + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + t.start.slice(11, 16) + ' Uhr', letzterTag = (t) => D.plusTage(t.start.slice(0, 10), -21);
    function einladungSeite(h, tId) {
      const t = termin(tId); if (!t || t.haus !== h.id || !(verwaltet() || t.eingeladen)) return null; const v = verwaltet(), d = tops(t), bis = letzterTag(t), n = tageBis(bis), vorbei = t.start < x.jetzt();
      return x.zurueck(link(h.id, 'versammlung'), 'Versammlung') + x.seite('Einladung zur Versammlung', haus(h) + ', ' + wannText(t), (v && d && !vorbei && !t.eingeladen ? x.knopf('einladung-verschickt', 'Als verschickt eintragen', { id: t.id }) : '') + (d ? x.werkzeuge('einladung-pdf', t.id) : '')) +
        (t.eingeladen ? '<p class="beruhigt">' + x.I.haken + '<span>Verschickt am ' + kurz(t.eingeladen.am) + ', per ' + esc(t.eingeladen.weg) + '. Die Eigentümer finden sie auch hier in der App.</span></p>' : vorbei ? '' : '<p class="' + (n <= 5 ? 'rot-text' : 'leise') + ' frist">' + (n < 0 ? 'Die Frist von drei Wochen ist schon unterschritten, sie lief bis ' + kurz(bis) + '. Kürzer geht nur, wenn es besonders dringend ist. Sonst bitte den Termin verschieben.' : 'Muss bis ' + kurz(bis) + ' bei allen Eigentümern sein, drei Wochen vorher' + (n <= 5 ? n ? ', noch ' + n + (n === 1 ? ' Tag' : ' Tage') : ', das ist heute' : '') + '.') + '</p>') +
        '<div class="spalten"><div>' + x.abschnitt('Tagesordnung', d ? '<ol class="punkte">' + d.punkte.map((q) => '<li>' + esc(q) + '</li>').join('') + '</ol>' + leise('Beschlossen werden kann nur, was hier steht.') : '<p class="leer">Ohne Tagesordnung keine Einladung.</p>', v && !vorbei && !t.eingeladen ? x.knopf('tagesordnung-neu', d ? 'Ändern' : 'Eintragen', { id: t.id, k: 'textknopf' }) : '') + '</div><div>' +
        (v ? x.abschnitt('Eigentümer', x.liste(empfaenger(h.id).map((p) => '<div class="zeile"><div><b>' + esc(p.name) + '</b><small>' + esc([einheitenVon(h.id, p.id).join(', '), p.anschrift || 'Anschrift fehlt'].join(' · ')) + '</small></div>' + (d ? x.mailen(p, mailText(h, t, d, p)) + '<button type="button" class="textknopf" data-a="einladung-pdf" data-id="' + esc(t.id + '/' + p.id) + '">PDF</button>' : '') + '</div>'), ''), '') : x.abschnitt('Ort', '<p>' + esc(t.ort || D.adresse(h)) + '</p>')) + '</div></div>';
    }
    const mailText = (h, t, d, p) => '?subject=' + encodeURIComponent('Einladung zur Eigentümerversammlung, ' + haus(h)) + '&body=' + encodeURIComponent('Guten Tag ' + p.name + ',\n\nwir laden Sie zur Eigentümerversammlung ein.\n\nWann: ' + wannText(t) + '\nWo: ' + (t.ort || D.adresse(h)) + '\n\nTagesordnung:\n' + d.punkte.map((q, i) => (i + 1) + '. ' + q).join('\n') + '\n\nKönnen Sie nicht kommen? Dann genügt eine Vollmacht in Textform. Ein Vordruck liegt der Einladung bei.\n\nViele Grüße\n' + (x.ich.firma || x.ich.name));
    function einladungPdf(t, wer) {
      const s = b.satz(), h = hausVon(t.haus), d = tops(t), v = x.S.personen.find((p) => p.rolle === 'verwaltung') || {}, am = (t.eingeladen || { am: x.heute() }).am;
      wer.forEach((id, nr) => { if (nr) s.neu(); const p = finde(x.S.personen, id); b.anschrift(s, id);
        s.text('Einladung zur Eigentümerversammlung', { g: 17, fett: true, ab: 0 }); s.text('Wohnungseigentümergemeinschaft ' + D.adresse(h) + ', ' + kurz(am), { ab: 3 });
        s.text('Guten Tag ' + p.name + ',', { ab: 16 }); s.text('wir laden Sie herzlich zur Eigentümerversammlung ein.'); s.text(wannText(t), { g: 12, fett: true, ab: 10 }); s.text(t.ort || D.adresse(h), { ab: 1 });
        s.text('Tagesordnung', { g: 12, fett: true, ab: 16 }); d.punkte.forEach((q, i) => s.text((i + 1) + '. ' + q, { ab: 4 }));
        if (t.eingeladen && t.eingeladen.grund) s.text('Die Versammlung ist besonders dringend, deshalb ist die Frist kürzer als drei Wochen: ' + t.eingeladen.grund, { ab: 12 });
        s.text('Beschließen können wir nur über die Punkte, die hier genannt sind. Die Unterlagen dazu finden Sie in der App unter Dokumente.', { ab: 14 });
        s.text('Können Sie nicht kommen? Dann lassen Sie sich bitte vertreten. Eine Vollmacht in Textform genügt, der Vordruck liegt bei.'); s.text('Mit freundlichen Grüßen', { ab: 14 }); s.text(v.firma || v.name, { ab: 2 });
        s.neu(); s.text('Vollmacht für die Eigentümerversammlung', { g: 17, fett: true, ab: 0 }); s.text('Wohnungseigentümergemeinschaft ' + D.adresse(h) + ', ' + wannText(t), { ab: 3 });
        s.text('Eigentümer: ' + p.name + (p.anschrift ? ', ' + p.anschrift : ''), { ab: 20 }); s.text('Einheiten: ' + einheitenVon(t.haus, id).join(', ')); s.text('Ich bevollmächtige (Name und Anschrift):', { ab: 16 }); s.linie(26); s.linie(26);
        s.text('Diese Person darf mich in der Versammlung vertreten, dort für mich abstimmen und alle Erklärungen abgeben, die zur Tagesordnung gehören. Die Vollmacht gilt nur für diese Versammlung und kann jederzeit widerrufen werden.', { ab: 18 });
        s.text('Weisungen (freiwillig):', { ab: 14 }); s.linie(26); s.linie(26); s.luft(44); s.linie(10, 330); s.text('Ort, Datum, Unterschrift ' + p.name, { g: 9, ab: 2 }); s.text('Bitte vor der Versammlung zurück an: ' + [v.firma || v.name, v.anschrift, v.mail].filter(Boolean).join(', ') + '. Die Gemeinschaftsordnung kann einschränken, wer Eigentümer vertreten darf.', { g: 9, ab: 14 }); });
      return s.fertig('Einladung zur Eigentümerversammlung');
    }

    /* ---------- Aktionen ---------- */
    const zahl = (c) => (c == null ? '' : c / 100);
    const A = {
      'nk-pdf'(kennung) { const [w, jahr, m] = teile(kennung), n = eintrag(w, jahr, m), mein = n && n.werte && x.ich.rolle === 'mieter' && R.nebenkosten(x.S, x.ich, n); if (!mein && !darfNk(w, jahr)) return; const a = stand(w, jahr, m); if (!a) return; x.alsDatei(nkPdf(a, n), (n && n.werte ? '' : 'Entwurf-') + 'Nebenkostenabrechnung-' + jahr + '-' + x.dateiname(a.name) + '.pdf'); },
      'nk-kosten'(kennung) {
        const [w, jahr, m] = teile(kennung); if (!darfNk(w, jahr)) return;
        x.formular('Weitere Kosten', [{ n: 'text', label: 'Wofür?', pflicht: true, hilfe: 'Zum Beispiel: Grundsteuer. Nur, was laut Mietvertrag umgelegt wird.' }, { n: 'betrag', typ: 'geld', label: 'Betrag für diesen Zeitraum in Euro', pflicht: true }], 'Eintragen', (f) => {
          if (!f.betrag) return 'Bitte einen Betrag eintragen.'; if ((eintrag(w, jahr, m) || {}).werte) return x.VERALTET;
          x.aendern(() => { const n = merke(w, jahr, m, {}); n.zusatz = (n.zusatz || []).concat({ id: x.neueId('q'), text: f.text, betrag: f.betrag }); }, 'Eingetragen');
        });
      },
      'nk-kosten-weg'(kennung) { const [id, q] = kennung.split('/'), n = finde(x.S.nebenkosten, id); if (!n || n.werte || !darfNk(n.wohnung, n.jahr)) return; x.aendern(() => { n.zusatz = n.zusatz.filter((y) => y.id !== q); }, 'Entfernt'); },
      'nk-zahlen'(kennung) {
        const [w, jahr, m] = teile(kennung), n0 = eintrag(w, jahr, m) || {}; if (!darfNk(w, jahr) || n0.werte) return;
        x.formular('Heizkosten vom Messdienst', [{ n: 'heizung', typ: 'geld', label: 'Betrag für diesen Zeitraum in Euro', wert: n0.heizung == null ? '' : n0.heizung, hilfe: 'Steht in der Abrechnung nach der Zwischenablesung. Leer lassen, dann wird nach Gradtagszahlen geteilt.' }], 'Speichern', (f) => { x.aendern(() => merke(w, jahr, m, { heizung: f.heizung == null ? undefined : f.heizung }), 'Gespeichert'); });
      },
      'nk-fertig'(kennung) {
        const [w, jahr, m] = teile(kennung); if (!darfNk(w, jahr) || eigene(w, jahr)) return; const a0 = rechne(w, jahr, m); if (!a0 || a0.fehlt.length || (eintrag(w, jahr, m) || {}).werte) return; const spaet = M.frist(jahr) < x.heute();
        x.formular('Abrechnung für ' + a0.name + ' fertig machen', [{ n: 'voraus', typ: 'geld', label: 'Tatsächlich gezahlte Vorauszahlungen in Euro', wert: zahl(a0.voraus), pflicht: true, hilfe: 'Laut Mietvertrag wären es ' + euro(a0.soll) + '. Es zählt, was wirklich angekommen ist, ohne Kaltmiete.' }, { n: 'ok', typ: 'haken', label: 'Ich habe die Kosten durchgesehen' }, { n: 'info', typ: 'html', html: '<p class="leise">' + (spaet ? 'Die Frist ist abgelaufen. Eine Nachzahlung lässt sich dann in der Regel nicht mehr verlangen. ' : '') + esc(a0.name) + ' sieht die Abrechnung danach unter Dokumente.' + ((finde(x.S.personen, m) || {}).wohnung === w ? '' : ' Wer ausgezogen ist, bekommt sie besser zusätzlich per Post.') + '</p>' }], 'Fertig machen', (f) => {
          if (!f.ok) return 'Bitte zuerst bestätigen.'; if (f.voraus == null) return 'Bitte die Vorauszahlungen eintragen.'; if (eigene(w, jahr) || rechne(w, jahr, m).fehlt.length) return x.VERALTET;
          x.aendern(() => {
            const n = merke(w, jahr, m, { voraus: f.voraus, fertig: { wer: x.ich.id, am: x.heute() } }); n.werte = rechne(w, jahr, m);
            x.S.dokumente = x.S.dokumente.filter((d) => d.nebenkosten !== n.id); x.S.dokumente.push({ id: x.neueId('d'), haus: n.haus, wohnung: w, mieter: m, titel: 'Nebenkostenabrechnung ' + jahr + (n.korrigiert ? ', korrigiert' : ''), art: 'Jahresabrechnung', jahr: jahr, datum: x.heute(), von: x.ich.id, neu: true, nebenkosten: n.id });
          }, 'Fertig. ' + a0.name + ' sieht sie unter Dokumente.');
        });
      },
      'nk-korrigieren'(kennung) { const [w, jahr, m] = teile(kennung), n = eintrag(w, jahr, m); if (!n || !n.werte || !darfNk(w, jahr)) return; x.aendern(() => { delete n.werte; delete n.fertig; n.korrigiert = true; x.S.dokumente = x.S.dokumente.filter((d) => d.nebenkosten !== n.id); }, 'Wieder ein Entwurf. Beim Mieter ist sie so lange nicht zu sehen.'); },

      lohn(id) {
        const r0 = finde(x.S.rechnungen, id); if (!r0 || !grundVoll()) return;
        x.formular('Arbeitskosten', [{ n: 'info', typ: 'html', html: '<p><b>' + esc(r0.text) + '</b><br>' + euro(cent(r0.betrag)) + '</p>' }, { n: 'p35', typ: 'wahl', label: 'Zählt als', opt: [['dienst', 'Dienstleistung: Reinigung, Garten, Winterdienst'], ['handwerk', 'Handwerker: Reparatur, Wartung'], ['', 'Zählt nicht']], wert: D.kat35(r0) }, { n: 'lohn', typ: 'geld', label: 'Arbeitskosten mit Fahrt und Umsatzsteuer, in Euro', wert: r0.lohn == null ? '' : r0.lohn, hilfe: 'So, wie sie auf der Rechnung stehen. Ohne Material. 0, wenn es nur Material war.' }], 'Speichern', (f) => {
          const r = finde(x.S.rechnungen, id); if (!r) return x.VERALTET; if (f.p35 && f.lohn == null) return 'Bitte die Arbeitskosten eintragen, notfalls 0.'; if (f.lohn > r.betrag) return 'Das ist mehr als der Rechnungsbetrag.';
          x.aendern(() => { r.p35 = f.p35; r.lohn = f.p35 ? f.lohn : 0; }, 'Gespeichert');
        });
      },
      'steuer-pdf'(kennung) {
        const [hId, jahr] = kennung.split('/'), h = hausVon(hId); if (!h || !R.weg(x.S, x.ich, hId) || !steuerJahre(h).includes(jahr) || (verwaltet() && !grundVoll())) return; const es = meine(M.steuer(x.S, hId, jahr).einzeln);
        b.fuerWelche(hId, es.map((e) => ({ id: e.wohnung, lage: e.lage })), (ids, lage) => x.alsDatei(steuerPdf(h, jahr, es.filter((e) => b.passt(ids, e.wohnung))), b.datei(h, 'Bescheinigung-35a', jahr, verwaltet() ? '' : x.ich.id, lage)));
      },

      'nachzahlung-beschluss'(id) {
        const z0 = finde(x.S.abrechnungen, id); if (!z0 || !b.darf(z0.haus) || z0.status !== 'freigegeben' || z0.beschluss) return; const es = z0.werte.einzeln, nach = es.reduce((n, e) => n + Math.max(0, e.ergebnis), 0), gut = es.reduce((n, e) => n + Math.max(0, -e.ergebnis), 0), letzte = x.S.termine.filter((t) => t.haus === z0.haus && t.titel === 'Eigentümerversammlung' && t.start.slice(0, 10) <= x.heute()).map((t) => t.start.slice(0, 10)).sort().pop();
        x.formular('Beschluss zur Jahresabrechnung ' + z0.jahr, [{ n: 'info', typ: 'html', html: '<p>Zusammen ' + euro(nach) + ' Nachzahlungen und ' + euro(gut) + ' Guthaben.</p>' }, { n: 'datum', typ: 'date', label: 'Beschlossen am', wert: letzte && letzte >= z0.freigegeben.am ? letzte : x.heute(), pflicht: true, hilfe: 'Wer an diesem Tag im Grundbuch steht, zahlt nach oder bekommt das Guthaben.' }, { n: 'ort', label: 'Ort der Versammlung', pflicht: true }, { n: 'stimmen', label: 'Stimmen', hilfe: 'Zum Beispiel: 746 von 1.000 Anteilen dafür' }, { n: 'faellig', typ: 'date', label: 'Nachzahlungen fällig bis', wert: D.plusTage(x.heute(), 30), pflicht: true }], 'Einbuchen', (f) => {
          const z = finde(x.S.abrechnungen, id); if (!z || z.beschluss || z.status !== 'freigegeben') return x.VERALTET; if (f.datum > x.heute()) return 'Das Datum liegt in der Zukunft.'; if (f.datum < z.freigegeben.am) return 'Die Abrechnung wurde erst am ' + kurz(z.freigegeben.am) + ' freigegeben.'; if (f.faellig < f.datum) return 'Fällig werden kann es erst nach dem Beschluss.';
          x.aendern(() => { const bs = { id: x.neueId('bs'), haus: z.haus, nr: Math.max(0, ...x.S.beschluesse.filter((q) => q.haus === z.haus).map((q) => q.nr)) + 1, datum: f.datum, ort: f.ort, text: 'Die Nachschüsse und die Anpassung der beschlossenen Vorschüsse werden so festgesetzt, wie sie in den Einzelabrechnungen der Jahresabrechnung ' + z.jahr + (z.version > 1 ? ' (' + z.version + '. Fassung)' : '') + ' vom ' + kurz(z.freigegeben.am) + ' stehen. Nachschüsse sind bis zum ' + kurz(f.faellig) + ' fällig.', ergebnis: 'Angenommen', stimmen: f.stimmen, eingetragen: x.heute() };
            x.S.beschluesse.push(bs); z.beschluss = { id: bs.id, datum: f.datum, faellig: f.faellig }; z.verlauf.push({ am: x.jetzt(), wer: x.ich.id, text: 'Beschlossen und eingebucht' }); }, 'Eingebucht. Die Beträge stehen jetzt beim Hausgeld.');
        });
      },
      'nachzahlung-zurueck'(id) { const z = finde(x.S.abrechnungen, id); if (!z || !z.beschluss || !b.darf(z.haus) || W.nachzahlungen(x.S, z.haus, z.jahr).zeilen.some((q) => q.gezahlt)) return; x.aendern(() => { x.S.beschluesse = x.S.beschluesse.filter((q) => q.id !== z.beschluss.id); delete z.beschluss; z.verlauf.push({ am: x.jetzt(), wer: x.ich.id, text: 'Beschluss zurückgenommen' }); }, 'Zurückgenommen'); },
      'nachzahlung-verbuchen'(kennung) {
        const [hId, jahr] = kennung.split('/'), g = b.darf(hId) && W.nachzahlungen(x.S, hId, jahr); if (!g) return; const auf = g.zeilen.filter((q) => q.offen); if (!auf.length) return;
        x.formular('Nachzahlungen und Guthaben ' + jahr, [{ n: 'info', typ: 'html', html: '<p class="leise">Bitte abhaken, was laut Kontoauszug eingegangen oder ausgezahlt ist.</p>' }, { n: 'datum', typ: 'date', label: 'Datum laut Kontoauszug', wert: x.heute(), pflicht: true }].concat(auf.map((q, i) => ({ n: 'w' + i, typ: 'haken', label: q.lage + ', ' + person(q.vermieter) + ': ' + (q.offen > 0 ? euro(q.offen) + ' eingegangen' : euro(-q.offen) + ' ausgezahlt') }))), 'Eintragen', (f) => {
          const da = auf.filter((q, i) => f['w' + i]); if (!da.length) return 'Bitte mindestens eine Zeile abhaken.'; if (f.datum > x.heute()) return 'Das Datum liegt in der Zukunft.'; if (f.datum < g.abrechnung.beschluss.datum) return 'Das war vor dem Beschluss.';
          x.aendern(() => da.forEach((q) => x.S.zahlungen.push({ id: x.neueId('z'), haus: hId, wohnung: q.wohnung, von: q.vermieter, abrechnung: jahr, datum: f.datum, betrag: q.offen / 100 })), 'Eingetragen');
        });
      },

      eigentuemerwechsel(hId) {
        if (!verwaltet() || !hausVon(hId)) return; const ws = x.S.wohnungen.filter((w) => w.haus === hId), vs = x.S.personen.filter((p) => p.rolle === 'vermieter');
        x.formular('Eigentümerwechsel eintragen', [{ n: 'w', typ: 'wahl', label: 'Welche Einheit wurde verkauft?', opt: ws.map((w) => [w.id, w.lage + ', ' + person(w.vermieter)]) }, { n: 'neu', typ: 'wahl', label: 'Neuer Eigentümer', opt: [['neu', 'Neu anlegen']].concat(vs.map((p) => [p.id, p.name])) }, { n: 'name', label: 'Name', pflicht: true, versteckt: true }, { n: 'mail', typ: 'email', label: 'E-Mail', versteckt: true, hilfe: 'Dorthin geht später die Einladung zur App.' }, { n: 'tel', typ: 'tel', label: 'Telefon', versteckt: true }, { n: 'anschrift', label: 'Anschrift', versteckt: true, hilfe: 'Für Abrechnung und Einladung zur Versammlung' }, { n: 'ab', typ: 'date', label: 'Im Grundbuch umgeschrieben am', wert: x.heute(), pflicht: true, hilfe: 'Nicht der Tag des Kaufvertrags. Hausgeld zahlt der neue Eigentümer ab dem nächsten Monatsersten. Rückstände bleiben beim bisherigen.' }], 'Eintragen', (f) => {
          const w = finde(x.S.wohnungen, f.w); if (!w) return x.VERALTET; if (f.ab > x.heute()) return 'Bitte erst eintragen, wenn die Umschreibung erfolgt ist.'; if (f.neu === w.vermieter) return 'Die Einheit gehört schon ' + person(w.vermieter) + '.'; if ((w.vorher || []).some((q) => q.bis >= D.plusTage(f.ab, -1))) return 'Es gibt schon einen späteren Wechsel bei dieser Einheit.';
          if (f.neu === 'neu' && f.mail && !/^\S+@\S+\.\S+$/.test(f.mail)) return 'Bitte die E-Mail-Adresse prüfen.'; if (f.neu === 'neu' && f.mail && x.S.personen.some((q) => (q.mail || '').toLowerCase() === f.mail.toLowerCase())) return 'Diese E-Mail-Adresse gehört schon zu einer anderen Person.';
          x.aendern(() => {
            let id = f.neu; const alt = w.vermieter; if (id === 'neu') { id = x.neueId('v'); x.S.personen.push({ id: id, name: f.name, rolle: 'vermieter', mail: f.mail, tel: f.tel, anschrift: f.anschrift }); }
            const q = { id: x.neueId('ev'), vermieter: alt, bis: D.plusTage(f.ab, -1) }; if (w.nutzung === 'selbst') { q.selbst = true; w.nutzung = 'leer'; } if (w.vertrag && w.vertrag.selbst) { q.vertrag = w.vertrag; delete w.vertrag; }
            const t = { id: x.neueId('t'), haus: hId, text: 'Eigentümerwechsel ' + w.lage + ' abschließen', info: 'Neu: ' + (f.neu === 'neu' ? f.name : person(id)) + ', bisher: ' + person(alt) + '. Zu tun: Zugang zur App einladen, Bankverbindung für das Hausgeld anfordern, ' + (x.mieterVon(w.id) ? 'Mieter/in über das neue Mietkonto informieren, ' : '') + 'Rückstände des bisherigen Eigentümers klären.', rhythmus: null, faellig: D.plusTage(x.heute(), 7), foto: false };
            q.todo = t.id; x.S.todos.push(t); w.vorher = (w.vorher || []).concat(q); w.vermieter = id;
          }, 'Eingetragen. Was noch zu tun ist, steht bei den To-dos.');
        }, (form) => { const neu = form.elements.neu.value === 'neu'; ['name', 'mail', 'tel', 'anschrift'].forEach((k) => { form.querySelector('[data-feld=' + k + ']').hidden = !neu; }); });
      },
      'eigentuemerwechsel-zurueck'(wId) {
        const w = finde(x.S.wohnungen, wId); if (!w || !verwaltet() || !(w.vorher || []).length) return; const q = w.vorher.slice().sort((a, c) => (a.bis < c.bis ? 1 : -1))[0];
        x.aendern(() => { w.vermieter = q.vermieter; w.vorher = w.vorher.filter((y) => y !== q); if (q.selbst) w.nutzung = 'selbst'; if (q.vertrag && !w.vertrag) w.vertrag = q.vertrag; x.S.todos = x.S.todos.filter((t) => t.id !== q.todo); }, 'Zurückgenommen. ' + w.lage + ' gehört wieder ' + person(q.vermieter) + '.');
      },

      'einladung-pdf'(kennung) {
        const [tId, wer] = kennung.split('/'), t = termin(tId); if (!t || !tops(t) || !(verwaltet() || t.eingeladen)) return; const alle = empfaenger(t.haus).map((p) => p.id), ids = verwaltet() ? wer ? [wer] : alle : [x.ich.id]; if (!ids.every((id) => alle.includes(id))) return;
        x.alsDatei(einladungPdf(t, ids), 'Einladung-Eigentuemerversammlung-' + x.dateiname(haus(hausVon(t.haus))) + '-' + t.start.slice(0, 10) + (ids.length === 1 ? '-' + x.dateiname(person(ids[0])) : '') + '.pdf');
      },
      'einladung-verschickt'(tId) {
        const t0 = termin(tId); if (!t0 || !verwaltet() || !tops(t0) || t0.eingeladen) return; const bis = letzterTag(t0);
        x.formular('Einladung verschickt', [{ n: 'am', typ: 'date', label: 'Wann?', wert: x.heute(), pflicht: true }, { n: 'weg', typ: 'wahl', label: 'Wie?', opt: ['E-Mail', 'Post', 'E-Mail und Post'].map((q) => [q, q]) }, { n: 'grund', typ: 'lang', label: 'Warum ist es besonders dringend?', pflicht: true, versteckt: true, hilfe: 'Es sind weniger als drei Wochen bis zur Versammlung. Der Grund steht in der Einladung.' }], 'Eintragen', (f) => {
          const t = termin(tId); if (!t || t.eingeladen) return x.VERALTET; if (f.am > x.heute()) return 'Das Datum liegt in der Zukunft.';
          x.aendern(() => { t.eingeladen = { am: f.am, weg: f.weg, wer: x.ich.id, grund: f.am > bis ? f.grund : undefined }; t.angelegt = x.jetzt(); x.S.dokumente.push({ id: x.neueId('d'), haus: t.haus, einladung: t.id, titel: 'Einladung zur Versammlung am ' + kurz(t.start), art: 'Einladung', fuer: 'vermieter', datum: f.am, von: x.ich.id }); }, 'Eingetragen. Die Eigentümer sehen die Einladung jetzt in der App.');
        }, (form) => { form.querySelector('[data-feld=grund]').hidden = !(form.elements.am.value > bis); });
      }
    };
    /* Das Blatt zum Dokument: für den Mieter das Ergebnis auf einen Blick. */
    function imBlatt(d) {
      const n = finde(x.S.nebenkosten || [], d.nebenkosten); if (!n || !n.werte) return ''; const a = n.werte;
      return '<div class="summen"><div><b>' + euro(Math.abs(a.ergebnis)) + '</b><span>' + (a.ergebnis > 0 ? 'Nachzahlung' : a.ergebnis < 0 ? 'Guthaben' : 'Ausgeglichen') + '</span></div></div><h3 class="kalender-titel">Kosten in Euro</h3>' + tafel(['Kostenart', 'Anteil'], a.zeilen.map((z) => [name(z), geld(z.anteil)]).concat([summe(['Zusammen', geld(a.kosten)]), ['Vorausgezahlt', '−' + geld(a.voraus)]])) + '<div class="knoepfe">' + x.werkzeuge('nk-pdf', n.jahr + '/' + n.wohnung + '~' + n.mieter) + '</div>';
    }
    return { aktionen: A, steuerTeil: steuerTeil, steuerVon: (h, jahr) => M.steuer(x.S, h, jahr), nebenkosten: nebenkosten, steuer: steuer, beschlussStand: beschlussStand, offenePosten: offenePosten, faellig: faellig, wechselListe: wechselListe, einladungSeite: einladungSeite, imBlatt: imBlatt };
  };
})();
