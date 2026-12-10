// Die Detail-Box eines Events - in der Liste (events.html, neben der
// Tabelle) UND auf der Karte (karte.html, oben rechts über der Karte,
// bis zu zwei nebeneinander gestapelt; vom Nutzer am 19.09.2026
// gewünscht: "genau gleiche Struktur wie wenn man auf eins von der Liste
// klickt").
//
// Warum ausgelagert: Die Box hängt an einem Dutzend Helfern - Kennung
// des Events (eventSlug), Name der Kalenderdatei, Kalender-Menü,
// Teilen, Formatierung von Datum und Länge, Kurzmeldung (Toast) - und
// zwei Kopien davon wären beim nächsten Umbau auseinandergelaufen.
// Dieselbe Linie wie bei filters.js und filter-ui.js.
//
// Anbindung: EnduranceDetail.render(container, event, { t, tv, lang,
// onReport, onClose }). `onReport` (Fehler melden) und `onClose` (das ✕)
// sind optional: Fehlt onClose, gibt es kein ✕ (Liste); fehlt onReport,
// gibt es keinen Melde-Knopf. Die Texte (I18N) mischt jede Seite in ihr
// eigenes I18N-Objekt, wie bei den anderen Modulen.
//
// Innerhalb der Box gibt es KEINE Ids, nur Klassen: Auf der Karte stehen
// bis zu zwei Boxen zugleich, und Ids müssten eindeutig sein.
(function (global) {
  'use strict';

  const EF = global.EnduranceFilters;

  const I18N = {
    de: {
      detail_empty: 'Wähle eine Zeile aus, um Details zu sehen.',
      detail_datum: 'Datum', detail_sportart: 'Sportart', detail_kategorie: 'Kategorie',
      detail_standort: 'Stadt/Ort', detail_land: 'Land', detail_laenge: 'Länge',
      detail_wettbewerb: 'Wettbewerb',
      detail_strecke: 'Strecke',
      detail_veranstalter: 'Veranstalter',
      detail_ort: 'Ort',
      detail_strecken_titel: 'Strecken dieser Veranstaltung',
      detail_link: 'Zur Veranstalterseite',
      detail_instagram: (h) => `@${h} auf Instagram`,
      detail_map: 'Auf der Karte',
      detail_list: 'In der Liste',
      detail_entfernung: 'Entfernung',
      detail_entfernung_von: (d) => `${d} von deinem Standort`,
      detail_vorlaeufig: 'Termin noch zu bestätigen (to be confirmed)',
      cal_vorlaeufig: '(Termin vorläufig)',
      detail_close: 'Schließen',
      charity: 'Charity',
      charity_titel: 'Charity-Event: Die Veranstaltung läuft für einen guten Zweck.',
      // Nicht offizieller Marathon (e.inoffiziell, seit dem 25.11.2026,
      // seit dem 01.12.2026 "FEM-Marathon (inoffiziell)"): Abzeichen in
      // der Box, Kategorie in der Tabelle, und die Erklärung steht in der
      // Box SICHTBAR (ein title erscheint auf dem Handy nicht). Der Satz
      // "organisieren kann so etwas jeder" kommt vom Nutzer: "Da treffen
      // sich einfach Leute im Wald und laufen einen Marathon, aber das
      // kann jeder organisieren."
      inoffiziell: 'FEM-Marathon (inoffiziell)',
      inoffiziell_titel: 'Kein offizieller Wettkampf: Läuferinnen und Läufer treffen sich privat, etwa im Wald, und laufen gemeinsam – organisieren kann so etwas jeder. Oft zum Zählen für den 100 Marathon Club, meist kostenlos oder gegen eine Spende; Bestzeiten sind nicht das Ziel.',
      // Die Fußnote zum Sternchen steht hier statt in beiden Seiten:
      // Liste und Karte zeigen denselben Text, und der Tooltip am
      // Sternchen selbst (formatEventRangeHtml) braucht ihn auch.
      datum_vorlaeufig_kurz: 'Termin noch zu bestätigen (to be confirmed) – geschätzt aus dem Termin des Vorjahres',
      // Dasselbe Sternchen an einer STRECKE, die aus dem Vorjahr
      // abgeschrieben ist (gedaechtnis: true, siehe veranstalter_seiten.py):
      // Die Veranstalterseite nennt schon den Termin, aber noch keine
      // Strecken - die Zahl ist eine Schätzung nach dem Vorjahr (vom
      // Nutzer am 07.10.2026 so gewünscht, eine Fußnote für beides).
      strecke_vorlaeufig_kurz: 'Strecke noch zu bestätigen (to be confirmed) – Angabe aus dem Vorjahr',
      detail_strecke_vorlaeufig: 'Strecken noch zu bestätigen (to be confirmed) – Angaben aus dem Vorjahr',
      datum_fussnote: '* noch zu bestätigen (to be confirmed) – Termin bzw. Strecke sind Schätzungen aus dem Vorjahr',
      share_event: 'Dieses Event teilen',
      share_event_done: 'Event kopiert!',
      share_fail: 'Kopieren nicht möglich – bitte die Adresszeile verwenden',
      report_btn: 'Fehler zu diesem Event melden',
      cal_btn: 'Kalender',
      cal_google: 'Google Kalender / Gmail',
      cal_outlook: 'Outlook',
      cal_ics: 'Apple Kalender & andere (.ics)',
      cal_note: 'Ganztägiger Termin. Die .ics-Datei wird geladen – zum Eintragen öffnen.',
      cal_note_apple: 'Ganztägiger Termin. Öffnet sich im Kalender – dort auf „Hinzufügen" tippen. Lädt Safari stattdessen eine Datei, diese in „Dateien" antippen.'
    },
    en: {
      detail_empty: 'Select a row to see details.',
      detail_datum: 'Date', detail_sportart: 'Sport', detail_kategorie: 'Category',
      detail_standort: 'City', detail_land: 'Country', detail_laenge: 'Length',
      detail_wettbewerb: 'Race',
      detail_strecke: 'Distance',
      detail_veranstalter: 'Organizer',
      detail_ort: 'Place',
      detail_strecken_titel: 'Races of this event',
      detail_link: 'Organizer website',
      detail_instagram: (h) => `@${h} on Instagram`,
      detail_map: 'On the map',
      detail_list: 'In the list',
      detail_entfernung: 'Distance',
      detail_entfernung_von: (d) => `${d} from your location`,
      detail_vorlaeufig: 'Date to be confirmed',
      cal_vorlaeufig: '(date provisional)',
      detail_close: 'Close',
      charity: 'Charity',
      charity_titel: 'Charity event: this race runs for a good cause.',
      inoffiziell: 'FEM marathon (unofficial)',
      inoffiziell_titel: 'Not an official race: runners meet privately, in the woods for example, and run together – anyone can organise one. Often run to count for a 100 Marathon Club, usually free or for a donation; personal bests are not the point.',
      datum_vorlaeufig_kurz: 'Date to be confirmed – estimated from last year’s date',
      strecke_vorlaeufig_kurz: 'Distance to be confirmed – taken from the previous year',
      detail_strecke_vorlaeufig: 'Distances to be confirmed – taken from the previous year',
      datum_fussnote: '* to be confirmed – date or distance are estimates from the previous year',
      share_event: 'Share this event',
      share_event_done: 'Event copied!',
      share_fail: 'Could not copy – please use the address bar',
      report_btn: 'Report an error in this event',
      cal_btn: 'Calendar',
      cal_google: 'Google Calendar / Gmail',
      cal_outlook: 'Outlook',
      cal_ics: 'Apple Calendar & others (.ics)',
      cal_note: 'All-day event. The .ics file will download – open it to add the event.',
      cal_note_apple: 'All-day event. Opens in Calendar – tap "Add" there. If Safari downloads a file instead, tap it in "Files".'
    }
  };

  const escapeHtml = (s) => EF.escapeHtml(s);

  // Ein Text des Moduls, ohne den Umweg über das I18N der Seite - für
  // die Helfer, die keinen ctx bekommen (formatEventRangeHtml).
  function txt(lang, key) {
    return (I18N[lang === 'en' ? 'en' : 'de'])[key];
  }

  // Das Sternchen an einem vorläufigen Termin, als <abbr> mit Erklärung.
  //
  // Es gab die Fußnote unten in der Fußzeile von Anfang an, aber der
  // Nutzer hat sie am 21.09.2026 nicht gefunden ("Bei dem Kochercup
  // steht zum Beispiel ein '*' bei der Datumsangabe. Jedoch finde ich
  // als user nirgendwo was genau das '*' bedeutet") - kein Wunder: Sie
  // steht klein und grau am Seitenende, zwischen Liste und Impressum,
  // und auf dem Handy scrollt man erst an vierhundert Zeilen vorbei.
  // Die Erklärung gehört an das Zeichen selbst. Die Fußzeile behält sie
  // trotzdem: Ein `title` ist auf einem Touchgerät nicht zu sehen.
  function vorlaeufigStern(lang, key) {
    return `<abbr class="vorlaeufig-stern" title="${escapeHtml(txt(lang, key || 'datum_vorlaeufig_kurz'))}">*</abbr>`;
  }
  // Das Sternchen an einer Strecke aus dem Vorjahr (gedaechtnis: true) -
  // leer, wenn die Strecke von einer Quelle bestätigt ist.
  function streckeStern(e, lang) {
    return e && e.gedaechtnis ? vorlaeufigStern(lang, 'strecke_vorlaeufig_kurz') : '';
  }

  // ---------- Wettbewerbs-Label ----------

  // Die Wettbewerbs-Bezeichnung als kurzer ZUSATZ unter dem Namen -
  // oder null, wenn sie nichts sagt, was nicht schon dasteht.
  //
  // Die Quellen benennen einen Wettbewerb meist mit seiner Distanz
  // ("50 km", "Halbmarathon", "9 km mit über 30 Hindernissen") oder
  // hängen sie an den Streckennamen ("Brian Trail (15,5 km, 500 hm)",
  // "10 km Fuchsburg Lauf (ab Jahrgang 2015)"). Die Länge steht aber
  // schon in ihrer eigenen Spalte UND in der Detail-Box - vom Nutzer am
  // 21.09.2026 deshalb so entschieden: "Wir haben die Länge in der
  // Liste schon und in der Detailansicht dann auch. Man muss es nicht
  // 3x sehen. Wenn ein Event zum Beispiel ein Geh event ist, dann kann
  // man da schon 'Walking' oder so hinschreiben, einfach eine kleine
  // Zusatzinformation. Aber keine Informationen die bereits genannt
  // wurden."
  //
  // Weggeschnitten werden deshalb alle MASSZAHLEN, in drei Schritten:
  //
  //   1. Eine Klammer, die eine Maßzahl enthält, fliegt GANZ -
  //      "(15,5 km, 500 hm)" ist nach dem Streichen der Zahlen nur noch
  //      "(, )", und "(1,5 km Schwimmen / 40 km Rad / 10 km Laufen)"
  //      wäre "( Schwimmen / Rad / Laufen)". Eine Klammer ohne Maßzahl
  //      bleibt: "(ab Jahrgang 2015)" ist genau die Art Zusatz, die
  //      gemeint ist.
  //   2. Freistehende Maßzahlen außerhalb von Klammern.
  //   3. Was danach nur noch aus Füllwörtern und Zeichen besteht, ist
  //      kein Zusatz mehr - dann null.
  //
  // Danach bleibt "Brian Trail", "Berglauf auf den Lousberg",
  // "Fuchsburg Lauf (ab Jahrgang 2015)", "Walking", "Nordic Walking",
  // "Staffel" - und bei "Marathon", "21,1 km" oder "5 km Lauf" null.
  //
  // Das Feld selbst bleibt in events.json unangetastet: Die
  // Duplikat-Erkennung der Scraper braucht den vollen Text, und die
  // Strecken-Pille zeigt ihn als Tooltip.
  const CANONICAL_RACE_NAMES = {
    'marathon': 42.2,
    'halbmarathon': 21.1,
    'half marathon': 21.1,
    'halbmarathon (hm)': 21.1
  };

  // Eine Maßzahl: km, Meter, Höhenmeter, Stunden, Minuten - auch als
  // Produkt ("2x5 km", "5 × 5 km"), sonst bliebe das "2x" stehen.
  // "hm" VOR "m", sonst frisst "m" das h weg.
  // Der Bindestrich zwischen Zahl und Einheit muss mit: "400-m-Runde",
  // "4-Stunden-Lauf", "10-km-Strecke" schreiben die Quellen genauso oft
  // wie mit Leerzeichen.
  const MASSZAHL_RE = new RegExp(
    '(?:\\d{1,4}\\s*[x×]\\s*)?' +
    '\\d{1,5}(?:[.,]\\d+)?[-\\s]*\\+?[-\\s]*' +
    '(?:km|kilometer|hm|höhenmeter|hoehenmeter|m|meter|std|stunden?|h|min|minuten?)\\b',
    'gi');
  // Wörter, die allein keinen Zusatz ergeben ("ca.", "ab", "und").
  const FUELLWORT_RE = /\b(?:ca|circa|etwa|rund|ungefähr|ungefaehr|approx|ab|bis|und|oder|mit|je|pro|über|ueber|lang|kurz|mittel|strecke|distanz|lauf|run)\b\.?/gi;
  // Dieselben Wörter am ANFANG des Rests: Aus "6 km mit 15 Hindernissen"
  // wird sonst "mit 15 Hindernissen", aus "ca. 10.700 m, 25+ Hindernisse"
  // ein "ca., 25+ Hindernisse".
  const FUELLWORT_VORNE_RE = /^(?:(?:ca|circa|etwa|rund|ungefähr|ungefaehr|approx|mit|und|oder|ab|bis|je|pro|über|ueber)\b\.?[\s,;:/–—-]*)+/i;

  function wettbewerbZusatz(label) {
    let rest = String(label || '');
    // 1. Klammern mit Maßzahl ganz weg.
    rest = rest.replace(/\(([^()]*)\)/g, (ganz, innen) => {
      MASSZAHL_RE.lastIndex = 0;
      return MASSZAHL_RE.test(innen) ? ' ' : ganz;
    });
    // 2. Freistehende Maßzahlen.
    rest = rest.replace(MASSZAHL_RE, ' ');
    // 3. Aufräumen: leere Klammern, verwaiste Satzzeichen, Ränder.
    rest = rest
      .replace(/\(\s*[-–—,;:/.+]*\s*\)/g, ' ')
      .replace(/\s{2,}/g, ' ')
      // Satzzeichen, vor denen jetzt nichts mehr steht.
      .replace(/(^|[\s(])[,;:.]+\s*/g, '$1')
      .replace(/\s+([,;:.])/g, '$1')
      .replace(/\s*([/|·])\s*(?=[/|·]|$)/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s\-–—,;:/.|·]+|[\s\-–—,;:/.|·]+$/g, '')
      .trim();
    rest = rest.replace(FUELLWORT_VORNE_RE, '').trim();
    // Eine Klammer, die jetzt den ganzen Rest ausmacht, verliert sie:
    // aus "5.555 m (Berglauf auf den Lousberg)" wird "Berglauf auf den
    // Lousberg", nicht "(Berglauf auf den Lousberg)".
    const nurKlammer = /^\(([^()]*)\)$/.exec(rest);
    if (nurKlammer) rest = nurKlammer[1].trim();
    return rest;
  }

  function displayWettbewerb(e) {
    const label = (e.wettbewerb || '').trim();
    if (!label) return null;
    const km = e.laenge_km;

    // Kanonischer Name, der genau die gespeicherte Länge bezeichnet?
    const canonical = CANONICAL_RACE_NAMES[label.toLowerCase()];
    if (canonical != null && km != null && Math.abs(canonical - Number(km)) <= 0.5) return null;

    const zusatz = wettbewerbZusatz(label);
    if (!zusatz) return null;
    // Bleibt nach Abzug der Füllwörter noch ein Wort übrig?
    const kern = zusatz.replace(FUELLWORT_RE, ' ').replace(/[\s.,;:\-–|~()/]+/g, '');
    if (!kern) return null;
    // Wiederholt der Zusatz nur die Sportart oder die Kategorie, die in
    // ihren eigenen Spalten stehen? Dann ist er keine Zusatzinformation.
    const gleich = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
    if (gleich(zusatz, e.art1) || gleich(zusatz, e.art2)) return null;
    // Auch ein kanonischer Name kann erst nach dem Kürzen sichtbar
    // werden ("42,2 km Marathon" -> "Marathon").
    const kanonisch = CANONICAL_RACE_NAMES[zusatz.toLowerCase()];
    if (kanonisch != null && km != null && Math.abs(kanonisch - Number(km)) <= 0.5) return null;
    return zusatz;
  }

  // ---------- Datum und Länge ----------

  function formatDate(iso, lang) {
    return EF.formatDate(iso, lang);
  }

  function formatRange(start, end, lang) {
    if (start === end) return formatDate(start, lang);
    return `${formatDate(start, lang)} – ${formatDate(end, lang)}`;
  }

  // Dasselbe für die Tabelle und die Detail-Box: Ein mehrtägiges Rennen
  // steht in ZWEI Zeilen - Anfangsdatum samt Gedankenstrich, Enddatum
  // darunter. Vorher brach die Zelle dort um, wo gerade Platz war
  // ("18 Sep 2026 – 20" / "Sep 2026", vom Nutzer gemeldet). Ein <br>
  // statt zweier Blöcke, damit `.cell-clamp` (zwei Zeilen) weiter greift
  // und die Zeilenhöhe von 52 px stimmt.
  // Die Textfassung oben bleibt für Melde-Dialog und Teilen-Text - dort
  // wird der Rückgabewert escaped, ein <br> stünde als Zeichenfolge da.
  // `weekday`: mit Wochentag davor ("So 27.09.2026") - die Tabelle seit
  // dem 21.09.2026 (Vorlage des Nutzers).
  function formatRangeHtml(start, end, lang, weekday) {
    const f = weekday ? EF.formatDateWeekday : formatDate;
    if (start === end) return escapeHtml(f(start, lang));
    return `${escapeHtml(f(start, lang))} –<br>${escapeHtml(f(end, lang))}`;
  }
  // Dasselbe für ein EVENT: ein vorläufiger Termin (datum_vorlaeufig)
  // steht als "Juni 2027*", ohne Tag.
  function formatEventRangeHtml(e, lang, weekday) {
    if (e.datum_vorlaeufig) {
      return escapeHtml(EF.formatMonthYear(e.datum_start, lang)) + vorlaeufigStern(lang);
    }
    return formatRangeHtml(e.datum_start, e.datum_ende, lang, weekday);
  }

  // Was in der Spalte "Länge" und in der Box steht. Nicht jedes Rennen
  // hat eine Strecke: ein 24-Stunden-Lauf ist über die ZEIT begrenzt,
  // gelaufen wird so weit man kommt. Solche Einträge tragen `dauer_h`
  // statt `laenge_km` und zeigen "24 h".
  //
  // Eine bekannte Distanz hat dabei VORRANG, auch wenn beide Felder
  // gesetzt sind: Beim "24h Mad Chicken Run | Marathon, 42 km" ist das
  // "24h" der Name der Veranstaltung, die Zeile selbst aber eine feste
  // 42-km-Strecke. Sie als "24 h" anzuzeigen würde die Distanz
  // verschlucken.
  // ---------- Triathlon: die Länge ist ein Format ----------

  // Vom Nutzer am 21.09.2026 vorgegeben - erst "Sprint, Kurz, Olympisch,
  // 70.3, 140.6", dann als Bild die sechs Kategorien, die die Liste
  // "genau so" führen soll: Super-Sprint, Sprint, Olympisch,
  // Mitteldistanz (70.3), Langstrecke (140.6), Ultra-Triathlon. Die
  // Normdistanzen dahinter (DTU-Sportordnung, World Triathlon, Ironman):
  //   Super-Sprint   250-500 m / 6,5-13 km / 1,7-3,5 km  (~9-17 km)
  //   Sprint         500-750 m / 18-22 km / 4,5-5,5 km   (~25,75 km)
  //   Olympisch      1,5 / 40 / 10 km = 51,5 km ("Kurz-"/"Standarddistanz")
  //   Mitteldistanz  1,9 / 90 / 21,1 km = 113 km = 70.3 Meilen
  //   Langstrecke    3,8 / 180 / 42,2 km = 226 km = 140.6 Meilen
  //   Ultra          Vielfache der Langstrecke (Double 452 km, Triple, Deca)
  // Die Kilometerzahl - die Summe der Teilstrecken, Datenregel 15 - bleibt
  // in events.json, sie entscheidet Filter und Sortierung; ANGEZEIGT wird
  // das Format. Zwei Quellen, in dieser Reihenfolge:
  // 1. Das Wettbewerbs-Label des Veranstalters ("Kurzdistanz" ist die
  //    Olympische Distanz, "Supersprint" der Super-Sprint).
  // 2. Sonst die Summe (Regel des Nutzers, 21.09.2026: "alles, was weniger
  //    als ein Sprint ist, ist Super-Sprint, alles über der 140.6 ist
  //    Ultra"): unter 23 km Super-Sprint - 23 km ist der kleinste
  //    Sprint der DTU-Sportordnung (0,5 / 18 / 4,5), darunter liegen
  //    Schnupper-, Einsteiger-, Fitnessdistanzen -, bis 40 km Sprint (auch
  //    Volks- und Jedermann), bis 80 km Olympisch, bis 160 km
  //    Mitteldistanz, bis 230 km Langstrecke (226 km plus Spielraum für
  //    die Vermessung), darüber Ultra. Das sind GRENZEN zwischen den
  //    Formaten, keine Toleranzen um die Normdistanzen herum, weil
  //    deutsche Veranstaltungen abweichen (Moritzburgs Langdistanz hat
  //    218,8 km, ein Cross-Triathlon 41,5 km) - dieselben Grenzen wie die
  //    Kategorien in filters.js, damit Filter und Spalte dasselbe sagen.
  // Swimrun und Quadrathlon kennen diese Formate nicht (ein 40-km-Swimrun
  // ist kein "Olympisch"): dort zählt nur das Label, sonst die Kilometer.
  const TRIATHLON_FORMATE = {
    supersprint: { rang: 0, de: 'Super-Sprint',         en: 'Super sprint' },
    sprint:      { rang: 1, de: 'Sprint',               en: 'Sprint' },
    olympisch:   { rang: 2, de: 'Olympisch',            en: 'Olympic' },
    mittel:      { rang: 3, de: 'Mitteldistanz (70.3)', en: 'Middle distance (70.3)' },
    lang:        { rang: 4, de: 'Langstrecke (140.6)',  en: 'Long distance (140.6)' },
    ultra:       { rang: 5, de: 'Ultra-Triathlon',      en: 'Ultra triathlon' }
  };
  // Die Regel selbst (Label, Schwimmen, Summe) wohnt seit dem 21.09.2026
  // in filters.js (EF.triathlonFormat): Dort entscheidet sie auch den
  // FILTER "Länge" beim Triathlon, damit Spalte und Filter dasselbe
  // sagen - vorher rechnete der Filter nur mit den Kilometern, und drei
  // Zeilen zeigten ein Format, das ihre Filterkategorie nicht teilte
  // (Datenregel 21). Hier bleiben nur die Anzeigenamen der Formate.
  const triathlonFormat = (e) => EF.triathlonFormat(e);

  // "70.3" und "140.6" sind Triathlon-Marken; ein Duathlon über die
  // Mittel- oder Langdistanz (Spreewald: 19 km Laufen / 84 km Rad / 5 km
  // Laufen) heißt "Mitteldistanz" bzw. "Langstrecke" ohne den Zusatz.
  const DUATHLON_NAMEN = {
    mittel: { de: 'Mitteldistanz', en: 'Middle distance' },
    lang: { de: 'Langstrecke', en: 'Long distance' },
    ultra: { de: 'Ultra-Duathlon', en: 'Ultra duathlon' }
  };
  function formatName(key, lang, e) {
    const sprache = lang === 'en' ? 'en' : 'de';
    if (e && e.art2 === 'Duathlon' && DUATHLON_NAMEN[key]) return DUATHLON_NAMEN[key][sprache];
    return TRIATHLON_FORMATE[key][sprache];
  }

  // `opts.mitKm`: "Kurz (51,5 km)" - für den Fakt in der Box und den
  // Teilen-Text; Tabelle und Pillen zeigen nur das Format.
  function formatLength(e, lang, opts) {
    const format = triathlonFormat(e);
    if (format) {
      const name = formatName(format, lang, e);
      return opts && opts.mitKm && e.laenge_km != null
        ? `${name} (${EF.formatKm(e.laenge_km, lang)})` : name;
    }
    if (e.laenge_km != null) return EF.formatKm(e.laenge_km, lang);
    if (e.dauer_h != null && !Number.isNaN(Number(e.dauer_h))) {
      return EF.formatHours(e.dauer_h, lang);
    }
    return ohneMasszahl(e, lang);
  }

  // Was die Länge-Spalte ohne Distanz und Dauer zeigt:
  // - Backyard Ultra ohne Zeitbegrenzung: "Open End" (vom Nutzer am
  //   13.10.2026: "die Distanz kann unendlich sein"). Der Lauf endet, wenn
  //   nur noch eine Person weiterläuft; die Runde (6,706 km) ist keine
  //   Länge (siehe clear_backyard_lap_km()).
  // - Ein Berglauf, dessen Veranstalter nur die Höhenmeter nennt
  //   ("1.000hm", Staufenlauf Dornbirn): das Feld `hoehenmeter`.
  // - sonst "–".
  function ohneMasszahl(e, lang) {
    if (e.art2 === 'Backyard Ultra') return 'Open End';
    if (e.hoehenmeter != null && !Number.isNaN(Number(e.hoehenmeter))) {
      return `${EF.formatInt(e.hoehenmeter, lang)}hm`;
    }
    return EF.formatKm(null, lang);
  }

  // Dasselbe als HTML, mit dem Sternchen einer Vorjahres-Strecke - für
  // Tabelle, Box und Pillen. Wer den Text escapen muss (Teilen,
  // Kalender), nimmt formatLength() und die Zeile detail_strecke_vorlaeufig.
  function formatLengthHtml(e, lang, opts) {
    return escapeHtml(formatLength(e, lang, opts)) + streckeStern(e, lang);
  }

  // ---------- Die Kennung eines Events ----------

  // Dateiname der fertigen .ics-Datei. **Muss mit ics_dateiname() in
  // scripts/build_ics.py übereinstimmen** - sonst zeigt der Knopf auf
  // eine Datei, die es nicht gibt. scripts/test_scraper_lib.py prüft
  // beide Umsetzungen gegeneinander (schneidet die vier Funktionen aus
  // DIESER Datei und lässt sie in node laufen), also beim Ändern immer
  // beide anfassen.
  //
  // Aufbau: <datum>-<name>-<distanz>-<ort>.ics. Der Ort gehört dazu, weil
  // Name + Datum + Distanz nicht eindeutig sein MÜSSEN: Zweimal stand
  // dieselbe Strecke unter zwei Orten in den Daten (Königsforst-Marathon,
  // dann "TEAG - Legend of Cross - Mühlberg" unter Mühlberg und Drei
  // Gleichen) - beide Male ein Verortungsfehler, beide inzwischen
  // zusammengeführt, und am 21.09.2026 gab es kein solches Paar mehr.
  // Der Ort bleibt trotzdem im Namen: Der nächste Datenlauf bringt den
  // nächsten Fall, und ein Dateiname, der sich mit jeder Bereinigung
  // ändert, wäre für geteilte Links und Kalender schlimmer als ein
  // überflüssiger Ortsteil.
  function icsSlug(text) {
    return (text || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/^-+|-+$/g, '');
  }

  // Sprachunabhängig, bewusst NICHT über EF.formatKm: Dateiname und Slug
  // müssen in DE und EN gleich sein, sonst zeigt ein geteilter Link ins
  // Leere.
  function icsMasszahl(e) {
    if (e.laenge_km != null) {
      return `${(Math.round(Number(e.laenge_km) * 10) / 10)}km`.replace('.', '-');
    }
    if (e.dauer_h != null) {
      return `${(Math.round(Number(e.dauer_h) * 10) / 10)}h`.replace('.', '-');
    }
    return 'x';
  }

  // Die dauerhafte Kennung eines Events: Datum, Name, Maßzahl, Ort.
  // Zwei Dinge hängen daran, deshalb steht sie nur EINMAL hier:
  //   - der Name der Kalenderdatei (icsFileName, muss zu build_ics.py
  //     passen - test_scraper_lib.py prüft beide gegeneinander),
  //   - der Link auf ein einzelnes Event (?event=…, siehe teileEvent).
  // Eine ID in events.json gibt es nicht, und eine laufende Nummer wäre
  // wertlos: Sie verschiebt sich, sobald ein Event dazukommt oder ein
  // vergangenes wegfällt - ein geteilter Link zeigte dann auf ein
  // fremdes Rennen.
  function eventSlug(e) {
    const teile = [e.datum_start || 'ohne-datum', icsSlug(e.name), icsMasszahl(e)];
    const ort = icsSlug(e.standort);
    if (ort) teile.push(ort);
    return teile.join('-');
  }

  function icsFileName(e) {
    return eventSlug(e) + '.ics';
  }

  // Der Link auf genau dieses Event - immer auf die LISTE, auch von der
  // Karte aus (nur sie kennt ?event=). Absolut, damit er in einer
  // Nachricht anklickbar ist.
  function eventLink(e) {
    const basis = new URL('events.html', global.location.href);
    basis.search = '';
    basis.hash = '';
    return `${basis.toString()}?event=${encodeURIComponent(eventSlug(e))}`;
  }

  // ---------- Kurzmeldung (Toast) ----------

  // Kurz aufpoppende Rückmeldung, mittig unten. Das Element entsteht
  // beim ersten Aufruf - die Seiten müssen es nicht vorhalten.
  let toastEl = null;
  let toastTimer = null;
  function showToast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      toastEl.hidden = true;
      document.body.appendChild(toastEl);
    }
    global.clearTimeout(toastTimer);
    toastEl.textContent = text;
    toastEl.hidden = false;
    // Ein Bildaufbau muss zwischen hidden=false und der Klasse liegen,
    // sonst gibt es keinen Übergang, sondern einen Sprung.
    global.requestAnimationFrame(() => toastEl.classList.add('visible'));
    toastTimer = global.setTimeout(() => {
      toastEl.classList.remove('visible');
      toastTimer = global.setTimeout(() => { toastEl.hidden = true; }, 220);
    }, 1800);
  }

  // Kopieren mit Rückfallweg: `navigator.clipboard` braucht einen
  // sicheren Kontext (https oder localhost). Ohne den hilft ein
  // unsichtbares Textfeld samt execCommand - alt, aber es funktioniert
  // überall.
  function kopiereInAblage(text, t) {
    if (navigator.clipboard && global.isSecureContext !== false) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(t('share_event_done')))
        .catch(() => showToast(t('share_fail')));
      return;
    }
    try {
      const feld = document.createElement('textarea');
      feld.value = text;
      feld.setAttribute('readonly', '');
      feld.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(feld);
      feld.select();
      const ok = document.execCommand('copy');
      feld.remove();
      showToast(ok ? t('share_event_done') : t('share_fail'));
    } catch (err) {
      showToast(t('share_fail'));
    }
  }

  // ---------- Ein einzelnes Event teilen ----------
  //
  // Geteilt wird ein LINK auf genau dieses Event plus die Angaben, die
  // in der Box stehen - kein PDF und kein Bild. Gründe, der Reihe nach:
  //
  //   - Die Box enthält eine Handvoll Fakten und zwei Links. Wer den
  //     Link antippt, landet genau hier: mit "Zum Kalender hinzufügen",
  //     der Veranstalter-Seite und der Karte daneben. Ein PDF kann das
  //     alles nicht, und es veraltet - verlegt der Veranstalter das
  //     Rennen, ist das PDF für immer falsch.
  //   - `navigator.share()` öffnet den Teilen-Dialog des Geräts.
  //     Damit funktionieren WhatsApp, iMessage, Mail, Signal, Notizen
  //     und AirDrop auf einmal, ohne dass die Seite einen einzigen
  //     Dienst kennen muss.
  //   - Ein PDF bräuchte eine Bibliothek (jsPDF o. Ä., ~150-400 KB) für
  //     ein schlechteres Ergebnis. Wo ein PDF sinnvoll wäre: die ganze
  //     gefilterte Liste als Saisonplan - das ist eine andere Funktion,
  //     und dafür reicht später ein Druck-Stylesheet (der Browser
  //     schreibt daraus selbst ein PDF).
  //
  // Ohne `navigator.share` (Firefox am Rechner, Safari am Mac je nach
  // Version) wird Text + Link in die Ablage kopiert.

  // Die Angaben aus der Box, in der Reihenfolge, in der sie dort stehen.
  function eventShareText(e, ctx) {
    const { tv, lang } = ctx;
    const zeilen = [
      e.name,
      `${EF.formatEventDate(e, lang)} · ${tv('standort', e.standort)}, ${tv('land', e.land)}`,
      `${tv('art1', e.art1)}${e.art2 ? ' / ' + tv('art2', e.art2) : ''} · ${formatLength(e, lang, { mitKm: true })}`
    ];
    const wb = displayWettbewerb(e);
    if (wb) zeilen.splice(2, 0, wb);
    if (e.gedaechtnis) zeilen.push(ctx.t('detail_strecke_vorlaeufig'));
    return zeilen.join('\n');
  }

  function teileEvent(e, ctx) {
    const url = eventLink(e);
    const text = eventShareText(e, ctx);
    if (global.EnduranceStats) global.EnduranceStats.event('teilen', { art: navigator.share ? 'dialog' : 'kopie', ev: e.name, sp: e.art1 });
    if (navigator.share) {
      // Bricht jemand den Dialog ab, kommt ein AbortError - das ist
      // keine Panne und darf keine Meldung auslösen.
      navigator.share({ title: e.name, text, url }).catch((err) => {
        if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
        kopiereInAblage(text + '\n' + url, ctx.t);
      });
      return;
    }
    kopiereInAblage(text + '\n' + url, ctx.t);
  }

  // ---------- Zum Kalender hinzufügen ----------

  // Alle Termine sind GANZTÄGIG. Startzeiten stehen in keiner Quelle
  // verlässlich (und wenn, dann pro Wettbewerb verschieden) - ein
  // ganztägiger Eintrag behauptet keine Uhrzeit, die wir nicht kennen.
  //
  // Ganztägige Termine enden im iCalendar-Format (RFC 5545) am FOLGETAG:
  // DTEND ist exklusiv. Dasselbe gilt für den dates-Parameter von Google
  // und startdt/enddt von Outlook. Ohne das +1 fehlt der letzte Tag.
  function calDatePlusDays(iso, tage) {
    const [j, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(j, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + tage);
    return dt.toISOString().slice(0, 10);
  }

  function calFields(e, ctx) {
    const { t, tv, lang } = ctx;
    const start = e.datum_start;
    const endeInklusiv = e.datum_ende && e.datum_ende > start ? e.datum_ende : start;
    const wb = displayWettbewerb(e);
    // Ein vorläufiger Termin trägt es im Titel: Der Kalendereintrag muss
    // einen Tag haben, aber niemand soll ihn für veröffentlicht halten.
    const titel = (wb ? `${e.name} – ${wb}` : e.name) + (e.datum_vorlaeufig ? ' ' + t('cal_vorlaeufig') : '');
    const zeilen = [
      `${t('detail_sportart')}: ${tv('art1', e.art1)}${e.art2 ? ' / ' + tv('art2', e.art2) : ''}`,
      `${t('detail_laenge')}: ${formatLength(e, lang, { mitKm: true })}`
    ];
    if (e.datum_vorlaeufig) zeilen.unshift(t('detail_vorlaeufig'));
    if (e.gedaechtnis) zeilen.push(t('detail_strecke_vorlaeufig'));
    if (e.veranstalter_url) zeilen.push(e.veranstalter_url);
    return {
      titel,
      ort: `${tv('standort', e.standort)}${e.land ? ', ' + tv('land', e.land) : ''}`,
      beschreibung: zeilen.join('\n'),
      start,
      endeExklusiv: calDatePlusDays(endeInklusiv, 1),
      url: e.veranstalter_url || ''
    };
  }

  function istIosGeraet() {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  }

  // Mac ohne Touch = Schreibtisch-macOS. Dort ist der Kalender die
  // Standard-App für .ics, das Öffnen lohnt also genauso.
  function istAppleGeraet() {
    return istIosGeraet() || /Mac/.test(navigator.userAgent || '');
  }

  function schliesseKalenderMenu(box) {
    const menu = box.querySelector('.cal-menu');
    const btn = box.querySelector('.cal-open-btn');
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function setupCalendarBox(box, e, ctx) {
    const btn = box.querySelector('.cal-open-btn');
    const menu = box.querySelector('.cal-menu');
    if (!btn || !menu) return;
    const f = calFields(e, ctx);
    const kompakt = (iso) => iso.replace(/-/g, '');

    box.querySelector('.cal-google').href =
      'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + `&text=${encodeURIComponent(f.titel)}`
      + `&dates=${kompakt(f.start)}/${kompakt(f.endeExklusiv)}`
      + `&details=${encodeURIComponent(f.beschreibung)}`
      + `&location=${encodeURIComponent(f.ort)}`;

    // Outlook.com deckt private Konten ab; Outlook für Arbeit/Schule
    // (outlook.office.com) versteht dieselbe Adresse und leitet um.
    box.querySelector('.cal-outlook').href =
      'https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent'
      + '&allday=true'
      + `&subject=${encodeURIComponent(f.titel)}`
      + `&startdt=${f.start}`
      + `&enddt=${f.endeExklusiv}`
      + `&body=${encodeURIComponent(f.beschreibung)}`
      + `&location=${encodeURIComponent(f.ort)}`;

    // Die .ics-Datei liegt fertig im Ordner kalender/ (erzeugt von
    // scripts/build_ics.py, eine je Event). Ein einfacher Link genügt -
    // und nur so kommt die Datei mit dem Inhaltstyp text/calendar vom
    // Server, den iOS braucht, um den Termin dem Kalender anzubieten.
    // Alles, was die Seite selbst erzeugte (Blob, data-URI, sogar eine
    // vom Service Worker erfundene Antwort), war für Safari ein Download.
    //
    // Bewusst OHNE download-Attribut: das würde Safari das Übergeben an
    // den Kalender wieder verbieten. Der Pfad ist relativ - Liste und
    // Karte liegen im selben Ordner wie kalender/.
    box.querySelector('.cal-ics').href = `kalender/${icsFileName(e)}`;
    const noteEl = box.querySelector('.cal-note');
    if (noteEl) noteEl.textContent = ctx.t(istAppleGeraet() ? 'cal_note_apple' : 'cal_note');

    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const offen = !menu.hidden;
      menu.hidden = offen;
      btn.setAttribute('aria-expanded', offen ? 'false' : 'true');
      // Der Knopf steht unten in der Box; in einer scrollenden Box
      // (Blatt in der Liste, Box auf der Handy-Karte) klappte das Menü
      // unter den Rand auf und war unsichtbar (18.10.2026) - also ins
      // Bild holen. "nearest" bewegt nichts, wenn es schon zu sehen ist.
      if (!offen && menu.scrollIntoView) {
        const ruhig = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        menu.scrollIntoView({ block: 'nearest', behavior: ruhig ? 'auto' : 'smooth' });
      }
    });
    menu.addEventListener('click', () => schliesseKalenderMenu(box));

    // Klick daneben oder Escape schließt das Menü - EIN Zuhörer für alle
    // Boxen der Seite, nur einmal angemeldet (render() baut die Box bei
    // jedem Klick neu, sonst sammelten sich die Zuhörer an).
    if (!setupCalendarBox.listenersAttached) {
      setupCalendarBox.listenersAttached = true;
      document.addEventListener('click', (ev) => {
        document.querySelectorAll('.detail-panel').forEach((b) => {
          const m = b.querySelector('.cal-menu');
          if (!m || m.hidden) return;
          if (m.contains(ev.target) || b.querySelector('.cal-open-btn').contains(ev.target)) return;
          schliesseKalenderMenu(b);
        });
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        document.querySelectorAll('.detail-panel').forEach(schliesseKalenderMenu);
      });
    }
  }

  // ---------- Die Box ----------

  // ---------- Sportart-Icons ----------
  //
  // Ein Strich-Icon je Sportart, in der Tabelle vor der Sportart und
  // im Abzeichen der Box (Vorlage des Nutzers, 21.09.2026). Inline-SVG
  // statt Bilddateien: kein weiterer Abruf, färbbar über currentColor,
  // und die Liste zeichnet 200 Zeilen als EINEN String - ein <img> je
  // Zeile wäre ein Abruf je Zeile.
  const SPORT_SVG = {
    Laufen: '<circle cx="15" cy="4.5" r="2"/><path d="M9.5 20.5l2.5-5 3 2.5 1-4M6.5 19l3-5.5L8 11l2.5-3.5 4 1.5 1.5 3 3 1"/>',
    Schwimmen: '<circle cx="16.5" cy="6" r="2"/><path d="M4 12l3.5-2.5 3 2.5 3-2.5 2 1.5"/><path d="M2 18c1.7 1.3 3.3 1.3 5 0s3.3-1.3 5 0 3.3 1.3 5 0 3.3-1.3 5 0"/><path d="M8 12l1-4.5 4-1 2 3"/>',
    Fahrrad: '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M5.5 17l4.5-9h3l4.5 9M10 8h3.5M13.5 8l2.5 4"/>',
    Triathlon: '<circle cx="12" cy="4" r="1.8"/><path d="M12 6v5l-3 4M12 11l3 4M5 20h14M8 17.5l-1.5 2.5M16 17.5l1.5 2.5"/>'
  };
  // Die CSS-Klasse der Sportart (sport-laufen …): färbt das Abzeichen der
  // Box, die Marker-Nadeln und die Legende der Karte über die Variablen
  // --sport-<art> aus site.css. Unbekannte Sportart -> Laufen.
  const SPORT_KLASSE = { Laufen: 'laufen', Schwimmen: 'schwimmen', Fahrrad: 'fahrrad', Triathlon: 'triathlon' };
  function sportClass(art1) {
    return 'sport-' + (SPORT_KLASSE[art1] || 'laufen');
  }

  function sportIcon(art1, size) {
    const pfad = SPORT_SVG[art1] || SPORT_SVG.Laufen;
    const px = size || 16;
    return `<svg class="sport-icon" viewBox="0 0 24 24" width="${px}" height="${px}" fill="none"`
      + ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
      + ` aria-hidden="true">${pfad}</svg>`;
  }

  // Das Charity-Symbol: ein Herz mit Kontur, wie alle Symbole der Seite
  // (1,8 px Strich, runde Enden, Inline-SVG - kein <img> je Zeile).
  // Es steht in der Tabelle hinter dem Namen und in der Detail-Box als
  // eigenes Abzeichen neben dem Sport-Abzeichen. Vom Nutzer am
  // 21.09.2026 gewünscht: "Ich würde die Charity Events irgendwie gerne
  // alle markieren in der Zeile mit einem Icon."
  const CHARITY_PFAD = '<path d="M12 20s-7-4.5-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 15.5 12 20 12 20z"/>';
  // Das Zeichen am nicht offiziellen Marathon: eine Stoppuhr mit Strich -
  // "nicht auf Zeit". Konturicon mit 1,8 px wie alle Symbole der Seite.
  const INOFFIZIELL_SVG = '<svg class="inoffiziell-icon" viewBox="0 0 24 24" width="15" height="15" fill="none"'
    + ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="13" r="7.5"/><path d="M10 3h4M12 3v2.5M12 13V9.5M4 4l16 18"/></svg>';

  function charityIcon(size) {
    const px = size || 15;
    return `<svg class="charity-icon" viewBox="0 0 24 24" width="${px}" height="${px}" fill="none"`
      + ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
      + ' aria-hidden="true">' + CHARITY_PFAD + '</svg>';
  }

  const FACT_SVG = {
    ort: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    strecke: '<path d="M4 17c3-6 5-6 8 0s5 6 8 0"/><circle cx="4" cy="17" r="1.5"/><circle cx="20" cy="17" r="1.5"/>',
    kategorie: '<path d="M20 12l-8 8-9-9V4h7l10 8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
    veranstalter: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    entfernung: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2.2 5.3-5.3 2.2 2.2-5.3z"/>'
  };
  function factIcon(key) {
    return `<span class="fact-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none"`
      + ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
      + `${FACT_SVG[key]}</svg></span>`;
  }
  const MAP_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>';
  const LIST_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  const EXT_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6"/></svg>';
  // Das Instagram-Zeichen als Kontur wie alle Symbole der Seite (1,8 px,
  // runde Enden) - inline, nichts wird von Instagram geladen.
  const INSTA_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/>'
    + '<circle cx="17.3" cy="6.7" r="0.9" fill="currentColor" stroke="none"/></svg>';
  const CARET_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  // Der Veranstalter als Hostname ohne "www." - "kraichgaulauf.de"
  // statt der ganzen Adresse. Der Link selbst bleibt vollständig.
  function hostVon(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
  }

  // Der Schlüssel einer VERANSTALTUNG: Name + Starttag + Ort, klein
  // geschrieben. Die Liste fasst damit ihre Zeilen zusammen, die Karte
  // setzt je Schlüssel EINEN Punkt (vom Nutzer am 21.09.2026 gewünscht:
  // "eine Veranstaltung soll auch immer ein Punkt sein auf der Karte"),
  // und die Box sucht damit ihre Strecken-Pillen (siblings). EIN
  // Schlüssel für alle drei - sonst zählte die Karte anders als die Liste.
  // Die Regel selbst wohnt seit dem 30.09.2026 in filters.js (EF.groupKey),
  // weil auch die Startseite damit zählt; hier bleibt der Name für Liste
  // und Karte. Ohne EF (alter Cache-Stand) dieselbe Formel als Rückfall.
  function groupKey(e) {
    if (EF && EF.groupKey) return EF.groupKey(e);
    return `${(e.name || '').toLowerCase()}|${e.datum_start}|${(e.standort || '').toLowerCase()}`;
  }

  // ---------- Serien: eine Veranstaltung, mehrere Termine ----------
  //
  // Seit dem 06.10.2026 fasst EF.groupKey eine Laufserie (gleicher Name
  // und Ort, Termine höchstens 100 Tage auseinander, siehe EF.markSerien)
  // zu EINER Veranstaltung zusammen - die Ismaninger Winterlaufserie mit
  // 13 km, 17 km und Halbmarathon an drei Sonntagen. Dann zeigt die
  // zusammengefasste Zeile die SPANNE der Termine, die Pillen in der Box
  // tragen das Datum vor der Länge, und das Popup der Karte nennt
  // ebenfalls die Spanne.
  function istSerie(rows) {
    const tage = new Set();
    rows.forEach(e => { if (e.datum_start) tage.add(e.datum_start); });
    return tage.size > 1;
  }
  function serienSpanne(rows) {
    let start = null, ende = null;
    rows.forEach(e => {
      if (e.datum_start && (!start || e.datum_start < start)) start = e.datum_start;
      const bis = e.datum_ende || e.datum_start;
      if (bis && (!ende || bis > ende)) ende = bis;
    });
    return { start, ende };
  }
  // Die zusammengefasste Zeile der Liste: zwei Zeilen wie bei einem
  // mehrtägigen Rennen ("So 13.12.2026 –" / "So 21.02.2027"); ohne Serie
  // das Datum der ersten Zeile wie bisher.
  function formatGroupDateHtml(rows, lang, weekday) {
    if (!istSerie(rows)) return formatEventRangeHtml(rows[0], lang, weekday);
    const { start, ende } = serienSpanne(rows);
    return formatRangeHtml(start, ende, lang, weekday);
  }
  // Dasselbe als Text (Popup der Karte).
  function formatGroupDate(rows, lang) {
    if (!istSerie(rows)) return EF.formatEventDate(rows[0], lang);
    const { start, ende } = serienSpanne(rows);
    return `${formatDate(start, lang)} – ${formatDate(ende, lang)}`;
  }
  // "13.12." / "13 Dec" - vor der Länge auf der Pille einer Serie.
  function kurzDatum(iso, lang) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    if (lang === 'en') {
      return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    }
    return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
  }

  // Die Spanne der Längen einer Veranstaltung ("5–42,2km") für die
  // zusammengefasste Zeile der Liste und das Popup der Karte: Distanzen
  // haben Vorrang, sonst die Dauern der Zeitrennen (Datenregel 8). Ohne
  // Leerzeichen um den Gedankenstrich und ohne eines vor der Einheit -
  // die Spalte der Liste ist schmal, "5 – 42,2 km" bräuchte dort zwei
  // Zeilen (zum fehlenden Leerzeichen siehe EF.formatKm).
  // Die Formate der Triathlon-Zeilen einer Veranstaltung, nach Länge
  // geordnet und ohne Doppelte ("Sprint & Kurz") - oder null, wenn die
  // Zeilen keine Triathlons sind oder eine Zeile mit Länge kein Format
  // hat (Swimrun): dann gilt die Kilometer-Spanne wie überall. Zeilen
  // ganz ohne Angabe werden übergangen, wie bei der Spanne auch.
  function triathlonFormate(rows) {
    if (!rows.length || !rows.every(e => e.art1 === 'Triathlon')) return null;
    const formate = [];
    for (const e of rows) {
      const f = triathlonFormat(e);
      if (!f) {
        if (e.laenge_km != null || e.dauer_h != null) return null;
        continue;
      }
      if (!formate.includes(f)) formate.push(f);
    }
    if (!formate.length) return null;
    return formate.sort((a, b) => TRIATHLON_FORMATE[a].rang - TRIATHLON_FORMATE[b].rang || a.localeCompare(b));
  }
  // "Sprint & Olympisch", "Sprint, Olympisch & Mitteldistanz (70.3)" - so
  // hat der Nutzer die Angabe für den Munich Triathlon vorgegeben
  // ("Sprint & Kurzdistanz").
  function verbindeNamen(namen) {
    if (namen.length <= 1) return namen[0] || '–';
    return `${namen.slice(0, -1).join(', ')} & ${namen[namen.length - 1]}`;
  }

  function formatLengthSpan(rows, lang) {
    const formate = triathlonFormate(rows);
    if (formate) return verbindeNamen(formate.map(f => formatName(f, lang, rows[0])));
    const km = [];
    const stunden = [];
    rows.forEach(e => {
      if (e.laenge_km != null && !Number.isNaN(Number(e.laenge_km))) km.push(Number(e.laenge_km));
      else if (e.dauer_h != null && !Number.isNaN(Number(e.dauer_h))) stunden.push(Number(e.dauer_h));
    });
    const werte = km.length ? km : stunden;
    if (!werte.length) {
      const ohne = rows.map(e => ohneMasszahl(e, lang)).filter(t => t !== '–');
      return ohne.length && ohne.every(t => t === ohne[0]) ? ohne[0] : '–';
    }
    // Lauter Dauern bis eine Stunde: "40–60min". Reicht die Spanne über
    // eine Stunde hinaus, trägt jedes Ende seine Einheit ("40min–2h") -
    // "0,7–2h" sagt niemandem etwas (vom Nutzer am 18.10.2026 gemeldet).
    if (!km.length && werte.every(v => EF.minutenVon(v) != null)) {
      const min = werte.map(EF.minutenVon);
      const a = Math.min.apply(null, min), b = Math.max.apply(null, min);
      return a === b ? `${a}min` : `${a}–${b}min`;
    }
    if (!km.length && Math.min.apply(null, werte) < 1) {
      return `${EF.formatHours(Math.min.apply(null, werte), lang)}–${EF.formatHours(Math.max.apply(null, werte), lang)}`;
    }
    const einheit = km.length ? 'km' : 'h';
    const zahl = (v) => EF.formatNumber(v, lang, 1);
    const von = zahl(Math.min.apply(null, werte));
    const bis = zahl(Math.max.apply(null, werte));
    return von === bis ? `${von}${einheit}` : `${von}–${bis}${einheit}`;
  }
  // Die Spanne als HTML: EIN Sternchen, sobald eine der Strecken aus
  // dem Vorjahr stammt (zusammengefasste Zeile, Karten-Popup).
  function formatLengthSpanHtml(rows, lang) {
    const stern = rows.some(e => e && e.gedaechtnis) ? vorlaeufigStern(lang, 'strecke_vorlaeufig_kurz') : '';
    return escapeHtml(formatLengthSpan(rows, lang)) + stern;
  }

  // Die Strecken einer Veranstaltung als Pillen: nach Länge sortiert,
  // Zeitrennen dahinter, die gewählte hervorgehoben.
  function streckenPillen(e, ctx) {
    const geschwister = (ctx.siblings || []).slice();
    if (geschwister.length < 2) return '';
    const wert = x => x.e.laenge_km != null ? [0, Number(x.e.laenge_km)]
                    : x.e.dauer_h != null ? [1, Number(x.e.dauer_h)] : [2, 0];
    // Bei einer Serie (mehrere Termine, siehe istSerie) erst nach Datum,
    // dann nach Länge - und das Datum steht vor der Länge auf der Pille,
    // sonst wären "5km" am 29.11. und "5km" am 24.01. nicht zu
    // unterscheiden.
    const serie = istSerie(geschwister.map(x => x.e));
    geschwister.sort((a, b) => {
      if (serie && a.e.datum_start !== b.e.datum_start) return a.e.datum_start < b.e.datum_start ? -1 : 1;
      const va = wert(a), vb = wert(b);
      return va[0] - vb[0] || va[1] - vb[1];
    });
    const t = ctx.t;
    // Zwei Strecken mit demselben Format (Jedermann 500/20/5 und Sprint
    // 750/20/5 sind beide "Sprint") bekommen die Kilometer dazu - sonst
    // stünden zwei gleiche Pillen nebeneinander.
    const mitDatum = (x, text) => serie ? `${kurzDatum(x.e.datum_start, ctx.lang)} · ${text}` : text;
    const namen = geschwister.map(x => mitDatum(x, formatLength(x.e, ctx.lang)));
    const doppelt = new Set(namen.filter((n, i) => namen.indexOf(n) !== i));
    return `<div class="detail-section-title">${escapeHtml(t('detail_strecken_titel'))}</div>`
      + '<div class="detail-strecken" role="group">'
      + geschwister.map((x, i) => {
          const aktiv = x.e === e;
          const wb = displayWettbewerb(x.e);
          const beschriftung = doppelt.has(namen[i]) ? mitDatum(x, formatLength(x.e, ctx.lang, { mitKm: true })) : namen[i];
          return `<button type="button" class="strecke-pill${aktiv ? ' active' : ''}" data-idx="${x.idx}"`
            + `${aktiv ? ' aria-pressed="true"' : ''}${wb ? ` title="${escapeHtml(wb)}"` : ''}>${escapeHtml(beschriftung)}${streckeStern(x.e, ctx.lang)}</button>`;
        }).join('')
      + '</div>';
  }

  const SHARE_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/>'
    + '<path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>';
  const CAL_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"'
    + ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/></svg>';

  function renderEmpty(container, ctx) {
    container.innerHTML = `<div class="detail-empty">${escapeHtml(ctx.t('detail_empty'))}</div>`;
  }

  // ctx: { t, tv, lang, onReport?, onClose?, siblings?, onSelect?, mapLink?,
  //        listLink?, distanceText? }.
  // Gibt nichts zurück; die Knöpfe hängen an der Box selbst.
  //
  // Aufbau seit dem 21.09.2026 (Vorlage des Nutzers): das Datum groß
  // und zuerst, darunter "in 6 Tagen"; ein Abzeichen mit Sportart und
  // Kategorie; der Name; die STRECKEN der Veranstaltung als Pillen (nur
  // wenn es mehrere gibt - `siblings` sind die Zeilen derselben
  // Veranstaltung, `onSelect(idx)` wechselt); vier Fakten mit Symbol
  // (Ort, Strecke, Kategorie, Veranstalter); dann die Knöpfe, klar
  // gestuft: die Veranstalterseite als Hauptknopf, Kalender und Karte
  // daneben, "Fehler melden" als leiser Link. `mapLink` (Liste) ist die
  // Adresse der Karte mit diesem Event, `listLink` (Karte) die der Liste
  // mit diesem Event - je Seite gibt es nur den Knopf zur ANDEREN.
  // `distanceText` ("14 km") ersetzt den vierten Fakt (Veranstalter)
  // durch die Entfernung vom Ausgangspunkt (Vorlage der Karte); die
  // Veranstalterseite bleibt als Hauptknopf darunter.
  function render(container, e, ctx) {
    const { t, tv, lang } = ctx;
    const wb = displayWettbewerb(e);
    // Vorläufiger Termin: nur Monat und Jahr mit Sternchen, darunter
    // statt "in 6 Tagen" der Hinweis, dass der Tag nicht veröffentlicht ist.
    const relativ = e.datum_vorlaeufig ? t('detail_vorlaeufig') : EF.relativeDays(e.datum_start, lang);
    const mehrtaegig = e.datum_ende && e.datum_ende !== e.datum_start;
    const datumGross = e.datum_vorlaeufig
      ? escapeHtml(EF.formatMonthYear(e.datum_start, lang)) + vorlaeufigStern(lang)
      : mehrtaegig
        ? `${escapeHtml(EF.formatDateLong(e.datum_start, lang))} –<br>${escapeHtml(EF.formatDateLong(e.datum_ende, lang))}`
        : escapeHtml(EF.formatDateLong(e.datum_start, lang));
    const kategorie = `${tv('art1', e.art1)}${e.art2 ? ' · ' + tv('art2', e.art2) : ''}`;
    // NUR die Länge - "5,6km", nicht "5,6 km · 5.555 m (Berglauf auf den
    // Lousberg)". Vom Nutzer am 21.09.2026 entschieden, mit der
    // Begründung, die für die ganze Seite gilt: "Wir wollen nicht zu
    // viele Infos zeigen, weil das erhöht die chance, dass sie Infos
    // auch falsch sind." Das Wettbewerbs-Label ist die unzuverlässigste
    // Angabe, die wir haben (es kommt wörtlich aus dem Kalendereintrag
    // und wiederholte hier meist ohnehin die Distanz); wo es wirklich
    // etwas Eigenes sagt, steht es als Zusatz unter dem Namen in der
    // Liste und als Tooltip an der Strecken-Pille.
    // Bei einem Triathlon ist "die Länge" das FORMAT ("Super-Sprint"),
    // siehe formatLength/triathlonFormat.
    const strecke = formatLength(e, lang);
    // Das eigene Instagram-Konto großer Veranstaltungen (seit 27.10.2026,
    // vom Nutzer gewünscht): klein neben dem Veranstalter-Knopf. Gesetzt
    // nur, wenn die Veranstalterseite ein Konto des Events SELBST verlinkt
    // (scripts/instagram_konten.py) - nie der Verein oder ein Sponsor.
    const insta = /^[a-z0-9._]{1,30}$/.test(e.instagram || '') ? e.instagram : null;
    container.innerHTML = `
      <div class="detail-head">
        <div class="detail-head-text">
          <div class="detail-date">${datumGross}</div>
          ${relativ ? `<div class="detail-relative">${escapeHtml(relativ)}</div>` : ''}
        </div>
        <button type="button" class="detail-share event-share-btn"
                title="${escapeHtml(t('share_event'))}" aria-label="${escapeHtml(t('share_event'))}">${SHARE_SVG}</button>
        ${ctx.onClose ? `<button type="button" class="detail-share detail-close"
                title="${escapeHtml(t('detail_close'))}" aria-label="${escapeHtml(t('detail_close'))}">&#10005;</button>` : ''}
      </div>
      <div class="detail-badges">
        <div class="detail-badge ${sportClass(e.art1)}">${sportIcon(e.art1, 15)}<span>${escapeHtml(kategorie)}</span></div>
        ${e.charity ? `<div class="detail-badge detail-badge--charity" title="${escapeHtml(t('charity_titel'))}">${charityIcon(15)}<span>${escapeHtml(t('charity'))}</span></div>` : ''}
        ${e.inoffiziell ? `<div class="detail-badge detail-badge--inoffiziell">${INOFFIZIELL_SVG}<span>${escapeHtml(t('inoffiziell'))}</span></div>` : ''}
      </div>
      ${e.inoffiziell ? `<p class="detail-hinweis-inoffiziell">${escapeHtml(t('inoffiziell_titel'))}</p>` : ''}
      <h2>${escapeHtml(e.name)}</h2>
      ${streckenPillen(e, ctx)}
      <dl class="detail-grid">
        <div class="fact">${factIcon('ort')}<div><dt>${escapeHtml(t('detail_ort'))}</dt><dd>${escapeHtml(tv('standort', e.standort))},<br>${escapeHtml(tv('land', e.land))}</dd></div></div>
        <div class="fact">${factIcon('strecke')}<div><dt>${escapeHtml(t('detail_strecke'))}</dt><dd>${escapeHtml(strecke)}${streckeStern(e, lang)}</dd></div></div>
        <div class="fact">${factIcon('kategorie')}<div><dt>${escapeHtml(t('detail_kategorie'))}</dt><dd>${escapeHtml(kategorie)}</dd></div></div>
        ${ctx.distanceText
          ? `<div class="fact">${factIcon('entfernung')}<div><dt>${escapeHtml(t('detail_entfernung'))}</dt><dd>${escapeHtml(t('detail_entfernung_von', ctx.distanceText))}</dd></div></div>`
          : `<div class="fact">${factIcon('veranstalter')}<div><dt>${escapeHtml(t('detail_veranstalter'))}</dt><dd>${e.veranstalter_url
            ? `<a class="detail-host" href="${escapeHtml(e.veranstalter_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(hostVon(e.veranstalter_url))}</a>`
            : '–'}</dd></div></div>`}
      </dl>
      ${e.veranstalter_url || insta ? `<div class="detail-link-zeile">
        ${e.veranstalter_url ? `<a class="detail-link" href="${escapeHtml(e.veranstalter_url)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(t('detail_link'))}</span>${EXT_SVG}</a>` : ''}
        ${insta ? `<a class="detail-insta" href="https://www.instagram.com/${encodeURIComponent(insta)}/" target="_blank" rel="noopener noreferrer"
             title="${escapeHtml(t('detail_instagram', insta))}" aria-label="${escapeHtml(t('detail_instagram', insta))}">${INSTA_SVG}</a>` : ''}
      </div>` : ''}
      <div class="detail-actions">
        <div class="cal-box">
          <button type="button" class="cal-btn cal-open-btn" aria-expanded="false">
            ${CAL_SVG}<span>${escapeHtml(t('cal_btn'))}</span>${CARET_SVG}
          </button>
          <div class="cal-menu" hidden>
            <a class="cal-google" target="_blank" rel="noopener noreferrer">${escapeHtml(t('cal_google'))}</a>
            <a class="cal-outlook" target="_blank" rel="noopener noreferrer">${escapeHtml(t('cal_outlook'))}</a>
            <a class="cal-ics">${escapeHtml(t('cal_ics'))}</a>
            <div class="cal-note"></div>
          </div>
        </div>
        ${ctx.mapLink ? `<a class="cal-btn detail-map-btn" href="${escapeHtml(ctx.mapLink)}">${MAP_SVG}<span>${escapeHtml(t('detail_map'))}</span></a>` : ''}
        ${ctx.listLink ? `<a class="cal-btn detail-list-btn" href="${escapeHtml(ctx.listLink)}">${LIST_SVG}<span>${escapeHtml(t('detail_list'))}</span></a>` : ''}
      </div>
      ${ctx.onReport ? `<button type="button" class="report-btn report-open-btn">${escapeHtml(t('report_btn'))}</button>` : ''}
    `;
    container.querySelector('.event-share-btn').addEventListener('click', () => teileEvent(e, ctx));
    if (ctx.onReport) {
      container.querySelector('.report-open-btn').addEventListener('click', () => ctx.onReport(e));
    }
    if (ctx.onClose) {
      container.querySelector('.detail-close').addEventListener('click', () => ctx.onClose(e));
    }
    if (ctx.onSelect) {
      container.querySelectorAll('.strecke-pill').forEach(btn => {
        btn.addEventListener('click', () => ctx.onSelect(Number(btn.dataset.idx)));
      });
    }
    setupCalendarBox(container, e, ctx);
    // Besucherstatistik (stats.js): welche Veranstaltungen geöffnet werden
    // und wohin die Knöpfe führen. Ohne stats.js (lokal, abgeschaltet)
    // bleibt `stats` undefined, und nichts passiert.
    const stats = global.EnduranceStats;
    if (stats) {
      stats.event('detail', { ev: e.name, sp: e.art1 });
      container.querySelectorAll('.detail-link, .detail-host').forEach(a => {
        a.addEventListener('click', () => stats.event('veranstalter', { ev: e.name, sp: e.art1 }));
      });
      [['.cal-ics', 'ics'], ['.cal-google', 'google'], ['.cal-outlook', 'outlook']].forEach(([sel, art]) => {
        const a = container.querySelector(sel);
        if (a) a.addEventListener('click', () => stats.event('kalender', { art, ev: e.name, sp: e.art1 }));
      });
    }
  }

  global.EnduranceDetail = {
    I18N,
    render,
    renderEmpty,
    displayWettbewerb,
    formatRange,
    formatRangeHtml,
    formatEventRangeHtml,
    formatLength,
    triathlonFormat,
    eventSlug,
    icsFileName,
    icsMasszahl,
    eventLink,
    eventShareText,
    teileEvent,
    showToast,
    kopiereInAblage,
    sportIcon,
    sportClass,
    charityIcon,
    hostVon,
    groupKey,
    istSerie,
    formatGroupDateHtml,
    formatGroupDate,
    formatLengthSpan,
    formatLengthSpanHtml,
    formatLengthHtml,
    streckeStern
  };
})(typeof window !== 'undefined' ? window : globalThis);
