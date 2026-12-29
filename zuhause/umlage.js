/* Zuhause - was aus der Jahresabrechnung an andere weitergeht, ohne Oberfläche, damit scripts/zuhause_pruefen.js es testen kann:
 *
 *  1. Nebenkostenabrechnung für den Mieter (§§ 556, 556a Abs. 3 BGB). Der Anteil der Wohnung kommt aus der Jahresabrechnung des Hauses,
 *     mit demselben Schlüssel. Weiter geht nur, was laut Mietvertrag umlegbar ist. Verwaltung, Reparaturen und Rücklage bleiben beim
 *     Eigentümer. Bei einem Mieterwechsel wird nach Tagen geteilt, die Heizung nach Gradtagszahlen (§ 9b HeizkostenV), solange der
 *     Messdienst keinen Betrag für den Zeitraum nennt. Was auf Leerstand entfällt, trägt der Eigentümer.
 *  2. Bescheinigung nach § 35a EStG: Arbeitskosten je Eigentümer und je Mieter.
 *
 * Gerechnet wird in ganzen Cent. Kein Ersatz für eine fachliche Prüfung vor dem ersten echten Einsatz. */
(function (G) {
  'use strict';
  const knoten = typeof require !== 'undefined' && typeof module !== 'undefined';
  const D = knoten ? require('./daten.js') : G.ZuhauseDaten, W = knoten ? require('./weg.js') : G.ZuhauseWeg;
  const finde = (l, id) => l.find((x) => x.id === id), cent = W.cent, summe = W.summe, zwei = (n) => String(n).padStart(2, '0');
  /* Promille je Monat mal drei, damit die 40 Promille von Juni bis August ganze Zahlen bleiben. */
  const GRAD = [510, 450, 390, 240, 120, 40, 40, 40, 90, 240, 360, 480], TEILER = 377580; /* durch 28, 29, 30 und 31 teilbar */
  const monatstage = (jahr) => Array.from({ length: 12 }, (_, i) => new Date(+jahr, i + 1, 0).getDate());

  /* Wie viele Tage des Zeitraums in jeden Monat fallen, beide Tage eingeschlossen. */
  function jeMonat(jahr, von, bis) {
    return monatstage(jahr).map((n, i) => { const m = jahr + '-' + zwei(i + 1) + '-', a = von > m + '01' ? von : m + '01', e = bis < m + zwei(n) ? bis : m + zwei(n); return a > e ? 0 : +e.slice(8, 10) - +a.slice(8, 10) + 1; });
  }
  const abschnitt = (jahr, von, bis) => { const t = jeMonat(jahr, von, bis), mt = monatstage(jahr); return { von: von, bis: bis, tage: summe(t), grad: summe(t.map((n, i) => GRAD[i] * n * (TEILER / mt[i]))), jeMonat: t }; };

  /* Wer in diesem Jahr wann in der Wohnung gewohnt hat, dazu die Lücken. */
  function mietzeiten(S, wId, jahr) {
    const w = finde(S.wohnungen, wId), a = jahr + '-01-01', e = jahr + '-12-31', jetzt = S.personen.find((p) => p.rolle === 'mieter' && p.wohnung === wId);
    const alle = (w.frueher || []).map((f) => ({ mieter: f.mieter, name: f.name, von: f.von, bis: f.bis, neben: f.neben })).concat(jetzt ? [{ mieter: jetzt.id, name: jetzt.name, von: jetzt.seit || a, bis: e, neben: jetzt.neben, wohnt: true }] : [])
      .filter((x) => x.von <= e && x.bis >= a).sort((x, y) => (x.von < y.von ? -1 : 1)).map((x) => Object.assign(x, abschnitt(jahr, x.von > a ? x.von : a, x.bis < e ? x.bis : e)));
    const aus = []; let ab = a, doppelt = false;
    alle.forEach((x) => { if (x.von > ab) aus.push(Object.assign({ leer: true }, abschnitt(jahr, ab, D.plusTage(x.von, -1)))); if (x.von < ab) doppelt = true; aus.push(x); ab = D.plusTage(x.bis, 1) > ab ? D.plusTage(x.bis, 1) : ab; });
    if (ab <= e) aus.push(Object.assign({ leer: true }, abschnitt(jahr, ab, e)));
    return { teile: aus, doppelt: doppelt, tage: summe(monatstage(jahr)) };
  }

  /* Die Zahlen des Hauses: bei einer WEG die freigegebene Jahresabrechnung, sonst direkt aus den Rechnungen. */
  function grundlage(S, hId, jahr) {
    const h = finde(S.haeuser, hId), z = h.weg ? W.freigegebene(S, hId, jahr) : null, a = z ? z.werte : W.rechne(S, hId, jahr), fehlt = [];
    if (!a.rechnungen.length) fehlt.push('Für ' + jahr + ' ist noch keine bezahlte Rechnung eingetragen.');
    if (a.gruppen.some((g) => g.vorlaeufig)) fehlt.push('Die Heizkostenabrechnung ' + jahr + ' vom Messdienst fehlt noch.');
    if (h.weg && !z) fehlt.push('Die Jahresabrechnung ' + jahr + ' des Hauses ist noch nicht freigegeben.');
    if (a.gruppen.some((g) => summe(g.je) !== g.betrag)) fehlt.push('Es ist noch nicht alles verteilt. Bitte Wohnflächen und Anteile prüfen.');
    const hinweise = a.gruppen.some((g) => g.art === D.HEIZUNG) ? [] : ['Für Heizung und Wasser ist beim Haus nichts eingetragen. Zahlt der Mieter das selbst, ist alles in Ordnung.'];
    if (!(D.tag(0) > jahr + '-12-31')) fehlt.push('Das Jahr ' + jahr + ' ist noch nicht zu Ende.');
    return { werte: a, fehlt: fehlt, hinweise: hinweise };
  }
  const eintragVon = (S, wId, jahr, mieter) => (S.nebenkosten || []).find((n) => n.wohnung === wId && n.jahr === jahr && n.mieter === mieter);
  /* Rechnungen nur für diese Wohnung, die der Vermieter bezahlt hat, auch selbst eingetragene wie die Grundsteuer. */
  const direkte = (S, w, jahr, wer) => S.rechnungen.filter((r) => r.wohnung === w.id && !r.heizkosten && r.bezahlt && (r.bezahltAm || r.datum).slice(0, 4) === jahr && (r.eigen ? r.eigen === wer.id : (r.zahlt || 'vermieter') === 'vermieter') && D.umlegbar(wer, r));

  /* Was auf die Wohnung im ganzen Jahr entfällt: umlegbar Zeile für Zeile, der Rest als Summe beim Eigentümer. */
  function kosten(S, wId, jahr) {
    const w = finde(S.wohnungen, wId), g0 = grundlage(S, w.haus, jahr), a = g0.werte, wer = finde(S.personen, D.eigentuemerAm(w, jahr + '-12-31')) || { id: '' }, i = a.einzeln.findIndex((e) => e.wohnung === wId), bleibt = [], zeilen = [];
    a.gruppen.forEach((g) => {
      if (i < 0 || !g.je[i]) return; const rs = g.rechnungen.map((id) => finde(a.rechnungen, id)), ja = D.artUmlegbar(wer, g.art), um = ja ? summe(rs.filter((r) => !D.NIE_UMLEGBAR.test(r.text)), (r) => r.betrag) : 0, alles = summe(rs, (r) => r.betrag);
      const teil = !ja ? 0 : um === alles ? g.je[i] : Math.round(g.je[i] * um / alles);
      if (teil) zeilen.push({ art: g.art, schluessel: g.schluessel, gesamt: um === alles ? g.betrag : um, teil: g.teile ? g.teile[i] : null, teile: g.gesamtteile || null, betrag: teil, heizung: g.schluessel === 'heizung' });
      if (g.je[i] - teil) bleibt.push({ art: g.art, betrag: g.je[i] - teil });
    });
    direkte(S, w, jahr, wer).forEach((r) => zeilen.push({ art: D.artVon(r), text: r.text, schluessel: 'direkt', gesamt: cent(r.betrag), betrag: cent(r.betrag), rechnung: r.id }));
    return { wohnung: w, vermieter: wer, zeilen: zeilen, bleibt: bleibt, fehlt: g0.fehlt, hinweise: g0.hinweise, werte: a };
  }

  /* Vorauszahlungen laut Mietvertrag für den Zeitraum. Ob sie wirklich eingegangen sind, bestätigt ein Mensch. */
  const vorausSoll = (zeit, jahr) => { const mt = monatstage(jahr); return summe(zeit.jeMonat.map((n, i) => Math.round(cent(zeit.neben) * n / mt[i]))); };

  /* Die Abrechnung für einen Mieter. */
  function rechne(S, wId, jahr, mieter) {
    const k = kosten(S, wId, jahr), mz = mietzeiten(S, wId, jahr), j = mz.teile.findIndex((t) => t.mieter === mieter), zeit = mz.teile[j]; if (!zeit) return null;
    const n = eintragVon(S, wId, jahr, mieter) || {}, fest = mz.teile.map((t) => { const x = t.mieter && eintragVon(S, wId, jahr, t.mieter); return x && x.heizung != null ? cent(x.heizung) : null; }), fehlt = k.fehlt.slice();
    if (mz.doppelt) fehlt.push('Zwei Mietverhältnisse überschneiden sich. Bitte Ein- und Auszug prüfen.');
    /* Jede Zeile wird auf alle Zeitabschnitte verteilt, damit zusammen genau der Betrag der Wohnung herauskommt. */
    const zeilen = k.zeilen.map((z) => {
      let je;
      if (z.heizung && fest.some((x) => x != null)) { const rest = z.betrag - summe(fest, (x) => x || 0), offen = W.verteile(rest, mz.teile.map((t, i) => (fest[i] == null ? t.grad : 0))); if (rest < 0 || (rest && !offen)) fehlt.push('Die Beträge vom Messdienst passen nicht zur Heizkostenabrechnung der Wohnung.'); je = mz.teile.map((t, i) => (fest[i] != null ? fest[i] : offen ? offen[i] : 0)); }
      else je = W.verteile(z.betrag, mz.teile.map((t) => (z.heizung ? t.grad : t.tage)));
      return Object.assign({}, z, { je: je, anteil: je[j], geteilt: mz.teile.length > 1, gradtage: z.heizung && mz.teile.length > 1 && fest[j] == null });
    }).concat((n.zusatz || []).map((x) => ({ art: x.text, id: x.id, schluessel: 'direkt', gesamt: cent(x.betrag), betrag: cent(x.betrag), anteil: cent(x.betrag), zusatz: true })));
    const zusammen = summe(zeilen, (z) => z.anteil), soll = vorausSoll(zeit, jahr), voraus = n.voraus != null ? cent(n.voraus) : soll, monate = summe(zeit.jeMonat.map((t, i) => t / monatstage(jahr)[i]));
    return { haus: k.wohnung.haus, wohnung: wId, lage: k.wohnung.lage, qm: k.wohnung.qm, jahr: jahr, mieter: mieter, name: zeit.name, vermieter: k.vermieter.id, von: zeit.von, bis: zeit.bis, tage: zeit.tage, jahrestage: mz.tage, zeilen: zeilen.map((z) => { const x = Object.assign({}, z); delete x.je; return x; }),
      leer: summe(k.zeilen.map((z, i) => summe(mz.teile.map((t, m) => (t.leer ? zeilen[i].je[m] : 0))))), bleibt: k.bleibt, kosten: zusammen, soll: soll, voraus: voraus, bestaetigt: n.voraus != null, ergebnis: zusammen - voraus, kuenftig: monate > 0 ? Math.ceil(zusammen / monate / 500) * 500 : 0, fehlt: fehlt, hinweise: k.hinweise,
      steuer: steuerMieter(S, k, mz, j, jahr) };
  }
  /* Alle Mietverhältnisse eines Hauses in diesem Jahr. */
  const uebersicht = (S, hId, jahr) => [].concat(...S.wohnungen.filter((w) => w.haus === hId && w.art !== 'garage').map((w) => mietzeiten(S, w.id, jahr).teile.filter((t) => t.mieter).map((t) => ({ wohnung: w.id, mieter: t.mieter, name: t.name, von: t.von, bis: t.bis, vermieter: D.eigentuemerAm(w, jahr + '-12-31'), wohnt: !!t.wohnt }))));
  /* § 556 Abs. 3 BGB: Zwölf Monate nach Ende des Zeitraums muss die Abrechnung beim Mieter sein. */
  const frist = (jahr) => String(+jahr + 1) + '-12-31';

  /* ---------- § 35a EStG ---------- */
  const NAMEN = { dienst: 'Haushaltsnahe Dienstleistungen', handwerk: 'Handwerkerleistungen' };
  /* Bezahlte Rechnungen des Jahres mit begünstigter Arbeit. Aus der Rücklage bezahlte zählen im Jahr der Zahlung mit. */
  function posten(S, hId, jahr) {
    const gr = [], fehlt = [];
    W.bezahltIm(S, hId, jahr).forEach((r) => {
      const kat = D.kat35(r); if (!kat) return; if (r.lohn == null) { fehlt.push(r); return; } if (!r.lohn) return;
      const s = r.ausRuecklage ? 'mea' : D.schluesselVon(S, r), k = s === 'heizung' ? 'flaeche' : s, art = D.artVon(r); let g = gr.find((x) => x.kat === kat && x.art === art && x.schluessel === k && x.ruecklage === !!r.ausRuecklage);
      if (!g) { g = { kat: kat, art: art, schluessel: k, ruecklage: !!r.ausRuecklage, gesamt: 0, lohn: 0, rechnungen: [] }; gr.push(g); }
      g.gesamt += cent(r.betrag); g.lohn += cent(r.lohn); g.rechnungen.push(r.id);
    });
    return { gruppen: gr, fehlt: fehlt };
  }
  const zusammenJe = (zs) => ({ dienst: summe(zs.filter((z) => z.kat === 'dienst'), (z) => z.anteil), handwerk: summe(zs.filter((z) => z.kat === 'handwerk'), (z) => z.anteil) });
  /* Je Wohnung der Anteil an den Arbeitskosten; der Empfänger ist derselbe wie bei der Jahresabrechnung. */
  function steuer(S, hId, jahr) {
    const p = posten(S, hId, jahr), ws = W.einheiten(S, hId), z = W.beschlossene(S, hId, jahr), tag = z ? z.beschluss.datum : '9999', je = p.gruppen.map((g) => W.verteile(g.lohn, ws.map(W.teil(g.schluessel))) || ws.map(() => 0));
    return { gruppen: p.gruppen, fehlt: p.fehlt, einzeln: ws.map((w, i) => { const zs = p.gruppen.map((g, n) => Object.assign({ anteil: je[n][i] }, g)); return { wohnung: w.id, lage: w.lage, vermieter: D.eigentuemerAm(w, tag), selbst: w.nutzung === 'selbst', zeilen: zs, summen: zusammenJe(zs) }; }) };
  }
  /* Der Mieter kann ansetzen, was er mit den Nebenkosten bezahlt: nur umlegbare Kostenarten, nur für seine Zeit. */
  function steuerMieter(S, k, mz, j, jahr) {
    const s = steuer(S, k.wohnung.haus, jahr), e = s.einzeln.find((x) => x.wohnung === k.wohnung.id), da = (art) => k.zeilen.some((z) => z.art === art && z.schluessel !== 'direkt'), tage = mz.teile.map((t) => t.tage), zs = [];
    if (e) e.zeilen.filter((z) => !z.ruecklage && da(z.art)).forEach((z) => zs.push({ kat: z.kat, art: z.art, gesamt: z.gesamt, lohn: z.lohn, anteil: (W.verteile(z.anteil, tage) || [])[j] || 0 }));
    k.zeilen.filter((z) => z.rechnung).forEach((z) => { const r = finde(S.rechnungen, z.rechnung), kat = D.kat35(r); if (kat && r.lohn) zs.push({ kat: kat, art: r.text, gesamt: cent(r.betrag), lohn: cent(r.lohn), anteil: W.verteile(cent(r.lohn), tage)[j] }); });
    return { zeilen: zs.filter((z) => z.anteil), summen: zusammenJe(zs), fehlt: s.fehlt.filter((r) => da(D.artVon(r))).length };
  }
  /* 20 Prozent der Arbeitskosten, höchstens 4.000 Euro und 1.200 Euro im Jahr und Haushalt. */
  const ermaessigung = (s) => ({ dienst: Math.min(Math.round(s.dienst / 5), 400000), handwerk: Math.min(Math.round(s.handwerk / 5), 120000) });

  const U = { GRAD: GRAD, NAMEN: NAMEN, mietzeiten: mietzeiten, grundlage: grundlage, kosten: kosten, rechne: rechne, uebersicht: uebersicht, frist: frist, eintragVon: eintragVon, direkte: direkte, posten: posten, steuer: steuer, ermaessigung: ermaessigung };
  if (knoten) module.exports = U; else G.ZuhauseUmlage = U;
})(typeof window !== 'undefined' ? window : globalThis);
