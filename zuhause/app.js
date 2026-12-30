/* Zuhause - Oberfläche des Prototyps (ohne Framework, ohne Server).
 * Daten: daten.js (erfunden), Rechte: rechte.js. Eingaben bleiben im
 * localStorage dieses Browsers. Jeder Wert geht durch esc(). */
(function () {
  'use strict';
  const D = window.ZuhauseDaten, R = window.ZuhauseRechte;
  const SPEICHER = 'zuhause-demo-39', WER = 'zuhause-wer-1', ANSICHT = 'zuhause-ansicht-1';
  const app = document.getElementById('app'), blatt = document.getElementById('blatt'), hinweisEl = document.getElementById('hinweis');

  /* ---------- Zustand ---------- */
  const lies = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const schreib = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const MIT_SERVER = !!window.ZuhauseServer;
  const leereDaten = () => { const b = D.beispieldaten(); Object.keys(b).forEach((k) => { b[k] = Array.isArray(b[k]) ? [] : b[k] && typeof b[k] === 'object' ? {} : b[k]; }); return b; };
  let S = null;
  if (MIT_SERVER) S = leereDaten(); else try { S = JSON.parse(lies(SPEICHER)); } catch (e) { /* unlesbar: neu beginnen */ }
  if (!S || !S.haeuser || !S.meldungen) S = D.beispieldaten();
  /* Gespeicherte Vorführungen von früher kennen neue Bereiche noch nicht. */
  const ergaenze = (x) => { const neu = D.beispieldaten(); Object.keys(neu).forEach((k) => { if (!(k in x)) x[k] = neu[k]; }); x.haeuser.forEach((h) => { const n = neu.haeuser.find((y) => y.id === h.id); if (!h.plz && n) h.plz = n.plz; }); return x; };
  if (!MIT_SERVER) S = ergaenze(S);
  let ich = MIT_SERVER ? null : S.personen.find((p) => p.id === lies(WER)) || null;

  const heute = () => D.tag(0);
  const jetzt = () => { const d = new Date(); return D.iso(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const neueId = (x) => x + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* Jede Änderung läuft hierdurch: ändern, speichern, neu zeichnen. Passt
   * sie nicht mehr in den Speicher, wird sie zurückgenommen.
   * Mit Server schickt die Hausverwaltung die Unterschiede, alle anderen einen Befehl [Name, Angaben]. */
  let vorDemSenden = null;
  function aendern(tu, text, zurueckHash, befehl) {
    const vorher = JSON.stringify(S);
    tu();
    if (MIT_SERVER) {
      const alt = JSON.parse(vorher), neu = JSON.parse(JSON.stringify(S)), v = R.verwalten(ich), l = v ? SERVER.unterschied(alt, neu) : null;
      vorDemSenden = alt;
      if (zurueckHash && location.hash !== zurueckHash) location.hash = zurueckHash; else zeichne();
      if (v ? l.length : befehl) SERVER.sende(v ? 'aendern' : 'befehl', { was: v ? l : befehl[0], mit: v ? undefined : befehl[1] }, text || 'Gespeichert', SERVER.rueckgaengig);
      else if (text) console.error('Für diese Änderung fehlt der Befehl: ' + text);
      return true;
    }
    if (!schreib(SPEICHER, JSON.stringify(S))) {
      S = JSON.parse(vorher);
      ich = S.personen.find((p) => p.id === ich.id);
      zeichne();
      hinweis('Der Speicher dieses Browsers ist voll. Bitte ein kleineres Foto oder Dokument wählen.');
      return false;
    }
    if (zurueckHash && location.hash !== zurueckHash) location.hash = zurueckHash; else zeichne();
    if (text) hinweis(text, () => { S = JSON.parse(vorher); ich = S.personen.find((p) => p.id === ich.id) || ich; schreib(SPEICHER, vorher); zeichne(); hinweis('Rückgängig gemacht'); });
    return true;
  }
  /* Häuser öffnen sich in eigenen Tabs: Was ein Tab speichert, übernehmen die anderen. */
  window.addEventListener('storage', (ev) => {
    if (MIT_SERVER || (ev.key !== null && ev.key !== SPEICHER && ev.key !== WER)) return;
    let neu = null;
    try { neu = JSON.parse(lies(SPEICHER)); } catch (e) { /* unlesbar: Beispieldaten */ }
    S = neu && neu.haeuser ? ergaenze(neu) : D.beispieldaten();
    const wer = finde(S.personen, lies(WER)) || null;
    if (blatt.open && (!wer || !ich || wer.id !== ich.id)) blatt.close();
    ich = wer;
    zeichne();
  });
  let hinweisUhr = 0;
  /* Betrifft nur die angemeldete Person selbst: gesehen, mitgeteilt, gelesen. */
  function fuerMich(was) {
    ['gesehen', 'mitgeteilt'].forEach((k) => { if (was[k]) S[k][ich.id] = (S[k][ich.id] || []).concat(was[k]); });
    (was.gelesen || []).forEach((id) => { const m = finde(S.meldungen, id); m.neuFuer = m.neuFuer.filter((p) => p !== ich.id); });
    if (MIT_SERVER) SERVER.fuerMich(was); else schreib(SPEICHER, JSON.stringify(S));
  }
  function hinweis(text, rueckgaengig, bleibt) {
    clearTimeout(hinweisUhr);
    hinweisEl.textContent = '';
    const s = document.createElement('span'); s.textContent = text; hinweisEl.append(s);
    if (rueckgaengig) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Rückgängig'; b.onclick = rueckgaengig; hinweisEl.append(b); }
    hinweisUhr = setTimeout(() => { hinweisEl.textContent = ''; }, bleibt ? 20000 : 6000);
  }

  /* ---------- Helfer für die Anzeige ---------- */
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = (n) => Number(n).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 });
  const alsDatum = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);
  const datum = (s) => (s ? alsDatum(s).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'nicht angegeben');
  function wann(s) {
    const t = s.slice(0, 10), uhr = s.length > 10 ? ', ' + s.slice(11, 16) + ' Uhr' : '';
    if (t === heute()) return 'Heute' + uhr;
    if (t === D.tag(-1)) return 'Gestern' + uhr;
    if (t === D.tag(1)) return 'Morgen' + uhr;
    const fern = Math.abs(alsDatum(t) - alsDatum(heute())) > 150 * 864e5; /* ohne Jahr wäre es mehrdeutig */
    return alsDatum(s).toLocaleDateString('de-DE', Object.assign({ weekday: 'short', day: 'numeric', month: 'long' }, fern ? { year: 'numeric' } : {})) + uhr;
  }
  const finde = (liste, id) => liste.find((x) => x.id === id);
  const hausName = (h) => h.strasse + ' ' + h.nr;
  const hausVon = (id) => finde(S.haeuser, id);
  const istGarage = (w) => !!w && w.art === 'garage';
  const mieterVon = (wId) => { const w = finde(S.wohnungen, wId); return istGarage(w) ? (w.vertrag && finde(S.personen, w.vertrag.mieter)) || undefined : S.personen.find((p) => p.rolle === 'mieter' && p.wohnung === wId); };
  const neuesteZuerst = (feld) => (a, b) => (a[feld] < b[feld] ? 1 : a[feld] > b[feld] ? -1 : 0);
  const BERUFE = ['Hausmeister', 'Schornsteinfeger', 'Heizungsbauer', 'Sanitär', 'Elektriker', 'Schlosser', 'Maler', 'Dachdecker', 'Schreiner', 'Gärtner', 'Reinigung', 'Winterdienst', 'Messdienst', 'Garagentechnik', 'Aufzugsfirma', 'Brandschutz', 'Prüfstelle'].sort((a, b) => a.localeCompare(b, 'de')).concat('Andere Handwerker');
  /* Welcher Beruf zu einer Meldung passt. Bestimmt nur, welche Kontakte zuerst stehen; alle anderen bleiben erreichbar. */
  const PASST = [['Garagentechnik', /duplex|garagentor|hebebühne|schranke/i], ['Aufzugsfirma', /aufzug|fahrstuhl/i], ['Brandschutz', /feuerlöscher|rauchabzug|brandschutz/i], ['Schlosser', /schloss|schlüssel|(?<!na)tür|\btor\b|garagentor|ausgesperrt/i], ['Messdienst', /ablesung|heizkosten|rauchmelder/i], ['Heizungsbauer', /heiz(?!kosten)|therme|warmwasser|wasser wird .*kalt/i], ['Sanitär', /wasser|tropf|abfluss|rohr|toilette|dusche|\bwc\b|hahn|spül|verstopf|waschbecken/i],
    ['Elektriker', /licht|lampe|strom|steckdose|sicherung|elektr|klingel/i], ['Schreiner', /fenster|schrank|parkett|holz/i], ['Maler', /streich|farbe|schimmel|tapete/i], ['Dachdecker', /dach|regenrinne/i], ['Gärtner', /garten|hecke|baum|rasen/i], ['Schornsteinfeger', /kamin|schornstein/i], ['Winterdienst', /streudienst|winterdienst|schnee/i], ['Reinigung', /schmutz|reinig/i]];
  const berufeFuer = (m) => (m.beruf ? [m.beruf] :  PASST.filter((x) => x[1].test(m.titel)).concat(PASST.filter((x) => !x[1].test(m.titel) && x[1].test(m.text || ''))).map((x) => x[0]));
  /* Nach außen steht die Firma, bei Angestellten der Name. */
  const firmaVon = (p) => p.firma || p.name;
  const rolleVon = (p) => p.beruf || (p.rolle === 'verwaltung' && (!ich || R.verwalten(ich)) ? (R.leitung(p) ? 'Geschäftsführung' : (finde(S.rollen, p.aufgabe) || { name: ROLLEN.verwaltung }).name) : ROLLEN[p.rolle]);
  /* Sortiert wird nach Nachname, wie im Telefonbuch; steht nur die Firma da, nach der Firma. */
  const sortName = (p) => (p.firma === p.name ? p.name : p.name.split(' ').pop() + ' ' + p.name);
  const nachName = (a, b) => sortName(a).localeCompare(sortName(b), 'de');
  const ROLLEN = { mieter: 'Mieter', vermieter: 'Vermieter', verwaltung: 'Hausverwaltung', hausmeister: 'Hausmeister', handwerker: 'Handwerker' };
  const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MONATE = { 1: 'jeden Monat', 3: 'jedes Quartal', 6: 'jedes halbe Jahr', 12: 'jedes Jahr', 24: 'alle 2 Jahre', 36: 'alle 3 Jahre', 42: 'zweimal in 7 Jahren', 48: 'alle 4 Jahre', 72: 'alle 6 Jahre' };
  function rhythmusText(r) {
    if (!r) return 'einmalig';
    if (r.art === 'monat') return MONATE[r.alle];
    return (r.tage.length === 1 ? 'jede Woche: ' : r.tage.length + '-mal pro Woche: ') + r.tage.map((t) => TAGE[t - 1]).join(', ');
  }
  const TAGNAMEN = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const OFT = { w1: 'Einmal pro Woche', w2: 'Zweimal pro Woche', w3: 'Dreimal pro Woche', 1: 'Jeden Monat', 3: 'Jedes Quartal', 6: 'Zweimal im Jahr', 12: 'Einmal im Jahr', ja: 'Ja, jeden Winter', 0: 'Nicht nötig' };
  const wieOft = (wert) => OFT[wert] || (MONATE[wert] ? MONATE[wert][0].toUpperCase() + MONATE[wert].slice(1) : '') || 'Jeden ' + TAGNAMEN[wert[1] - 1];
  const ALLTAG = D.LEISTUNGEN.filter((l) => !l.wartung), WARTUNGEN = D.LEISTUNGEN.filter((l) => l.wartung);
  const leistungVon = (t) => D.LEISTUNGEN.find((l) => l.k === t.leistung);
  const offen = (m) => m.status !== 'abgeschlossen';
  const meldungen = () => S.meldungen.filter((m) => R.meldung(S, ich, m)).sort(R.verwalten(ich) || R.arbeitet(ich) ? notfallZuerst : neuesteZuerst('zeit'));
  const offeneIn = (wId) => S.meldungen.filter((m) => m.wohnung === wId && offen(m) && R.meldung(S, ich, m)).length;
  const freigaben = () => S.meldungen.filter((m) => R.freigeben(S, ich, m));
  const meineHaeuser = () => S.haeuser.filter((h) => R.haus(S, ich, h.id));
  const wohnungen = (hId) => S.wohnungen.filter((w) => w.haus === hId && !istGarage(w));
  const garagen = (hId) => S.wohnungen.filter((w) => w.haus === hId && istGarage(w));
  /* Hausmeister und Handwerker sehen vom Mieter nur den Nachnamen, wie am Klingelschild. */
  const klingel = (w) => { const p = mieterVon(w.id); return w.lage + (p ? ', ' + p.name.split(' ').pop() : ''); };
  /* Bei einem Besuch in mehreren Wohnungen sieht der Vermieter nur seine eigenen aufgezählt. */
  const ortVon = (x) => { if (x.wohnungen) { const ws = x.wohnungen.filter((w) => ich && ich.rolle !== 'vermieter' || R.meine(S, ich, w)); return hausName(hausVon(x.haus)) + ', ' + (ws.length > 3 ? ws.length + ' Wohnungen' : ws.map((w) => (finde(S.wohnungen, w) || {}).lage).join(' und ')); }
    const w = x.wohnung && finde(S.wohnungen, x.wohnung); return hausName(hausVon(x.haus)) + (w ? ', ' + (ich && R.arbeitet(ich) ? klingel(w) : w.lage) : ''); };

  /* Wer etwas getan hat: Nachbarn bleiben für Nachbarn ohne Namen. */
  function akteur(m, wer) {
    const p = finde(S.personen, wer);
    if (!p) return 'Ehemals im Haus';
    if (p.id === ich.id) return p.name;
    if (p.rolle === 'verwaltung') return 'Hausverwaltung';
    if (p.rolle === 'hausmeister') return 'Hausmeister';
    if (p.rolle === 'handwerker') return firmaVon(p);
    if (p.rolle === 'vermieter') return ich.rolle === 'mieter' ? 'Vermieter' : p.name;
    return R.melder(S, ich, m) ? p.name : 'Aus dem Haus';
  }

  const strich = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const I = {
    laden: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 4v11M7.500 10.500 12 15l4.500-4.500M4 19.500h16"/></svg>',
    teilen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 14V3M8 6.500 12 3l4 3.500M8 10H6v10.500h12V10h-2"/></svg>',
    telefon: strich('<path d="M7 4h3l1.500 4-2 1.500a11 11 0 0 0 5 5l1.500-2 4 1.500v3a2 2 0 0 1-2 2A15 15 0 0 1 5 6a2 2 0 0 1 2-2z"/>'),
    mail: strich('<rect x="4" y="6" width="16" height="12" rx="1.500"/><path d="m4.500 7.500 7.500 6 7.500-6"/>'),
    start: strich('<path d="M4 11.5 12 5l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>'),
    garage: strich('<path d="M3.5 20V10L12 5l8.5 5v10M7 20v-8h10v8M7 15h10M7 17.5h10"/>'),
    haus: strich('<path d="M5 21V4h14v17M3 21h18"/><path d="M9 8h1.5M13.5 8H15M9 12h1.5M13.5 12H15M10.5 21v-4h3v4"/>'),
    meldung: strich('<path d="M14.5 6.5a4 4 0 0 0-5.3 5L4 16.700V20h3.300l5.200-5.200a4 4 0 0 0 5-5.300L15 12l-3-3z"/>'),
    todo: strich('<path d="M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M12 6h8M12 12h8M12 18h8"/>'),
    dokument: strich('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
    vertrag: strich('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 11h6"/><path d="M8.500 17c1.500-3 2.500-3 2.500-1.200s1 1.800 1.800.4 1.200-.6 2.700.3"/>'),
    abrechnung: strich('<rect x="5" y="3" width="14" height="18" rx="1.500"/><path d="M8.500 6.500h7v3h-7zM8.500 13h.01M12 13h.01M15.500 13h.01M8.500 17h.01M12 17h.01M15.500 17h.01"/>'),
    kacheln: strich('<path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z"/>'),
    liste: strich('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
    ordner: strich('<path d="M3 6h6l2 2.500h10V19H3z"/><path d="M3 11.500h18"/>'),
    geld: strich('<path d="M17 6.500A6.500 6.500 0 1 0 17 17.500M4 10.500h9M4 13.500h8"/>'),
    person: strich('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/>'),
    wechsel: strich('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'),
    suche: strich('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
    dashboard: strich('<path d="M4 20h16M6.500 20v-7M12 20V5M17.500 20v-11"/>'),
    achtung: strich('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.01"/>'),
    weiter: strich('<path d="M9 5l7 7-7 7"/>'),
    zurueck: strich('<path d="M15 5l-7 7 7 7"/>'),
    plus: strich('<path d="M12 5v14M5 12h14"/>'),
    ort: strich('<path d="M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11z"/><circle cx="12" cy="10" r="2.300"/>'),
    kalender: strich('<rect x="4" y="5" width="16" height="15" rx="1.500"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>'),
    haken: strich('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
    zu: strich('<path d="M6 6l12 12M18 6L6 18"/>'),
    foto: strich('<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.200"/>')
  };
  /* Ein Zeichen je Tätigkeit, aus dem Text erkannt. Was nichts davon trifft, bekommt den Schraubenschlüssel. */
  const TAETIGKEITEN = [
    [/streu|schnee|winterdienst|glatteis/i, '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/><path d="M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>'],
    [/rauchmelder/i, '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3"/><path d="M12 6.300v.01M17.700 12h.01M12 17.700v.01M6.300 12h.01"/>'],
    [/licht|lampe|glühbirne|strom|elektr/i, '<path d="M9 16.500c0-2-3-3.300-3-7a6 6 0 0 1 12 0c0 3.700-3 5-3 7zM9.500 20h5"/>'],
    [/therme|heiz|kessel|schornstein|kamin/i, '<path d="M12 3c.5 4 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2.500 1.500-4 2.500-5.500.5 1.500 1.200 2 2 2.500 0-3-.5-5.500 1-8z"/>'],
    [/dampfstrahl|wasser|rohr|abfluss|undicht|tropf/i, '<path d="M12 3.500c3 4 5.500 6.800 5.500 10.500a5.500 5.500 0 0 1-11 0c0-3.700 2.500-6.500 5.500-10.500z"/>'],
    [/müll|tonne|abfall|sperrmüll/i, '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'],
    [/streich|gestrichen|maler|farbe/i, '<rect x="4" y="4" width="13" height="5" rx="1"/><path d="M17 6.500h3V12h-8v3"/><path d="M10.500 15h3v5.500h-3z"/>'],
    [/reinig|putz|kehr|sauber|aufgeräumt/i, '<path d="M19 4l-7.500 7.500"/><path d="M9 10l5 5-2 5.500c-3.500 0-7-3.500-8.500-7z"/><path d="M7.500 15.500l1.500-1.500M10 18l1.500-1.500"/>'],
    [/garten|grün|hecke|rasen|baum/i, '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14z"/><path d="M5 19l8-8"/>'],
    [/fenster|scheibe/i, '<rect x="5" y="3.500" width="14" height="17" rx="1"/><path d="M12 3.500v17M5 12h14"/>'],
    [/schloss|schlüssel|tür/i, '<circle cx="8" cy="15.500" r="4"/><path d="M11 12.500l8-8M16 7.500l2.500 2.500M13.500 10l1.500 1.500"/>'],
    [/dach|rinne/i, '<path d="M3 13 12 5l9 8"/><path d="M6 11v8h12v-8"/>']
  ].map(([wort, bild]) => [wort, strich(bild)]);
  const zeichen = (text) => (TAETIGKEITEN.find((t) => t[0].test(text)) || [0, I.meldung])[1];
  /* Je Handwerk ein Zeichen, für die Kacheln unter Personal. */
  const BERUFBILD = {
    Hausmeister: I.meldung, Schornsteinfeger: strich('<path d="M7.5 21V11h9v10M6 11V8h12v3zM7.5 14.5h9M7.5 18h9M12 11v3.5M10 14.5V18M14 14.5V18"/><path d="M12 5.5c-1.5-1 1.5-1.7 0-3"/>'), Heizungsbauer: zeichen('heizung'), 'Sanitär': strich('<path d="M4 7v6M4 10h9a4 4 0 0 1 4 4v1M10 10V6M7 6h6M15 15h4M17 18.500c.9 1.200.9 2.500 0 2.500s-.9-1.300 0-2.500z"/>'),
    Elektriker: strich('<path d="M13 3 5.500 13.500H11L10 21l8-11h-5.500z"/>'), Schlosser: zeichen('schloss'), Maler: zeichen('maler'), Dachdecker: zeichen('dach'), Schreiner: strich('<path d="M5 8V5h9l4 3h-4v0H5z"/><path d="M9 8h3.500v12a1.700 1.700 0 0 1-3.500 0z"/>'), 'Gärtner': zeichen('garten'),
    Reinigung: zeichen('reinig'), Winterdienst: zeichen('schnee'), Garagentechnik: I.garage, Aufzugsfirma: strich('<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M12 3.5v17M7.5 11l1-1.5 1 1.5M14.5 12l1 1.5 1-1.5"/>'), Brandschutz: strich('<path d="M8 9.5a4 4 0 0 1 8 0V20H8zM12 5.5V4M12 4h4l2 2M8 13h8"/>'), 'Prüfstelle': strich('<path d="M12 3l7.500 3v5.500c0 4.500-3 7.500-7.500 9.500-4.500-2-7.500-5-7.500-9.500V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>'.replace(/(\.\d)00/g, '$1')), Messdienst: strich('<path d="M4 17a8 8 0 1 1 16 0z"/><path d="M12 17l3.500-5M7 14.500h.01M9 11.500h.01M12 10.500h.01"/>'), 'Andere Handwerker': strich('<path d="M3.500 9h17v10h-17zM9 9V6h6v3M3.500 13.500h17M12 12v3"/>')
  };
  /* Klingt wie eine Meldung, die schon offen ist: gleiches Thema (Tür, Licht, Heizung …) oder ein gemeinsames längeres Wort. */
  const thema = (text) => TAETIGKEITEN.findIndex((t) => t[0].test(text));
  const woerter = (text) => text.toLowerCase().split(/[^a-zäöüß]+/).filter((w) => w.length > 5);
  const klingtWie = (text, m) => { const a = thema(text); return (a >= 0 && a === thema(m.titel)) || woerter(text).some((w) => woerter(m.titel).includes(w)); };
  /* Offene Meldungen zum ganzen Haus, damit nicht 24 Leute dieselbe Haustür melden. */
  const offenImHaus = (hId) => S.meldungen.filter((m) => m.haus === hId && !m.wohnung && offen(m) && m.art === 'schaden').sort(neuesteZuerst('zeit'));
  /* Wer in der Wohnung lebt, als kleines Bild. Die Hausverwaltung wählt es aus, die App rät nie nach dem Namen. */
  const HAUSHALTE = [['', 'Keine Angabe'], ['frau', 'Eine Frau'], ['mann', 'Ein Mann'], ['paar', 'Ein Paar'], ['familie', 'Eine Familie']];
  const FRAU = '<circle cx="0" cy="4.8" r="2.7"/><path d="M0 9.2c-1.6 0-2.3.8-2.7 2L-4.9 17.2H4.9L2.7 11.2c-.4-1.2-1.1-2-2.7-2zM-1.7 17.2V22M1.7 17.2V22"/>';
  const MANN = '<circle cx="0" cy="4.8" r="2.7"/><path d="M-3.8 16v-4.4a2.4 2.4 0 0 1 2.4-2.4h2.8a2.4 2.4 0 0 1 2.4 2.4V16zM-1.7 16v6M1.7 16v6"/>';
  const KIND = '<circle cx="0" cy="11.4" r="2.1"/><path d="M-2.4 19v-1.7a2 2 0 0 1 2-2h.8a2 2 0 0 1 2 2V19zM-1.1 19v3M1.1 19v3"/>';
  const HAUSHALTBILD = { frau: [[FRAU, 17]], mann: [[MANN, 17]], paar: [[MANN, 11], [FRAU, 22.5]], familie: [[MANN, 6], [KIND, 16.5], [FRAU, 27.5]] };
  const haushaltName = (p) => (HAUSHALTE.find((x) => x[0] === (p && p.haushalt)) || HAUSHALTE[0])[1];
  const garageBild = '<span class="haushalt" aria-hidden="true">' + I.garage + '</span>';
  const haushaltBild = (p) => '<span class="haushalt"' + (p && HAUSHALTBILD[p.haushalt] ? ' role="img" aria-label="' + haushaltName(p) + '"' : ' aria-hidden="true"') + '><svg viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (p ? (HAUSHALTBILD[p.haushalt] || []).map((x) => '<g transform="translate(' + x[1] + ' 0)">' + x[0] + '</g>').join('') || '<circle cx="17" cy="8" r="4"/><path d="M9.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5"/>' : '') + '</svg></span>';
  const MARKE = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 31 32 16l18 15v18H14z" fill="#fff"/><path d="M10 33 32 14l22 19" fill="none" stroke="#639CC5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 49V37h10v12z" fill="#EB2F33"/></svg>';

  /* Die Fassade: zwei Wohnungen je Stockwerk, dazwischen das Treppenhaus.
   * Reihenfolge der Wohnungen = von unten links nach oben rechts. `klein` ist das Bild in der Liste: ohne Links und Zahlen. */
  function fassade(h, zeige, anonym, klein) {
    const ws = wohnungen(h.id), etagen = Math.max(1, Math.ceil(ws.length / 2)), H = 58, oben = 34, hoehe = oben + etagen * H + 10;
    let g = '<rect x="8" y="' + (oben - 6) + '" width="304" height="' + (etagen * H + 10) + '" fill="#639CC5"/>' +
      '<path d="M2 ' + (oben - 6) + 'h316v-6H2z" fill="#C9DCE9"/><path d="M20 ' + (oben - 12) + 'L40 8h240l20 ' + (oben - 20) + 'z" fill="#4C81A8"/>';
    for (let e = 0; e < etagen; e++) {
      const y = oben + (etagen - 1 - e) * H;
      if (e) g += '<rect x="138" y="' + (y + 12) + '" width="44" height="34" rx="22" fill="#E7F0F6"/><path d="M160 ' + (y + 12) + 'v34M138 ' + (y + 31) + 'h44" stroke="#4C81A8" stroke-width="2"/>';
      else g += '<path d="M137 ' + (y + H + 4) + 'V' + (y + 27) + 'a23 21 0 0 1 46 0v' + (H - 23) + 'z" fill="#03203D"/><path d="M160 ' + (y + 8) + 'v' + (H - 4) + '" stroke="#639CC5" stroke-width="1.500"/><circle cx="155" cy="' + (y + 40) + '" r="1.800" fill="#fff"/><circle cx="165" cy="' + (y + 40) + '" r="1.800" fill="#fff"/>';
      g += '<path d="M8 ' + (y + H - 2) + 'h' + (e ? 304 : 129) + (e ? '' : 'm46 0h129') + '" stroke="#4C81A8" stroke-width="2"/>';
      for (let s = 0; s < 2; s++) {
        const w = ws[e * 2 + s]; if (!w) continue;
        const x = s ? 196 : 22, darf = (zeige || klein) && (R.meine(S, ich, w.id) || ich.rolle === 'hausmeister');
        const bew = mieterVon(w.id);
        const rot = darf && !klein ? offeneIn(w.id) : 0;
        const farbe = anonym || darf ? (bew || anonym ? '#FFF6DF' : '#C9DCE9') : '#A9C8DE';
        let f = '';
        [0, 52].forEach((dx) => { f += '<rect class="fenster" x="' + (x + dx) + '" y="' + (y + 11) + '" width="38" height="33" fill="' + farbe + '"/><path d="M' + (x + dx + 19) + ' ' + (y + 11) + 'v33M' + (x + dx) + ' ' + (y + 22) + 'h38" stroke="#4C81A8" stroke-width="1.500"/><path d="M' + (x + dx - 3) + ' ' + (y + 46) + 'h44" stroke="#E7F0F6" stroke-width="4"/>'; });
        f = '<rect class="rand" x="' + (x - 8) + '" y="' + (y + 4) + '" width="106" height="50" rx="4" fill="transparent"/>' + f;
        if (rot) f += '<circle cx="' + (x + 90) + '" cy="' + (y + 11) + '" r="9" fill="#D3262A" stroke="#fff" stroke-width="2"/><text x="' + (x + 90) + '" y="' + (y + 14.8) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">' + rot + '</text>';
        g += darf && !klein ? '<a href="#/wohnung/' + esc(w.id) + '" aria-label="' + esc(w.lage + (bew ? ', ' + bew.name : ', frei') + (rot ? ', ' + rot + ' offen' : '')) + '"><title>' + esc(w.lage + (bew ? ', ' + bew.name : ', frei')) + '</title>' + f + '</a>' : f;
      }
    }
    return '<div class="fassade"><svg viewBox="0 0 320 ' + hoehe + '" ' + (zeige ? 'role="group" aria-label="Wohnungen in ' + esc(hausName(h)) + '"' : 'aria-hidden="true"') + '>' + g + '<path d="M0 ' + (hoehe - 3) + 'h320" stroke="' + (anonym ? '#9CC4DF' : '#03203D') + '" stroke-width="4"/></svg></div>';
  }

  /* Beispielbilder sind gezeichnet, echte Fotos kommen nur aus dem eigenen Gerät. */
  const ZEICHNUNG = {
    'bsp:bad': '<svg viewBox="0 0 160 120" aria-hidden="true"><path fill="#fff" d="M0 0h160v120H0z"/><path fill="#C9DCE9" d="M0 58h160v62H0z"/><path stroke="#fff" stroke-width="1.500" d="M0 74h160M0 90h160M20 58v40M50 58v40M80 58v40M110 58v40M140 58v40"/><path fill="#E7F0F6" stroke="#639CC5" stroke-width="2" d="M96 14h36v30H96z"/><path fill="#fff" stroke="#03203D" stroke-width="2" d="M12 72h72v10a16 16 0 0 1-16 16H28a16 16 0 0 1-16-16zM98 60h34v8a9 9 0 0 1-9 9h-16a9 9 0 0 1-9-9z"/><path fill="none" stroke="#03203D" stroke-width="2.500" d="M22 72V52h9M115 60v-8h6"/></svg>',
    'bsp:eingang': '<svg viewBox="0 0 160 120" aria-hidden="true"><path fill="#639CC5" d="M0 0h160v104H0z"/><path fill="#C9DCE9" d="M0 104h160v16H0z"/><path fill="#fff" d="M44 104V44a36 34 0 0 1 72 0v60z"/><path fill="#03203D" d="M51 104V46a29 28 0 0 1 58 0v58z"/><path stroke="#639CC5" stroke-width="2" d="M80 18v86M51 52h58"/><circle cx="75" cy="76" r="2.500" fill="#fff"/><circle cx="85" cy="76" r="2.500" fill="#fff"/><path fill="#fff" d="M126 38h18v14h-18z"/></svg>'
  };
  const bild = (f) => (ZEICHNUNG[f] ? ZEICHNUNG[f] + '<em>Beispielbild</em>' : /^data:image\/(jpeg|png|webp);base64,|^datei:[0-9a-f]{32}\.(jpg|png|webp)$/.test(f) ? '<img src="' + esc(/^datei:/.test(f) ? SERVER.datei(f) : f) + '" alt="Foto">' : '');
  const fotos = (art, id, liste) => (liste && liste.length ? '<div class="fotos">' + liste.map((f, i) => '<button type="button" class="foto" data-a="foto" data-art="' + art + '" data-id="' + esc(id) + '" data-i="' + i + '" aria-label="Foto ' + (i + 1) + ' vergrößern">' + bild(f) + '</button>').join('') + '</div>' : '');

  /* ---------- Bausteine ---------- */
  const anrufen = (p) => (p.tel ? '<a class="kontaktweg" href="tel:' + esc(p.tel.replace(/[^+\d]/g, '')) + '" aria-label="' + esc(firmaVon(p) + ' anrufen, ' + p.tel) + '">' + I.telefon + esc(p.tel) + '</a>' : '');
  const mailen = (p, inhalt) => (p.mail ? '<a class="kontaktweg" href="mailto:' + esc(p.mail + (inhalt || '')) + '" aria-label="' + esc(firmaVon(p) + ' eine E-Mail schreiben') + '">' + I.mail + '<span>E-Mail</span></a>' : '');
  const abschnitt = (titel, inhalt, rechts, ziel) => '<section><div class="abschnitt"><h2>' + (ziel ? '<a href="' + ziel + '">' + esc(titel) + I.weiter + '</a>' : esc(titel)) + '</h2>' + (rechts || '') + '</div>' + inhalt + '</section>';
  const liste = (zeilen, leer) => (zeilen.length ? '<ul class="liste">' + zeilen.map((z) => '<li>' + z + '</li>').join('') + '</ul>' : '<p class="leer">' + esc(leer) + '</p>');
  const seite = (titel, unter, rechts) => '<div class="titel"><div><h1 tabindex="-1">' + esc(titel) + '</h1>' + (unter ? '<p>' + esc(unter) + '</p>' : '') + '</div>' + (rechts ? '<div class="knoepfe">' + rechts + '</div>' : '') + '</div>';
  /* Wer zum Haus muss, tippt auf die Adresse und wird hingeleitet. */
  const wegZu = (h) => { const l = D.route(h); return l ? '<p><a class="kontaktweg weg-zu" href="' + esc(l) + '" target="_blank" rel="noopener noreferrer" aria-label="Route zu ' + esc(D.adresse(h)) + '">' + I.ort + esc(D.adresse(h)) + '</a></p>' : '<p>' + esc(D.adresse(h)) + '</p>'; };
  const seiteHaus = (h, titel, unter, rechts) => '<div class="titel"><div class="mit-schild"><span class="schild" aria-hidden="true">' + esc(h.nr) + '</span><div><h1 tabindex="-1">' + esc(titel) + '</h1><p>' + esc(unter) + '</p></div></div>' + (rechts ? '<div class="knoepfe">' + rechts + '</div>' : '') + '</div>';
  /* Der Weg durch die App: Zurück führt immer dorthin, wo man herkam, und das Menü bleibt in dem Bereich, in dem man
   * losgegangen ist. Hash und Text der Seiten gelten nur, wenn man direkt eingestiegen ist, etwa in einem neuen Tab. */
  let weg = [];
  function merkeWeg(name, teile, punkte) {
    const hash = location.hash || '#/' + name, menue = punkte.find((p) => p[0] === name), i = weg.findIndex((x) => x.hash === hash && x.wer === ich.id);
    if (menue && !(name === 'dokumente' && teile[1])) weg = [{ hash: hash, wer: ich.id, titel: menue[1], bereich: name }];
    else if (i >= 0) weg = weg.slice(0, i + 1);
    else { const vor = weg[weg.length - 1]; if (!vor || vor.wer !== ich.id) weg = []; weg.push({ hash: hash, wer: ich.id, titel: '', bereich: weg.length ? vor.bereich : '' }); }
  }
  const zurueck = (hash, text) => { const vor = weg[weg.length - 2]; return '<a class="zurueck" href="' + (vor ? esc(vor.hash) : hash) + '">' + I.zurueck + esc(vor ? vor.titel : text) + '</a>'; };
  const recht = (k) => R.recht(S, ich, k);
  const knopf = (a, text, mehr) => { mehr = mehr || {}; return !R.aktion(S, ich, a) ? '' : '<button type="button" class="' + (mehr.k || 'knopf') + '" data-a="' + a + '"' + (mehr.id ? ' data-id="' + esc(mehr.id) + '"' : '') + '>' + (mehr.i || '') + esc(text) + '</button>'; };
  const plus = (a, text, id) => knopf(a, text, { k: 'textknopf', i: I.plus, id: id });

  /* Offen -> In Bearbeitung -> (Freigabe) -> Beauftragt -> Geschlossen. Macht es die Hausverwaltung selbst,
   * entfällt „Beauftragt“. Vom Warten auf die Freigabe erfährt der Mieter nichts. */
  function statusVon(m) {
    const v = R.verwalten(ich);
    if (m.status === 'abgeschlossen') return ['Geschlossen', 'fertig'];
    if (m.rueckfrage) { if (m.rueckfrage.an === ich.id) return ['Rückfrage', 'rot']; if (v) return ['Wartet auf Antwort', '']; }
    if (v && m.notfall && ['beantragt', 'bearbeitung'].includes(m.status)) return ['Notfall', 'rot'];
    if (m.status === 'beantragt') return [m.wieder && v ? 'Wieder offen' : 'Offen', v ? 'rot' : ''];
    if (v && m.terminNeu) return ['Neuer Termin nötig', 'rot'];
    if (v && ohneAntwort(m)) return ['Vermieter anrufen', 'rot'];
    if (m.status === 'beauftragt' && R.arbeitet(ich)) return m.fertig ? ['Erledigt gemeldet', ''] : [m.notfall ? 'Notfall' : 'Zu erledigen', 'rot'];
    if (m.status === 'beauftragt') return m.fertig && v ? ['Erledigt gemeldet', 'rot'] : [v && m.notfall ? 'Notfall, beauftragt' : 'Beauftragt', ''];
    if (m.ungeloest && v) return ['Nicht gelöst', 'rot'];
    if (m.ablehnung && ich.rolle !== 'mieter') return ['Nicht einverstanden', v ? 'rot' : ''];
    if (m.status === 'freigabe' && ich.rolle !== 'mieter') return R.freigeben(S, ich, m) ? ['Freigabe nötig', 'rot'] : ['Wartet auf Freigabe', ''];
    if (ich.rolle !== 'mieter' && (m.angebote || []).some((a) => a.kosten == null)) return ['Angebote angefragt', ''];
    return ['In Bearbeitung', ''];
  }
  /* Antwortet der Vermieter so viele Tage nicht auf die Freigabe, ruft die Hausverwaltung an oder schreibt eine E-Mail. */
  const GEDULD = 3;
  const angefragtAm = (m) => m.angefragt || (m.verlauf.filter((e) => e.text.startsWith('Freigabe beim Vermieter angefragt')).pop() || { zeit: m.zeit }).zeit;
  const ohneAntwort = (m) => m.status === 'freigabe' && angefragtAm(m).slice(0, 10) <= D.tag(-GEDULD);
  const seitWann = (zeit) => { const n = Math.round((alsDatum(heute()) - alsDatum(zeit.slice(0, 10))) / 864e5); return n < 1 ? 'seit heute' : n === 1 ? 'seit gestern' : 'seit ' + n + ' Tagen'; };
  /* Hier muss die Hausverwaltung selbst etwas tun. Wartet sie auf eine Antwort, gehört die Meldung nicht dazu. */
  const dran = (m) => offen(m) && !m.rueckfrage && (m.status === 'beantragt' || !!(m.ablehnung || m.ungeloest || m.fertig || m.terminNeu) || (!!m.notfall && m.status === 'bearbeitung') || ohneAntwort(m));
  /* Ein Notfall, für den noch niemand beauftragt ist. Er steht bei der Hausverwaltung unter Meldungen und To-dos ganz oben, sonst nirgends. */
  const notfaelle = () => (R.verwalten(ich) ? S.meldungen.filter((m) => m.notfall && ['beantragt', 'bearbeitung', 'freigabe'].includes(m.status)).sort((a, b) => (a.zeit < b.zeit ? -1 : 1)) : []);
  const notfallZuerst = (a, b) => (offen(b) && !!b.notfall) - (offen(a) && !!a.notfall) || neuesteZuerst('zeit')(a, b);
  /* Einer führt direkt zur Meldung. Mehrere stehen nur als Zahl da und klappen beim Antippen auf. */
  function notfallBalken() {
    const ms = notfaelle(); if (!ms.length) return '';
    const jetzt1 = '<span class="jetzt">Jetzt bearbeiten</span>', ort = (m) => '<small>' + esc(ortVon(m) + ' · ' + wann(m.zeit)) + '</small>';
    if (ms.length === 1) return '<a class="notfall" href="#/meldung/' + esc(ms[0].id) + '">' + I.achtung + '<span><b>Notfall: ' + esc(ms[0].titel) + '</b>' + ort(ms[0]) + '</span>' + jetzt1 + '</a>';
    return '<details class="notfaelle"><summary class="notfall">' + I.achtung + '<span><b>' + ms.length + ' Notfälle</b></span><span class="jetzt">Ansehen</span></summary>' + liste(ms.map((m) => '<a class="zeile" href="#/meldung/' + esc(m.id) + '">' + zeichen(m.titel) + '<div><b>' + esc(m.titel) + '</b>' + ort(m) + '</div>' + I.weiter + '</a>'), '') + '</details>';
  }
  const ZAHLT = [['vermieter', 'Vermieter'], ['gemeinschaft', 'Eigentümergemeinschaft'], ['mieter', 'Mieter, selbst verschuldet'], ['versicherung', 'Versicherung']];
  const zahltName = (k) => (ZAHLT.find((z) => z[0] === k) || ZAHLT[0])[1];
  /* Je Haus vereinbart, 250 € ist nur der Vorschlag. */
  /* Adresse eines Hauses: alles Pflicht, PLZ und Ort müssen zusammenpassen, und die Karte zeigt vorher, wo es liegt. */
  const HAUSART = (h) => ({ n: 'weg', typ: 'wahl', label: 'Was ist es?', opt: [['ja', 'WEG, die Wohnungen gehören verschiedenen Eigentümern'], ['nein', 'Miethaus, alles gehört einem Eigentümer']], wert: h.weg === false ? 'nein' : 'ja' });
  const ADRESSFELDER = (h) => [HAUSART(h), { n: 'strasse', label: 'Straße', wert: h.strasse, pflicht: true }, { n: 'nr', label: 'Hausnummer', wert: h.nr, pflicht: true }, { n: 'plz', label: 'Postleitzahl', wert: h.plz, pflicht: true, ziffern: true }, { n: 'ort', label: 'Ort', wert: h.ort, pflicht: true, hilfe: 'Wird aus der Postleitzahl übernommen' },
    { n: 'karte', typ: 'html', versteckt: true }, { n: 'trotzdem', typ: 'haken', label: 'Die Adresse stimmt trotzdem', versteckt: true }];
  let plzListe = null;
  const ladePlz = () => (plzListe = plzListe || fetch('plz.json').then((a) => { if (!a.ok) throw new Error(); return a.json(); }).catch(() => { plzListe = null; return null; }));
  const gleicherOrt = (a, b) => { const x = flach(a), y = flach(b); return x === y || x.startsWith(y + ' ') || y.startsWith(x + ' '); };
  function adressHilfe(form) {
    const x = form.elements, zeigKarte = () => { const l = D.karte({ strasse: x.strasse.value.trim(), nr: x.nr.value.trim(), plz: x.plz.value.trim(), ort: x.ort.value.trim() }), box = form.querySelector('[data-feld=karte]'); box.hidden = !l; box.innerHTML = l ? '<p><a class="kontaktweg" href="' + esc(l) + '" target="_blank" rel="noopener noreferrer">' + I.ort + 'In der Karte prüfen</a></p>' : ''; };
    zeigKarte();
    /* Schon beim Tippen: Käme der Kartenknopf erst beim Verlassen des Feldes dazu, rutschte „Anlegen“ unter dem Finger weg. */
    ['strasse', 'nr', 'ort'].forEach((n) => { x[n].oninput = zeigKarte; }); x.plz.oninput = () => adressHilfe(form);
    ladePlz().then((liste1) => {
      const orte = liste1 && liste1[x.plz.value.trim()], ort = orte && orte.split('|')[0];
      if (ort && (!x.ort.value.trim() || x.ort.value === form.dataset.ort)) { x.ort.value = ort; form.dataset.ort = ort; zeigKarte(); }
    });
  }
  async function adressFehler(f, hId) {
    if (!/^\d{5}$/.test(f.plz)) return 'Die Postleitzahl hat fünf Ziffern.';
    if (S.haeuser.some((h) => h.id !== hId && D.adresse(h).toLowerCase() === D.adresse(f).toLowerCase())) return 'Dieses Haus ist schon angelegt.';
    const liste1 = await ladePlz(), orte = liste1 && liste1[f.plz];
    if (!liste1 || f.trotzdem || (orte && orte.split('|').some((o) => gleicherOrt(o, f.ort)))) return;
    blatt.querySelector('[data-feld=trotzdem]').hidden = false;
    return orte ? 'Die Postleitzahl ' + f.plz + ' gehört zu ' + orte.split('|').slice(0, 3).join(', ') + ', nicht zu ' + f.ort + '. Bitte prüfen.' : 'Die Postleitzahl ' + f.plz + ' kennen wir nicht. Bitte prüfen.';
  }
  const freigabeText = (hId) => { const g = R.grenze(S, hId); return g ? 'Bis ' + euro(g) + ' beauftragt die Verwaltung selbst, darüber gibt der Vermieter frei' : 'Der Vermieter gibt alle Kosten frei'; };
  const GRENZFELD = (wert) => ({ n: 'grenze', typ: 'geld', label: 'Freigabe durch den Vermieter bei mehr als (Euro)', wert: wert, pflicht: true, hilfe: 'Bis zu diesem Betrag beauftragt die Hausverwaltung selbst. Bei 0 fragt die App immer.' });
  const zahltFeld = (m, label) => ({ n: 'zahlt', typ: 'wahl', label: label, opt: ZAHLT.filter((z) => m.wohnung || z[0] !== 'vermieter'), wert: m.zahlt || (m.wohnung ? 'vermieter' : 'gemeinschaft') });
  const ungelesen = (m) => (m.neuFuer || []).includes(ich.id);
  const marke = (m) => { if (ungelesen(m)) return nurInfo(m) ? '<span class="status">Neu</span>' : '<span class="status rot">Neue Nachricht</span>'; const s = statusVon(m); const st = '<span class="status ' + s[1] + '">' + esc(s[0]) + '</span>'; return m.status === 'freigabe' && R.verwalten(ich) ? '<span class="stand">' + st + '<small>' + seitWann(angefragtAm(m)) + '</small></span>' : st; };
  /* Steht fest, wann jemand kommt, lesen es alle, die die Meldung sehen. */
  const zeitVon = (m) => { const t = offen(m) && !m.fertig && besuchZu(m); return t ? 'Termin ' + wann(t.start) : wann(m.zeit); };
  /* Firmen ohne Zugang können nichts melden, dann nimmt die Hausverwaltung die Arbeit ab. */
  const ohneApp = (m) => { const p = finde(S.personen, m.auftragnehmer); return !p || !!p.ohneApp; };
  /* Der jüngste Termin zu einem laufenden Auftrag, auch wenn er schon vorbei ist. */
  const terminZu = (m) => (m.status === 'beauftragt' && !m.fertig && !m.terminNeu ? S.termine.filter((t) => t.meldung === m.id).sort(neuesteZuerst('start'))[0] : null);
  /* Wen die Hausverwaltung bei Unklarheiten fragt: wer gemeldet hat oder in der Wohnung wohnt. */
  const gefragter = (m) => { const p = finde(S.personen, m.art === 'auftrag' ? m.von : m.mieter || m.von); return p && ['mieter', 'vermieter'].includes(p.rolle) ? p : null; };
  const notfallHilfe = () => { const v = S.personen.find((p) => p.rolle === 'verwaltung'); return '<p style="margin-top:14px">Bei Gefahr für Menschen zuerst die <a href="tel:112"><b>112</b></a> anrufen. Die Hausverwaltung ist auch am Telefon erreichbar:</p><div class="wege">' + (v ? anrufen(v) : '') + '</div>'; };
  const freigabeMail = (m, p) => '?subject=' + encodeURIComponent('Freigabe nötig: ' + m.titel + ', ' + ortVon(m)) + '&body=' + encodeURIComponent('Guten Tag ' + p.name + ',\n\nfür „' + m.titel + '“ (' + ortVon(m) + ') brauchen wir eine Freigabe über ' + euro(m.kosten) + (m.firma ? ', Firma ' + m.firma : '') + '.\n\nEine kurze Antwort auf diese E-Mail genügt.\n\nViele Grüße\n' + ich.name);
  const zumZusammenlegen = (m) => S.meldungen.filter((x) => x !== m && x.haus === m.haus && offen(x) && x.art === 'schaden').sort((a, b) => klingtWie(m.titel, b) - klingtWie(m.titel, a) || neuesteZuerst('zeit')(a, b));
  /* Angebote sehen nur Hausverwaltung und Vermieter, das günstigste zuerst, offene Anfragen am Ende. */
  function angeboteListe(m) {
    if (!(m.angebote || []).length || !R.kosten(S, ich, m)) return '';
    const v = R.verwalten(ich) && ['bearbeitung', 'freigabe'].includes(m.status), as = m.angebote.slice().sort((a, b) => (a.kosten == null) - (b.kosten == null) || a.kosten - b.kosten);
    return abschnitt('Angebote', liste(as.map((a) => { const d = a.dokument && finde(S.dokumente, a.dokument), id = m.id + '/a:' + a.id;
      return '<div class="kontakt"><div class="angebot"><b>' + esc(a.firma) + '</b><span class="zahl">' + (a.kosten == null ? 'Angefragt' : esc(euro(a.kosten))) + '</span></div><div class="wege">' + (d ? knopf('dokument', 'Ansehen', { id: d.id, k: 'kontaktweg' }) : '') + (v ? (a.kosten == null ? knopf('angebot-eintragen', 'Angebot eintragen', { id: id, k: 'kontaktweg' }) : knopf('bearbeiten', 'Beauftragen', { id: id, k: 'kontaktweg' })) : '') + '</div></div>'; }), ''), v ? plus('angebot-eintragen', 'Angebot', m.id) : '');
  }
  /* Nur wenn eine Firma wegen einer Meldung in eine Wohnung kommt, lohnt eine Bestätigung. Schornsteinfeger und Ablesung stehen fest.
   * Der Termin gilt auch ohne sie; die Hausverwaltung kann sie für den Mieter eintragen. */
  const bestaetigbar = (t) => !!((t.meldung || t.besichtigung) && t.wohnung && t.fuer === 'mieter') && t.start > jetzt() && !(t.besichtigung && !mieterVon(t.wohnung));
  /* Bei einer Besichtigung kommen Fremde in die Wohnung: Sie gilt erst, wenn der Mieter zugestimmt hat. */
  const wartetAufJa = (t) => !!t.besichtigung && bestaetigbar(t) && !t.bestaetigt;
  const bestaetigtText = (t) => { if (!t.bestaetigt) return 'noch nicht bestätigt'; const p = finde(S.personen, t.bestaetigt); return p && p.rolle === 'mieter' ? 'vom Mieter bestätigt' : 'von der Hausverwaltung bestätigt'; };
  const besuchZu = (m) => S.termine.find((t) => t.meldung === m.id && D.terminEnde(t) >= jetzt());
  const meldungZeile = (m) => '<a class="zeile" href="#/meldung/' + esc(m.id) + '">' + zeichen(m.titel) + '<div><b>' + esc(m.titel) + '</b><small>' + esc((ich.rolle === 'mieter' ? (m.wohnung ? istGarage(finde(S.wohnungen, m.wohnung)) ? finde(S.wohnungen, m.wohnung).lage : 'Meine Wohnung' : 'Im Haus') : ortVon(m)) + ' · ' + zeitVon(m)) + '</small></div>' + marke(m) + '</a>';
  /* In Listen steht nur, DASS es Fotos gibt. Zu sehen sind sie nach dem Anklicken. */
  const inWohnung = (p) => !!(p.wohnung || p.wohnungen);
  function protokollZeile(p, mitOrt) {
    const n = p.fotos.length, text = zeichen(p.text) + '<div><b>' + esc(p.text) + '</b><small>' + esc((mitOrt || inWohnung(p) ? ortVon(p) + ' · ' : '') + wann(p.zeit)) + '</small></div>';
    return '<button type="button" class="zeile" data-a="eintrag-zeigen" data-id="' + esc(p.id) + '">' + text + (n ? '<span class="mit-foto">' + I.foto + (n === 1 ? '1 Foto' : n + ' Fotos') + '</span>' : '') + I.weiter + '</button>';
  }
  const termine = (hId) => S.termine.filter((t) => R.termin(S, ich, t) && (!hId || t.haus === hId) && D.terminEnde(t) >= jetzt()).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  /* Mieter und Vermieter sehen an einem frisch eingetragenen Termin „Neu“, bis sie ihn geöffnet haben. */
  const neuFuerMich = (t) => ['mieter', 'vermieter'].includes(ich.rolle) && !!t.angelegt && !(S.gesehen[ich.id] || []).includes(t.id);
  function terminZeile(t, mitHaus) {
    const d = alsDatum(t.start);
    return '<button type="button" class="zeile" data-a="termin" data-id="' + esc(t.id) + '"><span class="tag-blatt" aria-hidden="true"><small>' + esc(d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '')) + '</small>' + d.getDate() + '</span><div><b>' + esc(t.titel) + '</b><small>' + esc((mitHaus && t.haus ? hausName(hausVon(t.haus)) + ' · ' : '') + wann(t.start) + (t.eigen === ich.id ? ' · von mir' : '')) + '</small></div>' + (wartetAufJa(t) ? '<span class="status' + (ich.rolle === 'mieter' ? ' rot">Bitte bestätigen' : '">Wartet auf Mieter') + '</span>' : neuZahl(neuFuerMich(t) ? 1 : 0)) + I.weiter + '</button>';
  }
  const terminListe = (hId, rechts) => abschnitt('Termine', liste(termine(hId).slice(0, hId ? 20 : 8).map((t) => terminZeile(t, !hId)), 'Keine Termine geplant.'), rechts);
  /* Der Mieter sieht an einem frisch abgelegten Dokument „Neu“, bis er es geöffnet hat. Aushänge fürs Haus von vor dem Einzug zählen nicht. */
  const neuesDokument = (d) => ich.rolle === 'mieter' && !!d.neu && !d.meldung && d.von !== ich.id && !(R.hausDokument(d) && ich.seit > d.datum) && !(S.gesehen[ich.id] || []).includes(d.id);
  /* Neues steht im Menü und an der Zeile gleich da: eine Zahl im roten Kreis. */
  const neuZahl = (n) => (n ? '<span class="punkt" role="img" aria-label="' + n + ' neu">' + n + '</span>' : '');
  const dokumentZeile = (d, mitOrt) => '<button type="button" class="zeile" data-a="dokument" data-id="' + esc(d.id) + '">' + I.dokument + '<div><b>' + esc(d.titel) + '</b><small>' + esc((mitOrt ? ortVon(d) + ' · ' : '') + (R.hausDokument(d) && !d.titel.startsWith(d.art) ? d.art + ' · ' : '') + datum(d.datum) + (d.von === ich.id ? ' · von mir' : '')) + '</small></div>' + neuZahl(neuesDokument(d) ? 1 : 0) + '</button>';
  function todoZeile(t, mitHaus) {
    const spaet = t.faellig < heute(), l = leistungVon(t);
    return '<div class="zeile">' + (l && l.termin ? '<span class="abhaken">' + I.kalender + '</span>' : '<button type="button" class="abhaken" data-a="todo-fertig" data-id="' + esc(t.id) + '" aria-label="' + esc(t.text) + ' erledigt"><span>' + I.haken + '</span></button>') + (R.verwalten(ich) ? '<a class="ziel" href="#/todo/' + esc(t.id) + '">' : '<button type="button" class="ziel" data-a="arbeit-zeigen" data-id="' + esc(t.id) + '">') + '<b>' + esc(t.text) + '</b><small>' + (mitHaus ? esc(hausName(hausVon(t.haus))) + ' · ' : '') + '<span class="' + (spaet ? 'rot-text' : '') + '">' + esc((spaet ? 'Überfällig seit ' : '') + wann(t.faellig)) + '</span> · ' + esc(rhythmusText(t.rhythmus)) + (t.foto ? ' · mit Foto' : '') + (R.verwalten(ich) && t.fuer === 'hausmeister' && hausVon(t.haus).hausmeister ? ' · Hausmeister' : '') + '</small>' + (R.verwalten(ich) ? '</a>' : '</button>') + I.weiter + '</div>';
  }
  /* Was das ganze Haus betrifft und von anderen kommt, ist Sache der Hausverwaltung.
   * Vermieter und Mieter erfahren davon, aber leise und ohne Status, der nach Handeln aussieht. */
  const nurInfo = (m) => !R.verwalten(ich) && !m.wohnung && m.von !== ich.id && m.mieter !== ich.id && !betrifft(m);
  const betrifft = (m) => (m.auch || []).some((x) => x.wer === ich.id);
  const kuemmert = (m) => (m.status === 'beantragt' ? 'Die Hausverwaltung ist informiert' : 'Die Hausverwaltung kümmert sich');
  const infoZeile = (m) => '<a class="zeile" href="#/meldung/' + esc(m.id) + '">' + zeichen(m.titel) + '<div><b>' + esc(m.titel) + '</b><small>' + esc((ich.rolle === 'mieter' ? '' : ortVon(m) + ' · ') + zeitVon(m)) + '</small></div>' + marke(m) + '</a>';
  const infoListe = () => { const ms = meldungen().filter((m) => nurInfo(m) && offen(m)); return ms.length ? abschnitt('Im Haus', liste(ms.map(infoZeile), '')) : ''; };
  /* Stehen mehrere Status in einer Liste, wird die Spaltenüberschrift zum Filter. Er gilt, bis die Seite wechselt. */
  let statusFilter = {};
  const filterFeld = (titel, was, alle, wahl) => '<select class="filter" data-filter="' + esc(titel) + '" aria-label="' + esc(titel) + ' nach ' + was + ' filtern"><option value="">' + was + ': alle</option>' + alle.map((a) => '<option' + (a === wahl ? ' selected' : '') + '>' + esc(a) + '</option>').join('') + '</select>';
  function meldungsListe(titel, ms, leer) {
    const alle = [...new Set(ms.map((m) => statusVon(m)[0]))], wahl = alle.includes(statusFilter[titel]) ? statusFilter[titel] : '';
    const rechts = alle.length > 1 ? filterFeld(titel, 'Status', alle, wahl) : ms.length ? '<span class="spalte">Status</span>' : '';
    return abschnitt(titel, liste(ms.filter((m) => !wahl || statusVon(m)[0] === wahl).map(meldungZeile), leer), rechts);
  }
  const angaben = (paare) => '<dl class="angaben">' + paare.filter(Boolean).map((p) => '<div' + (p[2] ? ' class="summe"' : '') + '><dt>' + esc(p[0]) + '</dt><dd>' + esc(p[1]) + '</dd></div>').join('') + '</dl>';
  const personAngaben = (p) => angaben([['Name', p.name], p.haushalt ? ['Haushalt', haushaltName(p)] : null, ['Geboren am', datum(p.geboren)], ['Telefon', p.tel || 'nicht angegeben'], ['E-Mail', p.mail || 'nicht angegeben'], ['Mietbeginn', datum(p.seit)], ['Kaltmiete', euro(p.kalt)], ['Nebenkosten', euro(p.neben)], ['Miete gesamt', euro(p.kalt + p.neben), 1], ['Kaution', euro(p.kaution)]]);

  /* Wen die Hausverwaltung jetzt anrufen kann: wer zuletzt da war, dann der passende Beruf, wer für das Haus zuständig ist, zuerst.
   * `was` ist eine Meldung oder ein To-do, `tun(p)` der Knopf dazu. */
  function kontakteFuer(was, tun, zuletzt) {
    const b = berufeFuer(was), da = (p) => zuletzt && zuletzt.find((x) => x.handwerker === p.id), rang = (p) => (b.includes(p.beruf) ? b.indexOf(p.beruf) : 99) * 4 + (da(p) === (zuletzt || [])[0] && da(p) ? 0 : da(p) ? 1 : (p.haeuser || []).includes(was.haus) ? 2 : 3);
    const alle = S.personen.filter((p) => p.rolle === 'handwerker').sort((x, y) => rang(x) - rang(y) || firmaVon(x).localeCompare(firmaVon(y), 'de'));
    const zeile = (p) => '<div class="kontakt"><a class="ziel" href="#/personal/' + esc(p.id) + '"><b>' + esc(firmaVon(p)) + '</b><small>' + esc([rolleVon(p), p.firma && p.name !== p.firma ? p.name : ''].filter(Boolean).join(' · ')) + '</small></a><div class="wege">' + anrufen(p) + mailen(p) + tun(p) + '</div></div>';
    const passt = alle.filter((p) => b.includes(p.beruf) || da(p)), rest = alle.filter((p) => !passt.includes(p));
    return abschnitt('Handwerker', (passt.length ? liste(passt.map(zeile), '') : '<p class="leer">Kein passender Kontakt gefunden.</p>') + (rest.length ? '<details class="weitere"><summary>Alle anderen Handwerker</summary>' + liste(rest.map(zeile), '') + '</details>' : ''), plus('handwerker', 'Anlegen'));
  }
  /* Wann der Besuch stattfinden soll: rund um den Jahrestag des letzten, je zwei Wochen davor und danach.
   * Die Hausverwaltung kann den Zeitraum ändern. Ist er schon vorbei, eilt es. */
  function zeitraum(t) {
    const z = t.zeitraum || { von: D.plusTage(t.faellig, D.VORLAUF - 14), bis: D.plusTage(t.faellig, D.VORLAUF + 14) };
    return z.bis <= heute() ? null : { von: z.von < heute() ? heute() : z.von, bis: z.bis };
  }
  /* Was genau passiert: was die Hausverwaltung selbst dazu geschrieben hat, sonst die allgemeine Erklärung. */
  function erklaerung(x) {
    const titel = x.titel || x.text || '', dazu = S.todos.find((t) => t.haus === x.haus && t.info && (t.id === x.id || t.id === x.todo || terminTitel(t) === titel));
    const e = D.ERKLAERT.find((z) => z[0].test(titel)) || [];
    return { was: x.info || (dazu && dazu.info) || e[1] || '', pruefen: e[2] || '' };
  }
  const terminTitel = (t) => { const l = leistungVon(t); return l && l.termin ? l.name : t.text; };

  /* Protokoll heißt: anstehende Arbeiten und Erledigtes, beide als gleiche Zeilen. Termine stehen immer für sich davor.
   * Für den Vermieter getrennt nach eigenen Wohnungen und Haus. */
  const teil = (titel, zeilen, leer) => '<h3 class="teil">' + titel + '</h3>' + liste(zeilen, leer);
  const protokollAbschnitt = (titel, offene, fertige) => abschnitt(titel, teil('Anstehende Arbeiten', offene, 'Gerade steht nichts an.') + teil('Erledigt', fertige, 'Noch nichts erledigt.'));
  const termineIn = (titel, hId, n, f, leer) => { const ts = termine(hId).filter(f).slice(0, n); return ts.length || leer ? abschnitt(titel, liste(ts.map((t) => terminZeile(t, !hId)), leer)) : ''; };
  function inWohnungen(hId, n) {
    const im = (x) => inWohnung(x) && (!hId || x.haus === hId);
    return termineIn('Termine in den Wohnungen', hId, n, (t) => t.wohnung, '') +
      protokollAbschnitt('Wohnungsprotokoll', meldungen().filter((m) => im(m) && offen(m) && (hId || !R.freigeben(S, ich, m))).map(meldungZeile), protokoll(im).slice(0, n).map((p) => protokollZeile(p, true)));
  }
  /* Regelmäßige Arbeiten der nächsten zwei Wochen, zum Beispiel die Treppenhausreinigung. */
  const geplant = (hId) => S.todos.filter((t) => (leistungVon(t) || {}).hausmeister && (hId ? t.haus === hId : R.haus(S, ich, t.haus)) && t.faellig >= heute() && t.faellig <= D.tag(14)).sort((a, b) => (a.faellig < b.faellig ? -1 : 1));
  const geplantZeile = (t, mitHaus) => '<button type="button" class="zeile" data-a="arbeit-zeigen" data-id="' + esc(t.id) + '">' + zeichen(t.text) + '<div><b>' + esc(t.text) + '</b><small>' + esc((mitHaus ? hausName(hausVon(t.haus)) + ' · ' : '') + wann(t.faellig)) + '</small></div>' + I.weiter + '</button>';
  /* Arbeiten außerhalb der Wohnungen: gut zu wissen, aber für Mieter und Vermieter kein Termin. */
  const infoTermine = (hId) => S.termine.filter((t) => t.fuer === 'info' && !t.meldung && (hId ? t.haus === hId : R.haus(S, ich, t.haus)) && D.terminEnde(t) >= jetzt()).sort((a, b) => (a.start < b.start ? -1 : 1));
  function hausprotokoll(hId, n, ohne) {
    const im = (x) => !inWohnung(x) && (!hId || x.haus === hId);
    return protokollAbschnitt('Hausprotokoll', meldungen().filter((m) => im(m) && offen(m) && !(ohne || []).includes(m)).map((m) => (nurInfo(m) ? infoZeile(m) : meldungZeile(m))).concat(infoTermine(hId).map((t) => geplantZeile({ id: t.id, haus: t.haus, text: t.titel, faellig: t.start }, !hId)), geplant(hId).map((t) => geplantZeile(t, !hId))), protokoll(im).slice(0, n).map((p) => protokollZeile(p, !hId)));
  }
  const imHaus = (hId, n) => termineIn('Termine', hId, n, (t) => !t.wohnung, 'Keine Termine geplant.') + hausprotokoll(hId, n);
  /* Die Arbeit des Hausmeisters: für alle seine Häuser oder für eines. */
  function arbeit(hId) {
    const hier = (x) => !hId || x.haus === hId, liste1 = (titel, f, leer) => { const ts = todos((t) => hier(t) && f(t)); return ts.length || leer ? abschnitt(titel, liste(ts.map((t) => todoZeile(t, !hId)), leer)) : ''; };
    return '<div class="spalten"><div>' + meldungsListe('Aufträge', meldungen().filter((m) => hier(m) && offen(m)), 'Keine Aufträge.') + liste1('Überfällig', (t) => t.faellig < heute(), '') + liste1('Heute', (t) => t.faellig === heute(), 'Für heute ist alles erledigt.') +
      liste1('Demnächst', (t) => t.faellig > heute() && t.faellig <= D.tag(30), 'Nichts geplant.') + '</div><div>' + terminListe(hId) + abschnitt('Hausprotokoll', liste(protokoll(hier).slice(0, 15).map((p) => protokollZeile(p, !hId)), 'Noch nichts eingetragen.')) + '</div></div>';
  }
  const protokoll = (filter) => S.protokoll.filter((p) => R.protokoll(S, ich, p) && (!filter || filter(p))).sort(neuesteZuerst('zeit'));
  /* Der Termin passt dem Mieter nicht oder ist geplatzt: Bis ein neuer steht, ist das ein To-do der Hausverwaltung. */
  const terminOffen = () => (R.verwalten(ich) ? S.meldungen.filter((m) => offen(m) && m.terminNeu) : []);
  /* Was heute zu tun ist: Überfälliges, Heutiges, offene Notfälle und fehlende Termine. */
  const jetztZuTun = (hId) => todos((t) => t.faellig <= heute()).concat(notfaelle(), terminOffen()).filter((x) => !hId || x.haus === hId);
  /* Ein abgelaufener Aushang bleibt nur bei der Hausverwaltung stehen. */
  const dokumente = (filter) => S.dokumente.filter((d) => R.dokument(S, ich, d) && !(d.aushang && d.bis && d.bis < heute() && !R.verwalten(ich)) && (!filter || filter(d))).sort(neuesteZuerst('datum'));
  const todos = (filter) => S.todos.filter((t) => R.todo(S, ich, t) && (!filter || filter(t))).sort((a, b) => (a.faellig < b.faellig ? -1 : a.faellig > b.faellig ? 1 : 0));

  /* Das Protokoll der Firma hängt direkt am Besuch. Es ist freiwillig und lässt sich nachreichen. */
  function vorOrtProtokoll(m, x) {
    const d = x.dokument && finde(S.dokumente, x.dokument);
    if (d) return R.dokument(S, ich, d) ? '<button type="button" class="textknopf" data-a="dokument" data-id="' + esc(d.id) + '">' + I.dokument + esc(d.titel) + '</button>' : '';
    return x.vorort && R.verwalten(ich) ? plus('vor-ort-protokoll', 'Protokoll', m.id + '/' + x.id) : '';
  }
  const unterlagen = (m) => dokumente((d) => d.meldung === m.id);
  /* Ordner: Kennung, Titel, Symbol, Art beim Hochladen. Zum Mietvertrag gehört alles, was ihn ergänzt. */
  const VERTRAG = ['Mietvertrag', 'Nachtrag zum Mietvertrag', 'Kaution', 'Übergabeprotokoll'];
  const ORDNER = [['mietvertrag', 'Mietvertrag', I.vertrag, 'Mietvertrag'], ['jahresabrechnung', 'Jahresabrechnung', I.abrechnung, 'Jahresabrechnung'], ['sonstige', 'Sonstige Dokumente', I.ordner, 'Sonstiges']];
  const ordnerVon = (d) => (VERTRAG.includes(d.art) ? 'mietvertrag' : d.art === 'Jahresabrechnung' ? 'jahresabrechnung' : 'sonstige');
  const ordnerInhalt = (o, bereich) => dokumente((d) => !R.hausDokument(d) && ordnerVon(d) === o && (!bereich || (d.wohnung === bereich && !frueherZu(d))));
  /* Gilt dauerhaft und steht beim Mieter unter „Allgemeine Dokumente“, alles andere unter „Aktuelle“. */
  const DAUERHAFT = ['Hausordnung', 'Brandschutz'];
  const istVertrag = (d) => ['Verwaltervertrag', 'Teilungserklärung'].includes(d.art);
  const hausDokumente = (hId) => { const ds = dokumente((d) => R.hausDokument(d) && d.haus === hId); return ds.filter(istVertrag).concat(ds.filter((d) => !istVertrag(d))); };
  /* Das Abrechnungsjahr, nicht das Jahr der Zustellung. */
  const jahrVon = (d) => +(d.jahr || (/\b20\d\d\b/.exec(d.titel) || [d.datum.slice(0, 4)])[0]);
  /* Eine Liste mit der Art an jeder Zeile. Was zu einer Maßnahme gehört, etwa mehrere Angebote fürs Dach, steht zusammen. */
  function hausAblage(hId) {
    const ds = hausDokumente(hId), titel = 'Dokumente', arten = [...new Set(ds.map((d) => d.art))].sort(), wahl = arten.includes(statusFilter[titel]) ? statusFilter[titel] : '';
    const da = ds.filter((d) => !wahl || d.art === wahl), ohne = da.filter((d) => !d.thema), themen = [...new Set(da.filter((d) => d.thema).map((d) => d.thema))];
    return (ds.length > 4 && arten.length > 1 ? '<div class="filterzeile">' + filterFeld(titel, 'Art', arten, wahl) + '</div>' : '') +
      (ohne.length || !themen.length ? liste(ohne.map((d) => dokumentZeile(d)), 'Noch keine. Zum Beispiel eine Bekanntmachung oder ein Angebot.') : '') +
      themen.map((t) => teil(esc(t), da.filter((d) => d.thema === t).map((d) => dokumentZeile(d)), '')).join('');
  }
  /* Die vollständige Liste für viele Häuser: suchen und filtern wie bei den Rechnungen. */
  let dokumentSuche = '';
  const ablageLink = (n, hId, wId) => '<a class="kontaktweg" href="#/ablage' + (hId ? '/' + esc(hId) + (wId ? '/' + esc(wId) : '') : '') + '">' + I.dokument + 'Alle Dokumente (' + n + ')</a>';
  /* Frühere Mietverhältnisse stehen an der Wohnung oder Garage. Dokumente und Meldungen gehören dazu, wenn der Mieter daran steht,
   * alles ohne Namen nach dem Datum. So bleibt die Seite der Wohnung beim jetzigen Mieter und trotzdem geht nichts verloren. */
  const frueherVon = (w) => (w && w.frueher) || [];
  const mieterZu = (x) => x.mieter || ((finde(S.personen, x.von) || {}).rolle === 'mieter' ? x.von : '');
  function istAusZeit(f, x) {
    const wer = mieterZu(x), da = mieterVon(x.wohnung), tag = (x.datum || x.zeit).slice(0, 10);
    if (wer && wer !== f.mieter) return false;
    /* Wohnt dieselbe Person wieder hier, entscheidet auch das Datum. */
    return (wer && !(da && da.id === wer)) || (tag >= f.von && tag <= f.bis);
  }
  const frueherZu = (x) => (x.wohnung ? frueherVon(finde(S.wohnungen, x.wohnung)).find((f) => istAusZeit(f, x)) : undefined);
  const mieterAm = (d) => { const f = frueherZu(d); return finde(S.personen, d.mieter) || (d.wohnung && !d.meldung ? (f ? finde(S.personen, f.mieter) : mieterVon(d.wohnung)) : null); };
  const zeitraumText = (f) => 'Mieter von ' + datum(f.von) + ' bis ' + datum(f.bis);
  /* Eingeklappt unter allem anderen: gebraucht wird es selten, dann aber vollständig. */
  const fruehereMieter = (w) => (frueherVon(w).length ? '<section><details class="weitere"><summary>Frühere Mieter (' + frueherVon(w).length + ')</summary>' + liste(frueherVon(w).slice().sort((a, b) => (a.bis < b.bis ? 1 : -1)).map((f) => '<a class="zeile" href="#/frueher/' + esc(w.id) + '/' + esc(f.id) + '">' + I.person + '<div><b>' + esc(f.name) + '</b><small>' + esc(zeitraumText(f)) + '</small></div>' + I.weiter + '</a>'), '') + '</details></section>' : '');
  /* Hält fest, was beim Ende eines Mietverhältnisses galt. Die Person selbst bleibt ebenfalls erhalten. */
  function merkeFrueher(w, p, mehr) {
    const x = istGarage(w) ? w.vertrag : p;
    w.frueher = frueherVon(w).concat(Object.assign({ id: neueId('f'), mieter: p.id, name: p.name, von: x.seit, bis: heute(), kalt: istGarage(w) ? x.miete : p.kalt, neben: istGarage(w) ? 0 : p.neben, kaution: istGarage(w) ? 0 : p.kaution, druecker: istGarage(w) ? x.druecker : undefined }, mehr));
  }
  function ablageAuswahl(hId, wId) {
    const alle = dokumente(), f = statusFilter, haus = f['d-haus'] === undefined ? hId || '' : f['d-haus'], imHaus1 = alle.filter((d) => !haus || d.haus === haus);
    const ws = einheitenMit(imHaus1), os = ordnerListe((o) => !haus || o.haus === haus), w0 = f['d-wohnung'] === undefined ? wId || '' : f['d-wohnung'], fs = [].concat(...ws.map((id) => frueherVon(finde(S.wohnungen, id)).map((x) => [x, id]))), wohnung = w0 === 'haus' || ws.includes(w0) || os.some((o) => o.id === w0) || fs.some((x) => x[0].id === w0) ? w0 : '';
    const arten = [...new Set(alle.map((d) => d.art))].sort((a, b) => a.localeCompare(b, 'de')), jahre = [...new Set(alle.map(jahrVon))].sort((a, b) => b - a).map(String), art = f['d-art'] || '', jahr = f['d-jahr'] || '';
    const worte = flach(dokumentSuche).split(/\s+/).filter(Boolean), text = (d) => flach([d.titel, d.art, d.thema || '', (mieterAm(d) || { name: '' }).name, ortVon(d), jahrVon(d), d.ordner ? (finde(S.ordner, d.ordner) || { name: '' }).name + ' ' + ((finde((finde(S.ordner, d.ordner) || { bewerber: [] }).bewerber, d.bewerber) || { name: '' }).name) : ''].join(' '));
    const ds = imHaus1.filter((d) => (!wohnung || (wohnung === 'haus' ? R.hausDokument(d) : d.ordner === wohnung || (frueherZu(d) ? frueherZu(d).id === wohnung : d.wohnung === wohnung))) && (!art || d.art === art) && (!jahr || String(jahrVon(d)) === jahr) && (!worte.length || (() => { const t = text(d); return worte.every((x) => t.includes(x)); })()));
    return { alle: alle, haus: haus, ws: ws, os: os, fs: fs, wohnung: wohnung, arten: arten, art: art, jahre: jahre, jahr: jahr, ds: ds };
  }
  const einheitenMit = (ds) => S.wohnungen.filter((w) => ds.some((d) => d.wohnung === w.id)).map((w) => w.id);
  /* Unter der Bezeichnung steht, zu wem und wohin es gehört, damit zwei Mietverträge nicht gleich aussehen. */
  const ablageZeile = (d) => { const p = mieterAm(d), o = d.ordner && finde(S.ordner, d.ordner), b = o && finde(o.bewerber, d.bewerber); return '<button type="button" class="zeile" data-a="dokument" data-id="' + esc(d.id) + '">' + I.dokument + '<div><b>' + esc(d.titel) + '</b><small>' + esc([p ? p.name + (frueherZu(d) ? ' (früher)' : '') : b ? b.name : '', o ? o.name : ortVon(d), d.titel.startsWith(d.art) ? '' : d.art].filter(Boolean).join(' · ')) + '</small></div><span class="spalte">' + esc(datum(d.datum)) + '</span></button>'; };
  function ablageListe(a) {
    const hs = [...new Set(a.ds.map((d) => d.haus))].map(hausVon).filter(Boolean).sort((x, y) => hausName(x).localeCompare(hausName(y), 'de'));
    return '<p class="leise" role="status">' + (a.ds.length === 1 ? '1 Dokument' : a.ds.length + ' Dokumente') + '</p>' + (hs.length ? hs.map((h) => abschnitt(hausName(h), liste(a.ds.filter((d) => d.haus === h.id).map(ablageZeile), ''))).join('') : '<p class="leer">Nichts gefunden. Vielleicht hilft ein kürzeres Wort oder ein Filter weniger.</p>');
  }
  /* Je Haus links die Mieter, rechts was für das ganze Haus gilt. Angebote und Aushänge stehen darunter. */
  /* Nur Dokumente; die Rechnungen haben ihren eigenen Menüpunkt. */
  const dokumenteJeMieter = () => seite('Dokumente', 'Links die Mieter/innen, rechts das Haus', dokumente().length ? '<a class="knopf" href="#/ablage">' + I.suche + 'Alle Dokumente suchen</a>' : '') + meineHaeuser().map((h) => abschnitt(hausName(h), '<div class="spalten"><div>' +
    teil('Mieter/innen', wohnungen(h.id).concat(garagen(h.id)).filter((w) => R.meine(S, ich, w.id) && (mieterVon(w.id) || ordnerZu(w).length)).map((w) => { const p = mieterVon(w.id), os = ordnerZu(w); return '<a class="zeile" href="#/dokumente/alle/' + esc(w.id) + '">' + (istGarage(w) ? garageBild : p ? haushaltBild(p) : I.ordner) + '<div><b>' + esc(p ? p.name : 'Zurzeit frei') + '</b><small>' + esc([w.lage].concat(os.map((o) => o.name)).join(' · ')) + '</small></div>' + neuZahl(os.filter(neuerOrdner).length) + I.weiter + '</a>'; }), 'Zurzeit kein Mieter.') + '</div><div>' +
    teil('Haus', ordnerListe((o) => o.haus === h.id && !o.wohnung).map(ordnerZeile).concat(termine(h.id).filter(istVersammlung).map(vollmachtZeile).concat(hausDokumente(h.id).filter((d) => !d.thema && d.art !== 'Bekanntmachung').map((d) => dokumentZeile(d))).slice(0, 5)), 'Noch keine Dokumente.') + aushaenge(h.id) + '</div></div><div class="wege">' + ablageLink(dokumente((d) => d.haus === h.id).length, h.id) + '</div>', plus('haus-dokument', 'Dokument', h.id))).join('');
  /* Angebote zu einer Maßnahme stehen zusammen, das Neueste zuerst. */
  const aushaenge = (hId) => { const ds = hausDokumente(hId), themen = [...new Set(ds.filter((d) => d.thema).map((d) => d.thema))], bekannt = ds.filter((d) => d.art === 'Bekanntmachung').slice(0, 3); return themen.map((t) => teil(esc(t), ds.filter((d) => d.thema === t).map((d) => dokumentZeile(d)), '')).join('') + (bekannt.length ? teil('Bekanntmachungen', bekannt.map((d) => dokumentZeile(d)), '') : ''); };
  /* Frei benannte Ordner, die die Hausverwaltung für einen Vermieter anlegt, zum Beispiel „Vermietung Februar 2027“.
   * Mit einer Wohnung daran ist es eine Neuvermietung: Dann stehen darin auch die Bewerber und die Empfehlung. */
  const ordnerListe = (filter) => S.ordner.filter((o) => R.ordner(S, ich, o) && (!filter || filter(o))).sort(neuesteZuerst('datum'));
  const inOrdner = (o) => dokumente((d) => d.ordner === o.id);
  const neuerOrdner = (o) => ich.rolle === 'vermieter' && !(S.gesehen[ich.id] || []).includes(o.id);
  const ordnerStand = (o) => { const n = inOrdner(o).length, b = o.bewerber.length; return (b ? b + ' Bewerber · ' : '') + (n === 1 ? '1 Dokument' : n + ' Dokumente'); };
  /* Ein Ordner gehört zu einer Wohnung oder zum ganzen Haus und steht dort bei den Dokumenten. */
  const ordnerZu = (w) => ordnerListe((o) => o.wohnung === w.id);
  const ordnerZeile = (o) => '<a class="zeile" href="#/ordner/' + esc(o.id) + '">' + I.ordner + '<div><b>' + esc(o.name) + '</b><small>' + esc((R.verwalten(ich) ? 'Für ' + (finde(S.personen, o.vermieter) || { name: '' }).name + ' · ' : '') + ordnerStand(o)) + '</small></div>' + neuZahl(neuerOrdner(o) ? 1 : 0) + I.weiter + '</a>';
  const istVersammlung = (t) => !t.eigen && t.titel === 'Eigentümerversammlung' && ['vermieter', 'verwaltung'].includes(ich.rolle);
  const vollmachtZeile = (t) => '<button type="button" class="zeile" data-a="vollmacht" data-id="' + esc(t.id) + '">' + I.dokument + '<div><b>Vollmacht für die Eigentümerversammlung</b><small>' + esc('Am ' + datum(t.start) + ' · fertig ausgefüllt zum Unterschreiben') + '</small></div></button>';
  /* Schreibt einen Absatz mit Zeilenumbruch und gibt zurück, wie weit die Seite danach beschrieben ist. */
  const stift = document.createElement('canvas').getContext('2d');
  function pdfAbsatz(aus, y, text, o) {
    o = Object.assign({ g: 11, x: 62, ab: 8 }, o); stift.font = (o.fett ? 'bold ' : '') + o.g + 'px Helvetica, Arial, sans-serif'; y -= o.ab;
    let z = ''; const raus = () => { y -= o.g * 1.4; aus.push({ t: z, x: o.x, y: Math.round(y * 10) / 10, g: o.g, fett: o.fett }); };
    text.split(' ').forEach((w) => { const n = z ? z + ' ' + w : w; if (z && stift.measureText(n).width > 533 - o.x) { raus(); z = w; } else z = n; }); raus();
    return y;
  }
  /* Die Tagesordnung ist ein Dokument des Hauses und hängt über `termin` an der Versammlung. */
  const tagesordnungVon = (t) => S.dokumente.find((d) => d.termin === t.id && R.dokument(S, ich, d));
  const punkteListe = (d) => '<ol class="punkte">' + d.punkte.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>';
  function tagesordnungPdf(d) {
    const t = finde(S.termine, d.termin) || d.versammlung, v = S.personen.find((p) => p.rolle === 'verwaltung') || {}, aus = [];
    let y = pdfAbsatz(aus, 772, 'Tagesordnung der Eigentümerversammlung', { g: 18, fett: true, ab: 0 });
    y = pdfAbsatz(aus, y, 'Wohnungseigentümergemeinschaft ' + D.adresse(hausVon(d.haus)), { ab: 4 });
    y = pdfAbsatz(aus, y, alsDatum(t.start).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + t.start.slice(11, 16) + ' Uhr', { ab: 18, fett: true });
    if (t.ort) y = pdfAbsatz(aus, y, t.ort, { ab: 0 });
    y -= 12;
    d.punkte.forEach((x, i) => { aus.push({ t: i + 1 + '.', x: 62, y: Math.round((y - 8 - 15.4) * 10) / 10, g: 11 }); y = pdfAbsatz(aus, y, x, { x: 88 }); });
    y = pdfAbsatz(aus, y, 'Hausverwaltung: ' + [v.firma || v.name, v.anschrift, v.mail].filter(Boolean).join(', '), { g: 9, ab: 30 });
    pdfAbsatz(aus, y, stempel(), { g: 9, ab: 2 });
    return D.pdf('Tagesordnung der Eigentümerversammlung', aus);
  }
  /* Jede Datei trägt den Zeitpunkt im Namen und unten auf jeder Seite. Herunterladen oder teilen entscheidet der Knopf. */
  const stempel = () => 'Stand ' + datum(heute()) + ', ' + jetzt().slice(11) + ' Uhr' + (MUSTER ? ' · ' + MUSTER : '');
  let teilen = false;
  const alsDatei = (bytes, name) => gibAus(new File([bytes], name.replace(/\.pdf$/, '-' + jetzt().replace('T', '-').replace(':', '') + '.pdf'), { type: 'application/pdf' }));
  function gibAus(datei) {
    if (teilen && navigator.canShare && navigator.canShare({ files: [datei] })) { navigator.share({ files: [datei], title: datei.name }).catch((e) => { if (e.name !== 'AbortError') laden(datei); }); return; }
    laden(datei); if (teilen) hinweis('Teilen kann dieser Browser nicht. Die Datei liegt jetzt bei den Downloads.');
  }
  const laden = (datei) => { const url = URL.createObjectURL(datei), l = document.createElement('a'); l.href = url; l.download = datei.name; l.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  /* Zwei Symbole, überall gleich: herunterladen und teilen. */
  const werkzeuge = (a, id) => (!R.aktion(S, ich, a) ? '' : '<span class="werkzeuge"><button type="button" data-a="' + a + '" data-id="' + esc(id) + '" aria-label="Herunterladen" title="Herunterladen">' + I.laden + '</button><button type="button" data-a="teilen" data-id="' + esc(a + '|' + id) + '" aria-label="Teilen" title="Teilen">' + I.teilen + '</button></span>');
  const dateiname = (text) => text.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[^A-Za-z0-9]+/g, '-');
  /* Die Vollmacht für genau eine Versammlung. Nach § 25 Abs. 3 WEG genügt Textform, die Unterschrift ist trotzdem vorgesehen.
   * Bei der eigenen Entlastung darf die Verwaltung nicht selbst abstimmen, deshalb der Satz zur Untervollmacht. */
  function vollmachtPdf(t, wer, bevoll) {
    const h = hausVon(t.haus), aus = [], L = 62, RAND = 533;
    const eigene = S.wohnungen.filter((w) => w.haus === t.haus && w.vermieter === wer.id).map((w) => w.lage), mitGarage = garagen(t.haus).some((w) => w.vermieter === wer.id), v = S.personen.find((p) => p.rolle === 'verwaltung') || {};
    let y = 772;
    const absatz = (text, o) => { y = pdfAbsatz(aus, y, text, o); };
    const feld = (name, wert) => { y -= 23; aus.push({ t: name, x: L, y: y, g: 11 }); if (wert) { const y0 = y; y += 11 * 1.4; absatz(wert, { x: 190, ab: 0, fett: true }); if (y > y0) y = y0; } else aus.push({ linie: [190, y - 3, RAND] }); };
    absatz('Vollmacht für die Eigentümerversammlung', { g: 18, fett: true, ab: 0 });
    absatz('Wohnungseigentümergemeinschaft ' + D.adresse(h), { ab: 4 });
    absatz('Eigentümer', { fett: true, g: 12, ab: 18 }); feld('Name', wer.name); feld('Anschrift', wer.anschrift); feld(mitGarage ? 'Einheiten' : eigene.length === 1 ? 'Wohnung' : 'Wohnungen', eigene.join(', '));
    absatz('Bevollmächtigt wird', { fett: true, g: 12, ab: 18 }); feld('Name', bevoll.name); feld('Anschrift', bevoll.anschrift);
    absatz('Ich bevollmächtige die genannte Person, mich in der Eigentümerversammlung am ' + alsDatum(t.start).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' um ' + t.start.slice(11, 16) + ' Uhr' + (t.ort ? ' (' + t.ort + ')' : '') + ' zu vertreten und dort für mich abzustimmen. Sie darf alle Erklärungen abgeben, die zur Tagesordnung gehören.', { ab: 20 });
    absatz('Die Vollmacht gilt nur für diese Versammlung. Ich kann sie jederzeit widerrufen.', {});
    if (bevoll.verwaltung) absatz('Über ihre eigene Entlastung stimmt die Hausverwaltung nicht selbst ab. Sie darf dafür einem anderen Eigentümer Untervollmacht erteilen.', {});
    absatz('Weisungen (freiwillig)', { fett: true, g: 12, ab: 18 }); absatz('Zum Beispiel: Punkt 3 der Tagesordnung ablehnen', { g: 9, ab: 0 });
    for (let i = 0; i < 3; i++) { y -= 24; aus.push({ linie: [L, y, RAND] }); }
    y -= 58; aus.push({ linie: [L, y, 270] }, { linie: [300, y, RAND] }, { t: 'Ort, Datum', x: L, y: y - 13, g: 9 }, { t: 'Unterschrift ' + wer.name, x: 300, y: y - 13, g: 9 }); y -= 24;
    absatz('Bitte vor der Versammlung zurück an: ' + [v.firma || v.name, v.anschrift, v.mail].filter(Boolean).join(', ') + '. Die Gemeinschaftsordnung kann einschränken, wer Eigentümer vertreten darf.', { g: 9, ab: 6 });
    absatz(stempel(), { g: 9, ab: 2 });
    return D.pdf('Vollmacht für die Eigentümerversammlung', aus.map((e) => (e.linie ? { linie: e.linie.map((n) => Math.round(n * 10) / 10) } : Object.assign(e, { y: Math.round(e.y * 10) / 10 }))));
  }
  /* Rechnungen des Vermieters: gesammelt auf einer Seite, von jedem Haus aus schon nach dem Haus gefiltert. */
  const meineRechnungen = (hId) => S.rechnungen.filter((r) => R.rechnung(S, ich, r) && (!hId || r.haus === hId)).sort(neuesteZuerst('datum'));
  /* Der Vermieter sieht bei Rechnungen für das ganze Haus den Betrag, der auf seine Wohnungen entfällt. */
  const nennerVon = (hId) => hausVon(hId).nenner || 1000;
  const zahl2 = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 2, useGrouping: false });
  const anteilText = (mea, hId) => zahl2(mea) + '/' + zahl2(nennerVon(hId)) + ' (' + (mea / nennerVon(hId) * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' %)';
  const anteilig = (r) => ich.rolle === 'vermieter' && R.gemeinschaft(r);
  const meinTeil = (r) => D.verteilung(S, r).zeilen.find((x) => x.vermieter === ich.id);
  const meinBetrag = (r) => (anteilig(r) ? (meinTeil(r) || { betrag: 0 }).betrag : r.betrag);
  /* Womit gerechnet wurde, in Worten: 254/1000, 136 von 536 m², 2 von 8 Wohnungen oder die Heizkostenabrechnung. */
  function teilText(r, x, kurz) {
    const v = D.verteilung(S, r), proz = (n) => ' (' + (n * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' %)';
    if (v.ausRuecklage) return 'aus der Erhaltungsrücklage bezahlt';
    if (v.enthalten) return 'in der Heizkostenabrechnung ' + D.jahrVon(r) + ' enthalten';
    if (r.heizkosten) return 'laut Heizkostenabrechnung';
    if (!x) return 'fehlt noch';
    const t = v.schluessel === 'mea' ? zahl2(x.teil) + '/' + zahl2(v.summe) : v.schluessel === 'einheit' ? x.wohnungen + ' von ' + v.summe + ' Wohnungen' : zahl2(x.teil) + ' von ' + zahl2(v.summe) + ' m²';
    return t + (kurz ? '' : proz(x.teil / v.summe)) + (v.vorlaeufig ? ', vorläufig' : '');
  }
  const summeVon = (rs) => Math.round(rs.reduce((s, r) => s + meinBetrag(r), 0) * 100) / 100;
  const RECHNUNGSARTEN = D.ARTEN, rechnungsArt = D.artVon;
  const summeJe = (rs, was) => Object.entries(rs.reduce((o, r) => { o[was(r)] = (o[was(r)] || 0) + meinBetrag(r); return o; }, {}));
  const anzahlRechnungen = (n) => (n === 1 ? '1 Rechnung' : n + ' Rechnungen');
  /* Was die Seite gerade zeigt; dieselbe Auswahl landet in der heruntergeladenen Liste. */
  function rechnungsAuswahl(hId) {
    const alle = meineRechnungen(), jahre = [...new Set(alle.map(D.jahrVon))].sort().reverse(), f = statusFilter;
    const haus = f['r-haus'] === undefined ? hId || '' : f['r-haus'], jahr = f['r-jahr'] || '', art = f['r-art'] || '', ws = [...new Set(alle.filter((r) => r.wohnung && (!haus || r.haus === haus)).map((r) => r.wohnung))], wohnung = ['haus', 'eigen'].includes(f['r-wohnung']) || ws.includes(f['r-wohnung']) ? f['r-wohnung'] : '', sort = f['r-sort'] || 'haus';
    const rs = alle.filter((r) => (!haus || r.haus === haus) && (!jahr || D.jahrVon(r) === jahr) && (!art || rechnungsArt(r) === art) && (!wohnung || (wohnung === 'haus' ? anteilig(r) : wohnung === 'eigen' ? !!r.eigen : r.wohnung === wohnung)));
    if (sort === 'alt') rs.reverse();
    if (sort === 'haus') rs.sort((a, b) => hausName(hausVon(a.haus)).localeCompare(hausName(hausVon(b.haus)), 'de') || (a.datum < b.datum ? 1 : -1));
    return { alle: alle, jahre: jahre, haus: haus, jahr: jahr, art: art, ws: ws, wohnung: wohnung, sort: sort, rs: rs };
  }
  const kacheln = (wId) => '<ul class="kacheln">' + ORDNER.map((o) => { const ds = ordnerInhalt(o[0], wId), n = ds.length; return '<li><a href="#/dokumente/' + o[0] + (wId ? '/' + esc(wId) : '') + '"><span class="kachel">' + o[2] + neuZahl(ds.filter(neuesDokument).length) + '</span><b>' + o[1] + '</b><small>' + (n === 1 ? '1 Dokument' : n + ' Dokumente') + '</small></a></li>'; }).join('') + '</ul>';
  /* In der Übersicht eine Zeile; entschieden wird erst auf der Seite der Meldung, bei allen Angaben. */
  const freigabeZeile = (m) => '<a class="wartet" href="#/meldung/' + esc(m.id) + '"><b>Freigabe nötig</b><span>' + esc(m.titel) + '</span><b class="preis">' + esc(euro(m.kosten)) + '</b>' + I.weiter + '</a>';
  const freigabeFrage = (m) => '<p>Die Hausverwaltung bittet um Freigabe von <b>' + esc(euro(m.kosten)) + '</b>' + (m.firma ? ' für ' + esc(m.firma) : '') + '.</p><div class="knoepfe">' + knopf('freigeben', 'Freigeben', { id: m.id }) + knopf('ablehnen', 'Nicht einverstanden', { id: m.id, k: 'knopf zwei' }) + '</div>';

  /* ---------- Seiten ---------- */
  /* Balken und Säulen in einer Farbe; der Wert steht immer daneben, die Länge zeigt nur das Verhältnis. */
  const balken = (paare, ziel) => { const max = Math.max(1, ...paare.map((x) => x[1])); return '<ul class="balken">' + paare.map((x) => '<li><a href="' + ziel + '"><span>' + esc(x[0]) + '</span><span class="spur"><i style="width:' + (x[1] / max * 100).toFixed(1) + '%"></i></span><b>' + x[1] + '</b></a></li>').join('') + '</ul>'; };
  /* Antippen wählt genau diese Art oder dieses Jahr aus. */
  const betragsBalken = (paare, filter, jahr, name, groesster) => { const max = groesster || Math.max(1, ...paare.map((x) => x[1])); return '<ul class="balken betraege">' + paare.map((x) => '<li><button type="button" data-a="rechnungen-filtern" data-id="' + esc(filter + '/' + x[0]) + '"' + (jahr ? ' data-jahr="' + esc(jahr) + '"' : '') + '><span>' + esc(x[0]) + '</span><span class="spur"><i style="width:' + (x[1] / max * 100).toFixed(1) + '%"></i></span><b>' + esc(euro(x[1])) + '</b></button></li>').join('') + (jahr ? '<li class="gesamt"><span>' + (name || 'Gesamt') + '</span><b>' + esc(euro(Math.round(paare.reduce((n, x) => n + x[1], 0) * 100) / 100)) + '</b></li>' : '') + '</ul>'; };
  function saeulen(paare, ziel) {
    const max = Math.max(1, ...paare.map((x) => x[1]));
    return '<ul class="saeulen">' + paare.map((x) => { const info = x[2] + ': ' + euro(x[1]) + ', ' + anzahlRechnungen(x[3]); return '<li><a href="' + ziel + '" title="' + esc(info) + '" aria-label="' + esc(info) + '"><b>' + esc(Math.round(x[1]).toLocaleString('de-DE')) + '</b><i style="height:' + (x[1] / max * 120).toFixed(1) + 'px"></i><span>' + esc(x[0]) + '</span></a></li>'; }).join('') + '</ul>';
  }
  const SEITEN = {
    /* Der Überblick für die Hausverwaltung: Zahlen, die sofort zur passenden Seite führen. */
    dashboard() {
      if (!R.verwalten(ich)) return SEITEN.fehlt();
      const offene = S.meldungen.filter(offen), neue = offene.filter((m) => m.status === 'beantragt').length, zuTun = jetztZuTun(), spaet = todos((t) => t.faellig < heute()).length, offenR = meineRechnungen().filter((r) => !r.bezahlt), summe = (rs) => rs.reduce((n, r) => n + r.betrag, 0), spaetR = offenR.filter(ueberfaellig).length;
      const warten = offene.filter((m) => m.status === 'freigabe').sort((a, b) => (angefragtAm(a) < angefragtAm(b) ? -1 : 1)), kachel = (ziel, zahl, text, dazu) => '<a class="kennzahl" href="' + ziel + '"><b>' + esc(zahl) + '</b><span>' + esc(text) + '</span><small>' + esc(dazu) + '</small></a>';
      const heute1 = alsDatum(heute()), monate = [5, 4, 3, 2, 1, 0].map((n) => { const d = new Date(heute1.getFullYear(), heute1.getMonth() - n, 1, 12), k = D.iso(d).slice(0, 7), rs = meineRechnungen().filter((r) => !r.heizkosten && r.datum.startsWith(k)); return [d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', ''), summe(rs), d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), rs.length]; });
      const zahlHaus = (h) => { const ws = wohnungen(h.id), frei = ws.filter((w) => !mieterVon(w.id)).length; return [ws.length - frei + ' von ' + ws.length, offene.filter((m) => m.haus === h.id).length, jetztZuTun(h.id).length, euro(summe(offenR.filter((r) => r.haus === h.id)))]; };
      return seite('Dashboard', S.haeuser.length + (S.haeuser.length === 1 ? ' Haus, ' : ' Häuser, ') + S.wohnungen.filter((w) => !istGarage(w)).length + ' Wohnungen') +
        '<div class="kennzahlen">' + kachel('#/meldungen', offene.length, offene.length === 1 ? 'offene Meldung' : 'offene Meldungen', neue ? neue + ' noch nicht angenommen' : 'Alle angenommen') + kachel('#/todos', zuTun.length, zuTun.length === 1 ? 'To-do für heute' : 'To-dos für heute', spaet ? spaet + ' überfällig' : 'Nichts überfällig') +
        kachel(warten.length === 1 ? '#/meldung/' + esc(warten[0].id) : '#/meldungen', warten.length, warten.length === 1 ? 'Freigabe offen' : 'Freigaben offen', warten.length ? (warten.length > 1 ? 'Älteste ' : 'Wartet ') + seitWann(angefragtAm(warten[0])) : 'Niemand wird gefragt') + (recht('geld') ? kachel('#/geld', euro(Math.round(summe(offenR))), 'offene Rechnungen', spaetR ? spaetR + ' überfällig' : 'Nichts überfällig') : kachel('#/start', termine().filter((t) => t.start.slice(0, 10) <= D.tag(7)).length, 'Termine', 'In den nächsten sieben Tagen')) + '</div>' +
        '<div class="spalten">' + abschnitt('Offene Meldungen nach Status', balken([['Offen', 'beantragt'], ['In Bearbeitung', 'bearbeitung'], ['Wartet auf Freigabe', 'freigabe'], ['Beauftragt', 'beauftragt']].map((x) => [x[0], offene.filter((m) => m.status === x[1]).length]), '#/meldungen')) + (recht('geld') ? abschnitt('Rechnungen je Monat in Euro', saeulen(monate, '#/geld')) : '') + '</div>' +
        abschnitt('Häuser', '<div class="tafel"><table><thead><tr><th scope="col">Haus</th><th scope="col" class="nur-breit">Vermietet</th><th scope="col">Meldungen</th><th scope="col">To-dos heute</th>' + (recht('geld') ? '<th scope="col">Offene Beträge</th>' : '') + '</tr></thead><tbody>' + S.haeuser.map((h) => { const z = zahlHaus(h); return '<tr><th scope="row"><a href="#/haus/' + esc(h.id) + '">' + esc(hausName(h)) + '</a></th><td class="nur-breit">' + z[0] + '</td><td>' + z[1] + '</td><td>' + z[2] + '</td>' + (recht('geld') ? '<td>' + esc(z[3]) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>') +
        abschnitt('Nächste Termine', liste(termine().slice(0, 4).map((t) => terminZeile(t, true)), 'Keine Termine geplant.'));
    },
    start() {
      const vorname = ich.name.split(' ')[0];
      if (ich.rolle === 'mieter') {
        const w = finde(S.wohnungen, ich.wohnung);
        if (!w) return seite('Hallo ' + vorname, 'Dieser Zugang gehört zu keiner Wohnung mehr.');
        const h = hausVon(w.haus), meine = meldungen().filter((m) => m.von === ich.id || m.mieter === ich.id || betrifft(m)), neueDokumente = dokumente((d) => neuesDokument(d) || (R.hausDokument(d) && d.haus === w.haus && d.datum >= D.tag(-30)));
        return seiteHaus(h, 'Hallo ' + vorname, h.strasse + ' ' + h.nr + ', ' + w.lage) +
          '<div class="spalten"><div class="melden">' + meldungsListe('Meine Meldungen', meine, 'Noch nichts gemeldet.') + knopf('melden', 'Schaden melden', { k: 'knopf zwei' }) + '</div>' +
          '<div>' + (termine().length ? terminListe(w.haus) : '') + (R.haus(S, ich, w.haus) ? hausprotokoll(w.haus, 5, meine) : '') + (neueDokumente.length ? abschnitt('Aktuelle Dokumente', liste(neueDokumente.map((d) => dokumentZeile(d)), '')) : '') + '</div></div>';
      }
      if (ich.rolle === 'handwerker') {
        const ms = meldungen();
        return seite(firmaVon(ich), 'Aufträge der Hausverwaltung') + '<div class="spalten"><div>' + meldungsListe('Aufträge', ms.filter(offen), 'Zurzeit kein Auftrag.') + '</div><div>' + vergangeneBesuche() + terminListe('') + meldungsListe('Geschlossen', ms.filter((m) => !offen(m)), 'Noch nichts geschlossen.') + '</div></div>';
      }
      if (ich.rolle === 'hausmeister') return seite('Hallo ' + vorname, alsDatum(heute()).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), knopf('taetigkeit', 'Tätigkeit eintragen', { i: I.plus })) + arbeit('');
      if (ich.rolle === 'vermieter') {
        const f = freigaben();
        return seite('Hallo ' + vorname, f.length ? (f.length === 1 ? 'Eine Freigabe wartet.' : f.length + ' Freigaben warten.') : 'Gerade wartet nichts auf eine Entscheidung.', knopf('auftrag', 'Auftrag erteilen', { i: I.plus })) +
          f.map(freigabeZeile).join('') + WEG.umlage.faellig() +
          '<div class="spalten"><div>' + abschnitt('Nächste Termine', liste(termine().slice(0, 5).map((t) => terminZeile(t, true)), 'Keine Termine geplant.'), '<a class="textknopf" href="#/termine">Kalender</a>') + '</div><div>' + meldungsListe('Offene Meldungen', meldungen().filter((m) => offen(m) && !R.freigeben(S, ich, m) && !nurInfo(m)), 'Gerade ist nichts offen.') + abschnitt('Zuletzt im Haus', liste(protokoll().slice(0, 4).map((p) => protokollZeile(p, true)), 'Noch nichts erledigt.')) + '</div></div>';
      }
      const neu = S.meldungen.filter(dran).sort(notfallZuerst), rest = S.meldungen.filter((m) => offen(m) && !dran(m)).sort(notfallZuerst);
      return seite('Heute', alsDatum(heute()).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), knopf('melden', 'Meldung anlegen', { i: I.plus, k: 'knopf zwei' })) +
        '<div class="spalten"><div>' + meldungsListe('Neue Meldungen', neu, 'Alles angenommen.') + meldungsListe('In Arbeit', rest, 'Nichts in Arbeit.') + '</div><div>' +
        vergangeneBesuche() + faelligeTodos(plus('todo', 'To-do')) + terminListe('', plus('termin-neu', 'Termin')) + '</div></div>';
    },
    meldungen() {
      const alle = meldungen(), v = R.verwalten(ich);
      return seite(v ? 'Meldungen' : 'Aufträge und Meldungen', '', v ? knopf('melden', 'Meldung anlegen', { i: I.plus }) : knopf('auftrag', 'Auftrag erteilen', { i: I.plus })) +
        notfallBalken() + meldungsListe('Laufend', alle.filter((m) => offen(m) && !notfaelle().includes(m) && !nurInfo(m)), 'Nichts offen.') + meldungsListe('Geschlossen', alle.filter((m) => !offen(m) && !nurInfo(m)), 'Noch nichts geschlossen.') + infoListe();
    },
    meldung(id) {
      const m = finde(S.meldungen, id);
      if (!m || !R.meldung(S, ich, m)) return SEITEN.fehlt();
      if (R.arbeitet(ich)) {
        const wann1 = termine().find((t) => t.meldung === m.id), mieter = R.telefon(S, ich, m) && mieterVon(m.wohnung);
        return zurueck('#/start', ich.rolle === 'handwerker' ? 'Aufträge' : 'Heute') + seite(m.titel, ortVon(m)) + '<section>' +
          (!offen(m) || m.fertig ? '<p class="beruhigt">' + I.haken + '<span>' + (offen(m) ? 'Erledigt gemeldet' : 'Erledigt') + '. Es ist nichts weiter zu tun.</span></p>' : (m.notfall ? '<p class="rot-text">Notfall: Bitte sofort darum kümmern.</p>' : '') + (m.nacharbeit ? '<p class="rot-text">Noch nicht fertig: ' + esc(m.nacharbeit) + '</p>' : '') + '<div class="knoepfe">' + knopf('erledigt-melden', m.klein ? 'Erledigt und schließen' : 'Erledigt melden', { id: m.id }) + knopf('nicht-geloest', 'Kann ich nicht lösen', { id: m.id, k: 'knopf zwei' }) + knopf('firmen-termin', wann1 ? 'Termin ändern' : 'Termin eintragen', { id: m.id, k: 'knopf zwei' }) + (terminZu(m) ? knopf('termin-geplatzt', 'Termin geplatzt', { id: m.id, k: 'knopf zwei' }) : '') + '</div>') +
          '</section><section>' + (offen(m) ? wegZu(hausVon(m.haus)) : '') + (m.text ? '<p class="beschreibung">' + esc(m.text) + '</p>' : '') + (mieter && mieter.tel ? '<p>Zum Abstimmen: ' + esc(mieter.name.split(' ').pop()) + ', <a href="tel:' + esc(mieter.tel.replace(/[^+\d]/g, '')) + '">' + esc(mieter.tel) + '</a></p>' : '') + (wann1 ? '<p>Termin: <b>' + esc(wann(wann1.start)) + '</b>' + (bestaetigbar(wann1) ? ', ' + bestaetigtText(wann1) : '') + '</p>' : '') + fotos('meldung', m.id, m.fotos) + '</section>';
      }
      const v = R.verwalten(ich), kosten = R.kosten(S, ich, m) && m.kosten;
      const besuch = besuchZu(m);
      let tun = '';
      const zwei = (a, text) => knopf(a, text, { id: m.id, k: 'knopf zwei' }), knoepfe = (...k) => '<div class="knoepfe">' + k.join('') + '</div>', rot = (t) => '<p class="rot-text">' + esc(t) + '</p>', leise = (t) => '<p class="leise">' + esc(t) + '</p>';
      const mehr = (...k) => (k.filter(Boolean).length ? '<details class="mehr"><summary>Weitere Schritte</summary>' + knoepfe(...k) + '</details>' : '');
      const fragen = v && gefragter(m) ? zwei('rueckfrage', 'Rückfrage stellen') : '', keine = zwei('keine-reparatur', 'Keine Reparatur nötig'), legen = v && offen(m) && zumZusammenlegen(m).length ? zwei('zusammenlegen', 'Mit anderer Meldung zusammenlegen') : '', geplatzt = v && terminZu(m) ? zwei('termin-geplatzt', 'Termin geplatzt') : '';
      const keinNotfall = v && m.notfall ? zwei('kein-notfall', 'Kein Notfall') : '';
      const eilig = m.notfall && !nurInfo(m) && m.status !== 'beauftragt';
      const eigentuemer = v && m.wohnung && finde(S.personen, (finde(S.wohnungen, m.wohnung) || {}).vermieter);
      if (R.freigeben(S, ich, m)) tun = freigabeFrage(m);
      else if (offen(m) && m.rueckfrage && m.rueckfrage.an === ich.id) tun = '<p>Die Hausverwaltung fragt: <b>' + esc(m.rueckfrage.text) + '</b></p>' + knoepfe(knopf('antworten', 'Antworten', { id: m.id }));
      else if (v && m.status === 'beantragt') tun = (m.wieder ? rot('Wieder da: ' + m.wieder) + (m.zuletzt ? leise('Zuletzt war ' + m.zuletzt + ' dort. Vielleicht ist es ein Fall für eine Nachbesserung.') : '') : '') + knoepfe(knopf('annehmen', 'In Bearbeitung nehmen', { id: m.id }), fragen, keine) + mehr(keinNotfall, legen);
      /* Hausmeister oder Firma: Das entscheidet die Hausverwaltung bei jeder Meldung frei. */
      else if (v && m.status === 'bearbeitung') {
        const hmDa = hausVon(m.haus).hausmeister && !m.ungeloest && !m.ablehnung;
        tun = (m.ablehnung ? rot('Der Vermieter ist nicht einverstanden: ' + m.ablehnung) : '') + (m.ungeloest ? rot(m.ungeloest) : '') + (m.wieder ? rot('Wieder da: ' + m.wieder) : '') + (m.rueckfrage ? leise('Rückfrage gestellt: ' + m.rueckfrage.text) : '') +
          knoepfe(hmDa ? knopf('an-hausmeister', 'Hausmeister beauftragen', { id: m.id }) : '', knopf('bearbeiten', m.ablehnung ? 'Neuen Vorschlag machen' : 'Firma beauftragen', { id: m.id }), zwei('abschliessen', 'Schließen')) +
          mehr(zwei('angebote-anfragen', 'Angebote einholen'), fragen, keinNotfall, legen, keine);
      }
      else if (v && m.fertig) tun = '<p>' + esc(m.firma) + ' meldet: <b>' + esc(m.fertig) + '</b></p>' + knoepfe(knopf('abschliessen', 'Schließen', { id: m.id }), zwei('nacharbeit', 'Noch nicht fertig'));
      else if (v && m.status === 'beauftragt') tun = (m.terminNeu ? rot(m.terminNeu + ' Bitte einen neuen Termin vereinbaren.') : leise(m.klein ? 'Kleine Aufgabe: Der Hausmeister schließt sie selbst, sobald sie erledigt ist.' : ohneApp(m) ? (m.firma || 'Die Firma') + ' nutzt die App nicht. Ist die Arbeit erledigt, hier abnehmen und schließen.' : m.firma + ' meldet hier, wenn die Arbeit erledigt ist.')) +
        knoepfe(knopf('abschliessen', ohneApp(m) ? 'Abnehmen und schließen' : 'Schließen', { id: m.id }), zwei('firmen-termin', besuch ? 'Termin ändern' : 'Termin eintragen'), geplatzt) + mehr(zwei('nicht-geloest', 'Nicht gelöst'), zwei('bearbeiten', m.firma === 'Hausmeister' ? 'Firma beauftragen' : 'Firma oder Kosten ändern'), fragen);
      else if (v && m.status === 'freigabe') tun = (ohneAntwort(m) ? rot('Der Vermieter antwortet nicht. Bitte anrufen oder eine E-Mail schreiben.') : leise('Der Vermieter ist um Freigabe gebeten. Kommt sie per E-Mail oder Telefon, hier eintragen.')) +
        (eigentuemer ? '<div class="kontakt"><b>' + esc(eigentuemer.name) + '</b><div class="wege">' + anrufen(eigentuemer) + mailen(eigentuemer, freigabeMail(m, eigentuemer)) + '</div></div>' : '') + knoepfe(knopf('freigabe-eintragen', 'Freigabe eintragen', { id: m.id })) + mehr(zwei('bearbeiten', 'Firma oder Kosten ändern'), zwei('angebote-anfragen', 'Angebote einholen'));
      else if (!v && offen(m)) tun = '<p class="beruhigt">' + I.haken + '<span>' + esc(kuemmert(m)) + '.' + (eilig ? '' : ' Es ist nichts weiter zu tun.') + '</span></p>' + (ich.rolle === 'mieter' && nurInfo(m) && m.art === 'schaden' ? knoepfe(zwei('betrifft-auch', 'Betrifft mich auch')) : '') + (eilig ? notfallHilfe() : '') + (ich.rolle === 'mieter' && !nurInfo(m) && terminZu(m) && terminZu(m).start <= jetzt() ? knoepfe(zwei('termin-geplatzt', 'Termin hat nicht geklappt')) : '');
      else if (!offen(m) && R.anhaengen(S, ich, m)) tun = (m.ohneReparatur ? leise(m.ohneReparatur) : '') + knoepfe(zwei('wieder-da', 'Problem ist wieder da'));
      if (v && notfaelle().includes(m)) { const p = gefragter(m); tun = '<p class="rot-text">Notfall: Bitte sofort bearbeiten.</p>' + (p && (p.tel || p.mail) ? '<div class="kontakt"><b>' + esc(p.name) + '</b><div class="wege">' + anrufen(p) + '</div></div>' : '') + tun; }
      const h = hausVon(m.haus), ziel = m.wohnung && ich.rolle !== 'mieter' ? ['#/wohnung/' + m.wohnung, finde(S.wohnungen, m.wohnung).lage] : ich.rolle === 'mieter' ? ['#/start', 'Start'] : ['#/haus/' + h.id, hausName(h)];
      return zurueck(ziel[0], ziel[1]) + seite(m.titel, ortVon(m)) +
        '<section>' + tun + '</section><div class="spalten"><div><section>' + (m.text ? '<p class="beschreibung">' + esc(m.text) + '</p>' : '') + fotos('meldung', m.id, m.fotos) + '</section><section>' +
        angaben([nurInfo(m) ? null : ['Status', statusVon(m)[0] + (v && m.status === 'freigabe' ? ', ' + seitWann(angefragtAm(m)) : '')], nurInfo(m) ? null : [m.art === 'auftrag' ? 'Beauftragt von' : 'Gemeldet von', akteur(m, m.von)], m.firma ? ['Firma', m.firma] : null, besuch ? ['Termin', wann(besuch.start) + (bestaetigbar(besuch) ? ', ' + bestaetigtText(besuch) : '')] : null, kosten ? ['Kosten', euro(kosten)] : null, m.zahlt && R.kosten(S, ich, m) ? ['Zahlt', zahltName(m.zahlt)] : null, (m.auch || []).length ? ['Auch betroffen', v ? m.auch.map((x) => (finde(S.personen, x.wer) || {}).name || 'Ehemals im Haus').join(', ') : m.auch.length === 1 ? '1 weitere Person' : m.auch.length + ' weitere Personen'] : null]) + '</section>' + angeboteListe(m) + (v && ['beantragt', 'bearbeitung'].includes(m.status) ? kontakteFuer(m, (p) => knopf('bearbeiten', 'Beauftragen', { id: m.id + '/' + p.id, k: 'kontaktweg' }), m.zuletztWer ? [{ handwerker: m.zuletztWer }] : null) : '') +
        abschnitt('Dokumente', liste(unterlagen(m).map((d) => dokumentZeile(d)), v ? 'Noch keine. Zum Beispiel das Angebot der Firma anhängen.' : 'Noch keine Dokumente.'), R.anhaengen(S, ich, m) ? plus('anhaengen', 'Dokument', m.id) : '') + '</div>' +
        abschnitt('Verlauf', '<ul class="verlauf">' + m.verlauf.filter((x) => !x.intern || ich.rolle !== 'mieter').map((x) => '<li>' + esc(x.text + (x.grund && ich.rolle !== 'mieter' ? ': ' + x.grund : '')) + '<small>' + esc(akteur(m, x.wer) + ' · ' + wann(x.zeit)) + '</small>' + vorOrtProtokoll(m, x) + '</li>').join('') + '</ul>', R.anhaengen(S, ich, m) ? plus(v ? 'verlauf-neu' : 'nachricht', v ? 'Eintrag' : 'Nachricht', m.id) : '') + '</div>';
    },
    /* Alles, was die Hausverwaltung braucht, um ein To-do zu organisieren. */
    todo(id) {
      const t = finde(S.todos, id); if (!t || !R.verwalten(ich)) return SEITEN.fehlt();
      const l = leistungVon(t), besuch = l && l.termin, h = hausVon(t.haus), titel = terminTitel(t), hm = t.fuer === 'hausmeister' && finde(S.personen, h.hausmeister);
      const geplanter = termine(t.haus).find((x) => x.titel === titel), z = besuch && zeitraum(t);
      const frueher = S.termine.filter((x) => x.haus === t.haus && x.titel === titel && D.terminEnde(x) < jetzt()).sort(neuesteZuerst('start'));
      const eintraege = protokoll((p) => p.haus === t.haus && (p.todo ? p.todo === t.id : p.text.startsWith(t.text)));
      const firma = (x) => { const p = finde(S.personen, x.handwerker); return p ? firmaVon(p) : 'Firma nicht eingetragen'; };
      const letzte = l && (h.zuletzt || {})[l.k], zuletzt = frueher.map((x) => [x.start, firma(x), 'termin', x.id]).concat(letzte && !frueher.some((x) => x.start.startsWith(letzte)) ? [[letzte, 'Firma nicht eingetragen']] : []).concat(eintraege.map((p) => [p.zeit, (finde(S.personen, p.wer) || { name: '' }).name, 'eintrag-zeigen', p.id])).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 5);
      const erklaert = erklaerung(t), termin = (p, k) => knopf('termin-eintragen', p ? 'Termin' : 'Termin vereinbaren', { id: t.id + (p ? '/' + p.id : ''), k: k });
      return zurueck('#/todos', 'To-dos') + seite(t.text, hausName(h) + ', ' + h.ort) + '<section>' +
        (besuch ? S.termine.filter((x) => x.haus === t.haus && x.titel === titel && !x.erledigt && D.terminEnde(x) < jetzt()).map((x) => '<p>Der Besuch am ' + esc(datum(x.start)) + ' ist vorbei.</p><div class="knoepfe">' + knopf('besuch-erledigt', 'Bestätigen', { id: x.id }) + '</div>').join('') : '') +
        (geplanter ? '<p class="beruhigt">' + I.haken + '<span>Termin vereinbart: ' + esc(wann(geplanter.start) + (geplanter.handwerker ? ', ' + firma(geplanter) : '')) + '</span></p>' : '') +
        '<div class="knoepfe">' + (besuch ? (geplanter ? '' : termin()) : knopf('todo-fertig', 'Erledigt', { id: t.id }) + (hm || geplanter ? '' : termin(null, 'knopf zwei'))) + (l ? '' : knopf('todo-weg', 'Löschen', { id: t.id, k: 'knopf zwei' })) + '</div></section><div class="spalten"><div>' +
        abschnitt(besuch ? 'Was passiert?' : 'Was ist zu tun?', erklaert.was ? '<p class="beschreibung">' + esc(erklaert.was) + '</p>' + (erklaert.pruefen ? '<p class="leise">' + esc('Vor dem Abhaken: ' + erklaert.pruefen) + '</p>' : '') : '<p class="leer">Noch nicht beschrieben.</p>', knopf('todo-info', erklaert.was ? 'Ändern' : 'Beschreiben', { id: t.id, k: 'textknopf' })) +
        abschnitt('Überblick', angaben([besuch && !geplanter ? ['Zeitraum', z ? datum(z.von) + ' bis ' + datum(z.bis) : 'So bald wie möglich'] : null, [besuch ? (geplanter ? 'Wieder organisieren' : 'Organisieren bis') : 'Fällig', wann(t.faellig)], ['Wie oft', rhythmusText(t.rhythmus)], ['Wohneinheiten', String(wohnungen(h.id).length)], hm ? ['Macht', hm.name + ', Hausmeister'] : null, t.foto ? ['Nachweis', 'Mit Foto'] : null]) + (hm ? '<div class="wege">' + anrufen(hm) + mailen(hm) + '</div>' : ''), besuch && !geplanter ? knopf('zeitraum', 'Zeitraum ändern', { id: t.id, k: 'textknopf' }) : '') +
        abschnitt(hm ? 'Zuletzt erledigt' : 'Zuletzt da', liste(zuletzt.map((x) => { const text = '<div><b>' + esc(x[1]) + '</b><small>' + esc(datum(x[0])) + '</small></div>'; return x[2] ? '<button type="button" class="zeile" data-a="' + x[2] + '" data-id="' + esc(x[3]) + '">' + text + I.weiter + '</button>' : '<div class="zeile">' + text + '</div>'; }), 'Noch nichts eingetragen.')) + '</div>' +
        (hm ? '' : '<div>' + kontakteFuer({ titel: t.text, haus: t.haus, beruf: l && l.beruf }, (p) => (geplanter ? '' : termin(p, 'kontaktweg')), frueher) + '</div>') + '</div>';
    },
    /* Für die Steuer: alle Rechnungen an einem Ort, nach Haus, Jahr und Datum. */
    rechnungen(hId) {
      if (ich.rolle !== 'vermieter' || (hId && !meineHaeuser().some((h) => h.id === hId))) return SEITEN.fehlt();
      const a = rechnungsAuswahl(hId), wahl = (k, name, opt, wert) => '<label><span>' + name + '</span><select class="filter" data-filter="' + k + '">' + opt.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === wert ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
      /* Nach Art gilt immer ein Jahr: das gewählte, sonst das laufende. Alle Jahre zusammen sagen nichts über die Kosten. */
      const artJahr = a.jahr || a.jahre.find((j) => j <= heute().slice(0, 4)) || heute().slice(0, 4), imJahr = a.rs.filter((r) => D.jahrVon(r) === artJahr), jeArt = (rs) => summeJe(rs, rechnungsArt).filter((x) => x[1]).sort((x, y) => y[1] - x[1]), nachArt = jeArt(imJahr), umlage = jeArt(imJahr.filter((r) => D.umlegbar(ich, r))), selbst = jeArt(imJahr.filter((r) => !D.umlegbar(ich, r))), groesster = Math.max(1, ...umlage.concat(selbst).map((x) => x[1])), nachJahr = summeJe(a.rs, D.jahrVon).sort((x, y) => (x[0] < y[0] ? 1 : -1));
      const offen1 = a.rs.filter((r) => !r.bezahlt && !anteilig(r)), hausKosten = a.rs.filter(anteilig), hs = meineHaeuser().filter((h) => a.rs.some((r) => r.haus === h.id));
      return seite('Rechnungen', 'Alle Kosten der Immobilien auf einen Blick', knopf('rechnung', 'Eigene Kosten eintragen', { i: I.plus, id: hId || '' }) + (a.rs.length ? knopf('rechnungen-laden', 'Als Excel-Liste', { id: hId || '', k: 'knopf zwei' }) + werkzeuge('seite-pdf', '') : '')) +
        '<div class="auswahl">' + wahl('r-haus', 'Haus', [['', 'Alle Häuser']].concat(meineHaeuser().map((h) => [h.id, hausName(h)])), a.haus) + wahl('r-wohnung', 'Gehört zu', [['', 'Alles'], ['haus', 'Ganzes Haus, mein Anteil'], ['eigen', 'Selbst eingetragen']].concat(a.ws.map((id) => { const w = finde(S.wohnungen, id), p = mieterVon(id); return [id, (p ? p.name : 'Zurzeit frei') + ', ' + (a.haus ? '' : hausName(hausVon(w.haus)) + ', ') + w.lage]; })), a.wohnung) + wahl('r-jahr', 'Jahr', [['', 'Alle Jahre']].concat(a.jahre.map((j) => [j, j])), a.jahr) + wahl('r-art', 'Art', [['', 'Alle Arten']].concat(RECHNUNGSARTEN.filter((x) => a.alle.some((r) => rechnungsArt(r) === x)).map((x) => [x, x])), a.art) +
        wahl('r-sort', 'Sortieren', [['haus', 'Nach Haus'], ['neu', 'Neueste zuerst'], ['alt', 'Älteste zuerst']], a.sort) + '</div>' +
        '<div class="summen"><div><b>' + esc(euro(summeVon(a.rs))) + '</b><span>' + anzahlRechnungen(a.rs.length) + '</span></div><div><b>' + esc(euro(summeVon(hausKosten))) + '</b><span>davon Anteil an Hauskosten</span></div><div><b>' + esc(euro(summeVon(a.rs.filter((r) => r.eigen)))) + '</b><span>davon selbst eingetragen</span></div><div><b>' + esc(euro(summeVon(offen1))) + '</b><span>noch offen</span></div></div>' +
        (nachArt.length || nachJahr.length > 1 ? '<div class="spalten">' + (nachArt.length ? abschnitt('Nach Art ' + artJahr, (umlage.length ? '<h3 class="balken-titel">Auf den Mieter umlegbar</h3>' + betragsBalken(umlage, 'r-art', artJahr, 'Zusammen', groesster) : '') + (selbst.length ? '<h3 class="balken-titel">Trage ich selbst</h3>' + betragsBalken(selbst, 'r-art', artJahr, 'Zusammen', groesster) : '') +
          '<p class="gesamt-zeile"><span>Gesamt ' + esc(artJahr) + '</span><b>' + esc(euro(summeVon(imJahr))) + '</b></p><p class="klein leise">Die Zuordnung ist ein Vorschlag. Es gilt, was im Mietvertrag steht. Steht eine Wohnung leer oder wird sie selbst genutzt, trägt der Eigentümer alles.</p>' + knopf('umlage', 'Zuordnung ändern', { k: 'textknopf' })) : '') + (nachJahr.length > 1 ? abschnitt('Nach Jahr', betragsBalken(nachJahr, 'r-jahr')) : '') + '</div>' : '') +
        (a.sort === 'haus' && hs.length ? hs.slice().sort((x, y) => hausName(x).localeCompare(hausName(y), 'de')).map((h) => { const rs = a.rs.filter((r) => r.haus === h.id); return abschnitt(hausName(h), '<div class="wege"><a class="kontaktweg" href="#/kosten/' + esc(h.id) + (a.jahr ? '/' + a.jahr : '') + '">' + I.abrechnung + 'Hauskosten je Jahr</a></div>' + liste(rs.map((r) => rechnungZeile(r)), ''), '<span class="spalte">' + esc(euro(summeVon(rs))) + '</span>'); }).join('')
          : '<section>' + liste(a.rs.map((r) => rechnungZeile(r, true)), 'Keine Rechnungen in dieser Auswahl.') + '</section>');
    },
    /* Drei Ordner als Kacheln, dahinter je eine Liste. Mit der Kennung einer
     * Wohnung zeigt derselbe Weg nur, was zu diesem Mieter gehört. */
    dokumente(ordner, wId) {
      if (ordner === 'alle') ordner = '';
      const mieter = ich.rolle === 'mieter', w = finde(S.wohnungen, mieter ? ich.wohnung : wId), o = ORDNER.find((x) => x[0] === ordner);
      if ((ordner && !o) || (mieter && wId) || (wId && !(w && R.meine(S, ich, w.id)))) return SEITEN.fehlt();
      /* Der Vermieter wählt zuerst den Mieter. */
      if (!mieter && !w) return o ? SEITEN.fehlt() : dokumenteJeMieter();
      const p = mieter ? ich : mieterVon(w.id), bereich = mieter ? '' : w.id, ort = mieter ? '' : ortVon({ haus: w.haus, wohnung: w.id });
      const neu = w && p ? knopf('hochladen', 'Dokument hochladen', { i: I.plus, id: (mieter ? '' : w.id) + '/' + (o ? o[3] : '') }) : '';
      if (!o) {
        /* Neues steht ganz oben und mit demselben Zeichen wie im Menü; nach dem Öffnen rückt es an seinen Platz. */
        const ganzNeu = mieter ? dokumente(neuesDokument) : [], vomHaus = mieter && w ? hausDokumente(w.haus).filter((d) => !ganzNeu.includes(d)) : [];
        return (mieter ? '' : (ich.rolle === 'vermieter' ? zurueck('#/dokumente', 'Dokumente') : zurueck('#/wohnung/' + esc(w.id), p ? p.name : w.lage))) + seite('Dokumente' + (mieter || !p ? '' : ' von ' + p.name), mieter ? 'Alles zur Wohnung an einem Ort' : ort, neu) + (ganzNeu.length ? abschnitt('Neu für Sie', liste(ganzNeu.map((d) => dokumentZeile(d)), '')) : '') +
          (!mieter && ordnerZu(w).length ? abschnitt('Neuvermietung', liste(ordnerZu(w).map(ordnerZeile), '') + (p ? '<p class="klein leise">' + esc(p.name) + ' sieht das nicht.</p>' : '')) : '') + kacheln(bereich) +
          (mieter ? '' : '<div class="wege">' + ablageLink(dokumente((d) => d.wohnung === w.id && !frueherZu(d)).length, w.haus, w.id) + '</div>' + fruehereMieter(w)) + (mieter && w ? '<div class="spalten">' + (ganzNeu.length && vomHaus.every((d) => DAUERHAFT.includes(d.art)) ? '' : abschnitt('Aktuelle Dokumente', liste(vomHaus.filter((d) => !DAUERHAFT.includes(d.art)).map((d) => dokumentZeile(d)), 'Zurzeit nichts Neues.'))) + abschnitt('Allgemeine Dokumente', liste(vomHaus.filter((d) => DAUERHAFT.includes(d.art)).map((d) => dokumentZeile(d)), 'Noch keine.')) + '</div>' : '');
      }
      const ds = ordnerInhalt(o[0], bereich), zeile = (d) => dokumentZeile(d);
      let inhalt = '<section>' + liste(ds.map(zeile), 'Hier liegt noch nichts.') + '</section>';
      if (o[0] === 'jahresabrechnung' && ds.length) inhalt = [...new Set(ds.map(jahrVon))].sort((a, b) => b - a).map((j) => abschnitt(String(j), liste(ds.filter((d) => jahrVon(d) === j).map(zeile), ''))).join('');
      return zurueck('#/dokumente' + (bereich ? '/alle/' + esc(bereich) : ''), 'Dokumente' + (!mieter && p ? ' von ' + p.name : '')) + seite(o[1], ort, neu) + inhalt;
    },
    ablage(hId, wId) {
      if (!['vermieter', 'verwaltung'].includes(ich.rolle) || (hId && !meineHaeuser().some((h) => h.id === hId)) || (wId && !R.meine(S, ich, wId))) return SEITEN.fehlt();
      const a = ablageAuswahl(hId, wId), wahl = (k, name, opt, wert) => '<label><span>' + name + '</span><select class="filter" data-filter="' + k + '">' + opt.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === wert ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
      return (R.verwalten(ich) ? hId ? zurueck('#/haus/' + esc(hId), hausName(hausVon(hId))) : zurueck('#/haeuser', 'Alle Häuser') : zurueck('#/dokumente', 'Dokumente')) + seite('Alle Dokumente', 'Suchen oder filtern. Rechnungen haben ihren eigenen Menüpunkt.') +
        '<div class="suche">' + I.suche + '<input type="search" id="dokumentsuche" aria-label="Dokumente suchen" placeholder="Zum Beispiel: Mietvertrag Hartmann" value="' + esc(dokumentSuche) + '" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></div>' +
        '<div class="auswahl">' + wahl('d-haus', 'Haus', [['', 'Alle Häuser']].concat(meineHaeuser().map((h) => [h.id, hausName(h)])), a.haus) +
        wahl('d-wohnung', 'Gehört zu', [['', 'Alles'], ['haus', 'Ganzes Haus']].concat(a.ws.map((id) => { const w = finde(S.wohnungen, id), p = mieterVon(id); return [id, (p ? p.name : 'Zurzeit frei') + ', ' + (a.haus ? '' : hausName(hausVon(w.haus)) + ', ') + w.lage]; }), a.fs.map((x) => [x[0].id, x[0].name + ', früher ' + finde(S.wohnungen, x[1]).lage]), a.os.map((o) => [o.id, 'Ordner ' + o.name + ', ' + ortVon(o)])), a.wohnung) +
        wahl('d-art', 'Art', [['', 'Alle Arten']].concat(a.arten.map((x) => [x, x])), a.art) + wahl('d-jahr', 'Jahr', [['', 'Alle Jahre']].concat(a.jahre.map((x) => [x, x])), a.jahr) + '</div><div id="ablage">' + ablageListe(a) + '</div>';
    },
    ordner(id) {
      const o = finde(S.ordner, id); if (!o || !R.ordner(S, ich, o)) return SEITEN.fehlt();
      const v = R.verwalten(ich), ds = inOrdner(o), top = finde(o.bewerber, o.empfehlung), ort = ortVon(o), sortiert = top ? [top].concat(o.bewerber.filter((b) => b !== top)) : o.bewerber;
      const bewerber = (b) => abschnitt(b.name, '<div class="zur-person">' + (b === top ? '<span class="status">Unsere Empfehlung</span>' + (o.grund ? '<p>' + esc(o.grund) + '</p>' : '') : '') + (b.kurz ? '<p class="leise">' + esc(b.kurz) + '</p>' : '') + '</div>' +
        liste(ds.filter((d) => d.bewerber === b.id).map((d) => dokumentZeile(d)), 'Noch keine Unterlagen.'), v ? '<span class="textwege">' + knopf('bewerber', 'Ändern', { id: o.id + '/' + b.id, k: 'textknopf' }) + plus('ordner-dokument', 'Dokument', o.id + '/' + b.id) + '</span>' : '');
      return (v ? o.wohnung ? zurueck('#/wohnung/' + esc(o.wohnung), ortVon(o)) : zurueck('#/haus/' + esc(o.haus), hausName(hausVon(o.haus))) : o.wohnung ? zurueck('#/dokumente/alle/' + esc(o.wohnung), 'Dokumente') : zurueck('#/dokumente', 'Dokumente')) +
        seite(o.name, ort + (o.wohnung ? mieterVon(o.wohnung) ? ', zurzeit ' + mieterVon(o.wohnung).name : ', zurzeit frei' : ', ganzes Haus') + (v ? ', für ' + (finde(S.personen, o.vermieter) || { name: '' }).name : ''), v && o.wohnung ? knopf('bewerber', 'Bewerber eintragen', { i: I.plus, id: o.id }) : '') +
        (o.wohnung ? (sortiert.length ? '<div class="spalten">' + sortiert.map(bewerber).join('') + '</div>' : '<p class="leer">' + (v ? 'Noch keine Bewerber. Hier kommen nur die hinein, die der Vermieter sehen soll, zum Beispiel die besten drei.' : 'Noch keine Bewerber.') + '</p>') : '') +
        abschnitt(o.wohnung ? 'Weitere Dokumente' : 'Dokumente', liste(ds.filter((d) => !d.bewerber).map((d) => dokumentZeile(d)), 'Hier liegt noch nichts.'), plus('ordner-dokument', 'Dokument', o.id)) +
        (v ? '<p class="klein leise">' + (o.wohnung ? 'Nur der Vermieter und die Hausverwaltung sehen diesen Ordner. Nach der Vermietung die Unterlagen der Bewerber bitte löschen.' : 'Nur der Vermieter und die Hausverwaltung sehen diesen Ordner.') + '</p><div class="textwege">' + knopf('ordner-name', 'Umbenennen', { id: o.id, k: 'textknopf' }) + (o.bewerber.length ? knopf('bewerber-weg', 'Alle Bewerber löschen', { id: o.id, k: 'textknopf' }) : '') + knopf('ordner-weg', 'Ordner löschen', { id: o.id, k: 'textknopf' }) + '</div>' : '');
    },
    daten() {
      const w = finde(S.wohnungen, ich.wohnung);
      return seite('Meine Daten', w ? ortVon({ haus: w.haus, wohnung: w.id }) + (w.qm ? ', ' + w.qm + ' m²' : '') : '', knopf('kontakt', 'Telefon oder E-Mail ändern', { k: 'knopf zwei' })) + '<section>' + (istGarage(w) ? angaben([['Name', ich.name], ['Telefon', ich.tel || 'nicht angegeben'], ['E-Mail', ich.mail || 'nicht angegeben']]) : personAngaben(ich)) + '</section>' + (istGarage(w) || !w ? '' : schluesselAbschnitt(ich) + inventarAbschnitt(w)) + meineGaragen().map((g) => abschnitt(g.lage, garageAngaben(g))).join('') + '<p class="leise">Stimmt etwas am Vertrag nicht? Dann bitte bei der Hausverwaltung melden.</p>';
    },
    /* Alle, die am Haus arbeiten, mit Profil und Historie. */
    personal(id, beruf) {
      if (!R.verwalten(ich)) return SEITEN.fehlt();
      const zustaendig = (p) => S.haeuser.filter((h) => (p.rolle === 'hausmeister' ? h.hausmeister === p.id : (p.haeuser || []).includes(h.id)));
      const auftraege = (p, f) => S.meldungen.filter((m) => m.auftragnehmer === p.id && f(m)).sort(neuesteZuerst('zeit')), laufend = (m) => m.status === 'beauftragt';
      if (!id || id === 'handwerk') {
        if (id) return BERUFE.includes(beruf) ? zurueck('#/personal', 'Personal') + seite(beruf, '', knopf('handwerker', 'Kontakt anlegen', { i: I.plus, id: 'neu/' + beruf })) + '<section>' + liste(imBeruf(beruf).map(kontaktZeile), 'Noch niemand angelegt.') + '</section>' : SEITEN.fehlt();
        /* Kacheln je Handwerk oder alles als Liste; die Wahl merkt sich der Browser. */
        const alsListe = lies(ANSICHT) === 'liste', schalter = (k, name, bild1) => '<button type="button" data-a="ansicht" data-id="' + k + '" aria-pressed="' + ((k === 'liste') === alsListe) + '" aria-label="Ansicht: ' + name + '" title="' + name + '">' + bild1 + '</button>';
        return seite('Personal', 'Hausmeister, Handwerker und Firmen', '<span class="ansicht" role="group">' + schalter('kacheln', 'Kacheln', I.kacheln) + schalter('liste', 'Liste', I.liste) + '</span>' + (recht('personen') ? '<a class="knopf zwei" href="#/zugaenge">Zugänge</a>' : '') + knopf('handwerker', 'Kontakt anlegen', { i: I.plus })) +
          suchfeld() + '<div id="kontakte">' + kontakte() + '</div>';
      }
      const p = finde(S.personen, id); if (!p || !R.arbeitet(p)) return SEITEN.fehlt();
      /* Historie: selbst Eingetragenes und geschlossene Aufträge, das Neueste zuerst. */
      const historie = S.protokoll.filter((x) => x.wer === p.id || x.handwerker === p.id).map((x) => [x.zeit, protokollZeile(x, true)])
        .concat(auftraege(p, (m) => !offen(m)).map((m) => { const zeit = m.verlauf[m.verlauf.length - 1].zeit; return [zeit, '<a class="zeile" href="#/meldung/' + esc(m.id) + '">' + zeichen(m.titel) + '<div><b>' + esc(m.titel) + '</b><small>' + esc(ortVon(m) + ' · ' + wann(zeit)) + '</small></div>' + I.weiter + '</a>']; }))
        .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
      const besuche = termine().filter((t) => t.handwerker === p.id || (t.meldung && (finde(S.meldungen, t.meldung) || {}).auftragnehmer === p.id));
      return zurueck('#/personal/handwerk/' + encodeURIComponent(rolleVon(p)), rolleVon(p)) + seite(p.name, rolleVon(p) + (p.firma ? ', ' + p.firma : ''), knopf('handwerker', 'Profil ändern', { id: p.id, k: 'knopf zwei' })) + '<div class="spalten"><div>' +
        abschnitt('Profil', angaben([['Beschäftigung', p.art === 'angestellt' ? 'Angestellt bei uns' : 'Subunternehmer'], p.firma ? ['Firma', p.firma] : null, ['App', p.ohneApp ? 'Kein Zugang, wir schließen die Aufträge' : 'Hat einen Zugang'], ['Zuständig für', zustaendig(p).map(hausName).join(', ') || 'Kein festes Haus'], p.mail ? ['E-Mail', p.mail] : null, ['Bisher erledigt', String(historie.length)]]) + (p.tel || p.mail ? '<div class="wege">' + anrufen(p) + mailen(p) + '</div>' : '')) +
        meldungsListe('Laufende Aufträge', auftraege(p, laufend), 'Kein laufender Auftrag.') + (besuche.length ? abschnitt('Termine', liste(besuche.map((t) => terminZeile(t, true)), '')) : '') + '</div><div>' +
        abschnitt('Historie', liste(historie.map((x) => x[1]), 'Noch nichts erledigt.')) + '</div></div>';
    },
    /* Eine Zeile je Haus mit kleiner Zeichnung. Hell sind die Fenster der eigenen, vermieteten Wohnungen. */
    haeuser() {
      const hm = ich.rolle === 'hausmeister', v = R.verwalten(ich) || hm, hs = meineHaeuser(), eigene = (h) => wohnungen(h.id).filter((w) => hm || R.meine(S, ich, w.id)).length;
      const offene = (h) => (v ? todos((t) => t.haus === h.id) : meldungen().filter((m) => m.haus === h.id && offen(m) && !nurInfo(m))).length;
      const leute = (h) => { const alle = wohnungen(h.id).concat(garagen(h.id)).filter((w) => R.meine(S, ich, w.id)), ws = alle.filter((w) => !istGarage(w)); return (ws.length ? ws : alle).map((w) => [(mieterVon(w.id) || { name: 'Zurzeit frei' }).name, w.lage]); };
      const was = v ? 'offene To-dos' : 'offene Meldungen', einheiten = hs.reduce((n, h) => n + eigene(h), 0);
      return seite(v ? 'Häuser' : 'Häuser und Mieter/innen', hs.length + (hs.length === 1 ? ' Haus, ' : ' Häuser, ') + einheiten + (v ? ' Wohneinheiten' : ' eigene Wohneinheiten') + (n => n ? ', ' + n + (n === 1 ? ' Garage oder Stellplatz' : ' Garagen und Stellplätze') : '')(hs.reduce((k, h) => k + garagen(h.id).filter((g) => R.meine(S, ich, g.id)).length, 0)), R.verwalten(ich) ? knopf('haus-neu', 'Haus anlegen', { i: I.plus }) : '') +
        '<section class="tabelle' + (v ? '' : ' gross') + '"><div class="reihe kopfreihe" aria-hidden="true"><span></span><span>Haus</span><span>' + (v ? 'Wohnungen' : 'Mieter/innen') + '</span><span>' + (v ? 'To&#8209;dos' : 'Meldungen') + '</span><span></span></div><ul>' +
        hs.map((h) => { const n = offene(h), ws = v ? [] : leute(h), zahl = eigene(h), text = zahl + (zahl === 1 ? ' Wohnung' : ' Wohnungen');
          return '<li><a class="reihe" href="#/haus/' + esc(h.id) + '" aria-label="' + esc(hausName(h) + ', ' + h.ort + ', ' + (v ? text : ws.map((w) => w[0] + ', ' + w[1]).join(', ')) + ', ' + n + ' ' + was) + '">' + fassade(h, false, false, true) + '<span><b>' + esc(hausName(h)) + '</b><small>' + esc((hm ? '' : h.weg ? 'WEG, ' : 'Miethaus, ') + h.ort) + '</small></span><span>' + (v ? text : ws.slice(0, 4).map((w) => '<span class="mieterzeile">' + esc(w[0]) + ' <small>' + esc(w[1]) + '</small></span>').join('') + (ws.length > 4 ? '<small>und ' + (ws.length - 4) + ' weitere</small>' : '')) + '</span><span>' + (n ? '<span class="status">' + n + ' offen</span>' : '<small>Keine</small>') + '</span>' + I.weiter + '</a></li>'; }).join('') + '</ul></section>';
    },
    haus(id) {
      const h = hausVon(id);
      if (!h || !R.haus(S, ich, id) || ich.rolle === 'mieter') return SEITEN.fehlt();
      if (ich.rolle === 'hausmeister') return zurueck('#/haeuser', 'Alle Häuser') + seiteHaus(h, hausName(h), (h.plz ? h.plz + ' ' : '') + h.ort, knopf('taetigkeit', 'Tätigkeit eintragen', { i: I.plus, id: h.id })) + wegZu(h) + arbeit(h.id);
      const v = R.verwalten(ich);
      const hier = (f) => meldungen().filter((m) => m.haus === id && offen(m) && f(m));
      return zurueck('#/haeuser', 'Alle Häuser') + seiteHaus(h, hausName(h), (h.weg ? 'WEG, ' : 'Miethaus, ') + (h.plz ? h.plz + ' ' : '') + h.ort, v ? knopf('eintrag', 'Eintrag ins Protokoll', { i: I.plus, id: h.id }) : knopf('auftrag', 'Auftrag erteilen', { i: I.plus, id: h.id })) +
        (v && !h.uebernommen && recht('haeuser') ? '<a class="kasten still" href="#/uebernahme/' + esc(h.id) + '"><b>Haus wird gerade übernommen</b><span>' + (NEUHAUS.offene(h) ? 'Noch offen: ' + NEUHAUS.offene(h) + (NEUHAUS.offene(h) === 1 ? ' Schritt' : ' Schritte') : 'Alles erledigt, jetzt abschließen') + '</span></a>' : '') +
        /* Links alles rund um Wohnungen und Mieter, rechts alles, was das Haus betrifft. */
        '<div class="spalten"><div><section class="haus-karte">' + fassade(h, true) + '</section>' + (v || wohnungen(h.id).some((w) => R.meine(S, ich, w.id)) ? abschnitt('Mieter/innen', wohnungsListe(h), v ? plus('wohnung-neu', 'Wohnung', h.id) : '') : '') + garagenListe(h) +
        (v && recht('haeuser') ? '<p class="textwege"><a class="textknopf" href="#/uebernahme/' + esc(h.id) + '">Checkliste der Übernahme</a></p>' : '') + (v ? meldungsListe('Meldungen aus den Wohnungen', hier((m) => m.wohnung), 'Nichts offen.') : '') + '</div><div>' +
        (v ? terminListe(id, plus('termin-neu', 'Termin', h.id)) + meldungsListe('Meldungen im Haus', hier((m) => !m.wohnung), 'Nichts offen.') +
          abschnitt('To-dos', liste(todos((t) => t.haus === id && t.faellig <= D.tag(60)).map((t) => todoZeile(t)), 'Nichts in den nächsten zwei Monaten.'), plus('todo', 'To-do', h.id)) : terminListe(id) + meldungsListe('Offene Meldungen und Aufträge', hier(() => true), 'Nichts offen.')) +
        (!v ? '' : abschnitt('Dokumente fürs Haus', hausAblage(id) + '<div class="wege">' + ablageLink(dokumente((d) => d.haus === id).length, id) + '</div>', '<span class="textwege"><a class="textknopf" href="#/erstellen">Aushang erstellen</a>' + plus('haus-dokument', 'Dokument', id) + '</span>')) +
        (v && recht('vertraege') ? abschnitt('Ordner für Vermieter', liste(ordnerListe((o) => o.haus === id).map(ordnerZeile), 'Noch keiner. Zum Beispiel für eine Neuvermietung.'), plus('ordner-neu', 'Ordner', id)) : '') +
        (v ? abschnitt('Leistungen', h.leistungen ? '<div class="leistungen">' + angaben([['Hausmeister', (finde(S.personen, h.hausmeister) || { name: 'Keiner' }).name]].concat(ALLTAG.filter((l) => (h.leistungen[l.k] || '0') !== '0').map((l) => [l.name, wieOft(h.leistungen[l.k])]))) + '</div>' : '<p class="leer">Noch nicht festgelegt.</p>', knopf('leistungen', h.leistungen ? 'Ändern' : 'Festlegen', { id: h.id, k: 'textknopf' })) + wartungen(h) + anteile(h) + schluesselAbschnittHaus(h) + abschnitt('Adresse', wegZu(h) + (h.plz ? '' : '<p class="rot-text">Die Postleitzahl fehlt noch. Erst damit finden Handwerker sicher hin.</p>'), knopf('adresse', 'Ändern', { id: h.id, k: 'textknopf' })) + abschnitt(recht('geld') ? 'Gebühr und Freigabe' : 'Freigabe', '<div class="leistungen">' + angaben([recht('geld') ? ['Gebühr je Wohnung', euro(h.gebuehr) + ' im Monat'] : null, ['Freigabe nötig', R.grenze(S, h.id) ? 'Über ' + euro(R.grenze(S, h.id)) : 'Immer']]) + '</div>', knopf('gebuehr', 'Ändern', { id: h.id, k: 'textknopf' })) + (recht('geld') ? abschnitt('Rechnungen', rechnungen(h), plus('rechnung', 'Rechnung', h.id)) : '') : '') + '</div></div>';
    },
    wohnung(id) {
      const w = finde(S.wohnungen, id);
      if (!w || !R.meine(S, ich, id) || ich.rolle === 'mieter') return SEITEN.fehlt();
      const h = hausVon(w.haus), p = mieterVon(id), v = R.verwalten(ich), e = finde(S.personen, w.vermieter);
      if (istGarage(w)) return zurueck('#/haus/' + h.id, hausName(h)) + seiteHaus(h, w.lage, hausName(h) + (v && e ? ', Eigentümer: ' + e.name : ''), v ? (w.vertrag ? knopf('garage-frei', 'Mietende eintragen', { id: id, k: 'knopf zwei' }) : knopf('garage-vermieten', 'Vermieten', { i: I.plus, id: id })) : knopf('auftrag', 'Auftrag erteilen', { i: I.plus, id: h.id + '/' + id })) +
        '<div class="spalten"><div>' + abschnitt('Vertrag', garageAngaben(w) + '<p>' + esc(p ? '' : garageStand(w)) + '</p>', v && p ? knopf('garage-vermieten', 'Ändern', { id: id, k: 'textknopf' }) : '') +
        (p ? abschnitt('Mieter', angaben([['Name', p.name], ['Wohnt', wohntIn(p) ? 'Im Haus, ' + wohntIn(p) : 'Nicht im Haus']]) + '<div class="wege">' + anrufen(p) + mailen(p) + '</div>') : '') + '</div><div>' +
        (p ? abschnitt('Dokumente', kacheln(id), plus('hochladen', 'Hochladen', id), '#/dokumente/alle/' + esc(id)) : '') +
        meldungsListe('Meldungen und Aufträge', meldungen().filter((m) => m.wohnung === id && (offen(m) || !frueherZu(m))), 'Noch keine.') + fruehereMieter(w) + '</div></div>';
      const kopf = v ? (p ? knopf('auszug', 'Auszug eintragen', { id: id, k: 'knopf zwei' }) : knopf('mieter-neu', 'Mieter eintragen', { i: I.plus, id: id })) : knopf('auftrag', 'Auftrag erteilen', { i: I.plus, id: h.id + '/' + id });
      return zurueck('#/haus/' + h.id, hausName(h)) + seiteHaus(h, p ? p.name : w.nutzung === 'selbst' ? 'Eigentümer wohnt selbst' : 'Zurzeit frei', w.lage + (w.qm ? ', ' + w.qm + ' m²' : '') + (w.mea ? ', Anteil ' + zahl2(w.mea) + '/' + zahl2(nennerVon(h.id)) : '') + (v && e ? ', Vermieter: ' + e.name : ''), kopf) +
        '<div class="spalten"><div>' + (p ? abschnitt('Mieter', personAngaben(p), v ? knopf('haushalt', 'Haushalt ändern', { id: p.id, k: 'textknopf' }) : '') + schluesselAbschnitt(p) : '') + neuvermietung(w) + inventarAbschnitt(w) + fruehereMieter(w) + '</div><div>' +
        abschnitt('Dokumente', kacheln(id), p ? plus('hochladen', 'Hochladen', id) : '', '#/dokumente/alle/' + esc(id)) +
        meldungsListe('Meldungen und Aufträge', meldungen().filter((m) => m.wohnung === id && (offen(m) || !frueherZu(m))), 'Noch keine.') +
        abschnitt('Wohnungsprotokoll', liste(protokoll((x) => x.wohnung === id || (x.wohnungen || []).includes(id)).map((x) => protokollZeile(x)), 'Noch nichts eingetragen.')) + '</div></div>';
    },
    /* Ein beendetes Mietverhältnis mit allem, was man bei einer Unstimmigkeit braucht. */
    frueher(wId, fId) {
      const w = finde(S.wohnungen, wId), f = w && finde(frueherVon(w), fId); if (!f || ich.rolle === 'mieter' || !R.meine(S, ich, wId)) return SEITEN.fehlt();
      const v = R.verwalten(ich), p = finde(S.personen, f.mieter) || {}, dazu = (x) => x.wohnung === wId && frueherZu(x) === f, inZeit = (z) => z.slice(0, 10) >= f.von && z.slice(0, 10) <= f.bis;
      const ks = (f.schluessel || []).map((x) => [x[1], x[2] + (x[3] < x[2] ? ', davon ' + (x[2] - x[3]) + ' nicht zurück' : ', alle zurück')]);
      const rs = S.rechnungen.filter((x) => x.wohnung === wId && R.rechnung(S, ich, x) && inZeit(x.datum)).sort(neuesteZuerst('datum'));
      return zurueck('#/wohnung/' + esc(wId), w.lage) + seite(f.name, ortVon({ haus: w.haus, wohnung: wId }) + ', ' + zeitraumText(f)) +
        '<div class="spalten"><div>' + abschnitt('Mietverhältnis', angaben([['Mietbeginn', datum(f.von)], ['Mietende', datum(f.bis)], ['Miete', euro(f.kalt || 0)], f.neben ? ['Nebenkosten', euro(f.neben)] : null, f.kaution ? ['Kaution', euro(f.kaution)] : null])) +
        abschnitt('Kontakt', angaben([['Neue Anschrift', f.anschrift || 'nicht angegeben'], ['Telefon', p.tel || 'nicht angegeben'], ['E-Mail', p.mail || 'nicht angegeben'], p.geboren ? ['Geboren am', datum(p.geboren)] : null]) + '<div class="wege">' + anrufen(p) + mailen(p) + '</div>', v ? knopf('frueher-anschrift', 'Ändern', { id: wId + '/' + fId, k: 'textknopf' }) : '') +
        (ks.length || f.moebel ? abschnitt('Übergabe beim Auszug', '<div class="leistungen">' + angaben(ks.concat(f.moebel ? [['Möbel des Vermieters', f.moebelFehlen ? 'Beanstandet: ' + f.moebelFehlen : 'Vollständig und heil']] : [])) + '</div>') : '') + '</div><div>' +
        abschnitt('Dokumente', liste(dokumente(dazu).map((d) => dokumentZeile(d)), 'Keine.'), v ? plus('frueher-dokument', 'Dokument', wId + '/' + fId) : '') +
        meldungsListe('Meldungen und Aufträge', meldungen().filter(dazu), 'Keine.') +
        abschnitt('Wohnungsprotokoll', liste(protokoll((x) => (x.wohnung === wId || (x.wohnungen || []).includes(wId)) && inZeit(x.zeit)).map((x) => protokollZeile(x)), 'Nichts eingetragen.')) +
        (rs.length ? abschnitt('Rechnungen zur Wohnung', liste(rs.map((x) => rechnungZeile(x)), '')) : '') + '</div></div>' +
        '<p class="klein leise">Der jetzige Mieter sieht davon nichts.</p>' + (v ? '<div class="textwege">' + knopf('frueher-weg', 'Endgültig löschen', { id: wId + '/' + fId, k: 'textknopf' }) + '</div>' : '');
    },
    todos() {
      if (!R.verwalten(ich)) return SEITEN.fehlt();
      return seite('To-dos', 'Erledigtes landet mit Datum im Hausprotokoll.', knopf('todo', 'To-do anlegen', { i: I.plus })) +
        notfallBalken() + faelligeTodos('', true) + abschnitt('Demnächst', liste(todos((t) => t.faellig > heute()).map((t) => todoZeile(t, true)), 'Nichts geplant.'));
    },
    geld() {
      if (!R.verwalten(ich)) return SEITEN.fehlt();
      const miete = (h) => wohnungen(h.id).map((w) => mieterVon(w.id)).filter(Boolean).reduce((s, p) => s + p.kalt + p.neben, 0) + garagen(h.id).reduce((s, g) => s + ((g.vertrag || {}).miete || 0), 0);
      const gebuehr = (h) => wohnungen(h.id).length * h.gebuehr, summe = (l, f) => l.reduce((s, x) => s + f(x), 0), offenR = meineRechnungen().filter((r) => !r.bezahlt);
      return seite('Finanzen', 'Übersicht je Haus, ohne Verbindung zu einem Bankkonto', knopf('rechnung', 'Rechnung eintragen', { i: I.plus })) +
        '<div class="summen"><div><b>' + esc(euro(summe(offenR, (r) => r.betrag))) + '</b><span>offene Rechnungen</span></div><div><b>' + esc(euro(summe(S.haeuser, gebuehr))) + '</b><span>Verwaltungsgebühr im Monat</span></div><div><b>' + esc(euro(summe(S.haeuser, miete))) + '</b><span>vereinbarte Mieten im Monat</span></div><div><b>' + S.wohnungen.filter((w) => !istGarage(w) && !mieterVon(w.id)).length + '</b><span>freie Wohnungen</span></div></div>' +
        S.haeuser.map((h) => abschnitt(hausName(h), '<p class="leise klein" style="padding-top:10px">' + esc('Gebühr ' + euro(gebuehr(h)) + ' im Monat (' + wohnungen(h.id).length + ' × ' + euro(h.gebuehr) + '), Mieten ' + euro(miete(h))) + '</p><div class="wege"><a class="kontaktweg" href="#/kosten/' + esc(h.id) + '">' + I.abrechnung + 'Kosten je Jahr</a>' + knopf('heizkosten', 'Heizkostenabrechnung', { id: h.id, k: 'kontaktweg', i: I.plus }) + '</div>' + rechnungen(h), plus('gebuehr', 'Gebühr ändern', h.id).replace(I.plus, ''))).join('');
    },
    /* Ein Jahr eines Hauses: jede Kostenart mit ihrem Schlüssel, darunter der Betrag jeder Wohnung. Der Vermieter sieht nur seine Wohnungen. */
    kosten(hId, jahr0) {
      const h = hausVon(hId), v = R.verwalten(ich); if (!h || !(v || ich.rolle === 'vermieter') || !R.haus(S, ich, hId)) return SEITEN.fehlt();
      const alle = S.rechnungen.filter((r) => r.haus === hId && R.gemeinschaft(r) && R.rechnung(S, ich, r)), jahre = [...new Set(alle.map(D.jahrVon).concat(heute().slice(0, 4)))].sort().reverse(), jahr = jahre.includes(statusFilter['k-jahr']) ? statusFilter['k-jahr'] : jahre.includes(jahr0) ? jahr0 : jahre[0];
      const rs = alle.filter((r) => D.jahrVon(r) === jahr && !D.jeWohnung(S, r).enthalten), arten = RECHNUNGSARTEN.filter((a) => rs.some((r) => rechnungsArt(r) === a)), rund = (n) => Math.round(n * 100) / 100, vorlaeufig = rs.some((r) => D.jeWohnung(S, r).vorlaeufig);
      const summe = (f) => rund(rs.filter(f).reduce((n, r) => n + r.betrag, 0)), je = {}; rs.forEach((r) => D.jeWohnung(S, r).zeilen.forEach((z) => { const x = je[z.wohnung] = je[z.wohnung] || {}, a = rechnungsArt(r); x[a] = rund((x[a] || 0) + z.betrag); }));
      const zeile = (id) => arten.map((a) => (je[id] || {})[a] || 0), ws = S.wohnungen.filter((w) => w.haus === hId && je[w.id] && (v || w.vermieter === ich.id)), plusAlle = (z) => rund(z.reduce((n, x) => n + x, 0)), geld = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const schluessel = (a) => [...new Set(rs.filter((r) => rechnungsArt(r) === a).map((r) => { const x = D.jeWohnung(S, r); return D.SCHLUESSEL[x.vorlaeufig ? 'flaeche' : x.schluessel] + (x.vorlaeufig ? ', vorläufig' : ''); }))].join(' und '), verteilt = plusAlle(Object.keys(je).map((id) => plusAlle(zeile(id)))), ganz = summe(() => true);
      const eigene = ws.map((w) => zeile(w.id)), zusammen = arten.map((a, i) => plusAlle(eigene.map((z) => z[i])));
      return zurueck(v ? '#/geld' : '#/rechnungen', v ? 'Finanzen' : 'Rechnungen') + seite('Kosten ' + jahr, hausName(h) + (vorlaeufig || jahr === heute().slice(0, 4) ? ', vorläufiger Stand' : ''), v ? knopf('heizkosten', 'Heizkostenabrechnung eintragen', { i: I.plus, id: hId + '/' + jahr, k: vorlaeufig ? 'knopf' : 'knopf zwei' }) : '') +
        '<div class="auswahl"><label><span>Jahr</span><select class="filter" data-filter="k-jahr">' + jahre.map((j) => '<option' + (j === jahr ? ' selected' : '') + '>' + j + '</option>').join('') + '</select></label></div>' +
        (vorlaeufig ? '<p class="leise">Die Heizkosten sind vorläufig nach Wohnfläche verteilt. Sobald die Heizkostenabrechnung ' + jahr + ' eingetragen ist, gelten die Beträge daraus.</p>' : '') +
        abschnitt('Kosten im ganzen Haus', '<div class="tafel"><table><thead><tr><th scope="col">Kostenart</th><th scope="col">Verteilt nach</th><th scope="col">Euro</th></tr></thead><tbody>' + arten.map((a) => '<tr><th scope="row">' + esc(a) + '</th><td>' + esc(schluessel(a)) + '</td><td>' + geld(summe((r) => rechnungsArt(r) === a)) + '</td></tr>').join('') + '<tr class="summe"><th scope="row">Zusammen</th><td></td><td>' + geld(ganz) + '</td></tr></tbody></table></div>') +
        abschnitt(v ? 'Anteil je Wohnung in Euro' : 'Meine Wohnungen in Euro', ws.length ? '<div class="tafel breit"><table><thead><tr><th scope="col">Wohnung</th><th scope="col">Zusammen</th>' + arten.map((a) => '<th scope="col">' + esc(a) + '</th>').join('') + '</tr></thead><tbody>' + ws.map((w, i) => '<tr><th scope="row">' + esc(w.lage) + '<small>' + esc(v ? (finde(S.personen, w.vermieter) || { name: '' }).name : (mieterVon(w.id) || { name: 'Zurzeit frei' }).name) + '</small></th><td><b>' + geld(plusAlle(eigene[i])) + '</b></td>' + eigene[i].map((n) => '<td>' + geld(n) + '</td>').join('') + '</tr>').join('') + '<tr class="summe"><th scope="row">Zusammen</th><td>' + geld(plusAlle(zusammen)) + '</td>' + zusammen.map((n) => '<td>' + geld(n) + '</td>').join('') + '</tr></tbody></table></div>' : '<p class="leer">Noch keine Kosten.</p>') +
        (v && verteilt !== ganz ? '<p class="rot-text">' + geld(rund(ganz - verteilt)) + ' € sind noch nicht verteilt. Bitte die Miteigentumsanteile prüfen.</p>' : '');
    },
    weg: (hId, r, jahr, wer) => WEG.seite(hId, r, jahr, wer) || SEITEN.fehlt(),
    protokoll(hId, was) {
      const h = hausVon(hId), v = R.verwalten(ich); if (!h || !['verwaltung', 'vermieter'].includes(ich.rolle) || !R.haus(S, ich, hId) || !['hausprotokoll', 'wohnungsprotokoll'].includes(was)) return SEITEN.fehlt();
      const imHausTeil = was === 'hausprotokoll', w = imHausTeil ? [] : WEG.gewaehlt(hId, true), im = (x) => x.haus === hId && inWohnung(x) !== imHausTeil && (!w.length || w.includes(x.wohnung) || (x.wohnungen || []).some((y) => w.includes(y)));
      const offene = meldungen().filter((m) => im(m) && offen(m)).map((m) => (nurInfo(m) ? infoZeile(m) : meldungZeile(m))).concat(imHausTeil ? infoTermine(hId).map((t) => geplantZeile({ id: t.id, haus: t.haus, text: t.titel, faellig: t.start })).concat(geplant(hId).map((t) => geplantZeile(t))) : termine(hId).filter((t) => t.wohnung && WEG.passt(w, t.wohnung)).map((t) => terminZeile(t)));
      const fertig = protokoll(im), monate = [...new Set(fertig.map((p) => p.zeit.slice(0, 7)))];
      return seite(imHausTeil ? 'Hausprotokoll' : 'Wohnungsprotokoll', hausName(h) + (imHausTeil ? ', alles rund ums Haus' : ', Arbeiten in den Wohnungen'), (v && imHausTeil ? knopf('eintrag', 'Eintragen', { i: I.plus, id: hId }) : '') + werkzeuge('seite-pdf', '')) + (imHausTeil ? '' : WEG.leiste(hId, true)) +
        '<div class="spalten"><div>' + abschnitt('Steht an', liste(offene, 'Gerade steht nichts an.')) + '</div><div>' + (monate.length ? monate.map((mo, i) => abschnitt((i ? '' : 'Erledigt, ') + alsDatum(mo + '-01').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), liste(fertig.filter((p) => p.zeit.startsWith(mo)).map((p) => protokollZeile(p)), ''))).join('') : abschnitt('Erledigt', '<p class="leer">Noch nichts erledigt.</p>')) + '</div></div>';
    },
    termine() {
      if (!['vermieter', 'mieter'].includes(ich.rolle)) return SEITEN.fehlt();
      const monat = kalMonat || heute().slice(0, 7), erster = alsDatum(monat + '-01'), start = (erster.getDay() + 6) % 7, tage = new Date(erster.getFullYear(), erster.getMonth() + 1, 0).getDate(), alle = S.termine.filter((t) => R.termin(S, ich, t)).sort((a, b) => (a.start < b.start ? -1 : 1));
      const zelle = (n) => { const tag = monat + '-' + String(n).padStart(2, '0'), ts = alle.filter((t) => t.start.startsWith(tag)); return '<button type="button" data-a="kal-tag" data-id="' + tag + '"' + (tag === heute() ? ' aria-current="date"' : '') + ' aria-pressed="' + (tag === kalTag) + '" aria-label="' + esc(datum(tag) + (ts.length ? ', ' + ts.map((t) => t.titel).join(', ') : '')) + '"><b>' + n + '</b>' + ts.slice(0, 2).map((t) => '<span class="' + (t.eigen ? 'eigen' : '') + '">' + esc(t.titel) + '</span>').join('') + (ts.length > 2 ? '<span class="mehr">+' + (ts.length - 2) + '</span>' : '') + '</button>'; };
      const liste1 = kalTag ? alle.filter((t) => t.start.startsWith(kalTag)) : termine();
      return seite('Termine', ich.rolle === 'mieter' ? 'Wann jemand kommt oder etwas ansteht' : 'Von der Hausverwaltung und eigene', ich.rolle === 'mieter' ? '' : knopf('termin-eigen', 'Termin eintragen', { i: I.plus, id: kalTag })) + '<div class="kalenderseite"><section><div class="kal-kopf"><button type="button" data-a="kal-monat" data-id="-1" aria-label="Monat davor">' + I.zurueck + '</button><h2>' + esc(erster.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })) + '</h2><button type="button" class="vor" data-a="kal-monat" data-id="1" aria-label="Monat danach">' + I.zurueck + '</button></div><div class="kal-tage" aria-hidden="true">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((t) => '<span>' + t + '</span>').join('') + '</div><div class="kal">' + '<i></i>'.repeat(start) + Array.from({ length: tage }, (x, i) => zelle(i + 1)).join('') + '<i></i>'.repeat((7 - (start + tage) % 7) % 7) + '</div></section>' +
        abschnitt(kalTag ? alsDatum(kalTag).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Nächste Termine', liste(liste1.slice(0, 12).map((t) => terminZeile(t, ich.rolle !== 'mieter')), kalTag ? 'An diesem Tag steht nichts an.' : 'Keine Termine geplant.'), kalTag ? knopf('kal-tag', 'Alle zeigen', { id: kalTag, k: 'textknopf' }) : '') + '</div>';
    },
    erstellen: (vorlage, hId, bezug) => AUSHANG.seite(vorlage, hId, bezug) || SEITEN.fehlt(),
    uebernahme: (hId, teil) => NEUHAUS.seite(hId, teil) || SEITEN.fehlt(),
    rollen: () => NEUHAUS.rollen() || SEITEN.fehlt(),
    zugaenge: () => NEUHAUS.zugaenge() || SEITEN.fehlt(),
    fehlt: () => seite('Hier gibt es nichts zu sehen', 'Die Seite existiert nicht oder gehört zu einem anderen Zugang.') + '<a class="knopf" href="#/start">Zur Startseite</a>'
  };
  /* Einen Besuch trägt ein, wer davon weiß: die Firma mit Zugang selbst, sobald sie im Haus ist, sonst die Hausverwaltung. Mieter müssen nie etwas bestätigen. */
  const besuchOffen = (t) => ['mieter', 'info'].includes(t.fuer) && !t.meldung && !t.besichtigung && !t.erledigt && (R.verwalten(ich) ? D.terminEnde(t) < jetzt() : t.handwerker === ich.id && ich.rolle === 'handwerker' && t.start <= jetzt());
  /* Besuche, die vorbei sind: Erst wenn die Hausverwaltung sie bestätigt, stehen sie im Wohnungsprotokoll der Vermieter. */
  function vergangeneBesuche(hId) {
    const ts = S.termine.filter((t) => besuchOffen(t) && (!hId || t.haus === hId)).sort(neuesteZuerst('start'));
    return ts.length ? abschnitt(R.verwalten(ich) ? 'Besuch bestätigen' : 'Besuch eintragen', liste(ts.map((t) => '<div class="zeile">' + zeichen(t.titel) + '<button type="button" class="ziel" data-a="termin" data-id="' + esc(t.id) + '"><b>' + esc(t.titel) + '</b><small>' + esc(hausName(hausVon(t.haus)) + ' · ' + wann(t.start)) + '</small></button>' + knopf('besuch-erledigt', R.verwalten(ich) ? 'Bestätigen' : 'Erledigt', { id: t.id, k: 'textknopf' }) + '</div>'), '')) : '';
  }
  /* Überfälliges steht für sich, damit es nicht zwischen den Aufgaben von heute untergeht. */
  const notfallTodo = (m) => '<div class="zeile"><span class="abhaken rot-text">' + I.achtung + '</span><a class="ziel" href="#/meldung/' + esc(m.id) + '"><b>' + esc(m.titel) + '</b><small>' + esc(hausName(hausVon(m.haus))) + ' · <span class="rot-text">Notfall</span> · ' + esc(wann(m.zeit)) + '</small></a>' + I.weiter + '</div>';
  const terminTodo = (m) => '<div class="zeile"><span class="abhaken">' + I.kalender + '</span><a class="ziel" href="#/meldung/' + esc(m.id) + '"><b>Neuen Termin vereinbaren: ' + esc(m.titel) + '</b><small>' + esc(ortVon(m) + ' · ' + m.terminNeu) + '</small></a>' + I.weiter + '</div>';
  function faelligeTodos(rechts, mitNotfall) {
    const spaet = todos((t) => t.faellig < heute());
    return abschnitt('Überfällig', liste(spaet.map((t) => todoZeile(t, true)), 'Nichts überfällig.'), spaet.length ? '<span class="punkt">' + spaet.length + '</span>' : '') +
      abschnitt('Heute', liste((mitNotfall ? notfaelle().map(notfallTodo).concat(terminOffen().map(terminTodo)) : []).concat(todos((t) => t.faellig === heute()).map((t) => todoZeile(t, true))), 'Für heute ist alles erledigt.'), rechts);
  }
  const ueberfaellig = (r) => !r.bezahlt && R.verwalten(ich) && D.zahlbarBis(r) < heute();
  /* Für die Hausverwaltung: was auf jeden Eigentümer entfällt, mit einer fertigen E-Mail an ihn. */
  /* Beträge je Wohnung aus der Heizkostenabrechnung; der Vermieter sieht nur seine. */
  function heizBlatt(r) {
    const zs = D.jeWohnung(S, r).zeilen.filter((z) => R.verwalten(ich) || z.vermieter === ich.id);
    return '<h3 class="kalender-titel">Je Wohnung</h3><div class="leistungen">' + angaben(zs.map((z) => { const w = finde(S.wohnungen, z.wohnung), p = mieterVon(z.wohnung); return [w.lage + (p ? ', ' + p.name : ''), euro(z.betrag)]; }).concat(zs.length > 1 ? [['Zusammen', euro(Math.round(zs.reduce((n, z) => n + z.betrag, 0) * 100) / 100), 1]] : [])) + '</div>' + (r.inhalt ? knopf('oeffnen', 'PDF öffnen', { id: r.id }) : '') + (R.verwalten(ich) ? '<p>' + knopf('heizkosten', 'Ändern', { id: r.haus + '/' + r.heizkosten, k: 'knopf zwei' }) + '</p>' : '');
  }
  function aufteilung(r) {
    const v = D.verteilung(S, r), vs = v.zeilen, summe = Math.round(vs.reduce((n, x) => n + x.betrag, 0) * 100) / 100, kopf = '<h3 class="kalender-titel">Aufteilung auf die Eigentümer</h3>';
    if (v.ausRuecklage) return kopf + '<p>Bezahlt aus der Erhaltungsrücklage. Kein Eigentümer zahlt dafür noch einmal.</p>';
    if (v.enthalten) return kopf + '<p>Steckt in der Heizkostenabrechnung ' + esc(D.jahrVon(r)) + ' und wird dort je Wohnung verteilt.</p>';
    return kopf + (v.vorlaeufig ? '<p class="leise">Vorläufig nach Wohnfläche. Endgültig wird es mit der Heizkostenabrechnung ' + esc(D.jahrVon(r)) + '.</p>' : '') + liste(vs.map((x) => { const p = finde(S.personen, x.vermieter), h = hausName(hausVon(r.haus)), mail = '?subject=' + encodeURIComponent((r.heizkosten ? '' : 'Rechnung ') + r.text + ', ' + h) + '&body=' + encodeURIComponent('Guten Tag ' + p.name + ',\n\nfür ' + h + (r.heizkosten ? ' liegt die ' : ' ist eine Rechnung eingegangen: ') + r.text + (r.heizkosten ? ' vor, zusammen ' : ', ') + euro(r.betrag) + '.\n\nAuf Sie entfallen ' + euro(x.betrag) + ', ' + teilText(r, x) + '.\n\nAlles steht in der App unter „Rechnungen“.\n\nViele Grüße\n' + ich.name);
      return '<div class="kontakt"><div class="angebot"><b>' + esc(p.name) + '</b><span class="zahl">' + esc(euro(x.betrag)) + '</span></div><small>' + esc(teilText(r, x)) + '</small>' + (p.mail ? '<div class="wege">' + mailen(p, mail) + '</div>' : '') + '</div>'; }), 'Für dieses Haus sind noch keine Anteile eingetragen.') + (vs.length && summe !== r.betrag ? '<p class="rot-text">' + esc(euro(Math.round((r.betrag - summe) * 100) / 100)) + ' sind noch nicht verteilt, weil Anteile fehlen.</p>' : '');
  }
  /* Neuvermietung: die Besichtigungen einer Wohnung. Der Vermieter sieht, dass etwas geschieht, aber nicht, wer kommt. */
  function neuvermietung(w) {
    const v = R.verwalten(ich), ts = S.termine.filter((t) => t.besichtigung && t.wohnung === w.id).sort(neuesteZuerst('start'));
    const os = ordnerListe((o) => o.wohnung === w.id);
    if (!v && !ts.length && !os.length) return '';
    return abschnitt('Neuvermietung', liste(os.map(ordnerZeile).concat(ts.map((t) => { const vorbei = D.terminEnde(t) < jetzt(), stand = vorbei ? 'War am ' + datum(t.start) : wartetAufJa(t) ? 'Wartet auf Mieter' : 'Bestätigt', text = I.kalender + '<div><b>' + esc(v ? 'Besichtigung mit ' + t.interessent : 'Besichtigung') + '</b><small>' + esc(wann(t.start)) + '</small></div><span class="status">' + esc(stand) + '</span>'; return v ? '<button type="button" class="zeile" data-a="termin" data-id="' + esc(t.id) + '">' + text + I.weiter + '</button>' : '<div class="zeile">' + text + '</div>'; })), 'Noch keine Besichtigung.'), v ? '<span class="textwege">' + plus('besichtigung', 'Besichtigung', w.id) + plus('ordner-neu', 'Ordner', w.haus + '/' + w.id) + '</span>' : '') + (v && !mieterVon(w.id) ? '<p class="leise">Ist jemand gefunden, oben „Mieter eintragen“. Dabei lassen sich Mietvertrag und Rechnung für den Vermieter gleich mit anlegen.</p>' : '');
  }
  /* Miteigentumsanteile eines Hauses. Die Hausverwaltung sieht alle, der Vermieter nur seine. */
  function anteile(h) {
    const v = R.verwalten(ich), ws = S.wohnungen.filter((w) => w.haus === h.id && (v || w.vermieter === ich.id) && (w.mea || !istGarage(w))), summe = Math.round(ws.reduce((n, w) => n + (w.mea || 0), 0) * 100) / 100, fehlt = v && summe !== nennerVon(h.id);
    return abschnitt(v ? 'Miteigentumsanteile' : 'Mein Anteil am Gemeinschaftseigentum', '<div class="leistungen">' + angaben(ws.map((w) => [w.lage + (v ? ', ' + (finde(S.personen, w.vermieter) || { name: '' }).name : ''), w.mea ? anteilText(w.mea, h.id) : 'Noch nicht eingetragen']).concat([['Zusammen', anteilText(summe, h.id), 1]])) + '</div>' + (fehlt ? '<p class="rot-text">Zusammen müssen es ' + zahl2(nennerVon(h.id)) + ' sein. Die Anteile stehen in der Teilungserklärung.</p>' : ''), v ? knopf('anteile', summe ? 'Ändern' : 'Eintragen', { id: h.id, k: 'textknopf' }) : '');
  }
  const UMLAGEARTEN = RECHNUNGSARTEN.filter((a) => !['Reparatur', 'Verwaltung', 'Einrichtung', 'Kauf der Immobilie'].includes(a));
  const HAUSARTEN = RECHNUNGSARTEN.filter((a) => a !== 'Kauf der Immobilie');
  const schluesselAbschnittHaus = (h) => abschnitt('Verteilung der Kosten', '<div class="leistungen">' + angaben(HAUSARTEN.map((a) => [a, D.SCHLUESSEL[D.standardSchluessel(S, h.id, a)]])) + '</div>', knopf('schluessel-haus', 'Ändern', { id: h.id, k: 'textknopf' }));
  function rechnungZeile(r, mitHaus) {
    const ort = r.wohnung ? (finde(S.wohnungen, r.wohnung) || {}).lage + (ich.rolle === 'vermieter' && mieterVon(r.wohnung) ? ', ' + mieterVon(r.wohnung).name : '') : anteilig(r) ? (D.verteilung(S, r).enthalten ? 'Ganzes Haus, ' : 'Ganzes Haus, mein Anteil ') + teilText(r, meinTeil(r), true) : 'Ganzes Haus';
    return '<button type="button" class="zeile" data-a="rechnung-zeigen" data-id="' + esc(r.id) + '">' + I.abrechnung + '<div><b>' + esc(r.text) + '</b><small>' + esc([mitHaus === true ? hausName(hausVon(r.haus)) : '', ort, datum(r.datum)].filter(Boolean).join(' · ')) + '</small></div><span class="rechnungswert"><span class="zahl">' + esc(euro(meinBetrag(r))) + '</span><small>' + (anteilig(r) ? 'von ' + esc(euro(r.betrag)) : r.eigen && r.bezahlt ? 'Selbst eingetragen' : r.heizkosten ? 'Verteilt' : r.bezahlt ? 'Bezahlt' : ueberfaellig(r) ? '<span class="rot-text">Überfällig</span>' : 'Offen') + '</small></span></button>';
  }
  function rechnungen(h) {
    const rs = meineRechnungen(h.id).sort((a, b) => a.bezahlt - b.bezahlt || neuesteZuerst('datum')(a, b));
    return liste(rs.map((r) => '<div class="kontakt eine">' + rechnungZeile(r) + (r.bezahlt ? '' : knopf('bezahlt', 'Als bezahlt', { id: r.id, k: 'textknopf' })) + '</div>'), 'Keine Rechnungen.');
  }
  /* Welche Schlüssel jemand bekommen hat. Garagendrücker gehören zur Garage und zählen hier mit. */
  const SCHLUESSEL = [['wohnung', 'Wohnungsschlüssel'], ['haus', 'Hausschlüssel'], ['briefkasten', 'Briefkastenschlüssel'], ['keller', 'Kellerschlüssel']];
  const garagenVon = (p) => S.wohnungen.filter((w) => istGarage(w) && w.vertrag && w.vertrag.mieter === p.id);
  function schluesselVon(p) {
    const k = p.schluessel || {}, gs = garagenVon(p);
    return SCHLUESSEL.map((x) => [x[0], x[1], k[x[0]] || 0]).concat(gs.map((g) => ['g-' + g.id, 'Garagendrücker' + (gs.length > 1 ? ', ' + g.lage : ''), g.vertrag.druecker || 0]), k.andere ? [['andere', k.andere, k.andereAnzahl || 1]] : []).filter((x) => x[2] > 0);
  }
  function schluesselAbschnitt(p) {
    const ks = schluesselVon(p), am = (p.schluessel || {}).am;
    return abschnitt('Schlüssel', ks.length ? '<div class="leistungen">' + angaben(ks.map((x) => [x[1], String(x[2])]).concat(am ? [['Übergeben am', datum(am)]] : [])) + '</div>' : '<p class="leer">Noch nicht eingetragen.</p>', R.verwalten(ich) ? knopf('schluessel', ks.length ? 'Ändern' : 'Eintragen', { id: p.id, k: 'textknopf' }) : '');
  }
  /* Möbel und Geräte, die dem Vermieter gehören. Sie stehen an der Wohnung, der nächste Mieter übernimmt sie. */
  const INVENTAR = ['Einbauküche', 'Herd und Backofen', 'Kühlschrank', 'Spülmaschine', 'Waschmaschine', 'Badmöbel', 'Einbauschrank', 'Lampen'];
  function inventarAbschnitt(w) {
    const da = w.inventar || [];
    return abschnitt('Möbel des Vermieters', da.length ? '<ul class="liste kurz">' + da.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' + (w.inventarText ? '<p class="leise" style="margin-top:10px">' + esc(w.inventarText) + '</p>' : '') : '<p class="leer">' + (R.verwalten(ich) ? 'Noch nicht eingetragen.' : 'Keine eingetragen.') + '</p>', R.verwalten(ich) ? knopf('inventar', da.length ? 'Ändern' : 'Eintragen', { id: w.id, k: 'textknopf' }) : '');
  }
  /* Die angehakten Wartungen, jede führt zu ihrem To-do mit Zeitraum, Firmen und letztem Besuch. */
  function wartungen(h) {
    const ts = S.todos.filter((t) => t.haus === h.id && (leistungVon(t) || {}).wartung).sort((a, b) => (a.faellig < b.faellig ? -1 : 1));
    return abschnitt('Wartungen', liste(ts.map((t) => { const l = leistungVon(t), da = termine(h.id).find((x) => x.titel === l.name); return '<a class="zeile" href="#/todo/' + esc(t.id) + '"><div><b>' + esc(l.name) + '</b><small>' + esc(wieOft(h.leistungen[l.k]) + ' · ' + (da ? 'Termin ' + wann(da.start) : 'organisieren bis ' + datum(t.faellig))) + '</small></div>' + I.weiter + '</a>'; }), 'Noch keine ausgewählt.'), knopf('wartungen', ts.length ? 'Ändern' : 'Auswählen', { id: h.id, k: 'textknopf' }));
  }
  /* Garagen und Stellplätze je Haus: wer sie hat und was sie kostet. */
  const garageStand = (g) => { const p = mieterVon(g.id); return p ? p.name + (wohntIn(p) ? ', ' + wohntIn(p) : ', nicht im Haus') + ' · ' + euro(g.vertrag.miete) : g.vertrag && g.vertrag.selbst ? 'Eigentümer nutzt ihn selbst'.replace('ihn', /^Garage/.test(g.typ) ? 'sie' : 'ihn') : 'Zurzeit frei'; };
  const wohntIn = (p) => { const w = finde(S.wohnungen, p.wohnung); return w && !istGarage(w) ? w.lage : ''; };
  const meineGaragen = () => garagenVon(ich);
  const garageAngaben = (g) => { const x = g.vertrag || {}; return angaben([['Art', g.typ], x.seit ? ['Vermietet seit', datum(x.seit)] : null, x.miete ? ['Miete im Monat', euro(x.miete)] : null, x.druecker ? ['Garagendrücker', String(x.druecker)] : null]); };
  function garagenListe(h) {
    const v = R.verwalten(ich), gs = garagen(h.id).filter((g) => R.meine(S, ich, g.id));
    if (!v && !gs.length) return '';
    return abschnitt('Garagen und Stellplätze', liste(gs.map((g) => { const n = offeneIn(g.id); return '<a class="zeile" href="#/wohnung/' + esc(g.id) + '">' + garageBild + '<div><b>' + esc(g.lage) + '</b><small>' + esc(garageStand(g)) + '</small></div>' + (n ? '<span class="punkt" role="img" aria-label="' + n + ' offen">' + n + '</span>' : '') + I.weiter + '</a>'; }), 'Noch keine angelegt.'), v ? plus('garage-neu', 'Hinzufügen', h.id) : '');
  }
  function wohnungsListe(h) {
    return liste(wohnungen(h.id).filter((w) => R.meine(S, ich, w.id)).map((w) => { const p = mieterVon(w.id), n = offeneIn(w.id); return '<a class="zeile" href="#/wohnung/' + esc(w.id) + '">' + haushaltBild(p) + '<div><b>' + esc(p ? p.name : w.nutzung === 'selbst' ? 'Eigentümer wohnt selbst' : 'Zurzeit frei') + '</b><small>' + esc(w.lage + (w.qm ? ', ' + w.qm + ' m²' : '')) + '</small></div>' + (n ? '<span class="punkt" role="img" aria-label="' + n + ' offen">' + n + '</span>' : '') + I.weiter + '</a>'; }), 'Noch keine Wohnungen.');
  }

  const NAV = {
    mieter: [['start', 'Start', I.start], ['termine', 'Termine', I.kalender], ['dokumente', 'Dokumente', I.dokument], ['daten', 'Meine Daten', I.person]],
    vermieter: [['start', 'Start', I.start], ['termine', 'Termine', I.kalender], ['haeuser', 'Häuser', I.haus], ['meldungen', 'Aufträge', I.meldung], ['dokumente', 'Dokumente', I.dokument], ['rechnungen', 'Rechnungen', I.abrechnung]],
    handwerker: [['start', 'Aufträge', I.meldung]],
    hausmeister: [['start', 'Heute', I.start], ['haeuser', 'Häuser', I.haus]],
    verwaltung: [['dashboard', 'Dashboard', I.dashboard], ['start', 'Heute', I.start], ['meldungen', 'Meldungen', I.meldung], ['todos', 'To-dos', I.todo], ['haeuser', 'Häuser', I.haus], ['erstellen', '<span class="nur-lang">Dokumente erstellen</span><span class="nur-kurz">Erstellen</span>', I.dokument], ['geld', 'Finanzen', I.geld], ['personal', 'Personal', I.person]]
  };
  const GEHOERT = { weg: 'haeuser', uebernahme: 'haeuser', zugaenge: 'personal', rollen: 'personal', protokoll: 'haeuser', frueher: 'haeuser', ordner: 'haeuser', ablage: 'haeuser', kosten: 'geld', todo: 'todos', dokumente: 'haeuser', meldung: 'meldungen', haus: 'haeuser', wohnung: 'haeuser' };

  /* Name, Zeichen und Slogan stehen an einer Stelle: D.FIRMA in daten.js und MARKE oben. */
  const TUER_BILD = () => '<div class="tuer"><div class="tuer-bild"><div class="tuer-marke"><a class="tuer-name" href="#/">' + MARKE + esc(D.FIRMA.name) + '</a><p class="tuer-slogan">' + esc(D.FIRMA.slogan) + '</p><p class="tuer-unter">' + esc(D.FIRMA.unter) + '</p></div>' + fassade(D.beispieldaten().haeuser[0], false, true) + '</div>';
  /* Die Startseite für alle: Name und Slogan, oben rechts der Login. Wer über einen Link auf eine bestimmte Seite kommt,
   * steht gleich bei der Auswahl des Zugangs. */
  const aufStartseite = () => ['', '#', '#/', '#/start'].includes(location.hash);
  const startseite = () => '<div class="empfang"><header><a class="tuer-name" href="#/">' + MARKE + esc(D.FIRMA.name) + '</a><a class="knopf hell" href="#/login">Login</a></header><main><h1 class="tuer-slogan" tabindex="-1">' + esc(D.FIRMA.slogan) + '</h1><p class="tuer-unter">' + esc(D.FIRMA.unter) + '</p></main>' + fassade(D.beispieldaten().haeuser[0], false, true) + '</div>';
  function anmeldung() {
    if (aufStartseite()) return startseite();
    if (MIT_SERVER) return SERVER.tuer(location.hash.slice(2).split('/'));
    const wahl = [['hartmann', 'Mieter', 'Schäden melden, Dokumente und Daten ansehen'], ['seidl', 'Vermieter', 'Häuser und Mieter im Blick, Aufträge erteilen'], ['brandt', 'Hausverwaltung', 'Meldungen, To-dos, Häuser und Geld']];
    return TUER_BILD() + '<main class="tuer-wahl"><h1 tabindex="-1">Login</h1><p class="leise">Welcher Zugang soll es sein?</p><div class="rollen">' +
      wahl.filter((w) => finde(S.personen, w[0])).map((w) => '<button type="button" class="rolle" data-a="rein" data-id="' + w[0] + '"><b>' + w[1] + '</b><span>' + w[2] + '</span>' + I.weiter + '</button>').join('') +
      '<button type="button" class="rolle" data-a="wer-arbeitet"><b>Handwerker</b><span>Hausmeister, Schornsteinfeger, Schlosser und andere</span>' + I.weiter + '</button></div><details><summary>Als andere Person ansehen</summary><div class="feld"><label for="andere">Person</label><select id="andere"><option value="">Bitte wählen</option>' + S.personen.filter((p) => !p.ohneApp && (p.rolle !== 'mieter' || p.wohnung)).map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name + ', ' + rolleVon(p)) + '</option>').join('') + '</select></div></details>' +
      '<p class="demo klein leise">Vorführung: Alle Häuser, Personen und Beträge sind erfunden. Eingaben bleiben nur in diesem Browser. Bitte keine echten Daten eintragen.</p></main></div>';
  }
  let letzteSeite = null, kalMonat = '', kalTag = '';
  /* Personal: Kontakte nach Beruf, dazu die Suche nach Person, Firma oder Beruf mit Vorschlägen. */
  let kontaktSuche = '';
  const AUCH = { Schornsteinfeger: 'Kaminkehrer', 'Sanitär': 'Klempner Installateur', Schreiner: 'Tischler', Reinigung: 'Putzfirma Putzkraft', Winterdienst: 'Streudienst' };
  const flach = (t) => t.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const passt = (text) => { const t = flach(text); return flach(kontaktSuche).split(/\s+/).every((wort) => t.includes(wort)); };
  const berufText = (b) => b + ' ' + (AUCH[b] || '');
  const imBeruf = (b) => S.personen.filter((p) => R.arbeitet(p) && rolleVon(p) === b).sort(nachName);
  const wieViele = (n) => (n === 1 ? '1 Kontakt' : n + ' Kontakte');
  function kontaktZeile(p) {
    const n = S.meldungen.filter((m) => m.auftragnehmer === p.id && m.status === 'beauftragt').length;
    return '<div class="kontakt eine"><a class="zeile" href="#/personal/' + esc(p.id) + '"><div><b>' + esc(p.name) + '</b><small>' + esc(p.firma || (p.art === 'angestellt' ? 'Angestellt bei uns' : rolleVon(p))) + '</small></div>' + (n ? '<span class="status">' + (n === 1 ? '1 Auftrag' : n + ' Aufträge') + '</span>' : '') + I.weiter + '</a>' + anrufen(p) + '</div>';
  }
  function kontakte() {
    const treffer = (b) => imBeruf(b).filter((p) => !kontaktSuche || passt([p.name, p.firma || '', berufText(b)].join(' ')));
    const da = BERUFE.map((b) => [b, treffer(b)]).filter((x) => x[1].length);
    if (!da.length) return '<p class="leer">Kein Kontakt gefunden.</p>';
    if (kontaktSuche || lies(ANSICHT) === 'liste') return da.map((x) => abschnitt(x[0], liste(x[1].map(kontaktZeile), ''))).join('');
    return '<ul class="kacheln viele">' + da.map((x) => '<li><a href="#/personal/handwerk/' + encodeURIComponent(x[0]) + '"><span class="kachel">' + BERUFBILD[x[0]] + '</span><b>' + x[0] + '</b><small>' + wieViele(x[1].length) + '</small></a></li>').join('') + '</ul>';
  }
  const suchfeld = () => '<div class="suche">' + I.suche + '<input type="search" id="kontaktsuche" aria-label="Name oder Beruf suchen" placeholder="Name oder Beruf suchen" value="' + esc(kontaktSuche) + '" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="vorschlaege"><div class="vorschlaege" id="vorschlaege" role="listbox" aria-label="Vorschläge" hidden></div></div>';
  /* Höchstens drei Berufe und fünf Personen; was mit der Eingabe anfängt, steht vorn. */
  function vorschlaege(zeigen) {
    const feld = document.getElementById('kontaktsuche'), box = document.getElementById('vorschlaege'); if (!feld) return;
    let html = '';
    if (zeigen && kontaktSuche) {
      const vorn = (text) => (flach(text).split(/[\s-]+/).some((w) => w.startsWith(flach(kontaktSuche))) ? 0 : 1), sortiert = (liste1, text) => liste1.map((x) => [vorn(text(x)), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      const text = (p) => p.name + ' ' + (p.firma || '');
      const eintrag = (href, bild, titel, dazu) => '<a role="option" aria-selected="false" tabindex="-1" href="' + href + '">' + bild + '<span><b>' + esc(titel) + '</b><small>' + esc(dazu) + '</small></span></a>';
      html = sortiert(BERUFE.filter((b) => passt(berufText(b))), berufText).slice(0, 3).map((b) => eintrag('#/personal/handwerk/' + encodeURIComponent(b), BERUFBILD[b], b, imBeruf(b).length ? wieViele(imBeruf(b).length) : 'Noch kein Kontakt')).join('') +
        sortiert(S.personen.filter((p) => R.arbeitet(p) && passt(text(p))).sort(nachName), text).slice(0, 5).map((p) => eintrag('#/personal/' + encodeURIComponent(p.id), I.person, p.name, [rolleVon(p), p.firma].filter(Boolean).join(', '))).join('');
    }
    box.innerHTML = html; box.hidden = !html;
    box.querySelectorAll('a').forEach((a, i) => { a.id = 'vorschlag-' + i; });
    feld.setAttribute('aria-expanded', String(!!html)); feld.removeAttribute('aria-activedescendant');
  }
  function vorschlagTaste(ev) {
    const box = document.getElementById('vorschlaege'), alle = Array.from(box.querySelectorAll('a')), jetzt = alle.findIndex((a) => a.getAttribute('aria-selected') === 'true');
    if (ev.key === 'Escape' && !box.hidden) { ev.preventDefault(); vorschlaege(false); }
    if (ev.key === 'Enter') { ev.preventDefault(); if (jetzt >= 0) alle[jetzt].click(); else { vorschlaege(false); ev.target.blur(); } }
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    ev.preventDefault(); if (box.hidden) return vorschlaege(true);
    const neu = Math.max(-1, Math.min(alle.length - 1, jetzt + (ev.key === 'ArrowDown' ? 1 : -1)));
    alle.forEach((a, i) => a.setAttribute('aria-selected', String(i === neu)));
    if (neu < 0) ev.target.removeAttribute('aria-activedescendant'); else { ev.target.setAttribute('aria-activedescendant', alle[neu].id); alle[neu].scrollIntoView({ block: 'nearest' }); }
  }

  function zeichne() {
    const teile = (location.hash.slice(2) || (ich && R.verwalten(ich) ? 'dashboard' : 'start')).split('/').map((t) => { try { return decodeURIComponent(t); } catch (e) { return ''; } });
    /* Der Link aus der Einladung gilt für die eingeladene Person, egal wer in diesem Browser gerade angemeldet ist. */
    if (MIT_SERVER && teile[0] === 'passwort') { const da = 'passwort' + teile[1]; if (da === letzteSeite) return; letzteSeite = da; hinweisEl.textContent = ''; SERVER.passwortSeite(teile[1], app); document.title = 'Passwort festlegen · Zuhause'; return; }
    if (!MIT_SERVER && teile[0] === 'passwort' && finde(S.personen, teile[1])) { const da = 'passwort' + teile[1]; if (da === letzteSeite) return; letzteSeite = da; hinweisEl.textContent = ''; app.innerHTML = NEUHAUS.passwortSeite(teile[1]); document.title = 'Passwort festlegen · Zuhause'; return; }
    const wo = ich ? ich.id + location.hash : 'tuer' + (MIT_SERVER ? location.hash : aufStartseite()), neu = wo !== letzteSeite;
    if (neu) { kalMonat = kalTag = ''; statusFilter = {}; dokumentSuche = ''; }
    if (!ich && !neu) return; /* sonst klappte ein zweites Zeichnen die Auswahl wieder zu */
    if (!ich) { app.innerHTML = anmeldung(); document.title = 'Zuhause'; } else {
      const name = Object.prototype.hasOwnProperty.call(SEITEN, teile[0]) ? teile[0] : 'fehlt', punkte = NAV[ich.rolle].filter((p) => R.seite(S, ich, [p[0]]));
      const erlaubt = punkte.some((p) => p[0] === name) || (name === 'dokumente' ? teile[2] : GEHOERT[name]);
      if (neu) merkeWeg(name, teile, punkte);
      const hier = weg[weg.length - 1];
      const post = meldungen().filter((m) => (ungelesen(m) && !nurInfo(m)) || (offen(m) && m.rueckfrage && m.rueckfrage.an === ich.id));
      /* Vor dem Zeichnen, damit das „Neu“ im Menü beim Öffnen gleich verschwindet. */
      const offenerOrdner = name === 'ordner' && finde(S.ordner, teile[1]);
      if (offenerOrdner && R.ordner(S, ich, offenerOrdner) && neuerOrdner(offenerOrdner)) fuerMich({ gesehen: [offenerOrdner.id] });
      const zahl = { start: ich.rolle === 'vermieter' ? freigaben().length : ich.rolle === 'mieter' ? post.length : R.arbeitet(ich) ? todos((t) => t.faellig < heute()).length + meldungen().filter((m) => offen(m) && !m.fertig).length : 0, meldungen: R.verwalten(ich) ? S.meldungen.filter((m) => dran(m) || ungelesen(m)).length : post.length, todos: R.verwalten(ich) ? jetztZuTun().length : 0 }, neue = dokumente(neuesDokument).length + ordnerListe(neuerOrdner).length;
      const offeneSeite = name === 'meldung' && finde(S.meldungen, teile[1]);
      /* Die Bereiche des Hauses stehen links unter „Häuser“, auf dem Handy über der Seite. */
      const wegHaus = ['haus', 'weg', 'protokoll'].includes(name) && ['verwaltung', 'vermieter'].includes(ich.rolle) && hausVon(teile[1]) && R.haus(S, ich, teile[1]) ? teile[1] : '', wegReiter = name === 'haus' ? '' : teile[2];
      const aktiv = (wegHaus ? 'haeuser' : hier.bereich) || ((ich.rolle === 'mieter' || R.arbeitet(ich)) && name === 'meldung' ? 'start' : offeneSeite && nurInfo(offeneSeite) ? 'haeuser' : name === 'kosten' && ich.rolle === 'vermieter' ? 'rechnungen' : ['ordner', 'ablage'].includes(name) && ich.rolle === 'vermieter' ? 'dokumente' : name === 'dokumente' && (!teile[2] || ich.rolle === 'vermieter') ? name : GEHOERT[name] || name);
      app.innerHTML = '<div class="rahmen"><header class="kopf"><a class="marke" href="#/' + punkte[0][0] + '">' + MARKE + esc(D.FIRMA.app) + '</a><button type="button" class="wer" data-a="konto">' + I.wechsel + '<span>' + esc(ich.name) + '<small>' + rolleVon(ich) + '</small></span></button></header><div class="seite"><nav class="nav' + (punkte.length === 6 ? ' sechs' : '') + (punkte.length > 7 ? ' viel' : '') + '" aria-label="Hauptmenü">' +
        punkte.map((p) => '<a href="#/' + p[0] + '"' + (aktiv === p[0] ? ' aria-current="page"' : '') + '>' + p[2] + '<span>' + p[1] + '</span>' + (zahl[p[0]] ? '<span class="punkt" aria-label="' + zahl[p[0]] + ' offen">' + zahl[p[0]] + '</span>' : p[0] === 'dokumente' ? neuZahl(neue) : p[0] === 'termine' ? neuZahl(termine().filter(neuFuerMich).length) : '') + '</a>' + (wegHaus && p[0] === 'haeuser' ? WEG.reiter(wegHaus, wegReiter, 'unter') : '')).join('') +
        '</nav></div><main>' + (wegHaus ? WEG.reiter(wegHaus, wegReiter, 'reiter') : '') + (erlaubt && R.seite(S, ich, teile) ? SEITEN[name](teile[1], teile[2], teile[3], teile[4]) : SEITEN.fehlt()) + '</main></div>';
      if (offeneSeite && ungelesen(offeneSeite)) fuerMich({ gelesen: [offeneSeite.id] });
      const nav = app.querySelector('.nav'), an = nav.querySelector('[aria-current]'); if (an && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = an.offsetLeft - nav.clientWidth / 2;
      const bereich = app.querySelector('main .reiter [aria-current]'); if (bereich) bereich.parentNode.scrollLeft = bereich.offsetLeft - 60;
      const h1 = app.querySelector('h1');
      if (!hier.titel || !punkte.some((p) => p[0] === name)) hier.titel = h1 ? h1.textContent : ''; if (!hier.bereich) hier.bereich = aktiv;
      document.title = (h1 ? h1.textContent + ' · ' : '') + 'Zuhause';
    }
    if (neu) { window.scrollTo(0, 0); if (letzteSeite !== null) { const h = app.querySelector('h1'); if (h) h.focus({ preventScroll: true }); } }
    letzteSeite = wo;
    mitteilen();
  }
  /* Ein neuer Termin meldet sich einmal von selbst, auch in einem schon offenen Tab. Eine Mitteilung
   * aufs Handy braucht später den Server. */
  function mitteilen() {
    if (!ich || blatt.open) return;
    const alt = S.mitgeteilt[ich.id] || [], eilt = notfaelle().filter((m) => !alt.includes(m.id) && m.von !== ich.id);
    if (eilt.length) {
      fuerMich({ mitgeteilt: eilt.map((m) => m.id) });
      if (location.hash === '#/meldung/' + eilt[0].id && eilt.length === 1) return;
      oeffne(eilt.length === 1 ? 'Notfall' : eilt.length + ' Notfälle', eilt.map((m) => '<p><b>' + esc(m.titel) + '</b><br>' + esc(ortVon(m) + ' · ' + wann(m.zeit)) + '</p>').join('') + '<div class="knoepfe">' + knopf('zur-meldung', 'Jetzt bearbeiten', { id: eilt[0].id }) + '</div>');
      return;
    }
    const schon = S.mitgeteilt[ich.id] || [], neu = termine().filter((t) => neuFuerMich(t) && !schon.includes(t.id));
    if (!neu.length) return;
    fuerMich({ mitgeteilt: neu.map((t) => t.id) });
    oeffne(neu.length === 1 ? 'Neuer Termin' : neu.length + ' neue Termine', liste(neu.map((t) => terminZeile(t, ich.rolle === 'vermieter')), '') + '<div class="knoepfe mitteilung">' + (neu.length === 1 ? knopf('termin', 'Termin ansehen', { id: neu[0].id }) : '') + knopf('zu', 'Später', { k: 'knopf zwei' }) + '</div>');
  }

  /* ---------- Blatt mit Formular ---------- */
  function oeffne(titel, html) {
    blatt.innerHTML = '<div class="blatt-kopf"><h2 id="blatt-titel">' + esc(titel) + '</h2><button type="button" class="weg" data-a="zu" aria-label="Schließen">' + I.zu + '</button></div><div class="blatt-inhalt">' + html + '</div>';
    if (!blatt.open) blatt.showModal();
    blatt.scrollTop = 0;
  }
  function feld(f) {
    const id = 'f-' + f.n, pf = f.pflicht ? ' required' : '', w = f.wert == null ? '' : f.wert;
    const huelle = (x) => '<div class="feld" data-feld="' + f.n + '"' + (f.versteckt ? ' hidden' : '') + '><label for="' + id + '">' + esc(f.label) + '</label>' + x + (f.hilfe ? '<small>' + esc(f.hilfe) + '</small>' : '') + '</div>';
    if (f.typ === 'wahl') return huelle('<select id="' + id + '" name="' + f.n + '"' + pf + '>' + f.opt.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(w) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>');
    if (f.typ === 'lang') return huelle('<textarea id="' + id + '" name="' + f.n + '" maxlength="2000"' + pf + '>' + esc(w) + '</textarea>');
    if (f.typ === 'html') return '<div data-feld="' + f.n + '"' + (f.versteckt ? ' hidden' : '') + '>' + (f.html || '') + '</div>';
    if (f.typ === 'haken') return '<label class="haken" data-feld="' + f.n + '"' + (f.versteckt ? ' hidden' : '') + '><input type="checkbox" name="' + f.n + '"' + (w ? ' checked' : '') + '><span>' + esc(f.label) + '</span></label>';
    if (f.typ === 'tage') return '<fieldset class="feld" data-feld="' + f.n + '"' + (f.versteckt ? ' hidden' : '') + '><legend>' + esc(f.label) + '</legend><div class="tage">' + TAGE.map((t, i) => '<label><input type="checkbox" name="' + f.n + '" value="' + (i + 1) + '" aria-label="' + t + '"><span>' + t + '</span></label>').join('') + '</div></fieldset>';
    if (f.typ === 'fotos') return huelle('<input id="' + id + '" name="' + f.n + '" type="file" accept="image/*" multiple>');
    if (f.typ === 'datei') return huelle('<input id="' + id + '" name="' + f.n + '" type="file" accept="application/pdf,image/jpeg,image/png"' + (f.mehrere ? ' multiple' : '') + pf + '>');
    if (f.typ === 'geld') return huelle('<input id="' + id + '" name="' + f.n + '" inputmode="decimal" autocomplete="off" value="' + esc(w === '' ? '' : String(w).replace('.', ',')) + '"' + pf + '>');
    return huelle('<input id="' + id + '" name="' + f.n + '" type="' + (f.typ || 'text') + '" maxlength="140" autocomplete="off"' + (f.ziffern ? ' inputmode="numeric"' : '') + ' value="' + esc(w) + '"' + pf + (f.vorschlaege ? ' list="' + id + '-liste"' : '') + '>' + (f.vorschlaege ? '<datalist id="' + id + '-liste">' + f.vorschlaege.map((v) => '<option value="' + esc(v) + '">').join('') + '</datalist>' : ''));
  }
  /* 1.250,50 und 1250.5 sind dieselbe Zahl; NaN heißt: nicht lesbar. */
  function betrag(s) {
    s = String(s || '').replace(/[€\s]/g, '');
    if (!s) return null;
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /,/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
  }
  /* sende(werte, form) gibt einen Fehlertext zurück oder nichts. */
  function formular(titel, felder, absenden, sende, beiAenderung) {
    oeffne(titel, '<form novalidate class="blatt-form" style="display:grid;gap:16px">' + felder.map(feld).join('') + '<p class="fehler" role="alert" hidden></p><button class="knopf" type="submit">' + esc(absenden) + '</button></form>');
    const form = blatt.querySelector('form'), fehler = form.querySelector('.fehler'), kn = form.querySelector('[type=submit]');
    const sag = (t) => { fehler.textContent = t; fehler.hidden = !t; if (t) fehler.scrollIntoView({ block: 'nearest' }); };
    if (beiAenderung) { form.addEventListener('change', () => beiAenderung(form)); beiAenderung(form); }
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (kn.disabled) return;
      sag('');
      const w = {};
      for (const f of felder) {
        if (f.typ === 'html') continue;
        const huelle = form.querySelector('[data-feld="' + f.n + '"]'), sichtbar = !huelle || !huelle.hidden;
        if (f.typ === 'haken') w[f.n] = sichtbar && form.elements[f.n].checked;
        else if (f.typ === 'tage') w[f.n] = [...form.querySelectorAll('[name="' + f.n + '"]:checked')].map((x) => +x.value);
        else if (f.typ === 'fotos') w[f.n] = [...form.elements[f.n].files];
        else if (f.typ === 'datei') w[f.n] = f.mehrere ? [...form.elements[f.n].files] : form.elements[f.n].files[0] || null;
        else w[f.n] = form.elements[f.n].value.trim();
        const leer = w[f.n] === '' || w[f.n] == null || (f.mehrere && !w[f.n].length);
        if (f.pflicht && sichtbar && leer) { sag('Bitte ausfüllen: ' + f.label); form.elements[f.n].focus(); return; }
        if (f.typ === 'geld') { w[f.n] = betrag(w[f.n]); if (Number.isNaN(w[f.n])) { sag(f.label + ' bitte als Betrag angeben, zum Beispiel 1.250,50'); form.elements[f.n].focus(); return; } }
      }
      kn.disabled = true;
      let t;
      try { t = await sende(w); } catch (e) { t = e && e.fuerMenschen ? e.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.'; if (!(e && e.fuerMenschen)) console.error(e); }
      kn.disabled = false;
      if (t) sag(t); else blatt.close();
    });
  }
  const klage = (t) => Object.assign(new Error(t), { fuerMenschen: true });
  async function verkleinern(datei) {
    const url = URL.createObjectURL(datei);
    try {
      const img = new Image(); img.src = url;
      try { await img.decode(); } catch (e) { throw klage('Dieses Bild lässt sich hier nicht öffnen. Bitte als JPG oder PNG wählen.'); }
      const f = Math.min(1, (MIT_SERVER ? 1800 : 900) / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', .72);
    } finally { URL.revokeObjectURL(url); }
  }
  const alleFotos = (dateien) => Promise.all(dateien.slice(0, 4).map(verkleinern));
  const alsUrl = (datei) => new Promise((ja, nein) => { const l = new FileReader(); l.onload = () => ja(l.result); l.onerror = nein; l.readAsDataURL(datei); });
  const DATEIHILFE = MIT_SERVER ? 'PDF, JPG oder PNG, höchstens 10 MB.' : 'PDF, JPG oder PNG. Bitte nichts Echtes, das ist eine Vorführung.', ERFUNDEN = MIT_SERVER ? '' : 'Vorführung: bitte einen erfundenen Namen.', MUSTER = MIT_SERVER ? '' : 'Muster aus einer Vorführung, alle Angaben sind erfunden.';
  const istPdf = (x) => /^data:application\/pdf|^datei:[0-9a-f]{32}\.pdf$/.test(x || '');
  async function dateiInhalt(datei) {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(datei.type)) throw klage('Bitte ein PDF, JPG oder PNG wählen.');
    if (MIT_SERVER && datei.size > 1e7 && datei.type === 'application/pdf') throw klage('Diese Datei ist größer als 10 MB. Bitte eine kleinere wählen.');
    return { name: datei.name, inhalt: datei.type !== 'application/pdf' ? await verkleinern(datei) : MIT_SERVER || datei.size <= 1e6 ? await alsUrl(datei) : null };
  }
  function anheften(m, art, titel, datei, ohneEintrag) {
    const d = { id: neueId('d'), haus: m.haus, wohnung: m.wohnung, meldung: m.id, titel: titel || datei.name.replace(/\.[^.]+$/, ''), art: art, datum: heute(), von: ich.id, datei: datei.name, inhalt: datei.inhalt };
    if (ich.rolle === 'mieter') d.mieter = ich.id;
    S.dokumente.push(d);
    if (!ohneEintrag) eintrag(m, art + ' angehängt: ' + d.titel, ich.rolle !== 'mieter');
    return d.id;
  }
  const ablegen = (o, bId, d) => S.dokumente.push({ id: neueId('d'), haus: o.haus, ordner: o.id, bewerber: bId || undefined, titel: d.name.replace(/\.[^.]+$/, ''), art: bId ? 'Bewerbung' : 'Sonstiges', datum: heute(), von: ich.id, datei: d.name, inhalt: d.inhalt });
  const FOTOFELD = { n: 'fotos', typ: 'fotos', label: 'Fotos', hilfe: 'Bis zu vier Bilder' };
  const BEISPIEL = MIT_SERVER ? { n: 'beispiel', typ: 'html' } : { n: 'beispiel', typ: 'haken', label: 'Beispielbild verwenden (nur Vorführung)' };
  async function beleg(w, noetig, zeichnung) {
    const l = await alleFotos(w.fotos);
    if (!l.length && w.beispiel) l.push(zeichnung);
    if (!l.length && noetig) throw klage('Hier gehört ein Foto als Nachweis dazu.');
    return l;
  }
  /* Ein Eintrag, von dem die anderen Beteiligten erfahren: Sie sehen „Neue Nachricht“, bis sie die Meldung öffnen. */
  /* Schließen darf die Hausverwaltung immer, der Hausmeister nur, was sie ihm als kleine Aufgabe gegeben hat. */
  function schliesse(m, text, bilder) {
    S.termine = S.termine.filter((t) => t.meldung !== m.id || t.start < jetzt());
    m.status = 'abgeschlossen'; ['ablehnung', 'ungeloest', 'nacharbeit', 'rueckfrage', 'terminNeu', 'wieder', 'ohneReparatur'].forEach((k) => delete m[k]); m.fotos = m.fotos.concat(bilder); eintrag(m, text);
    S.protokoll.push(Object.assign({ id: neueId('p'), haus: m.haus, meldung: m.id, zeit: jetzt(), text: m.titel + ': erledigt', wer: ich.id, fotos: bilder }, m.wohnung ? { wohnung: m.wohnung } : {}));
  }
  function eintragen(m, x) {
    const w = m.wohnung && finde(S.wohnungen, m.wohnung), mieter = m.mieter || m.von;
    const alle = S.personen.filter((p) => p.rolle === 'verwaltung').map((p) => p.id).concat(w ? w.vermieter : [], x.intern ? [] : mieter);
    m.verlauf.push(Object.assign({ zeit: jetzt(), wer: ich.id }, x));
    m.verlauf.sort((a, b) => (a.zeit < b.zeit ? -1 : a.zeit > b.zeit ? 1 : 0));
    m.neuFuer = [...new Set((m.neuFuer || []).concat(alle))].filter((p) => p !== ich.id);
  }
  const eintrag = (m, text, intern) => m.verlauf.push(Object.assign({ zeit: jetzt(), wer: ich.id, text: text }, intern ? { intern: true } : {}));
  /* Erst das Haus, dann die Wohneinheit mit Namen. Werte von ort: 'haus' (ganzes Haus) oder 'haus/wohnung'. */
  const WAEHLEN = ['', 'Bitte wählen'];
  function einheiten(hId, nurWohnung) {
    const o = nurWohnung ? [] : [[hId, 'Ganzes Haus oder draußen']];
    if (ich.rolle === 'hausmeister') return o.concat(wohnungen(hId).concat(garagen(hId)).map((w) => [hId + '/' + w.id, klingel(w)]));
    wohnungen(hId).concat(garagen(hId)).filter((w) => R.meine(S, ich, w.id)).forEach((w) => { const p = mieterVon(w.id); if (p || !nurWohnung) o.push([hId + '/' + w.id, w.lage + ', ' + (p ? p.name : istGarage(w) ? garageStand(w).toLowerCase() : 'zurzeit frei')]); });
    return o;
  }
  const hausOptionen = (nurWohnung) => meineHaeuser().filter((h) => einheiten(h.id, nurWohnung).length).map((h) => [h.id, hausName(h)]);
  /* Mit nur einer eigenen Wohnung im Haus gibt es nichts auszuwählen. */
  const einzige = (hId) => { const o = ich.rolle === 'vermieter' ? einheiten(hId, false).slice(1) : []; return o.length === 1 ? o[0][0] : ''; };
  function ortsfelder(vorgabe, nurWohnung) {
    const haeuser = hausOptionen(nurWohnung), haus = (vorgabe || '').split('/')[0] || (haeuser.length === 1 ? haeuser[0][0] : '');
    return [
      { n: 'haus', typ: 'wahl', label: 'Haus', opt: haus ? haeuser : [WAEHLEN].concat(haeuser), wert: haus, pflicht: true },
      { n: 'ort', typ: 'wahl', label: 'Wohneinheit', opt: haus ? [WAEHLEN].concat(einheiten(haus, nurWohnung)) : [WAEHLEN], wert: /\//.test(vorgabe || '') ? vorgabe : einzige(haus) || vorgabe || '', pflicht: true, versteckt: !haus }];
  }
  const ortNachHaus = (nurWohnung) => (form) => {
    const haus = form.elements.haus, ort = form.elements.ort;
    if (!haus.value || [...ort.options].some((o) => o.value.split('/')[0] === haus.value)) return;
    ort.replaceChildren(...[WAEHLEN].concat(einheiten(haus.value, nurWohnung)).map(([wert, text]) => new Option(text, wert)));
    ort.value = ich.rolle === 'hausmeister' ? haus.value : einzige(haus.value);
    form.querySelector('[data-feld=ort]').hidden = false;
  };

  const DAUER = { n: 'minuten', typ: 'wahl', label: 'Dauer', opt: [[30, '30 Minuten'], [60, '1 Stunde'], [120, '2 Stunden'], [180, '3 Stunden'], [480, 'Ganzer Arbeitstag']], wert: 120 };
  const ANDERER = 'Anderer Termin';
  const KLEIN = /glühbirne|glühlampe|birne|licht|lampe|quietsch|schraube|klemmt/i; /* nur ein Vorschlag, die Hausverwaltung entscheidet */
  const HAUSHALTFELD = (wert) => ({ n: 'haushalt', typ: 'wahl', label: 'Wer wohnt dort?', opt: HAUSHALTE, wert: wert || '', hilfe: 'Bestimmt das kleine Bild neben dem Namen' });
  const TERMINARTEN = [
    ['Eigentümerversammlung', '18:30', 120, 'vermieter', ''],
    ['Schornsteinfeger', '08:00', 120, 'mieter', 'Bitte den Zugang zur Therme frei machen.'],
    ['Ablesung der Heizkostenverteiler', '09:00', 180, 'mieter', 'Bitte den Zugang zu den Heizkörpern frei machen.'],
    ['Prüfung der Rauchmelder', '09:00', 180, 'mieter', 'Bitte den Zugang zu allen Zimmern ermöglichen.'],
    ['Handwerker im Haus', '08:00', 480, 'info', ''],
    [ANDERER, '09:00', 60, 'alle', '']
  ];

  /* ---------- Aktionen ---------- */
  const VERALTET = 'Das wurde inzwischen in einem anderen Tab geändert. Bitte schließen und neu öffnen.';
  const darfVerwalten = () => R.verwalten(ich);
  const darfEntfernen = (d) => (R.hausDokument(d) || !!d.ordner) && (darfVerwalten() || d.von === ich.id);
  /* Zu teuer für die eigene Rolle: Die Entscheidung landet als To-do bei der Geschäftsführung. */
  function anLeitung(m, firma, kosten) {
    const text = 'Auftrag entscheiden: ' + m.titel;
    if (!S.todos.some((t) => t.auftrag === m.id)) aendern(() => S.todos.push({ id: neueId('t'), haus: m.haus, auftrag: m.id, text: text, info: ich.name + ' möchte ' + (firma || 'eine Firma') + ' für ' + euro(kosten) + ' beauftragen (' + ortVon(m) + '). Entscheiden kann die Geschäftsführung, in der Meldung „' + m.titel + '“.', rhythmus: null, faellig: heute(), foto: false }));
    return 'Über ' + euro(R.grenze(S, m.haus)) + ' entscheidet die Geschäftsführung. Sie hat dafür ein To-do bekommen.';
  }
  const A = {
    zu: () => blatt.close(),
    /* Ein gemeinsamer Zugang für alle, die am Haus arbeiten; später entscheidet die Anmeldung, wer es ist. */
    'wer-arbeitet'() {
      oeffne('Handwerker', liste(S.personen.filter((p) => R.arbeitet(p) && !p.ohneApp).map((p) => '<button type="button" class="zeile" data-a="rein" data-id="' + esc(p.id) + '"><div><b>' + esc(p.name) + '</b><small>' + esc([rolleVon(p), p.firma].filter(Boolean).join(' · ')) + '</small></div>' + I.weiter + '</button>'), 'Noch kein Zugang angelegt.'));
    },
    rein(id) { if (blatt.open) blatt.close(); ich = finde(S.personen, id); schreib(WER, id); const ziel = R.verwalten(ich) ? '#/dashboard' : '#/start'; if (location.hash !== ziel && (location.hash || R.verwalten(ich))) location.hash = ziel; else zeichne(); },
    konto() {
      if (MIT_SERVER) { oeffne(ich.name, '<p class="leise">' + esc(rolleVon(ich) + (ich.mail ? ', ' + ich.mail : '')) + '</p>' + knopf('raus', 'Abmelden', { i: I.wechsel }) + knopf('passwort-aendern', 'Passwort ändern', { k: 'knopf zwei' }) + '<p class="klein leise">Postleitzahlen: GeoNames, geonames.org, CC BY 4.0.</p>'); return; }
      oeffne(ich.name, '<p class="leise">' + rolleVon(ich) + '</p>' + knopf('raus', 'Zugang wechseln', { i: I.wechsel }) + knopf('neustart', 'Vorführung zurücksetzen', { k: 'knopf zwei' }) + '<p class="klein leise">Vorführung mit erfundenen Daten. Zurücksetzen löscht alle Eingaben in diesem Browser. Postleitzahlen: GeoNames, geonames.org, CC BY 4.0.</p>');
    },
    'passwort-aendern'() {
      if (!MIT_SERVER) return;
      formular('Passwort ändern', [{ n: 'alt', typ: 'password', label: 'Bisheriges Passwort', pflicht: true }, { n: 'neu', typ: 'password', label: 'Neues Passwort', pflicht: true, hilfe: 'Mindestens 10 Zeichen. Gut sind drei oder vier Wörter hintereinander.' }, { n: 'neu2', typ: 'password', label: 'Noch einmal', pflicht: true }], 'Speichern', async (f) => {
        if (f.neu !== f.neu2) return 'Die beiden Eingaben sind verschieden.';
        await SERVER.passwort(f.alt, f.neu); hinweis('Passwort geändert. Auf anderen Geräten bitte neu anmelden.');
      });
    },
    raus() { if (MIT_SERVER) { blatt.close(); kontaktSuche = ''; SERVER.abmelden(); return; } blatt.close(); ich = null; kontaktSuche = ''; schreib(WER, null); hinweisEl.textContent = ''; if (location.hash !== '#/login') location.hash = '#/login'; zeichne(); },
    neustart() { blatt.close(); schreib(SPEICHER, null); S = D.beispieldaten(); ich = finde(S.personen, ich.id) || null; if (!ich) schreib(WER, null); letzteSeite = null; if (location.hash !== '#/start') location.hash = '#/start'; zeichne(); hinweis('Alles steht wieder auf Anfang'); },

    melden() {
      const m = ich.rolle === 'mieter', w = m && finde(S.wohnungen, ich.wohnung);
      if (ich.rolle === 'vermieter' || (m && !w)) return;
      formular(m ? 'Schaden melden' : 'Meldung anlegen', [
        ...(m ? [{ n: 'ort', typ: 'wahl', label: 'Wo ist es?', opt: (istGarage(w) ? [] : [[w.haus + '/' + w.id, 'In meiner Wohnung'], [w.haus, 'Im Haus oder draußen']]).concat(meineGaragen().map((g) => [g.haus + '/' + g.id, g.lage])), pflicht: true }] : ortsfelder()),
        { n: 'schon', typ: 'html', versteckt: true }, { n: 'titel', label: 'Was ist los?', pflicht: true, hilfe: 'Zum Beispiel: Haustür schließt nicht' },
        { n: 'notfall', typ: 'haken', label: 'Notfall, zum Beispiel Wasser läuft aus oder die Heizung ist aus' }, { n: 'notruf', typ: 'html', versteckt: true, html: m ? '<div class="notruf"><b>Die Hausverwaltung bearbeitet den Notfall sofort.</b>' + notfallHilfe() + '</div>' : '' },
        { n: 'text', typ: 'lang', label: 'Beschreibung' }, FOTOFELD, { n: 'anders', typ: 'haken', label: 'Es ist etwas anderes', versteckt: true }], m ? 'Absenden' : 'Anlegen', async (f) => {
        /* Einen Notfall hält nichts auf, auch keine ähnliche Meldung. */
        const gleich = !f.notfall && !f.ort.includes('/') && !f.anders && offenImHaus(f.ort).find((x) => klingtWie(f.titel + ' ' + f.text, x));
        if (gleich) { blatt.querySelector('[data-feld=anders]').hidden = false; return 'Das klingt wie „' + gleich.titel + '“ und ist schon gemeldet. ' + (m ? 'Oben auf „Betrifft mich auch“ tippen oder ankreuzen, dass es etwas anderes ist.' : 'Bitte dort weitermachen oder ankreuzen, dass es etwas anderes ist.'); }
        const bilder = await alleFotos(f.fotos), o = f.ort.split('/'), bew = o[1] && mieterVon(o[1]);
        const neu = { id: neueId('m'), art: 'schaden', haus: o[0], wohnung: o[1] || null, titel: f.titel, text: f.text, von: ich.id, zeit: jetzt(), status: 'beantragt', kosten: null, firma: '', fotos: bilder, verlauf: [] };
        if (bew) neu.mieter = bew.id;
        if (f.notfall) neu.notfall = true;
        if (m) eintrag(neu, f.notfall ? 'Als Notfall gemeldet' : 'Gemeldet');
        else {
          /* Eröffnet die Hausverwaltung selbst, ist sie schon dran. Alle, die es betrifft, sehen die Meldung als neu. */
          neu.status = 'bearbeitung'; eintrag(neu, 'Von der Hausverwaltung eröffnet und in Bearbeitung');
          const ws = o[1] ? [finde(S.wohnungen, o[1])] : wohnungen(o[0]);
          neu.neuFuer = [...new Set(ws.flatMap((x) => [x.vermieter, (mieterVon(x.id) || {}).id]).filter(Boolean))];
        }
        aendern(() => S.meldungen.push(neu), m ? (f.notfall ? 'Notfall gemeldet. Die Hausverwaltung bearbeitet ihn sofort.' : 'Gemeldet. Die Hausverwaltung ist informiert.') : o[1] ? 'Angelegt. Mieter und Vermieter sehen die Meldung.' : 'Angelegt. Alle im Haus sehen die Meldung.', null, ['melden', { ort: f.ort, titel: f.titel, text: f.text, notfall: !!f.notfall, fotos: bilder }]);
      }, (form) => {
        if (!m) ortNachHaus()(form);
        form.querySelector('[data-feld=notruf]').hidden = !m || !form.elements.notfall.checked;
        const ort = form.elements.ort.value, da = ort && !ort.includes('/') ? offenImHaus(ort) : [], box = form.querySelector('[data-feld=schon]'); box.hidden = !da.length;
        box.innerHTML = da.length ? '<b>Schon gemeldet</b>' + liste(da.map((x) => '<div class="zeile"><div><b>' + esc(x.titel) + '</b><small>' + esc(wann(x.zeit)) + '</small></div>' + (m ? x.von === ich.id || betrifft(x) ? '<span class="status">Von mir</span>' : knopf('betrifft-auch', 'Betrifft mich auch', { id: x.id, k: 'textknopf' }) : knopf('zur-meldung', 'Ansehen', { id: x.id, k: 'textknopf' })) + '</div>'), '') : '';
      });
    },
    auftrag(id) {
      if (ich.rolle !== 'vermieter') return;
      formular('Auftrag erteilen', [
        ...ortsfelder(id), { n: 'titel', label: 'Was soll gemacht werden?', pflicht: true, hilfe: 'Zum Beispiel: Bad streichen' },
        { n: 'text', typ: 'lang', label: 'Hinweise' }, FOTOFELD], 'Beauftragen', async (f) => {
        const bilder = await alleFotos(f.fotos), o = f.ort.split('/');
        const neu = { id: neueId('m'), art: 'auftrag', haus: o[0], wohnung: o[1] || null, titel: f.titel, text: f.text, von: ich.id, zeit: jetzt(), status: 'beantragt', kosten: null, firma: '', fotos: bilder, verlauf: [] };
        eintrag(neu, 'Auftrag erteilt');
        aendern(() => S.meldungen.push(neu), 'Auftrag ist bei der Hausverwaltung', null, ['auftrag', { ort: f.ort, titel: f.titel, text: f.text, fotos: bilder }]);
      }, ortNachHaus());
    },
    annehmen(id) {
      const m = finde(S.meldungen, id); if (!m || !darfVerwalten() || m.status !== 'beantragt') return;
      aendern(() => { m.status = 'bearbeitung'; eintrag(m, 'Gesehen und in Bearbeitung'); }, 'In Bearbeitung');
    },
    /* Der Termin mit der Firma: bei einer Wohnung nur für deren Mieter und Vermieter, sonst für das ganze Haus. */
    'firmen-termin'(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !(darfVerwalten() || m0.auftragnehmer === ich.id) || m0.status !== 'beauftragt') return;
      formular('Termin mit ' + (m0.firma || 'der Firma'), [{ n: 'tag', typ: 'date', label: 'Tag', pflicht: true }, { n: 'uhr', typ: 'time', label: 'Beginn', wert: '09:00', pflicht: true }, DAUER, { n: 'text', typ: 'lang', label: 'Hinweise', hilfe: m0.wohnung ? 'Der Mieter sieht den Termin im Kalender, der Vermieter im Verlauf.' : 'Alle im Haus lesen in der Meldung, wann jemand kommt. In den Kalender kommt es nicht.' }], 'Eintragen', (f) => {
        const m = finde(S.meldungen, id), start = f.tag + 'T' + f.uhr;
        if (!m) return 'Diese Meldung gibt es nicht mehr.';
        if (start < jetzt()) return 'Dieser Termin liegt in der Vergangenheit.';
        aendern(() => {
          S.termine = S.termine.filter((t) => t.meldung !== id || t.start < jetzt());
          S.termine.push({ id: neueId('e'), angelegt: jetzt(), haus: m.haus, wohnung: m.wohnung || undefined, meldung: id, titel: (m.firma ? m.firma + ': ' : '') + m.titel, start: start, minuten: +f.minuten, ort: m.wohnung ? hausName(hausVon(m.haus)) + ', ' + finde(S.wohnungen, m.wohnung).lage : '', text: f.text, fuer: m.wohnung ? 'mieter' : 'info' });
          delete m.terminNeu;
          eintragen(m, { text: 'Termin' + (m.firma ? ' mit ' + m.firma : '') + ': ' + wann(start) });
        }, 'Termin eingetragen', null, ['firmen-termin', { id: id, tag: f.tag, uhr: f.uhr, minuten: f.minuten, text: f.text }]);
      });
    },
    'an-hausmeister'(id) {
      const m = finde(S.meldungen, id), wer = m && hausVon(m.haus).hausmeister; if (!wer || !darfVerwalten() || m.status !== 'bearbeitung') return;
      formular('Hausmeister beauftragen', [{ n: 'klein', typ: 'haken', label: 'Kleine Aufgabe, er darf sie selbst schließen', wert: KLEIN.test(m.titel + ' ' + m.text) }], 'Beauftragen', (f) => {
        const m1 = finde(S.meldungen, id); if (!m1 || m1.status !== 'bearbeitung') return VERALTET;
        aendern(() => { m1.status = 'beauftragt'; m1.firma = 'Hausmeister'; m1.auftragnehmer = wer; m1.klein = f.klein || undefined; m1.kosten = null; delete m1.ablehnung; delete m1.fertig; delete m1.nacharbeit; delete m1.ungeloest; delete m1.rueckfrage; delete m1.wieder; eintrag(m1, 'Beauftragt: Hausmeister'); }, 'Der Hausmeister hat den Auftrag');
      });
    },
    'kein-notfall'(id) {
      const m = finde(S.meldungen, id); if (!m || !darfVerwalten() || !m.notfall || !offen(m)) return;
      aendern(() => { delete m.notfall; eintrag(m, 'Kein Notfall, wird normal bearbeitet'); }, 'Als normale Meldung eingeordnet');
    },
    /* Statt einer zweiten Meldung: anschließen und denselben Stand verfolgen. */
    'betrifft-auch'(id) {
      const m = finde(S.meldungen, id); if (!m || ich.rolle !== 'mieter' || m.wohnung || !offen(m) || !R.meldung(S, ich, m) || m.von === ich.id || betrifft(m)) return;
      if (blatt.open) blatt.close();
      aendern(() => { m.auch = (m.auch || []).concat({ wer: ich.id, zeit: jetzt() }); }, 'Vermerkt. Die Meldung steht jetzt bei „Meine Meldungen“.', '#/meldung/' + id, ['betrifft-auch', { id: id }]);
    },
    'zur-meldung'(id) { blatt.close(); location.hash = '#/meldung/' + id; },
    zusammenlegen(id) {
      const m0 = finde(S.meldungen, id), andere = m0 && darfVerwalten() && offen(m0) ? zumZusammenlegen(m0) : []; if (!andere.length) return;
      formular('Zusammenlegen', [{ n: 'ziel', typ: 'wahl', label: 'Welche Meldung bleibt?', opt: andere.map((x) => [x.id, x.titel + ', ' + ortVon(x)]), hilfe: 'Diese Meldung hier wird geschlossen. Wer sie geschrieben hat, sieht dann die andere.' }], 'Zusammenlegen', (f) => {
        const m = finde(S.meldungen, id), z = finde(S.meldungen, f.ziel); if (!m || !z || !offen(m) || !offen(z)) return VERALTET;
        aendern(() => {
          const wer = [m.mieter || m.von].concat((m.auch || []).map((x) => x.wer)).filter((w) => (finde(S.personen, w) || {}).rolle === 'mieter' && w !== (z.mieter || z.von) && !(z.auch || []).some((x) => x.wer === w));
          if (!z.wohnung) z.auch = (z.auch || []).concat(wer.map((w) => ({ wer: w, zeit: jetzt() })));
          z.fotos = z.fotos.concat(m.fotos); eintrag(z, 'Weitere Meldung dazugelegt: ' + m.titel, true);
          m.status = 'abgeschlossen'; m.ohneReparatur = 'Zusammengelegt mit „' + z.titel + '“'; ['rueckfrage', 'ablehnung', 'ungeloest', 'wieder'].forEach((k) => delete m[k]);
          eintragen(m, { text: m.ohneReparatur });
        }, 'Zusammengelegt', '#/meldung/' + f.ziel);
      });
    },
    /* Eine Frage an Mieter oder Auftraggeber. Bis zur Antwort liegt die Meldung nicht mehr bei der Hausverwaltung. */
    rueckfrage(id) {
      const m0 = finde(S.meldungen, id), an = m0 && gefragter(m0); if (!an || !darfVerwalten() || !offen(m0)) return;
      formular('Rückfrage an ' + an.name, [{ n: 'text', typ: 'lang', label: 'Was fehlt noch?', pflicht: true, hilfe: 'Zum Beispiel: Bitte ein Foto vom Typenschild schicken' }], 'Absenden', (f) => {
        const m = finde(S.meldungen, id); if (!m || !offen(m)) return VERALTET;
        aendern(() => {
          if (m.status === 'beantragt') { m.status = 'bearbeitung'; eintrag(m, 'Gesehen und in Bearbeitung'); }
          m.rueckfrage = { an: an.id, text: f.text }; eintragen(m, { text: 'Rückfrage: ' + f.text, intern: an.rolle !== 'mieter' });
        }, 'Rückfrage gesendet');
      });
    },
    antworten(id) {
      const wartet = (m) => m && offen(m) && m.rueckfrage && m.rueckfrage.an === ich.id, m0 = finde(S.meldungen, id); if (!wartet(m0)) return;
      formular('Antworten', [{ n: 'text', typ: 'lang', label: m0.rueckfrage.text, pflicht: true }, FOTOFELD], 'Absenden', async (f) => {
        const bilder = await alleFotos(f.fotos), m = finde(S.meldungen, id); if (!wartet(m)) return VERALTET;
        aendern(() => { delete m.rueckfrage; m.fotos = m.fotos.concat(bilder); eintragen(m, { text: 'Antwort: ' + f.text, intern: ich.rolle !== 'mieter' }); }, 'Antwort gesendet', null, ['antworten', { id: id, text: f.text, fotos: bilder }]);
      });
    },
    /* Geschlossen, ohne dass jemand arbeitet. Wer gemeldet hat, liest die Begründung. */
    'keine-reparatur'(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !darfVerwalten() || !['beantragt', 'bearbeitung'].includes(m0.status)) return;
      formular('Keine Reparatur nötig', [{ n: 'grund', typ: 'wahl', label: 'Warum?', opt: ['Schon gemeldet', 'Kein Mangel', 'Hat sich erledigt', 'Der Vermieter möchte nichts machen', 'Etwas anderes'].map((a) => [a, a]) }, { n: 'text', typ: 'lang', label: 'Begründung', pflicht: true, hilfe: 'Alle Beteiligten lesen sie.' }], 'Schließen', (f) => {
        const m = finde(S.meldungen, id); if (!m || !['beantragt', 'bearbeitung'].includes(m.status)) return VERALTET;
        aendern(() => { m.status = 'abgeschlossen'; ['ablehnung', 'ungeloest', 'rueckfrage', 'wieder'].forEach((k) => delete m[k]); m.ohneReparatur = 'Ohne Reparatur geschlossen: ' + f.grund + '. ' + f.text; eintragen(m, { text: m.ohneReparatur }); }, 'Geschlossen');
      });
    },
    /* Dieselbe Meldung geht wieder auf, der alte Verlauf bleibt. */
    'wieder-da'(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || offen(m0) || !R.anhaengen(S, ich, m0)) return;
      formular('Problem ist wieder da', [{ n: 'text', typ: 'lang', label: 'Was ist passiert?', pflicht: true }, FOTOFELD], 'Wieder öffnen', async (f) => {
        const bilder = await alleFotos(f.fotos), m = finde(S.meldungen, id); if (!m || offen(m)) return VERALTET;
        aendern(() => {
          m.zuletzt = m.firma; m.zuletztWer = m.auftragnehmer; m.wieder = f.text; m.fotos = m.fotos.concat(bilder); m.status = R.verwalten(ich) ? 'bearbeitung' : 'beantragt';
          m.firma = ''; m.kosten = null; ['auftragnehmer', 'fertig', 'klein', 'ohneReparatur', 'freigegeben', 'angebote', 'zahlt', 'notfall', 'angefragt'].forEach((k) => delete m[k]);
          eintragen(m, { text: 'Wieder geöffnet: ' + f.text });
        }, 'Wieder geöffnet. Die Hausverwaltung kümmert sich.', null, ['wieder-da', { id: id, text: f.text, fotos: bilder }]);
      });
    },
    'termin-geplatzt'(id) {
      const m0 = finde(S.meldungen, id), darf = (m) => m && terminZu(m) && (darfVerwalten() || m.auftragnehmer === ich.id || (ich.rolle === 'mieter' && (m.mieter || m.von) === ich.id)); if (!darf(m0)) return;
      const mieter = ich.rolle === 'mieter', firma = m0.firma || 'Die Firma';
      formular('Termin hat nicht geklappt', [{ n: 'wer', typ: 'wahl', label: 'Was ist passiert?', opt: (m0.wohnung ? [['Der Mieter war nicht da.', mieter ? 'Ich war nicht da' : 'Der Mieter war nicht da']] : []).concat([[firma + ' ist nicht gekommen.', firma + ' ist nicht gekommen'], ['Der Termin musste verschoben werden.', 'Er musste verschoben werden']]) }].concat(mieter ? [] : [{ n: 'tag', typ: 'date', label: 'Neuer Tag', hilfe: 'Leer lassen, wenn er noch nicht feststeht' }, { n: 'uhr', typ: 'time', label: 'Beginn', wert: '09:00' }]), 'Eintragen', (f) => {
        const m = finde(S.meldungen, id), start = f.tag && f.tag + 'T' + f.uhr; if (!darf(m)) return VERALTET;
        if (start && start < jetzt()) return 'Der neue Termin liegt in der Vergangenheit.';
        aendern(() => {
          const alt = terminZu(m); S.termine = S.termine.filter((t) => t !== alt);
          eintragen(m, { text: 'Termin am ' + datum(alt.start) + ' geplatzt: ' + f.wer });
          if (start) { S.termine.push(Object.assign({}, alt, { id: neueId('e'), angelegt: jetzt(), start: start, bestaetigt: undefined })); eintragen(m, { text: 'Neuer Termin: ' + wann(start) }); } else m.terminNeu = 'Der letzte Termin ist geplatzt: ' + f.wer;
        }, start ? 'Neuer Termin eingetragen' : 'Eingetragen. Die Hausverwaltung vereinbart einen neuen Termin.', null, ['termin-geplatzt', { id: id, wer: f.wer, tag: f.tag, uhr: f.uhr }]);
      });
    },
    'termin-passt'(id) {
      const t = finde(S.termine, id), m = t && finde(S.meldungen, t.meldung); if (!t || !(m || t.besichtigung) || !bestaetigbar(t) || t.bestaetigt || !(darfVerwalten() || (ich.rolle === 'mieter' && R.termin(S, ich, t)))) return;
      blatt.close();
      aendern(() => { t.bestaetigt = ich.id; if (m) eintragen(m, { text: ich.rolle === 'mieter' ? 'Termin bestätigt: ' + wann(t.start) : 'Termin für den Mieter bestätigt: ' + wann(t.start) }); }, ich.rolle !== 'mieter' ? 'Bestätigung eingetragen' : t.besichtigung ? 'Bestätigt. Die Hausverwaltung sieht es.' : 'Bestätigt. Hausverwaltung und Firma sehen es.', null, ['termin-passt', { id: id, start: t.start }]);
    },
    'termin-passt-nicht'(id) {
      const da = () => { const t = finde(S.termine, id), m = t && finde(S.meldungen, t.meldung); return ich.rolle === 'mieter' && t && (m || t.besichtigung) && bestaetigbar(t) && R.termin(S, ich, t) ? [t, m] : null; }; if (!da()) return;
      formular('Der Termin passt nicht', [{ n: 'text', label: 'Wann würde es passen?', hilfe: 'Zum Beispiel: Dienstag oder Mittwoch ab 16 Uhr', pflicht: true }], 'Absagen', (f) => {
        const x = da(); if (!x) return VERALTET;
        const [t, m] = x, grund = datum(t.start) + ' passt dem Mieter nicht. Möglich wäre: ' + f.text;
        aendern(() => {
          S.termine = S.termine.filter((y) => y !== t);
          if (m) { eintragen(m, { text: 'Termin am ' + grund }); m.terminNeu = 'Der Termin am ' + grund + '.'; }
          else S.todos.push({ id: neueId('t'), haus: t.haus, text: 'Neue Besichtigung vereinbaren, ' + (finde(S.wohnungen, t.wohnung) || { lage: '' }).lage, info: 'Die Besichtigung mit ' + t.interessent + (t.tel ? ' (' + t.tel + ')' : '') + ' am ' + grund + '.', rhythmus: null, faellig: heute(), foto: false });
        }, 'Abgesagt. Die Hausverwaltung vereinbart einen neuen Termin.', null, ['termin-passt-nicht', { id: id, text: f.text }]);
      });
    },
    besichtigung(wId) {
      const w = finde(S.wohnungen, wId); if (!w || istGarage(w) || !darfVerwalten()) return;
      const p = mieterVon(wId);
      formular('Besichtigung anlegen', [{ n: 'wer', label: 'Name des Interessenten', pflicht: true, hilfe: (ERFUNDEN + ' Der Mieter sieht ihn nicht.').trim() }, { n: 'tel', typ: 'tel', label: 'Telefon' }, { n: 'tag', typ: 'date', label: 'Tag', pflicht: true }, { n: 'uhr', typ: 'time', label: 'Beginn', wert: '17:00', pflicht: true }, { n: 'minuten', typ: 'wahl', label: 'Dauer', opt: [['15', '15 Minuten'], ['30', '30 Minuten'], ['60', '1 Stunde']], wert: '30' }, { n: 'text', typ: 'lang', label: p ? 'Hinweis für den Mieter' : 'Hinweis' }], p ? 'Mieter um Bestätigung bitten' : 'Eintragen', (f) => {
        const start = f.tag + 'T' + f.uhr; if (start < jetzt()) return 'Dieser Termin liegt in der Vergangenheit.';
        aendern(() => S.termine.push({ id: neueId('e'), haus: w.haus, wohnung: wId, besichtigung: true, interessent: f.wer, tel: f.tel, angelegt: jetzt(), titel: 'Besichtigung der Wohnung', start: start, minuten: +f.minuten, ort: '', text: f.text, fuer: 'mieter' }), p ? 'Angelegt. Sie gilt, sobald ' + p.name + ' bestätigt.' : 'Besichtigung eingetragen');
      });
    },
    'besichtigung-weg'(id) { const t = finde(S.termine, id); if (!t || !t.besichtigung || !darfVerwalten()) return; blatt.close(); aendern(() => { S.termine = S.termine.filter((x) => x !== t); }, 'Besichtigung abgesagt'); },
    /* Bei größeren Arbeiten erst mehrere Firmen fragen, dann vergleichen. */
    'angebote-anfragen'(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !darfVerwalten() || !['bearbeitung', 'freigabe'].includes(m0.status)) return;
      const b = berufeFuer(m0), schon = (m0.angebote || []).map((a) => a.firma), ps = S.personen.filter((p) => p.rolle === 'handwerker' && !schon.includes(firmaVon(p))).sort((x, y) => b.includes(y.beruf) - b.includes(x.beruf) || firmaVon(x).localeCompare(firmaVon(y), 'de')).slice(0, 8);
      formular('Angebote einholen', ps.map((p) => ({ n: 'p-' + p.id, typ: 'haken', label: firmaVon(p) + ', ' + rolleVon(p), wert: b.includes(p.beruf) })).concat([{ n: 'andere', label: 'Andere Firma' }]), 'Als angefragt eintragen', (f) => {
        const m = finde(S.meldungen, id), neu = ps.filter((p) => f['p-' + p.id]).map((p) => ({ id: neueId('a'), firma: firmaVon(p), kosten: null })).concat(f.andere ? [{ id: neueId('a'), firma: f.andere, kosten: null }] : []);
        if (!m || !['bearbeitung', 'freigabe'].includes(m.status)) return VERALTET;
        if (!neu.length) return 'Bitte mindestens eine Firma auswählen.';
        aendern(() => { m.status = 'bearbeitung'; m.angebote = (m.angebote || []).concat(neu); delete m.ablehnung; delete m.rueckfrage; eintrag(m, 'Angebote angefragt: ' + neu.map((a) => a.firma).join(', '), true); }, 'Eingetragen. Die Angebote stehen jetzt in der Meldung.');
      });
    },
    'angebot-eintragen'(kennung) {
      const [id, rest] = kennung.split('/'), m0 = finde(S.meldungen, id); if (!m0 || !darfVerwalten() || !offen(m0)) return;
      const a0 = rest && (m0.angebote || []).find((a) => a.id === rest.slice(2));
      formular('Angebot eintragen', [{ n: 'firma', label: 'Firma', wert: a0 ? a0.firma : '', pflicht: true, vorschlaege: S.personen.filter((p) => p.rolle === 'handwerker').map(firmaVon) }, { n: 'kosten', typ: 'geld', label: 'Betrag in Euro', pflicht: true }, { n: 'datei', typ: 'datei', label: 'Angebot als Datei', hilfe: 'Freiwillig. ' + DATEIHILFE + ' Der Vermieter sieht es, der Mieter nicht.' }], 'Eintragen', async (f) => {
        const datei = f.datei && await dateiInhalt(f.datei), m = finde(S.meldungen, id); if (!m || !offen(m)) return VERALTET;
        aendern(() => {
          m.angebote = m.angebote || []; let a = a0 && m.angebote.find((x) => x.id === a0.id); if (!a) { a = { id: neueId('a') }; m.angebote.push(a); }
          a.firma = f.firma; a.kosten = f.kosten; if (datei) a.dokument = anheften(m, 'Angebot', 'Angebot ' + f.firma, datei, true);
          eintrag(m, 'Angebot von ' + f.firma + ': ' + euro(f.kosten), true);
        }, 'Angebot eingetragen');
      });
    },
    /* Zurück an die Hausverwaltung, damit sie den Nächsten beauftragt. Sie kann es auch selbst eintragen. */
    'nicht-geloest'(id) {
      const m0 = finde(S.meldungen, id), darf = (m) => m && m.status === 'beauftragt' && !m.fertig && (darfVerwalten() || m.auftragnehmer === ich.id); if (!darf(m0)) return;
      formular('Nicht gelöst', [{ n: 'text', typ: 'lang', label: 'Woran liegt es und was wird gebraucht?', pflicht: true, hilfe: 'Zum Beispiel: Schloss verschlissen, da muss ein Schlosser ran' }, FOTOFELD], 'Absenden', async (f) => {
        const bilder = await alleFotos(f.fotos), m = finde(S.meldungen, id);
        if (!darf(m)) return VERALTET;
        aendern(() => {
          const kurz = (m.firma || 'Die Firma') + ' konnte es nicht lösen';
          m.ungeloest = kurz + ': ' + f.text; m.status = 'bearbeitung'; m.fotos = m.fotos.concat(bilder);
          m.firma = ''; m.kosten = null; delete m.auftragnehmer; delete m.nacharbeit; delete m.klein; delete m.terminNeu;
          S.termine = S.termine.filter((t) => t.meldung !== m.id || t.start < jetzt());
          m.verlauf.push({ zeit: jetzt(), wer: ich.id, text: kurz, grund: f.text }); /* den Grund liest der Mieter nicht */
        }, darfVerwalten() ? 'Eingetragen. Jetzt den Nächsten beauftragen.' : 'Gemeldet. Die Hausverwaltung beauftragt jemand anderen.', darfVerwalten() ? null : '#/start', ['nicht-geloest', { id: id, text: f.text, fotos: bilder }]);
      });
    },
    nacharbeit(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !darfVerwalten() || !m0.fertig) return;
      formular('Noch nicht fertig', [{ n: 'text', typ: 'lang', label: 'Was fehlt noch?', pflicht: true, hilfe: m0.firma + ' sieht den Hinweis.' }], 'Zurückgeben', (f) => {
        const m = finde(S.meldungen, id); if (!m || !m.fertig) return VERALTET;
        aendern(() => { delete m.fertig; m.nacharbeit = f.text; m.verlauf.push({ zeit: jetzt(), wer: ich.id, text: 'Noch nicht fertig, zurück an ' + m.firma, grund: f.text }); }, 'Zurückgegeben');
      });
    },
    'erledigt-melden'(id) {
      let m = finde(S.meldungen, id); if (!m || m.auftragnehmer !== ich.id || !offen(m) || m.fertig) return;
      formular(m.klein ? 'Erledigt und schließen' : 'Erledigt melden', [{ n: 'text', typ: 'lang', label: 'Was wurde gemacht?', pflicht: true }, Object.assign({}, FOTOFELD, { hilfe: m.wohnung ? 'Ein Foto als Nachweis ist nötig' : 'Freiwillig' }), BEISPIEL].concat(ich.rolle === 'handwerker' ? [{ n: 'datei', typ: 'datei', label: 'Protokoll oder Rechnung', hilfe: 'Freiwillig. ' + DATEIHILFE }] : []), 'Absenden', async (f) => {
        const bilder = await beleg(f, !!m.wohnung, m.wohnung ? 'bsp:bad' : 'bsp:eingang'), datei = f.datei && await dateiInhalt(f.datei);
        m = finde(S.meldungen, id);
        if (!m || m.auftragnehmer !== ich.id || !offen(m) || m.fertig) return VERALTET;
        if (m.klein && ich.rolle === 'hausmeister') { aendern(() => schliesse(m, 'Erledigt und geschlossen. ' + f.text, bilder), 'Erledigt und geschlossen', null, ['erledigt-melden', { id: id, text: f.text, fotos: bilder }]); return; }
        aendern(() => { if (datei) anheften(m, 'Protokoll', '', datei); m.fertig = f.text; delete m.nacharbeit; m.fotos = m.fotos.concat(bilder); m.verlauf.push({ zeit: jetzt(), wer: ich.id, text: 'Arbeit erledigt gemeldet, die Hausverwaltung prüft', grund: f.text }); }, 'Gemeldet. Die Hausverwaltung schließt den Auftrag.', null, ['erledigt-melden', { id: id, text: f.text, fotos: bilder, datei: datei }]);
      });
    },
    /* Ohne Auftrag und ohne To-do: was der Hausmeister nebenbei macht. In einer Wohnung sehen es nur Vermieter und Verwaltung. */
    taetigkeit(hId) {
      if (ich.rolle !== 'hausmeister' || (hId && !R.haus(S, ich, hId))) return;
      const nur = meineHaeuser().length === 1 ? meineHaeuser()[0].id : '';
      formular('Tätigkeit eintragen', [...ortsfelder(hId || nur), { n: 'text', label: 'Was wurde gemacht?', pflicht: true, hilfe: 'Zum Beispiel: Gehweg gestreut', vorschlaege: ['Gehweg gestreut', 'Glühbirne gewechselt', 'Grünanlage gepflegt', 'Keller aufgeräumt'] }, FOTOFELD], 'Eintragen', async (f) => {
        const bilder = await alleFotos(f.fotos), o = f.ort.split('/');
        aendern(() => S.protokoll.push(Object.assign({ id: neueId('p'), haus: o[0], zeit: jetzt(), text: f.text, wer: ich.id, fotos: bilder }, o[1] ? { wohnung: o[1] } : {})), 'Eingetragen', null, ['taetigkeit', { ort: f.ort, text: f.text, fotos: bilder }]);
      }, ortNachHaus());
    },
    /* „Meldung/Person“ kommt aus der Kontaktliste: Die Firma steht dann schon im Formular. */
    bearbeiten(kennung) {
      const [id, rest] = kennung.split('/');
      let m = finde(S.meldungen, id); const war = m && m.status; if (!m || !darfVerwalten() || !offen(m)) return;
      const angebot1 = /^a:/.test(rest || '') && (m.angebote || []).find((a) => a.id === rest.slice(2)), kontakt = angebot1 ? { name: angebot1.firma } : finde(S.personen, rest);
      const frei = m.art === 'schaden' && m.wohnung && !m.freigegeben, firmen = S.personen.filter((p) => p.rolle === 'handwerker'), firmaMit = (name) => firmen.find((p) => firmaVon(p).toLowerCase() === name.trim().toLowerCase());
      formular(['beantragt', 'bearbeitung'].includes(war) || m.firma === 'Hausmeister' ? 'Firma beauftragen' : 'Firma oder Kosten ändern', [
        { n: 'firma', label: 'Welche Firma?', wert: kontakt ? firmaVon(kontakt) : m.firma === 'Hausmeister' ? '' : m.firma, pflicht: true, vorschlaege: firmen.map(firmaVon) },
        { n: 'zugang', typ: 'haken', label: 'Neue Firma unter Personal anlegen', wert: recht('personen'), versteckt: true }, { n: 'beruf', typ: 'wahl', label: 'Beruf', opt: BERUFE.filter((b) => b !== 'Hausmeister').map((b) => [b, b]), wert: berufeFuer(m)[0] || 'Andere Handwerker', versteckt: true }, { n: 'tel', typ: 'tel', label: 'Telefon der Firma', versteckt: true },
        { n: 'kosten', typ: 'geld', label: 'Voraussichtliche Kosten in Euro', wert: angebot1 ? angebot1.kosten : m.kosten == null ? '' : m.kosten, hilfe: frei ? 'Über ' + euro(R.grenze(S, m.haus)) + ' fragt die App zuerst den Vermieter.' : '' },
        zahltFeld(m, 'Wer zahlt voraussichtlich?')
      ].concat(angebot1 ? [] : [{ n: 'datei', typ: 'datei', label: 'Angebot der Firma', hilfe: 'Freiwillig. ' + DATEIHILFE + ' Der Mieter sieht es nicht.' }], frei ? [{ n: 'notfall', typ: 'haken', label: 'Notfall, sofort beauftragen. Der Vermieter wird informiert.', wert: !!m.notfall }] : []), 'Speichern', async (f) => {
        const angebot = f.datei && await dateiInhalt(f.datei);
        m = finde(S.meldungen, id);
        if (!m || m.status !== war) return VERALTET;
        const ziel = R.naechsterStatus(S, m, f.kosten || 0, f.notfall, f.zahlt);
        if (ziel === 'beauftragt' && !(m.status === 'beauftragt' && (f.kosten || 0) <= (m.kosten || 0) && f.firma === m.firma) && !R.beauftragen(S, ich, m, f.kosten || 0, f.notfall)) return anLeitung(m, f.firma, f.kosten);
        aendern(() => {
          const nurKosten = war === 'beauftragt' && f.firma === m.firma, vorher = m.kosten;
          if (war === 'beantragt') eintrag(m, 'Gesehen und in Bearbeitung');
          let p = firmaMit(f.firma);
          if (!p && f.zugang) { p = { id: neueId('f'), name: f.firma, firma: f.firma, art: 'sub', rolle: 'handwerker', beruf: f.beruf, ohneApp: true, mail: '', tel: f.tel || '' }; S.personen.push(p); }
          if (f.firma !== m.firma) { delete m.klein; delete m.auftragnehmer; delete m.fertig; delete m.nacharbeit; delete m.terminNeu; }
          if (p) m.auftragnehmer = p.id;
          m.firma = p ? firmaVon(p) : f.firma; m.kosten = f.kosten; m.status = ziel; m.zahlt = f.zahlt; delete m.ablehnung; delete m.ungeloest; delete m.rueckfrage; delete m.wieder;
          if (f.notfall) m.notfall = true; else if (frei) delete m.notfall;
          if (ziel === 'freigabe') m.angefragt = jetzt();
          if (angebot) anheften(m, 'Angebot', '', angebot);
          if (ziel === 'freigabe') eintrag(m, war === 'freigabe' ? 'Firma oder Kosten geändert, Freigabe neu angefragt' : 'Freigabe beim Vermieter angefragt', true);
          else if (nurKosten) { if (vorher !== f.kosten) eintrag(m, 'Kosten geändert: ' + (f.kosten ? euro(f.kosten) : 'offen'), true); } else {
            eintrag(m, (f.notfall ? 'Notfall, beauftragt: ' : 'Beauftragt: ') + f.firma);
            if (f.notfall) eintragen(m, { text: 'Vermieter informiert: Wegen des Notfalls ohne Freigabe beauftragt' + (f.kosten ? ', voraussichtlich ' + euro(f.kosten) : ''), intern: true });
          }
        }, ziel === 'freigabe' ? 'Der Vermieter wird um Freigabe gebeten' : 'Beauftragt');
      }, (form) => { const name = form.elements.firma.value.trim(), feld = (n) => form.querySelector('[data-feld=' + n + ']'); form.elements.firma.oninput = () => form.dispatchEvent(new Event('change')); feld('zugang').hidden = !recht('personen') || !name || !!firmaMit(name) || name === 'Hausmeister'; feld('beruf').hidden = feld('tel').hidden = feld('zugang').hidden || !form.elements.zugang.checked; });
    },
    freigeben(id) {
      const m = finde(S.meldungen, id); if (!m || !R.freigeben(S, ich, m)) return;
      aendern(() => { m.status = 'beauftragt'; m.freigegeben = true; eintrag(m, 'Kosten freigegeben', true); eintrag(m, 'Beauftragt' + (m.firma ? ': ' + m.firma : '')); }, 'Freigegeben', null, ['freigeben', { id: id, kosten: m.kosten, firma: m.firma }]);
    },
    /* Die Hausverwaltung kann immer weitermachen: Der Vermieter antwortet auch per E-Mail oder gar nicht. */
    'freigabe-eintragen'(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !darfVerwalten() || m0.status !== 'freigabe') return;
      formular('Freigabe eintragen', [
        { n: 'wie', typ: 'wahl', label: 'Was hat der Vermieter gesagt?', opt: [['per E-Mail', 'Freigabe per E-Mail'], ['am Telefon', 'Freigabe am Telefon'], ['persönlich', 'Freigabe persönlich'], ['nein', 'Nicht einverstanden'], ['versucht', 'Nicht erreicht, später noch einmal'], ['ohne', 'Keine Antwort, trotzdem weitermachen']] },
        { n: 'grund', typ: 'lang', label: 'Begründung', pflicht: true, versteckt: true },
        { n: 'datei', typ: 'datei', label: 'Nachweis', hilfe: 'Freiwillig, zum Beispiel die E-Mail. ' + DATEIHILFE }], 'Eintragen', async (f) => {
        const datei = f.datei && await dateiInhalt(f.datei), m = finde(S.meldungen, id);
        if (!m || m.status !== 'freigabe') return VERALTET;
        if (f.wie === 'ohne' && !recht('teuer')) return anLeitung(m, m.firma, m.kosten);
        aendern(() => {
          if (datei) anheften(m, 'Freigabe', '', datei);
          if (f.wie === 'versucht') { m.angefragt = jetzt(); eintrag(m, 'Vermieter angerufen oder angeschrieben, nicht erreicht', true); return; }
          if (f.wie === 'nein') { m.status = 'bearbeitung'; m.ablehnung = f.grund; eintrag(m, 'Vermieter nicht einverstanden: ' + f.grund, true); return; }
          m.status = 'beauftragt'; m.freigegeben = f.wie !== 'ohne';
          eintrag(m, f.wie === 'ohne' ? 'Ohne Freigabe weitergemacht: ' + f.grund : 'Freigabe ' + f.wie + ' erhalten', true);
          eintrag(m, 'Beauftragt' + (m.firma ? ': ' + m.firma : ''));
        }, f.wie === 'versucht' ? 'Eingetragen' : f.wie === 'nein' ? 'Ablehnung eingetragen' : 'Eingetragen, die Firma ist beauftragt');
      }, (form) => { form.querySelector('[data-feld=grund]').hidden = !['nein', 'ohne'].includes(form.elements.wie.value); });
    },
    ablehnen(id) {
      let m = finde(S.meldungen, id); if (!m || !R.freigeben(S, ich, m)) return;
      formular('Nicht einverstanden', [
        { n: 'wunsch', typ: 'wahl', label: 'Was soll stattdessen passieren?', opt: ['Zweite Begutachtung', 'Weiteres Angebot', 'Vorerst nichts machen', 'Etwas anderes'].map((a) => [a, a]) },
        { n: 'grund', typ: 'lang', label: 'Nachricht an die Hausverwaltung', pflicht: true }], 'Absenden', (f) => {
        m = finde(S.meldungen, id);
        if (!m || !R.freigeben(S, ich, m)) return 'Diese Freigabe ist schon entschieden.';
        aendern(() => { m.status = 'bearbeitung'; m.ablehnung = f.wunsch + '. ' + f.grund; eintragen(m, { text: 'Nicht einverstanden. Wunsch: ' + m.ablehnung, intern: true }); }, 'Die Hausverwaltung ist informiert', null, ['ablehnen', { id: id, wunsch: f.wunsch, grund: f.grund }]);
      });
    },
    abschliessen(id) {
      let m = finde(S.meldungen, id); if (!m || !darfVerwalten() || !['bearbeitung', 'beauftragt'].includes(m.status)) return;
      formular('Meldung schließen', [
        { n: 'text', typ: 'lang', label: 'Was wurde gemacht?', pflicht: true, wert: m.fertig || '' }, m.fertig ? Object.assign({}, FOTOFELD, { hilfe: 'Freiwillig, die Arbeit ist schon gemeldet' }) : Object.assign({}, FOTOFELD, { hilfe: m.wohnung ? 'Ein Foto als Nachweis ist nötig' : 'Freiwillig' }), BEISPIEL,
        m.firma && m.firma !== 'Hausmeister' ? { n: 'abnahme', typ: 'haken', label: 'Wir haben die Arbeit vor Ort abgenommen' } : null,
        { n: 'betrag', typ: 'geld', label: 'Rechnungsbetrag in Euro', wert: m.kosten == null ? '' : m.kosten, hilfe: 'Landet als offene Rechnung unter Finanzen' }, zahltFeld(m, 'Wer zahlt?'), { n: 'datei', typ: 'datei', label: 'Protokoll oder Rechnung der Firma', hilfe: 'Freiwillig. ' + DATEIHILFE + ' Mieter sehen es nicht.' }].filter(Boolean), 'Schließen', async (f) => {
        const bilder = await beleg(f, !!m.wohnung && !m.fertig, m.wohnung ? 'bsp:bad' : 'bsp:eingang'), datei = f.datei && await dateiInhalt(f.datei);
        m = finde(S.meldungen, id);
        if (!m || !['bearbeitung', 'beauftragt'].includes(m.status)) return VERALTET;
        aendern(() => {
          const dok = datei && anheften(m, 'Protokoll', '', datei);
          if (f.abnahme) eintrag(m, 'Arbeit vor Ort abgenommen');
          schliesse(m, 'Geschlossen. ' + f.text, bilder);
          if (f.betrag) { m.kosten = f.betrag; m.zahlt = f.zahlt; S.rechnungen.push({ id: neueId('r'), zahlt: f.zahlt, haus: m.haus, wohnung: m.wohnung || undefined, meldung: m.id, dokument: dok || undefined, text: (m.firma ? m.firma + ', ' : '') + m.titel, betrag: f.betrag, datum: heute(), bezahlt: false }); }
        }, 'Geschlossen und im Protokoll vermerkt');
      });
    },

    todo(hId) {
      if (!darfVerwalten()) return;
      formular('To-do anlegen', [
        { n: 'haus', typ: 'wahl', label: 'Haus', opt: S.haeuser.map((h) => [h.id, hausName(h)]), wert: hId || '', pflicht: true }, { n: 'text', label: 'Was ist zu tun?', pflicht: true, hilfe: 'Zum Beispiel: Eingang dampfstrahlen' }, { n: 'info', typ: 'lang', label: 'Beschreibung', hilfe: 'Freiwillig: Was genau ist zu tun?' },
        { n: 'r', typ: 'wahl', label: 'Wie oft?', opt: [['0', 'Einmalig'], ['w', 'Jede Woche'], ['1', 'Jeden Monat'], ['3', 'Jedes Quartal'], ['6', 'Jedes halbe Jahr'], ['12', 'Jedes Jahr']] },
        { n: 'tage', typ: 'tage', label: 'An welchen Tagen?', versteckt: true }, { n: 'start', typ: 'date', label: 'Ab wann?', wert: heute(), pflicht: true }, { n: 'fuer', typ: 'wahl', label: 'Wer macht es?', opt: [['verwaltung', 'Hausverwaltung'], ['hausmeister', 'Hausmeister']] }, { n: 'foto', typ: 'haken', label: 'Foto als Nachweis nötig' }], 'Anlegen', (f) => {
        if (f.fuer === 'hausmeister' && !hausVon(f.haus).hausmeister) return 'Dieses Haus hat noch keinen Hausmeister. Er lässt sich beim Haus unter Leistungen eintragen.';
        let r = null, faellig = f.start;
        if (f.r === 'w') {
          if (!f.tage.length) return 'Bitte mindestens einen Wochentag wählen.';
          r = { art: 'woche', tage: f.tage };
          const d = alsDatum(f.start); d.setDate(d.getDate() - 1); faellig = D.naechster(r, D.iso(d));
        } else if (f.r !== '0') r = { art: 'monat', alle: +f.r, seit: f.start };
        aendern(() => S.todos.push({ id: neueId('t'), haus: f.haus, text: f.text, info: f.info || undefined, fuer: f.fuer, rhythmus: r, faellig: faellig, foto: f.foto }), 'To-do angelegt, fällig: ' + wann(faellig));
      }, (form) => { form.querySelector('[data-feld=tage]').hidden = form.elements.r.value !== 'w'; });
    },
    'todo-fertig'(id) {
      let t = finde(S.todos, id); if (!t || !R.todo(S, ich, t) || (leistungVon(t) || {}).termin) return;
      const faellig = t.faellig;
      const fertig = (bilder) => aendern(() => {
        S.protokoll.push({ id: neueId('p'), haus: t.haus, zeit: jetzt(), todo: t.id, text: t.text + ': erledigt', wer: ich.id, fotos: bilder });
        if (t.rhythmus) t.faellig = D.naechster(t.rhythmus, t.faellig > heute() ? t.faellig : heute()); else S.todos = S.todos.filter((x) => x !== t);
      }, 'Erledigt und im Hausprotokoll vermerkt', !t.rhythmus && location.hash === '#/todo/' + t.id && '#/todos', ['todo-fertig', { id: id, faellig: faellig, fotos: bilder }]);
      if (!t.foto) { if (blatt.open) blatt.close(); fertig([]); return; }
      formular(t.text, [Object.assign({}, FOTOFELD, { hilfe: 'Ein Foto als Nachweis ist nötig' }), BEISPIEL], 'Erledigt', async (f) => {
        const bilder = await beleg(f, true, 'bsp:eingang');
        t = finde(S.todos, id);
        if (!t || t.faellig !== faellig) return VERALTET;
        fertig(bilder);
      });
    },
    'todo-info'(id) {
      const t0 = finde(S.todos, id); if (!t0 || !darfVerwalten()) return;
      formular(t0.text, [{ n: 'info', typ: 'lang', label: 'Was genau ist zu tun?', wert: erklaerung(t0).was, hilfe: 'Das sehen auch der Hausmeister und alle im Haus, die den Eintrag öffnen.' }], 'Speichern', (f) => {
        const t = finde(S.todos, id); if (!t) return VERALTET;
        aendern(() => { if (f.info) t.info = f.info; else delete t.info; }, 'Gespeichert');
      });
    },
    'todo-weg'(id) { if (darfVerwalten()) aendern(() => { S.todos = S.todos.filter((t) => t.id !== id); }, 'To-do gelöscht', location.hash === '#/todo/' + id && '#/todos'); },
    zeitraum(id) {
      const t = finde(S.todos, id); if (!t || !darfVerwalten()) return;
      const z = zeitraum(t) || { von: heute(), bis: D.tag(14) };
      formular('Zeitraum ändern', [{ n: 'von', typ: 'date', label: 'Frühestens', wert: z.von, pflicht: true }, { n: 'bis', typ: 'date', label: 'Spätestens', wert: z.bis, pflicht: true }], 'Speichern', (f) => {
        const t1 = finde(S.todos, id); if (!t1) return VERALTET;
        if (f.bis < f.von) return 'Das Ende liegt vor dem Anfang.';
        if (f.bis <= heute()) return 'Dieser Zeitraum ist schon vorbei.';
        aendern(() => { t1.zeitraum = { von: f.von, bis: f.bis }; }, 'Gespeichert');
      });
    },
    eintrag(hId) {
      if (!darfVerwalten()) return;
      formular('Eintrag ins Protokoll', [{ n: 'text', label: 'Was wurde gemacht?', pflicht: true, hilfe: 'Zum Beispiel: Gehweg gestreut. Alle im Haus sehen den Eintrag.' }, FOTOFELD], 'Eintragen', async (f) => {
        const bilder = await alleFotos(f.fotos);
        aendern(() => S.protokoll.push({ id: neueId('p'), haus: hId, zeit: jetzt(), text: f.text, wer: ich.id, fotos: bilder }), 'Eingetragen');
      });
    },

    hochladen(vorgabe) {
      const teile = (vorgabe || '').split('/'), wId = teile[0], art0 = teile[1];
      const m = ich.rolle === 'mieter', eigene = m && finde(S.wohnungen, ich.wohnung), ortNeu = ortNachHaus(true);
      if (m ? !eigene : !hausOptionen(true).length) { hinweis('Es gibt noch keinen Mieter, für den ein Dokument abgelegt werden kann.'); return; }
      const w0 = wId && finde(S.wohnungen, wId);
      formular('Dokument hochladen', (m ? [] : ortsfelder(w0 ? w0.haus + '/' + w0.id : '', true)).concat([
        { n: 'art', typ: 'wahl', label: 'Art', opt: VERTRAG.concat(['Jahresabrechnung', 'Sonstiges']).map((a) => [a, a]), wert: art0 || (m ? 'Sonstiges' : '') }, { n: 'jahr', typ: 'number', label: 'Für welches Jahr?', wert: +heute().slice(0, 4) - 1, pflicht: true, versteckt: true }, { n: 'titel', label: 'Bezeichnung', hilfe: 'Leer lassen, dann gilt die Art' }, { n: 'datei', typ: 'datei', label: 'Datei', pflicht: true, hilfe: DATEIHILFE }]), 'Hochladen', async (f) => {
        const abrechnung = f.art === 'Jahresabrechnung', jahr = +f.jahr;
        if (abrechnung && !(Number.isInteger(jahr) && jahr >= 1990 && jahr <= 2100)) return 'Bitte das Jahr prüfen.';
        const datei = await dateiInhalt(f.datei);
        const w = finde(S.wohnungen, m ? ich.wohnung : f.ort.split('/')[1]);
        aendern(() => S.dokumente.push({ id: neueId('d'), haus: w.haus, wohnung: w.id, mieter: m ? ich.id : mieterVon(w.id).id, titel: f.titel || f.art + (abrechnung ? ' ' + jahr : ''), art: f.art, jahr: abrechnung ? jahr : undefined, datum: heute(), von: ich.id, neu: true, datei: datei.name, inhalt: datei.inhalt }), m ? 'Hochgeladen' : 'Hochgeladen. Der Mieter sieht es unter Dokumente.', null, ['hochladen', { ort: f.ort, art: f.art, jahr: jahr, titel: f.titel, datei: datei }]);
      }, (form) => { if (!m) ortNeu(form); form.querySelector('[data-feld=jahr]').hidden = form.elements.art.value !== 'Jahresabrechnung'; });
    },
    /* Ein neuer Ordner für einen Vermieter; mit Wohnung wird es eine Neuvermietung mit Bewerbern. */
    'ordner-neu'(kennung) {
      const [hId, wId] = kennung.split('/'), h = hausVon(hId); if (!h || !darfVerwalten()) return;
      const ws = wohnungen(hId), besitzer = [...new Set(S.wohnungen.filter((w) => w.haus === hId).map((w) => w.vermieter))].map((v) => finde(S.personen, v)).filter(Boolean);
      if (!besitzer.length) { hinweis('Für dieses Haus gibt es noch keinen Vermieter.'); return; }
      const [j, mo] = D.tag(35).split('-'), name = 'Vermietung ' + new Date(+j, +mo - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
      formular('Ordner anlegen', [{ n: 'wohnung', typ: 'wahl', label: 'Für welche Wohnung in ' + hausName(h) + '?', pflicht: true, opt: [WAEHLEN].concat(ws.map((w) => [w.id, w.lage + (mieterVon(w.id) ? ', ' + mieterVon(w.id).name : ', zurzeit frei')]), [['haus', 'Ganzes Haus']]), wert: wId || '', hilfe: 'Der Vermieter findet den Ordner dort bei den Dokumenten.' },
        { n: 'v', typ: 'wahl', label: 'Für welchen Vermieter?', opt: besitzer.map((p) => [p.id, p.name]) }, { n: 'name', label: 'Name des Ordners', pflicht: true, wert: wId ? name : '', hilfe: 'Zum Beispiel: ' + name }], 'Anlegen', (f) => {
        const w = finde(S.wohnungen, f.wohnung), id = neueId('o');
        aendern(() => S.ordner.push({ id: id, haus: hId, wohnung: w ? w.id : undefined, vermieter: w ? w.vermieter : f.v, name: f.name, datum: heute(), bewerber: [] }), 'Ordner angelegt', '#/ordner/' + id);
      }, (form) => {
        const x = form.elements; form.querySelector('[data-feld=v]').hidden = x.wohnung.value !== 'haus';
        if (finde(S.wohnungen, x.wohnung.value) && !x.name.value) x.name.value = name; else if (x.wohnung.value === 'haus' && x.name.value === name) x.name.value = '';
      });
    },
    'ordner-name'(id) {
      const o0 = finde(S.ordner, id); if (!o0 || !darfVerwalten()) return;
      formular('Ordner umbenennen', [{ n: 'name', label: 'Name des Ordners', wert: o0.name, pflicht: true }], 'Speichern', (f) => { const o = finde(S.ordner, id); if (!o) return VERALTET; aendern(() => { o.name = f.name; }, 'Gespeichert'); });
    },
    'ordner-weg'(id) {
      const o = finde(S.ordner, id); if (!o || !darfVerwalten()) return;
      weg.pop(); /* den gelöschten Ordner nicht als Rückweg anbieten */
      aendern(() => { S.ordner = S.ordner.filter((x) => x !== o); S.dokumente = S.dokumente.filter((d) => d.ordner !== id); }, 'Ordner mit allen Dokumenten gelöscht', o.wohnung ? '#/wohnung/' + o.wohnung : '#/haus/' + o.haus);
    },
    /* Löscht alle Bewerber samt Unterlagen; der Ordner und die übrigen Dokumente bleiben. */
    'bewerber-weg'(kennung) {
      const [id, bId] = kennung.split('/'), o = finde(S.ordner, id); if (!o || !darfVerwalten()) return;
      blatt.close();
      aendern(() => { S.dokumente = S.dokumente.filter((d) => d.ordner !== id || !d.bewerber || (bId && d.bewerber !== bId)); o.bewerber = bId ? o.bewerber.filter((b) => b.id !== bId) : []; if (!finde(o.bewerber, o.empfehlung)) { delete o.empfehlung; delete o.grund; } }, bId ? 'Bewerber mit Unterlagen gelöscht' : 'Alle Bewerber mit ihren Unterlagen gelöscht');
    },
    bewerber(kennung) {
      const [id, bId] = kennung.split('/'), o0 = finde(S.ordner, id); if (!o0 || !o0.wohnung || !darfVerwalten()) return;
      const b0 = bId ? finde(o0.bewerber, bId) : null; if (bId && !b0) return;
      const tops = !!b0 && o0.empfehlung === bId;
      formular(b0 ? b0.name + ' ändern' : 'Bewerber eintragen', [{ n: 'name', label: 'Name', wert: b0 && b0.name, pflicht: true, hilfe: b0 ? '' : ERFUNDEN },
        { n: 'kurz', typ: 'lang', label: 'Kurz zur Person', wert: b0 && b0.kurz, hilfe: 'Zum Beispiel: Paar, beide angestellt, zusammen 4.200 € netto, Einzug zum Monatsanfang' }].concat(b0 ? [] : [{ n: 'dateien', typ: 'datei', mehrere: true, label: 'Bewerbungsunterlagen', hilfe: 'Mehrere auf einmal möglich. Geht auch später. ' + DATEIHILFE }]).concat([
        { n: 'top', typ: 'haken', label: 'Das ist unsere Empfehlung', wert: tops }, { n: 'grund', typ: 'lang', label: 'Warum?', wert: tops ? o0.grund : '', versteckt: true, hilfe: 'Der Vermieter liest das.' }]).concat(b0 ? [{ n: 'weg', typ: 'html', html: knopf('bewerber-weg', 'Bewerber mit Unterlagen löschen', { id: kennung, k: 'textknopf' }) }] : []), b0 ? 'Speichern' : 'Eintragen', async (f) => {
        const dateien = []; for (const d of f.dateien || []) dateien.push(await dateiInhalt(d));
        const o = finde(S.ordner, id), b = bId ? o && finde(o.bewerber, bId) : { id: neueId('b') }; if (!o || !b) return VERALTET;
        aendern(() => {
          b.name = f.name; b.kurz = f.kurz; if (!bId) o.bewerber.push(b);
          if (f.top) { o.empfehlung = b.id; o.grund = f.grund; } else if (o.empfehlung === b.id) { delete o.empfehlung; delete o.grund; }
          dateien.forEach((d) => ablegen(o, b.id, d));
        }, bId ? 'Gespeichert' : 'Eingetragen. ' + (finde(S.personen, o.vermieter) || { name: 'Der Vermieter' }).name + ' sieht es im Ordner.');
      }, (form) => { form.querySelector('[data-feld=grund]').hidden = !form.elements.top.checked; });
    },
    'ordner-dokument'(kennung) {
      const [id, bId] = kennung.split('/'), o0 = finde(S.ordner, id); if (!o0 || !R.ordner(S, ich, o0)) return;
      const b0 = bId && finde(o0.bewerber, bId); if (bId && !(b0 && darfVerwalten())) return;
      formular('Dokumente ' + (b0 ? 'von ' + b0.name : 'in „' + o0.name + '“'), [{ n: 'dateien', typ: 'datei', mehrere: true, label: 'Dateien', pflicht: true, hilfe: 'Mehrere auf einmal möglich. ' + DATEIHILFE }], 'Hochladen', async (f) => {
        const dateien = []; for (const d of f.dateien) dateien.push(await dateiInhalt(d));
        const o = finde(S.ordner, id); if (!o || (bId && !finde(o.bewerber, bId))) return VERALTET;
        aendern(() => dateien.forEach((d) => ablegen(o, bId, d)), dateien.length === 1 ? 'Hochgeladen' : dateien.length + ' Dokumente hochgeladen', null, ['ordner-dokument', { id: id, dateien: dateien }]);
      });
    },
    'haus-dokument'(kennung) {
      const [hId, art0] = kennung.split('/');
      const h = hausVon(hId); if (!h || ich.rolle === 'mieter' || !R.haus(S, ich, hId)) return;
      const themen = [...new Set(hausDokumente(hId).filter((d) => d.thema).map((d) => d.thema))];
      formular('Dokument für das ganze Haus', [
        { n: 'art', typ: 'wahl', label: 'Art', opt: ['Bekanntmachung', 'Teilungserklärung', 'Verwaltervertrag', 'Angebot', 'Empfehlung', 'Protokoll', 'Kontoauszug', 'Versicherung', 'Alte Abrechnung', 'Energieausweis', 'Hausordnung', 'Brandschutz', 'Sonstiges'].map((a) => [a, a]), wert: art0 || '' },
        { n: 'thema', label: 'Für welche Maßnahme?', hilfe: 'Zum Beispiel: Dach erneuern. Alles zur gleichen Maßnahme steht zusammen.', vorschlaege: themen, pflicht: true, versteckt: true }, { n: 'titel', label: 'Bezeichnung', hilfe: 'Leer lassen, dann gilt der Dateiname' },
        { n: 'fuer', typ: 'wahl', label: 'Wer sieht es?', opt: [['alle', 'Alle im Haus, auch die Mieter'], ['vermieter', 'Nur Vermieter und Verwaltung'], ['verwaltung', 'Nur die Hausverwaltung']] }, { n: 'datei', typ: 'datei', label: 'Datei', pflicht: true, hilfe: DATEIHILFE }], 'Hochladen', async (f) => {
        const datei = await dateiInhalt(f.datei);
        const thema = f.art === 'Angebot' || f.art === 'Empfehlung' ? themen.find((t) => t.toLowerCase() === f.thema.toLowerCase()) || f.thema : undefined;
        aendern(() => S.dokumente.push({ id: neueId('d'), haus: hId, thema: thema, titel: f.titel || (art0 && f.art === art0 ? art0 : datei.name.replace(/\.[^.]+$/, '')), art: f.art, fuer: f.fuer, datum: heute(), von: ich.id, neu: true, datei: datei.name, inhalt: datei.inhalt }), f.fuer === 'alle' ? 'Hochgeladen. Alle im Haus sehen es.' : 'Hochgeladen', null, ['haus-dokument', { haus: hId, art: f.art, thema: thema, titel: f.titel || (art0 && f.art === art0 ? art0 : ''), fuer: f.fuer, datei: datei }]);
      }, (form) => {
        const art = form.elements.art.value, massnahme = art === 'Angebot' || art === 'Empfehlung';
        form.querySelector('[data-feld=thema]').hidden = !massnahme;
        form.querySelector('[data-feld=fuer]').hidden = art === 'Verwaltervertrag'; /* nie für Mieter */
        /* Angebote nennen Preise: vorgeschlagen wird, dass nur die Vermieter sie sehen. */
        if (form.dataset.art !== art) { form.dataset.art = art; form.elements.fuer.value = art === 'Kontoauszug' ? 'verwaltung' : massnahme || ['Protokoll', 'Verwaltervertrag', 'Teilungserklärung', 'Versicherung', 'Alte Abrechnung', 'Energieausweis'].includes(art) ? 'vermieter' : 'alle'; }
      });
    },
    /* Der Austausch zu einer Meldung läuft über ihren Verlauf: Vermieter und Mieter schreiben eine Nachricht,
     * die Hausverwaltung trägt auch ein, was am Telefon oder vor Ort war. */
    nachricht(id) {
      const m0 = finde(S.meldungen, id), mieter = ich.rolle === 'mieter'; if (!m0 || !R.anhaengen(S, ich, m0)) return;
      formular('Nachricht an die Hausverwaltung', [{ n: 'text', typ: 'lang', label: 'Nachricht', pflicht: true, hilfe: mieter ? 'Der Vermieter sieht sie auch.' : 'Der Mieter sieht sie nicht.' }], 'Absenden', (f) => {
        const m = finde(S.meldungen, id); if (!m) return 'Diese Meldung gibt es nicht mehr.';
        aendern(() => eintragen(m, { text: f.text, intern: !mieter }), 'Nachricht gesendet', null, ['nachricht', { id: id, text: f.text }]);
      });
    },
    'verlauf-neu'(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !darfVerwalten()) return;
      formular('Eintrag in den Verlauf', [
        { n: 'art', typ: 'wahl', label: 'Was gibt es?', opt: [['nachricht', 'Nachricht'], ['vorort', 'Jemand war vor Ort'], ['rueck', 'Rückmeldung vom Vermieter']] },
        { n: 'wer', label: 'Wer war da?', wert: m0.firma, pflicht: true, versteckt: true }, { n: 'tag', typ: 'date', label: 'Wann?', wert: heute(), pflicht: true, versteckt: true },
        { n: 'text', typ: 'lang', label: 'Text', pflicht: true }, { n: 'fuer', typ: 'wahl', label: 'Wer sieht es?', opt: (m0.art === 'auftrag' ? [] : [['alle', 'Vermieter und Mieter']]).concat([['vermieter', 'Nur der Vermieter']]) },
        { n: 'datei', typ: 'datei', label: 'Dokument', hilfe: 'Freiwillig, zum Beispiel das Protokoll der Firma. Geht auch später. ' + DATEIHILFE + ' Mieter sehen es nicht.' }], 'Eintragen', async (f) => {
        const vorort = f.art === 'vorort', tag = f.art === 'nachricht' ? heute() : f.tag;
        if (tag > heute()) return 'Der Tag liegt in der Zukunft. Bitte erst danach eintragen.';
        const datei = f.datei && await dateiInhalt(f.datei), m = finde(S.meldungen, id);
        if (!m) return 'Diese Meldung gibt es nicht mehr.';
        aendern(() => {
          const x = { id: neueId('v'), vorort: vorort, zeit: tag === heute() ? jetzt() : tag, intern: f.fuer !== 'alle', text: (vorort ? f.wer + ' war vor Ort. ' : f.art === 'rueck' ? 'Rückmeldung vom Vermieter: ' : '') + f.text };
          if (datei) x.dokument = anheften(m, vorort ? 'Protokoll' : 'Sonstiges', vorort ? 'Protokoll ' + f.wer : '', datei, true);
          eintragen(m, x);
        }, 'Eingetragen');
      }, (form) => {
        const x = form.elements, art = x.art.value;
        form.querySelector('[data-feld=wer]').hidden = art !== 'vorort';
        form.querySelector('[data-feld=tag]').hidden = art === 'nachricht';
        form.querySelector('[data-feld=text] label').textContent = { nachricht: 'Nachricht', vorort: 'Was kam heraus?', rueck: 'Was hat der Vermieter gesagt?' }[art];
        if (form.dataset.art !== art) { form.dataset.art = art; x.fuer.value = art === 'rueck' || m0.art === 'auftrag' ? 'vermieter' : 'alle'; }
      });
    },
    'vor-ort-protokoll'(kennung) {
      const [id, vId] = kennung.split('/'); if (!darfVerwalten()) return;
      formular('Protokoll anhängen', [{ n: 'titel', label: 'Bezeichnung', hilfe: 'Leer lassen, dann gilt der Dateiname' }, { n: 'datei', typ: 'datei', label: 'Datei', pflicht: true, hilfe: DATEIHILFE + ' Mieter sehen das Protokoll nicht.' }], 'Anhängen', async (f) => {
        const datei = await dateiInhalt(f.datei), m = finde(S.meldungen, id), x = m && finde(m.verlauf, vId);
        if (!x || x.dokument) return VERALTET;
        aendern(() => { x.dokument = anheften(m, 'Protokoll', f.titel, datei, true); }, 'Protokoll angehängt');
      });
    },
    'dokument-weg'(id) { const d = finde(S.dokumente, id); if (!d || !darfEntfernen(d)) return; blatt.close(); aendern(() => { S.dokumente = S.dokumente.filter((x) => x !== d); }, 'Dokument entfernt', null, ['dokument-weg', { id: id }]); },
    /* Unterlagen zu einer Meldung, zum Beispiel das Angebot der Firma. */
    anhaengen(id) {
      const m0 = finde(S.meldungen, id); if (!m0 || !R.anhaengen(S, ich, m0)) return;
      const mieter = ich.rolle === 'mieter';
      formular('Dokument anhängen', [
        { n: 'art', typ: 'wahl', label: 'Art', opt: (mieter ? ['Sonstiges'] : ['Angebot', 'Rechnung', 'Bericht', 'Sonstiges']).map((a) => [a, a]) }, { n: 'titel', label: 'Bezeichnung', hilfe: 'Leer lassen, dann gilt der Dateiname' },
        { n: 'datei', typ: 'datei', label: 'Datei', pflicht: true, hilfe: DATEIHILFE + (mieter ? '' : ' Mieter sehen dieses Dokument nicht.') }].slice(mieter ? 1 : 0), 'Anhängen', async (f) => {
        const datei = await dateiInhalt(f.datei), m = finde(S.meldungen, id);
        if (!m) return 'Diese Meldung gibt es nicht mehr.';
        aendern(() => anheften(m, f.art || 'Sonstiges', f.titel, datei), 'Dokument angehängt', null, ['anhaengen', { id: id, art: f.art, titel: f.titel, datei: datei }]);
      });
    },
    dokument(id) {
      const d = finde(S.dokumente, id); if (!d || !R.dokument(S, ich, d)) return;
      if (neuesDokument(d)) { fuerMich({ gesehen: [d.id] }); zeichne(); }
      const von = finde(S.personen, d.von);
      let datei = '<p class="leise">Beispiel ohne Datei. Selbst hochgeladene Dokumente lassen sich hier öffnen.</p>';
      if (d.auszug) datei = '<h3 class="kalender-titel">Das Wichtigste</h3>' + angaben(d.auszug.map((x) => (x[0] === 'Freigabe' ? [x[0], freigabeText(d.haus)] : x))) + '<p class="klein leise">Muster für die Vorführung, kein echter Vertrag.</p>';
      if (d.nebenkosten) datei = WEG.umlage.imBlatt(d) || datei;
      if (d.aushang) datei = AUSHANG.imBlatt(d);
      if (d.einladung) datei = '<div class="knoepfe">' + werkzeuge('einladung-pdf', d.einladung) + '</div>';
      if (d.punkte) datei = punkteListe(d) + '<div class="knoepfe">' + werkzeuge('tagesordnung', d.id) + '</div>';
      if (d.inhalt) datei = !istPdf(d.inhalt) ? '<div class="gross">' + bild(d.inhalt) + '</div>' : '<div class="knoepfe">' + knopf('oeffnen', 'PDF öffnen', { id: d.id }) + werkzeuge('datei', d.id) + '</div>'; if (d.inhalt && !istPdf(d.inhalt)) datei += '<div class="knoepfe">' + werkzeuge('datei', d.id) + '</div>';
      else if (d.datei) datei = '<p class="leise">' + esc(d.datei) + ' ist größer als 1 MB. Die Vorführung merkt sich nur den Namen.</p>';
      oeffne(d.titel, angaben([['Art', d.art], d.thema ? ['Maßnahme', d.thema] : null, d.ordner ? ['Ordner', (finde(S.ordner, d.ordner) || { name: '' }).name] : null, ['Datum', datum(d.datum)], ['Abgelegt von', von ? (von.rolle === 'verwaltung' ? 'Hausverwaltung' : von.name) : 'Hausverwaltung'], ich.rolle !== 'mieter' ? ['Gehört zu', ortVon(d)] : null, R.hausDokument(d) && ich.rolle !== 'mieter' ? ['Sichtbar für', d.fuer === 'alle' ? 'Alle im Haus' : d.fuer === 'verwaltung' ? 'Nur die Hausverwaltung' : 'Vermieter und Hausverwaltung'] : null]) + datei + (darfEntfernen(d) ? knopf('dokument-weg', 'Dokument entfernen', { id: d.id, k: 'textknopf' }) : '') + (d.meldung && location.hash !== '#/meldung/' + d.meldung ? '<a class="textknopf" href="#/meldung/' + esc(d.meldung) + '">Zur Meldung</a>' : ''));
    },
    oeffnen(id) {
      const d = finde(S.dokumente, id) || finde(S.rechnungen, id); if (!d || !d.inhalt || !(S.rechnungen.includes(d) ? R.rechnung : R.dokument)(S, ich, d)) return;
      if (/^datei:/.test(d.inhalt)) { window.open(SERVER.datei(d.inhalt), '_blank', 'noopener'); return; }
      const roh = atob(d.inhalt.split(',')[1]), b = new Uint8Array(roh.length); for (let i = 0; i < roh.length; i++) b[i] = roh.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
      const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    /* Eine Tabelle für Excel oder den Steuerberater: genau die Zeilen, die gerade zu sehen sind. */
    'rechnungen-filtern'(kennung, el) { if (el && el.dataset.jahr) statusFilter['r-jahr'] = el.dataset.jahr; const i = kennung.indexOf('/'), k = kennung.slice(0, i); statusFilter[k] = kennung.slice(i + 1); zeichne(); app.querySelector('[data-filter="' + k + '"]').focus({ preventScroll: true }); },
    umlage() {
      if (ich.rolle === 'vermieter') A['nk-arten'](ich.id);
    },
    'nk-arten'(wer) {
      const p0 = finde(S.personen, wer); if (!p0 || p0.rolle !== 'vermieter' || !(R.recht(S, ich, 'geld') || p0 === ich)) return;
      formular('Was zahlt der Mieter?', [{ n: 'info', typ: 'html', html: '<p class="leise">Bitte ankreuzen, was laut Mietvertrag als Betriebskosten umgelegt wird. Die Vorschläge folgen der Betriebskostenverordnung. Reparaturen, Verwaltung und Rücklage zahlt in der Regel der Eigentümer.</p>' }].concat(UMLAGEARTEN.map((a, i) => ({ n: 'u' + i, typ: 'haken', label: a, wert: D.artUmlegbar(p0, a) }))), 'Speichern', (f) => {
        const u = Object.fromEntries(UMLAGEARTEN.map((a, i) => [a, !!f['u' + i]]));
        aendern(() => { finde(S.personen, wer).umlage = u; }, 'Gespeichert', null, ['umlage', { umlage: u }]);
      });
    },
    'rechnungen-laden'(hId) {
      if (ich.rolle !== 'vermieter') return;
      const a = rechnungsAuswahl(hId), zelle = (x) => '"' + String(x).replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""') + '"', zahl = (b) => b.toFixed(2).replace('.', ',');
      const zeilen = [['Haus', 'Wohnung', 'Firma und Leistung', 'Art', 'Umlegbar', 'Rechnungsdatum', 'Rechnungsbetrag in Euro', 'Mein Betrag in Euro', 'Mein Anteil', 'Status', 'Bezahlt am']].concat(a.rs.map((r) => [hausName(hausVon(r.haus)), (finde(S.wohnungen, r.wohnung) || {}).lage || 'Ganzes Haus', r.text, rechnungsArt(r), D.umlegbar(ich, r) ? 'Ja' : 'Nein', datum(r.datum), zahl(r.betrag), zahl(meinBetrag(r)), anteilig(r) ? teilText(r, meinTeil(r)) : '', r.bezahlt ? 'Bezahlt' : 'Offen', r.bezahltAm ? datum(r.bezahltAm) : '']));
      const url = URL.createObjectURL(new Blob(['\ufeff' + zeilen.map((z) => z.map(zelle).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })), l = document.createElement('a');
      l.href = url; l.download = 'Rechnungen' + (a.jahr ? '-' + a.jahr : '') + '.csv'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    'rechnung-zeigen'(id) {
      const r = finde(S.rechnungen, id); if (!r || !R.rechnung(S, ich, r)) return;
      const d = r.dokument && finde(S.dokumente, r.dokument), m = r.meldung && finde(S.meldungen, r.meldung);
      const a = !MIT_SERVER && (r.beispiel || r.ausgestellt) && !r.heizkosten && !r.inhalt && D.aufstellung(r);
      const datei = a ? '<h3 class="kalender-titel">' + esc(a.leistung || 'Aufstellung') + '</h3><div class="leistungen">' + angaben(a.positionen.map((x) => [x[0], euro(x[1])]).concat([['Netto', euro(a.netto)], [r.frei ? 'Ohne Umsatzsteuer' : '19 % Umsatzsteuer', euro(a.steuer)], ['Gesamt', euro(r.betrag), 1]])) + '</div><p>' + knopf('rechnung-pdf', r.eigen ? 'Beispiel als PDF' : 'Rechnung als PDF', { id: r.id, k: 'knopf zwei' }) + '</p>' : d && R.dokument(S, ich, d) ? knopf('dokument', 'Datei ansehen', { id: d.id }) : r.inhalt ? (/^data:image/.test(r.inhalt) ? '<div class="gross">' + bild(r.inhalt) + '</div>' : knopf('oeffnen', 'PDF öffnen', { id: r.id })) : '<p class="leise">' + (r.datei ? esc(r.datei) + ' ist größer als 1 MB. Die Vorführung merkt sich nur den Namen.' : 'Zu dieser Rechnung ist keine Datei abgelegt.') + '</p>';
      oeffne(r.eigen ? 'Eigene Kosten' : r.heizkosten ? r.text : 'Rechnung', angaben([['Wofür', r.text], ['Gehört zu', ortVon(r)], a && !r.eigen ? ['Rechnungsnummer', a.nr] : null, ['Datum', datum(r.datum)], r.bezahlt || r.heizkosten ? null : ['Zahlbar bis', datum(D.zahlbarBis(r))], [r.heizkosten ? 'Heizkosten im Haus' : anteilig(r) ? 'Rechnungsbetrag' : 'Betrag', euro(r.betrag)], anteilig(r) ? ['Mein Anteil', teilText(r, meinTeil(r)).replace(/^./, (c) => c.toUpperCase())] : null, anteilig(r) && meinTeil(r) ? ['Mein Betrag', euro(meinBetrag(r)), 1] : null, ['Art', rechnungsArt(r)], ich.rolle === 'vermieter' && meinBetrag(r) ? ['Auf den Mieter umlegbar', D.umlegbar(ich, r) ? 'Ja, wenn der Mietvertrag es vorsieht' : 'Nein'] : null, R.gemeinschaft(r) ? ['Verteilt nach', D.SCHLUESSEL[D.verteilung(S, r).schluessel]] : null, r.eigen ? ['Eingetragen von', 'Mir selbst, nur für mich sichtbar. Zählt nicht für die Abrechnung der Hausverwaltung.'] : ['Zahlt', zahltName(r.zahlt || (r.wohnung ? 'vermieter' : 'gemeinschaft'))], r.heizkosten ? null : ['Status', r.bezahlt ? 'Bezahlt' + (r.bezahltAm ? ' am ' + datum(r.bezahltAm) : '') : ueberfaellig(r) ? 'Überfällig' : 'Offen']]) + (anteilig(r) && !r.heizkosten ? '<p class="leise">' + (D.verteilung(S, r).enthalten ? 'Diese Rechnung steckt in der Heizkostenabrechnung ' + D.jahrVon(r) + ' und zählt deshalb nicht noch einmal.' : D.verteilung(S, r).vorlaeufig ? 'Vorläufig nach Wohnfläche. Am Jahresende gilt, was die Heizkostenabrechnung für jede Wohnung ausweist.' : 'Die Gemeinschaft bezahlt diese Rechnung. Sie zählt hier mit dem eigenen Anteil.') + '</p>' : '') + (r.heizkosten ? heizBlatt(r) : datei) + (R.verwalten(ich) && R.gemeinschaft(r) ? aufteilung(r) : '') + (r.eigen ? '<div class="knoepfe">' + (r.bezahlt ? '' : knopf('bezahlt', 'Als bezahlt', { id: r.id })) + knopf('rechnung-weg', 'Eintrag entfernen', { id: r.id, k: 'textknopf' }) + '</div>' : '') + (m && R.meldung(S, ich, m) ? '<a class="textknopf" href="#/meldung/' + esc(m.id) + '">Zur Meldung</a>' : ''));
    },
    /* Die Beispielrechnungen haben keine Datei, die App setzt das Blatt aus den Angaben zusammen. */
    'rechnung-pdf'(id) {
      const r = finde(S.rechnungen, id); if (!r || !(r.beispiel || r.ausgestellt) || !R.rechnung(S, ich, r)) return;
      const a = D.aufstellung(r), h = hausVon(r.haus), w = r.wohnung && finde(S.wohnungen, r.wohnung), z = [], L = 62, stift = document.createElement('canvas').getContext('2d');
      const text = (t, x, y, g, fett) => z.push({ t: t, x: x, y: y, g: g || 11, fett: fett }), rechts = (t, y, fett) => { stift.font = (fett ? 'bold ' : '') + '11px Helvetica, Arial, sans-serif'; text(t, Math.round((533 - stift.measureText(t).width) * 10) / 10, y, 11, fett); };
      const euro2 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
      text(a.firma, L, 770, 18, true); text('Beispielrechnung für die Vorführung, alle Angaben erfunden', L, 752, 9);
      text(w ? 'An den Eigentümer der Wohnung ' + w.lage : 'An die Eigentümergemeinschaft', L, 700); text(h.strasse + ' ' + h.nr, L, 684); text((h.plz ? h.plz + ' ' : '') + h.ort, L, 668);
      text('Rechnung', L, 610, 16, true); text('Nummer ' + a.nr, L, 588); text('Datum ' + datum(r.datum), L, 572); if (a.leistung) text('Leistung: ' + a.leistung, L, 548);
      let y = 510; text('Leistung', L, y, 11, true); rechts('Betrag', y, true); z.push({ linie: [L, y - 8, 533] });
      a.positionen.forEach((x) => { y -= 26; text(x[0], L, y); rechts(euro2(x[1]), y); });
      y -= 14; z.push({ linie: [L, y, 533] }); y -= 20; text('Netto', L, y); rechts(euro2(a.netto), y); y -= 20; text(r.frei ? 'Ohne Umsatzsteuer' : '19 % Umsatzsteuer', L, y); rechts(euro2(a.steuer), y);
      y -= 24; text('Gesamt', L, y, 11, true); rechts(euro2(r.betrag), y, true); if (anteilig(r) && meinTeil(r)) { y -= 40; z.push({ linie: [L, y + 18, 533] }); text('Anteil ' + ich.name + ', ' + teilText(r, meinTeil(r)), L, y, 11, true); rechts(euro2(meinBetrag(r)), y, true); }
      y -= 46; text('Zahlbar bis ' + datum(D.zahlbarBis(r)) + ' ohne Abzug.', L, y);
      const url = URL.createObjectURL(new Blob([D.pdf('Rechnung ' + a.nr, z)], { type: 'application/pdf' })), l = document.createElement('a');
      l.href = url; l.download = 'Rechnung-' + a.nr + '.pdf'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    /* Geplante Arbeiten ansehen: Mieter und Vermieter zur Information, der Hausmeister kann sie hier abhaken. */
    'arbeit-zeigen'(id) {
      const t = todos((x) => x.id === id)[0] || geplant().find((x) => x.id === id), info = !t && infoTermine().find((x) => x.id === id), x = t || info; if (!x) return;
      const e = erklaerung(x), meins = t && R.todo(S, ich, t), firma = info && finde(S.personen, info.handwerker);
      oeffne(t ? t.text : info.titel, (e.was ? '<p class="beschreibung">' + esc(e.was) + '</p>' : '') + (info && info.text ? '<p class="beschreibung">' + esc(info.text) + '</p>' : '') +
        angaben([['Wann', wann(t ? t.faellig : info.start)], ['Wo', info && info.ort ? info.ort : hausName(hausVon(x.haus))], t ? ['Wie oft', rhythmusText(t.rhythmus)] : null, ['Wer', t ? (t.fuer === 'hausmeister' && hausVon(t.haus).hausmeister ? 'Hausmeister' : 'Hausverwaltung') : firma ? firmaVon(firma) : 'Fachfirma'], meins && t.foto ? ['Nachweis', 'Mit Foto'] : null]) +
        (R.arbeitet(ich) ? wegZu(hausVon(x.haus)) : '') + (t && t.aushang && finde(S.dokumente, t.aushang) && meins ? '<div class="knoepfe">' + werkzeuge('aushang-pdf', t.aushang) + '</div>' : '') +
        (meins ? (e.pruefen ? '<p class="leise">' + esc('Vor dem Abhaken: ' + e.pruefen) + '</p>' : '') + '<div class="knoepfe">' + knopf('todo-fertig', 'Erledigt', { id: t.id }) + '</div>' : '<p class="leise">Nur zur Information, es ist nichts zu tun.</p>'));
    },
    'eintrag-zeigen'(id) {
      const p = finde(S.protokoll, id); if (!p || !R.protokoll(S, ich, p)) return;
      const firma = finde(S.personen, p.handwerker), wer = finde(S.personen, p.wer), e = erklaerung(p), m = p.meldung && finde(S.meldungen, p.meldung);
      oeffne(p.text, (e.was ? '<p class="beschreibung">' + esc(e.was) + '</p>' : '') + angaben([['Wann', wann(p.zeit)], ['Wo', ortVon(p)], ['Wer', firma ? firmaVon(firma) : !wer ? 'Nicht eingetragen' : R.verwalten(ich) ? wer.name : rolleVon(wer)], firma && wer && R.verwalten(ich) ? ['Eingetragen von', wer.id === firma.id ? 'Der Firma selbst' : wer.name] : null, p.wohnungen && R.verwalten(ich) ? ['Wohnungen', p.wohnungen.map((w) => (finde(S.wohnungen, w) || {}).lage).filter(Boolean).join(', ')] : null]) +
        p.fotos.map((f) => '<div class="gross">' + bild(f) + '</div>').join('') + (m && R.meldung(S, ich, m) && location.hash !== '#/meldung/' + m.id ? '<a class="textknopf" href="#/meldung/' + esc(m.id) + '">Zur Meldung</a>' : ''));
    },
    termin(id) {
      const t = finde(S.termine, id); if (!t || !R.termin(S, ich, t)) return;
      if (neuFuerMich(t)) { fuerMich({ gesehen: [t.id] }); zeichne(); }
      const ort = t.ort || (t.haus ? D.adresse(hausVon(t.haus)) : ''), l = D.kalenderLinks(t, ort);
      const v = R.verwalten(ich), e = erklaerung(t), firma = finde(S.personen, t.handwerker), m = t.meldung && finde(S.meldungen, t.meldung), vorbei = D.terminEnde(t) < jetzt(), offenerBesuch = besuchOffen(t), tops = tagesordnungVon(t);
      oeffne(t.titel, (e.was ? '<p class="beschreibung">' + esc(e.was) + '</p>' : '') + (t.text ? '<p class="beschreibung">' + esc(t.text) + '</p>' : '') +
        angaben([['Wann', wann(t.start).replace(' Uhr', '') + ' bis ' + D.terminEnde(t).slice(11) + ' Uhr'], t.haus ? ['Haus', hausName(hausVon(t.haus))] : null, ort ? ['Ort', ort] : null, t.eigen ? ['Eingetragen von', t.eigen === ich.id ? 'Mir' + (t.fuer === 'verwaltung' ? ', die Hausverwaltung sieht ihn auch' : ', nur für mich sichtbar') : (finde(S.personen, t.eigen) || { name: '' }).name] : null, t.besichtigung ? (v ? ['Interessent', t.interessent + (t.tel ? ', ' + t.tel : '')] : null) : firma || (v && !t.eigen && !istVersammlung(t)) ? [vorbei ? 'Firma' : 'Wer kommt', firma ? firmaVon(firma) : 'Nicht eingetragen'] : null, v && t.fuer === 'mieter' && !t.wohnung && !m ? ['Betrifft', wohnungen(t.haus).length + ' Wohnungen'] : null, v && !t.eigen ? ['Sichtbar für', { alle: 'Alle im Haus', mieter: 'Nur Mieter', vermieter: 'Nur Vermieter', info: 'Alle im Haus, nur zur Information' }[t.fuer]] : null, v && !m && (vorbei || t.erledigt) ? ['Stand', t.erledigt ? 'Bestätigt' : offenerBesuch ? 'Vorbei, noch nicht bestätigt' : 'Vorbei'] : null]) +
        (t.haus && (v || R.arbeitet(ich)) && !(t.ort || '').startsWith('Online') && !istVersammlung(t) && !vorbei ? wegZu(hausVon(t.haus)) : '') +
        (v && firma ? '<div class="wege">' + anrufen(firma) + mailen(firma) + '</div>' : '') + (m && R.meldung(S, ich, m) ? '<a class="textknopf" href="#/meldung/' + esc(m.id) + '">Zur Meldung</a>' : '') +
        (istVersammlung(t) && (tops || v) ? '<h3 class="kalender-titel">Tagesordnung</h3>' + (tops ? (tops.punkte ? punkteListe(tops) : '') + '<div class="knoepfe">' + werkzeuge('tagesordnung', tops.id) + '</div>' : '<p class="leise">Noch keine. Die Vermieter sehen sie dann hier und unter Dokumente.</p>') + (v ? knopf('tagesordnung-neu', tops ? 'Tagesordnung ändern' : 'Tagesordnung eintragen', { id: t.id, k: 'textknopf' }) : '') + (v && !vorbei && R.weg(S, ich, t.haus) ? '<p><a class="textknopf" href="#/weg/' + esc(t.haus) + '/versammlung/' + esc(t.id) + '">Einladung ansehen und verschicken</a></p>' : t.eingeladen && !v ? '<h3 class="kalender-titel">Einladung</h3><div class="knoepfe">' + werkzeuge('einladung-pdf', t.id) + '</div>' : '') : '') +
        (v && t.haus && !t.wohnung && !t.eigen && !vorbei && !istVersammlung(t) ? '<p><a class="textknopf" href="#/erstellen/termin/' + esc(t.haus) + '/' + esc(t.id) + '">Aushang fürs Treppenhaus erstellen</a></p>' : '') +
        (offenerBesuch && !v ? '<div class="knoepfe">' + knopf('besuch-erledigt', 'Erledigt', { id: t.id }) + '</div>' : offenerBesuch ? '<p class="leise">' + esc('Vor dem Bestätigen: ' + (e.pruefen || 'War die Firma da und ist alles erledigt?') + (firma ? (firma.ohneApp ? ' Die Firma nutzt die App nicht, also kurz nachfragen.' : ' Die Firma kann den Besuch auch selbst eintragen.') : '')) + '</p><div class="knoepfe">' + knopf('besuch-erledigt', 'Bestätigen', { id: t.id }) + knopf('besuch-ausgefallen', 'Hat nicht stattgefunden', { id: t.id, k: 'knopf zwei' }) + '</div>' : '') +
        (ich.rolle === 'mieter' && t.fuer === 'mieter' && !t.besichtigung && !vorbei ? '<p class="leise">Nach dem Besuch ist nichts einzutragen. Das macht die Firma oder die Hausverwaltung.</p>' : '') +
        (bestaetigbar(t) ? '<h3 class="kalender-titel">' + (ich.rolle === 'mieter' ? 'Passt der Termin?' : 'Bestätigung') + '</h3>' + (t.bestaetigt ? '<p class="beruhigt">' + I.haken + '<span>' + esc(bestaetigtText(t).replace(/^./, (c) => c.toUpperCase())) + '.</span></p>' : '') +
          (ich.rolle === 'mieter' ? '<div class="knoepfe">' + (t.bestaetigt ? '' : knopf('termin-passt', 'Termin bestätigen', { id: t.id })) + knopf('termin-passt-nicht', 'Passt nicht', { id: t.id, k: 'knopf zwei' }) + '</div>' + (t.bestaetigt ? '' : '<p class="klein leise">' + (t.besichtigung ? 'Die Besichtigung findet nur statt, wenn der Termin hier bestätigt ist.' : 'Der Termin gilt auch ohne Bestätigung.') + '</p>')
            : t.bestaetigt ? '' : '<p class="' + (t.besichtigung ? 'rot-text' : 'leise') + '">Noch nicht bestätigt. ' + (t.besichtigung ? 'Die Besichtigung gilt erst, wenn der Mieter zustimmt.' : 'Der Termin gilt trotzdem.') + '</p>' + (v ? knopf('termin-passt', 'Für den Mieter bestätigen', { id: t.id, k: 'knopf zwei' }) : '')) : '') +
        (v && t.besichtigung && !vorbei ? '<p>' + knopf('besichtigung-weg', 'Besichtigung absagen', { id: t.id, k: 'textknopf' }) + '</p>' : '') +
        (t.eigen === ich.id ? '<div class="knoepfe">' + knopf('termin-eigen', 'Ändern', { id: t.id, k: 'knopf zwei' }) + knopf('termin-eigen-weg', 'Löschen', { id: t.id, k: 'knopf zwei' }) + '</div>' : '') +
        (vorbei || wartetAufJa(t) ? '' : (istVersammlung(t) ? '<h3 class="kalender-titel">Nicht dabei?</h3>' + knopf('vollmacht', 'Vollmacht herunterladen', { id: t.id, k: 'knopf zwei' }) : '') +
        '<h3 class="kalender-titel">In den Kalender eintragen</h3><div class="knoepfe"><a class="knopf zwei" href="' + esc(l.google) + '" target="_blank" rel="noopener noreferrer">Google</a><a class="knopf zwei" href="' + esc(l.outlook) + '" target="_blank" rel="noopener noreferrer">Outlook</a>' + knopf('ics', 'Apple und andere', { id: t.id, k: 'knopf zwei' }) + '</div>' +
        '<p class="klein leise">„Apple und andere“ lädt eine Kalenderdatei. Auf iPhone und iPad danach unter Downloads antippen.</p>' + (v && !t.besichtigung && !t.eigen ? knopf('termin-weg', 'Termin löschen', { id: t.id, k: 'textknopf' }) : '')));
    },
    tagesordnung(id) {
      const d = finde(S.dokumente, id); if (!d || !R.dokument(S, ich, d)) return;
      if (d.punkte) alsDatei(tagesordnungPdf(d), 'Tagesordnung-' + dateiname(hausName(hausVon(d.haus))) + '-' + d.versammlung.start.slice(0, 10) + '.pdf');
      else if (istPdf(d.inhalt)) A.oeffnen(id); else A.dokument(id);
    },
    'tagesordnung-neu'(tId) {
      const t0 = finde(S.termine, tId); if (!t0 || !istVersammlung(t0) || !darfVerwalten()) return;
      const d0 = tagesordnungVon(t0);
      formular('Tagesordnung zum ' + datum(t0.start), [{ n: 'punkte', typ: 'lang', label: 'Punkte, jeder in einer eigenen Zeile', wert: d0 && d0.punkte ? d0.punkte.join('\n') : '', hilfe: 'Die App nummeriert sie und macht daraus ein PDF.' }, { n: 'datei', typ: 'datei', label: 'Oder eine fertige Datei', hilfe: DATEIHILFE }], 'Speichern', async (f) => {
        const punkte = f.punkte.split('\n').map((x) => x.replace(/^\s*(?:TOP\s*)?\d+[.):]?\s+/i, '').trim()).filter(Boolean), datei = f.datei && await dateiInhalt(f.datei), t = finde(S.termine, tId);
        if (!t) return VERALTET;
        if (!punkte.length && !datei) return 'Bitte Punkte eintragen oder eine Datei wählen.';
        if (punkte.length > 20) return 'Bitte höchstens 20 Punkte, sonst passt es nicht auf eine Seite.';
        aendern(() => {
          S.dokumente = S.dokumente.filter((d) => d.termin !== tId);
          S.dokumente.push(Object.assign({ id: neueId('d'), haus: t.haus, termin: tId, versammlung: { start: t.start, ort: t.ort }, titel: 'Tagesordnung zum ' + datum(t.start), art: 'Tagesordnung', fuer: 'vermieter', datum: heute(), von: ich.id }, datei ? { datei: datei.name, inhalt: datei.inhalt } : { punkte: punkte }));
        }, 'Gespeichert. Die Vermieter sehen sie im Termin und unter Dokumente.');
      });
    },
    /* Alles ist ausgefüllt; offen bleiben nur Weisungen und Unterschrift. Was leer bleibt, ist im PDF eine leere Zeile. */
    vollmacht(id) {
      const t = finde(S.termine, id); if (!t || !R.termin(S, ich, t) || !istVersammlung(t)) return;
      const v = S.personen.find((p) => p.rolle === 'verwaltung'), wer = R.verwalten(ich) ? S.personen.filter((p) => p.rolle === 'vermieter' && S.wohnungen.some((w) => w.haus === t.haus && w.vermieter === p.id)) : [ich];
      if (!wer.length) { hinweis('In diesem Haus ist noch kein Vermieter eingetragen.'); return; }
      formular('Vollmacht zum ' + datum(t.start), (wer.length > 1 ? [{ n: 'wer', typ: 'wahl', label: 'Für welchen Eigentümer?', opt: wer.map((p) => [p.id, p.name]) }] : []).concat([
        { n: 'anschrift', label: 'Anschrift des Eigentümers', wert: wer[0].anschrift || '', pflicht: true }, { n: 'an', typ: 'wahl', label: 'Wer wird bevollmächtigt?', opt: [['person', 'Eine andere Person'], ['verwaltung', 'Die Hausverwaltung']] },
        { n: 'name', label: 'Name der Person' }, { n: 'ort', label: 'Anschrift der Person' }]), 'PDF herunterladen', (f) => {
        const p = finde(S.personen, f.wer || wer[0].id); if (!p) return VERALTET;
        const hv = f.an === 'verwaltung', bytes = vollmachtPdf(t, { id: p.id, name: p.name, anschrift: f.anschrift }, hv ? { name: v.firma || v.name, anschrift: v.anschrift, verwaltung: true } : { name: f.name, anschrift: f.ort });
        alsDatei(bytes, 'Vollmacht-' + dateiname(hausName(hausVon(t.haus))) + '-' + t.start.slice(0, 10) + '.pdf');
        if (p.anschrift !== f.anschrift && (p === ich || recht('personen'))) aendern(() => { p.anschrift = f.anschrift; }, 'Vollmacht heruntergeladen, Anschrift gespeichert', null, ['anschrift', { anschrift: f.anschrift }]); else hinweis('Vollmacht heruntergeladen');
      }, (form) => {
        const x = form.elements, hv = x.an.value === 'verwaltung'; ['name', 'ort'].forEach((n) => { form.querySelector('[data-feld=' + n + ']').hidden = hv; });
        if (x.wer && form.dataset.wer !== x.wer.value) { form.dataset.wer = x.wer.value; x.anschrift.value = finde(S.personen, x.wer.value).anschrift || ''; }
      });
    },
    teilen(kennung) { const i = kennung.indexOf('|'), a = kennung.slice(0, i); if (!A[a] || !R.aktion(S, ich, a)) return; teilen = true; try { A[a](kennung.slice(i + 1)); } finally { teilen = false; } },
    'seite-pdf'() {
      const teile = location.hash.slice(2).split('/'), datei = (zusatz) => { const main = app.querySelector('main'), h = main.querySelector('h1'); alsDatei(WEG.seitenPdf(main), dateiname(h.textContent + ' ' + (main.querySelector('.titel p') || { textContent: '' }).textContent.split(',')[0]) + zusatz + '.pdf'); };
      if (app.querySelector('main .wohnungswahl, main [data-wohnung]')) WEG.seiteFuer(teile[1], teile[0] === 'protokoll', datei); else datei('');
    },
    /* Ein hochgeladenes Dokument, so wie es ist. */
    async datei(id) {
      const d = finde(S.dokumente, id), t = teilen; if (!d || !d.inhalt || !R.dokument(S, ich, d)) return;
      const b = await (await fetch(/^datei:/.test(d.inhalt) ? SERVER.datei(d.inhalt) : d.inhalt)).blob(), endung = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' }[b.type] || 'jpg';
      teilen = t; try { gibAus(new File([b], dateiname(d.titel) + '.' + endung, { type: b.type })); } finally { teilen = false; }
    },
    'kal-monat'(n) { const d = alsDatum((kalMonat || heute().slice(0, 7)) + '-01'); d.setMonth(d.getMonth() + +n); kalMonat = D.iso(d).slice(0, 7); kalTag = ''; zeichne(); app.querySelector('[data-a=kal-monat][data-id="' + n + '"]').focus({ preventScroll: true }); },
    'kal-tag'(tag) { kalMonat = tag.slice(0, 7); kalTag = kalTag === tag ? '' : tag; zeichne(); const k = app.querySelector('.kal [data-id="' + tag + '"]'); if (k) k.focus({ preventScroll: true }); },
    /* Eigene Termine des Vermieters: Kennung eines Termins zum Ändern oder ein Tag. */
    'termin-eigen'(kennung) {
      if (ich.rolle !== 'vermieter') return;
      const t0 = finde(S.termine, kennung), o = t0 || {}; if (t0 && t0.eigen !== ich.id) return;
      formular(t0 ? 'Termin ändern' : 'Termin eintragen', [{ n: 'titel', label: 'Was steht an?', wert: o.titel, pflicht: true, hilfe: 'Zum Beispiel: Übergabe mit dem Maler' }, { n: 'tag', typ: 'date', label: 'Tag', wert: t0 ? o.start.slice(0, 10) : /^\d{4}-/.test(kennung || '') ? kennung : '', pflicht: true }, { n: 'uhr', typ: 'time', label: 'Beginn', wert: t0 ? o.start.slice(11) : '10:00', pflicht: true }, Object.assign({}, DAUER, { wert: o.minuten || 60 }),
        { n: 'haus', typ: 'wahl', label: 'Zu welchem Haus?', opt: [['', 'Zu keinem']].concat(meineHaeuser().map((h) => [h.id, hausName(h)])), wert: o.haus || '' }, { n: 'ort', label: 'Ort', wert: o.ort }, { n: 'text', typ: 'lang', label: 'Notiz', wert: o.text }, { n: 'fuer', typ: 'wahl', label: 'Wer sieht den Termin?', opt: [['eigen', 'Nur ich'], ['verwaltung', 'Ich und die Hausverwaltung']], wert: o.fuer || 'eigen' }], 'Speichern', (f) => {
        const t = t0 && finde(S.termine, kennung); if (t0 && !t) return VERALTET;
        const neu = { titel: f.titel, start: f.tag + 'T' + f.uhr, minuten: +f.minuten, haus: f.haus || undefined, ort: f.ort, text: f.text, fuer: f.fuer };
        kalMonat = f.tag.slice(0, 7); kalTag = f.tag;
        aendern(() => { if (t) Object.assign(t, neu); else S.termine.push(Object.assign({ id: neueId('e'), eigen: ich.id }, neu)); }, t ? 'Termin geändert' : 'Termin eingetragen', null, ['termin-eigen', { id: t ? t.id : undefined, titel: f.titel, tag: f.tag, uhr: f.uhr, minuten: f.minuten, haus: f.haus, ort: f.ort, text: f.text, fuer: f.fuer }]);
      });
    },
    'termin-eigen-weg'(id) { const t = finde(S.termine, id); if (!t || t.eigen !== ich.id) return; blatt.close(); aendern(() => { S.termine = S.termine.filter((x) => x !== t); }, 'Termin gelöscht', null, ['termin-eigen-weg', { id: id }]); },
    ics(id) {
      const t = finde(S.termine, id); if (!t || !R.termin(S, ich, t)) return;
      const url = URL.createObjectURL(new Blob([D.ics(t, t.ort || (t.haus ? D.adresse(hausVon(t.haus)) : ''))], { type: 'text/calendar;charset=utf-8' })), a = document.createElement('a');
      a.href = url; a.download = t.titel.replace(/[äöüÄÖÜß]/g, (z) => ({ ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' })[z]).replace(/[^\w-]+/g, '-') + '-' + t.start.slice(0, 10) + '.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    'termin-weg'(id) { if (!darfVerwalten()) return; blatt.close(); aendern(() => {
      const t = finde(S.termine, id), m = t && t.meldung && finde(S.meldungen, t.meldung);
      if (m) eintragen(m, { text: 'Termin abgesagt: ' + wann(t.start) });
      D.terminAbsagen(S, id, heute()); S.dokumente = S.dokumente.filter((d) => d.termin !== id);
    }, 'Termin gelöscht'); },
    /* Die Art füllt Uhrzeit, Dauer, Hinweis und wer den Termin sieht; alles bleibt änderbar. */
    ansicht(k) { schreib(ANSICHT, k); kontaktSuche = ''; zeichne(); app.querySelector('[data-a=ansicht][data-id="' + k + '"]').focus({ preventScroll: true }); },
    /* Zugang anlegen oder ändern. Einblick in ein Haus bekommt nur der Hausmeister; bei allen anderen
     * ist die Zuständigkeit eine Angabe für die Hausverwaltung. */
    handwerker(id) {
      if (!darfVerwalten()) return;
      const alt = id && finde(S.personen, id);
      formular(alt ? 'Kontakt ändern' : 'Kontakt anlegen', [
        { n: 'beruf', typ: 'wahl', label: 'Beruf', opt: (alt ? [] : [WAEHLEN]).concat(BERUFE.map((b) => [b, b])), wert: alt ? rolleVon(alt) : /^neu\//.test(id || '') ? id.slice(4) : '', pflicht: true }, { n: 'name', label: 'Name', wert: alt ? alt.name : '', pflicht: true },
        { n: 'anstellung', typ: 'wahl', label: 'Beschäftigung', opt: [['sub', 'Subunternehmer'], ['angestellt', 'Angestellt bei uns']], wert: alt ? alt.art : 'sub' }, { n: 'firma', label: 'Bei welcher Firma?', wert: alt ? alt.firma || '' : '', hilfe: 'Leer lassen, wenn es keine eigene Firma gibt' },
        { n: 'tel', typ: 'tel', label: 'Telefon', wert: alt ? alt.tel : '' }, { n: 'mail', typ: 'email', label: 'E-Mail', wert: alt ? alt.mail : '' }, { n: 'app', typ: 'haken', label: 'Bekommt einen Zugang zur App', wert: !alt || !alt.ohneApp }].concat(S.haeuser.map((h) => ({ n: 'haus-' + h.id, typ: 'haken', label: 'Zuständig für ' + hausName(h), wert: !!alt && (alt.rolle === 'hausmeister' ? h.hausmeister === alt.id : (alt.haeuser || []).includes(h.id)) }))), alt ? 'Speichern' : 'Anlegen', (f) => {
        const hm = f.beruf === 'Hausmeister', da = alt && finde(S.personen, id);
        if (alt && !da) return VERALTET;
        aendern(() => {
          const p = da || { id: neueId('f') }; if (!da) S.personen.push(p);
          Object.assign(p, { name: f.name, beruf: f.beruf, rolle: hm ? 'hausmeister' : 'handwerker', tel: f.tel, mail: f.mail, ohneApp: f.app ? undefined : true, art: f.anstellung, firma: f.anstellung === 'sub' && f.firma ? f.firma : undefined, haeuser: hm ? undefined : S.haeuser.filter((h) => f['haus-' + h.id]).map((h) => h.id) });
          S.haeuser.forEach((h) => { if (hm && f['haus-' + h.id]) h.hausmeister = p.id; else if (h.hausmeister === p.id) delete h.hausmeister; });
        }, alt ? 'Gespeichert' : 'Angelegt', !alt && location.hash.startsWith('#/personal') && '#/personal/handwerk/' + encodeURIComponent(f.beruf));
      }, (form) => { form.querySelector('[data-feld=firma]').hidden = form.elements.anstellung.value !== 'sub'; });
    },
    /* Was in einem Haus wie oft gemacht wird. Daraus entstehen die To-dos. */
    leistungen(hId) {
      const h = hausVon(hId); if (!h || !darfVerwalten()) return;
      const alt = h.leistungen || {};
      formular('Leistungen für ' + hausName(h), [
        { n: 'hm', typ: 'wahl', label: 'Hausmeister', opt: [['', 'Keiner']].concat(S.personen.filter((p) => p.rolle === 'hausmeister').map((p) => [p.id, p.name]), [['neu', 'Neuer Hausmeister']]), wert: h.hausmeister || '' }, { n: 'hmname', label: 'Name des Hausmeisters', pflicht: true, versteckt: true }].concat(ALLTAG.map((l) => { const wert = alt[l.k] || l.std; return { n: l.k, typ: 'wahl', label: l.name, opt: (l.opt.includes(wert) ? l.opt : [wert].concat(l.opt)).map((o) => [o, wieOft(o)]), wert: wert }; })), 'Speichern', (f) => {
        aendern(() => {
          let hm = f.hm; if (hm === 'neu') { hm = neueId('h'); S.personen.push({ id: hm, name: f.hmname, rolle: 'hausmeister', beruf: 'Hausmeister', art: 'angestellt', mail: '', tel: '' }); }
          hausVon(hId).hausmeister = hm || undefined;
          D.leistungenFestlegen(S, hId, Object.fromEntries(ALLTAG.map((l) => [l.k, f[l.k]])), heute(), neueId);
        }, 'Gespeichert. Die To-dos sind angelegt.');
        if (!Object.keys(alt).length) setTimeout(() => A.wartungen(hId), 0); /* beim neuen Haus gleich weiter */
      }, (form) => { form.querySelector('[data-feld=hmname]').hidden = form.elements.hm.value !== 'neu'; });
    },
    /* Anhaken, was es im Haus gibt. Mit dem letzten Termin rechnet die App den nächsten aus. */
    wartungen(hId) {
      const h = hausVon(hId); if (!h || !darfVerwalten()) return;
      const alt = h.leistungen || {}, felder = [{ n: 'hilfe', typ: 'html', html: '<p class="leise">Anhaken, was es in diesem Haus gibt. Die Abstände sind Richtwerte, es gelten Hersteller, Wartungsvertrag und Bescheide.</p>' }];
      WARTUNGEN.forEach((l, i) => {
        const wert = alt[l.k] && alt[l.k] !== '0' ? alt[l.k] : '';
        if (!i || WARTUNGEN[i - 1].wartung !== l.wartung) felder.push({ n: 'g' + i, typ: 'html', html: '<h3 class="kalender-titel">' + esc(l.wartung) + '</h3>' });
        felder.push({ n: 'x-' + l.k, typ: 'haken', label: l.name, wert: !!wert }, { n: 'r-' + l.k, typ: 'wahl', label: 'Wie oft?', opt: l.opt.map((o) => [o, wieOft(o)]), wert: wert || l.std, versteckt: true }, { n: 'z-' + l.k, typ: 'date', label: 'Zuletzt am', wert: (h.zuletzt || {})[l.k] || '', versteckt: true, hilfe: 'Leer lassen, wenn nicht bekannt' });
      });
      formular('Wartungen für ' + hausName(h), felder, 'Speichern', (f) => {
        if (WARTUNGEN.some((l) => f['x-' + l.k] && f['z-' + l.k] > heute())) return '„Zuletzt am“ kann nicht in der Zukunft liegen.';
        const zuletzt = {}; WARTUNGEN.forEach((l) => { const z = f['x-' + l.k] && f['z-' + l.k]; if (z && z !== (h.zuletzt || {})[l.k]) zuletzt[l.k] = z; });
        aendern(() => D.leistungenFestlegen(S, hId, Object.fromEntries(WARTUNGEN.map((l) => [l.k, f['x-' + l.k] ? f['r-' + l.k] : '0'])), heute(), neueId, zuletzt), 'Gespeichert. Die To-dos sind angelegt.');
      }, (form) => WARTUNGEN.forEach((l) => { const an = form.elements['x-' + l.k].checked; ['r-', 'z-'].forEach((n) => { form.querySelector('[data-feld="' + n + l.k + '"]').hidden = !an; }); }));
    },
    /* „To-do/Person“: Haus, Anlass, Firma und Zeitraum stehen schon im Formular. */
    'termin-eintragen'(kennung) {
      const [id, wer] = kennung.split('/'), t = finde(S.todos, id); if (!t) return;
      const l = leistungVon(t), besuch = l && l.termin, z = besuch && zeitraum(t);
      A['termin-neu'](t.haus, null, besuch ? l.name : ANDERER, { titel: t.text, wer: wer, zeitraum: z ? 'Gewünscht: ' + datum(z.von) + ' bis ' + datum(z.bis) : '' });
    },
    /* Ein Eintrag für alle Wohnungen, in denen es geklappt hat. Für die übrigen entsteht ein To-do. */
    'besuch-erledigt'(id) {
      const t0 = finde(S.termine, id); if (!t0 || !(darfVerwalten() || besuchOffen(t0)) || t0.erledigt) return;
      const ws = t0.fuer === 'info' ? [] : wohnungen(t0.haus); /* Arbeiten am Haus betreffen keine einzelne Wohnung */
      formular(t0.titel, [{ n: 'text', typ: 'lang', label: 'Bemerkung', hilfe: ws.length ? 'Freiwillig. Bitte abwählen, wo niemand zu Hause war.' : 'Freiwillig' }].concat(ws.map((w) => ({ n: 'w-' + w.id, typ: 'haken', label: klingel(w), wert: true }))), R.verwalten(ich) ? 'Bestätigen' : 'Eintragen', (f) => {
        const t = finde(S.termine, id), ja = ws.filter((w) => f['w-' + w.id]), nein = ws.filter((w) => !f['w-' + w.id]); if (!t || t.erledigt) return VERALTET;
        aendern(() => {
          t.erledigt = true;
          if (ja.length || !ws.length) S.protokoll.push({ id: neueId('p'), haus: t.haus, wohnungen: ws.length ? ja.map((w) => w.id) : undefined, handwerker: t.handwerker, zeit: t.start, text: (t.titel === 'Schornsteinfeger' ? 'Schornsteinfeger war da' : t.titel + ' erledigt') + (f.text ? ': ' + f.text : ''), wer: ich.id, fotos: [] });
          if (nein.length) S.todos.push({ id: neueId('t'), haus: t.haus, text: t.titel + ': neuer Termin für ' + nein.map((w) => w.lage).join(', '), rhythmus: null, faellig: D.tag(7), foto: false });
        }, !R.verwalten(ich) ? 'Eingetragen. Die Hausverwaltung sieht es sofort.' : nein.length ? 'Eingetragen. Für die übrigen Wohnungen gibt es ein To-do.' : ws.length ? 'Im Wohnungsprotokoll eingetragen' : 'Im Hausprotokoll eingetragen', null, ['besuch-erledigt', { id: id, text: f.text, wohnungen: ja.map((w) => w.id) }]);
      });
    },
    /* Niemand war da: Der Besuch steht nicht im Protokoll, dafür muss wieder ein Termin her. */
    'besuch-ausgefallen'(id) {
      const t = finde(S.termine, id); if (!t || !darfVerwalten() || t.erledigt) return;
      blatt.close();
      aendern(() => {
        S.termine = S.termine.filter((x) => x !== t);
        const da = S.todos.find((x) => x.haus === t.haus && (leistungVon(x) || {}).termin && terminTitel(x) === t.titel);
        if (da) da.faellig = heute(); else S.todos.push({ id: neueId('t'), haus: t.haus, text: t.titel + ': neuer Termin', info: erklaerung(t).was || undefined, rhythmus: null, faellig: heute(), foto: false });
      }, 'Eingetragen. Der neue Termin steht bei den To-dos.');
    },
    'termin-neu'(hId, el, art, vor) {
      if (!darfVerwalten()) return;
      vor = vor || {};
      const w = WARTUNGEN.find((l) => l.name === art), arten = w ? [[w.name, '09:00', 120, w.innen ? 'mieter' : 'info', w.innen ? 'Bitte den Zugang zur Wohnung ermöglichen.' : '']].concat(TERMINARTEN) : TERMINARTEN;
      formular('Termin anlegen', [
        { n: 'haus', typ: 'wahl', label: 'Haus', opt: S.haeuser.map((h) => [h.id, hausName(h)]), wert: hId || '', pflicht: true }, { n: 'art', typ: 'wahl', label: 'Was steht an?', opt: arten.map((a) => [a[0], a[0]]), wert: art || '' }, { n: 'titel', label: 'Bezeichnung', wert: vor.titel, pflicht: true, versteckt: true },
        { n: 'tag', typ: 'date', label: 'Tag', pflicht: true, hilfe: vor.zeitraum }, { n: 'uhr', typ: 'time', label: 'Beginn', wert: '18:30', pflicht: true }, DAUER,
        { n: 'wer', typ: 'wahl', label: 'Wer kommt?', opt: [['', 'Niemand mit Zugang zur App']].concat(S.personen.filter((p) => p.rolle === 'handwerker').map((p) => [p.id, firmaVon(p)])) }, { n: 'ort', label: 'Ort', hilfe: 'Leer lassen, wenn es im Haus stattfindet' }, { n: 'text', typ: 'lang', label: 'Hinweise' }, { n: 'fuer', typ: 'wahl', label: 'Wer sieht den Termin?', opt: [['mieter', 'Nur die Mieter im Haus'], ['vermieter', 'Nur die Vermieter im Haus'], ['alle', 'Alle im Haus'], ['info', 'Alle im Haus, nur zur Information']] }], 'Anlegen', (f) => {
        if (f.tag + 'T' + f.uhr < jetzt()) return 'Dieser Termin liegt in der Vergangenheit.';
        aendern(() => D.terminVereinbart(S, { id: neueId('e'), handwerker: f.wer || undefined, angelegt: jetzt(), haus: f.haus, titel: f.art === ANDERER ? f.titel : f.art, start: f.tag + 'T' + f.uhr, minuten: +f.minuten, ort: f.ort, text: f.text, fuer: f.fuer }), f.art === 'Eigentümerversammlung' ? 'Termin angelegt. Die Tagesordnung lässt sich jetzt dort eintragen.' : 'Termin angelegt. Im Haus ist er jetzt zu sehen.');
      }, (form) => {
        const x = form.elements, a = arten.find((t) => t[0] === x.art.value);
        form.querySelector('[data-feld=titel]').hidden = a[0] !== ANDERER;
        if (form.dataset.art === a[0]) return;
        x.wer.value = (!form.dataset.art && vor.wer) || (S.personen.find((p) => p.rolle === 'handwerker' && p.beruf === berufeFuer({ titel: a[0], beruf: w && w.name === a[0] ? w.beruf : '' })[0]) || { id: '' }).id;
        form.dataset.art = a[0]; x.uhr.value = a[1]; x.minuten.value = a[2]; x.fuer.value = a[3]; x.text.value = a[4];
      });
    },
    foto(id, el) {
      const x = finde(el.dataset.art === 'meldung' ? S.meldungen : S.protokoll, id); if (!x || !(el.dataset.art === 'meldung' ? R.meldung : R.protokoll)(S, ich, x)) return;
      oeffne(x.titel || x.text, '<div class="gross">' + bild(x.fotos[+el.dataset.i]) + '</div>');
    },
    kontakt() {
      if (ich.rolle !== 'mieter') return;
      formular('Kontakt ändern', [{ n: 'tel', typ: 'tel', label: 'Telefon', wert: ich.tel }, { n: 'mail', typ: 'email', label: 'E-Mail', wert: ich.mail, pflicht: true }], 'Speichern', (f) => {
        if (!/^\S+@\S+\.\S+$/.test(f.mail)) return 'Bitte die E-Mail-Adresse prüfen.';
        aendern(() => { ich.tel = f.tel; ich.mail = f.mail; }, 'Gespeichert', null, ['kontakt', { tel: f.tel, mail: f.mail }]);
      });
    },

    'haus-neu'() {
      if (!darfVerwalten()) return;
      formular('Haus anlegen', ADRESSFELDER({}).concat([{ n: 'zahl', typ: 'number', label: 'Anzahl Wohnungen', wert: 8, pflicht: true },
        { n: 'v', typ: 'wahl', label: 'Eigentümer', opt: S.personen.filter((p) => p.rolle === 'vermieter').map((p) => [p.id, p.name]).concat([['neu', 'Neuer Eigentümer']]), hilfe: 'Bei mehreren zuerst einer, die anderen kommen im nächsten Schritt.' }, { n: 'vname', label: 'Name des Eigentümers', pflicht: true, versteckt: true }, { n: 'gebuehr', typ: 'geld', label: 'Gebühr je Wohnung und Monat in Euro', wert: 28 }, GRENZFELD(S.grenze)]), 'Anlegen', async (f) => {
        const klage1 = await adressFehler(f); if (klage1) return klage1;
        const n = +f.zahl; if (!Number.isInteger(n) || n < 1 || n > 40) return 'Bitte 1 bis 40 Wohnungen angeben.';
        const id = neueId('h');
        aendern(() => {
          let v = f.v; if (v === 'neu') { v = neueId('v'); S.personen.push({ id: v, name: f.vname, rolle: 'vermieter', mail: '', tel: '' }); }
          S.haeuser.push({ id: id, weg: f.weg === 'ja', strasse: f.strasse, nr: f.nr, plz: f.plz, ort: f.ort, gebuehr: f.gebuehr || 0, grenze: f.grenze });
          for (let i = 0; i < n; i++) S.wohnungen.push({ id: neueId('w'), haus: id, lage: (i < 2 ? 'EG' : (i >> 1) + '. OG') + (i % 2 ? ' rechts' : ' links'), vermieter: v });
        }, 'Haus angelegt. Die Checkliste zeigt, was noch fehlt.', '#/uebernahme/' + id);
      }, (form) => { adressHilfe(form); form.querySelector('[data-feld=vname]').hidden = form.elements.v.value !== 'neu'; });
    },
    adresse(hId) {
      const h0 = hausVon(hId); if (!h0 || !darfVerwalten()) return;
      formular('Haus ändern', ADRESSFELDER(h0), 'Speichern', async (f) => {
        const klage1 = await adressFehler(f, hId); if (klage1) return klage1;
        const h = hausVon(hId); if (!h) return VERALTET;
        aendern(() => Object.assign(h, { weg: f.weg === 'ja', strasse: f.strasse, nr: f.nr, plz: f.plz, ort: f.ort }), 'Adresse gespeichert');
      }, adressHilfe);
    },
    'wohnung-neu'(hId) {
      if (!darfVerwalten()) return;
      formular('Wohnung hinzufügen', [{ n: 'lage', label: 'Lage', pflicht: true, hilfe: 'Zum Beispiel: 4. OG links' }, { n: 'qm', typ: 'geld', label: 'Größe in m²', pflicht: true }, { n: 'v', typ: 'wahl', label: 'Vermieter', opt: S.personen.filter((p) => p.rolle === 'vermieter').map((p) => [p.id, p.name]), pflicht: true }], 'Hinzufügen', (f) => { aendern(() => S.wohnungen.push({ id: neueId('w'), haus: hId, lage: f.lage, qm: f.qm, vermieter: f.v }), 'Wohnung hinzugefügt'); });
    },
    haushalt(id) {
      const p = finde(S.personen, id); if (!p || p.rolle !== 'mieter' || !darfVerwalten()) return;
      formular('Haushalt ändern', [HAUSHALTFELD(p.haushalt)], 'Speichern', (f) => {
        const p1 = finde(S.personen, id); if (!p1) return VERALTET;
        aendern(() => { p1.haushalt = f.haushalt; }, 'Gespeichert');
      });
    },
    /* Schließt die Neuvermietung ab: Mieter, Mietvertrag und auf Wunsch die Rechnung der Hausverwaltung an den Vermieter. */
    'mieter-neu'(wId) {
      if (!darfVerwalten() || mieterVon(wId)) return;
      const w = finde(S.wohnungen, wId), e = finde(S.personen, w.vermieter) || { name: 'den Vermieter' };
      const os = S.ordner.filter((o) => o.wohnung === wId && o.bewerber.length);
      formular('Mieter eintragen', [{ n: 'name', label: 'Name', pflicht: true, vorschlaege: [].concat(...os.map((o) => o.bewerber.map((b) => b.name))), hilfe: ERFUNDEN }, HAUSHALTFELD(''), { n: 'geboren', typ: 'date', label: 'Geboren am' }, { n: 'tel', typ: 'tel', label: 'Telefon' }, { n: 'mail', typ: 'email', label: 'E-Mail' }, { n: 'seit', typ: 'date', label: 'Mietbeginn', wert: heute(), pflicht: true }, { n: 'kalt', typ: 'geld', label: 'Kaltmiete in Euro', pflicht: true }, { n: 'neben', typ: 'geld', label: 'Nebenkosten in Euro' }, { n: 'kaution', typ: 'geld', label: 'Kaution in Euro' },
        { n: 'vertrag', typ: 'datei', label: 'Mietvertrag', hilfe: 'Freiwillig. ' + DATEIHILFE + ' Mieter und Vermieter sehen ihn unter Dokumente.' }, recht('geld') ? { n: 'rechnung', typ: 'haken', label: 'Rechnung für die Neuvermietung an ' + e.name } : { n: 'rechnung', typ: 'html' },
        { n: 'wofuer', label: 'Wofür?', wert: 'Service bei der Neuvermietung', pflicht: true, versteckt: true }, { n: 'betrag', typ: 'geld', label: 'Betrag mit Umsatzsteuer in Euro', pflicht: true, versteckt: true, hilfe: 'So, wie mit dem Vermieter vereinbart. Vorher rechtlich klären, was bei selbst verwalteten Wohnungen berechnet werden darf.' }], 'Eintragen', async (f) => {
        const vertrag = f.vertrag && await dateiInhalt(f.vertrag);
        if (mieterVon(wId)) return 'Diese Wohnung ist schon vermietet.';
        aendern(() => {
          const id = neueId('u'); delete finde(S.wohnungen, wId).nutzung;
          S.personen.push({ id: id, name: f.name, rolle: 'mieter', haushalt: f.haushalt, wohnung: wId, geboren: f.geboren, seit: f.seit, kalt: f.kalt, neben: f.neben || 0, kaution: f.kaution || 0, tel: f.tel, mail: f.mail });
          if (vertrag) S.dokumente.push({ id: neueId('d'), haus: w.haus, wohnung: wId, mieter: id, titel: 'Mietvertrag ' + f.name, art: 'Mietvertrag', datum: heute(), von: ich.id, neu: true, datei: vertrag.name, inhalt: vertrag.inhalt });
          if (f.rechnung) S.rechnungen.push({ id: neueId('r'), haus: w.haus, wohnung: wId, art: 'Sonstiges', text: firmaVon(ich) + ', ' + f.wofuer, betrag: f.betrag, datum: heute(), bezahlt: false, ausgestellt: true });
          S.termine = S.termine.filter((t) => !(t.besichtigung && t.wohnung === wId && t.start > jetzt()));
          /* Unterlagen von Bewerbern dürfen nicht liegen bleiben. Die drei Monate sind ein Vorschlag. */
          S.ordner.filter((o) => o.wohnung === wId && o.bewerber.length).forEach((o) => S.todos.push({ id: neueId('t'), haus: w.haus, text: 'Bewerbungsunterlagen löschen, ' + o.name, info: 'Die Wohnung ' + w.lage + ' ist vermietet. Die Unterlagen der Bewerber werden nicht mehr gebraucht: im Ordner „' + o.name + '“ auf „Alle Bewerber löschen“ tippen.', rhythmus: null, faellig: D.tag(90), foto: false }));
        }, 'Eingetragen.' + (f.rechnung ? ' ' + e.name + ' sieht die Rechnung unter „Rechnungen“.' : (MIT_SERVER ? ' Jetzt fehlt noch die Einladung unter Personal, Zugänge.' : ' Der Zugang steht bei der Anmeldung unter „Als andere Person ansehen“.')));
      }, (form) => { ['wofuer', 'betrag'].forEach((n) => { form.querySelector('[data-feld=' + n + ']').hidden = !(form.elements.rechnung || {}).checked; }); });
    },
    auszug(wId) {
      const p = mieterVon(wId); if (!p || !darfVerwalten()) return;
      const g = garagenVon(p)[0], ks = schluesselVon(p).filter((x) => !/^g-/.test(x[0])); /* eine gemietete Garage läuft weiter, ihr Drücker auch */
      const wohnung = finde(S.wohnungen, wId), moebel = wohnung.inventar || [];
      formular('Auszug von ' + p.name, [{ n: 'bis', typ: 'date', label: 'Mietende', wert: heute(), pflicht: true }].concat(ks.map((x) => ({ n: 'k-' + x[0], typ: 'number', label: x[1] + ' zurück, von ' + x[2], wert: x[2], pflicht: true })), moebel.length ? [{ n: 'ganz', typ: 'haken', label: 'Möbel des Vermieters sind vollständig und heil: ' + moebel.join(', '), wert: true }, { n: 'mangel', label: 'Was fehlt oder ist kaputt?', pflicht: true, versteckt: true }] : [],
        [{ n: 'anschrift', label: 'Neue Anschrift', hilfe: 'Freiwillig. Hilft bei Kaution und letzter Abrechnung.' }, { n: 'datei', typ: 'datei', label: 'Übergabeprotokoll', hilfe: 'Freiwillig. ' + DATEIHILFE }]), 'Auszug eintragen', async (f) => {
        if (f.bis > heute()) return 'Bitte erst eintragen, wenn der Mieter ausgezogen ist.';
        if (p.seit && f.bis < p.seit) return 'Das Mietende liegt vor dem Mietbeginn.';
        const datei = f.datei && await dateiInhalt(f.datei), p1 = finde(S.personen, p.id), w = finde(S.wohnungen, wId);
        if (!p1 || mieterVon(wId) !== p1) return VERALTET;
        const zurueckgegeben = ks.map((x) => x.concat(Math.min(x[2], Math.max(0, +f['k-' + x[0]] || 0)))), fehlen = zurueckgegeben.filter((x) => x[3] < x[2]).map((x) => x[2] - x[3] + ' ' + x[1]), moebelFehlen = moebel.length && !f.ganz ? f.mangel : '';
        aendern(() => {
          if (datei) S.dokumente.push({ id: neueId('d'), haus: w.haus, wohnung: wId, mieter: p1.id, titel: 'Übergabeprotokoll Auszug', art: 'Übergabeprotokoll', datum: heute(), von: ich.id, neu: true, datei: datei.name, inhalt: datei.inhalt });
          merkeFrueher(w, p1, { bis: f.bis, anschrift: f.anschrift, schluessel: zurueckgegeben, moebel: moebel.length ? moebel : undefined, moebelFehlen: moebelFehlen || undefined });
          p1.wohnung = g ? g.id : null; delete p1.schluessel;
          if (fehlen.length) S.todos.push({ id: neueId('t'), haus: w.haus, text: 'Fehlende Schlüssel von ' + p1.name + ': ' + fehlen.join(', '), rhythmus: null, faellig: D.tag(7), foto: false });
          if (moebelFehlen) S.todos.push({ id: neueId('t'), haus: w.haus, text: 'Möbel des Vermieters klären, ' + w.lage + ': ' + moebelFehlen, rhythmus: null, faellig: D.tag(7), foto: false });
        }, p1.name + ' steht jetzt unter „Frühere Mieter“' + (g ? '. ' + g.lage + ' bleibt gemietet.' : '') + (fehlen.length || moebelFehlen ? '. Für das Fehlende gibt es ein To-do.' : ''));
      }, moebel.length ? (form) => { form.querySelector('[data-feld=mangel]').hidden = form.elements.ganz.checked; } : null);
    },
    'frueher-anschrift'(kennung) {
      const [wId, fId] = kennung.split('/'), da = () => finde(frueherVon(finde(S.wohnungen, wId)), fId), f0 = da(), p0 = f0 && finde(S.personen, f0.mieter); if (!p0 || !darfVerwalten()) return;
      formular('Kontakt von ' + f0.name, [{ n: 'anschrift', label: 'Neue Anschrift', wert: f0.anschrift }, { n: 'tel', typ: 'tel', label: 'Telefon', wert: p0.tel }, { n: 'mail', typ: 'email', label: 'E-Mail', wert: p0.mail }], 'Speichern', (x) => {
        const f = da(), p = f && finde(S.personen, f.mieter); if (!p) return VERALTET;
        aendern(() => { f.anschrift = x.anschrift; p.tel = x.tel; p.mail = x.mail; }, 'Gespeichert');
      });
    },
    'frueher-dokument'(kennung) {
      const [wId, fId] = kennung.split('/'), da = () => finde(frueherVon(finde(S.wohnungen, wId)), fId), f0 = da(); if (!f0 || !darfVerwalten()) return;
      formular('Dokument zu ' + f0.name, [{ n: 'art', typ: 'wahl', label: 'Art', opt: ['Jahresabrechnung', 'Kaution', 'Übergabeprotokoll', 'Mietvertrag', 'Sonstiges'].map((a) => [a, a]) }, { n: 'titel', label: 'Bezeichnung', hilfe: 'Leer lassen, dann gilt der Dateiname' }, { n: 'datei', typ: 'datei', label: 'Datei', pflicht: true, hilfe: DATEIHILFE }], 'Hochladen', async (x) => {
        const datei = await dateiInhalt(x.datei), f = da(); if (!f) return VERALTET;
        aendern(() => S.dokumente.push({ id: neueId('d'), haus: finde(S.wohnungen, wId).haus, wohnung: wId, mieter: f.mieter, titel: x.titel || datei.name.replace(/\.[^.]+$/, ''), art: x.art, datum: heute(), von: ich.id, neu: true, datei: datei.name, inhalt: datei.inhalt }), 'Hochgeladen');
      });
    },
    /* Personenbezogene Daten müssen sich löschen lassen, wenn sie niemand mehr braucht. Rechnungen und Protokoll der Wohnung bleiben. */
    'frueher-weg'(kennung) {
      const [wId, fId] = kennung.split('/'), w0 = finde(S.wohnungen, wId), f0 = finde(frueherVon(w0), fId); if (!f0 || !darfVerwalten()) return;
      formular(f0.name + ' endgültig löschen?', [{ n: 'info', typ: 'html', html: '<p>Gelöscht werden die Angaben zur Person, ihre Dokumente und ihre geschlossenen Meldungen zu dieser Wohnung. Vorher klären, ob noch Fristen laufen.</p>' }, { n: 'sicher', typ: 'haken', label: 'Ja, ich brauche das nicht mehr' }], 'Endgültig löschen', (x) => {
        if (!x.sicher) return 'Bitte zuerst bestätigen.';
        const w = finde(S.wohnungen, wId), f = finde(frueherVon(w), fId); if (!f) return VERALTET;
        weg.pop();
        aendern(() => {
          S.dokumente = S.dokumente.filter((d) => !(d.wohnung === wId && d.mieter === f.mieter && frueherZu(d) === f)); S.meldungen = S.meldungen.filter((m) => !(m.wohnung === wId && mieterZu(m) === f.mieter && !offen(m) && frueherZu(m) === f));
          w.frueher = w.frueher.filter((y) => y !== f);
          const p = finde(S.personen, f.mieter); if (p && !p.wohnung && !S.wohnungen.some((y) => frueherVon(y).some((z) => z.mieter === p.id) || (y.vertrag || {}).mieter === p.id)) S.personen = S.personen.filter((y) => y !== p);
        }, 'Gelöscht', '#/wohnung/' + wId);
      });
    },
    inventar(wId) {
      const w0 = finde(S.wohnungen, wId); if (!w0 || istGarage(w0) || !darfVerwalten()) return;
      const da = w0.inventar || [];
      formular('Möbel des Vermieters', INVENTAR.map((x, i) => ({ n: 'i' + i, typ: 'haken', label: x, wert: da.includes(x) })).concat([{ n: 'mehr', label: 'Weitere, mit Komma getrennt', wert: da.filter((x) => !INVENTAR.includes(x)).join(', '), hilfe: 'So, wie es im Mietvertrag steht' }, { n: 'text', typ: 'lang', label: 'Zustand', wert: w0.inventarText || '' }]), 'Speichern', (f) => {
        const w = finde(S.wohnungen, wId); if (!w) return VERALTET;
        aendern(() => { w.inventar = [...new Set(INVENTAR.filter((x, i) => f['i' + i]).concat(f.mehr.split(',').map((x) => x.trim()).filter(Boolean)))]; w.inventarText = f.text || undefined; }, 'Gespeichert');
      });
    },
    schluessel(id) {
      const p = finde(S.personen, id); if (!p || p.rolle !== 'mieter' || !darfVerwalten()) return;
      const k = p.schluessel || {}, gs = garagenVon(p), zahl = (n, label, wert) => ({ n: n, typ: 'number', label: label, wert: wert || '' });
      formular('Schlüssel von ' + p.name, SCHLUESSEL.map((x) => zahl(x[0], x[1], k[x[0]])).concat(gs.map((g) => zahl('g-' + g.id, 'Garagendrücker, ' + g.lage, g.vertrag.druecker)), [{ n: 'andere', label: 'Weitere Schlüssel', wert: k.andere || '', hilfe: 'Zum Beispiel: Fahrradkeller' }, zahl('andereAnzahl', 'Wie viele davon?', k.andereAnzahl), { n: 'am', typ: 'date', label: 'Übergeben am', wert: k.am || p.seit || heute() }]), 'Speichern', (f) => {
        const p1 = finde(S.personen, id); if (!p1) return VERALTET;
        if ([...SCHLUESSEL.map((x) => x[0]), ...gs.map((g) => 'g-' + g.id), 'andereAnzahl'].some((n) => f[n] && !(Number.isInteger(+f[n]) && +f[n] >= 0 && +f[n] < 100))) return 'Bitte ganze Zahlen eintragen.';
        aendern(() => {
          p1.schluessel = { am: f.am, andere: f.andere || undefined, andereAnzahl: f.andere ? +f.andereAnzahl || 1 : undefined }; SCHLUESSEL.forEach((x) => { p1.schluessel[x[0]] = +f[x[0]] || 0; });
          gs.forEach((g) => { finde(S.wohnungen, g.id).vertrag.druecker = +f['g-' + g.id] || undefined; });
        }, 'Gespeichert');
      });
    },
    'garage-neu'(hId) {
      if (!darfVerwalten() || !hausVon(hId)) return;
      formular('Garage oder Stellplatz', [{ n: 'typ', typ: 'wahl', label: 'Was ist es?', opt: ['Garage', 'Duplex-Parker', 'Stellplatz in der Tiefgarage', 'Stellplatz im Freien'].map((a) => [a, a]) }, { n: 'n', typ: 'number', label: 'Wie viele davon?', wert: 1, pflicht: true, hilfe: 'Sie werden fortlaufend nummeriert.' }, { n: 'v', typ: 'wahl', label: 'Eigentümer', opt: S.personen.filter((p) => p.rolle === 'vermieter').map((p) => [p.id, p.name]), pflicht: true }], 'Hinzufügen', (f) => {
        const n = +f.n, wort = f.typ.split(/[ -]/)[0]; if (!(Number.isInteger(n) && n > 0 && n <= 200)) return 'Bitte eine Anzahl zwischen 1 und 200 angeben.';
        aendern(() => { const ab = garagen(hId).filter((g) => g.lage.startsWith(wort)).reduce((k, g) => Math.max(k, +g.lage.split(' ').pop() || 0), 0); for (let i = 1; i <= n; i++) S.wohnungen.push({ id: neueId('g'), haus: hId, art: 'garage', lage: wort + ' ' + (ab + i), typ: f.typ, vermieter: f.v }); }, n === 1 ? 'Hinzugefügt' : n + ' hinzugefügt');
      });
    },
    /* An Mieter im Haus, an Leute von außerhalb oder vom Eigentümer selbst genutzt. */
    'garage-vermieten'(gId) {
      const g0 = finde(S.wohnungen, gId); if (!istGarage(g0) || !darfVerwalten()) return;
      const x0 = g0.vertrag || {}, p0 = x0.mieter && finde(S.personen, x0.mieter), leute = S.personen.filter((p) => p.rolle === 'mieter' && p.wohnung && (p === p0 || wohnungen(g0.haus).some((w) => w.id === p.wohnung)));
      formular(g0.lage + (p0 ? ' ändern' : ' vermieten'), [{ n: 'wer', typ: 'wahl', label: 'An wen?', opt: leute.map((p) => [p.id, p.name + (wohntIn(p) ? ', ' + wohntIn(p) : '')]).concat([['neu', 'Jemand von außerhalb']], p0 ? [] : [['selbst', 'Der Eigentümer nutzt sie selbst']]), wert: x0.mieter || '' },
        { n: 'name', label: 'Name', pflicht: true, versteckt: true }, { n: 'tel', typ: 'tel', label: 'Telefon', versteckt: true }, { n: 'mail', typ: 'email', label: 'E-Mail', versteckt: true },
        { n: 'miete', typ: 'geld', label: 'Miete im Monat in Euro', wert: x0.miete == null ? '' : x0.miete, pflicht: true }, { n: 'seit', typ: 'date', label: 'Mietbeginn', wert: x0.seit || heute(), pflicht: true }, { n: 'druecker', typ: 'number', label: 'Wie viele Garagendrücker oder Schlüssel?', wert: x0.druecker || '' }], 'Speichern', (f) => {
        const g = finde(S.wohnungen, gId); if (!g) return VERALTET;
        aendern(() => {
          const alt = g.vertrag && g.vertrag.mieter, von = alt && finde(S.personen, alt);
          if (von && f.wer !== von.id) merkeFrueher(g, von);
          if (f.wer === 'selbst') { g.vertrag = { selbst: true }; return; }
          let wer = f.wer;
          if (wer === 'neu') { wer = neueId('u'); S.personen.push({ id: wer, name: f.name, rolle: 'mieter', wohnung: g.id, tel: f.tel, mail: f.mail, seit: f.seit, kalt: f.miete, neben: 0, kaution: 0 }); }
          if (von && von.id !== wer && von.wohnung === g.id) von.wohnung = null;
          g.vertrag = { mieter: wer, miete: f.miete, seit: f.seit, druecker: +f.druecker || undefined };
        }, 'Gespeichert');
      }, (form) => { const w = form.elements.wer.value; ['name', 'tel', 'mail'].forEach((n) => { form.querySelector('[data-feld=' + n + ']').hidden = w !== 'neu'; }); ['miete', 'seit', 'druecker'].forEach((n) => { form.querySelector('[data-feld=' + n + ']').hidden = w === 'selbst'; }); });
    },
    'garage-frei'(gId) {
      const g = finde(S.wohnungen, gId), p = mieterVon(gId); if (!istGarage(g) || !darfVerwalten() || !g.vertrag) return;
      aendern(() => { if (p) merkeFrueher(g, p); delete g.vertrag; if (p && p.wohnung === gId) p.wohnung = null; }, g.lage + ' ist frei');
    },

    /* Die Hausverwaltung trägt für alle Häuser ein, der Vermieter für seine eigenen Unterlagen. */
    rechnung(hId) {
      const v = darfVerwalten(); if (!v && ich.rolle !== 'vermieter') return;
      formular(v ? 'Rechnung eintragen' : 'Eigene Kosten eintragen', ortsfelder(hId).concat([{ n: 'text', label: v ? 'Firma und Leistung' : 'Wofür?', pflicht: true, hilfe: v ? '' : 'Zum Beispiel: Grunderwerbsteuer' }, { n: 'art', typ: 'wahl', label: 'Art', opt: RECHNUNGSARTEN.map((x) => [x, x]), wert: v ? '' : 'Steuern, Gebühren' }].concat(v ? [{ n: 'schluessel', typ: 'wahl', label: 'Verteilen nach', opt: [['', 'Wie beim Haus festgelegt']].concat(Object.entries(D.SCHLUESSEL).filter((x) => x[0] !== 'heizung')), versteckt: true }] : [], [{ n: 'betrag', typ: 'geld', label: 'Betrag in Euro', pflicht: true }].concat(v ? [{ n: 'lohn', typ: 'geld', label: 'Davon Arbeitskosten mit Fahrt, in Euro', versteckt: true, hilfe: 'Für die Steuerbescheinigung nach § 35a, einschließlich Umsatzsteuer. Leer lassen, wenn es noch nicht feststeht; 0, wenn nur Material.' }] : [], [{ n: 'datum', typ: 'date', label: v ? 'Rechnungsdatum' : 'Datum', wert: heute(), pflicht: true }, { n: 'datei', typ: 'datei', label: v ? 'Rechnung als Datei' : 'Dokument', hilfe: 'Freiwillig. ' + DATEIHILFE + (v ? ' Gehört sie zu einer Wohnung, sieht deren Vermieter sie.' : ' Nur für die eigene Übersicht: Die Hausverwaltung sieht diese Kosten nicht, und sie zählen nicht für ihre Abrechnung.') }, { n: 'bezahlt', typ: 'haken', label: 'Schon bezahlt', wert: !v }], v ? [{ n: 'bezahltAm', typ: 'date', label: 'Bezahlt am, laut Kontoauszug', wert: heute(), pflicht: true, versteckt: true }, { n: 'rl', typ: 'haken', label: 'Aus der Erhaltungsrücklage bezahlt', versteckt: true }] : []))), 'Eintragen', async (f) => {
        const datei = f.datei && await dateiInhalt(f.datei), o = f.ort.split('/'); if (v && f.lohn > f.betrag) return 'Die Arbeitskosten sind höher als die Rechnung.';
        aendern(() => S.rechnungen.push(Object.assign({ id: neueId('r'), lohn: v && f.lohn != null ? f.lohn : undefined, haus: o[0], text: f.text, art: f.art, betrag: f.betrag, datum: f.datum, bezahlt: f.bezahlt, bezahltAm: f.bezahlt ? f.bezahltAm || heute() : undefined, ausRuecklage: f.bezahlt && f.rl && !o[1] && hausVon(o[0]).weg ? true : undefined }, v ? (f.schluessel && !o[1] ? { schluessel: f.schluessel } : {}) : { eigen: ich.id }, o[1] ? { wohnung: o[1] } : {}, datei ? { datei: datei.name, inhalt: datei.inhalt } : {})), v ? 'Rechnung eingetragen' : 'Eingetragen und in der Übersicht mitgezählt', null, ['rechnung', { ort: f.ort, text: f.text, art: f.art, betrag: f.betrag, datum: f.datum, bezahlt: !!f.bezahlt, datei: datei }]);
      }, (form) => { ortNachHaus()(form); const o = form.elements.ort.value; if (v) { form.querySelector('[data-feld=lohn]').hidden = !D.kat35({ art: form.elements.art.value, text: '' }); form.querySelector('[data-feld=schluessel]').hidden = !o || o.includes('/'); const da = form.elements.bezahlt.checked; form.querySelector('[data-feld=bezahltAm]').hidden = !da; form.querySelector('[data-feld=rl]').hidden = !da || !o || o.includes('/') || !hausVon(o).weg; } });
    },
    /* Kommt am Jahresende vom Messdienst und nennt für jede Wohnung den Betrag. Die App übernimmt ihn genau so. */
    heizkosten(kennung) {
      const [hId, jahr0] = kennung.split('/'), h = hausVon(hId); if (!h || !darfVerwalten()) return;
      const dies = +heute().slice(0, 4), jahr = jahr0 || String(heute().slice(5, 7) === '12' ? dies : dies - 1), da = D.heizAbrechnung(S, hId, jahr), ws = wohnungen(hId);
      const kosten = Math.round(S.rechnungen.filter((r) => r.haus === hId && !r.heizkosten && R.gemeinschaft(r) && D.jahrVon(r) === jahr && D.schluesselVon(S, r) === 'heizung').reduce((n, r) => n + r.betrag, 0) * 100) / 100;
      formular('Heizkostenabrechnung, ' + hausName(h), [{ n: 'jahr', label: 'Für welches Jahr?', wert: jahr, pflicht: true, ziffern: true, hilfe: kosten ? 'Rechnungen für Heizung und Wasser ' + jahr + ': ' + euro(kosten) : '' }].concat(ws.map((w) => ({ n: 'w-' + w.id, typ: 'geld', label: w.lage + (mieterVon(w.id) ? ', ' + mieterVon(w.id).name : '') + ', in Euro', wert: da ? da.einzeln[w.id] || '' : '' })), [{ n: 'gesamt', typ: 'geld', label: 'Gesamtbetrag laut Abrechnung in Euro', wert: da ? da.betrag : '', pflicht: true, hilfe: 'Zur Kontrolle: Die Wohnungen müssen zusammen genau diesen Betrag ergeben.' }, { n: 'datei', typ: 'datei', label: 'Abrechnung als Datei', hilfe: 'Freiwillig. ' + DATEIHILFE }]), 'Übernehmen', async (f) => {
        if (!/^20\d\d$/.test(f.jahr)) return 'Bitte das Jahr mit vier Ziffern angeben.';
        const einzeln = Object.fromEntries(ws.map((w) => [w.id, f['w-' + w.id] || 0]).filter((x) => x[1])), summe = Math.round(Object.values(einzeln).reduce((n, x) => n + x, 0) * 100) / 100;
        if (summe !== f.gesamt) return 'Die Wohnungen ergeben zusammen ' + euro(summe) + ' statt ' + euro(f.gesamt) + '. Bitte prüfen.';
        const datei = f.datei && await dateiInhalt(f.datei);
        aendern(() => { const alt = D.heizAbrechnung(S, hId, f.jahr); S.rechnungen = S.rechnungen.filter((r) => r !== alt); S.rechnungen.push(Object.assign({ id: alt ? alt.id : neueId('h'), haus: hId, heizkosten: f.jahr, art: D.HEIZUNG, text: 'Heizkostenabrechnung ' + f.jahr, einzeln: einzeln, betrag: summe, datum: heute(), bezahlt: true }, datei ? { datei: datei.name, inhalt: datei.inhalt } : alt && alt.inhalt ? { datei: alt.datei, inhalt: alt.inhalt } : {})); }, 'Übernommen. Jeder Eigentümer sieht seinen Betrag.', '#/kosten/' + hId + '/' + f.jahr);
      });
    },
    'schluessel-haus'(hId) {
      const h0 = hausVon(hId); if (!h0 || !darfVerwalten()) return;
      formular('Verteilung der Kosten, ' + hausName(h0), [{ n: 'info', typ: 'html', html: '<p class="leise">Was gilt, steht in der Teilungserklärung oder in Beschlüssen der Eigentümer.</p>' }].concat(HAUSARTEN.map((a, i) => ({ n: 'a' + i, typ: 'wahl', label: a, opt: Object.entries(D.SCHLUESSEL).filter((x) => x[0] !== 'heizung' || a === D.HEIZUNG), wert: D.standardSchluessel(S, hId, a) }))), 'Speichern', (f) => {
        aendern(() => { hausVon(hId).schluessel = Object.fromEntries(HAUSARTEN.map((a, i) => [a, f['a' + i]])); }, 'Verteilung gespeichert');
      });
    },
    /* Aus der Teilungserklärung. Die Summe muss aufgehen, sonst bleibt bei jeder Rechnung etwas unverteilt. */
    anteile(hId) {
      const h0 = hausVon(hId); if (!h0 || !darfVerwalten()) return;
      const ws = wohnungen(hId).concat(garagen(hId)), name = (w) => w.lage + ', ' + (finde(S.personen, w.vermieter) || { name: '' }).name;
      formular('Miteigentumsanteile, ' + hausName(h0), [{ n: 'nenner', typ: 'geld', label: 'Anteile im Haus zusammen', wert: nennerVon(hId), pflicht: true, hilfe: 'Steht in der Teilungserklärung, meist 1000 oder 10000' }].concat(ws.map((w) => ({ n: 'w-' + w.id, typ: 'geld', label: name(w), wert: w.mea == null ? '' : w.mea, hilfe: istGarage(w) ? 'Nur, wenn sie einen eigenen Anteil hat' : '' })), [{ n: 'trotzdem', typ: 'haken', label: 'Trotzdem speichern, der Rest folgt später', versteckt: true }]), 'Speichern', (f) => {
        const summe = Math.round(ws.reduce((n, w) => n + (f['w-' + w.id] || 0), 0) * 100) / 100;
        if (!f.nenner) return 'Bitte angeben, wie viele Anteile es zusammen sind.';
        if (summe !== f.nenner && !f.trotzdem) { blatt.querySelector('[data-feld=trotzdem]').hidden = false; return 'Zusammen sind es ' + zahl2(summe) + ' statt ' + zahl2(f.nenner) + '. Bitte prüfen.'; }
        aendern(() => { hausVon(hId).nenner = f.nenner; ws.forEach((w0) => { const w = finde(S.wohnungen, w0.id); if (w) w.mea = f['w-' + w0.id] || undefined; }); }, 'Anteile gespeichert');
      });
    },
    'rechnung-weg'(id) { const r = finde(S.rechnungen, id); if (!r || r.eigen !== ich.id) return; blatt.close(); aendern(() => { S.rechnungen = S.rechnungen.filter((x) => x !== r); }, 'Eintrag entfernt', null, ['rechnung-weg', { id: id }]); },
    bezahlt(id) { const r = finde(S.rechnungen, id); if (!r || !(r.eigen ? r.eigen === ich.id : darfVerwalten())) return; if (blatt.open) blatt.close();
      if (!(R.gemeinschaft(r) && hausVon(r.haus).weg)) { aendern(() => { r.bezahlt = true; r.bezahltAm = heute(); }, 'Als bezahlt vermerkt', null, ['bezahlt', { id: id }]); return; }
      /* Bei einer WEG entscheidet der Zahltag, in welche Jahresabrechnung die Rechnung gehört. */
      formular('Bezahlt', [{ n: 'am', typ: 'date', label: 'Bezahlt am, laut Kontoauszug', wert: heute(), pflicht: true }, { n: 'rl', typ: 'haken', label: 'Aus der Erhaltungsrücklage bezahlt' }], 'Eintragen', (f) => { const r1 = finde(S.rechnungen, id); if (!r1) return VERALTET; if (f.am > heute()) return 'Das Datum liegt in der Zukunft.'; aendern(() => { r1.bezahlt = true; r1.bezahltAm = f.am; if (f.rl) r1.ausRuecklage = true; }, 'Als bezahlt vermerkt'); });
    },
    gebuehr(hId) {
      const h = hausVon(hId); if (!h || !darfVerwalten()) return;
      formular('Gebühr und Freigabe für ' + hausName(h), [{ n: 'g', typ: 'geld', label: 'Gebühr je Wohnung und Monat in Euro', wert: h.gebuehr, pflicht: true }, GRENZFELD(R.grenze(S, hId))], 'Speichern', (f) => {
        aendern(() => { const x = hausVon(hId); x.gebuehr = f.g; x.grenze = f.grenze; }, 'Gespeichert');
      });
    }
  };

  document.addEventListener('click', (ev) => {
    if (ev.target === blatt) { blatt.close(); return; }
    const el = ev.target.closest('[data-a]');
    if (el && A[el.dataset.a] && !R.aktion(S, ich, el.dataset.a)) { hinweis('Das darf Ihre Rolle nicht. Bitte die Geschäftsführung fragen.'); return; }
    if (el && A[el.dataset.a]) A[el.dataset.a](el.dataset.id, el);
  });
  document.addEventListener('change', (ev) => {
    const titel = ev.target.dataset.filter;
    if (ev.target.dataset.wohnung) A['wohnung-waehlen'](ev.target.dataset.wohnung + '/' + ev.target.value);
    if (ev.target.id === 'andere' && ev.target.value) A.rein(ev.target.value);
    if (titel) { statusFilter[titel] = ev.target.value; zeichne(); app.querySelector('[data-filter="' + CSS.escape(titel) + '"]').focus({ preventScroll: true }); }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'dokumentsuche') { dokumentSuche = ev.target.value.trim(); const teile = location.hash.slice(2).split('/'); document.getElementById('ablage').innerHTML = ablageListe(ablageAuswahl(teile[1], teile[2])); return; }
    if (ev.target.id !== 'kontaktsuche') return;
    kontaktSuche = ev.target.value.trim(); document.getElementById('kontakte').innerHTML = kontakte(); vorschlaege(true);
  });
  document.addEventListener('keydown', (ev) => { if (ev.target.id === 'kontaktsuche') vorschlagTaste(ev); });
  document.addEventListener('focusin', (ev) => { if (ev.target.id === 'kontaktsuche') vorschlaege(true); });
  document.addEventListener('focusout', (ev) => { if (ev.target.id === 'kontaktsuche') vorschlaege(false); });
  /* Das Feld behält beim Antippen eines Vorschlags den Fokus, sonst wäre die Liste vor dem Klick weg. */
  document.addEventListener('mousedown', (ev) => { if (ev.target.closest('.vorschlaege')) ev.preventDefault(); });
  window.addEventListener('hashchange', () => { if (blatt.open) blatt.close(); zeichne(); });
  /* Was zur Versammlung gehört und welche Belege die prüfende Person braucht. */
  const versammlungsDokumente = (hId) => termine(hId).filter(istVersammlung).map(vollmachtZeile).concat(hausDokumente(hId).filter((d) => ['Tagesordnung', 'Teilungserklärung'].includes(d.art) || (d.art === 'Protokoll' && /versammlung/i.test(d.titel))).map((d) => dokumentZeile(d)));
  const KASTEN = { get S() { return S; }, get ich() { return ich; }, esc: esc, finde: finde, heute: heute, jetzt: jetzt, neueId: neueId, aendern: aendern, hinweis: hinweis, formular: formular, VERALTET: VERALTET, I: I, seite: seite, abschnitt: abschnitt, knopf: knopf, liste: liste, datum: datum, wann: wann, hausName: hausName, mieterVon: mieterVon, anrufen: anrufen, mailen: mailen, alsDatei: alsDatei, dateiweg: () => { const t = teilen; return { teilen: t, tu: (f) => { teilen = t; try { f(); } finally { teilen = false; } } }; }, dateiname: dateiname,
    versammlungen: (hId) => abschnitt('Nächste Versammlung', liste(termine(hId).filter(istVersammlung).map((t) => terminZeile(t)), 'Zurzeit keine geplant.'), R.verwalten(ich) ? plus('termin-neu', 'Termin', hId) : ''), versammlungsDokumente: versammlungsDokumente, belege: (hId, jahr) => dokumente((d) => d.haus === hId && d.art === 'Kontoauszug' && d.titel.includes(jahr)).map((d) => dokumentZeile(d)),
    zurueck: zurueck, rolleVon: rolleVon, betrag: betrag, oeffne: oeffne, blatt: blatt, MARKE: MARKE, TUER_BILD: TUER_BILD, rein: (id) => A.rein(id), stempel: stempel, werkzeuge: werkzeuge, dokumentZeile: (d) => dokumentZeile(d), feld: (f) => feld(f), firmaVon: (p) => firmaVon(p), nachweis: MUSTER, zeichne: () => zeichne(),
    einladen: MIT_SERVER ? (ps, text) => SERVER.einladen(ps.map((p) => p.id), text) : null };
  const WEG = window.ZuhauseWegSeiten(KASTEN), NEUHAUS = window.ZuhauseUebernahme(KASTEN), AUSHANG = window.ZuhauseAushang(KASTEN);
  [WEG.aktionen, NEUHAUS.aktionen, AUSHANG.aktionen].forEach((neu) => { Object.keys(neu).forEach((k) => { if (A[k]) throw new Error('Doppelte Aktion: ' + k); }); Object.assign(A, neu); });
  /* Mit Server: erst fragen, wer angemeldet ist, dann zeichnen. */
  const SERVER = MIT_SERVER ? window.ZuhauseServer({ esc: esc, hinweis: hinweis, TUER_BILD: TUER_BILD,
    setze: (daten, wer) => { S = daten || leereDaten(); ich = wer ? finde(S.personen, wer) : null; vorDemSenden = null; },
    wieVorher: () => { if (!vorDemSenden || !ich) return; S = vorDemSenden; ich = finde(S.personen, ich.id); vorDemSenden = null; zeichne(); },
    zeichne: (raus) => { if (raus) { if (blatt.open) blatt.close(); letzteSeite = null; if (location.hash !== '#/login') { location.hash = '#/login'; return; } } zeichne(); },
    hinein: () => { letzteSeite = null; const ziel = R.verwalten(ich) ? '#/dashboard' : '#/start'; if (location.hash !== ziel) location.hash = ziel; else zeichne(); },
    beschaeftigt: () => blatt.open || !!app.querySelector('main form') || (app.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName))
  }) : null;
  /* Ein offener Tab merkt selbst, dass es eine neue Fassung gibt, und lädt sich neu. Eingaben stehen im Speicher des Browsers,
     nur ein offenes Formular geht vor. Jede Fassung wird höchstens einmal versucht. */
  if (!MIT_SERVER) {
    const stempelVon = (d) => [...d.querySelectorAll('script[src], link[rel=stylesheet]')].map((e) => e.getAttribute('src') || e.getAttribute('href')).join(), meine = stempelVon(document);
    let zuletzt = Date.now();
    const neueFassung = async () => {
      if (document.hidden || blatt.open || Date.now() - zuletzt < 60000) return; zuletzt = Date.now();
      try {
        const r = await fetch(location.pathname, { cache: 'reload' }); if (!r.ok) return;
        const neu = stempelVon(new DOMParser().parseFromString(await r.text(), 'text/html'));
        if (!neu.includes('app.js') || neu === meine || blatt.open || sessionStorage.getItem('zuhause-fassung') === neu) return;
        sessionStorage.setItem('zuhause-fassung', neu); location.reload();
      } catch (e) { /* ohne Netz bleibt die Seite, wie sie ist */ }
    };
    document.addEventListener('visibilitychange', neueFassung); window.addEventListener('hashchange', neueFassung); window.addEventListener('pageshow', neueFassung);
  }
  if (MIT_SERVER) SERVER.anfang().catch((e) => hinweis(e.message, null, true)).then(zeichne); else zeichne();
})();
