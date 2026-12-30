#!/usr/bin/env node
/* Prüft den Prototyp zuhause/ ohne Browser: Rechte je Zugang, Rhythmen und
 * die ?v=-Stempel in index.html.
 *
 *   node scripts/zuhause_pruefen.js            prüfen
 *   node scripts/zuhause_pruefen.js --stempeln  vorher die Stempel neu setzen */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const ORT = path.join(__dirname, '..', 'zuhause');
const D = require(path.join(ORT, 'daten.js')), R = require(path.join(ORT, 'rechte.js')), W = require(path.join(ORT, 'weg.js')), U = require(path.join(ORT, 'umlage.js')), P = require(path.join(ORT, 'tagesplan.js'));

const seite = path.join(ORT, 'index.html');
const stempeln = (html) => html.replace(/"(app\.css|daten\.js|rechte\.js|weg\.js|weg-seiten\.js|umlage\.js|umlage-seiten\.js|aushang\.js|tagesplan\.js|tagesplan-seiten\.js|uebernahme\.js|server\.js|app\.js)\?v=[0-9a-f]*"/g, (_, f) =>
  '"' + f + '?v=' + crypto.createHash('sha256').update(fs.readFileSync(path.join(ORT, f))).digest('hex').slice(0, 8) + '"');
if (process.argv.includes('--stempeln')) fs.writeFileSync(seite, stempeln(fs.readFileSync(seite, 'utf8')));
const html = fs.readFileSync(seite, 'utf8');
assert(/address=no/.test(html) && /nointentdetection/.test(html), 'Adresserkennung der Browser muss aus sein');
assert.strictEqual(html, stempeln(html), 'Stempel veraltet: node scripts/zuhause_pruefen.js --stempeln');
assert.strictEqual((html.match(/\?v=[0-9a-f]{8}"/g) || []).length, 13);

const S = D.beispieldaten(), p = (id) => S.personen.find((x) => x.id === id), m = (id) => S.meldungen.find((x) => x.id === id);
const ids = (liste, regel, wer) => liste.filter((x) => regel(S, p(wer), x)).map((x) => x.id);

/* Verweise der Beispieldaten */
Object.keys(S).filter((k) => Array.isArray(S[k])).forEach((k) => assert.strictEqual(new Set(S[k].map((x) => x.id)).size, S[k].length, 'Kennung doppelt in ' + k));
S.wohnungen.forEach((w) => { assert(S.haeuser.some((h) => h.id === w.haus)); assert.strictEqual(p(w.vermieter).rolle, 'vermieter'); });
[...S.meldungen, ...S.protokoll, ...S.dokumente].forEach((x) => { if (x.wohnung) assert.strictEqual(S.wohnungen.find((w) => w.id === x.wohnung).haus, x.haus, x.id); });

/* Umlage: Vorschlag je Kostenart, änderbar, und nichts geht verloren */
{ const v = { rolle: 'vermieter' }, re = (art, text) => ({ art: art, text: text || 'x', datum: '2026-01-01' });
  ['Heizung und Wasser', 'Hausreinigung', 'Versicherung', 'Strom', 'Steuern, Gebühren'].forEach((a) => assert(D.umlegbar(v, re(a)), a));
  ['Reparatur', 'Verwaltung', 'Einrichtung', 'Kauf der Immobilie', 'Sonstiges'].forEach((a) => assert(!D.umlegbar(v, re(a)), a));
  assert(!D.umlegbar(v, re('Steuern, Gebühren', 'Grunderwerbsteuer'))); assert(!D.umlegbar({ umlage: { Strom: false } }, re('Strom'))); assert(D.umlegbar({ umlage: { Sonstiges: true } }, re('Sonstiges'))); }

/* Rollen in der Hausverwaltung */
{ const chefin = p('brandt'), sb = p('albers');
  R.RECHTE.forEach((q) => { assert(R.recht(S, chefin, q[0])); assert(!R.recht(S, sb, q[0]), q[0]); }); assert(!R.recht(S, sb, 'leitung'));
  ['annehmen', 'bearbeiten', 'termin-neu', 'todo-fertig', 'abschliessen', 'rueckfrage'].forEach((a) => assert(R.aktion(S, sb, a), a));
  ['rechnung', 'bezahlt', 'mieter-neu', 'haus-neu', 'handwerker', 'kollege', 'freigabe-weg', 'einladen'].forEach((a) => assert(!R.aktion(S, sb, a) && R.aktion(S, chefin, a), a));
  ['geld', 'kosten', 'uebernahme', 'zugaenge', 'rollen', 'ordner'].forEach((x) => assert(!R.seite(S, sb, [x]), x)); assert(!R.seite(S, sb, ['weg', 'l', 'plan']) && R.seite(S, sb, ['weg', 'l', 'versammlung']) && R.seite(S, sb, ['meldungen']));
  assert(!R.beauftragen(S, sb, { haus: 'l' }, 251) && R.beauftragen(S, sb, { haus: 'l' }, 250) && R.beauftragen(S, sb, { haus: 'l' }, 900, true) && R.beauftragen(S, chefin, { haus: 'l' }, 900)); assert(R.aktion(S, p('seidl'), 'rechnung')); }

/* Eigene Termine des Vermieters und die Rücklage je Wohnung */
{ const t = { id: 'x', eigen: 'seidl', fuer: 'eigen', haus: 'l' }, g = Object.assign({}, t, { fuer: 'verwaltung' });
  assert(R.termin(S, p('seidl'), t) && !R.termin(S, p('brandt'), t) && R.termin(S, p('brandt'), g)); ['falk', 'hartmann', 'huber', 'adler'].forEach((w) => assert(!R.termin(S, p(w), t) && !R.termin(S, p(w), g), w));
  const rl = W.ruecklageJe(S, 'l'), s = (l) => l.reduce((a, b) => a + b, 0); assert.strictEqual(s(rl.anteile), rl.stand);
  rl.zeilen.forEach((z) => { assert.strictEqual(s(z.je), z.betrag); assert.strictEqual(s(z.anteile), z.stand); }); rl.einheiten.forEach((w, i) => assert.strictEqual(rl.zeilen[0].anteile[i] + s(rl.zeilen.map((z) => z.je[i])), rl.anteile[i]));
  S.plaene.forEach((pl) => W.planTeile(S, pl).forEach((q) => assert.strictEqual(s(q.je), q.betrag, q.art))); }

/* Tagesplan */
{ ['2026-04-03', '2026-04-06', '2026-05-14', '2026-05-25', '2026-06-04', '2027-03-26', '2027-03-29', '2028-04-17', '2025-04-21', '2027-01-01', '2027-01-06'].forEach((t) => assert(P.feiertag(t), t)); ['2026-04-07', '2026-12-31', '2027-01-04'].forEach((t) => assert(P.arbeitstag(t), t)); assert(!P.arbeitstag('2027-01-02')); assert.deepStrictEqual(P.naechste('2026-12-31', 3), ['2026-12-31', '2027-01-04', '2027-01-05']);
  /* Der Wechsel: jeden Werktag genau einer im Büro, einer unterwegs, auch übers Wochenende. */
  const T = { personen: S.personen, wechsel: S.wechsel, tage: {} }, tage = P.naechste('2027-02-01', 12); tage.forEach((t, i) => { assert.deepStrictEqual(['brandt', 'richter'].map((w) => P.einsatz(T, w, t)).sort(), ['aussen', 'buero'], t); if (i) assert.notStrictEqual(P.einsatz(T, 'brandt', t), P.einsatz(T, 'brandt', tage[i - 1]), t); assert.strictEqual(P.einsatz(T, 'albers', t), 'buero'); });
  assert.strictEqual(P.einsatz(T, 'brandt', '2027-02-06'), 'frei'); T.tage['brandt|2027-02-06'] = 'buero'; assert.strictEqual(P.einsatz(T, 'brandt', '2027-02-06'), 'buero');
  /* Route: kürzeste Reihenfolge wie beim Ausprobieren von Hand, Notfall zuerst, fester Termin pünktlich. */
  const o = (lat, lon) => ({ lat: lat, lon: lon }), b = o(48.14, 11.58), h = (haus, lat, lon, m) => Object.assign({ haus: haus, standort: o(lat, lon), minuten: 20, rang: 2 }, m), folge = (r) => r.halte.map((q) => q.haus).join('');
  const vier = [h('C', 48.20, 11.58), h('A', 48.15, 11.62), h('D', 48.17, 11.54), h('B', 48.18, 11.62)]; assert(['ABCD', 'DCBA'].includes(folge(P.route(vier, b)))); assert.strictEqual(folge(P.route(vier.map((q) => (q.haus === 'D' ? Object.assign({}, q, { rang: 0 }) : q)), b))[0], 'D');
  const mitTermin = P.route(vier.map((q) => (q.haus === 'B' ? Object.assign({}, q, { uhr: '16:00', fest: 20 }) : q)), b); assert(mitTermin.halte[3].haus === 'B' && !mitTermin.halte[3].spaet && mitTermin.ende >= 16 * 60 + 20); assert.strictEqual(P.route([h('A', 48.2, 11.58, { uhr: '08:00', fest: 20 })], b).halte[0].spaet > 60, true);
  assert.strictEqual(P.route(Array.from({ length: 10 }, (_, i) => h(String(i), 48.15 + i / 100, 11.58)), b).halte.length, 10); assert.strictEqual(P.route([], b).fahrt, 0); assert.strictEqual(P.route([{ haus: 'X', standort: null, minuten: 10, rang: 2 }], b).halte.length, 1);
  /* Jede Aufgabe liegt bei genau einer Person, auch wenn niemand unterwegs ist. Die Jahresabrechnung prüft nie, wer sie eingereicht hat. */
  const X = JSON.parse(JSON.stringify(S)), heute = D.tag(0), x = { dran: (m) => m.status === 'beantragt' }, tag = P.abTag(heute), schluessel = (pl) => [].concat(...Object.values(pl.je).map((q) => q.buero.concat(q.haus).filter((a) => !a.mit).map((a) => a.key)), pl.offen.map((a) => a.key));
  X.abrechnungen.push({ id: 'abx', haus: 'l', jahr: '2000', status: 'pruefung', erstellt: { wer: 'brandt' } }); X.todos.push({ id: 'tx', haus: 'l', abrechnung: 'abx', text: 'Jahresabrechnung prüfen', rhythmus: null, faellig: heute });
  [{}, { ['brandt|' + tag]: 'buero', ['richter|' + tag]: 'buero' }, { ['brandt|' + tag]: 'aussen', ['richter|' + tag]: 'aussen', ['albers|' + tag]: 'frei' }].forEach((t) => { X.tage = t; const pl = P.plan(X, tag, heute, x), k = schluessel(pl), soll = P.aufgaben(X, heute, x).filter((a) => a.tag === tag && a.ort !== 'alle').map((a) => a.key); assert.deepStrictEqual(k.slice().sort(), soll.sort()); assert(!pl.offen.length); assert(pl.je.richter.buero.some((a) => a.key === 't:tx')); assert(k.includes('v:m8') && k.includes('m:m8')); });
  X.tage = {}; P.team(X).forEach((q) => { X.tage[q.id + '|' + tag] = 'frei'; }); assert(P.plan(X, tag, heute, x).offen.length);
  /* Von Hand verschoben gilt, bis sich die Sache selbst ändert. */
  X.tage = {}; const morgen = P.naechste(heute, 2)[1]; X.planung = { 'm:m2': { stand: 'beantragt', tag: morgen, wer: 'richter', ort: 'haus', minuten: 25 } }; assert(!schluessel(P.plan(X, tag, heute, x)).includes('m:m2')); assert(P.plan(X, morgen, heute, x).je.richter.haus.some((a) => a.key === 'm:m2' && a.minuten === 25)); X.planung['m:m2'].stand = 'alt'; assert(schluessel(P.plan(X, tag, heute, x)).includes('m:m2'));
  assert(!P.aufgaben(S, heute, x).some((a) => ['t:t1', 't:t2', 't:t3'].includes(a.key)), 'Arbeit des Hausmeisters bleibt bei ihm');
  assert(!R.protokoll(S, p('hartmann'), { haus: 'l', intern: true }) && R.protokoll(S, p('brandt'), { haus: 'l', intern: true })); ['wechsel', 'tag-aendern'].forEach((a) => assert(!R.aktion(S, p('albers'), a) && R.aktion(S, p('brandt'), a))); assert(R.aktion(S, p('albers'), 'einplanen'));
  assert(/waypoints=/.test(D.routeDurch(S.haeuser)) && !/waypoints/.test(D.routeDurch([S.haeuser[0]])) && D.routeDurch([]) === ''); }

/* Mieter: nur Eigenes und das Haus */
assert.deepStrictEqual(ids(S.meldungen, R.meldung, 'hartmann'), ['m2', 'm3', 'm6']);
assert.deepStrictEqual(ids(S.meldungen, R.meldung, 'berger'), ['m3', 'm6'], 'Auftrag des Vermieters bleibt dem Mieter verborgen');
assert.deepStrictEqual(ids(S.dokumente, R.dokument, 'hartmann'), ['d1', 'd2', 'd10', 'd11', 'd12', 'd13', 'd3', 'd4', 'd14', 'd15', 'd25']);
assert(!ids(S.protokoll, R.protokoll, 'berger').includes('p3'));
assert(!R.haus(S, p('hartmann'), 'a'));
S.meldungen.forEach((x) => assert(!R.kosten(S, p('hartmann'), x), 'Mieter sehen nie Kosten'));
assert(!R.melder(S, p('wirth'), m('m3')) && R.melder(S, p('hartmann'), m('m3')));
assert.deepStrictEqual(S.personen.filter((x) => R.person(S, p('hartmann'), x)).map((x) => x.id), ['hartmann']);

/* Nachmieter: nichts vom Vorgänger */
p('hartmann').wohnung = null;
S.personen.push({ id: 'neu', name: 'Neu', rolle: 'mieter', wohnung: 'l3' });
assert.deepStrictEqual(ids(S.dokumente, R.dokument, 'neu'), ['d14', 'd15', 'd25']);
assert.deepStrictEqual(ids(S.meldungen, R.meldung, 'neu'), ['m3', 'm6']);
S.personen.pop(); p('hartmann').wohnung = 'l3';

/* Vermieter: eigene Wohnungen und das Haus, nicht die des anderen */
assert.deepStrictEqual(ids(S.wohnungen, (s, i, w) => R.meine(s, i, w.id), 'seidl'), ['l3', 'l6', 'a2', 'lg1', 'lg3']);
/* Wer nur eine Garage gemietet hat, sieht sie, aber nichts vom Haus. */
assert(R.meine(S, p('reuter'), 'lg2') && !R.haus(S, p('reuter'), 'l') && !R.meine(S, p('reuter'), 'lg1') && R.meine(S, p('hartmann'), 'lg1') && R.haus(S, p('hartmann'), 'l'));
assert(!S.protokoll.some((x) => R.protokoll(S, p('reuter'), x)) && !S.meldungen.some((x) => R.meldung(S, p('reuter'), x)) && !S.termine.some((x) => R.termin(S, p('reuter'), x)));
assert(!ids(S.meldungen, R.meldung, 'seidl').includes('m5') && !ids(S.dokumente, R.dokument, 'seidl').includes('d8'));
assert(!ids(S.meldungen, R.meldung, 'falk').includes('m1') && !R.freigeben(S, p('falk'), m('m1')));
assert(R.freigeben(S, p('seidl'), m('m1')) && !R.freigeben(S, p('brandt'), m('m1')));
assert(!R.kosten(S, p('seidl'), m('m3')) && R.kosten(S, p('seidl'), m('m1')));
assert(!R.person(S, p('seidl'), p('winter')) && R.person(S, p('seidl'), p('berger')));

/* Frühere Mieter: Verwaltung und der Vermieter der Wohnung, nie der Nachmieter */
{ const f = S.wohnungen.find((w) => w.id === 'l3').frueher[0], alte = S.dokumente.filter((d) => d.mieter === f.mieter);
  assert(alte.length > 3 && R.person(S, p('seidl'), p(f.mieter)) && !R.person(S, p('falk'), p(f.mieter)) && !R.person(S, p('hartmann'), p(f.mieter)));
  alte.forEach((d) => { assert(R.dokument(S, p('seidl'), d) && R.dokument(S, p('brandt'), d)); S.personen.filter((x) => x.rolle === 'mieter' && x.id !== f.mieter).forEach((x) => assert(!R.dokument(S, x, d), x.id)); }); }

/* Ordner mit Bewerbungen: nur der eine Vermieter und die Verwaltung */
S.personen.forEach((x) => { const darf = ['brandt', 'richter', 'seidl'].includes(x.id); assert.strictEqual(!!R.ordner(S, x, S.ordner[0]), darf, x.id); S.dokumente.filter((d) => d.ordner).forEach((d) => assert.strictEqual(!!R.dokument(S, x, d), darf, x.id + d.id)); });
S.dokumente.filter((d) => d.bewerber).forEach((d) => assert(S.ordner.find((o) => o.id === d.ordner).bewerber.some((b) => b.id === d.bewerber)));
assert(!R.dokument(S, p('seidl'), { id: 'x', haus: 'l', ordner: 'weg' }));

/* Angebot an einer Meldung: Vermieter der Wohnung und Verwaltung, nie der Mieter */
assert(ids(S.dokumente, R.dokument, 'seidl').includes('d9') && !ids(S.dokumente, R.dokument, 'falk').includes('d9'));
assert(!ids(S.dokumente, R.dokument, 'peters').includes('d9'), 'Angebote nennen Kosten');
assert(ids(S.dokumente, R.dokument, 'seidl').includes('d21') && !ids(S.dokumente, R.dokument, 'peters').includes('d21'), 'Protokoll der Firma');
assert(R.anhaengen(S, p('brandt'), m('m3')) && R.anhaengen(S, p('hartmann'), m('m3')) && R.anhaengen(S, p('seidl'), m('m1')));
assert(!R.anhaengen(S, p('wirth'), m('m3')) && !R.anhaengen(S, p('falk'), m('m1')) && !R.anhaengen(S, p('seidl'), m('m3')));
const hausUnterlage = { haus: 'l', wohnung: null, meldung: 'm3', von: 'brandt' };
assert(R.dokument(S, p('brandt'), hausUnterlage) && !R.dokument(S, p('hartmann'), hausUnterlage) && !R.dokument(S, p('seidl'), hausUnterlage));

/* Dokumente fürs ganze Haus: alle im Haus, außer sie sind nur für Vermieter. */
assert(ids(S.dokumente, R.dokument, 'seidl').includes('d17') && !ids(S.dokumente, R.dokument, 'peters').includes('d17') && ids(S.dokumente, R.dokument, 'peters').includes('d16'));
assert(!ids(S.dokumente, R.dokument, 'hartmann').includes('d19'), 'Angebote fürs Haus');
assert(!ids(S.dokumente, R.dokument, 'winter').includes('d14'), 'fremdes Haus');

/* Hausmeister: seine Häuser, seine Aufträge, seine To-dos - keine Personen, Kosten, Verträge. */
{
  const h = p('huber');
  assert.deepStrictEqual(ids(S.meldungen, R.meldung, 'huber'), ['m6']);
  assert.deepStrictEqual(S.todos.filter((t) => R.todo(S, h, t)).map((t) => t.id), ['t1', 't2', 't3', 't5']);
  assert(R.haus(S, h, 'l') && !R.haus(S, h, 'k'));
  assert.deepStrictEqual(ids(S.personen, R.person, 'huber'), ['huber']);
  assert(S.dokumente.filter((d) => R.dokument(S, h, d)).every((d) => R.hausDokument(d) && d.fuer === 'alle'));
  assert(S.meldungen.every((x) => !R.kosten(S, h, x) && !R.anhaengen(S, h, x) && !R.freigeben(S, h, x)));
  assert(S.protokoll.filter((x) => R.protokoll(S, h, x)).every((x) => !x.wohnung) && R.protokoll(S, h, { haus: 'l', wohnung: 'l3', wer: 'huber' }));
  assert(S.termine.filter((t) => R.termin(S, h, t)).every((t) => t.fuer !== 'vermieter' && t.haus !== 'k'));
  const auftrag = { haus: 'l', wohnung: 'l3', auftragnehmer: 'huber', status: 'beauftragt' };
  assert(R.telefon(S, h, auftrag) && !R.telefon(S, h, Object.assign({}, auftrag, { status: 'abgeschlossen' })));
  assert(!R.telefon(S, h, Object.assign({}, auftrag, { auftragnehmer: null })) && !R.telefon(S, h, m('m6')));
  assert(!R.todo(S, p('seidl'), S.todos[0]) && !R.todo(S, p('hartmann'), S.todos[0]));
}

/* Den Verwaltervertrag jedes Hauses sehen nur die Vermieter dort und die Verwaltung, selbst wenn er falsch markiert ist. */
S.haeuser.forEach((h) => {
  const d = S.dokumente.find((x) => x.haus === h.id && x.art === 'Verwaltervertrag'), offen = Object.assign({}, d, { fuer: 'alle' });
  assert(d && R.dokument(S, p('brandt'), d));
  S.personen.forEach((x) => { if (['mieter', 'hausmeister', 'handwerker'].includes(x.rolle)) assert(!R.dokument(S, x, d) && !R.dokument(S, x, offen), x.id); if (x.rolle === 'vermieter') assert.strictEqual(R.dokument(S, x, d), R.haus(S, x, h.id)); });
});

/* Lückenloser Verlauf: jeder Schritt bis zum heutigen Status steht drin, in der richtigen Reihenfolge. */
D.beispieldaten().meldungen.forEach((x) => {
  const t = x.verlauf.map((v) => v.text), hat = (a) => t.some((y) => y.startsWith(a));
  assert(hat(x.art === 'auftrag' ? 'Auftrag erteilt' : x.notfall ? 'Als Notfall gemeldet' : 'Gemeldet'), x.id);
  if (x.status !== 'beantragt') assert(hat('Gesehen und in Bearbeitung'), x.id);
  if (x.status === 'freigabe') assert(hat('Freigabe beim Vermieter angefragt'), x.id);
  if (['beauftragt', 'abgeschlossen'].includes(x.status)) assert(hat('Beauftragt: '), x.id);
  if (x.status === 'abgeschlossen') assert(hat('Geschlossen'), x.id);
  x.verlauf.forEach((v, i) => assert(v.wer && v.zeit && (!i || x.verlauf[i - 1].zeit <= v.zeit), x.id));
});

/* Der Schornsteinfeger sieht genau seinen Termin, sonst nichts vom Haus. */
const kommende = S.termine.filter((t) => t.start.slice(0, 10) >= D.tag(0));
assert.deepStrictEqual(ids(kommende, R.termin, 'weiss'), ['e4']);
assert(!ids(S.meldungen, R.meldung, 'weiss').length && !S.haeuser.some((h) => R.haus(S, p('weiss'), h.id)));

/* Handwerker: nur eigene Aufträge, und erst wenn sie beauftragt sind (m1 wartet noch auf Freigabe). */
{
  const a = p('adler'), k = p('klein'), frei = Object.assign({}, m('m1'), { status: 'beauftragt' });
  assert.deepStrictEqual(ids(S.meldungen, R.meldung, 'adler'), ['m3', 'm7']);
  assert.deepStrictEqual(ids(S.meldungen, R.meldung, 'klein'), []);
  assert(R.meldung(S, k, frei) && R.telefon(S, k, frei) && !R.kosten(S, k, frei) && !R.telefon(S, a, m('m3')));
  assert(!S.haeuser.some((h) => R.haus(S, a, h.id)) && !S.todos.some((t) => R.todo(S, a, t)) && !S.termine.some((t) => R.termin(S, a, t)));
  assert(!S.dokumente.some((d) => R.dokument(S, a, d)) && !S.protokoll.some((x) => R.protokoll(S, a, x)));
}

/* Verwaltung: alles */
assert.strictEqual(ids(S.meldungen, R.meldung, 'brandt').length, S.meldungen.length);
assert.strictEqual(ids(S.dokumente, R.dokument, 'brandt').length, S.dokumente.length);

/* Jede Leistung ist erklärt, sonst müsste jemand etwas abhaken, das er nicht kennt. Kein Muster greift doppelt. */
{ const texte = D.LEISTUNGEN.map((l) => (D.ERKLAERT.find((e) => e[0].test(l.name)) || [])[1]);
  D.LEISTUNGEN.forEach((l, i) => assert(texte[i], 'ohne Erklärung: ' + l.name));
  assert.strictEqual(new Set(texte).size, texte.length, 'zwei Leistungen mit derselben Erklärung');
  [...S.todos, ...S.termine.filter((t) => !t.eigen)].forEach((x) => assert(D.ERKLAERT.some((e) => e[0].test(x.text && !x.titel ? x.text : x.titel)), x.id)); }

/* Navigation: nur mit vollständiger Adresse, sonst landet jemand in der gleichnamigen Straße einer anderen Stadt. */
assert(D.route({ strasse: 'Lindenhof', nr: '4', plz: '80331', ort: 'München' }).endsWith('destination=' + encodeURIComponent('Lindenhof 4, 80331 München, Deutschland')));
assert.strictEqual(D.route({ strasse: 'Lindenhof', nr: '4', ort: 'München' }), '');
assert(S.haeuser.every((h) => D.route(h)));
{ const plz = JSON.parse(fs.readFileSync(path.join(ORT, 'plz.json'), 'utf8')); assert(Object.keys(plz).length > 8000 && plz['80331'] === 'München' && S.haeuser.every((h) => plz[h.plz].split('|').includes(h.ort))); }

/* Freigabegrenze */
assert.strictEqual(R.naechsterStatus(S, m('m2'), 251, false), 'freigabe');
assert.strictEqual(R.naechsterStatus(S, m('m2'), 250, false), 'beauftragt');
assert.strictEqual(R.naechsterStatus(S, m('m2'), 900, true), 'beauftragt');
/* Je Haus einstellbar, die anderen Häuser behalten den Standard; 0 heißt: immer fragen. */
const hausG = S.haeuser.find((h) => h.id === m('m2').haus), andereG = S.haeuser.find((h) => h !== hausG);
hausG.grenze = 500;
assert.strictEqual(R.naechsterStatus(S, m('m2'), 500, false), 'beauftragt');
assert.strictEqual(R.naechsterStatus(S, m('m2'), 501, false), 'freigabe');
assert.strictEqual(R.grenze(S, andereG.id), 250);
hausG.grenze = 0;
assert.strictEqual(R.naechsterStatus(S, m('m2'), 1, false), 'freigabe');
delete hausG.grenze;
assert.strictEqual(R.naechsterStatus(S, m('m4'), 900, false), 'beauftragt');
assert.strictEqual(R.naechsterStatus(S, m('m3'), 900, false), 'beauftragt');

/* Rhythmen: 2026-12-25 ist ein Freitag */
const w = (t) => ({ art: 'woche', tage: t }), q = (a, s) => ({ art: 'monat', alle: a, seit: s });
assert.strictEqual(D.naechster(w([1, 5]), '2026-12-25'), '2026-12-28');
assert.strictEqual(D.naechster(w([5]), '2026-12-25'), '2027-01-01');
assert.strictEqual(D.naechster(w([7]), '2026-12-25'), '2026-12-27');
assert.strictEqual(D.naechster(q(3, '2026-11-30'), '2026-11-30'), '2027-02-28');
assert.strictEqual(D.naechster(q(3, '2026-11-30'), '2027-02-28'), '2027-05-30');
assert.strictEqual(D.naechster(q(1, '2026-01-31'), '2026-12-25'), '2026-12-31');
assert.strictEqual(D.naechster(null, '2026-12-25'), null);

/* Termine: Eigentümerversammlung nur für Vermieter im Haus */
/* Der Termin mit einer Firma in der Wohnung geht nur deren Mieter und Vermieter etwas an. */
{ const t = { haus: 'l', wohnung: 'l3', fuer: 'alle' }; assert(R.termin(S, p('seidl'), t) && R.termin(S, p('brandt'), t) && !R.termin(S, p('wirth'), t) && !R.termin(S, p('falk'), t)); }
assert.deepStrictEqual(ids(kommende, R.termin, 'hartmann'), ['e2', 'e4']);
assert.deepStrictEqual(ids(kommende, R.termin, 'seidl'), ['e40', 'e1', 'e3']);
/* Ein bestätigter Besuch steht beim Vermieter der Wohnung im Protokoll, nicht bei anderen und nicht beim Mieter. */
assert(ids(S.protokoll, R.protokoll, 'seidl').includes('p7') && !ids(S.protokoll, R.protokoll, 'peters').includes('p7'));
{ const x = { haus: 'l', wohnungen: ['l1'], wer: 'brandt' }; assert(!R.protokoll(S, p('seidl'), x) && R.protokoll(S, p('brandt'), x)); }
assert.deepStrictEqual(ids(kommende, R.termin, 'winter'), []);

/* ---------- Leistungen: Festlegen -> To-do -> Termin -> nächstes Jahr ---------- */
{
  const L = { treppe: 'w2', dampf: '3', muell: 'd3', streu: 'ja', schorn: '12', ablesung: '0', rauch: '0' };
  const X = { haeuser: [{ id: 'n' }], termine: [], todos: [{ id: 'alt', haus: 'n', text: 'Treppenhaus reinigen' }, { id: 'eigen', haus: 'n', text: 'Keller' }] };
  let nr = 0; const nid = (p) => p + nr++, todo = (k) => X.todos.find((t) => t.leistung === k);
  D.leistungenFestlegen(X, 'n', L, '2026-12-25', nid);
  assert.strictEqual(X.todos.length, 6);
  assert.strictEqual(todo('treppe').id, 'alt');
  assert.strictEqual(todo('treppe').faellig, '2026-12-28');
  assert.strictEqual(todo('muell').faellig, '2026-12-30');
  assert.strictEqual(todo('streu').faellig, '2026-12-28');
  assert.strictEqual(D.naechster(todo('streu').rhythmus, '2026-12-28'), '2027-10-01');
  assert.strictEqual(todo('schorn').text, 'Schornsteinfeger organisieren');
  D.terminVereinbart(X, { id: 'e', haus: 'n', titel: 'Schornsteinfeger', start: '2027-02-15T08:00' });
  assert.strictEqual(todo('schorn').faellig, '2028-01-04');
  D.leistungenFestlegen(X, 'n', Object.assign({}, L, { dampf: '0' }), '2027-01-02', nid);
  assert.strictEqual(todo('schorn').faellig, '2028-01-04');
  assert.strictEqual(todo('dampf'), undefined);
  D.leistungenFestlegen(X, 'n', Object.assign({}, L, { schorn: '6' }), '2027-01-02', nid);
  assert.strictEqual(todo('schorn').faellig, '2027-07-04');
  D.terminAbsagen(X, 'e', '2027-01-10');
  assert.strictEqual(todo('schorn').faellig, '2027-01-10');
  assert.strictEqual(X.termine.length, 0);
  /* Jede Leistung eines Beispielhauses hat genau ein To-do. */
  S.haeuser.forEach((h) => D.LEISTUNGEN.forEach((l) => assert.strictEqual(S.todos.filter((t) => t.haus === h.id && t.leistung === l.k).length, (h.leistungen[l.k] || '0') === '0' ? 0 : 1, h.id + ' ' + l.k)));
}
const termin = (start) => ({ id: 'x', titel: 'Versammlung; Haus 4, EG', start: start, minuten: 120, text: 'Zeile 1\nZeile 2 ' + 'lang '.repeat(30) });
const winter = D.ics(termin('2027-01-18T18:30'), 'Saal'), sommer = D.ics(termin('2027-07-18T23:00'), 'Saal');
assert(winter.includes('DTSTART:20270118T173000Z\r\nDTEND:20270118T193000Z') && sommer.includes('DTSTART:20270718T210000Z\r\nDTEND:20270718T230000Z'), 'Berliner Zeit');
assert(winter.includes('SUMMARY:Versammlung\\; Haus 4\\, EG') && winter.includes('Zeile 1\\nZeile 2') && winter.split('\r\n').every((z) => Buffer.byteLength(z) <= 75));
assert(D.kalenderLinks(termin('2027-01-18T18:30'), 'Saal').google.includes('dates=20270118T173000Z/20270118T193000Z'));

/* Nichts von fremden Servern */
['index.html', 'app.css', 'app.js'].forEach((f) => { const t = fs.readFileSync(path.join(ORT, f), 'utf8').replace(/http:\/\/www\.w3\.org/g, ''); assert(!/https?:\/\//.test(t), f + ' verweist nach außen'); });

/* To-do organisieren: frühere Besuche liegen vor, ein neuer Termin schiebt die Frist und löscht den gewünschten Zeitraum. */
{
  const X = D.beispieldaten(), t = X.todos.find((x) => x.id === 't7');
  assert(X.termine.filter((x) => x.haus === 'k' && x.titel === 'Schornsteinfeger' && x.handwerker).length >= 2);
  t.zeitraum = { von: D.tag(3), bis: D.tag(9) };
  D.terminVereinbart(X, { id: 'neu', haus: 'k', titel: 'Schornsteinfeger', start: D.tag(5) + 'T08:00', minuten: 60 });
  assert(t.faellig > D.tag(200) && !t.zeitraum);
}
/* Rechnungen: Vermieter die für eigene Wohnungen und die der Gemeinschaft in ihren Häusern; Mieter und Handwerker keine. */
{ const seidl = ids(S.rechnungen, R.rechnung, 'seidl'), hat = (x) => seidl.includes(x);
  assert(['r1', 'r5', 'r6', 'r7', 'r8', 'r34', 'r39', 'r2', 'r3', 'r23'].filter((x) => S.rechnungen.some((r) => r.id === x)).every(hat) && !hat('r4'), 'Kastanienhof gehört nicht zu seinen Häusern');
  assert(!ids(S.rechnungen, R.rechnung, 'falk').some((x) => ['r1', 'r5', 'r6'].includes(x)) && ids(S.rechnungen, R.rechnung, 'falk').includes('r4'));
  assert(!R.rechnung(S, p('seidl'), { haus: 'l', zahlt: 'versicherung' }));
  ['hartmann', 'huber', 'klein', 'reuter'].forEach((w) => assert(!ids(S.rechnungen, R.rechnung, w).length, w)); }
/* Eigene Kosten des Vermieters gehören nie zur Gemeinschaft, werden also auch nicht verteilt. */
assert(S.rechnungen.filter((x) => x.eigen).every((x) => !R.gemeinschaft(x)) && !R.gemeinschaft({ haus: 'l', eigen: 'seidl' }));
/* Miteigentumsanteile: je Haus 1000, und die Teile einer Rechnung ergeben auf den Cent den ganzen Betrag. */
S.haeuser.forEach((h) => assert.strictEqual(S.wohnungen.filter((w) => w.haus === h.id).reduce((n, w) => n + (w.mea || 0), 0), 1000, h.id));
{ const W = (v, mea, qm, art) => ({ id: v + mea, haus: 'x', vermieter: v, mea: mea, qm: qm, art: art }), X = { haeuser: [{ id: 'x' }], rechnungen: [], wohnungen: [W('a', 333, 50), W('b', 333, 70), W('c', 334, 81)] }, cent = (v) => Math.round(v.zeilen.reduce((n, z) => n + z.betrag, 0) * 100);
  ['mea', 'flaeche', 'einheit'].forEach((k) => [100, 0.01, 99.99, 1480, 361.76].forEach((b) => { const r = { haus: 'x', betrag: b, datum: '2026-03-01', text: 'x', schluessel: k }; assert.strictEqual(cent(D.jeWohnung(X, r)), Math.round(b * 100)); assert.strictEqual(cent(D.verteilung(X, r)), Math.round(b * 100)); }));
  const Y = { haeuser: [{ id: 'x' }], rechnungen: [], wohnungen: [W('a', 50, 60)] };
  assert.strictEqual(D.verteilung(Y, { haus: 'x', betrag: 1480, datum: '2026-03-01', text: 'Versicherung' }).zeilen[0].betrag, 74);
  /* Heizkosten: erst vorläufig nach Wohnfläche, nach der Abrechnung zählen nur noch deren Beträge, nicht beides. */
  const gas = { haus: 'x', betrag: 201, datum: '2026-05-01', text: 'Stadtwerke, Gas' };
  X.rechnungen = [gas]; assert(D.artVon(gas) === D.HEIZUNG && D.jeWohnung(X, gas).vorlaeufig && D.jeWohnung(X, gas).zeilen[0].betrag === 50);
  const ab = { haus: 'x', heizkosten: '2026', betrag: 201, datum: '2027-02-01', text: 'Heizkostenabrechnung 2026', einzeln: { a333: 20, b333: 80, c334: 101 } };
  X.rechnungen.push(ab); assert(D.jeWohnung(X, gas).enthalten && !D.jeWohnung(X, gas).zeilen.length); assert.deepStrictEqual(D.verteilung(X, ab).zeilen.map((z) => z.betrag), [101, 80, 20]); assert.strictEqual(D.jahrVon(ab), '2026');
  X.haeuser[0].schluessel = { Reparatur: 'einheit' }; assert.strictEqual(D.schluesselVon(X, { haus: 'x', text: 'Dach', datum: '2026-01-01' }), 'einheit'); }
/* Beispiel: Die Heizkostenabrechnung ergibt genau die Rechnungen des Jahres. */
{ const h = S.rechnungen.find((r) => r.heizkosten), teile = S.rechnungen.filter((r) => !r.ausRuecklage && D.jeWohnung(S, Object.assign({ einzeln: {} }, r)).enthalten && R.gemeinschaft(r)); assert.strictEqual(Math.round(teile.reduce((n, r) => n + r.betrag, 0) * 100), Math.round(h.betrag * 100)); assert.strictEqual(teile.length, 3); }
/* Selbst Eingetragenes sieht nur der Vermieter, auch die Hausverwaltung nicht. */
assert(S.rechnungen.some((x) => x.eigen) && S.rechnungen.filter((x) => x.eigen).every((x) => S.personen.every((w) => R.rechnung(S, w, x) === (w.id === x.eigen))));
/* PDF: Die Verweistabelle muss auf den Anfang jedes Objekts zeigen, Umlaute und Klammern müssen stimmen. */
{ const roh = Buffer.from(D.pdf('Prüfung', [{ t: 'Straße (Grün) č €', x: 50, y: 700, g: 11 }, { linie: [50, 600, 200] }])).toString('latin1');
  [...roh.matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => assert(roh.slice(+m[1]).startsWith((i + 1) + ' 0 obj')));
  assert(roh.includes('Stra\u00dfe \\(Gr\u00fcn\\) c \u0080') && roh.startsWith('%PDF-')); }
/* Arbeiten außerhalb der Wohnungen sind für Mieter und Vermieter kein Termin. */
['hartmann', 'seidl'].forEach((w) => assert(!R.termin(S, p(w), { haus: 'l', fuer: 'info' })));
['brandt', 'huber'].forEach((w) => assert(R.termin(S, p(w), { haus: 'l', fuer: 'info' })));
/* Freigabe nur, wenn der Vermieter zahlt. Was Mieter oder Versicherung zahlen, steht nicht bei seinen Rechnungen. */
{ const x = { art: 'schaden', wohnung: 'l3' };
  assert.strictEqual(R.naechsterStatus(S, x, 900), 'freigabe'); assert.strictEqual(R.naechsterStatus(S, x, 900, true), 'beauftragt');
  ['mieter', 'versicherung', 'gemeinschaft'].forEach((z) => { assert.strictEqual(R.naechsterStatus(S, x, 900, false, z), 'beauftragt'); assert(!R.rechnung(S, p('seidl'), { wohnung: 'l3', zahlt: z })); });
  assert(R.rechnung(S, p('seidl'), { wohnung: 'l3', zahlt: 'vermieter' })); }
/* Wartungen: Der letzte Termin bestimmt den nächsten, ohne Angabe bleiben zwei Wochen, die übrigen Leistungen bleiben unberührt. */
{ const X = { haeuser: [{ id: 'n', leistungen: { treppe: 'w1' } }], termine: [], todos: [{ id: 'q', haus: 'n', leistung: 'treppe', text: 'Treppenhaus reinigen', faellig: '2026-12-28' }] }; let n = 0; const nid = (x) => x + (n += 1);
  D.leistungenFestlegen(X, 'n', { duplex: '12', loescher: '24' }, '2026-12-25', nid, { duplex: '2026-06-01' });
  const f = (k) => (X.todos.find((t) => t.leistung === k) || {}).faellig;
  assert.strictEqual(f('duplex'), '2027-04-20'); assert.strictEqual(f('loescher'), '2027-01-08'); assert.strictEqual(f('treppe'), '2026-12-28'); assert.strictEqual(X.todos.length, 3);
  D.leistungenFestlegen(X, 'n', { duplex: '0' }, '2026-12-25', nid); assert(!f('duplex') && f('loescher') && f('treppe')); }
/* ---------- WEG ---------- */
{ const vj = String(new Date().getFullYear() - 1), a = W.rechne(S, 'l', vj), k = W.kontrollen(S, 'l', vj, a);
  assert.deepStrictEqual(k.filter((x) => !x.ok), []); assert(a.einzeln.length === 8 && a.gruppen.length >= 7);
  /* Der Kontoauszug der Vorführung entsteht getrennt aus den Buchungen und muss zur Rechnung passen. */
  const ka = S.dokumente.find((d) => d.id === 'ka1').auszug.map((x) => +x[1].replace(/^.*zusammen /, '').replace(/[^\d,]/g, '').replace(',', '.'));
  const hand = { giroAnfang: ka[0], giroEnde: ka[1], rlAnfang: ka[2], rlEnde: ka[3], eingaenge: ka[4], ausgaben: ka[5], anzahl: a.rechnungen.length };
  assert(W.vergleiche(a, hand).every((x) => x.ok), JSON.stringify(W.vergleiche(a, hand))); assert(W.vergleiche(a, Object.assign({}, hand, { giroEnde: hand.giroEnde + .01 })).filter((x) => !x.ok).length === 1);
  /* Jeder erdachte Fehler muss auffallen. */
  S.plaene.forEach((pl) => { const ru = W.rundung(S, pl); assert(ru.ok && ru.jahr - ru.summe === ru.plan, 'Rundung im Plan ' + pl.jahr); });
  { const ru = W.rundung(S, S.plaene.find((pl) => pl.haus === 'l' && pl.jahr === String(+vj + 1))); assert.deepStrictEqual([ru.plan, ru.kosten, ru.ruecklage], [2465000, 28, 0]); }
  const kopie = () => JSON.parse(JSON.stringify(S)), schlecht = (tu, wort) => { const X = kopie(); tu(X); const b = W.rechne(X, 'l', vj), f = W.kontrollen(X, 'l', vj, b).filter((x) => !x.ok).map((x) => x.text + x.warum).join('|'); assert(f.includes(wort), wort + ': ' + f); };
  schlecht((X) => { X.wohnungen.find((w) => w.id === 'l1').mea = 114; }, 'Miteigentumsanteile'); schlecht((X) => { X.rechnungen = X.rechnungen.filter((r) => !r.heizkosten); }, 'Heizkostenabrechnung'); schlecht((X) => { X.plaene = []; }, 'Wirtschaftsplan'); schlecht((X) => { X.kontostaende.pop(); }, 'Kontostände'); schlecht((X) => { X.ruecklage = X.ruecklage.filter((x) => x.art !== 'entnahme'); }, 'Entnahmen'); schlecht((X) => { X.wohnungen.find((w) => w.id === 'l2').qm = 0; }, 'Wohnfläche');
  schlecht((X) => { X.rechnungen.find((r) => r.heizkosten).einzeln.l1 += .01; }, 'auf den Cent');
  { const b = JSON.parse(JSON.stringify(a)); b.einzeln[0].je[1] += 100; b.einzeln[1].je[1] -= 100; assert(W.gegenrechnung(S, 'l', vj, b).length === 2, 'Gegenrechnung findet Verschiebung'); }
  /* Von Hand nachgerechnet: Versicherung 1.420 € mal 115/1000 = 163,30 €, Verwaltung 3.198,72 € durch 8 = 399,84 €. */
  const g = (art) => a.gruppen.findIndex((x) => x.art === art); assert.strictEqual(a.einzeln[0].je[g('Versicherung')], 16330); assert.strictEqual(a.einzeln[0].je[g('Verwaltung')], 39984);
  assert.strictEqual(a.einzeln.reduce((n, e) => n + e.ergebnis, 0), a.kosten - a.einzeln.reduce((n, e) => n + e.sollKosten, 0)); assert(a.einzeln[7].rueckstand > 0 && a.einzeln.slice(0, 7).every((e) => e.rueckstand === 0));
  /* Verteilen: immer genau der ganze Betrag, auch bei krummen Anteilen, und nie mehr als ein Cent daneben. */
  let z = 7; const zufall = (n) => { z = (z * 16807) % 2147483647; return z % n; };
  for (let i = 0; i < 3000; i += 1) { const gw = Array.from({ length: 1 + zufall(30) }, () => zufall(20000)), b = zufall(9000000) - 1000000, v = W.verteile(b, gw), n = gw.reduce((x, y) => x + y, 0); if (!n) { assert.strictEqual(v, null); continue; } assert.strictEqual(v.reduce((x, y) => x + y, 0), b); v.forEach((x, j) => assert(Math.abs(x - b * gw[j] / n) < 1.0001)); }
  /* Zufällige Häuser: Alle Kontrollen und die Gegenrechnung müssen auch dort aufgehen. */
  for (let i = 0; i < 60; i += 1) { const m = 2 + zufall(20), mea = Array.from({ length: m }, () => 1 + zufall(200)), X = { haeuser: [{ id: 'x', weg: true, nenner: mea.reduce((p1, p2) => p1 + p2, 0), schluessel: { Strom: 'einheit', Reparatur: 'flaeche' } }], wohnungen: mea.map((q, j) => ({ id: 'x' + j, haus: 'x', lage: 'W' + j, mea: q, qm: 20 + zufall(9000) / 100, vermieter: 'v' })), plaene: [{ haus: 'x', jahr: '2025', ruecklage: zufall(9999), positionen: [{ art: 'Strom', betrag: zufall(99999) / 100 }] }], zahlungen: [], ruecklage: [], kontostaende: ['giro', 'ruecklage'].map((q) => ({ haus: 'x', konto: q, datum: '2024-12-31', betrag: 5 })) };
    X.rechnungen = Array.from({ length: 1 + zufall(40) }, (_, j) => ({ id: 'r' + j, haus: 'x', text: 'F' + j, art: ['Strom', 'Reparatur', 'Versicherung', 'Verwaltung'][zufall(4)], betrag: (1 + zufall(500000)) / 100, datum: '2025-03-01', bezahlt: true, bezahltAm: '2025-04-01' })).concat({ id: 'h', haus: 'x', heizkosten: '2025', betrag: 0, einzeln: {}, datum: '2026-01-01' });
    assert.deepStrictEqual(W.kontrollen(X, 'x', '2025', W.rechne(X, 'x', '2025')).filter((q) => !q.ok), []); }
  /* Rechte: Vermieter erst nach der Freigabe, Mieter nie, niemand prüft die eigene Abrechnung. */
  const ab = { haus: 'l', status: 'pruefung', erstellt: { wer: 'brandt' } }; assert(!R.abrechnung(S, p('seidl'), ab) && R.abrechnung(S, p('seidl'), Object.assign({}, ab, { status: 'freigegeben' })) && !R.abrechnung(S, p('hartmann'), Object.assign({}, ab, { status: 'freigegeben' })));
  assert(!R.pruefen(S, p('brandt'), ab) && R.pruefen(S, p('richter'), ab) && !R.pruefen(S, p('seidl'), ab)); assert(!R.weg(S, p('falk'), 'k') && R.weg(S, p('falk'), 'l') && !R.weg(S, p('hartmann'), 'l') && !R.weg(S, p('huber'), 'l'));
  assert(!R.dokument(S, p('seidl'), S.dokumente.find((d) => d.id === 'ka1')) && R.dokument(S, p('seidl'), S.dokumente.find((d) => d.id === 'te1')) && !R.dokument(S, p('hartmann'), S.dokumente.find((d) => d.id === 'te1')));
  S.zahlungen.forEach((q) => assert.strictEqual(R.zahlung(S, p('seidl'), q), ['l3', 'l6'].includes(q.wohnung))); }
/* ---------- Umlage auf den Mieter, § 35a, Eigentümerwechsel, Nachzahlungen ---------- */
{ const jahr = new Date().getFullYear(), vj = String(jahr - 1), s = (l, f) => l.reduce((n, x) => n + (f ? f(x) : x), 0), kopie = () => JSON.parse(JSON.stringify(S)), c = (x) => Math.round(x * 100), tage = (new Date(+vj, 1, 29).getMonth() === 1) ? 366 : 365, w = (X, id) => X.wohnungen.find((y) => y.id === id);
  const a = U.rechne(S, 'l3', vj, 'hartmann'), haus = W.rechne(S, 'l', vj), i = haus.einzeln.findIndex((e) => e.wohnung === 'l3'); assert.deepStrictEqual(a.fehlt, []);
  /* Nichts geht verloren: umgelegt + beim Eigentümer = Anteil der Wohnung laut Jahresabrechnung; Verwaltung und Reparatur nie beim Mieter. */
  const probe = (X, wId) => { const k = U.kosten(X, wId, vj), h = W.rechne(X, 'l', vj), e = h.einzeln.find((y) => y.wohnung === wId), mz = U.mietzeiten(X, wId, vj), as = mz.teile.filter((t) => t.mieter).map((t) => U.rechne(X, wId, vj, t.mieter)); assert.strictEqual(s(k.zeilen.filter((z) => z.schluessel !== 'direkt'), (z) => z.betrag) + s(k.bleibt, (z) => z.betrag), e.kosten, wId); assert.strictEqual(s(mz.teile, (t) => t.tage), tage);
    if (as.length) assert.strictEqual(s(as, (q) => q.kosten - s(q.zeilen.filter((z) => z.zusatz), (z) => z.anteil)) + as[0].leer, s(k.zeilen, (z) => z.betrag), wId); as.forEach((q) => { assert(!q.zeilen.some((z) => ['Reparatur', 'Verwaltung'].includes(z.art))); assert.strictEqual(q.kosten, s(q.zeilen, (z) => z.anteil)); }); return as; };
  ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8'].forEach((id) => probe(S, id));
  /* Von Hand: Versicherung 1.420 € mal 116/1000 = 164,72 €, Vorauszahlung 12 mal 125 €. */
  assert.strictEqual(a.zeilen.find((z) => z.art === 'Versicherung').anteil, 16472); assert(a.voraus === 150000 && a.ergebnis === a.kosten - 150000);
  /* Auszug zur Jahresmitte: 181 von 365 Tagen, Heizung 580 von 1000 Promille. */
  const h1 = tage === 365 ? 181 : 182, b1 = U.rechne(S, 'l7', vj, 'arnold'), v1 = b1.zeilen.find((z) => z.art === 'Versicherung'), hz = b1.zeilen.find((z) => z.heizung); assert.strictEqual(b1.tage, h1); assert(Math.abs(v1.anteil - v1.betrag * h1 / tage) < 1 && Math.abs(hz.anteil - hz.betrag * (170 + 150 + 130 + 80 + 40 + 40 / 3) / 1000) < 1); assert.strictEqual(b1.voraus, 72000); assert(b1.leer > 0);
  { const X = kopie(); X.nebenkosten = [{ id: 'n', wohnung: 'l7', jahr: vj, mieter: 'arnold', heizung: 300, zusatz: [{ id: 'q', text: 'Grundsteuer', betrag: 41.5 }], voraus: 700 }]; const y = probe(X, 'l7')[0]; assert.strictEqual(y.zeilen.find((z) => z.heizung).anteil, 30000); assert(y.voraus === 70000 && y.zeilen.some((z) => z.zusatz && z.anteil === 4150)); X.nebenkosten[0].heizung = 9999; assert(U.rechne(X, 'l7', vj, 'arnold').fehlt.length); }
  { const X = kopie(); w(X, 'l3').frueher = [{ mieter: 'kramer', name: 'x', von: '2010-01-01', bis: vj + '-02-10', neben: 100 }]; X.personen.find((q) => q.id === 'hartmann').seit = vj + '-04-01'; const y = probe(X, 'l3'); assert.strictEqual(y.length, 2); assert.strictEqual(y[0].voraus, 10000 + Math.round(100000 * 10 / (tage === 366 ? 29 : 28) / 10)); X.personen.find((q) => q.id === 'hartmann').seit = vj + '-02-01'; assert(U.rechne(X, 'l3', vj, 'hartmann').fehlt.some((t) => /überschneiden/.test(t))); }
  { const X = kopie(); X.abrechnungen = []; assert(U.rechne(X, 'l3', vj, 'hartmann').fehlt.some((t) => /freigegeben/.test(t))); X.rechnungen = X.rechnungen.filter((r) => !r.heizkosten); assert(U.rechne(X, 'l3', vj, 'hartmann').fehlt.some((t) => /Heizkosten/.test(t))); assert(U.rechne(S, 'l3', String(jahr), 'hartmann').fehlt.some((t) => /nicht zu Ende/.test(t))); }
  { const X = kopie(); X.personen.find((q) => q.id === 'seidl').umlage = { Versicherung: false }; assert(!probe(X, 'l3')[0].zeilen.some((z) => z.art === 'Versicherung')); X.rechnungen = X.rechnungen.filter((r) => !(r.eigen && r.wohnung === 'l3')); X.rechnungen.push({ id: 'q1', haus: 'l', wohnung: 'l3', eigen: 'seidl', art: 'Steuern, Gebühren', text: 'Grundsteuer', betrag: 200, datum: vj + '-05-05', bezahlt: true, bezahltAm: vj + '-05-05' }, { id: 'q2', haus: 'l', wohnung: 'l3', eigen: 'seidl', art: 'Kauf der Immobilie', text: 'Notar', betrag: 900, datum: vj + '-05-05', bezahlt: true, bezahltAm: vj + '-05-05' }); assert.deepStrictEqual(U.rechne(X, 'l3', vj, 'hartmann').zeilen.filter((z) => z.schluessel === 'direkt').map((z) => z.anteil), [20000]); }

  /* Plan und Ergebnis: beide Summen stimmen, jede Kostenart kommt genau einmal vor. Unbezahltes zählt am Jahresende, nicht in den Kosten. */
  { const y = W.rechne(S, 'l', vj), pv = W.planVergleich(y); assert.strictEqual(pv.reduce((n, q) => n + q.ist, 0), y.kosten); assert.strictEqual(pv.reduce((n, q) => n + q.plan, 0), S.plaene[0].positionen.reduce((n, q) => n + Math.round(q.betrag * 100), 0)); assert.strictEqual(new Set(pv.map((q) => q.art)).size, pv.length);
    const X = kopie(); X.rechnungen.push({ id: 'offen1', haus: 'l', text: 'Streugut', betrag: 90, datum: vj + '-12-20', bezahlt: true, bezahltAm: jahr + '-01-04' }); const o = W.rechne(X, 'l', vj); assert(o.kosten === y.kosten && o.unbezahlt.length === y.unbezahlt.length + 1 && o.unbezahlt.some((q) => q.id === 'offen1' && q.betrag === 9000)); }

  /* § 35a: verteilt genau die Arbeitskosten, ohne Müllabfuhr, Strom, Versicherung, Verwaltung und Material. */
  const st = U.steuer(S, 'l', vj); assert.deepStrictEqual(st.fehlt, []); st.gruppen.forEach((g, n) => { assert.strictEqual(s(st.einzeln, (e) => e.zeilen[n].anteil), g.lohn); assert(g.lohn <= g.gesamt && ['Hausreinigung', 'Garten und Winterdienst', 'Reparatur', 'Wartung'].includes(g.art)); });
  assert.strictEqual(st.gruppen.find((g) => g.ruecklage).lohn, c(1224 * 1.19)); assert.deepStrictEqual(U.ermaessigung({ dienst: 5000000, handwerk: 100000 }), { dienst: 400000, handwerk: 20000 }); assert(a.steuer.summen.handwerk === 0 && a.steuer.summen.dienst > 0);
  { const X = kopie(), r = X.rechnungen.find((q) => /Haustür, neues Schloss/.test(q.text)); delete r.lohn; assert.strictEqual(U.steuer(X, 'l', vj).fehlt.length, 1); r.p35 = ''; assert.strictEqual(U.steuer(X, 'l', vj).fehlt.length, 0); }

  /* Eigentümerwechsel: Vorschüsse nach Monaten, Rückstände bleiben beim Verkäufer, das Ergebnis geht an den Eigentümer beim Beschluss. */
  assert.strictEqual(D.eigentuemerAm(w(S, 'l8'), vj + '-08-31'), 'krueger'); assert.strictEqual(D.eigentuemerAm(w(S, 'l8'), vj + '-09-01'), 'falk');
  const hg = W.hausgeld(S, 'l', vj, vj + '-12-31').filter((q) => q.wohnung === 'l8'); assert.deepStrictEqual(hg.map((q) => [q.vermieter, q.monate, q.offen]), [['krueger', 8, 0], ['falk', 4, hg[1].monat]]); assert.strictEqual(s(hg, (q) => q.soll), 12 * hg[0].monat);
  { const X = kopie(), z = X.abrechnungen[0], l6 = w(X, 'l6'); assert(W.gleich(z.werte, W.rechne(X, 'l', vj))); l6.vorher = [{ id: 'q', vermieter: 'seidl', bis: jahr + '-03-31' }]; l6.vermieter = 'krueger'; assert(W.gleich(z.werte, W.rechne(X, 'l', vj)), 'Ein Verkauf ändert keine Zahlen');
    assert.strictEqual(W.nachzahlungen(X, 'l', vj), null); z.beschluss = { id: 'b', datum: jahr + '-03-20', faellig: jahr + '-04-20' }; const wem = () => W.nachzahlungen(X, 'l', vj).zeilen.find((q) => q.wohnung === 'l6').vermieter; assert.strictEqual(wem(), 'seidl'); z.beschluss.datum = jahr + '-04-01'; assert.strictEqual(wem(), 'krueger');
    /* Gezahlte Nachzahlungen zählen auf dem Konto mit, aber nicht als Hausgeld. */
    const vor = W.rechne(X, 'l', String(jahr)), q = W.nachzahlungen(X, 'l', vj).zeilen.find((y) => y.betrag > 0); X.zahlungen.push({ id: 'n1', haus: 'l', wohnung: q.wohnung, von: q.vermieter, abrechnung: vj, datum: jahr + '-04-02', betrag: q.betrag / 100 }); const nach = W.rechne(X, 'l', String(jahr)); assert(nach.giro.abrechnung === q.betrag && nach.giro.hausgeld === vor.giro.hausgeld && W.handzahlen(nach).length === W.handzahlen(vor).length + 1); assert.strictEqual(W.nachzahlungen(X, 'l', vj).zeilen.find((y) => y.wohnung === q.wohnung).offen, 0); assert.deepStrictEqual(nach.einzeln.map((e) => e.rueckstand), vor.einzeln.map((e) => e.rueckstand));
    const fremd = X.zahlungen.find((y) => y.wohnung === 'l6' && y.datum < jahr + '-03-31'); assert(!R.zahlung(X, X.personen.find((y) => y.id === 'krueger'), fremd)); const re = X.rechnungen.find((y) => y.wohnung === 'l6' && !y.eigen && y.datum < jahr + '-03-31'); assert(!re || !R.rechnung(X, X.personen.find((y) => y.id === 'krueger'), re)); }
  /* Rechte: Der Mieter sieht nur die eigene, fertige Abrechnung. */
  const n = { wohnung: 'l3', mieter: 'hartmann', vermieter: 'seidl' }; assert(!R.nebenkosten(S, p('hartmann'), n) && R.nebenkosten(S, p('hartmann'), Object.assign({ werte: a }, n)) && !R.nebenkosten(S, p('berger'), Object.assign({ werte: a }, n)) && R.nebenkosten(S, p('seidl'), n) && !R.nebenkosten(S, p('falk'), n) && !R.nebenkosten(S, p('albers'), n) && !R.nebenkosten(S, p('huber'), n));
  ['lohn', 'nk-fertig', 'nachzahlung-beschluss', 'eigentuemerwechsel'].forEach((q) => assert(!R.aktion(S, p('albers'), q) && R.aktion(S, p('brandt'), q), q)); }
console.log('zuhause: alle Prüfungen bestanden');
