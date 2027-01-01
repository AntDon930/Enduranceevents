/* Zuhause - der Tagesplan der Hausverwaltung, ohne Oberfläche, damit scripts/zuhause_pruefen.js ihn testen kann.
 *
 *  - Wer im Wechsel ist, hat abwechselnd Bürotag und Außentag. Alle anderen sind im Büro. Einzelne Tage lassen sich ändern.
 *  - Die Aufgaben entstehen aus Meldungen, To-dos, Terminen und dem, was jemand von Hand einträgt (zum Beispiel E-Mails).
 *  - Im Büro gilt: Dringendes zuerst. Unterwegs werden die Aufgaben je Haus gebündelt und die Häuser so geordnet, dass
 *    der Tag am kürzesten ist: Notfälle zuerst, feste Termine pünktlich.
 *  - Entfernungen sind Luftlinie mal Umwegfaktor, die Fahrzeit ist eine Schätzung ohne Verkehr. */
(function (G) {
  'use strict';
  const D = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./daten.js') : G.ZuhauseDaten;
  const finde = (l, id) => (l || []).find((x) => x.id === id), alsDatum = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12), plus = D.plusTage;

  /* ---------- Arbeitstage ---------- */
  const ostern = (j) => { const a = j % 19, b = j >> 2, c = j / 100 | 0, h = (19 * a + c - (c >> 2) - ((8 * c + 13) / 25 | 0) + 15) % 30, i = h - (h / 28 | 0) * (1 - (29 / (h + 1) | 0) * ((21 - a) / 11 | 0)), l = i - (j + b + i + 2 - c + (c >> 2)) % 7, m = 3 + ((l + 40) / 44 | 0); return j + '-' + String(m).padStart(2, '0') + '-' + String(l + 28 - 31 * (m / 4 | 0)).padStart(2, '0'); };
  /* Gesetzliche Feiertage in München. */
  function feiertag(tag) {
    const fest = { '01-01': 'Neujahr', '01-06': 'Heilige Drei Könige', '05-01': 'Tag der Arbeit', '08-15': 'Mariä Himmelfahrt', '10-03': 'Tag der Deutschen Einheit', '11-01': 'Allerheiligen', '12-25': 'Erster Weihnachtstag', '12-26': 'Zweiter Weihnachtstag' }[tag.slice(5)]; if (fest) return fest;
    const o = ostern(+tag.slice(0, 4)); return ({ [plus(o, -2)]: 'Karfreitag', [plus(o, 1)]: 'Ostermontag', [plus(o, 39)]: 'Christi Himmelfahrt', [plus(o, 50)]: 'Pfingstmontag', [plus(o, 60)]: 'Fronleichnam' })[tag] || '';
  }
  const arbeitstag = (tag) => ![0, 6].includes(alsDatum(tag).getDay()) && !feiertag(tag);
  const abTag = (tag) => { let t = tag; while (!arbeitstag(t)) t = plus(t, 1); return t; };
  const naechste = (tag, n) => { const aus = [abTag(tag)]; while (aus.length < n) aus.push(abTag(plus(aus[aus.length - 1], 1))); return aus; };

  /* ---------- Wer ist wo? ---------- */
  const team = (S) => S.personen.filter((p) => p.rolle === 'verwaltung' && !p.gesperrt);
  const leitet = (p) => !p.aufgabe || p.aufgabe === 'leitung';
  const wechsel = (S) => { const w = (S.wechsel || {}).wer, da = team(S); return w ? w.filter((id) => finde(da, id)) : da.filter(leitet).map((p) => p.id); };
  /* Fortlaufende Nummer der Werktage seit einem Montag, damit der Wechsel übers Wochenende weiterläuft. */
  const werktagNr = (tag) => { const n = Math.round((alsDatum(tag) - alsDatum('2024-01-01')) / 864e5); return Math.floor(n / 7) * 5 + Math.min(n - Math.floor(n / 7) * 7, 4); };
  function einsatz(S, pId, tag) {
    const fest = (S.tage || {})[pId + '|' + tag]; if (fest) return fest;
    if (!arbeitstag(tag)) return 'frei';
    const w = wechsel(S), i = w.indexOf(pId); return i < 0 || w.length < 2 ? 'buero' : (werktagNr(tag) + i) % w.length === 0 ? 'buero' : 'aussen';
  }

  /* ---------- Was ist zu tun? ---------- */
  const tageHer = (zeit, heute) => Math.round((alsDatum(heute) - alsDatum(zeit.slice(0, 10))) / 864e5);
  const AMTELEFON = /organisieren|lassen$|beauftragen|anrufen|schreiben|prüfen, |Jahresabrechnung|löschen|Bewerb|Angebot/i;
  /* Alle Aufgaben mit dem Tag, an dem sie dran sind. `x.dran(m)` sagt, ob bei einer Meldung die Hausverwaltung am Zug ist. */
  function aufgaben(S, heute, x) {
    const erster = abTag(heute), aus = [], tagVon = (d) => (d <= erster ? erster : abTag(d));
    const neu = (a, stand) => {
      const p = (S.planung || {})[a.key], gilt = p && p.stand === stand;
      aus.push(Object.assign({ rang: 2, minuten: 15, stand: stand, tag: erster }, a, gilt ? { ort: p.ort || a.ort, tag: p.tag ? (p.tag < erster ? erster : p.tag) : a.tag || erster, minuten: p.minuten || a.minuten || 15, wer: p.wer || undefined, geplant: true } : {}));
    };
    S.meldungen.filter((m) => m.status !== 'abgeschlossen' && x.dran(m)).forEach((m) => {
      const link = '#/meldung/' + m.id, stand = m.status, alt = tageHer(m.zeit, heute), notfall = m.notfall && ['beantragt', 'bearbeitung', 'freigabe'].includes(m.status), b = { haus: m.haus, wohnung: m.wohnung, link: link, art: 'meldung', titel: m.titel };
      if (notfall) { neu(Object.assign({}, b, { key: 'm:' + m.id, ort: 'buero', rang: 0, minuten: 20, warum: 'Notfall: anrufen und jemanden schicken' }), stand); neu(Object.assign({}, b, { key: 'v:' + m.id, ort: 'haus', rang: 0, minuten: 45, warum: 'Notfall: vor Ort ansehen' }), stand); return; }
      const w = m.status === 'beantragt' ? [alt >= 2 ? 1 : 2, 10, alt >= 2 ? 'Wartet seit ' + alt + ' Tagen auf eine Antwort' : 'Neue Meldung, bitte antworten'] : m.terminNeu ? [1, 10, 'Neuen Termin vereinbaren'] : m.ungeloest ? [1, 15, 'Nicht gelöst, Firma beauftragen'] : m.ablehnung ? [1, 15, 'Vermieter ist nicht einverstanden'] : m.fertig ? [2, 5, 'Erledigt gemeldet, prüfen und schließen'] : m.status === 'freigabe' ? [1, 5, 'Vermieter anrufen, die Freigabe fehlt noch'] : [2, 10, 'Weiter bearbeiten'];
      neu(Object.assign({}, b, { key: 'm:' + m.id, ort: 'buero', rang: w[0], minuten: w[1], warum: w[2] }), stand);
    });
    S.todos.forEach((t) => {
      const h = finde(S.haeuser, t.haus) || {}, spaet = t.faellig < heute, l = D.LEISTUNGEN.find((q) => q.k === t.leistung), basis = { haus: t.haus, link: '#/todo/' + t.id, art: 'todo', todo: t.id, titel: t.text, faellig: t.faellig, tag: tagVon(t.faellig) };
      if (t.fuer === 'hausmeister' && h.hausmeister) { if (spaet) neu(Object.assign(basis, { key: 't:' + t.id, todo: undefined, ort: 'buero', rang: 1, minuten: 5, warum: 'Überfällig, beim Hausmeister nachfragen' }), t.faellig); return; }
      const ort = t.ort || (l ? (l.termin || AMTELEFON.test(t.text) ? 'buero' : 'haus') : 'buero'), pruefer = t.abrechnung && finde(S.abrechnungen, t.abrechnung);
      neu(Object.assign(basis, { key: 't:' + t.id, ort: ort, rang: t.dringend || spaet ? 1 : 2, minuten: t.minuten || (ort === 'haus' ? 20 : 15), warum: spaet ? 'Überfällig' : l && l.termin ? 'Termin vereinbaren' : '', abhaken: !(l && l.termin) && !t.foto, leitung: !!t.abrechnung, nicht: pruefer && pruefer.status === 'pruefung' ? pruefer.erstellt.wer : undefined }), t.faellig);
    });
    S.termine.forEach((t) => {
      const tag = t.start.slice(0, 10); if (t.eigen || t.erledigt || t.start.slice(0, 16) < heute) return; const uhr = t.start.slice(11, 16), basis = { tag: tag, link: '', termin: t.id, art: 'termin', titel: t.titel, haus: t.haus, wohnung: t.wohnung, uhr: uhr, minuten: t.minuten, rang: 1 };
      if (t.besichtigung) neu(Object.assign(basis, { key: 'e:' + t.id, ort: 'haus', warum: t.bestaetigt ? 'Fester Termin' : 'Mieter hat noch nicht bestätigt' }), t.start);
      else if (t.titel === 'Eigentümerversammlung') neu(Object.assign(basis, { key: 'e:' + t.id, ort: 'alle', warum: t.ort || '' }), t.start);
    });
    (S.aufgaben || []).filter((a) => !a.erledigt).forEach((a) => neu({ key: 'a:' + a.id, eintrag: a.id, art: a.art, titel: a.text, haus: a.haus || '', link: '', ort: a.art === 'vorort' ? 'haus' : 'buero', tag: tagVon(a.faellig), rang: a.dringend || a.faellig < heute ? 1 : 2, minuten: a.minuten || (a.art === 'vorort' ? 20 : 10), warum: a.faellig < heute ? 'Überfällig' : '', abhaken: true, wer: a.wer || undefined }, a.faellig));
    return aus.sort((a, b) => a.rang - b.rang || (a.uhr || '99') .localeCompare(b.uhr || '99') || (a.faellig || a.tag).localeCompare(b.faellig || b.tag));
  }

  /* ---------- Route ---------- */
  const UMWEG = 1.35, KMH = 22, PARKEN = 4, UNBEKANNT = 15;
  function km(a, b) { if (!a || !b) return null; const g = Math.PI / 180, y = (b.lat - a.lat) * 111.2, x = (b.lon - a.lon) * 111.2 * Math.cos((a.lat + b.lat) / 2 * g); return Math.sqrt(x * x + y * y) * UMWEG; }
  const fahrt = (a, b) => { const k = km(a, b); return k == null ? UNBEKANNT : k < .05 ? 0 : k / KMH * 60 + PARKEN; };
  const min = (uhr) => +uhr.slice(0, 2) * 60 + +uhr.slice(3, 5), uhr = (m0) => { const m = Math.round(m0); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  /* halte: [{ haus, standort, minuten, uhr?, rang }]. Bis acht Halte werden alle Reihenfolgen verglichen, darüber geht es immer zum nächsten. */
  function route(halte, buero, beginn) {
    const start = min(beginn || '09:00');
    const folge = (l) => { let t = start, hier = buero || null, unterwegs = 0, strafe = 0; const aus = l.map((h, i) => {
      const f = i || buero ? fahrt(hier, h.standort) : 0; t += f; unterwegs += f; const an = t; let warten = 0, spaet = 0;
      /* Was im Haus sonst zu tun ist, geht vor dem festen Termin, wenn die Zeit reicht. */
      if (h.uhr) { const fest = min(h.uhr), vorher = h.minuten - h.fest; if (t > fest) { spaet = t - fest; t += h.minuten; } else if (t + vorher <= fest) { warten = fest - t - vorher; t = fest + h.fest; } else t += h.minuten; } else t += h.minuten;
      if (spaet) strafe += 1000 + spaet; if (!h.rang) strafe += i * 5000; hier = h.standort; return Object.assign({}, h, { fahrt: Math.round(f), an: uhr(an % 1440), warten: Math.round(warten), spaet: Math.ceil(spaet) }); });
    const heim = buero && l.length ? fahrt(hier, buero) : 0; return { halte: aus, fahrt: Math.round(unterwegs + heim), heim: Math.round(heim), ende: Math.round(t + heim), wert: t + heim + strafe }; };
    if (!halte.length) return folge([]);
    if (halte.length > 8) { const offen = halte.slice().sort((a, b) => (a.rang ? 1 : 0) - (b.rang ? 1 : 0)), l = []; let hier = buero; while (offen.length) { const i = offen[0].rang === 0 ? 0 : offen.reduce((n, h, k) => (fahrt(hier, h.standort) < fahrt(hier, offen[n].standort) ? k : n), 0); hier = offen[i].standort; l.push(offen.splice(i, 1)[0]); } return folge(l); }
    let beste = null; const tausche = (vorn, rest) => { if (!rest.length) { const f = folge(vorn); if (!beste || f.wert < beste.wert) beste = f; return; } rest.forEach((h, i) => tausche(vorn.concat(h), rest.slice(0, i).concat(rest.slice(i + 1)))); };
    tausche([], halte); return beste;
  }

  /* ---------- Der Plan eines Tages für alle ---------- */
  function plan(S, tag, heute, x) {
    const erster = tag === abTag(heute), alle = aufgaben(S, heute, x), dran = alle.filter((a) => a.tag === tag || (a.geplant && erster && a.tag < tag)), leute = team(S), wo = {}; leute.forEach((p) => { wo[p.id] = einsatz(S, p.id, tag); });
    const mit = (w) => leute.filter((p) => wo[p.id] === w), buero = mit('buero'), aussen = mit('aussen'), da = buero.concat(aussen), hausNr = (id) => Math.max(0, S.haeuser.findIndex((h) => h.id === id)), zahl = (s) => [...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
    const wem = (a) => {
      if (a.wer && finde(da, a.wer)) return a.wer;
      const darf = (l) => l.filter((p) => p.id !== a.nicht && (!a.leitung || leitet(p))), kreis = [a.ort === 'haus' ? aussen : buero, a.ort === 'haus' ? buero : aussen].map(darf).find((l) => l.length); if (!kreis) return null;
      return kreis[(a.haus ? hausNr(a.haus) : zahl(a.key)) % kreis.length].id;
    };
    const je = {}; leute.forEach((p) => { je[p.id] = { person: p, einsatz: wo[p.id], buero: [], haus: [], fest: [] }; }); const offen = [];
    dran.forEach((a) => { if (a.ort === 'alle') { leute.filter((p) => leitet(p) && wo[p.id] !== 'frei').forEach((p) => je[p.id].fest.push(a)); return; } const w = wem(a); if (!w) { offen.push(a); return; } je[w][a.ort === 'haus' && a.haus ? 'haus' : 'buero'].push(a); });
    /* Ist man ohnehin am Haus, geht gleich mit, was dort in den nächsten Tagen ansteht. */
    Object.values(je).forEach((q) => { const hier = new Set(q.haus.map((a) => a.haus)); alle.filter((a) => a.ort === 'haus' && !a.uhr && !a.geplant && a.tag > tag && a.tag <= plus(tag, 3) && hier.has(a.haus)).forEach((a) => q.haus.push(Object.assign({}, a, { mit: true, rang: 3, warum: 'Liegt auf dem Weg' }))); });
    const w = S.wechsel || {};
    Object.values(je).forEach((q) => {
      const halte = [...new Set(q.haus.map((a) => a.haus))].map((id) => { const as = q.haus.filter((a) => a.haus === id), h = finde(S.haeuser, id), f = as.filter((a) => a.uhr).sort((a, b) => (a.uhr < b.uhr ? -1 : 1))[0]; return { haus: id, standort: h.standort || null, plz: h.plz || '', aufgaben: as, minuten: as.reduce((n, a) => n + a.minuten, 0), uhr: f && f.uhr, fest: f ? f.minuten : 0, rang: Math.min(...as.map((a) => a.rang)) }; }).sort((a, b) => a.plz.localeCompare(b.plz));
      q.route = route(halte, w.standort, w.beginn); q.minuten = q.buero.concat(q.haus, q.fest).reduce((n, a) => n + a.minuten, 0) + q.route.fahrt;
    });
    return { tag: tag, je: je, offen: offen, spaeter: alle.filter((a) => a.tag > tag && a.tag <= plus(tag, 7) && a.ort === 'buero') };
  }

  const P = { feiertag: feiertag, arbeitstag: arbeitstag, abTag: abTag, naechste: naechste, team: team, leitet: leitet, wechsel: wechsel, einsatz: einsatz, aufgaben: aufgaben, km: km, fahrt: fahrt, route: route, plan: plan };
  if (typeof module !== 'undefined') module.exports = P; else G.ZuhauseTagesplan = P;
})(typeof window !== 'undefined' ? window : globalThis);
