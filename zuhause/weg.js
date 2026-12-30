/* Zuhause - Rechenwerk für Wohnungseigentümergemeinschaften, ohne Oberfläche,
 * damit scripts/zuhause_pruefen.js es testen kann.
 *
 * Gerechnet wird ausschließlich in ganzen Cent. Grundsätze der Jahresabrechnung (§ 28 WEG):
 *  - Es zählen die Zahlungen des Kalenderjahres, nicht das Datum auf der Rechnung.
 *  - Heizkosten werden nach der Abrechnung des Messdienstes verteilt. Weicht deren Summe von den Zahlungen ab,
 *    steht der Unterschied als eigene Zeile in der Gesamtabrechnung.
 *  - Nachzahlung oder Guthaben ist der Anteil an den Kosten minus die beschlossenen Vorschüsse (nicht minus die
 *    gezahlten). Was jemand schuldig geblieben ist, ist ein Rückstand aus dem Wirtschaftsplan und steht getrennt.
 *  - Beiträge zur Erhaltungsrücklage sind keine Kosten; was aus ihr bezahlt wird, belastet niemanden noch einmal.
 *
 * Kein Ersatz für eine fachliche Prüfung vor dem ersten echten Einsatz. */
(function (G) {
  'use strict';
  const D = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./daten.js') : G.ZuhauseDaten;
  const cent = (x) => Math.round((x || 0) * 100), summe = (l, f) => l.reduce((n, x) => n + (f ? f(x) : x), 0);
  const finde = (l, id) => l.find((x) => x.id === id);

  /* Alle Einheiten mit Miteigentumsanteil, in der Reihenfolge der Teilungserklärung. */
  const einheiten = (S, h) => S.wohnungen.filter((w) => w.haus === h && (w.mea || w.art !== 'garage'));
  const teil = (k) => (k === 'mea' ? (w) => cent(w.mea) : k === 'einheit' ? (w) => (w.art === 'garage' ? 0 : 1) : (w) => (w.art === 'garage' ? 0 : cent(w.qm)));
  const nenner = (S, hId) => cent((finde(S.haeuser, hId) || {}).nenner || 1000);

  /* Verteilt einen Betrag so, dass die Teile auf den Cent den ganzen Betrag ergeben: abrunden, der Rest geht der Reihe
   * nach an die größten Bruchteile. Gibt null zurück, wenn es nichts zu verteilen gibt. */
  function verteile(betrag, gewichte) {
    const alle = summe(gewichte); if (!alle) return null;
    const vz = betrag < 0 ? -1 : 1, b = Math.abs(betrag);
    const z = gewichte.map((g, i) => ({ i: i, ganz: Math.floor(b * g / alle), rest: (b * g) % alle }));
    let uebrig = b - summe(z, (x) => x.ganz);
    z.slice().sort((x, y) => y.rest - x.rest || x.i - y.i).forEach((x) => { if (uebrig > 0) { x.ganz += 1; uebrig -= 1; } });
    return z.map((x) => vz * x.ganz);
  }

  const vomHaus = (S, h) => S.rechnungen.filter((r) => r.haus === h && !r.wohnung && !r.eigen && !r.heizkosten && (r.zahlt || 'gemeinschaft') === 'gemeinschaft');
  const bezahltIm = (S, h, jahr) => vomHaus(S, h).filter((r) => r.bezahlt && r.bezahltAm && r.bezahltAm.slice(0, 4) === jahr).sort((a, b) => (a.bezahltAm < b.bezahltAm ? -1 : 1));
  const planVon = (S, h, jahr) => (S.plaene || []).find((p) => p.haus === h && p.jahr === jahr);
  const stand = (S, h, konto, tag) => { const x = (S.kontostaende || []).find((k) => k.haus === h && k.konto === konto && k.datum === tag); return x ? cent(x.betrag) : null; };

  /* Wirtschaftsplan: was jede Wohnung im Monat zahlt, getrennt nach Kosten und Rücklage. Der Monatsbetrag wird auf ganze
   * Cent aufgerundet, damit zwölf Raten den Bedarf sicher decken. Heizung wird im Plan nach Wohnfläche geschätzt. */
  function vorschuesse(S, plan) {
    const ws = einheiten(S, plan.haus), je = ws.map(() => 0);
    plan.positionen.forEach((p) => {
      let k = D.standardSchluessel(S, plan.haus, p.art); if (k === 'heizung') k = 'flaeche';
      (verteile(cent(p.betrag), ws.map(teil(k))) || []).forEach((b, i) => { je[i] += b; });
    });
    const rl = verteile(cent(plan.ruecklage), ws.map(teil('mea'))) || ws.map(() => 0);
    return ws.map((w, i) => { const k = Math.ceil(je[i] / 12), r = Math.ceil(rl[i] / 12); return { wohnung: w.id, vermieter: w.vermieter, kosten: k, ruecklage: r, monat: k + r, jahr: 12 * (k + r) }; });
  }

  /* Zwölf aufgerundete Raten ergeben etwas mehr als der Plan, je Wohnung und Teil höchstens 11 Cent im Jahr. Bei den Kosten
   * kommt das mit der Jahresabrechnung zurück, weil dort die gerundeten Vorschüsse abgezogen werden. Bei der Rücklage bleibt es in ihr. */
  function rundung(S, plan) {
    const vs = vorschuesse(S, plan), k = summe(plan.positionen, (p) => cent(p.betrag)), r = cent(plan.ruecklage), kosten = 12 * summe(vs, (v) => v.kosten) - k, rl = 12 * summe(vs, (v) => v.ruecklage) - r;
    return { plan: k + r, jahr: summe(vs, (v) => v.jahr), kosten: kosten, ruecklage: rl, summe: kosten + rl, ok: [kosten, rl].every((x) => x >= 0 && x <= 11 * vs.length) };
  }

  /* Der Plan je Kostenart, zerlegt auf die Einheiten; die letzte Zeile ist die Rücklage. */
  function planTeile(S, plan) {
    const ws = einheiten(S, plan.haus), je = (betrag, k) => ({ schluessel: k, betrag: betrag, je: verteile(betrag, ws.map(teil(k === 'heizung' ? 'flaeche' : k))) || ws.map(() => 0) });
    return plan.positionen.map((p) => Object.assign({ art: p.art }, je(cent(p.betrag), D.standardSchluessel(S, plan.haus, p.art)))).concat(Object.assign({ art: 'Erhaltungsrücklage' }, je(cent(plan.ruecklage), 'mea')));
  }

  /* Das Rücklagenkonto mit dem rechnerischen Anteil jeder Einheit. Verteilt wird immer der Stand; der Anteil an einer Buchung ist
   * der Unterschied zwischen vorher und nachher. So ergeben alle Zeilen einer Wohnung auf den Cent ihren Anteil am Stand. */
  function ruecklageJe(S, h) {
    const start = (S.kontostaende || []).filter((k) => k.haus === h && k.konto === 'ruecklage').sort((a, b) => (a.datum < b.datum ? -1 : 1))[0]; if (!start) return null;
    const ws = einheiten(S, h), auf = (s) => verteile(s, ws.map(teil('mea'))) || ws.map(() => 0); let stand1 = cent(start.betrag), teile = auf(stand1);
    const zeilen = [{ datum: start.datum, art: 'anfang', betrag: 0, stand: stand1, je: ws.map(() => 0), anteile: teile }];
    (S.ruecklage || []).filter((b) => b.haus === h && b.datum > start.datum).sort((a, b) => (a.datum < b.datum ? -1 : 1)).forEach((b) => {
      const c = (b.art === 'entnahme' ? -1 : 1) * cent(b.betrag), neu = auf(stand1 + c); stand1 += c;
      zeilen.push({ datum: b.datum, art: b.art, text: b.text, betrag: c, stand: stand1, je: neu.map((n, i) => n - teile[i]), anteile: neu }); teile = neu;
    });
    return { einheiten: ws, zeilen: zeilen, stand: stand1, anteile: teile };
  }

  /* Wechselt der Eigentümer im Jahr, schuldet jeder die Monate, an deren Erstem er im Grundbuch stand. Eine Zahlung zählt für den, der
   * bei ihr eingetragen ist (`von`), sonst für den Eigentümer am Tag des Eingangs. */
  function jeEigentuemer(S, v, jahr, monate, bis) {
    const w = finde(S.wohnungen, v.wohnung), wem = Array.from({ length: 12 }, (_, i) => D.eigentuemerAm(w, jahr + '-' + String(i + 1).padStart(2, '0') + '-01')), alle = wem.filter((x, i) => wem.indexOf(x) === i);
    const da = (S.zahlungen || []).filter((z) => z.wohnung === v.wohnung && z.jahr === jahr && z.datum <= bis), fuer = (z) => { const x = z.von || D.eigentuemerAm(w, z.datum); return alle.includes(x) ? x : alle[alle.length - 1]; };
    return alle.map((x) => {
      const n = wem.filter((y, i) => y === x && i < monate).length, meine = da.filter((z) => fuer(z) === x), gezahlt = summe(meine, (z) => cent(z.betrag));
      return Object.assign({}, v, { vermieter: x, monate: n, soll: n * v.monat, gezahlt: gezahlt, offen: n * v.monat - gezahlt, zahlungen: meine, geteilt: alle.length > 1, abMonat: wem.indexOf(x) + 1, bisMonat: wem.lastIndexOf(x) + 1 });
    });
  }

  /* Hausgeld einer Wohnung: Soll bis zum Stichtag, Eingänge und was offen ist. */
  function hausgeld(S, h, jahr, bis) {
    const plan = planVon(S, h, jahr); if (!plan) return null;
    const monate = bis.slice(0, 4) > jahr ? 12 : bis.slice(0, 4) < jahr ? 0 : +bis.slice(5, 7);
    return [].concat(...vorschuesse(S, plan).map((v) => jeEigentuemer(S, v, jahr, monate, bis)));
  }

  /* Was am Jahresende schon in Rechnung gestellt, aber noch nicht bezahlt war. Es zählt erst im Jahr der Zahlung, gehört aber in den Vermögensbericht (§ 28 Abs. 4 WEG). */
  const unbezahlt = (S, h, jahr) => vomHaus(S, h).filter((r) => r.datum.slice(0, 4) <= jahr && !(r.bezahlt && r.bezahltAm && r.bezahltAm.slice(0, 4) <= jahr)).sort((a, b) => (a.datum < b.datum ? -1 : 1));
  /* Plan und Ergebnis je Kostenart, für den Vergleich in der Abrechnung. */
  function planVergleich(a) {
    const plan = a.geplant || [], ist = (art) => summe(a.gruppen.filter((g) => g.art === art), (g) => g.betrag), soll = (art) => summe(plan.filter((p) => p.art === art), (p) => p.betrag);
    return D.ARTEN.filter((art) => a.gruppen.some((g) => g.art === art) || plan.some((p) => p.art === art)).map((art) => ({ art: art, plan: soll(art), ist: ist(art), mehr: ist(art) - soll(art) }));
  }

  /* Die ganze Jahresabrechnung aus den vorhandenen Daten. */
  function rechne(S, h, jahr) {
    const ws = einheiten(S, h), rs = bezahltIm(S, h, jahr), plan = planVon(S, h, jahr), vs = plan ? vorschuesse(S, plan) : null;
    const laufend = rs.filter((r) => !r.ausRuecklage), entnommen = rs.filter((r) => r.ausRuecklage), gruppen = [];
    laufend.forEach((r) => {
      const art = D.artVon(r), k = D.schluesselVon(S, r); let g = gruppen.find((x) => x.art === art && x.schluessel === k);
      if (!g) { g = { art: art, schluessel: k, betrag: 0, rechnungen: [] }; gruppen.push(g); }
      g.betrag += cent(r.betrag); g.rechnungen.push(r.id);
    });
    gruppen.sort((a, b) => D.ARTEN.indexOf(a.art) - D.ARTEN.indexOf(b.art));
    const hz = D.heizAbrechnung(S, h, jahr);
    gruppen.forEach((g) => {
      g.gezahlt = g.betrag;
      if (g.schluessel === 'heizung' && hz) { g.je = ws.map((w) => cent(hz.einzeln[w.id])); g.betrag = cent(hz.betrag); g.abgrenzung = g.betrag - g.gezahlt; g.teile = null; }
      else { const f = g.schluessel === 'heizung' ? 'flaeche' : g.schluessel; if (g.schluessel === 'heizung') g.vorlaeufig = true; g.teile = ws.map(teil(f)); g.je = verteile(g.betrag, g.teile) || ws.map(() => 0); g.gesamtteile = summe(g.teile); }
    });
    const bew = (S.ruecklage || []).filter((x) => x.haus === h && x.datum.slice(0, 4) === jahr).sort((a, b) => (a.datum < b.datum ? -1 : 1)), rArt = (a) => summe(bew.filter((x) => x.art === a), (x) => cent(x.betrag));
    const alleEin = (S.zahlungen || []).filter((z) => z.haus === h && z.datum.slice(0, 4) === jahr), eingaenge = alleEin.filter((z) => !z.abrechnung), vor = String(+jahr - 1) + '-12-31';
    const giro = { anfang: stand(S, h, 'giro', vor), hausgeld: summe(eingaenge, (z) => cent(z.betrag)), abrechnung: summe(alleEin.filter((z) => z.abrechnung), (z) => cent(z.betrag)), entnahme: rArt('entnahme'), ausgaben: summe(rs, (r) => cent(r.betrag)), zufuehrung: rArt('zufuehrung') };
    giro.ende = giro.anfang == null ? null : giro.anfang + giro.hausgeld + giro.abrechnung + giro.entnahme - giro.ausgaben - giro.zufuehrung;
    const rl = { anfang: stand(S, h, 'ruecklage', vor), zufuehrung: giro.zufuehrung, zinsen: rArt('zinsen'), entnahme: giro.entnahme, bewegungen: bew.map((x) => x.id) };
    rl.ende = rl.anfang == null ? null : rl.anfang + rl.zufuehrung + rl.zinsen - rl.entnahme;
    const einzeln = ws.map((w, i) => {
      const kosten = summe(gruppen, (g) => g.je[i]), v = vs && vs.find((x) => x.wohnung === w.id), soll = v ? 12 * v.kosten : 0, sollR = v ? 12 * v.ruecklage : 0;
      const gezahlt = summe((S.zahlungen || []).filter((z) => z.wohnung === w.id && z.jahr === jahr), (z) => cent(z.betrag));
      return { wohnung: w.id, vermieter: w.vermieter, lage: w.lage, mea: w.mea, qm: w.qm, je: gruppen.map((g) => g.je[i]), kosten: kosten, sollKosten: soll, sollRuecklage: sollR, ergebnis: kosten - soll, gezahlt: gezahlt, rueckstand: soll + sollR - gezahlt, rueckstaende: v ? jeEigentuemer(S, v, jahr, 12, '9999').map((x) => ({ vermieter: x.vermieter, betrag: x.offen })) : [], ruecklage: null };
    });
    if (rl.ende != null) (verteile(rl.ende, ws.map(teil('mea'))) || []).forEach((b, i) => { einzeln[i].ruecklage = b; });
    return { haus: h, jahr: jahr, gruppen: gruppen, kosten: summe(gruppen, (g) => g.betrag), abgrenzung: summe(gruppen, (g) => g.abgrenzung || 0), rechnungen: rs.map((r) => ({ id: r.id, text: r.text, art: D.artVon(r), datum: r.datum, bezahltAm: r.bezahltAm, betrag: cent(r.betrag), ausRuecklage: !!r.ausRuecklage })), entnommen: summe(entnommen, (r) => cent(r.betrag)), giro: giro, ruecklage: rl, einzeln: einzeln, plan: !!plan, geplant: plan ? plan.positionen.map((p) => ({ art: p.art, betrag: cent(p.betrag) })) : [], unbezahlt: unbezahlt(S, h, jahr).map((r) => ({ id: r.id, text: r.text, datum: r.datum, betrag: cent(r.betrag) })) };
  }

  /* Zweite Rechnung auf einem anderen Weg: Rechnung für Rechnung, mit exakten Brüchen statt Runden. Sie nutzt nichts von
   * rechne() und darf je Wohnung und Kostenart höchstens um den Cent abweichen, der beim Runden entsteht. */
  function gegenrechnung(S, h, jahr, a) {
    const B = (n) => BigInt(n), fehler = [], ws = S.wohnungen.filter((w) => w.haus === h && (w.mea || w.art !== 'garage')), hz = S.rechnungen.find((r) => r.haus === h && r.heizkosten === jahr);
    let alles = B(0); const exakt = {};
    for (const r of S.rechnungen) {
      if (r.haus !== h || r.wohnung || r.eigen || r.heizkosten || (r.zahlt && r.zahlt !== 'gemeinschaft') || !r.bezahlt || String(r.bezahltAm).slice(0, 4) !== jahr) continue;
      const c = B(Math.round(r.betrag * 100)); alles += c; if (r.ausRuecklage) continue;
      const k = D.schluesselVon(S, r), art = D.artVon(r); if (k === 'heizung' && hz) continue;
      const g = (w) => B(k === 'mea' ? Math.round((w.mea || 0) * 100) : w.art === 'garage' ? 0 : k === 'einheit' ? 1 : Math.round(w.qm * 100)); let n = B(0); for (const w of ws) n += g(w);
      for (const w of ws) { const s = w.id + '|' + art + '|' + k, x = exakt[s] || (exakt[s] = { z: B(0), n: n }); x.z += c * g(w); }
    }
    if (Number(alles) !== a.giro.ausgaben) fehler.push('Summe der Ausgaben');
    a.einzeln.forEach((e) => a.gruppen.forEach((g, i) => {
      if (g.schluessel === 'heizung' && hz) { if (Math.round((hz.einzeln[e.wohnung] || 0) * 100) !== e.je[i]) fehler.push(e.lage + ', ' + g.art); return; }
      const x = exakt[e.wohnung + '|' + g.art + '|' + g.schluessel]; if (!x) { fehler.push(e.lage + ', ' + g.art); return; }
      const ab = B(e.je[i]) * x.n - x.z; if (ab >= x.n || ab <= -x.n) fehler.push(e.lage + ', ' + g.art);
    }));
    return fehler;
  }

  /* Kontrollen vor der Prüfung. ok: false hält die Abrechnung an, hinweis: true ist nur zum Ansehen. */
  function kontrollen(S, h, jahr, a) {
    const ws = einheiten(S, h), n = summe(ws, (w) => cent(w.mea)), k = [], pruefe = (ok, text, warum) => k.push({ ok: !!ok, text: text, warum: ok ? '' : warum });
    pruefe(n === nenner(S, h), 'Miteigentumsanteile ergeben zusammen ' + nenner(S, h) / 100, 'Zusammen sind es ' + n / 100 + '. Bitte mit der Teilungserklärung abgleichen.');
    pruefe(ws.every((w) => w.art === 'garage' || w.qm > 0), 'Wohnfläche für jede Wohnung eingetragen', 'Es fehlt mindestens eine Wohnfläche.');
    pruefe(a.rechnungen.length, 'Bezahlte Rechnungen vorhanden', 'Für ' + jahr + ' ist noch keine Rechnung als bezahlt eingetragen.');
    pruefe(a.gruppen.every((g) => summe(g.je) === g.betrag), 'Jede Kostenart ist auf den Cent ganz verteilt', 'Nicht ganz verteilt: ' + a.gruppen.filter((g) => summe(g.je) !== g.betrag).map((g) => g.art).join(', '));
    pruefe(summe(a.einzeln, (e) => e.kosten) === a.kosten, 'Alle Einzelabrechnungen ergeben zusammen die Gesamtkosten', 'Die Summen weichen ab.');
    pruefe(a.kosten - a.abgrenzung + a.entnommen === a.giro.ausgaben, 'Jede bezahlte Rechnung ist genau einmal enthalten', 'Kosten und bezahlte Rechnungen weichen ab.');
    pruefe(!a.gruppen.some((g) => g.vorlaeufig), 'Heizkostenabrechnung liegt vor', 'Die Heizkostenabrechnung ' + jahr + ' vom Messdienst fehlt noch.');
    pruefe(a.plan, 'Wirtschaftsplan ' + jahr + ' liegt vor', 'Ohne ihn stehen die Vorschüsse nicht fest.');
    const plan = planVon(S, h, jahr), ru = plan && rundung(S, plan);
    if (ru) pruefe(ru.ok && summe(a.einzeln, (e) => e.sollKosten + e.sollRuecklage) - ru.summe === ru.plan, 'Vorschüsse entsprechen dem Wirtschaftsplan' + (ru.summe ? ', davon ' + (ru.summe / 100).toFixed(2).replace('.', ',') + ' Euro Rundung' : ''), 'Vorschüsse und Plan weichen um mehr als die Rundung auf ganze Cent ab.');
    pruefe(a.giro.anfang != null && a.ruecklage.anfang != null, 'Kontostände zum 31.12.' + (+jahr - 1) + ' eingetragen', 'Sie stehen auf den Kontoauszügen und werden für die Entwicklung der Konten gebraucht.');
    pruefe(a.entnommen === a.ruecklage.entnahme, 'Entnahmen aus der Rücklage passen zu den Rechnungen', 'Entnommen und mit Rechnungen belegt sind verschiedene Beträge.');
    const g2 = gegenrechnung(S, h, jahr, a); pruefe(!g2.length, 'Zweite Rechnung auf anderem Weg kommt zum selben Ergebnis', 'Abweichung bei: ' + g2.slice(0, 4).join('; '));
    const rs = vomHaus(S, h), offen = rs.filter((r) => r.datum.slice(0, 4) === jahr && !(r.bezahlt && r.bezahltAm && r.bezahltAm.slice(0, 4) <= jahr)), hin = (text) => k.push({ ok: true, hinweis: true, text: text });
    if (offen.length) hin((offen.length === 1 ? 'Eine Rechnung' : offen.length + ' Rechnungen') + ' aus ' + jahr + ' zählt erst im Jahr der Zahlung: ' + offen.slice(0, 3).map((r) => r.text).join('; '));
    const gesehen = {}; bezahltIm(S, h, jahr).forEach((r) => { const s = r.text.split(',')[0] + cent(r.betrag) + r.datum; if (gesehen[s]) hin('Sieht doppelt aus: ' + r.text + ' vom ' + r.datum.split('-').reverse().join('.')); gesehen[s] = 1; });
    if (a.abgrenzung) hin('Heizkosten: Abgerechnet und gezahlt unterscheiden sich. Der Unterschied steht als eigene Zeile in der Gesamtabrechnung.');
    if (a.einzeln.some((e) => e.rueckstand > 0)) hin('Es gibt Rückstände beim Hausgeld. Sie stehen getrennt von Nachzahlung und Guthaben.');
    return k;
  }

  /* An wen die Abrechnung geht: Nachzahlung und Guthaben gehören dem, der beim Beschluss im Grundbuch steht, rückständiges Hausgeld bleibt
   * bei dem, der es schuldig war. Vor dem Beschluss gilt der heutige Eigentümer. */
  function mitEmpfaenger(S, z) {
    const tag = z.beschluss ? z.beschluss.datum : '9999';
    return Object.assign({}, z.werte, { einzeln: z.werte.einzeln.map((e) => { const w = finde(S.wohnungen, e.wohnung), wer = w ? D.eigentuemerAm(w, tag) : e.vermieter, rs = e.rueckstaende || [{ vermieter: e.vermieter, betrag: e.rueckstand }]; return Object.assign({}, e, { vermieter: wer, rueckstand: summe(rs.filter((x) => x.vermieter === wer), (x) => x.betrag), frueher: rs.filter((x) => x.vermieter !== wer && x.betrag) }); }) });
  }
  /* Was nach dem Beschluss je Wohnung zu zahlen oder auszuzahlen ist. Positiv: Nachzahlung, negativ: Guthaben. */
  const beschlossene = (S, h, jahr) => (S.abrechnungen || []).filter((x) => x.haus === h && x.jahr === jahr && x.beschluss && ['freigegeben', 'ersetzt'].includes(x.status)).sort((x, y) => y.version - x.version)[0];
  function nachzahlungen(S, h, jahr) {
    const z = beschlossene(S, h, jahr); if (!z) return null;
    return { abrechnung: z, zeilen: mitEmpfaenger(S, z).einzeln.map((e) => { const da = (S.zahlungen || []).filter((q) => q.wohnung === e.wohnung && q.abrechnung === jahr), g = summe(da, (q) => cent(q.betrag)); return { wohnung: e.wohnung, vermieter: e.vermieter, lage: e.lage, betrag: e.ergebnis, gezahlt: g, offen: e.ergebnis - g }; }) };
  }

  /* Was der zweite Mensch vom Kontoauszug und aus den Belegen abliest, ohne vorher die Zahlen der App zu sehen. */
  const HANDZAHLEN = [['giroAnfang', 'Hausgeldkonto am 31.12. des Vorjahres', (a) => a.giro.anfang], ['giroEnde', 'Hausgeldkonto am 31.12.', (a) => a.giro.ende], ['rlAnfang', 'Rücklagenkonto am 31.12. des Vorjahres', (a) => a.ruecklage.anfang], ['rlEnde', 'Rücklagenkonto am 31.12.', (a) => a.ruecklage.ende],
    ['eingaenge', 'Summe aller Hausgeld-Eingänge', (a) => a.giro.hausgeld], ['ausgaben', 'Summe aller bezahlten Rechnungen', (a) => a.giro.ausgaben], ['anzahl', 'Anzahl der bezahlten Rechnungen', (a) => a.rechnungen.length]];
  /* Nur in Jahren, in denen Nachzahlungen eingingen oder Guthaben ausgezahlt wurden, gibt es eine achte Zahl. */
  const handzahlen = (a) => HANDZAHLEN.concat(a.giro.abrechnung ? [['abrechnung', 'Eingegangene Nachzahlungen minus ausgezahlte Guthaben', (x) => x.giro.abrechnung]] : []);
  const vergleiche = (a, werte) => handzahlen(a).map((x) => { const soll = x[2](a), ist = x[0] === 'anzahl' ? werte[x[0]] : cent(werte[x[0]]); return { k: x[0], text: x[1], app: soll, hand: ist, ok: soll === ist }; });
  /* Hat sich seit dem Einreichen etwas an den Daten geändert, passt der gespeicherte Stand nicht mehr. */
  /* Wem die Wohnung heute gehört, ändert an den Zahlen nichts. */
  const ohnePerson = (a) => JSON.stringify(a, (k, v) => (k === 'vermieter' ? undefined : v)), gleich = (a, b) => ohnePerson(a) === ohnePerson(b);
  const aktuelle = (S, h, jahr) => (S.abrechnungen || []).filter((x) => x.haus === h && x.jahr === jahr).sort((x, y) => y.version - x.version)[0];
  const freigegebene = (S, h, jahr) => (S.abrechnungen || []).filter((x) => x.haus === h && x.jahr === jahr && x.status === 'freigegeben').sort((x, y) => y.version - x.version)[0];

  /* Beispieldaten für Lindenhof 4: Pläne, Hausgeld, Rücklage und Kontostände für das Vorjahr und das laufende Jahr. */
  const ohneWeg = D.beispieldaten;
  D.beispieldaten = () => {
    const S = ohneWeg(), heute = D.tag(0), jahr = heute.slice(0, 4), vj = String(+jahr - 1);
    S.haeuser.forEach((h) => { h.weg = h.id !== 'k'; h.uebernommen = vj + '-01-02'; });
    S.personen.forEach((p) => { if (p.ohneApp || p.id === 'yilmaz') return; p.eingeladen = vj + '-01-10'; if (p.id !== 'novak') p.aktiv = vj + '-01-12'; });
    const pos = (l) => l.map((x) => ({ art: x[0], betrag: x[1] }));
    S.plaene = [{ id: 'pl1', haus: 'l', jahr: vj, ruecklage: 4800, beschlossenAm: String(+vj - 1) + '-11-20', positionen: pos([[D.HEIZUNG, 5400], ['Hausreinigung', 2700], ['Garten und Winterdienst', 1700], ['Strom', 850], ['Versicherung', 1450], ['Verwaltung', 3200], ['Steuern, Gebühren', 1850], ['Reparatur', 1500]]) },
      { id: 'pl2', haus: 'l', jahr: jahr, ruecklage: 5400, beschlossenAm: vj + '-11-19', positionen: pos([[D.HEIZUNG, 5600], ['Hausreinigung', 2800], ['Garten und Winterdienst', 1750], ['Strom', 900], ['Versicherung', 1500], ['Verwaltung', 3200], ['Steuern, Gebühren', 1900], ['Reparatur', 1600]]) }];
    S.zahlungen = []; S.ruecklage = []; let n = 0;
    S.plaene.forEach((p) => { const vs = vorschuesse(S, p), r = summe(vs, (v) => 3 * v.ruecklage) / 100;
      for (let m = 1; m <= 12; m += 1) { const mm = String(m).padStart(2, '0'), tag = p.jahr + '-' + mm + '-03'; if (tag > heute) break;
        vs.forEach((v) => { if ((p.jahr === vj && v.wohnung === 'l8' && m === 12) || (p.jahr === jahr && v.wohnung === 'l5' && tag.slice(0, 7) >= D.tag(-40).slice(0, 7))) return; S.zahlungen.push({ id: 'z' + (n += 1), haus: 'l', wohnung: v.wohnung, jahr: p.jahr, datum: tag, betrag: v.monat / 100 }); });
        if (m % 3 === 0 && p.jahr + '-' + mm + '-20' <= heute) S.ruecklage.push({ id: 'b' + (n += 1), haus: 'l', datum: p.jahr + '-' + mm + '-20', art: 'zufuehrung', betrag: r, text: (m / 3) + '. Quartal' }); } });
    const dach = S.rechnungen.find((x) => x.ausRuecklage); S.ruecklage.push({ id: 'b' + (n += 1), haus: 'l', datum: dach.bezahltAm, art: 'entnahme', betrag: dach.betrag, text: 'Dach über dem Eingang' }, { id: 'b' + (n += 1), haus: 'l', datum: vj + '-12-30', art: 'zinsen', betrag: 212.36, text: '' });
    S.kontostaende = [{ id: 'k1', haus: 'l', konto: 'giro', datum: String(+vj - 1) + '-12-31', betrag: 4210.55 }, { id: 'k2', haus: 'l', konto: 'ruecklage', datum: String(+vj - 1) + '-12-31', betrag: 38500 }];
    S.beschluesse = [{ id: 'bs1', haus: 'l', nr: 1, datum: String(+vj - 1) + '-11-20', ort: 'Gasthof Lindenwirt', text: 'Der Wirtschaftsplan ' + vj + ' mit den Vorschüssen je Wohnung wird beschlossen.', ergebnis: 'Angenommen', stimmen: '1.000 von 1.000 Anteilen dafür' }, { id: 'bs2', haus: 'l', nr: 2, datum: String(+vj - 1) + '-11-20', ort: 'Gasthof Lindenwirt', text: 'Das Flachdach über dem Eingang wird erneuert. Bezahlt wird es aus der Erhaltungsrücklage, höchstens 4.000 €.', ergebnis: 'Angenommen', stimmen: '746 von 1.000 Anteilen dafür' },
      { id: 'bs3', haus: 'l', nr: 3, datum: vj + '-11-19', ort: 'Gasthof Lindenwirt', text: 'Der Wirtschaftsplan ' + jahr + ' mit den Vorschüssen je Wohnung wird beschlossen.', ergebnis: 'Angenommen', stimmen: '1.000 von 1.000 Anteilen dafür' }];
    /* Damit sich die Prüfung vorführen lässt: der Kontoauszug, von dem die zweite Person abliest. Er entsteht aus den einzelnen Buchungen. */
    const e = (x) => (x / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 }) + ' €', ein = summe(S.zahlungen.filter((z) => z.datum.slice(0, 4) === vj), (z) => cent(z.betrag)), rs = S.rechnungen.filter((x) => x.haus === 'l' && !x.wohnung && !x.eigen && !x.heizkosten && x.bezahltAm && x.bezahltAm.slice(0, 4) === vj), aus = summe(rs, (x) => cent(x.betrag)), bew = (a) => summe(S.ruecklage.filter((x) => x.art === a && x.datum.slice(0, 4) === vj), (x) => cent(x.betrag));
    S.dokumente.push({ id: 'ka1', haus: 'l', titel: 'Kontoauszüge und Belege ' + vj, art: 'Kontoauszug', fuer: 'verwaltung', datum: jahr + '-01-05', von: 'brandt', auszug: [['Hausgeldkonto 31.12.' + (+vj - 1), e(421055)], ['Hausgeldkonto 31.12.' + vj, e(421055 + ein + bew('entnahme') - aus - bew('zufuehrung'))], ['Rücklagenkonto 31.12.' + (+vj - 1), e(3850000)], ['Rücklagenkonto 31.12.' + vj, e(3850000 + bew('zufuehrung') + bew('zinsen') - bew('entnahme'))], ['Hausgeld-Eingänge', e(ein)], ['Bezahlte Rechnungen', rs.length + ' Belege, zusammen ' + e(aus)]] },
      { id: 'te1', haus: 'l', titel: 'Teilungserklärung', art: 'Teilungserklärung', fuer: 'vermieter', datum: '1998-04-02', von: 'brandt' }, { id: 'te2', haus: 'a', titel: 'Teilungserklärung', art: 'Teilungserklärung', fuer: 'vermieter', datum: '2003-09-17', von: 'brandt' });
    return S;
  };

  /* Die Abrechnung des Vorjahres ist in der Vorführung schon geprüft und freigegeben. Beschlossen ist sie noch nicht. */
  const mitAbrechnung = D.beispieldaten;
  D.beispieldaten = () => {
    const S = mitAbrechnung(), heute = D.tag(0), vj = String(+heute.slice(0, 4) - 1), tag = D.tag(-20) > heute.slice(0, 4) + '-01-02' ? D.tag(-20) : heute;
    S.abrechnungen = [{ id: 'ab1', haus: 'l', jahr: vj, version: 1, status: 'freigegeben', werte: rechne(S, 'l', vj), erstellt: { wer: 'brandt', am: tag }, freigegeben: { wer: 'richter', am: tag }, verlauf: [{ am: tag + 'T10:05', wer: 'brandt', text: 'Zur Prüfung gegeben' }, { am: tag + 'T15:40', wer: 'richter', text: 'Geprüft und freigegeben' }] }];
    S.erlaeuterungen = [{ haus: 'l', jahr: vj, allgemein: 'Das Flachdach über dem Eingang wurde wie beschlossen erneuert und aus der Erhaltungsrücklage bezahlt. Es belastet das Ergebnis der Eigentümer nicht.', texte: { Reparatur: 'Hier steht nur die laufende Instandhaltung. Größere Schäden gab es nicht.' } }];
    S.abrechnungen[0].erlaeuterung = { allgemein: S.erlaeuterungen[0].allgemein, texte: S.erlaeuterungen[0].texte };
    S.nebenkosten = [];
    return S;
  };

  const W = { planVergleich: planVergleich, unbezahlt: unbezahlt, cent: cent, summe: summe, teil: teil, handzahlen: handzahlen, mitEmpfaenger: mitEmpfaenger, beschlossene: beschlossene, nachzahlungen: nachzahlungen, einheiten: einheiten, verteile: verteile, vorschuesse: vorschuesse, rundung: rundung, planTeile: planTeile, ruecklageJe: ruecklageJe, planVon: planVon, hausgeld: hausgeld, rechne: rechne, gegenrechnung: gegenrechnung, kontrollen: kontrollen, HANDZAHLEN: HANDZAHLEN, vergleiche: vergleiche, gleich: gleich, aktuelle: aktuelle, freigegebene: freigegebene, bezahltIm: bezahltIm };
  if (typeof module !== 'undefined') module.exports = W; else G.ZuhauseWeg = W;
})(typeof window !== 'undefined' ? window : globalThis);
