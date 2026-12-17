// Die Filter-Bedienelemente von events.html UND karte.html: die
// Spalten-/Filterknöpfe mit ihrem schwebenden Panel (Name, Datum, Land,
// Stadt/Ort mit Umkreissuche, Sportart, Kategorie, Länge).
//
// Warum ausgelagert: Auf der Karte ließen sich Filter nur ansehen und
// wegnehmen, gesetzt wurden sie ausschließlich in der Liste. Beide Seiten
// zeigen jetzt dieselben Knöpfe und dasselbe Panel - einmal gebaut, nicht
// zweimal nachgebaut. Der Filterzustand selbst und die Regeln, was ein
// Filter bedeutet, stehen in filters.js; hier ist nur die Bedienung.
//
// Anbindung: EnduranceFilterUI.create({ state, getEvents, t, tv, getLang,
// onChange, setOrigin }) gibt einen Bedienteil zurück. `onChange` ruft die
// Seite auf ihre Art neu auf (Liste: Tabelle, Karte: Marker), `setOrigin`
// ist optional und darf mehr tun als den Ausgangspunkt zu setzen.
// Dazu gehört die Mastersuche (buildSearch) - EIN Feld über Name,
// Wettbewerb und Ort, ebenfalls auf beiden Seiten.
//
// Das Panel folgt seinem Knopf beim Scrollen und schließt sich NICHT
// (siehe folgeDemKnopf) - das war auf 390 px nötig, sonst ließ sich der
// Stadt/Ort-Filter gar nicht öffnen.
(function (global) {
  'use strict';

  const EF = global.EnduranceFilters;

  // Texte der Panels und die Spaltennamen, die beide Seiten brauchen.
  // Jede Seite mischt sie in ihr eigenes I18N-Objekt (Object.assign),
  // damit t() unverändert funktioniert.
  const I18N = {
    de: {
      // Die Mastersuche (buildSearch) - auf beiden Seiten.
      suche_platzhalter: 'Event oder Ort suchen',
      suche_leeren: 'Suche leeren',
      vorschlag_liste: 'Vorschläge',
      vorschlag_serie: (n) => n === 1 ? '1 Veranstaltung' : n + ' Veranstaltungen',
      vorschlag_ort: (n) => n === 1 ? '1 Veranstaltung am Ort' : n + ' Veranstaltungen am Ort',
      vorschlag_umkreis: (km) => 'Umkreis ' + km + ' km',
      // Das Filter-Blatt auf dem Handy (filterSheet).
      sheet_filter: 'Filter',
      sheet_schliessen: 'Filter schließen',
      sheet_anzeigen: (n) => n + ' Events anzeigen',
      col_datum: 'Datum',
      col_name: 'Name',
      col_sportart: 'Sportart',
      col_standort: 'Ort & Umkreis',
      col_standort_kurz: 'Ort',
      col_land: 'Land',
      col_kategorie: 'Kategorie',
      col_laenge: 'Länge',
      select_all: 'Alle',
      select_none: 'Keine',
      name_search_placeholder: 'Name suchen…',
      range_von_km: 'Von (km)',
      range_bis_km: 'Bis (km)',
      no_values: 'Keine Werte für die aktuelle Auswahl.',
      no_dates: 'Keine Termine vorhanden.',
      radius_title: 'Umkreissuche',
      geo_btn: '📍 Aktuellen Standort verwenden',
      geo_origin_set: (label) => `Ausgangspunkt: ${label}`,
      geo_no_origin: 'Kein Ausgangspunkt gewählt.',
      origin_clear: 'Ausgangspunkt entfernen',
      radius_value: (km) => `Umkreis: ${km} km`,
      radius_disabled: 'Umkreis (erst Standort oder Ort wählen)',
      place_search_label: 'Ort oder PLZ als Ausgangspunkt',
      place_search_placeholder: 'Stadt, Ort oder PLZ eingeben…',
      places_loading: 'Ortsverzeichnis wird geladen…',
      places_error: 'Ortsverzeichnis konnte nicht geladen werden.',
      places_empty: 'Kein Ort gefunden.',
      geo_locating: 'Standort wird ermittelt…',
      geo_unsupported: 'Geolocation wird von diesem Browser nicht unterstützt.',
      geo_unavailable: (msg) => `Standort nicht verfügbar: ${msg}`,
      geo_denied: 'Standortzugriff wurde abgelehnt. Tippe noch einmal auf den Knopf – dann fragt der Browser erneut.',
      geo_denied_blocked: 'Der Browser hat gar nicht erst gefragt: Die Erlaubnis für diese Seite ist gespeichert abgelehnt oder systemweit aus. So gibst du sie frei:',
      geo_retry: '📍 Standort erneut versuchen',
      geo_help_ios: [
        'Einstellungen → Apps → Safari → Standort auf „Fragen" stellen (ältere iOS-Versionen: Einstellungen → Safari → Standort).',
        'Einstellungen → Datenschutz & Sicherheit → Ortungsdienste einschalten, dort „Safari-Websites" auf „Beim Verwenden der App".',
        'Diese Seite neu laden und noch einmal auf den Knopf tippen.'
      ],
      geo_help_other: [
        'Auf das Schloss- bzw. Info-Symbol links in der Adresszeile tippen und den Standort für diese Seite erlauben.',
        'Danach die Seite neu laden und noch einmal auf den Knopf tippen.'
      ],
      geo_help_fallback: 'Geht auch ohne Standort: unten einfach Ort oder PLZ eintippen – der Umkreis arbeitet genauso.',
      geo_timeout: 'Die Standortabfrage hat zu lange gedauert. Bitte noch einmal versuchen.',
      geo_insecure: 'Standortabfrage geht nur über HTTPS. Lokal getestet? Dann die Seite über https:// oder http://localhost öffnen.',
      geo_current_label: 'Aktueller Standort'
    },
    en: {
      suche_platzhalter: 'Search event or place',
      suche_leeren: 'Clear search',
      vorschlag_liste: 'Suggestions',
      vorschlag_serie: (n) => n === 1 ? '1 event' : n + ' events',
      vorschlag_ort: (n) => n === 1 ? '1 event in this place' : n + ' events in this place',
      vorschlag_umkreis: (km) => 'Radius ' + km + ' km',
      sheet_filter: 'Filters',
      sheet_schliessen: 'Close filters',
      sheet_anzeigen: (n) => 'Show ' + n + ' events',
      col_datum: 'Date',
      col_name: 'Name',
      col_sportart: 'Sport',
      col_standort: 'Place & radius',
      col_standort_kurz: 'Place',
      col_land: 'Country',
      col_kategorie: 'Category',
      col_laenge: 'Length',
      select_all: 'All',
      select_none: 'None',
      name_search_placeholder: 'Search name…',
      range_von_km: 'From (km)',
      range_bis_km: 'To (km)',
      no_values: 'No values for the current selection.',
      no_dates: 'No dates available.',
      radius_title: 'Radius search',
      geo_btn: '📍 Use current location',
      geo_origin_set: (label) => `Starting point: ${label}`,
      geo_no_origin: 'No starting point selected.',
      origin_clear: 'Remove starting point',
      radius_value: (km) => `Radius: ${km} km`,
      radius_disabled: 'Radius (pick a location or place first)',
      place_search_label: 'Place or postcode as starting point',
      place_search_placeholder: 'Enter a city, town or postcode…',
      places_loading: 'Loading place directory…',
      places_error: 'Could not load the place directory.',
      places_empty: 'No place found.',
      geo_locating: 'Getting location…',
      geo_unsupported: 'Geolocation is not supported by this browser.',
      geo_unavailable: (msg) => `Location unavailable: ${msg}`,
      geo_denied: 'Location access was denied. Tap the button again and the browser will ask once more.',
      geo_denied_blocked: 'The browser did not even ask: permission for this site is stored as denied, or location is off system-wide. Here is how to allow it:',
      geo_retry: '📍 Try location again',
      geo_help_ios: [
        'Settings → Apps → Safari → Location: set it to “Ask” (older iOS: Settings → Safari → Location).',
        'Settings → Privacy & Security → Location Services: turn it on and set “Safari Websites” to “While Using the App”.',
        'Reload this page and tap the button again.'
      ],
      geo_help_other: [
        'Tap the lock or info icon at the left of the address bar and allow location for this site.',
        'Then reload the page and tap the button again.'
      ],
      geo_help_fallback: 'Works without location too: just type a place or postcode below – the radius search behaves the same.',
      geo_timeout: 'Getting your location took too long. Please try again.',
      geo_insecure: 'Location lookup only works over HTTPS. Testing locally? Open the page via https:// or http://localhost.',
      geo_current_label: 'Current location'
    }
  };

  // ISO-Ländercode -> der Landname, wie er in events.json steht
  // (places.json speichert DE/AT/CH, die Anzeige übersetzt tv('land', …)).
  const LAND_BY_CODE = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz', IT: 'Italien (Südtirol)' };

  const MONTH_NAMES = {
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  // Zuordnung Sportart -> erlaubte Kategorie-Werte.
  const ART2_BY_ART1 = {
    // "Trail" umfasst Trail-, Cross- und Bergläufe (eine Kategorie, so
    // vom Nutzer entschieden); "Backyard Ultra" ist derselbe Wert wie
    // beim Triathlon - das Format ist dasselbe.
    // "Charity" steht hier zwar unter den Kategorien, IST aber keine:
    // Seit dem 21.09.2026 ist es ein eigenes Merkmal am Event
    // (e.charity, aus ist_charity() in scraper_lib.py) - der Nutzer
    // wollte die echte Kategorie zurück. Im Panel bleibt es als
    // Filterwert stehen, weil das Suchen danach sein ursprünglicher
    // Wunsch war; EF.matchesKategorie() löst den Sonderfall auf.
    // Der FEM-Marathon (e.inoffiziell) stand vom 25.11. bis 01.12.2026
    // hier als "Inoffiziell"; seitdem ist er ein Haken im Länge-Panel
    // unter "Marathon" (Wunsch des Nutzers, DISTANCE_CATEGORIES 'fem').
    'Laufen': ['Straße', 'Trail', 'Bahn', 'Hindernis', 'Backyard Ultra', 'Marsch', 'Charity'],
    'Schwimmen': ['Freiwasser', 'Becken', 'Charity'],
    'Fahrrad': ['Straße', 'Zeitfahren', 'Mountainbike', 'Gravel', 'Bahn', 'Cyclecross', 'Charity'],
    // Triathlon ist die Mehrsport-Schublade: Duathlon (Laufen-Rad-Laufen),
    // Aquathlon (Schwimmen-Laufen) und SwimRun sind keine Triathlons im
    // Wortsinn, gehören aber zur selben Familie - und die genaue Form ist
    // genau die Auskunft, die jemand hier sucht. Dieselben Werte erzeugt
    // ART2_KEYWORDS_TRIATHLON in scraper_lib.py; test_kategorie
    // vergleicht beide Listen.
    'Triathlon': ['Straße', 'Cross', 'Duathlon', 'Aquathlon', 'Swimrun',
                  'Quadrathlon', 'Indoor', 'Backyard Ultra']
  };
  // Alle Kategorien, die ART2_BY_ART1 kennt - die Gegenstuecke zu
  // BEKANNTE_WERTE fuer `art2`.
  const ALLE_ART2 = Object.keys(ART2_BY_ART1)
    .reduce((alle, a1) => alle.concat(ART2_BY_ART1[a1]), []);

  // Die filterbaren Spalten. Dieselbe Liste baut in der Liste die
  // Tabellenköpfe und auf der Karte die Knopfreihe - eine Spalte
  // hinzufügen heißt: hier eintragen, nicht an zwei Stellen.
  const COLUMNS = [
    { key: 'name', labelKey: 'col_name', type: 'text' },
    { key: 'datum', labelKey: 'col_datum', type: 'date-tree' },
    { key: 'land', labelKey: 'col_land', type: 'checkbox' },
    { key: 'standort', labelKey: 'col_standort', headerKey: 'col_standort_kurz', type: 'standort' },
    { key: 'art1', labelKey: 'col_sportart', type: 'checkbox' },
    { key: 'art2', labelKey: 'col_kategorie', type: 'checkbox' },
    { key: 'laenge_km', labelKey: 'col_laenge', type: 'number-range' }
  ];

  // Welche Werte die Seite überhaupt kennt - unabhängig davon, ob heute
  // schon ein Event dazu in den Daten steht. Nur der Abo-Dialog fragt so
  // (`alleWerte: true`): Ein Abo schaut in die Zukunft, und „jedes neue
  // Radrennen in der Schweiz" muss man abonnieren können, BEVOR das erste
  // in events.json steht. Genau daran wäre der Wunsch des Nutzers sonst
  // gescheitert - damals gab es kein einziges Fahrrad-Event, „Fahrrad"
  // stand also gar nicht zur Wahl. Inzwischen stehen neun Radrennen in
  // den Daten; fürs Schwimmen und für die Schweiz gilt das Argument
  // unverändert.
  // In der Liste bleibt es bei den vorhandenen Werten: Ein Filter, der
  // garantiert null Treffer liefert, ist dort nur Ballast.
  const BEKANNTE_WERTE = {
    land: EF.LAENDER,
    art1: EF.SPORTARTEN
  };

  const DISTANCE_CATEGORIES = EF.DISTANCE_CATEGORIES;
  const DISTANCE_CATEGORY_LABELS = EF.DISTANCE_CATEGORY_LABELS;
  const DATE_PRESETS = EF.DATE_PRESETS;
  const RADIUS_MIN_KM = EF.RADIUS_MIN_KM;
  const RADIUS_MAX_KM = EF.RADIUS_MAX_KM;
  const RADIUS_DEFAULT_KM = EF.RADIUS_DEFAULT_KM;

  const escapeHtml = EF.escapeHtml;

  // iPadOS meldet sich in Safari als "Macintosh"; der Touch-Zähler
  // verrät trotzdem, dass ein iPad davorsteht. Gebraucht für den
  // richtigen Einstellungs-Pfad in der Standort-Hilfe.
  function istIosGeraet() {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  }

  function create(opts) {
    const state = opts.state;
    const t = opts.t;
    const tv = opts.tv;
    const getEvents = opts.getEvents;
    const lang = opts.getLang || (() => 'de');
    const onChange = opts.onChange || (() => {});
    // Auch Werte anbieten, zu denen es noch kein Event gibt (siehe
    // BEKANNTE_WERTE). Der Abo-Dialog setzt das, die Liste nicht.
    const alleWerte = !!opts.alleWerte;
    // Aufgeklappte Knoten im Datums-Baum (Jahr, Monat). Reiner Zustand der
    // Bedienung, deshalb HIER und nicht im Filterzustand: Bis zum
    // 20.11.2026 stand er als `state.treeExpanded` nur in events.html –
    // auf der Karte brach das Datums-Panel nach den Zeitraum-Knöpfen mit
    // „Cannot read properties of undefined (reading 'has')“ ab, ohne Baum
    // und ohne „Alle/Keine“ (vom Nutzer auf dem iPad gemeldet: „Ich kann
    // bei der Datumsangabe … kein Datum auswählen“).
    const baumOffen = new Set();

    // Ein einziges, an <body> gehängtes Panel (fixed positioniert), damit
    // es nie vom scrollenden Tabellen-Container abgeschnitten wird.
    let openColKey = null;
    let openTriggerEl = null;
    const floatingPanel = document.createElement('div');
    floatingPanel.className = 'filter-panel';
    floatingPanel.hidden = true;
    document.body.appendChild(floatingPanel);

    // Wohin das Panel gehört. Voreinstellung ist <body>; der Abo-Dialog
    // gibt seinen Overlay-Kasten an, und das aus zwei Gründen:
    //   - Der Dialog liegt bei z-index 2000, das Panel bei 1000 - an
    //     <body> gehängt verschwände es hinter dem Dialog.
    //   - Die Fokusfessel des Dialogs (auth.js `dialogTasten`) sucht ihre
    //     Ziele im Overlay; ein Panel daneben wäre per Tastatur nicht
    //     erreichbar.
    // Als Funktion übergeben, weil der Overlay-Kasten beim create() oft
    // noch nicht geholt ist; umgehängt wird erst beim Öffnen.
    const panelParent = typeof opts.panelParent === 'function'
      ? opts.panelParent
      : () => (opts.panelParent || document.body);

    // Knöpfe, die dieses Modul selbst gebaut hat (Karte). Die Liste baut
    // ihre Knöpfe in die Tabellenköpfe und meldet sie über attachButton().
    const buttons = [];

    // Welcher Sportart-Tab im Länge-Panel offen ist. Kein Filter, nur
    // Bedienzustand - deshalb hier und nicht in `state`.
    let activeDistanceSportTab = 'Laufen';

    // Beides steht in filters.js, damit die Tage im Datums-Baum genauso
    // aussehen wie in der Datums-Spalte der Liste.
    const uniqueSorted = values => EF.uniqueSorted(values, lang());
    const formatDate = iso => EF.formatDate(iso, lang());

    function applyPreset(preset) {
      EF.applyDatePreset(state, preset, uniqueSorted(getEvents().map(e => e.datum_start)));
    }

    // Welche Werte ein Mengen-Filter überhaupt anbieten kann. Auch die
    // Chips fragen das (für "Land: Alle" statt drei Einzel-Chips).
    function columnOptions(colKey) {
      if (colKey === 'art2') return availableArt2Options();
      const vorhanden = getEvents().map(e => e[colKey]);
      const werte = (alleWerte && BEKANNTE_WERTE[colKey])
        ? uniqueSorted(vorhanden.concat(BEKANNTE_WERTE[colKey]))
        : uniqueSorted(vorhanden);
      // Die Sportarten nicht alphabetisch, sondern in der festen
      // Reihenfolge Laufen, Rad, Schwimmen, Triathlon (EF.SPORTARTEN, vom
      // Nutzer am 05.10.2026 festgelegt) - alles andere bleibt sortiert.
      if (colKey === 'art1') {
        return EF.SPORTARTEN.filter(a => werte.includes(a))
          .concat(werte.filter(a => !EF.SPORTARTEN.includes(a)));
      }
      return werte;
    }

    // Filtert diese Spalte gerade? Färbt ihren Knopf.
    function columnHasFilter(colKey) {
      if (colKey === 'land') return state.land.size > 0;
      if (colKey === 'name') return !!state.nameQuery.trim();
      if (colKey === 'art1') return state.art1.size > 0;
      if (colKey === 'art2') return state.art2.size > 0;
      if (colKey === 'standort') return state.standort.size > 0 || !!(state.origin && state.radiusKm != null);
      if (colKey === 'datum') return state.selectedDays.size > 0;
      if (colKey === 'laenge_km') return state.laengeMin !== '' || state.laengeMax !== '' || state.distanceCategories.size > 0;
      return false;
    }

    function availableArt2Options() {
      const roh = getEvents().map(e => e.art2);
      // "Charity" steht an keinem Event mehr in `art2` (es ist ein
      // eigenes Merkmal, siehe ART2_BY_ART1) - ohne diese Zeile fiele
      // der Filterwert stillschweigend aus dem Panel, sobald ein
      // Datenlauf die letzte Zeile mit der alten Kategorie ersetzt hat.
      if (getEvents().some(e => e.charity)) roh.push('Charity');
      const presentArt2 = uniqueSorted(alleWerte ? roh.concat(ALLE_ART2) : roh);
      if (state.art1.size === 0) return presentArt2;
      const allowed = new Set();
      state.art1.forEach(a1 => (ART2_BY_ART1[a1] || []).forEach(a2 => allowed.add(a2)));
      return presentArt2.filter(a2 => allowed.has(a2));
    }

    // Die Kategorien je Sportart, in der Reihenfolge von EF.SPORTARTEN;
    // jede Kategorie nur einmal (unter der ersten Sportart, die sie
    // kennt), der Rest ohne Überschrift am Ende. Siehe renderCheckboxPanel.
    function art2Gruppen(options) {
      const uebrig = options.slice();
      const gruppen = [];
      EF.SPORTARTEN.forEach(a1 => {
        const bekannt = ART2_BY_ART1[a1] || [];
        const werte = uebrig.filter(o => bekannt.includes(o));
        if (!werte.length) return;
        werte.forEach(w => uebrig.splice(uebrig.indexOf(w), 1));
        gruppen.push([a1, werte]);
      });
      if (uebrig.length) gruppen.push([null, uebrig]);
      return gruppen;
    }

    function buildDateTreeNodes() {
      const byYear = {};
      getEvents().forEach(e => {
        const [y, m] = e.datum_start.split('-');
        byYear[y] = byYear[y] || {};
        byYear[y][m] = byYear[y][m] || new Set();
        byYear[y][m].add(e.datum_start);
      });
      return Object.keys(byYear).sort().map(year => {
        const months = byYear[year];
        const yearDays = Object.values(months).flatMap(s => Array.from(s));
        return {
          key: year,
          label: year,
          days: yearDays,
          children: Object.keys(months).sort().map(month => {
            const monthDays = Array.from(months[month]).sort();
            return {
              key: `${year}-${month}`,
              label: `${MONTH_NAMES[lang()][parseInt(month, 10) - 1]} ${year}`,
              days: monthDays,
              children: monthDays.map(day => ({
                key: day,
                label: formatDate(day),
                days: [day],
                children: null
              }))
            };
          })
        };
      });
    }

    function openPanel(col, triggerEl) {
      openColKey = col.key;
      openTriggerEl = triggerEl;
      const eltern = panelParent() || document.body;
      if (floatingPanel.parentNode !== eltern) eltern.appendChild(floatingPanel);
      floatingPanel.hidden = false;
      renderFilterPanel(col, floatingPanel);
      positionFloatingPanel(triggerEl);
      updateIndicators();
    }

    // closePanel(zurueckZumKnopf): Beim Schließen per Tastatur (Escape)
    // muss der Fokus zurück an den Knopf - sonst steht er an einem
    // Element, das es nicht mehr gibt, und die nächste Tab-Taste beginnt
    // wieder oben auf der Seite. Beim Klick außerhalb wird der Fokus
    // NICHT verschoben: dort hat der Klick schon sein eigenes Ziel.
    function closePanel(zurueckZumKnopf) {
      const knopf = openTriggerEl;
      const hatteFokus = floatingPanel.contains(document.activeElement);
      openColKey = null;
      openTriggerEl = null;
      floatingPanel.hidden = true;
      floatingPanel.innerHTML = '';
      updateIndicators();
      if (zurueckZumKnopf && hatteFokus && knopf && knopf.isConnected) {
        try { knopf.focus(); } catch (e) { /* ignorieren */ }
      }
    }

    // Tastaturbedienung des Panels. Escape schließt es (und gibt den
    // Fokus zurück), Tab aus dem Panel heraus schließt es ebenfalls -
    // ein Panel, das man verlassen hat, schwebt sonst weiter über der
    // Seite. Die Häkchen, Regler und Felder darin sind von sich aus mit
    // der Tastatur bedienbar, dafür braucht es nichts.
    floatingPanel.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' || ev.key === 'Esc') {
        ev.stopPropagation();
        closePanel(true);
      }
    });
    floatingPanel.addEventListener('focusout', (ev) => {
      // relatedTarget ist null, wenn das Panel sich gerade selbst neu
      // gezeichnet hat (das fokussierte Element ist dann weg) - das ist
      // KEIN Verlassen und darf nicht schließen.
      const ziel = ev.relatedTarget;
      if (!ziel) return;
      if (floatingPanel.contains(ziel)) return;
      if (openTriggerEl && (ziel === openTriggerEl || openTriggerEl.contains(ziel))) return;
      closePanel();
    });

    // Ist der Spaltenknopf noch zu sehen? Geprüft wird gegen das Fenster
    // UND gegen den scrollenden Tabellen-Container: Waagerecht aus der
    // Tabelle geschobene Spaltenköpfe liegen zwar noch im Fenster, sind
    // aber vom Container abgeschnitten.
    function isTriggerVisible(triggerEl) {
      // Ein aus dem Dokument gelöster Knopf (Tabellenkopf neu gebaut, siehe
      // attachButton) hat gar keine Position mehr.
      if (!triggerEl.isConnected) return false;
      const rect = triggerEl.getBoundingClientRect();
      const schneidet = (box) => rect.bottom > box.top && rect.top < box.bottom
        && rect.right > box.left && rect.left < box.right;
      if (!schneidet({ top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth })) return false;
      const wrap = triggerEl.closest('.table-wrap');
      return !wrap || schneidet(wrap.getBoundingClientRect());
    }

    function positionFloatingPanel(triggerEl) {
      // Hängt der Knopf nicht mehr im Dokument, liefert
      // getBoundingClientRect() lauter Nullen - das Panel spränge in die
      // linke obere Ecke (genau der vom Nutzer gemeldete Fehler). Dann
      // lieber stehen lassen, wo es ist; den neuen Knopf derselben Spalte
      // übernimmt attachButton().
      if (!triggerEl.isConnected) return;
      const rect = triggerEl.getBoundingClientRect();
      const panelWidth = floatingPanel.offsetWidth || 260;
      const panelHeight = floatingPanel.offsetHeight || 200;
      let left = rect.right - panelWidth;
      left = Math.max(8, Math.min(left, window.innerWidth - panelWidth - 8));
      let top = rect.bottom + 6;
      if (top + panelHeight > window.innerHeight - 8) {
        top = Math.max(8, rect.top - panelHeight - 6);
      }
      floatingPanel.style.left = left + 'px';
      floatingPanel.style.top = top + 'px';
    }

    function renderFilterPanel(col, panel) {
      if (col.type === 'checkbox') renderCheckboxPanel(col, panel);
      else if (col.type === 'standort') renderStandortPanel(panel);
      else if (col.type === 'date-tree') renderDateTreePanel(panel);
      else if (col.type === 'text') renderTextPanel(panel);
      else if (col.type === 'number-range') renderNumberRangePanel(panel);
    }

    function renderCheckboxPanel(col, panel) {
      const options = columnOptions(col.key);
      const selectedSet = state[col.key];
      Array.from(selectedSet).forEach(v => { if (!options.includes(v)) selectedSet.delete(v); });

      panel.innerHTML = '';
      const actions = document.createElement('div');
      actions.className = 'fp-actions';
      actions.innerHTML = `<a data-act="all">${escapeHtml(t('select_all'))}</a><a data-act="none">${escapeHtml(t('select_none'))}</a>`;
      panel.appendChild(actions);

      if (options.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'fp-empty';
        empty.textContent = t('no_values');
        panel.appendChild(empty);
      } else {
        const list = document.createElement('div');
        list.className = 'filter-list';
        // Kategorie ohne (oder mit mehreren) gewählten Sportarten: nach
        // Sportart gruppiert, in der Reihenfolge Laufen, Rad, Schwimmen,
        // Triathlon. Vorher stand dort ein Alphabet quer durch alle
        // Sportarten (Aquathlon, Backyard Ultra, Bahn, Becken, Charity,
        // Cross, Cyclecross …) - auf dem Handy nicht zu überblicken
        // (13.10.2026). Ein Wert, der zu mehreren Sportarten gehört
        // (Charity, Straße), steht EINMAL, unter der ersten; das Häkchen
        // gilt für alle. Was in keiner Liste steht, kommt ans Ende.
        const gruppen = (col.key === 'art2' && state.art1.size !== 1)
          ? art2Gruppen(options) : [[null, options]];
        gruppen.forEach(([sportart, werte]) => {
          if (sportart) {
            const kopf = document.createElement('div');
            kopf.className = 'fp-group';
            kopf.textContent = tv('art1', sportart);
            list.appendChild(kopf);
          }
          werte.forEach(opt => list.appendChild(baueOption(opt)));
        });
        panel.appendChild(list);
      }

      function baueOption(opt) {
          const label = document.createElement('label');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = opt;
          cb.checked = selectedSet.has(opt);
          cb.addEventListener('change', () => {
            if (cb.checked) selectedSet.add(opt); else selectedSet.delete(opt);
            if (col.key === 'art1') {
              const valid = new Set(availableArt2Options());
              Array.from(state.art2).forEach(v => { if (!valid.has(v)) state.art2.delete(v); });
              pruneDistanceCategoriesForArt1();
            }
            onChange();
          });
          label.appendChild(cb);
          label.appendChild(document.createTextNode(tv(col.key, opt)));
          return label;
      }

      actions.querySelector('[data-act="all"]').addEventListener('click', () => {
        options.forEach(o => selectedSet.add(o));
        if (col.key === 'art1') {
          const valid = new Set(availableArt2Options());
          Array.from(state.art2).forEach(v => { if (!valid.has(v)) state.art2.delete(v); });
          pruneDistanceCategoriesForArt1();
        }
        onChange();
      });
      actions.querySelector('[data-act="none"]').addEventListener('click', () => {
        selectedSet.clear();
        if (col.key === 'art1') pruneDistanceCategoriesForArt1();
        onChange();
      });
    }

    // Entfernt Distanzkategorie-Auswahlen für Sportarten, die nach einer
    // Sportart-Filteränderung nicht mehr ausgewählt sind (sonst würde die
    // Länge-Auswahl "ins Leere laufen", weil kein Event mehr passt).
    function pruneDistanceCategoriesForArt1() {
      if (state.art1.size === 0) return;
      Array.from(state.distanceCategories).forEach(compositeKey => {
        const sport = compositeKey.slice(0, compositeKey.indexOf(':'));
        if (!state.art1.has(sport)) state.distanceCategories.delete(compositeKey);
      });
    }

    // ---------- Ortsverzeichnis für die Umkreissuche ----------

    // `places.json` enthält alle Orte und Postleitzahlen von Deutschland,
    // Österreich und der Schweiz (~35.000 Einträge, gebaut von
    // scripts/build_places.py aus GeoNames-Daten). Die Datei ist rund
    // 1,6 MB groß und wird deshalb erst geladen, wenn jemand den
    // Stadt/Ort-Filter öffnet - nicht schon beim Seitenaufruf.
    let placesIndex = null;
    let placesState = 'idle';   // 'idle' | 'loading' | 'ready' | 'error'
    let placesPromise = null;
    // Die letzte Eingabe im Suchfeld. Liegt außerhalb von `state`, weil sie
    // kein Filter ist - sie überlebt nur das Neuzeichnen des Panels.
    let placeQuery = '';

    // Suchschlüssel für Ortsnamen: klein, ohne Umlaute, ohne Sonderzeichen.
    // Muss zu `normalisiere()` in scripts/build_places.py passen, damit
    // "muenchen", "München" und "munchen" denselben Ort finden und
    // "Sankt Anton" den Ort erwischt, der in den Daten "St. Anton" heißt.
    function normalizePlaceText(text) {
      return (text || '')
        .toLowerCase()
        .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\b(sankt|saint|ste)\b/g, 'st');
    }

    function loadPlaces() {
      if (placesPromise) return placesPromise;
      placesState = 'loading';
      placesPromise = fetch('places.json')
        .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then(data => {
          const laender = data.laender || [];
          const regionen = data.regionen || [];
          // Kompaktes Zeilenformat: [name, landIdx, regionIdx, lat, lon,
          // einwohner, "plz plz …"] - siehe Kopf von build_places.py.
          // Die Reihenfolge (größte Orte zuerst) bleibt erhalten und
          // dient in searchPlaces() als Rangfolge bei Gleichstand.
          placesIndex = (data.orte || []).map(row => ({
            name: row[0],
            land: laender[row[1]] || '',
            region: regionen[row[2]] || '',
            lat: row[3],
            lon: row[4],
            norm: normalizePlaceText(row[0]),
            plz: row[6] ? row[6].split(' ') : []
          }));
          placesState = 'ready';
        })
        .catch(() => { placesState = 'error'; });
      return placesPromise;
    }

    // Wie viele Treffer die Vorschlagsliste höchstens zeigt.
    const MAX_PLACE_RESULTS = 25;

    // Trefferliste zur Eingabe. Gesucht wird in Ortsnamen UND
    // Postleitzahlen; eine Eingabe aus Ziffern ist eine PLZ-Suche.
    function searchPlaces(query) {
      if (!placesIndex) return [];
      const raw = (query || '').trim();
      const digits = raw.replace(/[^0-9]/g, '');
      const norm = normalizePlaceText(raw);
      if (norm.length < 2 && digits.length < 2) return [];

      const treffer = [];
      for (const ort of placesIndex) {
        let rang = -1;
        if (digits.length >= 2 && ort.plz.some(plz => plz.startsWith(digits))) rang = 0;
        else if (norm.length >= 2) {
          if (ort.norm.startsWith(norm)) rang = 1;
          else if (ort.norm.includes(' ' + norm)) rang = 2;   // "Frankfurt" findet "Bad Frankfurt…"
          else if (ort.norm.includes(norm)) rang = 3;
        }
        if (rang >= 0) treffer.push({ ort, rang });
      }
      // Stabile Sortierung: innerhalb eines Rangs bleibt die Reihenfolge
      // aus der Datei - und die ist nach Einwohnerzahl absteigend. So
      // steht bei "mün" München vor Münchendorf.
      treffer.sort((a, b) => a.rang - b.rang);
      return treffer.slice(0, MAX_PLACE_RESULTS).map(x => x.ort);
    }

    // Setzt den Ausgangspunkt der Umkreissuche. Was darüber hinaus
    // geschieht, entscheidet die Seite (die Liste schaltet die
    // Entfernungs-Spalte und die Sortierung mit) - deshalb der Haken.
    function setOrigin(origin) {
      if (opts.setOrigin) opts.setOrigin(origin);
      else EF.setOriginPlain(state, origin);
    }

    // Der Stadt/Ort-Filter ist reine Umkreissuche: erst der Ausgangspunkt
    // (aktueller Standort oder eingetippter Ort/PLZ), dann der Regler.
    //
    // Die frühere Liste mit Häkchen für jeden Ort aus events.json ist
    // bewusst weg: das waren ~2000 Einträge, und wer in einem Ort ohne
    // Event wohnt, fand seinen eigenen dort nie. Ein Ortsfilter aus einem
    // Kartenlink (?standort=…) wirkt weiter und lässt sich über seinen
    // Chip entfernen.
    function renderStandortPanel(panel) {
      panel.innerHTML = '';

      const section = document.createElement('div');
      section.className = 'radius-section';
      const radiusTitle = document.createElement('div');
      radiusTitle.className = 'radius-title';
      radiusTitle.textContent = t('radius_title');
      section.appendChild(radiusTitle);

      // 1. Aktueller Standort
      const geoBtn = document.createElement('button');
      geoBtn.type = 'button';
      geoBtn.className = 'geo-btn';
      geoBtn.textContent = t('geo_btn');
      section.appendChild(geoBtn);

      const statusEl = document.createElement('div');
      statusEl.className = 'radius-status';
      statusEl.textContent = state.origin ? t('geo_origin_set', state.origin.label) : t('geo_no_origin');
      section.appendChild(statusEl);

      // Erscheint erst, wenn der Browser den Zugriff gespeichert verweigert:
      // dann hilft kein zweiter Klick, sondern nur die Einstellung.
      const geoHelp = document.createElement('div');
      geoHelp.className = 'geo-help';
      geoHelp.hidden = true;
      section.appendChild(geoHelp);

      if (state.origin) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'origin-clear';
        clearBtn.textContent = '✕ ' + t('origin_clear');
        clearBtn.addEventListener('click', () => {
          setOrigin(null);
          clearBtn.blur();   // sonst zeichnet refresh() nicht neu
          onChange();
        });
        section.appendChild(clearBtn);
      }

      // 2. Umkreis-Regler (1-200 km)
      const sliderRow = document.createElement('div');
      sliderRow.className = 'radius-slider-row' + (state.origin ? '' : ' disabled');
      const sliderValue = document.createElement('div');
      sliderValue.className = 'radius-value';
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = String(RADIUS_MIN_KM);
      slider.max = String(RADIUS_MAX_KM);
      slider.step = '1';
      slider.value = String(state.radiusKm != null ? state.radiusKm : RADIUS_DEFAULT_KM);
      slider.disabled = !state.origin;
      slider.setAttribute('aria-label', t('radius_title'));
      sliderValue.textContent = state.origin ? t('radius_value', slider.value) : t('radius_disabled');
      sliderRow.appendChild(sliderValue);
      sliderRow.appendChild(slider);

      const scale = document.createElement('div');
      scale.className = 'radius-scale';
      scale.innerHTML = `<span>${RADIUS_MIN_KM} km</span><span>${RADIUS_MAX_KM} km</span>`;
      sliderRow.appendChild(scale);
      section.appendChild(sliderRow);

      // Beim Ziehen nur die Beschriftung mitlaufen lassen; neu gefiltert
      // wird erst beim Loslassen ('change'). Sonst würde die ganze
      // Tabelle bei jedem Pixel Fingerbewegung neu aufgebaut.
      slider.addEventListener('input', () => {
        sliderValue.textContent = t('radius_value', slider.value);
      });
      slider.addEventListener('change', () => {
        state.radiusKm = Number(slider.value);
        // Kein blur() hier: der Regler soll für die Pfeiltasten den Fokus
        // behalten. Dass refresh() deswegen nicht neu zeichnet,
        // ist richtig - Beschriftung und Reglerstellung stimmen bereits.
        onChange();
      });

      // 3. Ortssuche über places.json
      const searchWrap = document.createElement('div');
      searchWrap.className = 'place-search';
      const searchLabel = document.createElement('div');
      searchLabel.className = 'radius-title';
      searchLabel.textContent = t('place_search_label');
      searchWrap.appendChild(searchLabel);

      const searchInput = document.createElement('input');
      searchInput.type = 'text';
      searchInput.autocomplete = 'off';
      searchInput.placeholder = t('place_search_placeholder');
      searchInput.value = placeQuery;
      searchWrap.appendChild(searchInput);

      const results = document.createElement('div');
      results.className = 'place-results';
      searchWrap.appendChild(results);

      // Meldezeile für "wird geladen", "nichts gefunden" und Ladefehler.
      // Ohne Eingabe bleibt sie leer: Das Feld erklärt sich über seinen
      // Platzhalter, und die Quellenangabe zu den Ortsdaten steht in der
      // Fußzeile der Startseite, nicht hier im Weg.
      const note = document.createElement('div');
      note.className = 'place-note';
      searchWrap.appendChild(note);
      section.appendChild(searchWrap);

      function renderResults() {
        results.innerHTML = '';
        if (placesState === 'loading') { note.textContent = t('places_loading'); return; }
        if (placesState === 'error') { note.textContent = t('places_error'); return; }
        const query = searchInput.value.trim();
        if (!query) { note.textContent = ''; return; }
        const treffer = searchPlaces(query);
        if (treffer.length === 0) { note.textContent = t('places_empty'); return; }
        note.textContent = '';
        treffer.forEach(ort => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'place-result';
          const meta = [ort.region, tv('land', LAND_BY_CODE[ort.land] || ort.land)]
            .filter(Boolean).join(' · ');
          btn.innerHTML = `${escapeHtml(ort.name)}<span class="place-meta">${escapeHtml(meta)} · ${escapeHtml(ort.plz.slice(0, 3).join(', '))}${ort.plz.length > 3 ? ' …' : ''}</span>`;
          btn.addEventListener('click', () => {
            setOrigin({ lat: ort.lat, lon: ort.lon, label: ort.name });
            placeQuery = searchInput.value;
            // Fokus abgeben, sonst zeichnet refresh() das Panel
            // nicht neu und der Regler bliebe ausgegraut.
            btn.blur();
            onChange();
          });
          results.appendChild(btn);
        });
      }

      searchInput.addEventListener('input', () => {
        placeQuery = searchInput.value;
        renderResults();
      });

      renderResults();
      if (placesState === 'idle' || placesState === 'loading') {
        loadPlaces().then(renderResults);
      }

      function zeigeGeoHilfe() {
        const schritte = t(istIosGeraet() ? 'geo_help_ios' : 'geo_help_other');
        geoHelp.innerHTML = '<ol>' + schritte.map(zeile => `<li>${escapeHtml(zeile)}</li>`).join('') +
          `</ol><span class="geo-help-fallback">${escapeHtml(t('geo_help_fallback'))}</span>`;
        geoHelp.hidden = false;
      }

      geoBtn.addEventListener('click', () => {
        if (!navigator.geolocation) {
          statusEl.textContent = t('geo_unsupported');
          return;
        }
        // Ohne sicheren Kontext (http:// außer localhost) lehnen die Browser
        // die Abfrage mit einem nichtssagenden "User denied Geolocation" ab -
        // besser vorher sagen, woran es liegt.
        if (window.isSecureContext === false) {
          statusEl.textContent = t('geo_insecure');
          return;
        }
        geoHelp.hidden = true;
        statusEl.textContent = t('geo_locating');
        geoBtn.disabled = true;
        const gestartet = Date.now();
        navigator.geolocation.getCurrentPosition(
          pos => {
            setOrigin({ lat: pos.coords.latitude, lon: pos.coords.longitude, label: t('geo_current_label') });
            // WICHTIG: erst den Fokus vom Button nehmen. refresh()
            // zeichnet das offene Filter-Panel NICHT neu, solange der Fokus
            // darin liegt (damit eine Eingabe im Namensfeld nicht abreißt) -
            // und der geklickte Button liegt genau dort. Ohne das blieb der
            // Standort zwar gespeichert, das Panel zeigte aber weiter
            // "Standort wird ermittelt…" und der Umkreis-Regler blieb
            // ausgegraut: die Funktion sah aus wie kaputt.
            geoBtn.blur();
            onChange();
          },
          err => {
            geoBtn.disabled = false;
            if (err.code === 1) {
              // Fehlercode 1 hat zwei sehr verschiedene Ursachen, und der
              // Unterschied entscheidet, was der Nutzer tun muss:
              // Kommt die Absage praktisch sofort, hat der Browser gar nicht
              // gefragt - die Entscheidung steht schon fest (einmal abgelehnt
              // und gemerkt) oder die Ortungsdienste sind systemweit aus.
              // Dann hilft nur die Einstellung, ein zweiter Klick nicht.
              // Hat der Nutzer dagegen eben selbst "Nicht erlauben" getippt,
              // vergehen Sekunden - und beim nächsten Klick fragt der Browser
              // wieder.
              const sofort = Date.now() - gestartet < 800;
              statusEl.textContent = sofort ? t('geo_denied_blocked') : t('geo_denied');
              geoBtn.textContent = t('geo_retry');
              if (sofort) zeigeGeoHilfe();
            }
            else if (err.code === 3) statusEl.textContent = t('geo_timeout');
            else statusEl.textContent = t('geo_unavailable', err.message || String(err.code));
          },
          // maximumAge: eine Position aus den letzten fünf Minuten darf der
          // Browser direkt zurückgeben - das spart beim zweiten Öffnen des
          // Panels die volle Ortung.
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
        );
      });

      // Zusatz, kein Ersatz: Safari unterstützt navigator.permissions für
      // "geolocation" nicht überall (und wirft dort beim Namen eine
      // Ausnahme). Wo es geht, sagen wir schon beim Öffnen des Panels, dass
      // der Zugriff gespeichert abgelehnt ist - sonst tippt der Nutzer auf
      // einen Knopf, der nie etwas tun kann.
      if (!state.origin && navigator.permissions && navigator.permissions.query) {
        try {
          navigator.permissions.query({ name: 'geolocation' })
            .then(res => {
              if (res.state === 'denied' && !state.origin && geoHelp.hidden) {
                statusEl.textContent = t('geo_denied_blocked');
                geoBtn.textContent = t('geo_retry');
                zeigeGeoHilfe();
              }
            })
            .catch(() => {});
        } catch (e) {
          /* Browser ohne Unterstützung: dann eben erst nach dem Klick. */
        }
      }

      panel.appendChild(section);
    }

    function renderDateTreePanel(panel) {
      panel.innerHTML = '';
      const actions = document.createElement('div');
      actions.className = 'fp-actions';
      actions.innerHTML = `<a data-act="all">${escapeHtml(t('select_all'))}</a><a data-act="none">${escapeHtml(t('select_none'))}</a>`;
      panel.appendChild(actions);

      const presetWrap = document.createElement('div');
      presetWrap.className = 'date-presets';
      DATE_PRESETS.forEach(preset => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'date-preset' + (state.datePreset === preset.key ? ' active' : '');
        btn.textContent = t(preset.labelKey);
        btn.addEventListener('click', () => {
          if (state.datePreset === preset.key) {
            state.selectedDays.clear();
            state.datePreset = null;
          } else {
            applyPreset(preset);
          }
          onChange();
          renderDateTreePanel(panel);
          if (openTriggerEl) positionFloatingPanel(openTriggerEl);
        });
        presetWrap.appendChild(btn);
      });
      panel.appendChild(presetWrap);

      const nodes = buildDateTreeNodes();
      const allDays = uniqueSorted(getEvents().map(e => e.datum_start));

      if (nodes.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'fp-empty';
        empty.textContent = t('no_dates');
        panel.appendChild(empty);
      } else {
        const treeWrap = document.createElement('div');
        treeWrap.className = 'date-tree';
        nodes.forEach(n => treeWrap.appendChild(buildTreeNode(n)));
        panel.appendChild(treeWrap);
      }

      actions.querySelector('[data-act="all"]').addEventListener('click', () => {
        allDays.forEach(d => state.selectedDays.add(d));
        state.datePreset = null;
        onChange();
      });
      actions.querySelector('[data-act="none"]').addEventListener('click', () => {
        state.selectedDays.clear();
        state.datePreset = null;
        onChange();
      });
    }

    function buildTreeCheckboxLabel(node) {
      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      const allSelected = node.days.every(d => state.selectedDays.has(d));
      const noneSelected = node.days.every(d => !state.selectedDays.has(d));
      cb.checked = allSelected;
      cb.indeterminate = !allSelected && !noneSelected;
      cb.addEventListener('change', () => {
        if (cb.checked) node.days.forEach(d => state.selectedDays.add(d));
        else node.days.forEach(d => state.selectedDays.delete(d));
        // Von Hand angefasst: das Zeitraum-Etikett stimmt dann nicht mehr.
        state.datePreset = null;
        onChange();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(node.label));
      return label;
    }

    function buildTreeNode(node) {
      const wrap = document.createElement('div');
      wrap.className = 'tree-node';
      const row = document.createElement('div');
      row.className = 'tree-row';
      const hasChildren = Array.isArray(node.children) && node.children.length > 0;

      if (hasChildren) {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'tree-toggle';
        const expanded = baumOffen.has(node.key);
        toggleBtn.textContent = expanded ? '▾' : '▸';
        row.appendChild(toggleBtn);
        row.appendChild(buildTreeCheckboxLabel(node));
        wrap.appendChild(row);

        const childrenWrap = document.createElement('div');
        childrenWrap.className = 'tree-children';
        childrenWrap.hidden = !expanded;
        node.children.forEach(child => childrenWrap.appendChild(buildTreeNode(child)));
        wrap.appendChild(childrenWrap);

        toggleBtn.addEventListener('click', () => {
          if (baumOffen.has(node.key)) baumOffen.delete(node.key);
          else baumOffen.add(node.key);
          const nowExpanded = baumOffen.has(node.key);
          childrenWrap.hidden = !nowExpanded;
          toggleBtn.textContent = nowExpanded ? '▾' : '▸';
          if (openTriggerEl) positionFloatingPanel(openTriggerEl);
        });
      } else {
        const spacer = document.createElement('span');
        spacer.className = 'tree-spacer';
        row.appendChild(spacer);
        row.appendChild(buildTreeCheckboxLabel(node));
        wrap.appendChild(row);
      }

      return wrap;
    }

    function renderTextPanel(panel) {
      panel.innerHTML = '';
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = t('name_search_placeholder');
      input.value = state.nameQuery;
      input.addEventListener('input', () => {
        state.nameQuery = input.value;
        onChange();
      });
      // Enter schließt das Panel (vom Nutzer gemeldet: der Filter griff
      // schon beim Tippen, aber das Fenster blieb stehen). Der Fokus
      // geht zurück an den Knopf, wie bei Escape - nur dass der Filter
      // bleibt. `enterkeyhint="done"` beschriftet die Taste auf dem
      // Handy entsprechend.
      input.setAttribute('enterkeyhint', 'done');
      input.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        closePanel(true);
      });
      panel.appendChild(input);
    }

    function renderNumberRangePanel(panel) {
      panel.innerHTML = '';

      // Sportart-Tabs für die Distanzkategorien: nur Sportarten anzeigen, die
      // auch im Sportart-Filter ausgewählt sind (ist dort nichts gewählt,
      // stehen alle zur Wahl). Ist nur eine Sportart relevant, brauchen wir
      // keine Tabs - dann direkt deren Kategorien zeigen.
      const allSports = EF.SPORTARTEN;
      const visibleSports = state.art1.size > 0
        ? allSports.filter(s => state.art1.has(s))
        : allSports;
      if (visibleSports.length === 0) visibleSports.push(...allSports);
      if (!visibleSports.includes(activeDistanceSportTab)) {
        activeDistanceSportTab = visibleSports[0];
      }

      if (visibleSports.length > 1) {
        const tabsWrap = document.createElement('div');
        tabsWrap.className = 'distance-tabs';
        visibleSports.forEach(sport => {
          const tabBtn = document.createElement('button');
          tabBtn.type = 'button';
          tabBtn.className = 'distance-tab' + (activeDistanceSportTab === sport ? ' active' : '');
          tabBtn.textContent = tv('art1', sport);
          tabBtn.addEventListener('click', () => {
            activeDistanceSportTab = sport;
            renderNumberRangePanel(panel);
            if (openTriggerEl) positionFloatingPanel(openTriggerEl);
          });
          tabsWrap.appendChild(tabBtn);
        });
        panel.appendChild(tabsWrap);
      }

      const catList = document.createElement('div');
      catList.className = 'filter-list distance-categories';
      // Die Zeitrennen-Kategorie nur anbieten, wenn diese Sportart überhaupt
      // ein zeitlich begrenztes Event hat - eine Auswahl, die garantiert 0
      // Treffer liefert, ist nur Ballast im Panel.
      const hatZeitrennen = getEvents().some(
        e => e.art1 === activeDistanceSportTab && e.dauer_h != null);
      // Ebenso der FEM-Marathon (Datenregel 26): nur, wenn es ihn gibt.
      // Er steht eingerückt unter "Marathon" (cat.unter).
      const hatInoffiziell = alleWerte || getEvents().some(
        e => e.art1 === activeDistanceSportTab && e.inoffiziell === true);
      (DISTANCE_CATEGORIES[activeDistanceSportTab] || [])
        .filter(cat => (!cat.zeit || hatZeitrennen) && (!cat.inoffiziell || hatInoffiziell))
        .forEach(cat => {
        const compositeKey = `${activeDistanceSportTab}:${cat.key}`;
        const label = document.createElement('label');
        if (cat.unter) label.className = 'unterpunkt';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = state.distanceCategories.has(compositeKey);
        cb.addEventListener('change', () => {
          if (cb.checked) state.distanceCategories.add(compositeKey);
          else state.distanceCategories.delete(compositeKey);
          onChange();
        });
        label.appendChild(cb);
        label.appendChild(document.createTextNode(DISTANCE_CATEGORY_LABELS[lang()][cat.key]));
        catList.appendChild(label);
      });
      panel.appendChild(catList);

      const wrap = document.createElement('div');
      wrap.className = 'range-row';
      const minLabel = document.createElement('label');
      minLabel.textContent = t('range_von_km');
      const minInput = document.createElement('input');
      minInput.type = 'number';
      minInput.min = '0';
      minInput.step = '0.1';
      minLabel.appendChild(minInput);
      const maxLabel = document.createElement('label');
      maxLabel.textContent = t('range_bis_km');
      const maxInput = document.createElement('input');
      maxInput.type = 'number';
      maxInput.min = '0';
      maxInput.step = '0.1';
      maxLabel.appendChild(maxInput);
      wrap.appendChild(minLabel);
      wrap.appendChild(maxLabel);
      panel.appendChild(wrap);

      minInput.value = state.laengeMin;
      maxInput.value = state.laengeMax;
      minInput.addEventListener('input', () => { state.laengeMin = minInput.value; onChange(); });
      maxInput.addEventListener('input', () => { state.laengeMax = maxInput.value; onChange(); });
    }

    // Das offene Panel neu an seinem Knopf ausrichten, ohne seinen Inhalt
    // anzufassen. Nötig, weil die Liste ihre Spaltenbreiten erst beim
    // Zeichnen der Tabelle festlegt: Ein Ausgangspunkt schaltet die
    // Entfernungs-Spalte zu, danach steht der Stadt/Ort-Knopf woanders als
    // beim buildHeader() kurz davor. Die Liste ruft das am Ende von
    // render() auf. Anders als beim Scrollen wird hier NICHT geschlossen -
    // ein Neuzeichnen soll kein offenes Panel wegnehmen.
    function reposition() {
      if (openColKey === null || !openTriggerEl) return;
      if (isTriggerVisible(openTriggerEl)) positionFloatingPanel(openTriggerEl);
    }

    function refresh() {
      if (openColKey === null) return;
      if (floatingPanel.contains(document.activeElement)) return;
      const col = COLUMNS.find(c => c.key === openColKey);
      if (col) {
        renderFilterPanel(col, floatingPanel);
        if (openTriggerEl) positionFloatingPanel(openTriggerEl);
      }
    }

    // Färbt jeden Filterknopf der Seite: blau, wenn seine Spalte filtert,
    // und als "offen" markiert, solange sein Panel aufliegt. Gilt für die
    // Knöpfe im Tabellenkopf (Liste) genauso wie für die Knopfreihe (Karte)
    // - beide tragen die Klasse .col-filter-btn und ihr data-col.
    // Färbt die Filterknöpfe DIESER Bedieneinheit: blau, wenn ihre Spalte
    // filtert, und als "offen" markiert, solange ihr Panel aufliegt.
    //
    // Bewusst über `buttons` und NICHT über
    // `document.querySelectorAll('.col-filter-btn')`: Auf einer Seite
    // kann es mehrere Bedieneinheiten mit eigenem Zustand geben (die
    // Liste hat ihre Spaltenköpfe, der Abo-Dialog in events.html seine
    // eigene Knopfreihe mit einem zweiten Filterzustand). Eine globale
    // Abfrage hätte die Knöpfe der einen Einheit nach dem Zustand der
    // anderen gefärbt - je nachdem, welche zuletzt gezeichnet hat.
    //
    // Abgehängte Knöpfe fallen dabei heraus: `buildHeader()` in der
    // Liste baut die Spaltenköpfe bei jedem Ausgangspunkt neu, die alten
    // bleiben sonst für immer in der Sammlung.
    // Die Pille trägt KEINEN Wert mehr - nur ihren Spaltennamen und den
    // Zustand (gesetzt: gefüllte Fläche, offen: Akzentrand). Vom
    // 21.09.2026 bis zum selben Abend stand "Sportart: Laufen" in der
    // Pille, gerechnet aus den Chips; der Nutzer hat es zurückgenommen:
    // "Wenn ich einen Filter aktiviere, dann muss nicht wo ich den Filter
    // aktiviere auch noch darstehen was ich ausgewählt habe. Das steht ja
    // schon weiter unten und ist somit dann doppelt. ... Dann wird die
    // gesamte Zeile auch zu Lang." Der Wert steht einmal: in der
    // Chip-Zeile neben "Filter löschen" (Liste UND Karte).
    function updateIndicators() {
      for (let i = buttons.length - 1; i >= 0; i--) {
        if (!buttons[i].isConnected) buttons.splice(i, 1);
      }
      buttons.forEach(btn => {
        const col = btn.dataset.col;
        btn.classList.toggle('has-filter', columnHasFilter(col));
        btn.classList.toggle('open', openColKey === col);
        // Für Tastatur und Screenreader: der Knopf öffnet ein Panel, und
        // ob es offen ist, steht nicht nur in der Farbe.
        btn.setAttribute('aria-haspopup', 'dialog');
        btn.setAttribute('aria-expanded', openColKey === col ? 'true' : 'false');
      });
    }

    // Einen fremd gebauten Knopf (Liste: im Tabellenkopf) an das Panel
    // hängen.
    function attachButton(btn, col) {
      btn.dataset.col = col.key;
      // Der Tabellenkopf wird neu gebaut, WÄHREND ein Panel offen ist: Ein
      // Ausgangspunkt im Stadt/Ort-Filter schaltet die Entfernungs-Spalte
      // zu, also ruft setOrigin() buildHeader() - und ersetzt dabei jeden
      // Spaltenknopf durch einen neuen. Der alte Knopf, an dem das Panel
      // hing, war danach aus dem Dokument gelöst; sein
      // getBoundingClientRect() lieferte Nullen und das Panel klebte in
      // der linken oberen Ecke, weit weg von seiner Spalte (vom Nutzer
      // gemeldet). Der neue Knopf derselben Spalte übernimmt deshalb die
      // Ankerrolle.
      //
      // Positioniert wird hier noch nicht: Der Knopf hängt in diesem
      // Moment meist noch nicht im Dokument (der Aufrufer fügt ihn erst
      // danach ein), hätte also selbst keine Position. Das erledigt der
      // refresh() des folgenden render() bzw. das nächste Scrollen.
      if (openColKey === col.key) openTriggerEl = btn;
      // In die eigene Sammlung, damit updateIndicators() nur die Knöpfe
      // DIESER Bedieneinheit färbt (siehe dort).
      if (buttons.indexOf(btn) < 0) buttons.push(btn);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (openColKey === col.key) closePanel();
        else openPanel(col, btn);
      });
      // Escape, während der Fokus noch am Knopf steht (das Panel öffnet
      // sich ohne den Fokus mitzunehmen - eine Maus-Bedienung soll nicht
      // plötzlich im Panel landen).
      btn.addEventListener('keydown', (ev) => {
        if ((ev.key === 'Escape' || ev.key === 'Esc') && openColKey === col.key) {
          ev.stopPropagation();
          closePanel(true);
        }
        // Pfeil nach unten öffnet das Panel und geht hinein - dasselbe
        // Muster wie bei einer Auswahlliste.
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          if (openColKey !== col.key) openPanel(col, btn);
          const erstes = floatingPanel.querySelector(
            'input:not([disabled]), button:not([disabled]), select, a[href]');
          if (erstes) erstes.focus();
        }
      });
    }

    // Knopfreihe mit Beschriftung (Karte): "Land ▾". Dieselben Panels wie
    // in der Liste, nur ohne Tabelle drumherum.
    // `opts.ohne`: Spalten, die hier keinen Knopf bekommen. Der
    // Abo-Dialog lässt damit „Datum" weg - ein Abo schaut in die
    // Zukunft, ein Datumsfilter wäre dort sinnlos.
    // `opts.order`: Reihenfolge der Knöpfe (Spaltenschlüssel). Die Liste
    // zeigt seit dem 21.09.2026 dieselbe Knopfreihe wie die Karte - über
    // der Tabelle statt in den Spaltenköpfen, in der Reihenfolge der
    // Vorlage des Nutzers (Datum, Sportart, Kategorie, Länge, Ort, Land).
    // Die Pille zeigt nur den Spaltennamen; ob sie gesetzt ist, sagt die
    // Fläche (siehe updateIndicators) - den Wert nennt die Chip-Zeile.
    function buildButtonBar(container, opts) {
      const ohne = (opts && opts.ohne) || [];
      const order = (opts && opts.order) || COLUMNS.map(c => c.key);
      container.innerHTML = '';
      buttons.length = 0;
      order.map(key => COLUMNS.find(c => c.key === key)).filter(col => col && ohne.indexOf(col.key) < 0).forEach(col => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'col-filter-btn';
        btn.innerHTML = `<span class="fb-label">${escapeHtml(t(col.labelKey))}</span>`
          + `<span class="fb-caret" aria-hidden="true">`
          + '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor"'
          + ' stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>'
          + '</span>';
        attachButton(btn, col);       // meldet den Knopf auch an `buttons`
        container.appendChild(btn);
      });
      updateIndicators();
    }

    // Klick außerhalb schließt das Panel; Scrollen und Verkleinern lassen
    // es seinem Knopf folgen.
    document.addEventListener('click', (ev) => {
      if (openColKey === null) return;
      // composedPath() statt ev.target/.contains(): ein Klick auf ein Element,
      // das sein eigener Handler synchron neu rendert (z. B. Sportart-Tabs),
      // hängt das Zielelement aus - .contains() würde das fälschlich als
      // "Klick außerhalb" werten und das Panel sofort wieder schließen.
      const path = ev.composedPath ? ev.composedPath() : [ev.target];
      if (!path.includes(floatingPanel)) {
        closePanel();
      }
    });
    // Das Panel ist `fixed` positioniert und hängt optisch an seinem
    // Spaltenknopf. Scrollt die Seite oder die Tabelle, wandert es
    // deshalb mit - statt sich, wie früher, einfach zu schließen.
    //
    // Das Schließen ging auf schmalen Bildschirmen schief: Dort ist
    // die Tabelle breiter als das Fenster, die Spalten ab "Stadt/Ort"
    // erreicht man nur durch waagerechtes Scrollen. Ein Scroll-Ereignis,
    // das kurz vor dem Tippen ausgelöst wurde (iOS scrollt nach dem
    // Wischen noch nach), wird erst NACH dem Klick zugestellt: Das
    // Panel ging auf und sofort wieder zu. Auf 390 px Breite ließ sich
    // der Stadt/Ort-Filter so gar nicht öffnen.
    //
    // Dasselbe beim Verkleinern: Auf Android schiebt die
    // Bildschirmtastatur das Fenster zusammen und löst `resize` aus -
    // ein Tippen ins Namens- oder Ortssuchfeld hätte das Panel
    // geschlossen, bevor der erste Buchstabe drin war.
    let folgeFrame = null;
    const folgeDemKnopf = () => {
      if (openColKey === null || !openTriggerEl || folgeFrame !== null) return;
      // requestAnimationFrame: Während eines Schwungs feuern
      // Scroll-Ereignisse dicht an dicht, neu positioniert werden muss
      // aber höchstens einmal pro Bild.
      folgeFrame = requestAnimationFrame(() => {
        folgeFrame = null;
        if (openColKey === null || !openTriggerEl) return;
        if (isTriggerVisible(openTriggerEl)) positionFloatingPanel(openTriggerEl);
        else closePanel();   // ohne sichtbaren Anker schwebt es nur herum
      });
    };
    window.addEventListener('scroll', folgeDemKnopf, true);
    window.addEventListener('resize', folgeDemKnopf);
    // ---------- Die Mastersuche ----------
    //
    // EIN Feld über Eventname, Wettbewerb und Ort (EF.matchEvent, Feld
    // `suche`), mit ✕ und Vorschlagsliste. Ursprünglich nur in der Liste;
    // seit dem 19.09.2026 auch auf der Karte (vom Nutzer gewünscht) -
    // deshalb hier, nicht zweimal in den Seiten.
    //
    // Der Filterzustand wird bei JEDEM Tastendruck gesetzt, nur das
    // Neuzeichnen (onChange) wartet 180 ms: Über 4.000 Events zu filtern
    // und Tabelle bzw. Marker neu zu bauen kostet auf einem Handy mehr
    // als der Abstand zwischen zwei Tastendrücken. Enter zeichnet sofort.
    //
    // Vorschläge: Der Anlass war die Frage nach einer VERANSTALTER-Spalte.
    // Gemessen an den Daten lohnt die nicht (größte Serie 21
    // Veranstaltungen, nennenswert rund elf) - eine Spalte kostete Platz,
    // den die Werkzeugleiste auf dem Laptop nicht hat, ein Vorschlag im
    // Suchfeld kostet keinen. Der Index (EF.buildSuggestions) entsteht
    // ERST BEIM ERSTEN TIPPEN, nicht beim Laden: 35 ms bei 4.335 Events,
    // 112 ms bei 20.000 - das gehört nicht in den ersten Seitenaufbau.
    //
    // buildSearch(container) füllt den Container (Klasse .master-search)
    // und gibt { sync, input } zurück. sync() gleicht Feld, ✕ und
    // Platzhalter an Zustand und Sprache an - nach jedem Neuzeichnen
    // aufrufen. Die Ids (master-search, -clear, -list) sind fest: Es
    // gibt EIN solches Feld je Seite, und der Rauchtest greift darauf zu.
    function buildSearch(container) {
      container.classList.add('master-search');
      container.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none"'
        + ' stroke="currentColor" stroke-width="2" stroke-linecap="round"'
        + ' stroke-linejoin="round" aria-hidden="true">'
        + '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
        + '<input type="search" id="master-search" autocomplete="off" enterkeyhint="search"'
        + ' role="combobox" aria-expanded="false" aria-autocomplete="list"'
        + ' aria-controls="master-search-list">'
        + '<button type="button" id="master-search-clear" hidden aria-label="">&#10005;</button>'
        + '<ul class="search-suggest" id="master-search-list" role="listbox" hidden></ul>';
      const feld = container.querySelector('input');
      const kreuz = container.querySelector('button');
      const liste = container.querySelector('ul');
      let timer = null;
      let vorschlagIndex = null;
      let vorschlagTreffer = [];
      let vorschlagAktiv = -1;      // -1 = nichts hervorgehoben
      let ortTimer = null;          // Ortserkennung nach einer Tipp-Pause

      function holeVorschlagIndex() {
        if (vorschlagIndex === null) vorschlagIndex = EF.buildSuggestions(getEvents());
        return vorschlagIndex;
      }
      function zeichneJetzt() {
        if (timer !== null) { clearTimeout(timer); timer = null; }
        onChange();
      }
      function schliesseVorschlaege() {
        liste.hidden = true;
        liste.innerHTML = '';
        vorschlagTreffer = [];
        vorschlagAktiv = -1;
        feld.setAttribute('aria-expanded', 'false');
        feld.removeAttribute('aria-activedescendant');
      }
      function hebeVorschlagHervor(i) {
        vorschlagAktiv = i;
        [...liste.children].forEach((li, n) => {
          li.setAttribute('aria-selected', n === i ? 'true' : 'false');
        });
        if (i < 0) { feld.removeAttribute('aria-activedescendant'); return; }
        feld.setAttribute('aria-activedescendant', 'ms-opt-' + i);
        const li = liste.children[i];
        if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
      }
      function zeigeVorschlaege() {
        const q = feld.value.trim();
        vorschlagTreffer = q.length >= 2 ? EF.matchSuggestions(holeVorschlagIndex(), q, 8) : [];
        // Dazu bis zu drei Orte aus places.json als Umkreis-Vorschlag -
        // auch Orte OHNE eigenes Event („Krailling"). Die Datei kommt
        // erst mit dem ersten Tippen; ist sie da, wird neu gezeichnet.
        if (q.length >= 3) {
          if (placesState === 'ready') {
            searchPlaces(q).slice(0, 3).forEach(ort => vorschlagTreffer.push({ art: 'umkreis', text: ort.name, ort }));
          } else if (placesState !== 'error') {
            // Mit dem dann AKTUELLEN Feldinhalt neu zeichnen - bis die
            // Datei da ist, hat man meist weitergetippt.
            loadPlaces().then(() => { if (placesState === 'ready' && document.activeElement === feld) zeigeVorschlaege(); });
          }
        }
        if (!vorschlagTreffer.length) { schliesseVorschlaege(); return; }
        liste.setAttribute('aria-label', t('vorschlag_liste'));
        const km = state.radiusKm != null ? state.radiusKm : RADIUS_DEFAULT_KM;
        liste.innerHTML = vorschlagTreffer.map((v, i) => {
          if (v.art === 'umkreis') {
            const ort = v.ort;
            const meta = [ort.region, tv('land', LAND_BY_CODE[ort.land] || ort.land)].filter(Boolean).join(' · ');
            return `<li role="option" id="ms-opt-${i}" aria-selected="false" data-i="${i}" class="vs-umkreis">`
              + `<span class="vs-text">📍 ${EF.escapeHtml(ort.name)}<span class="vs-meta"> ${EF.escapeHtml(meta)}</span></span>`
              + `<span class="vs-km">${EF.escapeHtml(t('vorschlag_umkreis', km))}</span></li>`;
          }
          // t(key, ...args) ruft einen Funktions-Text SELBST auf - also
          // t(key, wert), nicht t(key)(wert).
          const hinweis = t(v.art === 'ort' ? 'vorschlag_ort' : 'vorschlag_serie', v.anzahl);
          return `<li role="option" id="ms-opt-${i}" aria-selected="false" data-i="${i}">`
            + `<span class="vs-text">${EF.escapeHtml(v.text)}</span>`
            + `<span class="vs-anzahl" aria-label="${EF.escapeHtml(hinweis)}">${v.anzahl}</span></li>`;
        }).join('');
        liste.hidden = false;
        feld.setAttribute('aria-expanded', 'true');
        hebeVorschlagHervor(-1);
      }
      // Ein Ort wird zum Ausgangspunkt der Umkreissuche (wie im Filter
      // „Ort & Umkreis"), die Textsuche leert sich dabei - sonst bliebe
      // „Krailling" als Textfilter stehen und fände wieder nichts.
      function setzeOrtAlsUmkreis(ort) {
        if (ortTimer !== null) { clearTimeout(ortTimer); ortTimer = null; }
        setOrigin({ lat: ort.lat, lon: ort.lon, label: ort.name });
        feld.value = '';
        state.suche = '';
        kreuz.hidden = true;
        schliesseVorschlaege();
        zeichneJetzt();
      }
      // Erkennt eine Eingabe als Ort: Trifft der Text KEIN Event, heißt
      // aber ein Ort aus places.json genau so („Krailling", „krailling",
      // „Muenchen"), wird daraus die Umkreissuche um diesen Ort. Nur bei
      // null Treffern: „Lauf", „Halle" oder „Wald" sind auch Orte, wer das
      // tippt, meint aber meist das Wort - dafür gibt es den
      // Umkreis-Vorschlag in der Liste. Gibt es den Namen mehrfach, gilt
      // der größte Ort (places.json ist nach Einwohnern sortiert).
      function pruefeOrt() {
        if (ortTimer !== null) { clearTimeout(ortTimer); ortTimer = null; }
        const q = feld.value.trim();
        const norm = normalizePlaceText(q);
        if (norm.length < 2) return;
        const needle = q.toLowerCase();
        if (getEvents().some(e => EF.sucheHeuhaufen(e).includes(needle))) return;
        loadPlaces().then(() => {
          if (!placesIndex || feld.value.trim() !== q) return;
          const ort = placesIndex.find(o => o.norm === norm);
          if (ort) setzeOrtAlsUmkreis(ort);
        });
      }
      function uebernimmVorschlag(i) {
        const v = vorschlagTreffer[i];
        if (!v) return;
        if (v.art === 'umkreis') { setzeOrtAlsUmkreis(v.ort); return; }
        feld.value = v.text;
        state.suche = v.text;
        kreuz.hidden = false;
        schliesseVorschlaege();
        zeichneJetzt();
      }

      // EIN Listener an der Liste, nicht einer je Eintrag. `mousedown`
      // statt `click`: Ein Klick würde erst das `focusout` des Feldes
      // auslösen, das die Liste schließt, und ginge dann ins Leere.
      liste.addEventListener('mousedown', (ev) => {
        const li = ev.target.closest('li[data-i]');
        if (!li) return;
        ev.preventDefault();
        uebernimmVorschlag(Number(li.dataset.i));
      });
      feld.addEventListener('input', () => {
        state.suche = feld.value;
        kreuz.hidden = !feld.value;
        zeigeVorschlaege();
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => { timer = null; onChange(); }, 180);
        // Ob die Eingabe ein Ort ist, erst nach einer längeren Pause
        // prüfen: Mitten im Tippen das Feld zu leeren, wäre ein Ärgernis.
        if (ortTimer !== null) clearTimeout(ortTimer);
        ortTimer = setTimeout(pruefeOrt, 900);
      });
      feld.addEventListener('keydown', (ev) => {
        const offen = !liste.hidden && vorschlagTreffer.length > 0;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          if (!offen) { zeigeVorschlaege(); return; }
          ev.preventDefault();
          const schritt = ev.key === 'ArrowDown' ? 1 : -1;
          const anzahl = vorschlagTreffer.length;
          // Über den Rand hinaus landet man wieder im Feld (-1), nicht am
          // anderen Ende: Die Eingabe ist der Ausgangspunkt, kein Ring.
          let neu = vorschlagAktiv + schritt;
          if (neu >= anzahl) neu = -1;
          if (neu < -1) neu = anzahl - 1;
          hebeVorschlagHervor(neu);
          return;
        }
        if (ev.key === 'Escape') {
          if (offen) { ev.preventDefault(); schliesseVorschlaege(); }
          return;
        }
        if (ev.key !== 'Enter') return;
        // Enter auf einem hervorgehobenen Vorschlag übernimmt ihn, sonst
        // zeichnet es die Suche sofort (ohne die 180 ms abzuwarten).
        if (offen && vorschlagAktiv >= 0) {
          ev.preventDefault();
          uebernimmVorschlag(vorschlagAktiv);
          return;
        }
        schliesseVorschlaege();
        zeichneJetzt();
        pruefeOrt();
      });
      // Verlässt der Fokus das Feld UND die Liste, ist die Auswahl vorbei.
      // `relatedTarget === null` heißt nur, dass das Fenster den Fokus
      // verloren hat - dieselbe Unterscheidung wie beim Filter-Panel.
      feld.addEventListener('focusout', (ev) => {
        if (ev.relatedTarget && !liste.contains(ev.relatedTarget)) schliesseVorschlaege();
      });
      kreuz.addEventListener('click', () => {
        if (ortTimer !== null) { clearTimeout(ortTimer); ortTimer = null; }
        feld.value = '';
        state.suche = '';
        kreuz.hidden = true;
        schliesseVorschlaege();
        feld.focus();
        zeichneJetzt();
      });

      // Das Feld an Zustand und Sprache angleichen - der Chip „Suche: …"
      // und „Filter zurücksetzen" ändern den Zustand, ohne das Feld
      // anzufassen. Nicht, während jemand darin tippt: Dann ist das Feld
      // die Quelle.
      function sync() {
        feld.placeholder = t('suche_platzhalter');
        feld.setAttribute('aria-label', t('suche_platzhalter'));
        kreuz.setAttribute('aria-label', t('suche_leeren'));
        kreuz.hidden = !state.suche;
        if (document.activeElement === feld) return;
        if (feld.value !== state.suche) feld.value = state.suche;
        // Der Zustand kam von außen (Chip entfernt, „Filter löschen") -
        // dann gehört auch die Vorschlagsliste zu.
        if (!liste.hidden) schliesseVorschlaege();
      }
      return { sync, input: feld };
    }

    return {
      COLUMNS,
      attachButton,
      buildButtonBar,
      buildSearch,
      open: openPanel,
      close: closePanel,
      refresh,
      reposition,
      updateIndicators,
      columnHasFilter,
      options: columnOptions,
      availableArt2Options,
      pruneDistanceCategoriesForArt1,
      openKey: () => openColKey,
      panelHasFocus: () => floatingPanel.contains(document.activeElement),
      // Die Eingabe im Ortssuchfeld ist kein Filter, überlebt aber das
      // Neuzeichnen des Panels - beim Zurücksetzen muss sie mit weg.
      resetTransient: () => { placeQuery = ''; }
    };
  }

  // ---------- Das Filter-Blatt auf dem Handy ----------
  //
  // Unter 901 px stehen die Filterpillen nicht mehr in der Leiste, sondern
  // in einem Blatt von unten (site.css, .filter-sheet). Anlass
  // (13.10.2026, Messung auf einem iPhone-Viewport): Kopfzeile, Suchfeld,
  // sieben Pillen, zwei Knöpfe, Trefferzeile und zwei Reihen Sortierpillen
  // brauchten zusammen ~600 px - die erste Veranstaltung lag unter dem
  // Bildrand, auf der Karte blieben 398 px Karte. In der Leiste bleiben
  // Suchfeld und ein Knopf "Filter" mit der Zahl der gesetzten Filter.
  //
  // Am Rechner ist das Blatt `display: contents`: Die Pillen stehen wie
  // bisher in der Leiste - DIESELBEN Knoten, kein zweites Markup, kein
  // Umhängen im DOM. Das Filter-Panel wird, solange das Blatt offen ist,
  // in das Blatt gehängt (panelParent in create()), damit es über dem
  // Blatt liegt (Stapelkontext) - derselbe Weg wie im Abo-Dialog.
  //
  // Dieselbe Mechanik trägt seit dem 14.10.2026 auch das Sortier-Blatt
  // der Liste (Knopf "Sortieren" zwischen "Filter" und "E-Mail-Abo"):
  // `bodyClass` ist die Klasse am <body>, solange das Blatt offen ist,
  // `focusSelector` das Element, das beim Öffnen den Fokus bekommt.
  //
  // opts: { button, sheet, scrim, closeBtn, doneBtn, mediaQuery, onToggle,
  //         bodyClass = 'filter-sheet-offen', focusSelector = '.col-filter-btn' }
  function filterSheet(opts) {
    const button = opts.button;
    const sheet = opts.sheet;
    const scrim = opts.scrim || null;
    const bodyClass = opts.bodyClass || 'filter-sheet-offen';
    const focusSelector = opts.focusSelector || '.col-filter-btn';
    const mq = opts.mediaQuery
      || (global.matchMedia ? global.matchMedia('(max-width: 900px)') : null);
    const aktiv = () => !!(mq && mq.matches);
    let offen = false;

    function setze() {
      const o = offen && aktiv();
      document.body.classList.toggle(bodyClass, o);
      if (scrim) scrim.hidden = !o;
      button.setAttribute('aria-expanded', o ? 'true' : 'false');
      if (opts.onToggle) opts.onToggle(o);
    }
    // Die Zurück-Taste schließt das Blatt (14.10.2026, für Android - dort
    // ist "Zurück" DER Weg, etwas zu schließen). Beim Öffnen ein Eintrag
    // im Verlauf (pushState, dieselbe Adresse), popstate schließt; wer
    // über ✕, "Events anzeigen", Schleier oder Escape schließt, bekommt
    // den Eintrag per history.back() wieder weggenommen, sonst führte das
    // nächste "Zurück" ins Leere. Nach jedem Zurück ruft opts.onPop die
    // Seite, damit sie ihre Adresse nachschreibt (replaceState in
    // writeUrlState trifft nur den jeweils aktuellen Eintrag; ein Filter,
    // der im Blatt gesetzt wurde, stünde sonst nicht in der Adresse).
    // Dieselbe Mechanik hat das Detail-Blatt der Liste (events.html).
    let imVerlauf = false;
    let eigenesZurueck = false;
    function merkeImVerlauf() {
      if (imVerlauf || !aktiv() || !global.history || !global.history.pushState) return;
      try {
        global.history.pushState({ eeFilterBlatt: true }, '', global.location.href);
        imVerlauf = true;
      } catch (e) { /* ignorieren - dann schließt nur das ✕ */ }
    }
    function nimmAusVerlauf() {
      if (!imVerlauf) return;
      imVerlauf = false;
      eigenesZurueck = true;
      try { global.history.back(); } catch (e) { eigenesZurueck = false; }
    }
    global.addEventListener('popstate', () => {
      if (eigenesZurueck) {
        eigenesZurueck = false;
        if (opts.onPop) opts.onPop();
        return;
      }
      if (!imVerlauf) return;
      imVerlauf = false;
      if (offen) { offen = false; setze(); }
      if (opts.onPop) opts.onPop();
    });
    function open() {
      offen = true;
      setze();
      merkeImVerlauf();
      // Der Fokus geht in das Blatt (erste Pille bzw. die gewählte
      // Sortierung), Escape und ✕ bringen ihn zurück auf den Knopf.
      const erste = sheet.querySelector(focusSelector);
      if (erste) { try { erste.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
    }
    function close(zurueckZumKnopf) {
      if (!offen) return;
      offen = false;
      setze();
      nimmAusVerlauf();
      if (zurueckZumKnopf) { try { button.focus(); } catch (e) { /* egal */ } }
    }
    button.addEventListener('click', () => { if (offen) close(); else open(); });
    if (opts.closeBtn) opts.closeBtn.addEventListener('click', () => close(true));
    if (opts.doneBtn) opts.doneBtn.addEventListener('click', () => close(true));
    if (scrim) scrim.addEventListener('click', () => close());
    // Escape schließt das Blatt - aber nicht, solange ein Filter-Panel
    // offen ist: Das hat seinen eigenen Escape (und stoppt ihn ohnehin).
    document.addEventListener('keydown', (ev) => {
      if ((ev.key !== 'Escape' && ev.key !== 'Esc') || !offen || !aktiv()) return;
      if (document.querySelector('.filter-panel:not([hidden])')) return;
      ev.preventDefault();
      close(true);
    });
    // Wechselt das Fenster die Breite (Tablet gedreht), gilt die Klasse
    // sofort oder gar nicht mehr - sonst bliebe am Rechner der
    // Seiten-Scroll gesperrt.
    if (mq) {
      const beiWechsel = () => setze();
      if (mq.addEventListener) mq.addEventListener('change', beiWechsel);
      else if (mq.addListener) mq.addListener(beiWechsel);
    }
    const badge = button.querySelector('.fsb-badge');
    return {
      el: sheet,
      open,
      close,
      isOpen: () => offen && aktiv(),
      aktiv,
      // Zahl der gesetzten Filter am Knopf (ohne die Suche - die steht
      // daneben im Feld). Ohne .fsb-badge (Sortieren) wird der Knopf
      // nur gefüllt.
      setBadge(n) {
        button.classList.toggle('has-filter', n > 0);
        if (!badge) return;
        badge.textContent = n > 0 ? String(n) : '';
        badge.hidden = !(n > 0);
      },
      // Beschriftungen je Sprache: Knopf, Titel, ✕, "N Events anzeigen".
      setTexts(texte) {
        const label = button.querySelector('.fsb-label');
        if (label && texte.label != null) label.textContent = texte.label;
        if (texte.label != null) button.setAttribute('aria-label', texte.label);
        const titel = sheet.querySelector('.filter-sheet-titel');
        if (titel && texte.label != null) titel.textContent = texte.label;
        if (opts.closeBtn && texte.close != null) opts.closeBtn.setAttribute('aria-label', texte.close);
        if (opts.doneBtn && texte.done != null) opts.doneBtn.textContent = texte.done;
      }
    };
  }

  global.EnduranceFilterUI = { I18N, COLUMNS, create, filterSheet };
})(typeof window !== 'undefined' ? window : globalThis);
