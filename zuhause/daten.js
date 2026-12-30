/* Zuhause - Beispieldaten des Prototyps.
 *
 * ALLES HIER IST ERFUNDEN: Häuser, Personen, Beträge, Telefonnummern.
 * Dieses Repository ist öffentlich - hier kommen niemals echte Mieter-,
 * Vermieter- oder Zugangsdaten hinein.
 *
 * Die Daten sind relativ zum heutigen Tag, damit die Vorführung immer
 * aktuell wirkt. */
(function (G) {
  'use strict';
  const zwei = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate());
  const vonIso = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);
  function tag(n) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); }
  const zeit = (n, uhr) => tag(n) + 'T' + uhr;
  const vorMinuten = (n) => { const d = new Date(Date.now() - n * 60000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  /* Hausbesuche fallen nicht aufs Wochenende. */
  const werktag = (n, uhr) => { const w = new Date(tag(n) + 'T12:00').getDay(); return zeit(n + (w === 6 ? 2 : w === 0 ? 1 : 0), uhr); };

  /* Nächster Termin einer wiederkehrenden Aufgabe, immer nach `nach`.
   * rhythmus: { art: 'woche', tage: [1..7] } (1 = Montag) | { art: 'monat', alle: 1|3|6|12, seit: Datum } | null */
  function naechster(rhythmus, nach) {
    if (!rhythmus) return null;
    if (rhythmus.art === 'woche') {
      const d = vonIso(nach);
      for (let i = 0; i < 7; i++) { d.setDate(d.getDate() + 1); if (rhythmus.tage.includes(d.getDay() || 7)) return iso(d); }
      return null;
    }
    const s = vonIso(rhythmus.seit);
    for (let k = 1; k < 2400; k++) {
      const m = s.getMonth() + k * rhythmus.alle;
      const letzter = new Date(s.getFullYear(), m + 1, 0).getDate();
      const d = iso(new Date(s.getFullYear(), m, Math.min(s.getDate(), letzter), 12));
      if (d > nach) return d;
    }
    return null;
  }

  /* ---------- Leistungen: Was wird in diesem Haus wie oft gemacht? ----------
   * Je Haus einmal festgelegt (haus.leistungen = { treppe: 'w1', ... }), daraus
   * entstehen die To-dos. Werte: 'w1'..'w3' = mal pro Woche, 'd1'..'d7' = fester
   * Wochentag, '1'|'3'|'6'|'12' = alle so viele Monate, 'ja' = jeden Winter, '0' = nicht.
   * `termin`: Dafür kommt jemand ins Haus. Das To-do heißt „organisieren“ und ist
   * mit dem vereinbarten Termin erledigt, bis der nächste organisiert werden muss. */
  const WOCHE = { w1: [1], w2: [1, 4], w3: [1, 3, 5] };
  const LEISTUNGEN = [
    { k: 'treppe', name: 'Treppenhaus reinigen', hausmeister: true, opt: ['w1', 'w2', 'w3', '1', '0'], std: 'w1' },
    { k: 'dampf', name: 'Eingang dampfstrahlen', hausmeister: true, opt: ['1', '3', '6', '12', '0'], std: '3', foto: true },
    { k: 'muell', name: 'Mülltonnen zur Straße stellen', hausmeister: true, opt: ['d1', 'd2', 'd3', 'd4', 'd5', '0'], std: '0' },
    { k: 'streu', name: 'Streudienst', todo: 'Streudienst für den Winter beauftragen', opt: ['ja', '0'], std: 'ja' },
    { k: 'schorn', name: 'Schornsteinfeger', opt: ['12', '6', '0'], std: '12', termin: true },
    { k: 'ablesung', name: 'Ablesung der Heizkostenverteiler', opt: ['12', '0'], std: '12', termin: true },
    { k: 'rauch', name: 'Prüfung der Rauchmelder', opt: ['12', '0'], std: '12', termin: true }
  ];
  /* Wartungen: Was davon anfällt, hängt von der Ausstattung ab, deshalb hakt die Hausverwaltung an, was es im Haus gibt.
   * Die Abstände sind Richtwerte und änderbar; verbindlich sind Hersteller, Wartungsvertrag und Bescheide.
   * `innen`: Dafür muss jemand in die Wohnungen, dann ist es für die Mieter ein Termin. */
  [
    ['Garage', [['duplex', 'Wartung der Duplex-Parker', '12', 'Garagentechnik'], ['tor', 'Prüfung des Garagentors', '12', 'Garagentechnik'], ['tgluft', 'Wartung der Tiefgaragenlüftung und CO-Warnanlage', '12', 'Garagentechnik'], ['tgpruef', 'Prüfung der Tiefgarage durch Sachverständige', '36', 'Prüfstelle']]],
    ['Haustechnik', [['heizung', 'Wartung der Heizung', '12', 'Heizungsbauer'], ['aufzug', 'Prüfung des Aufzugs', '12', 'Prüfstelle'], ['aufzugw', 'Wartung des Aufzugs', '3', 'Aufzugsfirma'], ['hebe', 'Wartung von Hebeanlage und Rückstauklappe', '6', 'Sanitär'], ['filter', 'Wartung des Wasserfilters', '6', 'Sanitär'],
      ['legio', 'Legionellenprüfung', '36', 'Messdienst', true], ['zaehler', 'Tausch der Wasser- und Wärmezähler', '72', 'Messdienst', true], ['elektro', 'Prüfung der Elektrik in den Gemeinschaftsflächen', '48', 'Elektriker'], ['blitz', 'Prüfung des Blitzschutzes', '48', 'Elektriker']]],
    ['Brandschutz', [['schau', 'Feuerstättenschau', '42', 'Schornsteinfeger', true], ['loescher', 'Prüfung der Feuerlöscher', '24', 'Brandschutz'], ['rwa', 'Wartung von Rauchabzug und Brandschutztüren', '12', 'Brandschutz']]],
    ['Gebäude und außen', [['dach', 'Kontrolle von Dach und Dachrinnen', '12', 'Dachdecker'], ['spiel', 'Kontrolle des Spielplatzes', '12', 'Prüfstelle'], ['baum', 'Kontrolle der Bäume', '12', 'Gärtner']]]
  ].forEach((g) => g[1].forEach((x) => LEISTUNGEN.push({ k: x[0], name: x[1], wartung: g[0], opt: ['3', '6', '12', '24', '36', '42', '48', '72'], std: x[2], beruf: x[3], innen: !!x[4], termin: true })));
  const VORLAUF = 42; /* Tage, die zum Organisieren bleiben */
  const plusTage = (d, n) => { const x = vonIso(d); x.setDate(x.getDate() + n); return iso(x); };
  const plusMonate = (d, n) => naechster({ art: 'monat', alle: n, seit: d }, d);
  /* Wann muss der nächste Besuch organisiert werden, wenn der letzte am Tag `d` war? */
  const naechstesOrganisieren = (d, monate) => plusTage(plusMonate(d.slice(0, 10), monate), -VORLAUF);
  function leistungsTodo(l, wert, hausId, heute) {
    const t = { haus: hausId, leistung: l.k, text: l.todo || (l.termin ? l.name + ' organisieren' : l.name), foto: !!l.foto };
    if (l.hausmeister) t.fuer = 'hausmeister';
    if (WOCHE[wert] || wert[0] === 'd') {
      t.rhythmus = { art: 'woche', tage: WOCHE[wert] || [+wert[1]] };
      t.faellig = naechster(t.rhythmus, plusTage(heute, -1));
    } else if (wert === 'ja') {
      const monat = +heute.slice(5, 7), oktober = (+heute.slice(0, 4) - (monat < 4 ? 1 : 0)) + '-10-01';
      t.rhythmus = { art: 'monat', alle: 12, seit: oktober };
      t.faellig = monat < 4 || monat > 9 ? plusTage(heute, 3) : oktober;
    } else {
      t.faellig = plusTage(heute, 7);
      t.rhythmus = { art: 'monat', alle: +wert, seit: t.faellig };
    }
    return t;
  }
  /* Unveränderte Leistungen behalten ihr To-do samt Fälligkeit. Gleichnamige
   * To-dos von Hand werden übernommen statt verdoppelt. */
  /* `neu` nennt nur, was sich ändern soll. `zuletzt`: wann eine Wartung das letzte Mal war, falls bekannt. */
  function leistungenFestlegen(S, hausId, neu, heute, neueId, zuletzt) {
    const h = S.haeuser.find((x) => x.id === hausId), alt = h.leistungen || {}, war = Object.assign({}, h.zuletzt, zuletzt);
    neu = Object.assign({}, Object.fromEntries(LEISTUNGEN.map((l) => [l.k, '0'])), alt, neu);
    LEISTUNGEN.forEach((l) => {
      const wert = neu[l.k], t = wert === '0' ? null : leistungsTodo(l, wert, hausId, heute);
      const da = S.todos.find((x) => x.haus === hausId && (x.leistung === l.k || (!x.leistung && x.text === (l.todo || (l.termin ? l.name + ' organisieren' : l.name)))));
      if (da && t && alt[l.k] === wert && !(zuletzt || {})[l.k]) return;
      if (t && l.wartung) t.faellig = plusTage(heute, 14);
      if (t && l.termin) {
        const letzter = S.termine.filter((x) => x.haus === hausId && x.titel === l.name).map((x) => x.start).concat(war[l.k] || []).sort().pop();
        if (letzter) { t.faellig = naechstesOrganisieren(letzter, t.rhythmus.alle); if (t.faellig < heute) t.faellig = heute; }
      }
      S.todos = S.todos.filter((x) => x !== da);
      if (t) S.todos.push(Object.assign({ id: da ? da.id : neueId('t'), info: da ? da.info : undefined }, t));
    });
    h.leistungen = neu; h.zuletzt = war;
  }
  /* Kurz erklärt, für jeden Eintrag zu diesem Thema: Muster, was passiert, was vor dem Abhaken feststehen sollte. */
  const ERKLAERT = [
    [/treppenhaus.*(reinig|geputzt)/i, 'Treppen, Flure, Geländer und der Eingangsbereich werden gekehrt und feucht gewischt.', 'Sind alle Stockwerke und der Eingang gemacht?'],
    [/dampfstrahl/i, 'Der Boden vor und im Eingang wird mit heißem Dampf gereinigt, damit festsitzender Schmutz weggeht.', 'Ist der Boden trocken und das Foto gemacht?'],
    [/mülltonnen/i, 'Die Tonnen werden zur Abholung an die Straße gestellt und danach zurückgebracht.', 'Stehen alle Tonnen draußen, die heute abgeholt werden?'],
    [/gestreut|streuen/i, 'Der Gehweg vor dem Haus und der Zugang zur Tür werden bei Glätte gestreut.', 'Sind Gehweg und Zugang sicher begehbar?'],
    [/streudienst|winterdienst/i, 'Eine Firma oder der Hausmeister wird für den Winter fest beauftragt, bei Schnee und Glätte zu räumen und zu streuen.', 'Liegt die Zusage der Firma vor?'],
    [/schornsteinfeger/i, 'Der Schornsteinfeger prüft Abgaswege und Thermen und reinigt sie, wenn nötig. Dafür muss er in die Wohnungen mit Therme.', 'War er in allen Wohnungen mit Therme und liegt die Bescheinigung vor?'],
    [/wasserzähler/i, 'Der Messdienst liest in jeder Wohnung den Stand der Wasserzähler ab. Die Werte braucht die Jahresabrechnung.', 'War der Messdienst in allen Wohnungen und liegen alle Zählerstände vor?'],
    [/heizkosten/i, 'Der Messdienst liest an jedem Heizkörper den Verbrauch ab. Die Werte braucht die Heizkostenabrechnung.', 'War der Messdienst in allen Wohnungen und liegen alle Werte vor?'],
    [/rauchmelder/i, 'Jeder Rauchmelder wird angesehen und mit einem Probealarm getestet. Leere Batterien oder defekte Geräte werden ersetzt.', 'Wurden die Melder in allen Wohnungen geprüft und liegt das Protokoll vor?'],
    [/duplex/i, 'Eine Fachfirma prüft Hydraulik, Plattformen und Sicherungen der Duplex-Parker, schmiert die Teile und macht eine Probefahrt.', 'Liegt das Wartungsprotokoll vor und sind Mängel notiert?'],
    [/garagentor/i, 'Geprüft wird, ob das Tor bei einem Hindernis stoppt und ob Antrieb, Federn und Notentriegelung funktionieren.', 'Liegt das Prüfprotokoll vor?'],
    [/tiefgaragenlüftung/i, 'Lüfter und CO-Sensoren werden gereinigt und getestet, damit sich keine Abgase in der Tiefgarage sammeln.', 'Liegt das Wartungsprotokoll vor?'],
    [/tiefgarage durch/i, 'Ein Sachverständiger prüft die Technik der Tiefgarage, zum Beispiel Lüftung und Brandschutz.', 'Liegt der Prüfbericht vor und sind Mängel notiert?'],
    [/wartung der heizung/i, 'Der Heizungsbauer reinigt den Kessel, prüft Druck und Abgaswerte und tauscht verschlissene Teile.', 'Liegt das Wartungsprotokoll vor?'],
    [/prüfung des aufzugs/i, 'Eine Prüfstelle kontrolliert, ob der Aufzug sicher fährt, bremst und der Notruf funktioniert.', 'Liegt der Prüfbericht vor und hängt die neue Plakette?'],
    [/wartung des aufzugs/i, 'Die Aufzugsfirma schmiert und stellt den Aufzug ein und testet den Notruf.', 'Ist der Aufzug wieder in Betrieb und liegt der Nachweis vor?'],
    [/hebeanlage/i, 'Pumpe und Rückstauklappe werden gereinigt und getestet, damit bei Starkregen kein Abwasser in den Keller drückt.', 'Liegt das Wartungsprotokoll vor?'],
    [/wasserfilter|enthärt/i, 'Der Filter der Trinkwasserleitung wird gespült oder gewechselt.', 'Ist das Datum am Filter eingetragen?'],
    [/legionellen/i, 'Ein Labor nimmt Proben des warmen Wassers, auch in einzelnen Wohnungen, und untersucht sie auf Legionellen.', 'Liegt der Laborbericht vor?'],
    [/tausch der wasser/i, 'Die Zähler werden vor Ablauf der Eichfrist gegen neue getauscht. Alte und neue Zählerstände werden notiert.', 'Sind alle Wohnungen erledigt und die Zählerstände notiert?'],
    [/elektrik/i, 'Ein Elektriker prüft Leitungen, Sicherungen und Beleuchtung in Treppenhaus, Keller und Außenbereich.', 'Liegt das Prüfprotokoll vor?'],
    [/blitzschutz/i, 'Ableitungen und Erdung des Blitzschutzes werden angesehen und durchgemessen.', 'Liegt das Prüfprotokoll vor?'],
    [/feuerstättenschau/i, 'Der bevollmächtigte Schornsteinfeger sieht sich alle Feuerstätten und Abgaswege im Haus an.', 'Liegt der Feuerstättenbescheid vor?'],
    [/feuerlöscher/i, 'Jeder Feuerlöscher wird auf Druck und Zustand geprüft und bekommt eine neue Plakette.', 'Haben alle Feuerlöscher eine neue Plakette?'],
    [/rauchabzug|brandschutztür/i, 'Rauchabzug und Brandschutztüren werden ausgelöst und getestet: Öffnen und schließen sie von selbst?', 'Liegt das Wartungsprotokoll vor?'],
    [/dachrinne reinig|dachrinne gereinigt/i, 'Laub und Schmutz werden aus Rinnen und Fallrohren entfernt, damit das Regenwasser abläuft.', 'Sind alle Rinnen und Fallrohre frei?'],
    [/kontrolle von dach/i, 'Der Dachdecker sucht nach losen oder kaputten Ziegeln und undichten Stellen und reinigt die Dachrinnen.', 'Liegen Fotos oder ein kurzer Bericht vor?'],
    [/spielplatz/i, 'Geräte und Boden des Spielplatzes werden auf Schäden und lose Teile geprüft.', 'Liegt der Prüfbericht vor?'],
    [/kontrolle der bäume/i, 'Die Bäume werden auf morsche Äste und festen Stand angesehen.', 'Liegt das Ergebnis schriftlich vor?'],
    [/besichtigung/i, 'Jemand möchte die Wohnung mieten und sieht sie sich an. Die Hausverwaltung ist dabei.', ''],
    [/eigentümerversammlung/i, 'Die Eigentümer besprechen, was im Haus ansteht, und stimmen darüber ab.', ''],
    [/bewegungsmelder/i, 'Das Licht geht künftig von selbst an, wenn jemand kommt, und danach wieder aus.', 'Schaltet das Licht zuverlässig an und aus?']
  ];
  /* Ein vereinbarter Termin erledigt das Organisieren bis zum nächsten Mal. */
  function terminVereinbart(S, termin) {
    const l = LEISTUNGEN.find((x) => x.termin && x.name === termin.titel), t = l && S.todos.find((x) => x.haus === termin.haus && x.leistung === l.k);
    if (t) { t.faellig = naechstesOrganisieren(termin.start, t.rhythmus.alle); delete t.zeitraum; }
    S.termine.push(termin);
  }
  /* Fällt der Termin aus, muss wieder organisiert werden. */
  function terminAbsagen(S, id, heute) {
    const termin = S.termine.find((x) => x.id === id), l = termin && LEISTUNGEN.find((x) => x.termin && x.name === termin.titel);
    S.termine = S.termine.filter((x) => x !== termin);
    const t = l && termin.start.slice(0, 10) >= heute && S.todos.find((x) => x.haus === termin.haus && x.leistung === l.k);
    if (t) t.faellig = heute;
  }

  /* Nur ein Platzhalter für die Vorführung, keine Vorlage für einen echten Vertrag. */
  const vertrag = (gebuehr) => [['Laufzeit', '3 Jahre, danach jährlich kündbar'], ['Vergütung', gebuehr + ' je Wohnung und Monat'], ['Aufgaben', 'Meldungen, Handwerker, Hausreinigung, Winterdienst, Termine und Abrechnung'],
    ['Freigabe', 'Bis 250 € beauftragt die Verwaltung selbst, darüber gibt der Vermieter frei'], ['Freigabeweg', 'Über die App oder in Textform, zum Beispiel per E-Mail'], ['Notfälle', 'Die Verwaltung darf sofort beauftragen und informiert danach']];

  /* Weitere Rechnungen für die Vorführung: [Haus, Wohnung, Meldung, Firma, Leistung, Positionen netto, vor wie vielen Tagen oder Datum, bezahlt, ohne Umsatzsteuer, Art, vom Vermieter selbst eingetragen] */
  const RECHNUNGEN = [
    ['l', null, null, 'Elektro Lang', 'Klingelanlage repariert', [['Klingelplatte ersetzt', 145], ['Arbeitszeit, 2 Stunden', 124], ['Anfahrt', 35]], 12, false],
    ['l', null, null, 'Schlosserei Adler', 'Türschließer eingestellt', [['Türschließer geprüft und eingestellt', 78], ['Anfahrt', 35]], 41, true],
    ['l', null, null, 'Stadtwerke', 'Strom für Treppenhaus und Keller', [['Grundpreis für 3 Monate', 36], ['Verbrauch, 520 kWh', 156]], 62, true],
    ['l', null, null, 'Gebäudeversicherung', 'Jahresbeitrag', [['Wohngebäudeversicherung für 12 Monate', 1480]], 78, true, true],
    ['l', null, null, 'Gärtnerei Linde', 'Pflege der Grünanlage', [['Rasen gemäht, 4 Termine', 220], ['Hecke geschnitten', 160], ['Grünschnitt entsorgt', 45]], 128, true],
    ['l', null, null, 'Sanitär Moser', 'Wasserfilter gewechselt', [['Filter mit Material', 92], ['Arbeitszeit, 1 Stunde', 68], ['Anfahrt', 35]], 156, true],
    ['a', null, null, 'Gärtnerei Linde', 'Hecke geschnitten', [['Hecke geschnitten', 185], ['Grünschnitt entsorgt', 40]], 48, true],
    ['a', null, null, 'Stadtwerke', 'Strom für Treppenhaus und Garage', [['Grundpreis für 3 Monate', 36], ['Verbrauch, 410 kWh', 123]], 61, true],
    ['a', null, null, 'Dachdeckerei Sommer', 'Ziegel nach Sturm ersetzt', [['12 Ziegel mit Material', 186], ['Arbeitszeit, 3 Stunden', 204], ['Hubsteiger', 150]], 92, true],
    ['a', null, null, 'Elektro Lang', 'Kellerlicht erneuert', [['6 Leuchten mit Material', 246], ['Arbeitszeit, 3 Stunden', 186]], 140, true],
    ['k', null, null, 'Schreinerei Vogt', 'Fahrradraum, neue Regale', [['Regale mit Material', 260], ['Arbeitszeit, 4 Stunden', 232]], 29, false],
    ['k', null, null, 'Stadtwerke', 'Strom für Treppenhaus', [['Grundpreis für 3 Monate', 36], ['Verbrauch, 340 kWh', 102]], 60, true],
    ['k', null, null, 'Sanitär Moser', 'Verstopftes Rohr im Keller gereinigt', [['Rohr gereinigt', 210], ['Untersuchung mit Kamera', 120], ['Anfahrt', 35]], 97, true],
    ['k', null, null, 'Dachdeckerei Sommer', 'Dachrinne gereinigt', [['Rinnen und Fallrohre gereinigt', 240], ['Anfahrt', 45]], 150, true],
    ['l', 'l3', null, 'Elektro Lang', 'Steckdose im Bad erneuert', [['Steckdose mit Material', 48], ['Arbeitszeit, 1 Stunde', 62], ['Anfahrt', 35]], 70, true],
    ['l', 'l6', null, 'Heizungsbau Klein', 'Wartung der Therme', [['Wartung mit Messung', 99]], 196, true],
    ['a', 'a2', null, 'Küchenstudio Brand', 'Backofen ersetzt', [['Backofen', 489], ['Einbau', 85]], 225, true, false, 'Einrichtung'],
    ['l', 'l3', null, 'Stadtkasse', 'Grundsteuer für ein Quartal', [['Grundsteuer', 82]], 44, true, true, 'Steuern, Gebühren', 'seidl'],
    ['a', 'a2', null, 'Stadtkasse', 'Grundsteuer für ein Quartal', [['Grundsteuer', 74]], 44, true, true, 'Steuern, Gebühren', 'seidl'],
    ['l', 'l6', null, 'Beispielversicherung', 'Haftpflicht für Vermieter', [['Jahresbeitrag', 96]], 110, true, true, 'Versicherung', 'seidl'],
    ['a', 'a2', null, 'Finanzamt', 'Grunderwerbsteuer', [['Grunderwerbsteuer', 7350]], '2019-11-18', true, true, 'Kauf der Immobilie', 'seidl'],
    ['a', 'a2', null, 'Notariat', 'Kaufvertrag und Grundbuch', [['Beurkundung und Grundbuch', 1680]], '2019-09-30', true, false, 'Kauf der Immobilie', 'seidl'],
    ['l', null, null, 'Stadtwerke', 'Gas für die Heizung, 1. Halbjahr', [['Grundpreis für 6 Monate', 90], ['Gas, 20.500 kWh', 2050]], 'VJ-07-08', true],
    ['l', null, null, 'Stadtwerke', 'Gas für die Heizung, 2. Halbjahr', [['Grundpreis für 6 Monate', 90], ['Gas, 18.900 kWh', 1890]], 'VJ-12-20', true],
    ['l', null, null, 'Messdienst Kern', 'Heizkosten erfasst und abgerechnet', [['Ablesung und Abrechnung, 8 Wohnungen', 260]], 'VJ-12-10', true],
    ['l', null, null, 'Stadtwerke', 'Gas für die Heizung, 1. Halbjahr', [['Grundpreis für 6 Monate', 90], ['Gas, 21.400 kWh', 2140]], 172, true],
    /* Ein vollständiges Vorjahr für die Jahresabrechnung der WEG */
    ['l', null, null, 'Gebäudeversicherung', 'Jahresbeitrag', [['Wohngebäudeversicherung für 12 Monate', 1420]], 'VJ-01-14', true, true],
    ['l', null, null, 'Sauber & Co', 'Hausreinigung, 1. Halbjahr', [['Treppenhaus, 26 Wochen', 1170]], 'VJ-06-30', true],
    ['l', null, null, 'Sauber & Co', 'Hausreinigung, 2. Halbjahr', [['Treppenhaus, 26 Wochen', 1170]], 'VJ-12-15', true],
    ['l', null, null, 'Stadtwerke', 'Strom für Treppenhaus und Keller', [['Grundpreis für 12 Monate', 144], ['Verbrauch, 2.050 kWh', 615]], 'VJ-11-18', true],
    ['l', null, null, 'Gärtnerei Linde', 'Pflege der Grünanlage', [['Rasen und Hecke, ganze Saison', 780]], 'VJ-10-22', true],
    ['l', null, null, 'Winterdienst Nord', 'Winterdienst, Pauschale', [['Räumen und Streuen, eine Saison', 640]], 'VJ-03-20', true],
    ['l', null, null, 'A&C Hausverwaltung', 'Verwaltergebühr für das Jahr', [['8 Wohnungen, 12 Monate zu 28 €', 2688]], 'VJ-12-02', true],
    ['l', null, null, 'Schlosserei Adler', 'Haustür, neues Schloss', [['Schließzylinder mit Material', 186], ['Arbeitszeit, 2 Stunden', 136], ['Anfahrt', 35]], 'VJ-05-08', true],
    ['l', null, null, 'Sanitär Moser', 'Pumpe im Heizungskeller ersetzt', [['Pumpe mit Material', 420], ['Arbeitszeit, 3 Stunden', 204], ['Anfahrt', 35]], 'VJ-09-16', true, false, 'Reparatur'],
    ['l', null, null, 'Stadtkasse', 'Müllabfuhr und Straßenreinigung', [['Gebühren für 12 Monate', 1846.4]], 'VJ-02-12', true, true, 'Steuern, Gebühren'],
    ['l', null, null, 'Dachdeckerei Sommer', 'Flachdach über dem Eingang erneuert', [['Material', 1480], ['Arbeitszeit, 18 Stunden', 1224], ['Gerüst', 390]], 'VJ-08-04', true, false, 'Reparatur', null, { ausRuecklage: true }]
  ];
  const rund = (n) => Math.round(n * 100) / 100;
  /* Aufstellung einer Beispielrechnung: Positionen und Netto, dazu 19 % Umsatzsteuer, wenn sie anfällt. */
  function aufstellung(r) {
    const netto = r.frei ? r.betrag : rund(r.betrag / 1.19), i = r.text.indexOf(', ');
    return { firma: i < 0 ? r.text : r.text.slice(0, i), leistung: i < 0 ? '' : r.text.slice(i + 2), nr: 'RE-' + r.datum.slice(0, 4) + '-' + String(100 + +r.id.replace(/\D/g, '')), positionen: r.positionen || [[i < 0 ? r.text : r.text.slice(i + 2).replace(/^./, (c) => c.toUpperCase()), netto]], netto: netto, steuer: rund(r.betrag - netto) };
  }
  /* Wem gehörte die Einheit an diesem Tag? Es zählt die Umschreibung im Grundbuch. `vorher` nennt frühere Eigentümer mit ihrem letzten Tag. */
  const eigentuemerAm = (w, tag1) => ((w.vorher || []).slice().sort((a, b) => (a.bis < b.bis ? -1 : 1)).find((x) => x.bis >= tag1) || w).vermieter;
  /* Kostenarten und wie sie auf die Wohnungen verteilt werden. Je Haus und je Rechnung lässt sich der Schlüssel ändern. */
  const HEIZUNG = 'Heizung und Wasser';
  const ARTEN = ['Reparatur', 'Wartung', HEIZUNG, 'Hausreinigung', 'Garten und Winterdienst', 'Strom', 'Versicherung', 'Verwaltung', 'Steuern, Gebühren', 'Einrichtung', 'Kauf der Immobilie', 'Sonstiges'];
  const artVon = (r) => r.art || (/heizkosten|fernwärme|heizöl|\bgas\b/i.test(r.text) ? HEIZUNG : /wartung|prüf|ablesung|filter/i.test(r.text) ? 'Wartung' : /versicherung/i.test(r.text) ? 'Versicherung' : /\bstrom\b/i.test(r.text) ? 'Strom' : /hausreinigung|reinigungsmittel/i.test(r.text) ? 'Hausreinigung' : /grünanlage|gartenpflege|hecke|winterdienst/i.test(r.text) ? 'Garten und Winterdienst' : /verwaltergebühr|hausverwaltung/i.test(r.text) ? 'Verwaltung' : 'Reparatur');
  const SCHLUESSEL = { mea: 'Miteigentumsanteil', flaeche: 'Wohnfläche', einheit: 'Gleich je Wohnung', heizung: 'Heizkostenabrechnung' };
  const standardSchluessel = (S, hausId, art) => ((S.haeuser.find((h) => h.id === hausId) || {}).schluessel || {})[art] || (art === HEIZUNG ? 'heizung' : art === 'Verwaltung' ? 'einheit' : 'mea');
  const schluesselVon = (S, r) => r.schluessel || standardSchluessel(S, r.haus, artVon(r));
  /* Was ein Vermieter meist auf den Mieter umlegen kann (§ 2 BetrKV: laufende Kosten). Eine Annahme als Vorschlag: Es gilt der
   * Mietvertrag, deshalb lässt es sich je Kostenart ändern. Kaufnebenkosten und Rechtsschutz sind nie Betriebskosten. */
  const UMLEGBAR = ['Wartung', HEIZUNG, 'Hausreinigung', 'Garten und Winterdienst', 'Strom', 'Versicherung', 'Steuern, Gebühren'];
  const NIE_UMLEGBAR = /grunderwerb|notar|makler|grundbuch|rechtsschutz|einkommensteuer|steuerberat/i;
  const artUmlegbar = (person, art) => { const u = (person.umlage || {})[art]; return u === undefined ? UMLEGBAR.includes(art) : u; };
  const umlegbar = (person, r) => !NIE_UMLEGBAR.test(r.text) && artUmlegbar(person, artVon(r));
  /* § 35a EStG: welche Kostenarten Arbeit im Haushalt enthalten. Müllabfuhr, Strom, Versicherung, Verwaltung und Ablesung gehören nicht dazu.
   * Ein Vorschlag, je Rechnung änderbar (r.p35). `lohn` sind die Arbeitskosten mit Fahrt laut Rechnung, einschließlich Umsatzsteuer. */
  const ART35 = { Hausreinigung: 'dienst', 'Garten und Winterdienst': 'dienst', Reparatur: 'handwerk', Wartung: 'handwerk' };
  const kat35 = (r) => (r.p35 !== undefined ? r.p35 : ART35[artVon(r)] || '');
  const jahrVon = (r) => r.heizkosten || r.datum.slice(0, 4);
  const heizAbrechnung = (S, hausId, jahr) => S.rechnungen.find((r) => r.haus === hausId && r.heizkosten === String(jahr));
  /* Eine Rechnung für das ganze Haus auf die Wohnungen verteilt, auf den Cent genau: Was beim Runden übrig bleibt, bekommt,
   * wer am meisten abgerundet wurde. Fehlen Miteigentumsanteile, bleibt der Rest unverteilt.
   * Heizkosten: Was der Messdienst je Wohnung berechnet hat, gilt genau so. Die einzelnen Rechnungen des Jahres stecken
   * darin und zählen dann nicht noch einmal (`enthalten`). Bis die Abrechnung da ist, wird vorläufig nach Wohnfläche verteilt. */
  function jeWohnung(S, r) {
    const wem = (w) => eigentuemerAm(w, r.heizkosten ? r.heizkosten + '-12-31' : r.datum);
    const h = S.haeuser.find((x) => x.id === r.haus), ws = S.wohnungen.filter((w) => w.haus === r.haus), wohnen = ws.filter((w) => w.art !== 'garage');
    if (r.heizkosten) return { schluessel: 'heizung', summe: r.betrag, zeilen: wohnen.filter((w) => r.einzeln[w.id]).map((w) => ({ wohnung: w.id, vermieter: wem(w), teil: r.einzeln[w.id], betrag: r.einzeln[w.id] })) };
    if (r.ausRuecklage) return { schluessel: 'mea', enthalten: true, ausRuecklage: true, summe: 0, zeilen: [] }; /* belastet niemanden noch einmal */
    let k = schluesselVon(S, r), vorlaeufig = false;
    if (k === 'heizung') { if (heizAbrechnung(S, r.haus, jahrVon(r))) return { schluessel: k, enthalten: true, summe: 0, zeilen: [] }; vorlaeufig = true; }
    const teil = k === 'mea' ? (w) => w.mea || 0 : k === 'einheit' ? (w) => (w.art === 'garage' ? 0 : 1) : (w) => (w.art === 'garage' ? 0 : w.qm || 0);
    const da = ws.filter(teil), alle = rund(da.reduce((n, w) => n + teil(w), 0)), summe = k === 'mea' ? h.nenner || 1000 : alle, cent = Math.round(r.betrag * 100);
    const z = da.map((w) => { const genau = cent * teil(w) / summe, ganz = Math.floor(genau + 1e-9); return { wohnung: w.id, vermieter: wem(w), teil: teil(w), cent: ganz, rest: genau - ganz }; });
    if (alle === summe) { let uebrig = cent - z.reduce((n, x) => n + x.cent, 0); z.slice().sort((a, b) => b.rest - a.rest).forEach((x) => { if (uebrig > 0) { x.cent += 1; uebrig -= 1; } }); } else z.forEach((x) => { x.cent = Math.round(x.cent + x.rest); });
    return { schluessel: k, vorlaeufig: vorlaeufig, summe: summe, zeilen: z.map((x) => ({ wohnung: x.wohnung, vermieter: x.vermieter, teil: x.teil, betrag: x.cent / 100 })) };
  }
  /* Dasselbe je Eigentümer zusammengezählt. */
  function verteilung(S, r) {
    const v = jeWohnung(S, r), je = {};
    v.zeilen.forEach((z) => { const x = je[z.vermieter] = je[z.vermieter] || { vermieter: z.vermieter, teil: 0, betrag: 0, wohnungen: 0 }; x.teil = rund(x.teil + z.teil); x.betrag = rund(x.betrag + z.betrag); x.wohnungen += 1; });
    return Object.assign({}, v, { zeilen: Object.values(je).sort((a, b) => b.betrag - a.betrag) });
  }
  const zahlbarBis = (r) => plusTage(r.datum, 14);

  function beispieldaten() {
    const S = rohdaten(), nr = ((n) => (x) => x + 'w' + (n += 1))(0);
    S.rechnungen.forEach((r) => { r.beispiel = true; });
    RECHNUNGEN.forEach((x, n) => { const datum = typeof x[6] === 'string' ? x[6].replace('VJ', new Date().getFullYear() - 1) : tag(-x[6]);
      /* Das Vorjahr von Lindenhof 4 steht vollständig unten. Anfang des Jahres sollen die laufenden Rechnungen dort nicht doppelt zählen. */
      if (x[0] === 'l' && !x[1] && typeof x[6] !== 'string' && datum.slice(0, 4) < tag(0).slice(0, 4)) return;
      S.rechnungen.push({ id: 'r' + (20 + n), haus: x[0], wohnung: x[1] || undefined, art: x[9], eigen: x[10] || undefined, text: x[3] + ', ' + x[4], positionen: x[5], betrag: rund(x[5].reduce((a, p) => a + p[1], 0) * (x[8] ? 1 : 1.19)), frei: x[8], datum: datum, bezahlt: x[7], bezahltAm: x[7] ? plusTage(datum, 9) : undefined, beispiel: true }); if (x[11]) Object.assign(S.rechnungen[S.rechnungen.length - 1], x[11]); });
    /* Arbeitskosten für § 35a, so wie sie auf den Beispielrechnungen stehen: Arbeit und Anfahrt, ohne Material und Gebühren. */
    const ARBEIT = /arbeitszeit|anfahrt|treppenhaus|rasen|hecke geschnitten|räumen und streuen|wartung mit|eingestellt|rohr gereinigt|rinnen und/i;
    S.rechnungen.forEach((r) => { if (r.eigen || !ART35[artVon(r)]) return; if (r.positionen) r.lohn = rund(r.positionen.filter((p) => ARBEIT.test(p[0])).reduce((n, p) => n + p[1], 0) * (r.frei ? 1 : 1.19)); else if (r.haus === 'l') r.lohn = /reinigungsmittel/i.test(r.text) ? 0 : rund(r.betrag * .7); });
    /* Heizkostenabrechnung des Vorjahres vom Messdienst: zusammen genau die drei Rechnungen dieses Jahres */
    { const vj = String(new Date().getFullYear() - 1), im = tag(-1) < (+vj + 1) + '-02-20' ? tag(-1) : (+vj + 1) + '-02-20', je = [602.1, 748.3, 571.45, 705.2, 588.9, 812.65, 498.35, 685.25];
      S.rechnungen.push({ id: 'h1', haus: 'l', heizkosten: vj, art: HEIZUNG, text: 'Heizkostenabrechnung ' + vj, einzeln: Object.fromEntries(je.map((b, i) => ['l' + (i + 1), b])), betrag: rund(je.reduce((a, b) => a + b, 0)), datum: im, bezahlt: true, beispiel: true }); }
    leistungenFestlegen(S, 'a', { duplex: '12', tor: '12', dach: '12' }, tag(0), nr, { tor: tag(-240), dach: tag(-100) });
    leistungenFestlegen(S, 'l', { heizung: '12', loescher: '24', rwa: '12' }, tag(0), nr, { loescher: tag(-300), rwa: tag(-150) });
    return S;
  }
  function rohdaten() {
    const jahr = new Date().getFullYear();
    const vj = jahr - 1;
    const heuteTag = new Date().getDay() || 7;
    const andererTag = ((heuteTag + 2) % 7) + 1;
    const lage = ['EG links', 'EG rechts', '1. OG links', '1. OG rechts', '2. OG links', '2. OG rechts', '3. OG links', '3. OG rechts'];
    const wohnungen = [];
    /* mea: Miteigentumsanteil laut Teilungserklärung, je Haus zusammen 1000 */
    const haus = (id, qm, v, mea) => qm.forEach((q, i) => wohnungen.push({ id: id + (i + 1), haus: id, lage: lage[i], qm: q, vermieter: v[i], mea: mea[i] }));
    haus('l', [62, 74, 62, 74, 62, 74, 58, 70], ['falk', 'falk', 'seidl', 'falk', 'falk', 'seidl', 'falk', 'falk'], [115, 138, 116, 138, 115, 138, 109, 131]);
    haus('a', [48, 66, 48, 66, 48, 66], ['falk', 'seidl', 'falk', 'falk', 'falk', 'falk'], [140, 193, 140, 194, 140, 193]);
    haus('k', [55, 68, 55, 68, 55, 68], ['falk', 'falk', 'falk', 'falk', 'falk', 'falk'], [149, 184, 149, 184, 149, 185]);

    const personen = [
      { id: 'huber', name: 'Josef Huber', rolle: 'hausmeister', beruf: 'Hausmeister', art: 'angestellt', mail: 'huber@example.org', tel: '089 99998 140' },
      { id: 'adler', name: 'Thomas Adler', firma: 'Schlosserei Adler', rolle: 'handwerker', beruf: 'Schlosser', art: 'sub', haeuser: ['l', 'k'], mail: 'adler@example.org', tel: '089 99998 150' },
      { id: 'weiss', name: 'Peter Weiß', firma: 'Kaminkehrerei Weiß', rolle: 'handwerker', beruf: 'Schornsteinfeger', art: 'sub', haeuser: ['l', 'a', 'k'], mail: 'weiss@example.org', tel: '089 99998 170' },
      { id: 'klein', name: 'Sabine Klein', firma: 'Heizungsbau Klein', rolle: 'handwerker', beruf: 'Heizungsbauer', art: 'sub', haeuser: ['a'], mail: 'klein@example.org', tel: '089 99998 160' },
      { id: 'vogt', name: 'Karin Vogt', firma: 'Schreinerei Vogt', rolle: 'handwerker', beruf: 'Schreiner', art: 'sub', haeuser: ['l'], ohneApp: true, mail: 'vogt@example.org', tel: '089 99998 180' },
      { id: 'moser', name: 'Paul Moser', firma: 'Sanitär Moser', rolle: 'handwerker', beruf: 'Sanitär', art: 'sub', haeuser: ['l', 'a', 'k'], mail: 'moser@example.org', tel: '089 99998 185' },
      { id: 'lang', name: 'Eva Lang', firma: 'Elektro Lang', rolle: 'handwerker', beruf: 'Elektriker', art: 'sub', haeuser: ['l', 'a', 'k'], mail: 'lang@example.org', tel: '089 99998 190' },
      { id: 'brandl', name: 'Max Brandl', firma: 'Kaminkehrerei Brandl', rolle: 'handwerker', beruf: 'Schornsteinfeger', art: 'sub', haeuser: [], mail: 'brandl@example.org', tel: '089 99998 172' },
      { id: 'kern', name: 'Nina Kern', firma: 'Messdienst Kern', rolle: 'handwerker', beruf: 'Messdienst', art: 'sub', haeuser: ['l', 'a'], mail: 'kern@example.org', tel: '089 99998 194' },
      { id: 'berg', name: 'Anke Berg', firma: 'Parktechnik Berg', rolle: 'handwerker', beruf: 'Garagentechnik', art: 'sub', haeuser: ['a'], ohneApp: true, mail: 'berg@example.org', tel: '089 99998 198' },
      { id: 'sommer', name: 'Jan Sommer', firma: 'Dachdeckerei Sommer', rolle: 'handwerker', beruf: 'Dachdecker', art: 'sub', haeuser: ['a'], ohneApp: true, mail: 'sommer@example.org', tel: '089 99998 196' },
      { id: 'brandt', name: 'Lena Brandt', rolle: 'verwaltung', mail: 'verwaltung@example.org', tel: '089 99998 100', firma: 'A&C Hausverwaltung', anschrift: 'Beispielweg 10, 80000 München' },
      { id: 'albers', name: 'Nina Albers', rolle: 'verwaltung', aufgabe: 'sachbearbeitung', mail: 'albers@example.org', tel: '089 99998 102', firma: 'A&C Hausverwaltung', anschrift: 'Beispielweg 10, 80000 München' },
      { id: 'richter', name: 'Jonas Richter', rolle: 'verwaltung', mail: 'richter@example.org', tel: '089 99998 101', firma: 'A&C Hausverwaltung', anschrift: 'Beispielweg 10, 80000 München' },
      { id: 'seidl', name: 'Martin Seidl', rolle: 'vermieter', mail: 'martin.seidl@example.org', tel: '040 66969 112', anschrift: 'Musterallee 7, 20000 Hamburg' },
      { id: 'falk', name: 'Ingrid Falk', rolle: 'vermieter', mail: 'ingrid.falk@example.org', tel: '089 99998 119', anschrift: 'Musterstraße 21, 80000 München' }
    ];
    const mieter = (id, name, wohnung, geboren, seit, kalt, neben, haushalt) => {
      personen.push({ id: id, name: name, rolle: 'mieter', haushalt: haushalt, wohnung: wohnung, geboren: geboren, seit: seit, kalt: kalt, neben: neben, kaution: kalt * 3,
        mail: name.toLowerCase().replace(/\s+/g, '.') + '@example.org', tel: '0171 39200 ' + (20 + personen.length) });
    };
    mieter('hartmann', 'Julia Hartmann', 'l3', '1991-03-14', '2023-05-01', 1180, 125, 'frau');
    mieter('berger', 'Anna Berger', 'l6', '1978-06-21', '2021-02-15', 1390, 160, 'familie');
    mieter('peters', 'Jonas Peters', 'a2', '1988-12-17', '2020-07-01', 1210, 235, 'mann');
    mieter('wirth', 'Paul Wirth', 'l1', '1969-02-08', '2015-04-01', 990, 130, 'mann');
    mieter('kaltenbach', 'Ines Kaltenbach', 'l2', '1994-10-11', '2022-09-01', 1360, 165, 'paar');
    mieter('fendt', 'Omar Fendt', 'l4', '1983-01-25', '2019-03-01', 1290, 150, 'familie');
    mieter('lohse', 'Greta Lohse', 'l5', '1957-07-03', '2009-11-01', 870, 140, 'frau');
    mieter('novak', 'Petr Novak', 'l8', '1996-01-30', '2024-08-01', 1420, 145, 'paar');
    mieter('langc', 'Christine Lang', 'a1', '1959-09-08', '2012-04-01', 760, 185, 'frau');
    mieter('yilmaz', 'Deniz Yilmaz', 'a3', '1984-11-02', '2019-10-01', 890, 190, 'familie');
    mieter('sommerr', 'Ruth Sommer', 'a4', '1972-05-19', '2018-06-01', 1120, 230, 'paar');
    mieter('grau', 'Felix Grau', 'k1', '1990-08-27', '2021-12-01', 1010, 210, 'mann');
    mieter('winter', 'Ella Winter', 'k2', '1986-04-06', '2017-05-01', 1090, 225, 'familie');
    mieter('ostler', 'Bernd Ostler', 'k4', '1964-12-12', '2011-08-01', 940, 225, '');

    /* Ausgezogen: Die Person bleibt, das Mietverhältnis steht an der Wohnung. */
    mieter('kramer', 'Stefan Kramer', null, '1975-09-19', '2016-06-01', 980, 210, 'mann');
    wohnungen.find((w) => w.id === 'l3').frueher = [{ id: 'f1', mieter: 'kramer', name: 'Stefan Kramer', von: '2016-06-01', bis: '2023-04-15', kalt: 980, neben: 210, kaution: 2940, anschrift: 'Beispielweg 9, 20000 Hamburg', schluessel: [['wohnung', 'Wohnungsschlüssel', 3, 3], ['haus', 'Hausschlüssel', 2, 1]], moebel: ['Einbauküche', 'Herd und Backofen'], moebelFehlen: 'Kratzer in der Arbeitsplatte' }];
    /* Drei Fälle für die Abrechnungen: ein Auszug mitten im Jahr, danach wohnt die Eigentümerin selbst dort, und eine verkaufte Wohnung. */
    mieter('arnold', 'Eva Arnold', null, '1980-03-02', '2018-02-01', 1010, 120, 'frau');
    Object.assign(wohnungen.find((w) => w.id === 'l7'), { nutzung: 'selbst', frueher: [{ id: 'f2', mieter: 'arnold', name: 'Eva Arnold', von: '2018-02-01', bis: vj + '-06-30', kalt: 1010, neben: 120, kaution: 3030, anschrift: 'Beispielweg 22, 80000 München' }] });
    personen.push({ id: 'krueger', name: 'Paul Krüger', rolle: 'vermieter', mail: 'paul.krueger@example.org', tel: '089 99998 121', anschrift: 'Beispielweg 31, 80000 München' });
    wohnungen.find((w) => w.id === 'l8').vorher = [{ id: 'ev1', vermieter: 'krueger', bis: vj + '-08-31' }];
    /* Ausgegebene Schlüssel stehen beim Mieter, Garagendrücker an der Garage. */
    [['hartmann', 3, 2, 1, 1], ['berger', 4, 2, 2, 1], ['peters', 2, 2, 1, 0], ['wirth', 2, 1, 1, 1]].forEach((k) => {
      const p = personen.find((x) => x.id === k[0]); p.schluessel = { wohnung: k[1], haus: k[2], briefkasten: k[3], keller: k[4], am: p.seit };
    });
    /* Was in der Wohnung dem Vermieter gehört, wie es im Mietvertrag steht. Es bleibt bei der Wohnung, auch nach einem Auszug. */
    [['l3', ['Einbauküche', 'Herd und Backofen', 'Kühlschrank', 'Badmöbel'], 'Küche von 2019, Arbeitsplatte mit kleinem Kratzer'], ['l6', ['Einbauküche', 'Spülmaschine'], ''], ['a2', ['Einbauküche', 'Einbauschrank'], '']].forEach((x) => {
      const w = wohnungen.find((y) => y.id === x[0]); w.inventar = x[1]; if (x[2]) w.inventarText = x[2];
    });
    /* Garagen und Stellplätze: eigener Eigentümer, eigener Mietvertrag, auch an Leute von außerhalb. */
    mieter('reuter', 'Tobias Reuter', 'lg2', '1981-05-09', '2024-03-01', 85, 0, '');
    const garage = (id, haus, lage, typ, vermieter, vertrag) => wohnungen.push(Object.assign({ id: id, haus: haus, art: 'garage', lage: lage, typ: typ, vermieter: vermieter }, vertrag ? { vertrag: vertrag } : {}));
    garage('lg1', 'l', 'Garage 1', 'Garage', 'seidl', { mieter: 'hartmann', miete: 75, seit: '2023-05-01', druecker: 2 });
    garage('lg2', 'l', 'Garage 2', 'Garage', 'falk', { mieter: 'reuter', miete: 85, seit: '2024-03-01', druecker: 1 });
    garage('lg3', 'l', 'Stellplatz 1', 'Stellplatz im Freien', 'seidl');
    garage('ag1', 'a', 'Duplex 1', 'Duplex-Parker', 'falk', { selbst: true });

    const vorhin = vorMinuten(35);
    return {
      haeuser: [
        { id: 'l', strasse: 'Lindenhof', nr: '4', plz: '80331', ort: 'München', standort: { lat: 48.1361, lon: 11.5672 }, gebuehr: 28, hausmeister: 'huber', leistungen: { treppe: 'w2', dampf: '3', muell: '0', streu: 'ja', schorn: '12', ablesung: '12', rauch: '12' } },
        { id: 'a', strasse: 'Ahornzeile', nr: '3', plz: '80331', ort: 'München', standort: { lat: 48.1512, lon: 11.5461 }, gebuehr: 30, hausmeister: 'huber', leistungen: { treppe: 'w1', dampf: '0', muell: '0', streu: '0', schorn: '12', ablesung: '0', rauch: '12' } },
        { id: 'k', strasse: 'Kastanienhof', nr: '11', plz: '80331', ort: 'München', standort: { lat: 48.1203, lon: 11.5983 }, gebuehr: 28, leistungen: { treppe: '0', dampf: '0', muell: 'd' + heuteTag, streu: '0', schorn: '12', ablesung: '0', rauch: '0' } }
      ],
      wohnungen: wohnungen,
      /* Tagesplan: wer sich mit Büro und Außentag abwechselt, und was von Hand eingetragen ist. E-Mails kommen später aus dem Postfach. */
      wechsel: { wer: ['brandt', 'richter'], beginn: '09:00', standort: { lat: 48.1434, lon: 11.5802 } }, tage: {}, planung: {},
      aufgaben: [
        { id: 'g1', art: 'mail', text: 'Ingrid Falk, Frage zu ihrer Nachzahlung', haus: 'l', faellig: tag(0), dringend: true },
        { id: 'g2', art: 'mail', text: 'Versicherung, Unterlagen zum Wasserschaden nachreichen', haus: 'k', faellig: tag(0) },
        { id: 'g3', art: 'anruf', text: 'Stadtwerke, neuer Abschlag für den Hausstrom', haus: 'a', faellig: tag(0) },
        { id: 'g4', art: 'vorort', text: 'Rundgang durch Keller, Treppenhaus und Dachboden', haus: 'a', faellig: tag(0), minuten: 30 },
        { id: 'g5', art: 'vorort', text: 'Aushang im Schaukasten tauschen', haus: 'l', faellig: tag(0), minuten: 10 },
        { id: 'g6', art: 'vorort', text: 'Neuen Schlüsseltresor ansehen', haus: 'k', faellig: tag(2), minuten: 10 }
      ],
      personen: personen,
      grenze: 250,
      meldungen: [
        { id: 'm1', art: 'schaden', haus: 'a', wohnung: 'a2', titel: 'Therme fällt immer wieder aus', text: 'Seit drei Tagen wird das Wasser nach wenigen Minuten kalt. Ein Neustart hilft nur kurz.', von: 'peters', zeit: zeit(-3, '18:42'), status: 'freigabe', kosten: 3400, firma: 'Heizungsbau Klein', auftragnehmer: 'klein', fotos: [],
          verlauf: [{ zeit: zeit(-3, '18:42'), wer: 'peters', text: 'Gemeldet' }, { zeit: zeit(-3, '19:30'), wer: 'brandt', text: 'Gesehen und in Bearbeitung' }, { zeit: zeit(-2, '09:10'), wer: 'brandt', id: 'v1', vorort: true, dokument: 'd21', text: 'Heizungsbau Klein war vor Ort. Die Therme ist 22 Jahre alt, eine Reparatur lohnt sich nicht mehr.' }, { zeit: zeit(-1, '11:25'), wer: 'brandt', text: 'Freigabe beim Vermieter angefragt', intern: true }] },
        { id: 'm2', art: 'schaden', haus: 'l', wohnung: 'l3', titel: 'Fenster im Schlafzimmer schließt nicht', text: 'Der Griff dreht durch, das Fenster bleibt einen Spalt offen.', von: 'hartmann', zeit: zeit(-1, '08:15'), status: 'beantragt', kosten: null, firma: '', fotos: [],
          verlauf: [{ zeit: zeit(-1, '08:15'), wer: 'hartmann', text: 'Gemeldet' }] },
        { id: 'm3', art: 'schaden', haus: 'l', wohnung: null, titel: 'Haustür fällt nicht mehr ins Schloss', text: 'Man muss sie von Hand zuziehen, sonst steht sie nachts offen.', von: 'hartmann', zeit: zeit(-2, '19:05'), status: 'beauftragt', kosten: 120, firma: 'Schlosserei Adler', auftragnehmer: 'adler', fotos: [],
          verlauf: [{ zeit: zeit(-2, '19:05'), wer: 'hartmann', text: 'Gemeldet' }, { zeit: zeit(-1, '08:05'), wer: 'brandt', text: 'Gesehen und in Bearbeitung' }, { zeit: zeit(-1, '08:10'), wer: 'brandt', text: 'Beauftragt: Hausmeister' }, { zeit: zeit(-1, '09:05'), wer: 'huber', text: 'Hausmeister konnte es nicht lösen', grund: 'Das Schloss ist verschlissen, da muss ein Schlosser ran.' }, { zeit: zeit(-1, '09:20'), wer: 'brandt', text: 'Beauftragt: Schlosserei Adler' }] },
        { id: 'm4', art: 'auftrag', haus: 'l', wohnung: 'l6', titel: 'Bad streichen', text: 'Bitte Decke und Wände weiß streichen, der Termin ist mit Anna Berger abgestimmt.', von: 'seidl', zeit: zeit(-12, '10:30'), status: 'abgeschlossen', kosten: 640, firma: 'Malerbetrieb Horn', fotos: ['bsp:bad'],
          verlauf: [{ zeit: zeit(-12, '10:30'), wer: 'seidl', text: 'Auftrag erteilt' }, { zeit: zeit(-12, '14:15'), wer: 'brandt', text: 'Gesehen und in Bearbeitung' }, { zeit: zeit(-10, '08:45'), wer: 'brandt', text: 'Beauftragt: Malerbetrieb Horn' }, { zeit: zeit(-5, '15:30'), wer: 'brandt', text: 'Geschlossen. Decke und Wände sind zweimal gestrichen.' }] },
        { id: 'm6', art: 'schaden', haus: 'l', wohnung: null, titel: 'Licht im Treppenhaus flackert', text: 'Im zweiten Stock geht das Licht immer wieder aus.', von: 'wirth', zeit: zeit(-2, '17:20'), status: 'beauftragt', kosten: null, firma: 'Hausmeister', auftragnehmer: 'huber', fotos: [],
          verlauf: [{ zeit: zeit(-2, '17:20'), wer: 'wirth', text: 'Gemeldet' }, { zeit: zeit(-1, '08:25'), wer: 'brandt', text: 'Gesehen und in Bearbeitung' }, { zeit: zeit(-1, '08:30'), wer: 'brandt', text: 'Beauftragt: Hausmeister' }] },
        { id: 'm7', art: 'schaden', haus: 'k', wohnung: null, titel: 'Kellertür klemmt', text: 'Das Schloss lässt sich kaum drehen.', von: 'winter', zeit: zeit(-34, '10:05'), status: 'abgeschlossen', kosten: 95, firma: 'Schlosserei Adler', auftragnehmer: 'adler', fotos: [],
          verlauf: [{ zeit: zeit(-34, '10:05'), wer: 'winter', text: 'Gemeldet' }, { zeit: zeit(-33, '08:05'), wer: 'brandt', text: 'Gesehen und in Bearbeitung' }, { zeit: zeit(-33, '08:20'), wer: 'brandt', text: 'Beauftragt: Schlosserei Adler' }, { zeit: zeit(-30, '14:00'), wer: 'brandt', text: 'Geschlossen. Das Schloss ist getauscht.' }] },
        { id: 'm8', art: 'schaden', haus: 'k', wohnung: 'k4', mieter: 'ostler', notfall: true, titel: 'Wasser läuft durch die Decke', text: 'Im Bad läuft Wasser aus der Decke, der Boden steht schon unter Wasser.', von: 'ostler', zeit: vorhin, status: 'beantragt', kosten: null, firma: '', fotos: [],
          verlauf: [{ zeit: vorhin, wer: 'ostler', text: 'Als Notfall gemeldet' }] },
        { id: 'm5', art: 'schaden', haus: 'k', wohnung: null, titel: 'Müll wurde nicht abgeholt', text: 'Die Papiertonne ist seit letzter Woche voll.', von: 'winter', zeit: zeit(-1, '07:35'), status: 'beantragt', kosten: null, firma: '', fotos: [],
          verlauf: [{ zeit: zeit(-1, '07:35'), wer: 'winter', text: 'Gemeldet' }] }
      ],
      todos: [
        { id: 't1', haus: 'l', leistung: 'treppe', fuer: 'hausmeister', text: 'Treppenhaus reinigen', rhythmus: { art: 'woche', tage: [heuteTag, andererTag].sort() }, faellig: tag(0), foto: false },
        { id: 't2', haus: 'l', leistung: 'dampf', fuer: 'hausmeister', text: 'Eingang dampfstrahlen', rhythmus: { art: 'monat', alle: 3, seit: tag(6) }, faellig: tag(6), foto: true },
        { id: 't3', haus: 'a', leistung: 'treppe', fuer: 'hausmeister', text: 'Treppenhaus reinigen', rhythmus: { art: 'woche', tage: [(heuteTag % 7) + 1] }, faellig: tag(1), foto: false },
        { id: 't4', haus: 'k', leistung: 'muell', fuer: 'hausmeister', text: 'Mülltonnen zur Straße stellen', rhythmus: { art: 'woche', tage: [heuteTag] }, faellig: tag(0), foto: false },
        { id: 't5', haus: 'a', fuer: 'hausmeister', text: 'Kellerlicht mit Bewegungsmelder nachrüsten', rhythmus: null, faellig: tag(4), foto: true },
        { id: 't6', haus: 'a', text: 'Dachrinne reinigen lassen', rhythmus: { art: 'monat', alle: 12, seit: tag(-2) }, faellig: tag(-2), foto: false },
        { id: 't7', haus: 'k', leistung: 'schorn', text: 'Schornsteinfeger organisieren', rhythmus: { art: 'monat', alle: 12, seit: tag(0) }, faellig: tag(0), foto: false },
        { id: 't8', haus: 'l', leistung: 'schorn', text: 'Schornsteinfeger organisieren', rhythmus: { art: 'monat', alle: 12, seit: tag(18) }, faellig: naechstesOrganisieren(werktag(18, '08:00'), 12), foto: false },
        { id: 't9', haus: 'l', leistung: 'ablesung', text: 'Ablesung der Heizkostenverteiler organisieren', rhythmus: { art: 'monat', alle: 12, seit: tag(9) }, faellig: naechstesOrganisieren(werktag(9, '09:00'), 12), foto: false },
        { id: 't10', haus: 'l', leistung: 'rauch', text: 'Prüfung der Rauchmelder organisieren', rhythmus: { art: 'monat', alle: 12, seit: tag(12) }, faellig: tag(12), foto: false },
        { id: 't11', haus: 'l', leistung: 'streu', text: 'Streudienst für den Winter beauftragen', rhythmus: { art: 'monat', alle: 12, seit: vj + '-10-01' }, faellig: naechster({ art: 'monat', alle: 12, seit: vj + '-10-01' }, tag(0)), foto: false },
        { id: 't12', haus: 'a', leistung: 'schorn', text: 'Schornsteinfeger organisieren', rhythmus: { art: 'monat', alle: 12, seit: tag(30) }, faellig: tag(30), foto: false },
        { id: 't13', haus: 'a', leistung: 'rauch', text: 'Prüfung der Rauchmelder organisieren', rhythmus: { art: 'monat', alle: 12, seit: tag(-18) }, faellig: naechstesOrganisieren(tag(-18), 12), foto: false }
      ],
      protokoll: [
        { id: 'p1', haus: 'l', zeit: zeit(-1, '07:10'), text: 'Gehweg gestreut', wer: 'huber', fotos: [] },
        { id: 'p2', todo: 't1', haus: 'l', zeit: zeit(-3, '09:30'), text: 'Treppenhaus gereinigt', wer: 'huber', fotos: [] },
        { id: 'p3', haus: 'l', wohnung: 'l6', meldung: 'm4', zeit: zeit(-5, '15:30'), text: 'Bad streichen', wer: 'brandt', fotos: ['bsp:bad'] },
        { id: 'p4', haus: 'l', zeit: zeit(-8, '14:10'), text: 'Eingangsbereich gestrichen', wer: 'huber', fotos: ['bsp:eingang'] },
        { id: 'p5', todo: 't1', haus: 'l', zeit: zeit(-10, '09:20'), text: 'Treppenhaus gereinigt', wer: 'huber', fotos: [] },
        { id: 'p6', todo: 't3', haus: 'a', zeit: zeit(-2, '10:00'), text: 'Treppenhaus gereinigt', wer: 'huber', fotos: [] },
        { id: 'p7', haus: 'a', wohnungen: ['a1', 'a2', 'a3', 'a4'], handwerker: 'kern', zeit: zeit(-18, '10:45'), text: 'Prüfung der Rauchmelder erledigt', wer: 'brandt', fotos: [] },
        { id: 'p9', haus: 'l', wohnung: 'l3', zeit: '2021-11-08T14:00', text: 'Heizkörper im Bad getauscht', wer: 'brandt', fotos: [] },
        { id: 'p8', haus: 'k', zeit: zeit(-2, '08:00'), text: 'Treppenhaus gereinigt', wer: 'brandt', fotos: [] }
      ],
      dokumente: [
        { id: 'd1', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Mietvertrag', art: 'Mietvertrag', datum: '2023-04-12', von: 'brandt' },
        { id: 'd2', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Jahresabrechnung ' + (vj - 2), art: 'Jahresabrechnung', jahr: vj - 2, datum: (vj - 1) + '-11-20', von: 'seidl' },
        { id: 'd10', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Heizkosten ' + vj, art: 'Jahresabrechnung', jahr: vj, datum: tag(-15), von: 'brandt' },
        { id: 'd11', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Jahresabrechnung ' + (vj - 1), art: 'Jahresabrechnung', jahr: vj - 1, datum: vj + '-11-28', von: 'seidl' },
        { id: 'd12', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Kautionsbestätigung', art: 'Kaution', datum: '2023-05-04', von: 'brandt' },
        { id: 'd13', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Nachtrag: Anpassung der Nebenkosten', art: 'Nachtrag zum Mietvertrag', datum: vj + '-01-15', von: 'brandt' },
        { id: 'd3', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Übergabeprotokoll Einzug', art: 'Übergabeprotokoll', datum: '2023-05-01', von: 'brandt' },
        { id: 'd4', haus: 'l', wohnung: 'l3', mieter: 'hartmann', titel: 'Nachweis Haftpflichtversicherung', art: 'Sonstiges', datum: tag(-40), von: 'hartmann' },
        ...[['Mietvertrag', 'Mietvertrag', '2016-05-12'], ['Übergabeprotokoll Einzug', 'Übergabeprotokoll', '2016-06-01'], ['Übergabeprotokoll Auszug', 'Übergabeprotokoll', '2023-04-15'], ['Jahresabrechnung 2022', 'Jahresabrechnung', '2023-10-20'], ['Abrechnung der Kaution', 'Kaution', '2023-07-03']]
          .map((x, i) => ({ id: 'alt-' + i, haus: 'l', wohnung: 'l3', mieter: 'kramer', titel: x[0], art: x[1], datum: x[2], von: 'brandt' })),
        { id: 'd5', haus: 'l', wohnung: 'l6', mieter: 'berger', titel: 'Mietvertrag', art: 'Mietvertrag', datum: '2021-01-20', von: 'brandt' },
        { id: 'd6', haus: 'a', wohnung: 'a2', mieter: 'peters', titel: 'Mietvertrag', art: 'Mietvertrag', datum: '2020-06-10', von: 'brandt' },
        { id: 'd7', haus: 'a', wohnung: 'a2', mieter: 'peters', titel: 'Jahresabrechnung ' + vj, art: 'Jahresabrechnung', datum: tag(-15), von: 'seidl' },
        { id: 'd8', haus: 'k', wohnung: 'k2', mieter: 'winter', titel: 'Mietvertrag', art: 'Mietvertrag', datum: '2017-04-11', von: 'brandt' },
        { id: 'd9', haus: 'a', wohnung: 'a2', meldung: 'm1', titel: 'Angebot Heizungsbau Klein, neue Therme', art: 'Angebot', datum: tag(-1), von: 'brandt' },
        { id: 'd22', haus: 'l', titel: 'Verwaltervertrag', art: 'Verwaltervertrag', fuer: 'vermieter', datum: vj + '-01-01', von: 'brandt', auszug: vertrag('28 €') },
        { id: 'd23', haus: 'a', titel: 'Verwaltervertrag', art: 'Verwaltervertrag', fuer: 'vermieter', datum: vj + '-01-01', von: 'brandt', auszug: vertrag('30 €') },
        { id: 'd24', haus: 'k', titel: 'Verwaltervertrag', art: 'Verwaltervertrag', fuer: 'vermieter', datum: vj + '-04-01', von: 'brandt', auszug: vertrag('28 €') },
        { id: 'd21', haus: 'a', wohnung: 'a2', meldung: 'm1', titel: 'Protokoll Heizungsbau Klein', art: 'Protokoll', datum: tag(-2), von: 'brandt' },
        { id: 'd14', haus: 'l', titel: 'Bekanntmachung: Neue Zeiten der Müllabfuhr', art: 'Bekanntmachung', fuer: 'alle', datum: tag(-2), von: 'brandt', neu: true, aushang: { vorlage: 'frei', bild: 'tonne', titel: 'Neue Zeiten der Müllabfuhr', text: 'Die Tonnen werden ab sofort an anderen Tagen geleert.\n\n- Restmüll und Bioabfall: jeden Dienstag\n- Papier: jeden zweiten Donnerstag\n\nDer Hausmeister stellt die Tonnen wie bisher am Vorabend an die Straße.' } },
        { id: 'd15', haus: 'l', titel: 'Hausordnung', art: 'Hausordnung', fuer: 'alle', datum: vj + '-03-01', von: 'brandt' },
        { id: 'd18', haus: 'l', thema: 'Dach erneuern', titel: 'Vergleich der Angebote mit Empfehlung', art: 'Empfehlung', fuer: 'vermieter', datum: tag(-6), von: 'brandt' },
        { id: 'd19', haus: 'l', thema: 'Dach erneuern', titel: 'Angebot Dachdeckerei Nord', art: 'Angebot', fuer: 'vermieter', datum: tag(-12), von: 'brandt' },
        { id: 'd20', haus: 'l', thema: 'Dach erneuern', titel: 'Angebot Zimmerei Holzmann', art: 'Angebot', fuer: 'vermieter', datum: tag(-14), von: 'brandt' },
        { id: 'd25', haus: 'l', titel: 'Brandschutzbestimmungen', art: 'Brandschutz', fuer: 'alle', datum: vj + '-03-01', von: 'brandt' },
        { id: 'd26', haus: 'a', titel: 'Brandschutzbestimmungen', art: 'Brandschutz', fuer: 'alle', datum: vj + '-03-01', von: 'brandt' },
        { id: 'd16', haus: 'a', titel: 'Hausordnung', art: 'Hausordnung', fuer: 'alle', datum: vj + '-03-01', von: 'brandt' },
        { id: 'd17', haus: 'a', titel: 'Protokoll der Eigentümerversammlung ' + vj, art: 'Protokoll', fuer: 'vermieter', datum: vj + '-04-20', von: 'brandt' },
        { id: 'd27', haus: 'l', termin: 'e1', versammlung: { start: zeit(24, '18:30') }, titel: 'Tagesordnung zum ' + tag(24).split('-').reverse().join('.'), art: 'Tagesordnung', fuer: 'vermieter', datum: tag(-5), von: 'brandt', punkte: ['Begrüßung und Feststellung der Beschlussfähigkeit', 'Bericht der Hausverwaltung', 'Beschluss über Nachschüsse und Guthaben aus der Jahresabrechnung ' + vj, 'Beschluss über den Wirtschaftsplan', 'Beschluss über den Anstrich der Fassade', 'Verschiedenes'] },
        { id: 'd28', haus: 'a', termin: 'e3', versammlung: { start: zeit(38, '19:00') }, titel: 'Tagesordnung zum ' + tag(38).split('-').reverse().join('.'), art: 'Tagesordnung', fuer: 'vermieter', datum: tag(-2), von: 'brandt', punkte: ['Begrüßung und Feststellung der Beschlussfähigkeit', 'Beschluss über die Jahresabrechnung', 'Beschluss über den Wirtschaftsplan', 'Verschiedenes'] },
        ...[['b1', 'Selbstauskunft'], ['b1', 'Einkommensnachweise'], ['b1', 'Bonitätsauskunft'], ['b2', 'Selbstauskunft'], ['b2', 'Einkommensnachweise'], ['b3', 'Selbstauskunft'], ['b3', 'Steuerbescheid']]
          .map((x, i) => ({ id: 'o1-' + i, haus: 'l', ordner: 'o1', bewerber: x[0], titel: x[1], art: 'Bewerbung', datum: tag(-3), von: 'brandt' }))
      ],
      /* Ein Ordner für den Vermieter. Mit Wohnung ist es eine Neuvermietung mit ausgewählten Bewerbern. */
      /* Ein Vorschlag: Die Rechte je Rolle legt die Geschäftsführung unter Personal, Zugänge fest. */
      rollen: [{ id: 'sachbearbeitung', name: 'Sachbearbeitung', rechte: [] }],
      ordner: [
        { id: 'o1', haus: 'l', wohnung: 'l6', vermieter: 'seidl', name: 'Vermietung ' + new Date(+tag(45).slice(0, 4), +tag(45).slice(5, 7) - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), datum: tag(-3), empfehlung: 'b1',
          grund: 'Sicheres Einkommen, vollständige Unterlagen und ein sehr angenehmer Eindruck. Frau Sander möchte lange bleiben und kommt noch zu einer zweiten Besichtigung.',
          bewerber: [{ id: 'b1', name: 'Mara Sander', kurz: 'Eine Person, unbefristet angestellt, 3.900 € netto, Einzug zum Monatsanfang' }, { id: 'b2', name: 'Lea und Jonas Keil', kurz: 'Paar, beide angestellt, zusammen 5.100 € netto, Einzug erst einen Monat später' }, { id: 'b3', name: 'Familie Demir', kurz: 'Paar mit einem Kind, selbstständig, 4.600 € netto, Einzug sofort' }] }
      ],
      rechnungen: [
        { id: 'r1', haus: 'l', wohnung: 'l6', meldung: 'm4', text: 'Malerbetrieb Horn, Bad streichen', betrag: 640, datum: tag(-4), bezahlt: false },
        { id: 'r2', haus: 'l', text: 'Reinigungsmittel und Streugut', betrag: 86.4, datum: tag(-9), bezahlt: true, bezahltAm: tag(-6) },
        { id: 'r3', haus: 'a', text: 'Elektro Maurer, Rauchmelderprüfung', betrag: 210, datum: tag(-18), bezahlt: true, bezahltAm: tag(-12) },
        { id: 'r4', haus: 'k', text: 'Gartenpflege Herbst', betrag: 380, datum: tag(-7), bezahlt: false },
        { id: 'r5', haus: 'a', wohnung: 'a2', meldung: 'm1', text: 'Heizungsbau Klein, Untersuchung der Therme', betrag: 95, datum: tag(-2), bezahlt: false },
        { id: 'r6', haus: 'l', wohnung: 'l3', text: 'Sanitär Moser, Wasserhahn erneuert', betrag: 148.5, datum: tag(-120), bezahlt: true, bezahltAm: tag(-110) },
        { id: 'r7', haus: 'l', wohnung: 'l6', text: 'Schreinerei Vogt, Fenster eingestellt', betrag: 132, datum: vj + '-05-12', bezahlt: true, bezahltAm: vj + '-05-20' },
        { id: 'r8', haus: 'a', wohnung: 'a2', text: 'Heizungsbau Klein, Wartung der Therme', betrag: 118, datum: vj + '-11-03', bezahlt: true, bezahltAm: vj + '-11-10' }
      ],
      gesehen: {}, mitgeteilt: {},
      termine: [
        { id: 'e40', haus: 'a', eigen: 'seidl', fuer: 'eigen', titel: 'Gespräch mit der Bank', start: werktag(9, '11:00'), minuten: 60, ort: 'Bankfiliale', text: 'Anschlussfinanzierung' },
        { id: 'e1', haus: 'l', titel: 'Eigentümerversammlung', start: zeit(24, '18:30'), minuten: 120, ort: 'Gasthof Lindenwirt, Nebenzimmer', text: '', fuer: 'vermieter' },
        { id: 'e2', haus: 'l', titel: 'Ablesung der Heizkostenverteiler', start: werktag(9, '09:00'), minuten: 180, ort: 'In allen Wohnungen', text: 'Bitte den Zugang zu den Heizkörpern frei machen.', fuer: 'mieter' },
        { id: 'e4', haus: 'l', handwerker: 'weiss', angelegt: zeit(-1, '16:30'), titel: 'Schornsteinfeger', start: werktag(18, '08:00'), minuten: 120, ort: 'In allen Wohnungen mit Therme', text: 'Bitte den Zugang zur Therme frei machen. Wer nicht da ist, gibt den Schlüssel beim Nachbarn oder bei der Hausverwaltung ab.', fuer: 'mieter' },
        { id: 'e5', haus: 'l', titel: 'Prüfung der Feuerlöscher', start: werktag(5, '10:00'), minuten: 60, ort: '', text: 'Im Treppenhaus und im Keller.', fuer: 'info' },
        { id: 'e3', haus: 'a', titel: 'Eigentümerversammlung', start: zeit(38, '19:00'), minuten: 120, ort: 'Online, der Link kommt mit der Einladung', text: '', fuer: 'vermieter' },
        { id: 'e21', haus: 'l', wohnung: 'l6', besichtigung: true, interessent: 'Mara Sander', tel: '0171 39200 88', angelegt: zeit(-1, '11:20'), titel: 'Besichtigung der Wohnung', start: werktag(7, '17:00'), minuten: 30, ort: '', text: '', fuer: 'mieter' },
        /* Frühere Besuche: Daran sieht die Hausverwaltung, wer zuletzt da war. */
        ...[['e10', 'k', 'weiss', 'Schornsteinfeger', -323], ['e11', 'k', 'brandl', 'Schornsteinfeger', -688], ['e12', 'l', 'weiss', 'Schornsteinfeger', -347], ['e13', 'a', 'weiss', 'Schornsteinfeger', -293],
          ['e14', 'l', 'kern', 'Prüfung der Rauchmelder', -311], ['e15', 'a', 'kern', 'Prüfung der Rauchmelder', -18], ['e16', 'l', 'kern', 'Ablesung der Heizkostenverteiler', -356], ['e17', 'a', 'sommer', 'Dachrinne reinigen lassen', -367], ['e19', 'a', 'berg', 'Wartung der Duplex-Parker', -290], ['e20', 'l', 'klein', 'Wartung der Heizung', -200]]
          .map((x) => ({ id: x[0], haus: x[1], handwerker: x[2], titel: x[3], start: werktag(x[4], '08:00'), minuten: 120, ort: '', text: '', fuer: 'mieter', erledigt: true })),
        { id: 'e18', haus: 'k', handwerker: 'kern', titel: 'Ablesung der Wasserzähler', start: zeit(-1, '09:00'), minuten: 120, ort: 'In allen Wohnungen', text: '', fuer: 'mieter' }
      ]
    };
  }
  /* ---------- Kalender: Termine gelten in Berliner Zeit ---------- */
  function alsUtc(s) {
    const roh = Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16));
    const dort = Date.parse(new Date(roh).toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).replace(' ', 'T') + 'Z');
    return new Date(2 * roh - dort);
  }
  function terminEnde(t) {
    const d = new Date(Date.UTC(+t.start.slice(0, 4), +t.start.slice(5, 7) - 1, +t.start.slice(8, 10), +t.start.slice(11, 13), +t.start.slice(14, 16) + t.minuten));
    return d.toISOString().slice(0, 16);
  }
  const kurz = (d) => d.toISOString().replace(/[-:]|\.\d+/g, '');
  /* Kalenderdatei nach RFC 5545: Sonderzeichen maskiert, Zeilen gefaltet. */
  function ics(t, ort) {
    const m = (x) => String(x || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
    const falte = (z) => { const teile = []; let r = ''; for (const c of z) { if (r.length >= 60) { teile.push(r); r = ' '; } r += c; } return teile.concat(r).join('\r\n'); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zuhause//Termine//DE', 'BEGIN:VEVENT', 'UID:' + t.id + '-' + kurz(alsUtc(t.start)) + '@zuhause', 'DTSTAMP:' + kurz(new Date()),
      'DTSTART:' + kurz(alsUtc(t.start)), 'DTEND:' + kurz(alsUtc(terminEnde(t))), 'SUMMARY:' + m(t.titel), 'LOCATION:' + m(ort), 'DESCRIPTION:' + m(t.text), 'END:VEVENT', 'END:VCALENDAR', ''].map(falte).join('\r\n');
  }
  function kalenderLinks(t, ort) {
    const e = encodeURIComponent, start = alsUtc(t.start), ende = alsUtc(terminEnde(t));
    return {
      google: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + e(t.titel) + '&dates=' + kurz(start) + '/' + kurz(ende) + '&location=' + e(ort) + '&details=' + e(t.text || ''),
      outlook: 'https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=' + e(t.titel) + '&startdt=' + e(start.toISOString()) + '&enddt=' + e(ende.toISOString()) + '&location=' + e(ort) + '&body=' + e(t.text || '')
    };
  }
  /* Immer mit Postleitzahl, Ort und Land: Dieselbe Straße gibt es in vielen Städten. Ohne Postleitzahl gibt es keinen Weg dorthin. */
  const adresse = (h) => h.strasse + ' ' + h.nr + ', ' + (h.plz ? h.plz + ' ' : '') + h.ort;
  const eindeutig = (h) => !!(h.strasse && h.nr && h.ort && /^\d{5}$/.test(h.plz || ''));
  const route = (h) => (eindeutig(h) ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(adresse(h) + ', Deutschland') : '');
  /* Der ganze Weg durch mehrere Häuser in der gegebenen Reihenfolge, vom jetzigen Standort aus. */
  const routeDurch = (hs) => { const z = hs.filter((h) => h && eindeutig(h)).map((h) => encodeURIComponent(adresse(h) + ', Deutschland')); return z.length ? 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + z[z.length - 1] + (z.length > 1 ? '&waypoints=' + z.slice(0, -1).join('%7C') : '') : ''; };
  const karte = (h) => (eindeutig(h) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(adresse(h) + ', Deutschland') : '');
  /* ---------- PDF: eine Seite A4 mit Text und Linien, ohne fremde Bibliothek ----------
   * inhalt: [{ t: Text, x, y, g: Größe, fett }] oder [{ linie: [x1, y, x2] }], gemessen in Punkt von links unten.
   * Die Schrift ist die eingebaute Helvetica, sie kennt westeuropäische Zeichen; andere verlieren ihr Häkchen. */
  const WIN = { '€': 0x80, '„': 0x84, '–': 0x96, '“': 0x93, '”': 0x94, '’': 0x92, '…': 0x85 };
  const pdfText = (t) => [...String(t)].map((c) => {
    if (WIN[c]) return String.fromCharCode(WIN[c]);
    if (c.charCodeAt(0) > 255 || c.length > 1) { const roh = c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return roh.length === 1 && roh.charCodeAt(0) < 128 ? roh : '?'; }
    return c < ' ' ? ' ' : c;
  }).join('').replace(/[\\()]/g, '\\$&');
  /* inhalt: die Elemente einer Seite oder eine Liste von Seiten. */
  function pdf(titel, inhalt) {
    const seiten = Array.isArray(inhalt[0]) ? inhalt : [inhalt], erste = 6; /* 1 Katalog, 2 Seiten, 3 und 4 Schriften, 5 Titel, dann je Seite Blatt und Inhalt */
    const schrift = (n) => '<< /Type /Font /Subtype /Type1 /BaseFont /' + n + ' /Encoding /WinAnsiEncoding >>';
    const teile = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [' + seiten.map((_, i) => erste + 2 * i + ' 0 R').join(' ') + '] /Count ' + seiten.length + ' >>', schrift('Helvetica'), schrift('Helvetica-Bold'), '<< /Title (' + pdfText(titel) + ') >>'];
    seiten.forEach((s, i) => {
      /* Außer Text und Linien: Flächen, Rahmen und gezeichnete Zeichen für Aushänge, dieselben Angaben wie in aushang.js. */
      const rgb = (c) => [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) / 2.55) / 100).join(' ');
      const z = s.map((e) => (e.weg ? 'q ' + rgb(e.farbe) + (e.strich ? ' RG ' + e.strich + ' w 1 J 1 j ' : ' rg ') + e.weg + (e.strich ? ' S' : ' f') + ' Q' : e.farbe ? 'q ' + rgb(e.farbe) + ' rg BT /F' + (e.fett ? 2 : 1) + ' ' + e.g + ' Tf ' + e.x + ' ' + e.y + ' Td (' + pdfText(e.t) + ') Tj ET Q' : e.linie ? '0.6 w ' + e.linie[0] + ' ' + e.linie[1] + ' m ' + e.linie[2] + ' ' + e.linie[1] + ' l S' : 'BT /F' + (e.fett ? 2 : 1) + ' ' + e.g + ' Tf ' + e.x + ' ' + e.y + ' Td (' + pdfText(e.t) + ') Tj ET')).join('\n');
      teile.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (erste + 2 * i + 1) + ' 0 R >>', '<< /Length ' + z.length + ' >>\nstream\n' + z + '\nendstream');
    });
    let aus = '%PDF-1.4\n'; const stellen = [];
    teile.forEach((t, i) => { stellen.push(aus.length); aus += (i + 1) + ' 0 obj\n' + t + '\nendobj\n'; });
    const ende = aus.length;
    aus += 'xref\n0 ' + (teile.length + 1) + '\n0000000000 65535 f \n' + stellen.map((s) => String(s).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (teile.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + ende + '\n%%EOF\n';
    return Uint8Array.from(aus, (c) => c.charCodeAt(0));
  }

  /* Alles, was sich für eine andere Verwaltung austauschen lässt; dazu das Zeichen (MARKE in app.js) und die drei Farben oben in app.css. */
  const FIRMA = { name: 'A&C Hausverwaltung', app: 'Zuhause', slogan: 'Hausverwaltung, neu gedacht.', unter: 'Einfacher für Mieter, transparenter für Eigentümer.' };
  const D = { routeDurch: routeDurch, FIRMA: FIRMA, pdf: pdf, VORLAUF: VORLAUF, plusTage: plusTage, LEISTUNGEN: LEISTUNGEN, ERKLAERT: ERKLAERT, leistungenFestlegen: leistungenFestlegen, terminVereinbart: terminVereinbart, terminAbsagen: terminAbsagen, beispieldaten: beispieldaten, tag: tag, zeit: zeit, naechster: naechster, iso: iso, terminEnde: terminEnde, ics: ics, aufstellung: aufstellung, zahlbarBis: zahlbarBis, verteilung: verteilung, jeWohnung: jeWohnung, ARTEN: ARTEN, HEIZUNG: HEIZUNG, artVon: artVon, SCHLUESSEL: SCHLUESSEL, standardSchluessel: standardSchluessel, schluesselVon: schluesselVon, jahrVon: jahrVon, artUmlegbar: artUmlegbar, umlegbar: umlegbar, NIE_UMLEGBAR: NIE_UMLEGBAR, kat35: kat35, eigentuemerAm: eigentuemerAm, heizAbrechnung: heizAbrechnung, kalenderLinks: kalenderLinks, adresse: adresse, route: route, karte: karte };
  if (typeof module !== 'undefined') module.exports = D; else G.ZuhauseDaten = D;
})(typeof window !== 'undefined' ? window : globalThis);
