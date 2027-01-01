# Enduranceevents

[![Tests](https://github.com/AntDon930/Enduranceevents/actions/workflows/ci.yml/badge.svg)](https://github.com/AntDon930/Enduranceevents/actions/workflows/ci.yml)

Öffentliche Webseite mit einer gefilterten Liste von Ausdauersport-Events
(Laufen, Schwimmen, Fahrrad, Triathlon) in Deutschland, Österreich und der
Schweiz.

## Struktur

- `events.json` – Datenquelle mit den Beispiel-Events. Felder pro Event:
  - `land` – Deutschland / Österreich / Schweiz
  - `name` – Name des Events
  - `standort` – Ort des Events
  - `lat` / `lon` – Koordinaten des Standorts (Dezimalgrad), werden für die
    Umkreissuche benötigt
  - `art1` – Laufen / Schwimmen / Fahrrad / Triathlon
  - `art2` – Unterkategorie, abhängig von `art1` (siehe `ART2_BY_ART1` unten)
  - `datum_start` / `datum_ende` – Datum im Format `YYYY-MM-DD`
  - `anmeldeschluss` – Anmeldeschluss-Datum im Format `YYYY-MM-DD` (optional,
    wird von keinem Scraper befüllt und in der UI nicht mehr angezeigt/
    gefiltert - die Daten dazu sind bei den meisten Quellen nicht
    zuverlässig auffindbar, siehe "Entfernte Anmeldung-Spalte" unten;
    das Feld bleibt im Schema für eigene, manuell gepflegte Events)
  - `laenge_km` – Streckenlänge in Kilometern, **immer auf eine
    Dezimalstelle gerundet**. Die Quellen geben dieselbe Strecke
    unterschiedlich genau an (Marathon mal als „42,195 km", mal als
    „42,2 km"; Halbmarathon als „21,0975 km"); gespeichert und angezeigt
    wird einheitlich `42.2` bzw. `21.1` (siehe `scraper_lib.round_km()`).
  - `dauer_h` – Dauer in **Stunden** bei zeitlich begrenzten Rennen
    (24-Stunden-Lauf, 6h, 12h). Solche Rennen haben keine feste Strecke:
    gelaufen wird, so weit man in der Zeit kommt. In der Liste erscheint
    die Dauer in derselben Spalte wie die Distanz („24 h" statt
    „42.2 km", siehe `formatLength()` in `events.html`), und im
    Länge-Filter gibt es dafür die Kategorie „Zeitrennen".

    Bewusst ein **eigenes Feld**: eine Dauer in `laenge_km` zu schreiben
    würde den Von/Bis-Filter, die Sortierung und die Distanz-Kategorien
    durcheinanderbringen (was ist „zwischen 10 und 20" bei einem
    24-Stunden-Lauf?). Ist eine Distanz bekannt, hat sie in der Anzeige
    **Vorrang**: beim „24h Mad Chicken Run | Marathon, 42 km" ist das
    „24h" der Name der Veranstaltung, die Zeile selbst aber eine feste
    42-km-Strecke.
  - `wettbewerb` – Bezeichnung der konkreten Strecke innerhalb der
    Veranstaltung (optional, z. B. `"Moslig 8000"` oder `"Halbmarathon"`).
    Veranstaltungen bieten fast immer mehrere Strecken an; jede wird zu
    einem eigenen Eintrag, und dieses Feld sagt, welche gemeint ist (siehe
    „Mehrere Strecken pro Veranstaltung" unten).

    **In der Anzeige nur, wenn es etwas sagt**: Die Quellen benennen einen
    Wettbewerb oft schlicht mit seiner Distanz („50 km") oder deren
    kanonischem Namen („Halbmarathon"). Das steht schon in der
    Längen-Spalte – im Detailbereich erschien es dadurch zweimal („Race
    50 km" über „Length 50 km"), und bei gerundeten Quellenangaben sah es
    nach einem Widerspruch aus (Unterzeile „6 km" über der Spalte
    „5.5 km"). `displayWettbewerb()` in `events.html` blendet solche
    Labels aus; „Laufen", „Wandern", „Moslig 8000" oder „5×5 km Staffel"
    bleiben sichtbar. Von 3417 Labels sind damit 1273 sichtbar.

    Das Feld bleibt dabei **in `events.json` erhalten** – die
    Duplikat-Erkennung braucht es: Über das Label „Halbmarathon" wurde der
    doppelte München-Halbmarathon überhaupt erst gefunden (siehe
    `_name_tokens()`).
  - `veranstalter_url` – Link zur **offiziellen Webseite des Laufs**, nicht
    zum Kalenderportal, über das wir ihn gefunden haben. Die Portale nennen
    die offizielle Seite auf ihrer Detailseite (running.life als Button
    „Webseite", laufen.de als „Mehr Infos und Anmeldung"), also gibt es
    keinen Grund, auf das Portal zu verlinken. Ein bereits gespeicherter
    Portallink wird ersetzt, sobald die offizielle Seite bekannt ist – auch
    über Quellgrenzen hinweg: laufen.de nennt für viele Events keine
    offizielle Seite, running.life aber schon, und über die
    Duplikat-Erkennung landet sie dann trotzdem im Eintrag (siehe
    `scraper_lib.update_existing_event()` und `PORTAL_DOMAINS`). Nur wenn
    keine Quelle eine offizielle Seite kennt, bleibt der Portallink als
    Notlösung stehen – geraten wird nie (die laufen.de-Detailseiten
    verlinken z. B. Dutzende Sponsoren, darunter irgendwo die echte Seite).

  **Neues Event ergänzen**: Ort per Kartendienst (z. B. Google Maps – Rechtsklick
  auf den Punkt zeigt die Koordinaten) nachschlagen und als `lat`/`lon` eintragen,
  sonst funktioniert die Umkreissuche für dieses Event nicht. `land` wird aus
  den Koordinaten abgeleitet und muss nicht per Hand gepflegt werden (siehe
  „Land" unten).

  **Mehrere Strecken pro Veranstaltung**: Eine Laufveranstaltung bietet
  fast immer mehrere Wettbewerbe an. Jeder Wettbewerb wird zu einem
  EIGENEN Eintrag mit eigener `laenge_km` und eigenem `wettbewerb`-Label;
  Name, Ort und Datum bleiben identisch. Beispiel „10. Schnebelhorn
  Panoramatrail" (Mosnang, CH): die Quelle listet sieben Wettbewerbe, nach
  der 5-km-Regel bleiben zwei Einträge übrig – „Moslig 8000" (8,5 km) und
  „Halbmarathon" (21,1 km). Die Kategorie (`art2`) wird pro Strecke
  bestimmt, damit bei einer Veranstaltung mit Halbmarathon UND Trailrun
  nicht beide Zeilen dieselbe Kategorie bekommen.

  Umgesetzt in `scraper_lib.parse_competitions()` /
  `expand_competitions()`; wo die Wettbewerbsliste steht, ist je Quelle
  unterschiedlich – siehe Docstring des jeweiligen Scrapers:

  | Quelle | Wo die Strecken stehen |
  |---|---|
  | laufen.de | Detailseite, zwei Layouts (`ul.all` und `ul.races` mit Streckenart) |
  | running.life | Aufzählung im Beschreibungstext der Detailseite (genau: „14,6 km"), sonst die Chips der Kalenderseite |
  | runningcompany.de | Distanz-Spalte der Monatstabelle, an Komma/Schrägstrich getrennt |

  Bei running.life ist die Aufzählung im Text die genauere Quelle: die
  Zusammenfassungs-Karten derselben Seite runden 14,6 km auf „15 km".
  Beim BraunenBerg-Lauf ergibt das die drei Strecken 32 km, 14,6 km und
  8,2 km.

  **Höhenprofil als Kategorie-Signal**: Nennt die Quelle Höhenmeter pro
  Strecke und sagt der Name nichts Spezifischeres, entscheidet der Anstieg
  pro Kilometer: ab 20 m/km gilt die Strecke als Berg-/Geländelauf und
  bekommt die Kategorie „Trail" (`scraper_lib.art2_from_elevation()`).
  Der „VR Bank – BraunenBerg-Lauf" über 14,6 km mit ca. 400 Hm (27 m/km)
  galt vorher als Straßenlauf. Ein flacher Stadtmarathon liegt bei unter
  5 m/km und bleibt unberührt; eine aus dem Namen erkannte Kategorie
  (Hindernis, Backyard Ultra, …) wird nie überschrieben.

  **Land**: Kalender nennen oft nur eine Postleitzahl, und eine
  vierstellige PLZ unterscheidet Österreich nicht von der Schweiz.
  `land` wird daher vorrangig aus der Landesangabe der Quelle gelesen
  (`(Schweiz)` ebenso wie Kürzel wie `(AUT)`, siehe
  `scraper_lib.LAND_ABBREVIATIONS`) und sonst per Reverse-Geocoding aus
  den Koordinaten bestimmt (`Geocoder.reverse_land()`, Ergebnisse
  gecacht). Bewusst NICHT aus dem Event-Namen geraten: der „25.
  Fränkische-Schweiz-Marathon" liegt in Bayern, nicht in der Schweiz
  (dieser Fehler stand real in `events.json`).

  **Duplikat-Prüfung**: Ein Event gilt als Duplikat, wenn Name + Startdatum
  + (gerundete) Distanz übereinstimmen (siehe `scraper_lib.dedupe_key()`
  bzw. die gleichnamige Funktion in `laufkalender_scraper.py`). Die
  Distanz ist bewusst Teil des Schlüssels: dieselbe Veranstaltung bietet
  am selben Tag oft mehrere Distanzen an (z. B. 10 km, Halbmarathon UND
  Marathon) - das sind unterschiedliche Einträge und erscheinen absichtlich
  einzeln in der Liste statt als ein zusammengefasster/verworfener
  Eintrag. Jeder Scraper prüft das selbst beim Schreiben in `events.json`;
  Welche Events neu auf der Seite stehen, meldet seit dem 20.10.2026
  `scripts/abo_meldung.py` nach dem Deploy an die E-Mail-Abos (siehe
  unten).

- `index.html` – Willkommensseite (Hero mit Slogan, Sportart-Kacheln,
  Kennzahlen-Leiste). Rein statisch, keine Datenabhängigkeit. Die
  Hero-Grafik (Verlauf, Konturlinien, gestrichelte Streckenroute mit
  Ziel-Pin und weißen Lauf-/Rad-/Schwimm-Linien-Icons auf der Route,
  im selben Stil wie die Icons der Sportart-Kacheln) ist selbst
  gebautes Inline-SVG statt eines Fotos – in dieser Umgebung sind
  externe Bild-CDNs (Unsplash, Wikimedia, Pexels, …) netzwerkseitig
  blockiert, daher kein Hotlinking/Download echter Fotos möglich. Die
  „Events entdecken"-Buttons verlinken auf `events.html`
  ohne Filter; jede Sportart-Kachel verlinkt mit
  `events.html?sportart=<Sportart>` (z. B. `?sportart=Fahrrad`) – die
  Liste liest diesen Parameter beim Laden aus und selektiert den
  Sportart-Filter direkt. Zweisprachig (DE/EN) über denselben
  `localStorage`-Schlüssel wie `events.html`, sodass die Sprachwahl beim
  Wechsel zur Liste erhalten bleibt.
- `events.html` – die eigentliche, filterbare Event-Liste. Kopfbereich im
  selben Verlauf-Design wie die Willkommensseite (Tabelle, Schriftart und
  Ausrichtung unverändert – nur die Optik von Kopfbereich und Buttons ist
  angeglichen); oben rechts ein „Startseite"-Button zurück zu
  `index.html`, ein „Karte"-Button zu `karte.html` (siehe unten) sowie
  der Login-Button (siehe „Login/Anmeldung einrichten"). Liest
  `events.json` per `fetch` ein. Excel-ähnliche Tabelle in dieser
  Spaltenreihenfolge, jede Spalte hat einen eigenen Filter im Spaltenkopf
  (▾-Symbol):
  1. **Name** – Textsuche (Eingabefeld, filtert live während des Tippens)
  2. **Datum** – aufklappbarer Baum Jahr → Monat → Tag (wie Excels
     Datums-AutoFilter); ein Jahr oder Monat auswählen selektiert
     automatisch alle enthaltenen Tage, einzelne Tage sind ebenfalls wählbar
  3. **Land** – Checkbox-Liste
  4. **Stadt/Ort** – reine **Umkreissuche**, in dieser Reihenfolge:
     „Aktuellen Standort verwenden" (Browser-Geolocation), darunter ein
     Regler für den Umkreis von **1 bis 200 km**, darunter ein Suchfeld
     für **Ort oder Postleitzahl**. Sobald ein Ausgangspunkt feststeht,
     schaltet sich der Umkreis mit 25 km ein (`RADIUS_DEFAULT_KM`); der
     Chip „Umkreis: 40 km um Fürth ×" entfernt beides wieder. Wird die
     Seite mit `?standort=<Stadt>` aufgerufen (Deep-Link von
     `karte.html`), ist der Ortsfilter beim Laden gesetzt und lässt sich
     über seinen Chip entfernen.

     Das Suchfeld kennt **alle** Orte und Postleitzahlen in Deutschland,
     Österreich und der Schweiz – nicht nur die mit Event (siehe
     „Ortsverzeichnis (places.json)"). Genau darum ging es: Wer in einem
     Ort ohne Rennen wohnt, will trotzdem wissen, was in 40 km Umkreis
     läuft. Die frühere Checkbox-Liste mit den ~2000 Orten aus
     `events.json` ist deshalb entfallen.

     Im Panel steht **nur, was beim Suchen hilft**: Meldungen wie „Kein
     Ort gefunden." oder „Ortsverzeichnis wird geladen…", sonst nichts.
     Ein erklärender Hinweistext und die Quellenangabe zu den Ortsdaten
     standen dort anfangs auch – beides war beim Suchen nur im Weg. Die
     von der Lizenz verlangte Namensnennung (GeoNames, CC BY 4.0) steht
     jetzt in der **Fußzeile von `index.html`** – und soll am Ende ins
     Impressum umziehen, sobald es eines gibt (siehe To-dos in
     `CLAUDE.md`): umziehen, nicht löschen.

     **Was der Regler tut**: Beim Ziehen (`input`) läuft nur die
     Beschriftung mit, gefiltert wird erst beim Loslassen (`change`) –
     sonst baut sich die ganze Tabelle bei jeder Fingerbewegung neu auf.
     Der Regler behält dabei bewusst den Fokus (Pfeiltasten), das Panel
     wird also nicht neu gezeichnet; Stellung und Beschriftung stimmen
     zu dem Zeitpunkt schon.

     **Zur Geolocation**: Der Standort-Button braucht einen sicheren
     Kontext – auf GitHub Pages (HTTPS) und über `http://localhost` geht
     er, über eine nackte `http://`-Adresse oder `file://` lehnen die
     Browser ihn ab; das sagt die Statuszeile dann auch so.

     Ob der Browser den Erlaubnis-Dialog überhaupt zeigt, entscheidet
     allein der Browser – eine Webseite kann ihn nicht erzwingen und
     nicht selbst einblenden. Gefragt wird nur beim *ersten* Mal pro
     Seite; danach merkt sich der Browser die Antwort. Ein „Nicht
     erlauben" wirkt deshalb dauerhaft, und ist die Ortung systemweit
     aus (iOS: Ortungsdienste, oder Safari steht auf „Ablehnen"),
     kommt gar kein Dialog: `getCurrentPosition()` antwortet sofort mit
     Fehlercode 1.

     Genau daran hängt die Unterscheidung im Fehler-Zweig: Kommt
     Fehlercode 1 in **unter 800 ms**, hat der Browser nicht gefragt –
     dann hilft nur die Einstellung, und das Panel blendet eine
     nummerierte Anleitung ein (iOS-Pfade für Apple-Geräte, sonst der
     Hinweis auf das Schloss-Symbol in der Adresszeile) plus den
     Hinweis, dass die Ort-/PLZ-Suche darunter ohne Freigabe
     funktioniert. Dauert die Ablehnung länger, hat der Nutzer den
     Dialog gerade selbst weggetippt – dann fragt der Browser beim
     nächsten Klick wieder, und die Statuszeile sagt genau das. Der
     Knopf wird nach einem Fehlversuch wieder aktiv und heißt dann
     „Standort erneut versuchen". Zeitüberschreitung (Fehlercode 3)
     hat weiterhin einen eigenen Text.

     Wo `navigator.permissions.query({name:'geolocation'})` unterstützt
     wird (Chrome, Firefox – Safari nicht überall, deshalb in
     `try/catch` **und** mit `.catch()`), steht der Hinweis schon beim
     Öffnen des Panels da, statt erst nach einem Klick, der nichts
     bewirken kann. `maximumAge: 300000` erlaubt dem Browser, eine
     Position aus den letzten fünf Minuten direkt zurückzugeben.

     Die iOS-Einstellungen liegen an zwei Stellen, beide müssen stimmen:
     Einstellungen → Apps → Safari → Standort (ältere iOS-Versionen:
     Einstellungen → Safari → Standort) und Einstellungen → Datenschutz
     & Sicherheit → Ortungsdienste → Safari-Websites.

     **Fallstrick, der hier einmal zugeschlagen hat**: Der Erfolgs-
     Callback setzt `state.origin` und ruft `render()`. `render()`
     zeichnet über `ui.refresh()` auch das offene Filter-Panel neu –
     aber nur, wenn der Fokus *nicht* darin liegt (sonst reißt eine
     Eingabe im Namensfeld ab). Der gerade geklickte Standort-Button liegt
     genau dort: das Panel blieb bei „Standort wird ermittelt…" stehen und
     der Umkreis-Regler ausgegraut, obwohl der Standort längst gespeichert
     war. Deshalb `geoBtn.blur()` vor `render()`. Wer an dieser Stelle
     etwas ändert: Jeder Button *innerhalb* eines Filter-Panels, der den
     Filterzustand ändert, braucht dasselbe.
  **Das Panel folgt seinem Spaltenknopf, es schließt sich nicht beim
  Scrollen.** Früher tat es das (`scroll` und `resize` riefen
  `closeFloatingPanel()`), und auf schmalen Bildschirmen war der
  Stadt/Ort-Filter damit **gar nicht zu öffnen**: Die Tabelle ist breiter
  als ein Telefon, die Spalten ab „Stadt/Ort" erreicht man nur durch
  waagerechtes Wischen – und das Scroll-Ereignis von kurz vor dem Tippen
  wird erst *nach* dem Klick zugestellt. Das Panel ging auf und sofort
  wieder zu. Dasselbe beim Verkleinern: Auf Android schiebt die
  Bildschirmtastatur das Fenster zusammen und löst `resize` aus – ein
  Tippen ins Namens- oder Ortssuchfeld hätte das Panel geschlossen,
  bevor der erste Buchstabe drin war.

  Diese ganze Mechanik – Knöpfe, Panel, Panel-Inhalte – steht seit dem
  Umbau in `filter-ui.js`/`filter-ui.css`, weil die Karte dieselben
  Filter bedienbar macht (siehe dort und bei `karte.html`). Beschrieben
  ist sie hier, weil man sie in der Liste zuerst sieht.

  Statt zu schließen positioniert sich das Panel jetzt neu
  (`folgeDemKnopf`, gedrosselt über `requestAnimationFrame`, weil
  Scroll-Ereignisse während eines Schwungs dicht an dicht feuern).
  Geschlossen wird nur, wenn sein Knopf gar nicht mehr zu sehen ist –
  geprüft gegen das Fenster **und** gegen den scrollenden
  Tabellen-Container (`isTriggerVisible`), denn ein waagerecht aus der
  Tabelle geschobener Spaltenkopf liegt zwar noch im Fenster, ist aber
  vom Container abgeschnitten.

  **Der Anker überlebt einen neu gebauten Tabellenkopf.** Ein
  Ausgangspunkt im Stadt/Ort-Filter schaltet die Entfernungs-Spalte zu,
  also ruft `setOrigin()` in `events.html` `buildHeader()` auf – und
  ersetzt dabei jeden Spaltenknopf durch einen neuen. Der alte Knopf, an
  dem das offene Panel hing, war danach aus dem Dokument gelöst; sein
  `getBoundingClientRect()` liefert lauter Nullen, und das Panel klebte
  in der linken oberen Ecke der Seite (vom Nutzer gemeldet, mit Foto).
  Drei Vorkehrungen, alle in `filter-ui.js`:

  1. `attachButton()` übergibt dem neuen Knopf derselben Spalte die
     Ankerrolle, wenn deren Panel gerade offen ist.
  2. `positionFloatingPanel()` und `isTriggerVisible()` prüfen
     `isConnected` – ein abgehängter Knopf verschiebt das Panel nicht
     mehr, es bleibt lieber stehen, wo es ist.
  3. `reposition()` richtet das offene Panel am **Ende** von `render()`
     neu aus. Früher genügte das `refresh()` am Anfang; seit es die
     Entfernungs-Spalte gibt, stehen die Spaltenbreiten dort noch gar
     nicht fest (`table.with-distance` wird erst beim Zeichnen gesetzt),
     der Knopf wandert danach noch um die Breite der neuen Spalte.

  5. **Sportart** – Checkbox-Liste (Laufen/Schwimmen/Fahrrad/Triathlon)
  6. **Kategorie** – Checkbox-Liste, deren Optionen von der Sportart-Auswahl
     abhängen. Zuordnung (als `ART2_BY_ART1` in `filter-ui.js`, dort
     anpassbar – die Liste und die Karte teilen sie sich):
     - *Laufen*: Straße, Trail, Bahn, Hindernis, Backyard Ultra.
       **„Trail" umfasst Trail-, Cross- UND Bergläufe** (vom Nutzer am
       19.09.2026 so entschieden – vorher „Trail/Cross" und daneben
       „Berg"). „Backyard Ultra" trifft „backyard" bzw. „last man
       standing" (gleiche Runde zur gleichen Stunde, bis nur noch eine
       Person weiterläuft); das Stichwort steht in der Prioritätsliste
       **hinter** „Trail" – ein „Backyard Ultra **Trail**" ist ein
       Trailrun, der das Wort nur im Namen trägt – und **vor** der
       Berg-/Höhenmeter-Zeile, damit ein Backyard mit Höhenmeter-Angabe
       ein Backyard bleibt. (Die Kategorie hieß bis zum 19.09.2026
       „Backcountry Ultra" und hatte das Stichwort „backcountry"; das ist
       weg, weil ein Backcountry Ultra ein langer Trailrun ist, kein
       Rundenformat.)
     - *Schwimmen*: Freiwasser, Becken
     - *Fahrrad*: Straße, Zeitfahren, Mountainbike, Gravel, Bahn, Cyclecross
     - *Triathlon*: Straße, Cross, Duathlon, Aquathlon, Swimrun,
       Quadrathlon, Indoor, Backyard Ultra – derselbe Wert wie beim
       Laufen, das Format ist dasselbe (Backyardman Würzburg).
  7. **Länge** – Sportart-Tabs (Laufen/Fahrrad/Schwimmen/Triathlon) mit
     sportartspezifischen Distanz-Schnellauswahlen plus dem allgemeinen
     Zahlenbereich von/bis (siehe unten); die Einheit „km" steht bereits in
     jeder Zelle, daher nur „Länge" als Spaltenname

  **Entfernte Anmeldung-Spalte**: Es gab früher eine achte Spalte
  „Anmeldung" (Offen/Geschlossen, aus `anmeldeschluss` berechnet). Sie
  wurde entfernt, weil der Anmeldeschluss bei so gut wie keiner der
  gescrapten Quellen zuverlässig im HTML steht - keine belastbare
  Datenbasis für einen Filter.

  **Sortierung**: Die Liste ist immer nach Datum sortiert, das
  nächstliegende (bevorstehende) Datum zuerst - ein einfacher
  ISO-Textvergleich genügt, weil vergangene Events gar nicht in der
  Liste stehen (siehe „Vergangene Events" unten). Der frühere
  Sonderfall, der sie ans Ende sortierte, ist damit entfallen.

  Die Spaltenbreiten sind fix zugeteilt (Name breiter, Länge schmaler) statt
  gleich verteilt, über `nth-child`-Selektoren im `<style>`-Block von
  `events.html`, dort bei Bedarf anpassbar. `body` hat `min-height: 100vh`,
  damit der Seitenhintergrund immer bis zum unteren Bildschirmrand reicht,
  auch wenn die Tabelle (z. B. bei wenigen Events oder auf sehr hohen
  Bildschirmen) nicht die volle Höhe ausfüllt.

  Aktive Filter erscheinen als Chips direkt neben der Ergebnisanzahl links
  oben (einzeln entfernbar), „Alle Filter zurücksetzen" rechts daneben -
  direkt über der Tabelle - löscht alles auf einmal. Klick auf eine Zeile
  zeigt rechts die Detailansicht.

  **Sortierung**: Jede Spaltenüberschrift ist ein Knopf - erster Klick
  sortiert aufsteigend, der zweite dreht die Richtung, ein Pfeil zeigt
  den Zustand (und `aria-sort` sagt es Vorleseprogrammen). Standard ist
  Datum aufsteigend, also der nächste Termin zuerst. Die Schlüssel stehen
  in `SORT_KEYS` und geben `[Gruppe, Wert]` zurück: Zeilen ohne
  verwertbare Angabe landen immer hinten, unabhängig von der Richtung.
  Bei der Länge gibt es drei Stufen - bekannte Distanz, dann Zeitrennen
  nach Dauer, dann alles ohne beides; Kilometer und Stunden werden nicht
  in eine Zahlenreihe gemischt.

  **Entfernungs-Spalte**: Sobald ein Ausgangspunkt gesetzt ist, erscheint
  hinter Stadt/Ort eine Spalte „Entfernung" (unter 10 km mit einer
  Dezimalstelle, darüber gerundet), und die Liste sortiert von selbst
  danach - solange noch die Standard-Sortierung aktiv ist; eine selbst
  gewählte bleibt unangetastet. Fällt der Ausgangspunkt weg, verschwinden
  Spalte und Sortierung wieder. Die Spaltenbreiten für diesen Fall stehen
  unter `table.with-distance` (`table-layout` ist fix).

  **Veranstaltungen zusammenfassen** (Schalter direkt hinter der
  Trefferzahl – er verändert, wie diese Zahl zu lesen ist): Eine
  Veranstaltung mit sechs Strecken füllt sonst sechs Zeilen. Der Schalter
  bündelt sie nach Name + Datum + Ort zu einer Zeile und zeigt in der
  Länge-Spalte die Spanne („5–42,2 km"). **Voreinstellung: an** – wer die
  Seite zum ersten Mal öffnet, sieht eine Zeile je Veranstaltung (so vom
  Nutzer gewünscht). Schaltet jemand um, merkt sich der Browser das in
  `localStorage` (`endurance-gruppiert`); nur eine solche eigene
  Entscheidung überschreibt die Voreinstellung, ein fehlender Eintrag
  nicht. In der Adresse steht deshalb nur die Abweichung (`gruppiert=0`),
  alte Links mit `gruppiert=1` bleiben gültig. Ein Klick auf die Zeile
  klappt die Strecken auf (Pfeil im runden Feld dreht sich,
  `aria-expanded` sagt es Vorleseprogrammen, und der Block bekommt einen
  Rahmen), ein Klick auf eine Strecke zeigt ihre Details. Die frühere
  Spalte „#" mit der Zahl der Strecken gibt es nicht mehr – sie wurde als
  Durchnummerierung gelesen.

  **Aufgeklappt zeigt die Veranstaltungszeile die erste Strecke selbst.**
  Zwei Strecken sind dann auch zwei Zeilen. Vorher waren es drei: die
  Zusammenfassung blieb stehen und wiederholte mit ihren Marken nur, was
  direkt darunter Zeile für Zeile stand (vom Nutzer gemeldet). Die
  Veranstaltungszeile wechselt daher ihren Inhalt - zugeklappt alle
  Längen als Marken und alle Kategorien, aufgeklappt Wettbewerb, Kategorie
  und Länge der ersten Strecke (`groupRowHtml()` prüft dafür `offen`),
  während `subRowsHtml()` nur noch `rows.slice(1)` ausgibt. Pfeil und
  Anzahl bleiben als Kennzeichen der Veranstaltung, die Schrift wird die
  der Unterzeilen (`tr.group-row.open`), damit die Zeilen einer
  Veranstaltung wie ein Block wirken. `klappeGruppe()` zeichnet deshalb
  jetzt auch die Veranstaltungszeile neu, statt nur den Pfeil zu drehen -
  weiterhin ohne `render()`, es bleibt bei den Zeilen dieser einen
  Veranstaltung.

  **Eine Veranstaltung mit nur einer Strecke lässt sich nicht
  aufklappen**: Die Unterzeile würde Wort für Wort dasselbe zeigen wie die
  Zeile darüber. Solche Zeilen (`tr.group-row.single`, erkannt an
  `istEinzelgruppe()`) bekommen deshalb keinen Pfeil, kein
  `aria-expanded` und kein Aufklapp-Verhalten - ein Klick wählt nur die
  Strecke für den Detailbereich aus. Anstelle des Pfeils steht ein gleich
  breiter Platzhalter (`.chevron-spacer`, 16 px), damit die Namen aller
  Zeilen der Spalte auf einer Linie beginnen. Die Zahl „1" in der
  Anzahl-Spalte bleibt.

  Die Spaltenbreiten stehen als **Klassen** (`.col-name`, `.col-anzahl`,
  …) statt über `nth-child`: die Spalten wechseln je nach Zustand
  (Entfernung nur mit Ausgangspunkt, Anzahl nur beim Zusammenfassen), und
  mit `nth-child` bräuchte jede Kombination ihren eigenen Satz Regeln. Das ist **reine
  Anzeige** - die Daten bleiben eine Zeile pro Strecke (Datenregel 1),
  damit Filter und Duplikat-Erkennung weiter funktionieren. Die
  Ergebnisanzeige zählt dann beides: „810 Veranstaltungen (1413
  Strecken) von 4155 Events".

  **Zum Kalender hinzufügen**: Im Detailbereich steht zwischen dem
  Veranstalter-Link und „Fehler melden" ein Knopf, der drei Wege anbietet
  – **Google Kalender / Gmail** und **Outlook** als Links, **Apple
  Kalender und alles andere** als `.ics`-Datei. Der Eintrag ist
  immer ein **ganztägiger Termin**: eine verlässliche Startzeit liefert
  keine Quelle, und ein ganztägiger Eintrag behauptet keine Uhrzeit, die
  wir nicht kennen. Mehrtägige Veranstaltungen übernehmen ihren ganzen
  Zeitraum.

  **Die `.ics`-Dateien liegen fertig im Repo**, eine je Event unter
  `kalender/` (~4.150 Stück, je ~500 Byte), erzeugt von
  `scripts/build_ics.py` – der Link im Detailbereich zeigt einfach
  dorthin. Das ist der einzige Weg, der auf dem iPhone funktioniert:
  Safari übergibt einen Termin nur an den Kalender, wenn die Datei
  **vom Server** mit `Content-Type: text/calendar` kommt. Drei Versuche,
  das im Browser zu erzeugen, sind am Gerät gescheitert – ein data-URI,
  ein Blob und sogar eine von einem Service Worker erfundene Antwort
  landeten als Download („Unknown.ics", Teilen-Liste ohne Kalender) bzw.
  auf der 404-Seite von GitHub Pages. Der Link trägt deshalb auch
  **kein `download`-Attribut**: das würde das Übergeben an den Kalender
  wieder verbieten.

  Der Dateiname ist `<datum>-<name>-<distanz>-<ort>.ics`. Er wird an
  **zwei** Stellen berechnet – in `build_ics.py` (erzeugt die Dateien)
  und in `events.html` (verlinkt sie); `test_scraper_lib.py` prüft beide
  gegeneinander und lässt dafür den echten JS-Code in `node` laufen. Der
  Ort gehört dazu, weil Name + Datum + Distanz nicht eindeutig sind:
  „TEAG - Legend of Cross - Mühlberg" steht am 31.10.2026 mit 10, 17 und
  30 km je zweimal in den Daten – einmal unter „Mühlberg", einmal unter
  „Drei Gleichen" (Mühlberg ist ein Ortsteil davon). Das frühere
  Beispiel „Königsforst-Marathon" trägt nicht mehr: Dessen zweite
  42,2-km-Zeile lag durch einen Geocoding-Fehler bei Kassel, deshalb
  griff die Duplikat-Erkennung nicht (sie erlaubt 30 km Abstand). Seit
  der Einzelprüfung vom 18.09.2026 sind die beiden zusammengeführt.

  `DTSTAMP` ist absichtlich ein **fester** Zeitstempel und nicht „jetzt":
  sonst änderte jeder Wochenlauf alle 4.150 Dateien, und der Commit wäre
  ein Riesen-Diff ohne inhaltliche Änderung. `build_ics.py` schreibt
  ohnehin nur, was sich unterscheidet, und löscht Dateien, deren Event
  weggefallen ist.

  Ein Detail, an dem solche Links oft scheitern: `DTEND` im
  iCalendar-Format (RFC 5545) und ebenso `dates=` bei Google und `enddt=`
  bei Outlook sind **exklusiv** – das Enddatum muss einen Tag später
  stehen, sonst fehlt der letzte Tag. Der Text in der `.ics`-Datei wird
  maskiert (`icsEscape`) und ab 75 Zeichen gefaltet (`icsFold`), weil
  manche Kalender über lange Zeilen stolpern.

  **Zeitraum-Schnellfilter**: Über dem Jahr/Monat/Tag-Baum stehen vier
  Knöpfe - „Dieses Wochenende", „Nächste 30 Tage", „Nächste 3 Monate",
  „Dieses Jahr". Sie setzen dieselben `selectedDays` wie der Baum (es
  kommt also kein zweiter Filtermechanismus dazu) und merken sich nur das
  Etikett für den Chip; wer danach von Hand einzelne Tage anfasst,
  verliert das Etikett, nicht die Auswahl.

  **Teilbarer Link**: Der vollständige Filterzustand steht in der Adresse
  (`?sportart=Laufen&art2=Trail&zeitraum=m3&sort=laenge_km:desc&…`) und
  wird beim Laden wieder übernommen - **„Suche mit Freunden teilen"** im
  blauen Kopfbereich (unter DE/EN) legt ihn in die Zwischenablage und
  zeigt für knapp zwei Sekunden ein kleines Fenster „✓ Link kopiert!".
  Der Knopf steht dort und nicht in der Werkzeugleiste, weil er die Seite
  als Ganzes betrifft; zwischen Filter-Chips und „Zurücksetzen" ging er
  unter. Geschrieben wird mit
  `history.replaceState`, nicht `pushState`: sonst legte jeder
  Häkchen-Klick einen Eintrag in der Zurück-Geschichte an. Die beiden
  alten Deep-Links (`?sportart=` von der Startseite, `?standort=` von der
  Karte) funktionieren unverändert. Denselben Filterteil der Adresse
  liest und schreibt `karte.html` (`filters.js`), deshalb nimmt der
  „Karte"-Button die Filter mit. Eine **Grenze** gibt es bei den
  Einzeltagen: mehr als 60 ausgewählte Tage stehen nicht in der Adresse
  (sie würde unbrauchbar lang) - genau diese großen Bereiche deckt der
  `zeitraum`-Parameter der vier Knöpfe ab.

  **Chips werden zusammengefasst, nicht aufgezählt.** Ein Klick auf
  „Alle" im damaligen Stadt/Ort-Filter wählte ~2000 Orte aus und schob
  die Tabelle mit „Stadt/Ort: Aachen ×"-Chips aus dem Bild. Diese Liste
  gibt es nicht mehr (der Filter ist heute eine Umkreissuche), die Regel
  gilt aber unverändert für alle Mengen-Filter (Land, Stadt/Ort aus einem
  Kartenlink, Sportart, Kategorie):

  | Auswahl | Chip |
  |---|---|
  | alle vorhandenen Werte | `Stadt/Ort: Alle` |
  | mehr als `MAX_VALUE_CHIPS` (5) | `Stadt/Ort: 12 ausgewählt` |
  | bis zu 5 Werte | ein Chip pro Wert, wie gehabt |

  Das ✕ eines Sammel-Chips löscht den ganzen Filter. Dasselbe gilt für
  das Datum (`Datum: Alle` statt „812 Tage ausgewählt", wenn alle Termine
  gewählt sind) und für die Distanz-Kategorien (`Länge: 8 ausgewählt`).
  Schwellenwert: `MAX_VALUE_CHIPS` in `filters.js`; die Chips selbst baut
  dort `buildChips()`, damit die Karte sie wortgleich anzeigt.

  **Zweisprachig (DE/EN)**: Umschalter oben rechts, geteilt mit
  `index.html` über denselben `localStorage`-Schlüssel. Übersetzt werden
  alle UI-Texte sowie die Werte für Land/Sportart/Kategorie (z. B.
  „Laufen" ↔ „Running"); Event-Namen, Städte und Veranstalter-Links
  bleiben unverändert. Die Übersetzungstabelle `I18N` steht oben im
  `<script>`-Block in `events.html` – dort auch anpassbar/erweiterbar;
  die Chip- und Zeitraum-Texte sowie `VALUE_TRANSLATIONS` stehen in
  `filters.js`, weil die Karte dieselben braucht.

  **Distanz-Schnellauswahl bei „Länge"**: Die Sportart-Tabs im Länge-Filter
  folgen dem Sportart-Filter: ist dort z. B. nur „Laufen" ausgewählt, zeigt
  „Länge" direkt (ohne Tabs) nur die Laufen-Kategorien; bei mehreren gewählten
  Sportarten stehen nur deren Tabs zur Wahl; ist keine Sportart gefiltert,
  stehen alle vier Tabs zur Verfügung. Wird die Sportart-Auswahl später
  eingeschränkt, werden nicht mehr passende Distanz-Auswahlen automatisch
  entfernt (sonst würde die Länge-Auswahl „ins Leere laufen"). Kategorien:
  - **Zeitrennen** (in jeder Sportart, die solche Events hat): trifft
    alles mit gesetztem `dauer_h` – 6-, 12-, 24-Stunden-Läufe. Die
    Kategorie erscheint im Panel nur, wenn die gewählte Sportart
    überhaupt ein zeitlich begrenztes Event enthält; eine Auswahl mit
    garantiert 0 Treffern wäre nur Ballast.
  - *Laufen*: 5 km, 10 km, Halbmarathon, Marathon, Ultramarathon. 5 km und
    10 km sind „Aufrunde-Kategorien" (ein 4-km-Lauf erscheint unter 5 km),
    Halbmarathon/Marathon sind nur die offiziellen Distanzen (21,0975 km /
    42,195 km, ±0,5 km Toleranz für Rundungsunterschiede in den Daten),
    Ultramarathon ist alles darüber.
  - *Fahrrad*: bis 50 km, 50–100 km, 100–150 km, 150–200 km, 200+ km.
  - *Schwimmen*: 1/2/3/5 km, 10+ km (Marathonschwimmen).
  - *Triathlon*: Sprintdistanz, Olympische Distanz (51,5 km), Mitteldistanz /
    70.3 (113 km), Langdistanz / Ironman (226 km) – jeweils mit Toleranz für
    die offiziellen Distanzen.

  Diese Kategorien sind zusätzlich zum allgemeinen Von/Bis-Zahlenbereich
  wählbar (beide Filter werden kombiniert, UND-verknüpft) und stehen als
  `DISTANCE_CATEGORIES`/`DISTANCE_CATEGORY_LABELS` in `filters.js` –
  dort anpassbar, falls andere Schwellenwerte gewünscht sind (die Karte
  filtert mit denselben Tabellen).
- `karte.html` – Kartenansicht (Leaflet + OpenStreetMap-Kacheln, keine
  API-Keys nötig) mit gebündelten Markern und einem Marker pro
  **Standort** (nicht pro Event):
  ein Ort mit z. B. 10 Events zeigt einen einzelnen Marker mit der Zahl
  "10" statt zehn übereinanderliegenden Punkten. Klick auf einen Marker
  öffnet ein Popup mit Ortsname, Länderangabe und einem Link „N Events
  in der Liste anzeigen", der zu `events.html?standort=<Ort>` führt und
  dort automatisch den Standort-Filter auf genau diesen Ort setzt. Erreichbar
  über den „Karte"-Button in `events.html` (auf der Startseite gibt es
  bewusst keinen Kartenlink).

  **Die Karte hat dieselben Filter wie die Liste – und man kann sie dort
  auch bedienen.** Über der Karte steht eine Leiste mit denselben sieben
  Filterknöpfen (Name, Datum, Land, Stadt/Ort, Sportart, Kategorie,
  Länge), die dieselben Panels öffnen wie die Spaltenköpfe der Liste –
  es ist derselbe Code (`filter-ui.js`, `filter-ui.css`), nicht ein
  Nachbau. Darunter stehen die gesetzten Filter als Chips.
  - **Ein Filter gilt für beide Seiten**: Beide schreiben ihn in
    dieselbe Adresse (`filters.js`), und die Knöpfe „Karte" und „Liste"
    nehmen sie mit. Wer auf der Karte „Land: Schweiz" wählt und dann auf
    „Liste" tippt, sieht dort dieselbe Auswahl – und umgekehrt.
  - Damit stehen auf der Karte nur die Marker der Events, die auch in
    der Liste stünden – vorher zeigte die Karte immer alle ~4.100.
  - Die Knöpfe färben sich blau, sobald ihre Spalte filtert
    (`.col-filter-btn.has-filter`), genau wie in der Tabelle. Auf der
    Karte tragen sie zusätzlich ihren Namen: ohne Spaltenkopf daneben
    wüsste sonst niemand, welcher Knopf welcher Filter ist.
  - Das ✕ eines Chips und **„Alle Filter zurücksetzen"** wirken sofort
    auf der Karte und schreiben die Adresse mit (`history.replaceState`).
    Ohne Filter bleibt die Chip-Zeile einfach leer
    (`.active-chips:empty { display: none }`) – die Knöpfe bleiben
    stehen, sonst könnte man nichts mehr auswählen.
  - **Die Marker werden gebündelt** (Leaflet.markercluster, 34 KB von
    unpkg): Ohne das lagen bei 1.486 Orten so viele Marker
    übereinander, dass Deutschland auf dem Handy eine blaue Wolke war –
    und mit den geplanten >20.000 Events wäre die Karte unbedienbar.
    Jetzt steht weit draußen ein Bündel je Region, ein Klick klappt es
    auf (aus 6 Zeichen werden 15, dann die einzelnen Orte), ab
    Zoomstufe 11 (`disableClusteringAtZoom`) steht jeder Ort für sich.
    Drei Dinge daran sind bewusst so:
    - **Die Zahl im Bündel ist die Summe der Events, nicht der Orte.**
      Jeder Marker trägt seine Event-Zahl in `options.eeCount`,
      `clusterIcon()` addiert sie. Sonst widerspräche die Karte ihrer
      eigenen Kopfzeile („4.143 Events an 1.486 Orten") – der Rauchtest
      prüft die Summe deshalb gegen genau diese Zeile.
    - **Ausgangspunkt und Umkreis liegen in einer zweiten Ebene**
      (`overlayLayer`), nicht in der Bündel-Ebene: sonst verschwände der
      rote Punkt beim Herauszoomen in einem Bündel.
    - **Fehlt das Plugin** (unpkg nicht erreichbar, Netzsperre), fällt
      `createMarkerLayer()` auf eine einfache `L.layerGroup` zurück –
      dann liegen die Marker wieder einzeln da, statt dass die Karte
      leer bleibt. Vom Plugin wird nur `MarkerCluster.css` geladen
      (Bewegung beim Auf- und Zuklappen); das Aussehen steht als
      `.cluster-badge` in `karte.html`, `MarkerCluster.Default.css`
      braucht es dafür nicht.
  - Ein **Umkreis-Filter wird gezeichnet**: der Ausgangspunkt als roter
    Punkt (`.origin-dot`), der Umkreis als Kreis. Erst damit ist zu
    sehen, *warum* außerhalb keine Marker stehen; der Kartenausschnitt
    richtet sich dann nach dem Kreis, sonst nach den Markern.
  - Die Hinweiszeile oben links zählt mit: „699 von 4155 Events an 324
    Orten", bzw. „Kein Event entspricht den Filtern."
  - Der „Liste"-Button und die Popup-Links nehmen die Filter mit zurück
    (das Popup setzt zusätzlich seinen Ort). Die Ansichts-Parameter der
    Liste (`sort`, `gruppiert`) versteht die Karte nicht, sie reicht sie
    aber unverändert weiter – der Weg Liste → Karte → Liste verliert die
    Ansicht also nicht. Nur `sort=entfernung` verwirft die Liste, wenn
    kein Ausgangspunkt (mehr) gesetzt ist: ohne einen gibt es die
    Entfernungs-Spalte nicht, und die Liste stünde ohne sichtbare
    Sortierung da.
- `filters.js` – der **gemeinsame Filterzustand von `events.html` und
  `karte.html`**: Distanzkategorien, Umkreis-Grenzen, die Prüfung
  „trifft dieses Event die Filter?" (`matchEvent`), das Lesen und
  Schreiben der Filter-Parameter in der Adresse (`readParams`/`toParams`),
  die Beschriftung der Filter-Chips (`buildChips`) samt der dafür nötigen
  Texte und Wertübersetzungen, die Zeitraum-Knöpfe und
  `dropPastEvents()`. Vorher stand das alles im Inline-Skript von
  `events.html`, und die Karte kannte gar keine Filter; ein zweiter
  Nachbau in `karte.html` wäre mit der Zeit auseinandergelaufen (eine
  Kategorie hier geändert, dort vergessen). Was **nur** die Liste
  betrifft – Spalten, Sortierung, Zusammenfassen, der Detailbereich –
  bleibt in `events.html`. Dazu kommen drei kleine Helfer, die überall
  gebraucht werden: `escapeHtml()`, `uniqueSorted(values, lang)` und
  `formatDate(iso, lang)` (die Sprache als Parameter – das Modul kennt
  den Umschalter der Seite nicht).

  Zwei Fallen dabei: Die Seiten mischen die Texte aus `filters.js` und
  `filter-ui.js` mit
  `Object.assign(I18N.de, EF.I18N.de, EFU.I18N.de)` in ihr eigenes
  `I18N`-Objekt (`t()` bleibt dadurch unverändert), und die Kurzformen in
  `events.html`, die auf `state` zugreifen (`matchesDistanceCategory`,
  `haversineKm`, `dropPastEvents`), sind **Funktions-Deklarationen statt
  `const`** – hochgezogen und damit auch vor ihrer Textstelle aufrufbar
  (die Temporal-Dead-Zone-Falle, die dieses Skript schon zweimal
  erwischt hat).
- `filter-ui.js` / `filter-ui.css` – die **Filter-Bedienelemente beider
  Seiten**: die Filterknöpfe und das schwebende Panel mit allem, was
  darin steckt (Häkchenlisten, Jahr/Monat/Tag-Baum samt
  Zeitraum-Knöpfen, Umkreissuche mit Standort-Knopf, Regler und
  Ortssuche über `places.json`, Distanz-Tabs und Kategorien,
  Von/Bis-Felder). `EnduranceFilterUI.create({ state, getEvents, t, tv,
  getLang, onChange, setOrigin })` gibt einen Bedienteil zurück:
  - `attachButton(btn, col)` hängt einen selbst gebauten Knopf an ein
    Panel – so benutzt die Liste ihre Spaltenköpfe weiter;
  - `buildButtonBar(container)` baut die beschriftete Knopfreihe der
    Karte;
  - `refresh()`, `updateIndicators()`, `close()`, `options(key)` und
    `resetTransient()` für alles, was die Seiten beim Neuzeichnen und
    Zurücksetzen brauchen.

  Die beiden Haken sind der ganze Unterschied zwischen den Seiten:
  `onChange` zeichnet die Seite auf ihre Art neu (Liste: Tabelle, Karte:
  Marker), `setOrigin` darf mehr tun, als den Ausgangspunkt zu setzen –
  die Liste schaltet dort die Entfernungs-Spalte und ihre Sortierung mit.
  Das Panel liegt bei `z-index: 1000`: über den Leaflet-Bedienelementen
  der Karte (800), unter dem Anmelde-Fenster (2000) und der Kurzmeldung
  (3000).
- `scripts/stamp_assets.py` – hängt an `filters.js`, `filter-ui.js` und
  `filter-ui.css` in allen HTML-Dateien einen Inhalts-Stempel
  (`?v=<8 Hex des SHA-256>`).

  **Warum das nötig ist** (einmal teuer gelernt): GitHub Pages liefert
  jede Datei mit `Cache-Control: max-age=600`. Ein Browser kann deshalb
  die *neue* `events.html` mit einer bis zu zehn Minuten *alten*
  `filters.js` kombinieren. Nach dem Auslagern der Filterlogik fehlte in
  der alten Datei `EF.uniqueSorted`; das Inline-Skript brach in seiner
  ersten Zeile ab (`readUrlState()`), und die Seite blieb **leer** – nur
  der blaue Kopfbereich stand da. Mit dem Stempel ändert sich die Adresse
  der Datei, sobald sich ihr Inhalt ändert, und der Browser muss sie neu
  holen.

  Nach jeder Änderung an einer der drei Dateien also
  `python3 scripts/stamp_assets.py` – `scripts/test_scraper_lib.py`
  prüft die Stempel mit (`--check` macht dasselbe einzeln) und nennt den
  Befehl, wenn etwas nicht passt.

  Dazu gibt es in beiden Seiten eine **Notbremse**: Fehlen `EF`, `EFU`
  oder eine erwartete Funktion daraus, steht im Kopfbereich „Bitte neu
  laden" mit dem Hinweis, dass der Browser eine veraltete Datei
  gespeichert hat (auf iPhone/iPad: Tab schließen und neu öffnen) –
  statt einer leeren Seite ohne jede Erklärung.
- `places.json` – Ortsverzeichnis für die Umkreissuche: alle Orte und
  Postleitzahlen aus Deutschland, Österreich und der Schweiz, auch die
  ohne Event. Wird von `scripts/build_places.py` aus GeoNames-Daten
  gebaut und von `events.html` erst beim Öffnen des Stadt/Ort-Filters
  nachgeladen (siehe „Ortsverzeichnis (`places.json`)").
- `scripts/build_places.py` – baut ebendiese Datei.
- `scripts/review_reports.py` – der Ablauf für die Fehlermeldungen aus
  der Liste (siehe „Fehler melden" unten): bündelt sie pro Strecke,
  legt daraus Vorschläge an und schreibt sie erst **nach Bestätigung**
  in `scripts/manual_overrides.json`.
- `.github/workflows/pages.yml` – Deployt die Seite automatisch auf
  GitHub Pages bei jedem Push auf diesen Branch.

## Ortsverzeichnis (`places.json`)

Die Umkreissuche in `events.html` braucht einen Ausgangspunkt, und zwar
auch für Orte **ohne** Event. `places.json` liefert ihn: ~32.600 Orte mit
Koordinaten und Postleitzahlen aus Deutschland, Österreich und der
Schweiz (~1,4 MB, gzip-komprimiert etwa 540 KB).

Die Datei wird **erst geladen, wenn jemand den Stadt/Ort-Filter öffnet** –
nicht beim Seitenaufruf. Wer die Liste nur nach Datum durchsieht, lädt
sie nie.

Gebaut wird sie von `scripts/build_places.py` aus zwei GeoNames-Dateien
(CC BY 4.0; die Namensnennung mit Link steht in der Fußzeile von
`index.html` – wer die Datei ersetzt, lässt sie bitte dort stehen):

```bash
python3 scripts/build_places.py          # lädt, baut, schreibt places.json
```

Ein Lauf dauert ein paar Sekunden plus Download (~11 MB, landet im
ignorierten `.geonames-cache/`). Das Skript läuft **nicht** im
Wochen-Workflow mit: Ortsnamen und Postleitzahlen ändern sich praktisch
nie, ein Lauf pro Jahr genügt.

**Was beim Bauen passiert** (die Fälle, die Arbeit gemacht haben):

- **Ein Eintrag je Ort, nicht je Postleitzahl.** Berlin steht ~190-mal in
  der PLZ-Datei; zusammengefasst wird auf Name + Bundesland, die
  Koordinate ist der Mittelpunkt aller Bezirke.
- **Großempfänger raus.** Die deutsche Post vergibt eigene
  Postleitzahlen an Behörden und Konzerne; im Ortsfeld steht dann
  „Finanzamt Fürth" oder „Mercedes-Benz Vertrieb NFZ GmbH". Erkannt wird
  das über eine Rechtsform im Namen **und** über den Abgleich mit dem
  GeoNames-Gazetteer: Was dort im Umkreis von 30 km keine Entsprechung
  hat, ist kein Ort. Geprüft wird dabei auch der *Anfang* des Namens,
  denn viele Einträge heißen „Gemeinde Ortsteil" („Hamburg Stellingen") –
  das Ende zu prüfen wäre falsch, sonst holt „Fürth" das Finanzamt
  wieder herein.
- **Dieser Abgleich gilt nur für Deutschland** (`ORTSBEZUG_PRUEFEN`).
  Österreich und die Schweiz führen echte Ortschaften in ihren
  PLZ-Dateien, und viele kleine Weiler (Kohlergraben, Abländschen,
  Jungfraujoch) fehlen schlicht im Gazetteer – die Prüfung hätte dort
  über 1000 richtige Orte gelöscht.
- **Rechtsform nur als ganzes Wort.** Ein simples „AG" als Zeichenkette
  traf „Bad **Ag**lasterhausen" und die Schweizer Gemeinden mit
  Kantonskürzel („Wohlen AG", „Reinach AG"). Die Endungsregel („Deutz
  AG", „Eppendorf SE") läuft deshalb ebenfalls nur für Deutschland.
- **Verwaltungseinheiten zählen als Beleg mit.** Sie auszuschließen
  hätte zwar „Kreis Borken" erwischt, aber auch 663 echte Gemeinden
  mitgerissen, die im Gazetteer nur als Gemeinde stehen (Crinitzberg,
  Nuthe-Urstromtal, Ammersbek). Ein Kreisname zu viel in der Auswahl ist
  harmlos – seine Koordinaten stimmen –, ein fehlender Wohnort nicht.
- **Einwohnerzahl nur zur Sortierung.** Wer „Mün" tippt, will München
  sehen und nicht Münchendorf. Zugeordnet wird sie über Namen und Nähe,
  nicht über Verwaltungscodes: die deutsche PLZ-Datei führt mal „01",
  mal „BY" als admin1. Indiziert werden auch die fremdsprachigen Namen –
  München heißt im Gazetteer „Munich", Wien „Vienna". Regierungsbezirke
  (ADM2) bleiben außen vor, sonst erbt Arnsberg die 3,5 Millionen seines
  Bezirks und steht über Berlin.
- **Gleichnamige Nachbarn verschmelzen.** Postleitzahlbezirke halten
  sich nicht an Landesgrenzen: die PLZ 22113 liegt teils in Hamburg,
  teils in Schleswig-Holstein – „Hamburg" stand deshalb zweimal in der
  Liste, 4 km auseinander. Zwei echte „Neustadt" 200 km auseinander
  bleiben dagegen getrennt.

**Format** (Arrays statt Objekte, das spart rund ein Drittel):

```json
{"quelle": "GeoNames …", "erstellt": "2026-09-16",
 "laender": ["DE","AT","CH"], "regionen": ["Bayern", …],
 "orte": [["München", 0, 0, 48.144, 11.56, 1505005, "80331 80333 …"], …]}
```

Die Reihenfolge der `orte` ist Teil des Datenformats: absteigend nach
Einwohnerzahl. `searchPlaces()` in `events.html` sortiert nur nach
Trefferart (PLZ, Namensanfang, Wortanfang, irgendwo im Namen) und
verlässt sich innerhalb einer Trefferart auf diese Reihenfolge.

**Suchschlüssel**: `normalisiere()` in `build_places.py` und
`normalizePlaceText()` in `events.html` müssen dasselbe tun – klein,
ohne Umlaute („muenchen"), ohne Akzente, und „Sankt" = „St.", sonst
findet „Sankt Anton am Arlberg" den Ort nicht, der in den Daten
„St. Anton am Arlberg" heißt. Beide Seiten werden von
`test_scraper_lib.py` abgedeckt.

## Eigene Events hinzufügen

Einfach `events.json` um weitere Objekte im gleichen Format ergänzen und
committen – die Seite liest die Datei bei jedem Aufruf neu ein.

## Veranstalter: kein eigenes Feld, sondern Vorschläge in der Suche

Die Frage war, ob man nach Veranstalter filtern können sollte (Ironman,
Challenge …). Ausgezählt über die 2.374 Veranstaltungen: Die größte
Serie hat **21** Einträge, nennenswert sind rund elf – Wings for Life
World Run 21, Ahmadiyya Charity Walk 18, Muddy Angel Run 13, Rats-Run 9,
Fun & Erlebnis Marathons 8, Ironman 7, XLETIX Challenge 6, SportScheck
RUN 6, HYROX 5, Spartan 3, Obstacle City Run 3. „Sparkasse" (30) und
„Stadtwerke" (6) sind Sponsoren, keine Veranstalter; „Backyard" (21) ist
ein Format.

Für elf Serien eine achte Spalte einzuführen wäre teuer: Die
Werkzeugleiste muss auf 1024 px in eine Zeile passen (siehe
CLAUDE.md). Stattdessen schlägt die Mastersuche vor, was in den Daten
steht – „Iron" bringt „Ironman (7)". Details und die Tempo-Messung in
CLAUDE.md unter „Die Mastersuche schlägt Serien und Orte vor".

## Datenqualität

Elf Mechanismen sorgen dafür, dass nur sinnvolle, korrekt kategorisierte
und eindeutige Events in `events.json` landen:

> **Die Einzelprüfung von 400 Events (18.09.2026, in zwei Durchgängen)**
> hat mehrere davon
> hervorgebracht bzw. geschärft und ist in `CLAUDE.md` unter „Was die
> Einzelprüfung von 200 Events gelehrt hat" im Detail festgehalten -
> mit den drei Fällen, in denen sich die *Prüfregel* geirrt hat und
> nicht die Daten, und mit der „Verbesserung", die 57 richtige
> Einordnungen zerstört hätte. Lesen, bevor jemand die nächste
> naheliegende Regel einbaut – und die drei Lektionen des zweiten
> Durchgangs, darunter ein Frontend-Fehler, den eine Datenänderung
> aufgedeckt hat.

- **Vergangene Events werden entfernt** (`scraper_lib.filter_past()` beim
  Einsammeln, `clean_events.drop_past_events()` rückwirkend für die
  bestehende Datei). Die Kalender der Quellen führen abgelaufene Termine
  teils monatelang weiter; ohne diesen Schritt sammelt sich Vergangenheit
  in der Liste an. Drei Details:
  - Maßgeblich ist das **Ende** der Veranstaltung (`datum_ende`, sonst
    `datum_start`) - ein dreitägiges Etappenrennen, das gestern begonnen
    hat, läuft noch und bleibt bis zu seinem letzten Tag.
  - Der **heutige Tag bleibt immer drin**.
  - Ein Event mit fehlendem oder unlesbarem Datum wird **nicht** gelöscht,
    sondern behalten - dieselbe Linie wie bei den Distanzen weiter unten:
    nicht auf Unsicherheit hin löschen.

  Zusätzlich filtern `events.html` und `karte.html` beim Laden
  (`dropPastEvents()`): `events.json` wird nur **einmal pro Woche**
  aufgeräumt, ohne den Filter stünden dazwischen bis zu sieben Tage
  Vergangenheit in der Liste. `clean_events.py --today YYYY-MM-DD` setzt
  den Stichtag für Tests von Hand.
- **Die Sportart aus dem Wettbewerbs-Label**
  (`clean_events.fix_fremde_sportart_im_wettbewerb()`). Nennt das Label
  ausdrücklich eine andere Sportart als die Veranstaltung („Rad 100 km"
  beim „Drei Talsperren Marathon"), ist das die Angabe der Quelle
  selbst - kein Raten. Abgegrenzt wird gegen die Triathlon-Teilstrecke
  über die **Verbform** („21,5 km Radfahren" ist eine Etappe), und
  geprüft wird die ganze Veranstaltung, nicht die einzelne Zeile. Ein
  `art1 == "Triathlon"` wird nie überschrieben. Details in `CLAUDE.md`,
  Datenregel 12.
- **Zwei Rennen in einer Zeile werden geteilt**
  (`scraper_lib._trenne_doppelte_distanzen()`): „15 km / 21 km
  Crosslauf" sind zwei Wettbewerbe. Vorher nahm `guess_distance_km()`
  die größere Zahl, und der 15-km-Lauf fehlte ganz. Aufteilungen
  derselben Strecke („19 km (14 + 5 km)") bleiben unangetastet.
  Details in `CLAUDE.md`, Datenregel 13.
- **Dauer statt Distanz bei Zeitrennen**
  (`scraper_lib.parse_duration_h()`, nachgetragen von
  `clean_events.fill_duration()`). Erkannt werden „24-Stunden-Lauf",
  „6h", „12 Stunden", „24 hours"; plausibel sind 1–72 Stunden. Zwei
  Fehlerquellen sichert die Erkennung ausdrücklich ab, beide aus echten
  Daten:
  - **„229 hm" sind Höhenmeter**, keine 229 Stunden (negativer Lookahead
    hinter dem „h").
  - **„Zeitlimit: 6 Stunden" ist eine Zielschlusszeit** und macht aus
    einem Marathon kein 6-Stunden-Rennen. Steht „Zeitlimit", „Karenz",
    „Cut-off", „Startzeit" o. Ä. kurz davor, wird der Treffer verworfen.

  Ein „E2H10K Ultratrail" ergab in einem Probelauf 2 Stunden – seither
  darf vor der Zahl kein Buchstabe stehen. Ein **Umrechnungssatz** wie
  „6,708 km pro Runde; 24 Stunden ergeben 100 Meilen" ist ebenfalls keine
  Zeitvorgabe (er beschreibt das Backyard-Format) und wird verworfen.

  **Nennt ein Wettbewerb eine Dauer, ist eine km-Angabe daneben die
  Rundenlänge** und wird verworfen: „24h Solo auf einer 2km
  MotoCross-Strecke mit je 60HM (2km)" ergibt 24 h und *keine* 2 km.
  Vorher entstand daraus ein 2-km-Eintrag, den die 5-km-Mindestdistanz
  anschließend verwarf – deshalb fehlten die vier 24h-Wettbewerbe des
  Mad Chicken Run in der Liste, obwohl die Quelle sie ausweist.

  Bei **Backyard Ultras** gilt dasselbe rückwirkend
  (`clean_events.clear_backyard_lap_km()`): eine Distanz bis 10 km ist
  auf so einer Zeile die Runde und wird entfernt (18 Einträge standen mit
  „7 km" bzw. „6,7 km" in der Liste – wer nach „5–10 km" filterte, fand
  Rennen, bei denen man 200 km läuft). Die Länge zeigt dann „–", oder die
  Dauer, wenn das Rennen begrenzt ist. Größere Angaben (34/67/80 km)
  werden **nur gemeldet**, nicht angetastet – bis auf „Murr BackYard 12h"
  (67 und 34 km), der per `manual_overrides.json` auf 12 h ohne Distanz
  steht; seine beiden Zeilen sind dadurch zu einer verschmolzen. Offen
  bleibt „RET-Team Backyard 80 km".

  Ein Override darf dafür jetzt auch `dauer_h` und `wettbewerb` setzen,
  und **`null` löscht ein Feld** (siehe `_readme` in
  `scripts/manual_overrides.json`). Nachgetragen wird die Dauer
  außerdem nur bei Einträgen **ohne** Distanz (Begründung siehe
  `dauer_h` oben), und ein Zeitrennen fällt nicht der
  5-km-Mindestdistanz zum Opfer: beim 24-Stunden-Lauf auf einer
  1-km-Runde ist die Rundenlänge keine Wettkampfdistanz.
- **5-km-Mindestdistanz** (`scraper_lib.filter_min_distance()`,
  gleichnamige Funktion in `laufkalender_scraper.py`): Events mit
  **bekannter** Distanz unter 5 km (Bambini-/Kinder-/Firmen-Kurzläufe)
  werden nicht aufgenommen. Events **ohne** bekannte Distanz sind davon
  bewusst NICHT betroffen - das Kriterium lässt sich sonst nicht anwenden,
  und ein pauschaler Ausschluss würde auch echte, längere Events
  verwerfen, deren Distanz die Quelle nur nicht nennt. Schwellenwert:
  `MIN_DISTANCE_KM` in `scraper_lib.py`.
- **Kategorie-Erkennung (art2) nach Priorität, nicht nach erstem
  Treffer** (`ART2_KEYWORDS_LAUFEN` in `scraper_lib.py`, dieselbe Liste
  dupliziert in `laufkalender_scraper.py`): Ein Name wie "5. Beck
  HochRhön Bergtrail 42k Trail-Marathon" enthält das Wort "Marathon" -
  ohne eine bewusste Reihenfolge (Hindernis → Trail → Backyard →
  Berg/Höhenmeter → Cross → Bahn → erst zuletzt Straße/Marathon/
  Stadtlauf) hätte die generische Straße-Regel zuerst zugetroffen und
  das Event fälschlich als Straßenlauf statt als Geländelauf eingestuft
  (echter, mit realen Daten verifizierter Bug).
- **"Trail", "Cross" und "Berglauf" sind EINE Kategorie: "Trail".** Alles
  drei beschreibt einen Geländelauf; die Quellen nennen dieselbe Strecke
  mal "Crosslauf", mal "Trail", mal "Berglauf", und wer sie
  auseinanderhalten will, rät. Erst zu "Trail/Cross" zusammengefasst, am
  19.09.2026 auf Wunsch des Nutzers um "Berg" erweitert und in "Trail"
  umbenannt. Die drei Stichwort-Zeilen der Prioritätsliste bleiben
  getrennt, weil das backyard-Stichwort dazwischen steht (siehe oben).
  Bereits gespeicherte Werte zieht `clean_events.merge_art2()` nach
  (auch "Backcountry Ultra"/"Backyard" → "Backyard Ultra"); der Schritt
  ist je Sportart definiert und idempotent, "Cross" beim Triathlon und
  "Cyclecross" beim Fahrrad bleiben unangetastet.
- **Duplikaterkennung über Quellgrenzen hinweg**
  (`scraper_lib.is_same_event()`): Dieselbe Veranstaltung steht meist in
  mehreren Kalendern – unter abweichendem Namen und mit leicht
  abweichender Distanz („52. Int. Bodensee-Marathon" / „52.
  Bodensee-Marathon" / „Bodensee Marathon", 42,195 vs. 42,2 km). Ein
  Abgleich über den exakten Namen erkennt das nicht; beim ersten
  vollständigen Lauf steckten dadurch **65 Duplikat-Gruppen** in
  `events.json`. Zwei Events gelten jetzt als identisch, wenn *alle* vier
  Bedingungen zutreffen: gleiches Startdatum, ähnlicher Name (normalisiert
  ohne Auflagen-Nummer, Satzzeichen, Umlaute und Füllwörter; sonst
  Ähnlichkeit ≥ 0,88), derselbe Ort (Ortsname oder Koordinaten ≤ 30 km)
  und kompatible Distanz (Toleranz ±0,5 km bzw. 5 %). Die Orts-Bedingung
  verhindert Fehltreffer bei generischen Namen („Silvesterlauf" in
  Salzburg vs. München), die Distanz-Toleranz ist klein genug, dass echte
  Distanz-Varianten desselben Events (5 km / 10 km / Halbmarathon)
  erhalten bleiben. Beim Zusammenführen wird der vollständigste Eintrag
  behalten, fehlende Felder werden aus den Duplikaten ergänzt und ein
  direkter Veranstalter-Link einem Kalender-Portal-Link vorgezogen – der
  Datensatz gewinnt durch jede zusätzliche Quelle, statt doppelte Zeilen
  zu erzeugen.

  **Ein fünfter Weg zum Namens-Treffer** kam dazu, als die neue
  CI-Prüfung („passt `kalender/` zu `events.json`") einen Doppeleintrag
  aufdeckte: Der *SAARathon* stand am 11.10.2026 zweimal mit 42,2 km in
  den Daten – einmal mit „42,195 km Weltkulturerbe-Marathon" und der
  offiziellen Seite, einmal ohne Wettbewerb und mit einem Portallink.
  „SAARathon" ist **ein** Wort, also zu kurz für die Teilmengen-Regel
  (die verlangt mindestens zwei, damit nicht schon „marathon" allein
  reicht), und gegen die lange Wettbewerbs-Bezeichnung reichte die
  Ähnlichkeit nicht. Jetzt gilt zusätzlich: **gleicher
  Veranstaltungsname** (ohne den Wettbewerb gerechnet) **und höchstens
  eine Seite nennt einen Wettbewerb und dieselbe Sportart**. Beide
  Zusatzbedingungen sind nötig – nennen *beide* einen Wettbewerb, ist
  das Label das Unterscheidende („10 km Lauf" gegen „10 km Nordic
  Walking"), und ein Lauf- und ein Wander-Wettbewerb über dieselbe
  Strecke sind zwei Einträge (Datenregel 1), kein Duplikat. Über den
  ganzen Bestand trifft die Regel genau dieses eine Paar (4.155 → 4.154
  Events); drei Regressionstests halten sie fest.
- **Alle Strecken auslesen, nicht nur die längste**
  (`scraper_lib.parse_competitions()` / `expand_competitions()`): Früher
  hat jeder Scraper aus der Wettbewerbsliste einer Veranstaltung nur EINE
  Zahl gemacht (die längste) und alle anderen Strecken verworfen. Beim
  „10. Schnebelhorn Panoramatrail" stand dadurch nur der Halbmarathon in
  der Liste, der ebenfalls angebotene „Moslig 8000" über 8,5 km fehlte –
  obwohl die Quelle ihn ausweist. Jetzt wird jede Strecke ein eigener
  Eintrag mit eigenem `wettbewerb`-Label und eigener Kategorie (siehe
  „Mehrere Strecken pro Veranstaltung" oben). Für laufen.de heißt das,
  dass zusätzlich die **Detailseite** jedes Events abgerufen wird – nur
  dort stehen die einzelnen Wettbewerbe, das Land und der echte
  Veranstalter-Link.
- **Immer auf die offizielle Seite des Laufs verlinken**
  (`scraper_lib.update_existing_event()`, `PORTAL_DOMAINS`): Ein Link auf
  das Kalenderportal, über das wir ein Event gefunden haben, ist für
  Nutzer/innen ein Umweg – und unnötig, weil die Portale die offizielle
  Seite selbst nennen (running.life als Button „Webseite", laufen.de als
  „Mehr Infos und Anmeldung"). Ein gespeicherter Portallink wird ersetzt,
  sobald die offizielle Seite bekannt ist, auch wenn sie aus einer anderen
  Quelle kommt: laufen.de kennt für viele Events keine offizielle Seite,
  running.life aber schon. Geraten wird nie – die laufen.de-Detailseiten
  verlinken Dutzende Sponsoren, darunter irgendwo die echte Seite.
- **Nur Quellen, die Distanz UND Veranstalter-Link mitliefern**: Genau
  daran ist `blv-sport.de` gescheitert und wurde deshalb aus dem
  automatischen Scraping genommen (siehe Tabelle unten). Ohne Distanz
  greift die 5-km-Regel nicht, ohne Link ist nichts überprüfbar – und
  beides pro Event manuell zu recherchieren skaliert nicht. Neue Quellen
  sollten an diesem Maßstab gemessen werden.
- **Manuelle Korrekturen** (`scripts/manual_overrides.json`): Generischer
  Mechanismus, um einzelne Events zu korrigieren (Distanz, Kategorie,
  Link) oder ganz auszuschließen (`exclude: true`, z. B. ein verifiziertes
  Duplikat, das unter abweichendem Namen ein zweites Mal gelistet war).
  Wird von `apply_manual_overrides()` vor der 5-km-Filterung angewendet
  (Schlüssel: `"<Name>|<Datum>"`, Abgleich nicht case-sensitiv). Aktuell
  enthält die Datei die Recherche-Ergebnisse zu den 40 Events, die
  blv-sport.de vor der Deaktivierung geliefert hatte – diese Events
  bleiben damit vollständig in `events.json` erhalten (mit Distanz,
  Kategorie und Link aus der jeweils offiziellen Ausschreibung). Die
  Einträge bleiben wirksam, falls dieselben Events künftig über eine
  andere Quelle mit identischem Namen + Datum hereinkommen.

### Bestehende Daten nachträglich aufräumen: `clean_events.py`

Die Scraper verändern vorhandene Einträge nie (sie fügen nur neue an) –
neue Regeln oder Bugfixes wirken daher nicht rückwirkend. Genau dafür gibt
es `scripts/clean_events.py`: es wendet die manuellen Korrekturen an,
bestimmt die Kategorie aus dem Namen neu, zieht eine einmalige
Distanz-Korrektur nach (behobener Bug: „Halbmarathon" wurde mit 42,2 km
statt 21,1 km eingetragen, weil das Stichwort „marathon" zuerst prüfte),
rundet alle Längenangaben auf eine Dezimalstelle, ergänzt bzw. korrigiert
`land` per Reverse-Geocoding der Koordinaten,
entfernt zu kurze Laufevents **und alle Events, die bereits vorbei sind**,
führt Duplikate zusammen und
**vereinheitlicht die Namen innerhalb einer Veranstaltung**. Zum Schluss
wird nach Datum sortiert (kleine Git-Diffs). Das Skript ist idempotent –
ein zweiter Lauf ändert nichts mehr.

```bash
python3 scripts/clean_events.py --dry-run   # nur Bericht, nichts ändern
python3 scripts/clean_events.py             # events.json aufräumen
```

#### Namen innerhalb einer Veranstaltung

Eine Veranstaltung steht mit je einem Eintrag pro Strecke in der Liste.
Kommen diese Einträge aus verschiedenen Quellen, tragen sie
unterschiedliche Schreibweisen desselben Namens – beim Münchner Marathon
etwa „MARATHON MÜNCHEN" (42,2 km) neben „Marathon München by Brooks"
(21,1 und 10 km). In der Liste sah das nach drei Veranstaltungen aus.

`unify_event_names()` gibt allen Einträgen einer Veranstaltung denselben
Namen. Die Auswahl in der Reihenfolge ihrer Priorität:

1. **Nicht durchgehend GROSSGESCHRIEBEN** – eine Mehrheit darf das nicht
   durchsetzen.
2. **Häufigkeit in der Gruppe** – die Quellenmehrheit entscheidet den
   häufigsten Streitfall, nämlich Auflagen-Nummer vorhanden oder nicht
   („20. Lauf in den Herbst" gegen „Lauf in den Herbst"). Es wird bewusst
   *nicht* versucht, die Nummer generell zu entfernen oder zu ergänzen –
   das wäre eine inhaltliche Änderung, keine Vereinheitlichung.
3. **Sinnvolle Länge, dann länger** – ein 108 Zeichen langer „Name", der
   die ganze Ausschreibung wiedergibt, verliert gegen „Wiesent
   Challenge"; darunter trägt der längere Name meist mehr Information.
4. **Alphabetisch** als letzter Anker, damit das Ergebnis reproduzierbar
   und der Lauf idempotent ist.

Zwei Dinge sind ausdrücklich *keine* Auswahlkriterien, sondern
**Reparaturen** am Gewinner:

- **Formatierung** (`tidy_name()`, auf alle Namen angewendet): mehrfache
  Leerzeichen, Rand, fehlendes Leerzeichen nach der Nummer
  („37.Bessunger Merck-Lauf" → „37. Bessunger Merck-Lauf").
- **Umlaute/ß** (`repair_umlaut_spelling()`): „Bädleslauf" ist richtig und
  „Baedleslauf" falsch, unabhängig von der Häufigkeit. Ersetzt wird nur
  der Text *nach* der Auflagen-Nummer, und nur wenn er sich vom Gewinner
  ausschließlich in der Umschrift unterscheidet. Zwei einfachere Ansätze
  sind vorher gescheitert: „enthält Umlaut" als allgemeines
  Qualitätsmerkmal ließ „Wiesent Challenge" gegen den 108-Zeichen-Namen
  verlieren, nur weil darin „Straßenlauf" vorkam; und ein Zusammenführen
  über die gefaltete Form griff nicht, sobald sich die Varianten
  zusätzlich in der Nummer unterschieden.

**Zusammenführen und Vereinheitlichen bedingen sich gegenseitig** und
laufen daher in einer Schleife bis zum Fixpunkt (`MAX_MERGE_PASSES`): Nach
dem Zusammenführen ändern sich die Mehrheiten, und umgekehrt lässt ein
vereinheitlichter Name zwei Einträge erst als Duplikat erkennbar werden.
Ein einzelner Durchlauf war nicht idempotent.

Events mit einem Eintrag in `manual_overrides.json` werden **nicht**
umbenannt – die Schlüssel dort beginnen mit dem Namen, ein Umbenennen
würde den Override unwirksam machen. Das betrifft aktuell 12 von 4291
Einträgen, die dadurch zwei Schreibweisen behalten.

### Tests bei jedem Push (GitHub Actions)

`.github/workflows/ci.yml` prüft bei jedem Push genau das, was vor
einem Commit ohnehin laufen soll. **Seit dem 13.10.2026 ist es das
Deploy-Gate**: `pages.yml` ruft `ci.yml` als wiederverwendbaren Workflow
auf und veröffentlicht erst, wenn beide Jobs grün sind (siehe
„Deploy-Gate und Wartungsmodus" unten). Vorher liefen Tests und Deploy
nebeneinander – eine kaputte `events.html` wäre live gegangen, bevor die
CI rot wurde.

Zwei Jobs, damit auf einen Blick zu sehen ist, *was* kaputt ist:

- **Regressionstests** (Sekunden, kein Netz, kein Browser):
  `test_scraper_lib.py` (Datenregeln, Dedupe, Zeitrennen,
  Kalender-Dateinamen gegen den echten JS-Code, `node --check` über alle
  Inline-Skripte, die `?v=`-Stempel), dazu zwei Fragen, die nur im
  Zusammenspiel auffallen: **ist `clean_events.py` idempotent**
  (verglichen werden erster und zweiter Lauf – nicht der committete
  Stand mit dem ersten Lauf: das war der erste Versuch und schlug schon
  am nächsten Tag fehl, weil Aufräumen vergangene Events entfernt und
  die committete Datei damit zu Recht verändert)
  und **passt `kalender/` zu `events.json`** (die `.ics`-Dateien liegen
  fertig im Repo, siehe „Zum Kalender hinzufügen"). Genau diese zweite
  Prüfung hat beim Einbauen 490 veraltete Dateien gefunden – der
  Trail/Cross-Umbau war in `events.json`, aber nicht in den
  Kalenderdateien.
- **Rauchtest im Browser**: `smoke_test_frontend.py` mit Playwright und
  Chromium (~1 Minute Einrichtung, deshalb getrennt).

**Keine Scraper-Läufe in der CI**: Die Quellen sollen nicht bei jedem
Push abgerufen werden (Höflichkeit und robots.txt); Daten aktualisiert
allein `update-events.yml`. Das Repository ist öffentlich,
Actions-Minuten sind dafür kostenlos.


### Deploy-Gate und Wartungsmodus (seit 13.10.2026)

Vom Nutzer gefragt, als die Seite live war: „Was ist die sicherste
Methode, ohne dass die Webseite down gehen kann wegen einem Fehler im
Code? Kann ich die Webseite auf Maintenance-Modus umschalten?" Zwei
Antworten, beide gebaut.

**Deploy-Gate.** `pages.yml` hat drei Jobs: `aenderung` sieht nach, ob
der Push nur `wartung.json` ändert; `pruefung` ist `ci.yml`
(Regressionstests und Rauchtest in Chromium, zusammen etwa fünf
Minuten); `deploy` läuft nur, wenn `pruefung` grün ist oder beim reinen
Wartungsschalter übersprungen wurde. Rot heißt: Nichts passiert, die
alte Fassung bleibt live, die CI-Mail sagt, welcher Job fehlschlug. Der
Deploy dauert damit fünf bis sieben Minuten statt zwei.

**Rollback.** Unter Actions → „Deploy GitHub Pages" einen älteren grünen
Lauf öffnen → „Re-run all jobs": Der Workflow checkt denselben Commit
aus und veröffentlicht ihn wieder, nach zwei Minuten ist der alte Stand
live. Kein Code nötig.

**Datenlauf und Deploy.** Ein Push mit dem `GITHUB_TOKEN` löst keinen
Workflow aus (GitHub unterdrückt das, damit Workflows sich nicht
gegenseitig endlos anstoßen). Der wöchentliche Datenlauf ging deshalb
erst mit dem nächsten Push von Hand live – der Lauf vom 12.10.2026
hatte keinen einzigen Folge-Lauf. `update-events.yml` stößt `pages.yml`
jetzt nach seinem Push selbst an (`gh workflow run`, die erlaubte
Ausnahme); der Deploy läuft dann mit Tests davor. Das wirkt erst, wenn
die Fassung auf `main` diese Zeile trägt (der Zeitplan läuft von dort).

**Wartungsmodus.** Der Schalter ist das Firestore-Dokument
`config/wartung` (`aktiv`, `text_de`, `text_en`, `geaendert`, `von`),
umgelegt im Dashboard `admin.html` – Karte „Wartungsmodus" ganz oben,
mit Knopf, Textfeldern DE/EN und „Pausenseite ansehen". Vom Nutzer am
14.10.2026 so gewünscht („dann komme ich auf eine Seite wie admin.html
und da gibt es einen Button"); die erste Fassung vom Vorabend mit einer
Datei `wartung.json` im Repo (Umschalten per Commit, zwei Minuten
Verzug) ist damit ersetzt.

Startseite, Liste und Karte fragen das Dokument im `<head>` ohne
Anmeldung über die REST-Schnittstelle ab (`firestore.rules` erlaubt das
Lesen genau dieses einen Dokuments; schreiben dürfen nur Admins) und
leiten bei `aktiv == true` sofort nach `wartung.html` um – eine ruhige
Seite mit dem Text aus dem Dokument, DE/EN, Links auf Impressum und
Datenschutz (die müssen auch in der Pause erreichbar sein, beide tragen
den Schnipsel deshalb nicht, `admin.html` ebenfalls nicht). Die
Wartungsseite fragt den Schalter jede Minute ab und geht von selbst zur
Startseite zurück, sobald er aus ist – deshalb lässt sie sich bei
ausgeschaltetem Schalter nur über `wartung.html?vorschau` ansehen.
Schlägt die Abfrage fehl (kein Netz, Regeln nicht deployt, Dokument
fehlt), läuft die Seite normal weiter. Die Wirkung ist sofort, ohne
Deploy; die Datenschutzerklärung nennt den Abruf (Abschnitt
„Wartungsmodus").

Einmalig nötig war (Nutzer, Cloud Shell, 14.10.2026, 00:50): `cd
Enduranceevents && git pull && firebase deploy --only firestore:rules`.
Ohne die Regeln antwortet das Dashboard beim Umlegen mit „Missing or
insufficient permissions", und die Seiten laufen normal. **Die Probe am
14.10.2026 hat alle vier Schritte bestanden** (einschalten im Dashboard,
Pausenseite im zweiten Tab, ausschalten, Rücksprung zur Startseite
binnen einer Minute); das Dokument `config/wartung` steht seitdem in
Firestore. Als allerletzte Notbremse bleibt in den
Pages-Einstellungen „Unpublish site" – sofort, aber die Besucher sehen
eine 404-Seite von GitHub.

`test_wartung` (Regressionstests) hält die Form fest: Schnipsel
wortgleich in den drei Seiten mit dem Dokument des eigenen Projekts und
nirgends sonst, der Regel-Block (lesen alle, schreiben nur Admins,
geschlossene Feldliste), die Karte im Dashboard, der Abschnitt in der
Datenschutzerklärung, das Gate in den Workflow-Dateien. Der Rauchtest
fängt die Abfrage ab und prüft Umleitung, Text und Vorschau
(`pruefe_wartung`) – bewusst ohne den echten Schalter, sonst blockierte
ein eingeschalteter Wartungsmodus jeden Deploy.

### Regressionstests: `test_scraper_lib.py`

```bash
python3 scripts/test_scraper_lib.py
```

Prüft die Textauswertung der Scraper (Distanz, Kategorie, Land,
Wettbewerbsliste, Duplikat-Erkennung) ohne Netzwerkzugriff und ohne
zusätzliche Test-Bibliothek; Exit-Code 0/1, also direkt CI-fähig. Fast
alle Fehler in diesem Projekt saßen in genau dieser Ecke und sind erst
beim Nachschlagen einzelner Events in der fertigen Liste aufgefallen
(„42,195 km" als 195 km gelesen, „Halbmarathon" mit 42,2 km, ein
Trail-Marathon als Straßenlauf, „Fränkische Schweiz" als Land Schweiz).
Jeder dieser echten Fehler steht dort als Testfall mit Kommentar – **neue
Parsing-Regeln bitte mit einem Testfall dort ergänzen.**

`update_events.py` ruft es nach jedem echten Lauf automatisch auf (nach
allen Scrapern, da Duplikate erst im Zusammenspiel mehrerer Quellen
entstehen, und vor der „Benachrichtige mich"-Meldung, damit keine Events
gemeldet werden, die gleich wieder zusammengeführt werden). Ein Fehler
beim Aufräumen bricht den Gesamtlauf nicht ab.

### Acht Quellen geprüft, vier davon aktiv genutzt

Für dieses Projekt wurden acht Lauf-/Event-Kalender auf automatisiertes
Auslesen geprüft (robots.txt live abgerufen und ausgewertet, dazu
stichprobenartig Nutzungsbedingungen/Impressum auf ein explizites
Scraping-Verbot durchsucht). Vier werden aktiv gescraped, vier werden
bewusst übersprungen – drei aus rechtlichen/technischen Gründen, eine
(blv-sport.de) wegen mangelnder Datenqualität:

| Quelle | Status | Skript |
|---|---|---|
| [laufen.de](https://laufen.de/laufkalender) | ✅ aktiv | `laufkalender_scraper.py` |
| [runningcompany.de](https://www.runningcompany.de/runners-high/laufkalender/) | ✅ aktiv | `runningcompany_scraper.py` |
| [running.life](https://running.life/laufkalender/deutschland) | ✅ aktiv | `runninglife_scraper.py` |
| [planet-marathon.de](http://www.planet-marathon.de/marathon_d.html) | ✅ aktiv | `planetmarathon_scraper.py` |
| [blv-sport.de](https://blv-sport.de/laufsport/laufkalender) | ⏭ übersprungen (Datenqualität) | `blvsport_scraper.py` |
| [ironman.com](https://www.ironman.com/races) | ⏭ übersprungen (robots.txt) | `ironman_scraper.py` |
| [runnersworld.de](https://www.runnersworld.de/laufkalender/) | ⏭ übersprungen (robots.txt) | `runnersworld_scraper.py` |
| [ahotu.com](https://www.ahotu.com/de/kalender/laufen/deutschland) | ⏭ übersprungen (Bot-Sperre) | `ahotu_scraper.py` |

Alle acht Skripte akzeptieren dieselben CLI-Optionen
(`--events-json`, `--dry-run`, `--max-pages`, `--no-geocoding`,
`--render-js`, `--api-url`, `--include-all-europe`) und schreiben
direkt (dedupliziert über Name + Startdatum + Distanz) in `events.json`.

#### Die vier übersprungenen Quellen

- **blv-sport.de** (Datenqualität, nicht robots.txt): Der Zugriff wäre
  einwandfrei erlaubt (keine robots.txt = keine Einschränkungen), aber
  die Tabelle liefert nur Datum, Bezeichnung und Ort – **keine Distanz
  und keinen Veranstalter-Link**. Damit fehlen genau die zwei Angaben,
  von denen die Datenqualität abhängt: ohne Distanz greift die
  5-km-Mindestdistanz-Regel nicht (reine Kinderläufe landen unbemerkt in
  der Liste), ohne Link ist nichts überprüfbar. Beide Lücken lassen sich
  nur durch manuelle Recherche pro Event schließen (siehe
  `scripts/manual_overrides.json`), was bei jedem neuen Event erneut
  anfallen würde. Da ein Großteil der bayerischen Läufe ohnehin über
  laufen.de **mit** Distanz und Link erfasst wird, ist diese Quelle
  deaktiviert. Die bereits recherchierten Events bleiben in `events.json`
  erhalten.
- **ironman.com**: robots.txt erlaubt zwar `User-agent: *` generell
  (`Allow: /`), sperrt aber ausdrücklich einzelne KI-Crawler namentlich
  per `Disallow: /` – darunter **ClaudeBot** (Anthropics eigener
  Crawler) sowie u. a. GPTBot, Google-Extended und CCBot. Da diese
  Aufgabe von einem Claude-Agenten ausgeführt wird, wird diese
  namentliche Sperre respektiert, statt sie über einen anderen
  User-Agent zu umgehen. (Zusätzlich blockt Cloudflare den eigentlichen
  Seitenabruf ohnehin mit HTTP 403.)
- **runnersworld.de**: robots.txt enthält neben den technischen
  `Disallow`-Regeln einen expliziten rechtlichen Hinweis: *"The use of
  robots or other automated means to access [...] or collect or mine
  data without the express permission of [...] is strictly
  prohibited."* – ein ausdrückliches Verbot, das unabhängig von den
  einzelnen gesperrten Pfaden gilt.
- **ahotu.com**: Schon `robots.txt` selbst liefert HTTP 403 mit einer
  aktiven Cloudflare-Bot-Challenge ("Just a moment...") statt Klartext
  – die Domain lässt sich ohne Umgehung dieser Challenge gar nicht
  automatisiert erreichen.

Alle vier Skripte brechen deshalb selbst sofort ab (Exit-Code 0, klare
Meldung, kein Netzwerkzugriff), bevor `update_events.py` sie überhaupt
aufruft – sie bleiben als dokumentierte Vorlage im Repo, falls sich die
jeweilige Situation künftig ändert (bei blv-sport.de genügt dann das
Entfernen des `sys.exit(0)`-Blocks). Details je Quelle stehen im
Docstring am Kopf jedes Skripts.

#### Besonderheiten der vier aktiven Quellen

- **laufen.de**: Die Kalenderseite selbst liefert kein JSON-LD und im
  initialen HTML keine Event-Liste – sie lädt die Ergebnisse per
  JavaScript aus einem AJAX-Endpunkt (`POST /laufkalender/ajax/search`)
  nach, den das Skript direkt anspricht (kein `--render-js` nötig).
- **runningcompany.de**: Ein Akkordeon aus zwölf Monatstabellen ohne
  Jahresangabe im Datum (Jahr wird aus dem Seitentext gelesen). Eigene
  Laufreise-/Laufcamp-/Trainingsangebote (an ihrem internen Link
  erkennbar) werden von echten Renn-Events unterschieden und
  aussortiert.
- **running.life**: Liefert Events server-seitig als schema.org
  **ItemList** mit eingebetteten `SportsEvent`-Objekten – wird von
  `scraper_lib.py` automatisch erkannt und normalisiert. Die Distanzen
  stehen dort nicht drin, daher zusätzlich die Strecken-Chips der
  Kalenderseite und die genaue Aufzählung im Beschreibungstext der
  Detailseite (siehe oben). Der Kalender wird in voller Tiefe abgerufen:
  `SCRIPT_EXTRA_ARGS` in `update_events.py` übergibt `--max-pages 110`,
  das deckt die ~101 Seiten (rund 2000 deutsche Events) ab. Mit dem
  Standardwert von 10 Seiten kämen nur ~200 Events herein – und für alle
  übrigen fehlte auch die offizielle Veranstalter-Seite.
- **planet-marathon.de**: Alte, klassenlose HTML-Tabelle (nur
  Deutschland, ausschließlich Marathons mit offizieller Distanz von
  42,195 km laut Seitenhinweis).

### Märsche und Extremwanderungen (17.10.2026)

Vom Nutzer gewünscht („Ja, alle mammutmarsch aufnehmen. Aber es muss
schon irgendwo gekennzeichnet sein, das es ein marsch ist … Bitte alle
aufnehmen"): Märsche stehen unter **Laufen** mit der Kategorie
**„Marsch“** (englisch „Walking“) – man kann sie auch laufen, aber man
sieht ihnen an, dass sie ein Marsch sind. Regel und Grenzen: CLAUDE.md,
Datenregel 25.

| Quelle | Rechtslage (17.10.2026) | Ergebnis |
|---|---|---|
| `mammutmarsch.de` (Mammutmarsch, Nachtmammut) | robots.txt `Allow: /` (gesperrt nur Konto/Warenkorb), Impressum und Teilnahmebedingungen ohne Verbot (nur der übliche Urheberrechtshinweis) | **`mammutmarsch_scraper.py`** – EINE Seite, die Termine stehen als JSON in den Next.js-Flight-Daten (mit `distances`); 30 Termine, davon 22 in DE/AT (Spanien, Dänemark, Schweden fallen); Ort über die PLZ der Startadresse |
| `megamarsch.de` (25/6, 50/12, 100/24) | robots.txt (Wix) frei, Impressum/AGB/Teilnahmebedingungen ohne Verbot | **`megamarsch_scraper.py`** – Übersicht `/megamärsche` (Ort, Strecke, Datum) plus je Eventseite der „STARTORT“; 36 Termine, 34 in DE/AT/CH (Mallorca fällt) |
| `kilometerliebe.de`, Kategorie „Wandern“ | wie bisher erlaubt | seit dem 17.10.2026 als Laufen/Marsch übernommen – außer Mammut- und Megamarsch (die kommen vom Veranstalter, mit Startort) |

Was vorher schon in der Liste stand und jetzt „Marsch“ heißt: Bödefelder
Hollenmarsch, Ultra Walk, Ultramarsch Leipzig, Karwendelmarsch,
TeutoMarsch, Walk the Lake, Müglitztal-Wanderung, Schaumburger
Wandertag, die Ahmadiyya Charity Walks und das Speed Hiking des
Siebengebirgsmarathons.

### Quellen für den großen Datenlauf (Stand 22.09.2026)

Am 22.09.2026 hat der Nutzer die Liste freigegeben („Bitte alle scrapen!
Aber auf ein scraping Verbot achten. Und nichts scrapen was verboten
ist. Und wirklich überall nachschauen ob es die originale Veranstalter
Webseite gibt!"). Für jede Quelle wurden davor robots.txt UND
Nutzungsbedingungen/Impressum live gelesen. **Gebaut sind fünf neue
Scraper und sechs weitere running.life-Kalender**; jeder nimmt die
Veranstalterseite von der Detailseite der Quelle (Datenregel 2), und was
danach noch ein Portallink ist, geht durch `scripts/veranstalter_links.py`.

| Quelle | Rechtslage (22.09.2026) | Ergebnis |
|---|---|---|
| `events.endure-cycling.com` – Radrennen, Radtourenfahrten, Triathlons DE/AT/CH/IT | robots.txt frei; Impressum/Terms ohne Verbot | **`endure_scraper.py`** – Listen je Sport/Land/Jahr, Detailseite mit JSON-LD (Koordinaten, `sameAs` = Veranstalterseite) |
| `oelv.at` → `oelv.athmin.at/events.aspx` (ÖLV-Laufkalender) | robots.txt 404 (= frei), Impressum ohne Verbot | **`oelv_scraper.py`** – Filter „Alle Läufe“ per Postback, Detailseite mit Homepage und Bewerben |
| `sparkasse.at/running/laufkalender` | robots.txt sperrt nur Bank-Bereiche, Impressum ohne Verbot | **`sparkasse_scraper.py`** – 16 Läufe, Detailseite mit Ort, Datum, Veranstalterlink |
| `laufkalender-nws.ch` | robots.txt frei, `Crawl-delay: 5`; „über NWS“ ohne Verbot | **`nws_scraper.py`** – 39 Läufe, Strecken-Tabelle, Organisation-Link |
| `lauftermine.ch` | keine robots.txt, kein Impressum, keine Bedingungen | **`lauftermine_scraper.py`** – der Kalender steckt als `v(…)`-Aufrufe im Inline-JavaScript, Veranstalterlink je Lauf |
| `running.life` – Trail- und Hindernislauf-Kalender DE/AT/CH | wie bisher erlaubt | **`runninglife_scraper.py`**, `KALENDER` auf zwölf Kalender erweitert |
| `runme.at`, `runme.ch` | **verboten**: „manuelles und/oder automatisiertes Auslesen … nicht zulässig“ (legal-information), dazu Sperre für KI-Crawler | nicht gelesen |
| `finishers.com` | **verboten**: Terms of Use untersagen Robots/Scraper und „screen scraping“ | nicht gelesen |
| `bike-x.de` | Nutzungsbedingungen: nur private Nutzung, Text-und-Data-Mining ausdrücklich vorbehalten (§ 44b UrhG) | nicht gelesen |
| `brv-breitensport.de` | Impressum: „Aufnahme von Inhalten in andere … Internetseiten … nur mit schriftlicher Zustimmung“ | nicht gelesen |
| `team-warmduscher.de` | Impressum: Verwendung auf anderen digitalen Medien „ausdrücklich untersagt“ | nicht gelesen |
| `dsv.de` Freiwasser-Kalender | der Kalender ist ein iframe von `dsvdaten.dsv.de`, dessen robots.txt alles sperrt (`Disallow: /`) | nicht gelesen |
| `triathlondeutschland.de` (DTU-Kalender, nachträglich geprüft) | Impressum: Verwertung „auf Internetseiten jeglicher Art“ bedarf der Zustimmung | nicht gelesen |
| `mission-triathlon.de` | Urheberrechtshinweis (Kopien nur privat); redaktionelle Liste | nicht gelesen – DTU-Formate stehen ohnehin über endure/running.life |
| `laufkalender-schweiz.ch` | keine robots.txt, Impressum ohne Verbot | **keine Daten**: die Seite lädt über `/api/events?filter=…`, die Antwort ist bei jedem Filter leer (Kalender offenbar nicht mehr gepflegt) |
| `wlv.or.at` Laufkalender | robots.txt frei | Kalender leer („Es konnten keine passenden Einträge gefunden werden“), regional; der ÖLV-Kalender deckt Wien ab |
| `triathlon-austria.at` Termine | robots.txt frei | nur drei Verbandstermine; Österreichs Triathlons kommen über endure und running.life |
| `openwaterschwimmen.com` | robots.txt frei (`Crawl-delay: 10`) | **veraltet**: „Veranstaltungen 2021 kommen in Kürze!“ – am 24.09.2026 erneut geprüft (vom Nutzer verlinkt): die Event-Seiten DE/AT sind leer („Events 2021 Coming soon“), die Schweiz-Seite hinter einem Bot-Check, „Cups & Serien“ nennt nur die NAMEN der Serien (Alpen Open Water Cup, Freiwassercup Bayern, Allrounder-MV, Austria Swim Open, Alpen Adria Swim Cup, Bodensee Open Water Cup, Austrian Open Water Majors, Swiss OpenWater-Cup) – als Wegweiser zu den Serien brauchbar, als Datenquelle nicht |
| `schwimmkalender.de` (Freiwasser, 24h-Schwimmen, Winterschwimmen, SwimRun) | robots.txt frei (kein `Disallow`), Datenschutz: „privat, unkommerziell … zum Zwecke der Verbreitung von Terminen“, kein Verbot | **`schwimmkalender_scraper.py`** (24.09.2026, vom Nutzer verlinkt). Früher als „sperrt den Abruf“ abgelegt – tatsächlich bindet die Seite ihre Sitzung an die IP-Adresse, und die Sandbox wechselt sie je Verbindung; über EINE Verbindung und GET-Aufrufe geht es (Modul-Doku). Im September 2026 nur 21 künftige Termine (2 Freiwasser, 18 24h-Halle, 1 SwimRun) – die Saison 2027 kommt erst im Frühjahr |
| `swimevents.de` | robots.txt frei | **kein Kalender**: die Seite des Zeitnehmers/Ausrichters SG Ruhr (Jan Wybrands) mit ihren fünf Bochumer Becken-Wettkämpfen (Stadtmeisterschaften, XMAS-Race, Bochum-Cup, arenameet) – Meisterschaften und DSV-Wettkämpfe, nichts für Jedermann; nicht gelesen |
| `alpen-open-watercup.de/veranstaltungen-2/` (arena Alpen Open Water Cup, 9 Rennen DE/AT) | robots.txt frei; Impressum: „Downloads und Kopien … nur für den privaten, nicht kommerziellen Gebrauch“, kein Scraping-Verbot | **Kandidat** (24.09.2026): eine Seite mit allen Rennen 2027 – Ort, Cupstrecke, Termin, Veranstalterseite je Rennen (Simssee 4 km, Waginger See ~5 km, Tegernsee 5 km, Achensee 9 km, Trumer See 3 km, Burghausen 3,8 km, Chiemsee Vollmond 2 km, Hechtsee Kufstein 3,8 km, Chiemsee 4,5 km). Die Rennen haben je eine eigene Seite mit weiteren Strecken. Kein Scraper ohne Ja des Nutzers |
| `bayerischer-schwimmverband.de/…/freiwassercup/` (Freiwassercup Bayern, „Schwimmen für Jedermann“) | robots.txt frei | **Kandidat**: zwei Durchgänge im Jahr (2026: Lieblsee Parkstetten 06.06., Wöhrsee Burghausen 25.07.; 2,5/3,8/5/7,5 km), Termine 2027 noch nicht drin; die Durchgänge sind zugleich „Int. Bayerische Meisterschaften“ – der Jedermann-Cup läuft daneben |
| `bodensee-openwater.com` | robots.txt frei | die drei Bodensee-Termine 2027 stehen schon in `events.json` (Seed-Links) |
| `openwaterserie.com` (Austrian Open Water Cup / Majors) | robots.txt frei, `Crawl-Delay: 5` | **veraltet**: Stand „Saison 2024“, „Save the date 2025“ |
| `swim-emotions.ch` (Swiss OpenWater-Cup, laut Websuche „alle Seeschwimmen der Schweiz außerhalb von Swiss Swimming“) | – | aus der Sandbox nicht erreichbar (Proxy 502) – vom Rechner aus prüfen |
| `open-water-swims.com/de/` (Karte, „281 Rennen in 39 Ländern“) | robots.txt frei | Nuxt-Anwendung ohne lesbaren Inhalt, Nutzungsbedingungen nicht gefunden – nur mit API-Analyse lesbar, offen |
| `swimrun-advice.com/swimrun-calendar-europe-2027.html` (SwimRun-Kalender Europa, englisch) | robots.txt frei (nur `/cgi-bin/`) | **Kandidat** für SwimRun (= Triathlon/Swimrun): nennt ÖTILLÖ Rügen und Engadin, Backwaterman, Rheinsberg, Arendsee, Urban Challenge Berlin/Düsseldorf, Hof, Riverthlon – redaktionelle Liste, Termine oft „TBC“ |
| `schwimmverband.nrw`, `norddeutscherschwimmverband.de`, `dsv.de` | – | Verbandsseiten: Meisterschaften und Verbandstermine, keine Jedermann-Kalender (DSV-Kalender bleibt gesperrt, siehe oben) |
| `event.com.de/schwimm-events-…` | robots.txt frei | SEO-Textseite ohne Termine |
| `laufevent.at`, `trophyrunners.de/.com` | aus der Sandbox nicht erreichbar (Verbindung abgebrochen / Proxy-Fehler) | offen – vom Rechner aus prüfen |
| `turbo-sport.eu` = BRV Timing (Zeitnahme des Bayerischen Radsportverbands; vom Nutzer am 24.09.2026 verlinkt: „sehr gut für lokale Rennen") | robots.txt 404 (= frei), Impressum nur mit allgemeinem Urheberrechtshinweis, Datenschutz ohne Verbot | **`turbosport_scraper.py`**: eine TYPO3-Seite je Rennen mit Ausschreibungstabelle (Kategorie / Wettbewerb Lizenzklasse–Hobbyklasse–Jedermann / Runden / Distanz); übernommen werden **alle Klassen, auch die Lizenzklassen** (vom Nutzer am 24.09.2026 entschieden: „Bitte auch die mit BDR Lizenz aufnehmen"; eine Zeile je Distanz, das Label nennt die Klassen – „Lizenzklasse / Jedermann 30 km"; `KLASSEN_FILTER = OFFENE_KLASSEN` liefert wieder nur Jedermann/Hobby), der Ort kommt aus dem Namen, dem Pfad oder dem Hostnamen der Veranstalterseite gegen `places.json` (Bayern). Nach dem Rennen zeigt die Seite Ergebnisse statt Ausschreibung – dann liefert sie nichts, richtig so. Im September 2026 zwei Rennen (Obergünzburger Rundstreckenrennen 26.09., Großer Fritz Neuser Preis Schwabach 03.10.); die Saison 2027 steht ab dem Frühjahr drin |
| `ultracyclingchallenges.com` (vom Nutzer am 24.09.2026 verlinkt) | robots.txt frei, Impressum/AGB ohne Verbot | **kein Scraper**: ein Veranstalter (München) mit sechs selbstversorgten Ultracycling-Challenges 2027; die vier mit Start in München stehen in `manual_events.json` (Sprint 650 km 15.05., Lite II 850 km 05.06., Classic IV 1.350 km 19.06., Great Crossing Epic II 2.050 km 17.07.), Holy (Shit) Alps Conquest startet in Girona, Reinu d'Asturies in Gijón – nicht im Gebiet |
| `radsport-events.de` (auch `jedermanntermine.de`, `rad-events.net` leiten dorthin) – RTF, Jedermann, Radmarathon, Gravel, 246 Rennrad-Events | **am 24.09.2026 erneut geprüft**: robots.txt jetzt `Allow: /` (nur Nutzerbereiche gesperrt), Impressum (GSK-IT UG, Isernhagen) ohne Verbot, Nutzungsbedingungen/AGB gibt es nicht (404); React-Anwendung mit JSON-API (`api.radsport-events.de/api/v1/events/<id>`: Datum, Strecken, Startort, **Veranstalter-Seite**) | **`radsportevents_scraper.py`** (seit dem 24.09.2026, vom Nutzer freigegeben: „Ja, radsport-events.de als Quelle nutzen"; vorher am 21.09.2026 auf seinen Wunsch ausgeschlossen): liest die JSON-API je Kategorie (ROAD/MTB/GRAVEL) und Land (DE/AT/CH/IT), Italien nur Südtirol über die Koordinaten; übersprungen werden abgesagte, virtuelle RTF, Camps, geführte Etappentouren und Mannschaftszeitfahren; Rundenlängen sind keine Distanz, Minuten werden zur Dauer, Mehrsport-Summe nur bei beschrifteten Teilstrecken. Erster Lauf: 646 neue Events (Fahrrad 124 → 742). 108 der 145 deutschen Rad-Einträge des PDFs zeigen dorthin |
| `radmarathon.at` (600 Termine Rennrad/MTB Mitteleuropa) | Impressum: „Eine Wiedergabe, Massenvervielfältigung oder Veröffentlichung der auf der Website befindlichen Informationen ist nicht gestattet" | **verboten** – nicht gelesen |
| `sport-oesterreich.at` (Austria Swim Open) | antwortet mit 403 | nicht lesbar; `austria-swimopen.com` aus der Sandbox nicht erreichbar |
| `nordcup-radmarathon.de/events-2027/` (NordCup Schleswig-Holstein) | robots.txt frei | **Kandidat**: nennt die 9 Radmarathons 2027 mit Datum und Veranstalterlink (Ostholstein Extrem, Nordsee Radmarathon Husum, Holsteiner Pfeil, RTF Stade, Bike Challenge Mittelholstein, Viking Bike Challenge, Wellenritt, Kanalfahrt, Marathon to Hell) – Strecken und Startorte stehen nur beim Veranstalter (Nortorf nachgetragen) |
| `radsport-sh.de/termine` (Radsportverband Schleswig-Holstein) | keine robots.txt, Impressum ohne Verbot | **Kandidat**: Verbandskalender mit Zeitfahren, Cyclocross, RTF/CTF, Gravel (Lizenz- und Hobbyfahrer), Monatsansicht |
| `radsportnachrichten.com/rennrad-termine-fuer-hessen/` (Hessen) | Impressum: „Downloads und Kopien dieser Seite sind nur für den privaten, nicht kommerziellen Gebrauch gestattet" | redaktionelle Liste mit Vorbehalt – nicht gelesen |
| `radsport-news.com/kalender/kalender_HOB.htm` (Jedermannrennen) | robots.txt frei | **leer**: Kalender endet 2018, für 2026/2027 „keine Termine" |
| `bikeboard.at/termine` (Österreich, 38 Termine) | robots.txt: `ClaudeBot` mit `Crawl-delay: 30`, Nutzungsregeln im Forum | Termine mit Ort und Kategorie; klein, Radmarathons stehen ohnehin über endure – offen |
| `bosch-radsportgruppe.de/rtf-kalender/`, `rtc-stuttgart.de/termine/rtf-ctf-gravel-termine/` (RTF Baden-Württemberg) | robots.txt frei | Vereinslisten (Termin, Veranstaltung, Kategorie, Startort) – Kandidaten für die RTF-Lücke in BW |
| `cyclingaustria.at/kalender` (Österreichischer Radsport-Verband, 72 Rennen bis 09/2027) | robots.txt Joomla-Voreinstellung (nicht `/index.php`, nicht `/kalender`), Impressum nur Bildnachweis, keine AGB | **`cyclingaustria_scraper.py`** (24.09.2026): Listenseiten `?view=events&page=N` → Rennseite mit Start/Ziel (PLZ + Ort), Datum, Sparte, Disziplin, Blöcken „Rennen N" (Klassen, Distanz oder Renndauer) und „zur Website" (Veranstalter). Alle Klassen, auch Lizenz (Entscheidung des Nutzers); nicht übernommen: Kunstrad/Radball, Downhill/Enduro/E-MTB/Technikparcours, Madison und Mannschaftszeitfahren, Nachwuchs (Klassen bis U17 oder „Kids/Youngster/Nachwuchs" im Namen). Ein Cyclocross ohne Kilometer ist ein Zeitrennen („Cyclocross 40 min", `dauer_h`). Erster Lauf: 62 neue Events, 62 mit Veranstalterseite |
| `swimsports.ch/schwimmkalender` (Verband der Schweizer Schwimmschulen, Freiwasser CH) | robots.txt Drupal-Voreinstellung, Impressum/Datenschutz ohne Verbot; **die Adresse ohne `/de/`** – mit Sprachpräfix antwortet die Seite „Zugriff verweigert" (kein Bot-Schutz, falscher Pfad) | **`swimsports_scraper.py`** (24.09.2026): Liste (`article.swimming-calendar`, Datum, Ort) → `/node/<nr>` mit Distanz („2 km", „1.8 Km", „Schwimmen 1.1 km/SUP Fun 1.5 km/…" – SUP zählt nicht, „Libre" = ohne Maß), Gewässer, Homepage. Absagen fallen (außer der Name nennt den nächsten Termin: Rhyschwümme 08.08.2027). Im September 2026 nur 2 künftige Anlässe (33 gelistet, fast alle 2026) – die Saison 2027 kommt im Frühjahr |
| `fsieben.at/tools/triathlon-kalender-oesterreich/` (F7 Ausdauertraining, Rechercheliste „Stand 29.07.2026") | robots.txt WordPress (nur `/wp-admin/`), Impressum mit üblichem Urheberrechtshinweis, kein Verbot | **`fsieben_scraper.py`** (24.09.2026): JSON-Array in `<pre id="f7-ev-data">` (Name, ISO-Datum, Ort, Bundesland, Formate, Event-Seite, Status). **52 von 94 Bewerben sind „Termin folgt" ohne Datum** – die kommen nicht (Datenregel 19); 19 datierte künftige, 15 davon schon im Bestand. Je Format eine Zeile ohne Kilometer (Sprint/Olympisch/Mitteldistanz/Langdistanz, Cross, Duathlon, Aquathlon), „unbestätigt" = vorläufig, Ort über `places.json` je Bundesland („Pichlingersee, Linz" → Linz). Erster Lauf: 13 neue Events |
| `triathlon-austria.at/de/service-termine` (ÖTRV) | robots.txt frei, Impressum ohne Verbot | **kein Scraper**: nur 4 künftige Termine in der Liste (alle bei fsieben bzw. im Bestand); fsieben verlinkt die Seite bei Veranstaltungen ohne eigene Seite → `PORTAL_DOMAINS` |
| `seeueberquerung.ch` (Stadtzürcher Seeüberquerung) | robots.txt frei | **kein Scraper**, ein Anlass: 07.07.2027, 1'500 m Mythenquai → Tiefenbrunnen, „kein Wettkampf", 9'000 Plätze – in `manual_events.json`; swimsports.ch führt erst den Termin 2026 |
| `mueritzquerung.de` (Freiwasserschwimmen MV) | robots.txt frei | **veraltet**: Infoportal mit den Terminen 2024/2025, keine Veranstalterlinks; die neun Schwimmen (Müritz, Malchow, Tollensesee, Ahlbeck, Warin, Sund, Bodden, Schwerin, Peene) sind echt, ihre 2027-Termine stehen aber nur beim jeweiligen Veranstalter |
| `alpen-open-watercup.de/veranstaltungen-2/` | siehe oben | die neun Rennen 2027 stehen seit dem 24.09.2026 in `manual_events.json` (von Hand, kein Scraper) |

Vorher geprüft und ausgeschlossen (sperren den Abruf oder verbieten
ihn ausdrücklich; auf Wunsch des Nutzers nicht in der Liste):
tri2b.com, triafreunde.com,
hdsports.org, rad-net.de,
swiss-cycling.ch, ahotu.com. (`schwimmkalender.de` und
`alpen-open-watercup.de` standen hier bis zum 24.09.2026 – beide sind
erreichbar und verbieten nichts, siehe die Tabelle oben; `radsport-events.de`
stand hier ebenfalls, robots.txt und Impressum verbieten inzwischen nichts,
und seit dem 24.09.2026 gibt es dafür mit dem Ja des Nutzers einen Scraper;
`datasport.com` stand hier bis zum 30.09.2026 – seit dem Ja des Nutzers
gibt es `datasport_scraper.py`, siehe „Landesverbände und Zeitnehmer".)

### Die Eventliste des Nutzers (PDF vom 24.09.2026)

Der Nutzer hat eine PDF-Liste „Ausdauer-Events in der DACH-Region" geschickt
(Jedermann-Radrennen und Freiwasser-Schwimmen, Deutschland und Österreich je
Bundesland, 247 Einträge) und um Prüfung gebeten. Das Ergebnis je Eintrag
steht in **`scripts/eventliste_pdf_geprueft.json`**. In Zahlen:

| Ergebnis | Einträge |
|---|---|
| nachgetragen (Termin 2027 bzw. Rest 2026 auf der Veranstalterseite belegt) | 32 Einträge → 90 Zeilen in `manual_events.json` (Rad: Allgäu, Jura, Spreewald, Rund um Köln, Rad am Ring, Neuseen Classics, Fichtelberg, Beast of Bramsche, Radtourentag Odenwald, Erkelenzer RTF, Rund um den Harz, Harzer Radmarathon, Burning Roads, Flugfeld Giro, Charity Bike Cup, ONE TWENTY, Nortorf; AT: Neusiedler See, Kärnten, Wachau, Race Around NÖ, Mondsee, Tannheimer Tal, Imst, Arlberg Giro; Schwimmen: die neun Rennen des Alpen Open Water Cups, Starnberger See, Atterseeüberquerung, Boddenschwimmen, Seestadt Open Water) |
| im Bestand | 15 |
| existiert, nächster Termin noch nicht ausgeschrieben | 72 am 24.09.2026, **67 seit dem 13.10.2026**: Die 45 mit Veranstalterseite stehen im Gedächtnis (`scripts/veranstalter_seiten.json`, Feld `herkunft`), der Wochenlauf fragt ihre Seite nach dem nächsten Termin wie bei jeder vergangenen Veranstaltung. Die 28 ohne Seite wurden am 13.10.2026 per Websuche nachgesucht: 3 standen schon in `events.json`, 1 als andere Zeile („Bike 224 Meilen"), 2 mit Termin 2027 nachgetragen (Malchower Inselschwimmen, DLRG-Winterschwimmen im Neckar), 9 Seiten ins Gedächtnis (darunter der Nebenfund Weserschwimmen Minden), 14 ohne auffindbare Seite (Notizen im Protokoll) |
| nicht gefunden | 98 – das PDF nennt selbst „begrenztes Zeitbudget"; die Bundesland-Listen sind zu großen Teilen generische Platzhalter („Ravensburger RTF", „Heckengäu Radmarathon", „Kieler RTF"), und viele Domains existieren nicht (zollernkoenig.de, bodensee-radmarathon.de, charitybikecup.de, onetwenty808.com, 24h-rennen-kelheim.de, sixdays-bremen.de, nockalmbike.at, oetscher-extrem-trophy.at, openwaterstubenbergsee.at …) |
| kein Wettkampf / kein Rennen / kein Jedermann / Meisterschaft | 13 (Trainingsangebote, Fahrraddemo, Messe, Sixdays, Freiwassermeisterschaften) |
| verwechselt, doppelt, eingestellt, abgesagt, ausgesetzt, außerhalb | 12 (Backwaterman und Aquadays sind eingestellt, VeloCity Berlin ausgesetzt, Moselschwimmen 2026 abgesagt, M3 Montafon pausiert 2027) |

Lehre daraus: Eine per Websuche erzeugte Liste ist ein Wegweiser, keine
Datenquelle – nichts davon wurde ohne die Veranstalterseite übernommen
(Datenregel 2). Für Bayern liefert künftig `turbosport_scraper.py` die
lokalen Straßenrennen und `radsportevents_scraper.py` (seit dem 24.09.2026)
RTF, Radmarathons und Gravel in allen vier Regionen; der NordCup und die
Landesverbände bleiben Kandidaten.

Je Quelle vor dem Bau: Nutzungsbedingungen/Impressum auf ein
Scraping-Verbot durchsehen, Detailseiten auf Veranstalter-Link und
Strecken prüfen, `--dry-run --max-details 3` als Probelauf.

### Die Linkliste des Nutzers (24.09.2026): 125 Adressen, 91 Domains

Nach dem PDF hat der Nutzer eine Liste von 125 Adressen geschickt (Rad-,
Schwimm- und Triathlon-Kalender in DE/AT/CH/Südtirol) – „Bitte alle
checken". Für jede Domain wurden robots.txt, Impressum/AGB und die Seite
selbst abgerufen (Wegwerf-Skript, Ergebnis nicht im Repo; die Tabelle oben
trägt die Quellen mit Scraper). Bilanz:

| Ergebnis | Domains |
|---|---|
| **Scraper gebaut** (24.09.2026) | `turbo-sport.eu` (BRV Timing), `radsport-events.de` (mit dem Ja des Nutzers), `cyclingaustria.at`, `swimsports.ch`, `fsieben.at` |
| **schon Quelle** | `running.life` (drei Triathlon-Kalender in der Liste), `schwimmkalender.de` |
| **einzelne Veranstalter** – keine Kalender, die Veranstaltung selbst steht über das PDF bzw. `manual_events.json` im Bestand oder ist im Frühjahr 2027 zu prüfen | `bayern-rundfahrt.com`, `munichbikestars.de` (Donnerstagsrennen, siehe BRV Timing), `chiemsee-langstreckenschwimmen.de`, `wasserwacht-ammerland.de/seeueberquerung`, `starnbergersee-schwimmen.de`, `schwimmen-muenchen.de`, `bodensee-openwater.com`, `atterseeueberquerung.com`, `woerthersee.com` (Wörthersee Swim), `alpenadriaswimcup.at`, `achensee-langstreckenschwimmen.com`, `tegernsee-langstreckenschwimmen.de`, `wagingersee-langstreckenschwimmen.de`, `kalterersee-triathlon.com` (2026 vorbei, 2027 offen), `seeueberquerung.ch` (eingetragen), `alpen-open-watercup.de` (neun Rennen 2027 aus dem PDF eingetragen), `bergcup.it` (Südtirol.Berg.Cup: nur 2026, drei Rennen – im Frühjahr 2027 nachsehen) |
| **Kandidaten, nicht gebaut** | ~~`datasport.com`~~ (**seit dem 30.09.2026 gebaut**, siehe „Landesverbände und Zeitnehmer"), `swisstriathlon.ch/race-calendar` (WordPress mit Events-Manager/MEC-Plugins, die Liste steht nicht im HTML – Struktur offen), `dealgrid.de` (Gravel DE 2026/2027, 53 JSON-LD-Events; Affiliate-Seite), `gravel-club.com` (WP Events Manager, international), `808project.de` (Gravel, Wix), `mountainbiker.ch/events/all` (Drupal, 2026 fast vorbei), `bikeboard.at/termine` (robots.txt nennt ClaudeBot – siehe oben), `swisscyclingaargau.ch` (Kantonalverband, ein Termin), `breitensport.rad-net.de` (42 Termine – aber `rad-net.de` sperrt und verbietet, siehe unten), NordCup und Landesverbände SH/NRW/BW (siehe oben) |
| **verboten oder mit Vorbehalt** – nicht gelesen | `radmarathon.at` („Wiedergabe … nicht gestattet"), `rad-net.de`/`mtb.rad-net.de` (403 „Making sure you're not a bot", Impressum-Vorbehalt), `bike-x.de` (nur private Nutzung), `hdsports.at/.de/.org` (Verwendung in anderen elektronischen Medien untersagt), `suedtirol.info` („systematische oder automatisierte Datensammlungen" untersagt), `bikehotels.it`, `tour-magazin.de`/`bike-magazin.de` („Übernahme von Inhalten auf anderen Webseiten … nur nach schriftlicher Zustimmung"), `alpecincycling.com` (UCI Gravel World Series, redaktionell), `team-warmduscher.de`, `swim.de` (Verlagsseite), `bayerischer-schwimmverband.de` (Freiwassercup, Nutzung „ohne … Zustimmung" untersagt), `shsv.de`, `triathlondeutschland.de` (DTU, Verwertung nur mit Zustimmung), `tri2b.com`, `triafreunde.com`, `mission-triathlon.de`, `hannes-hawaii-tours.de` (Reiseveranstalter), `spized.com` (Shop, „Verwendung automatisierter Mittel" untersagt), `finishers.com` (Terms gegen „robots, spiders"), `veloplus.ch`, `woche-pass.ch` (Shop), `ahotu.com` (Cloudflare 403) |
| **leer, tot oder kein Kalender** | `radsporttermine.de` (404), `radrennen.tirol`, `dynamicbiketeam.it`, `wem-triathlon.eu`, `freiwasserschwimmen-losheim.de`, `velojournal.ch` (nicht erreichbar), `thueringer-sv.de` (404), `tri-x-kufstein.at` (404), `openwaterschwimmen.com` (seit 2021 tot), `openwaterserie.com` (veraltet), `backwaterman.at` (eingestellt), `wrsv.de`/`radsportverband-nrw.de`/`bayerischer-radsportverband.de` (Terminkalender leer bzw. nur PDF), `ispc-sport.de` (Verbandsmeisterschaften), `vss.bz.it` (leer), `members.federciclismo.it`/`federciclismo.it` (Lizenzkalender IT), `nuotoitalia.it`/`italianopenwatertour.com` (kein Südtirol), `lrv-tirol.at`, `tirol.at`, `sttrv.at`, `triathlon-kaernten.at` (ÖTRV-Kalender, siehe triathlon-austria), `villa-postillion.at`, `swimhohlic.ch`, `swiss-cycling.ch` (Verband, kein Rennkalender im HTML), `triathlon.de` (Shop-Kalender ohne Veranstalterlinks) |

Zwei Dinge daraus: **Die österreichischen Triathlons stehen zu einem
Großteil ohne Termin da** – fsieben nennt für 52 Bewerbe nur „Termin
folgt"; sie kommen, sobald die Veranstalter 2027 ausschreiben (der
wöchentliche Lauf holt sie). Und **Freiwasserschwimmen ist eine
Sommersache**: Im September sind fast alle Kalender leer (swimsports 2
künftige Anlässe, schwimmkalender.de 21) – der Blick lohnt im Frühjahr
2027 erneut, auch auf die Einzelveranstalter oben.

### Landesverbände und Zeitnehmer (30.09.2026): der Weg zu den lokalen Radrennen

Der Nutzer vermisst die lokalen Jedermann-Radrennen („Die ganzen
Stadtmeisterschaften etc.") und die Schwimm-Events. Die einzige
vollständige Quelle für den deutschen Radsport ist der BDR-Kalender auf
`rad-net.de` – und der sperrt automatische Abrufe (403 „Making sure you're
not a bot") und verbietet die Übernahme im Impressum. Deshalb am 30.09.2026
der Umweg über die **Landesverbände** (BDR 17, ÖRV 9, Swiss Cycling
Regionen) und die öffentlichen Eventlisten der **Zeitnehmer** – jede Seite
auf robots.txt, Impressum und Struktur geprüft (Wegwerf-Skript, Ergebnis
nicht im Repo). Dazu, mit dem Ja des Nutzers („du hast meine Erlaubnis für
Punkt 3"), der Scraper für `datasport.com`.

| Quelle | Rechtslage (30.09.2026) | Ergebnis |
|---|---|---|
| **`datasport.com`** (Datasport AG, Zeitnahme und Anmeldung CH; dazu DE/AT/Südtirol) | robots.txt `*`: `Allow: /`, `Disallow: /api/`; die KI-Crawler-Gruppe (GPTBot, ClaudeBot, CCBot …) dasselbe plus `Crawl-delay: 10`; Impressum ohne Verbot | **`datasport_scraper.py`**: Die Listenseite `/de/events` liefert serverseitig nur 20 Einträge und ignoriert Parameter, die Fortsetzung läuft über `/api/` (gesperrt). Die Liste ist deshalb die **`sitemap.xml`** (~1.450 `/de/events/<slug>`), und die ist sortiert – erst die kommenden Ausgaben chronologisch, dann die vergangenen absteigend; der Scraper hört nach fünf vergangenen Seiten in Folge auf (~100 Abrufe statt 1.450, **10 s Pause** wie von der Seite für KI-Crawler gewünscht). Jede Seite trägt in den Next.js-Flight-Daten das komplette Objekt der Ausgabe: `organizerLink` (Veranstalterseite), `town`, `regions[].countryCode`, `preciseLocation` (Koordinaten), `contests[]` mit `sportType`/`discipline`, Altersklassen, Tag und Teilstrecken in Metern. Je Wettbewerb eine Zeile, Länge = Summe der Teilstrecken (Triathlon mit Aufteilung im Label), Nachwuchs (Altersklassen bis 17 oder Kids/Junior/U16 im Namen), Teams (Staffel, Couples, Interentreprise, Famigros), E-Bike, Langlauf/Inline/Hyathlon fallen. Der Name verliert die Jahreszahl („gurtenCLASSIC 2026" → „gurtenCLASSIC"); ein Lauf in einer Veranstaltung mit Mehrsport-Namen („Inferno Triathlon + Halbmarathon") heißt nach seinem Wettbewerb („Inferno Halbmarathon"), sonst machte `fix_multisport_art1()` einen Triathlon daraus. **Erster Lauf (30.09.2026): 98 Seiten, 92 kommende Ausgaben, 232 Strecken-Zeilen, davon 106 neu in 46 Veranstaltungen – 90 Schweiz, 9 Österreich, 5 Südtirol, 2 Deutschland; 86 Laufen, 11 Fahrrad, 9 Triathlon (Zurich City Triathlon, Triathlon Basel, Powerman Zofingen, TORTOUR, Säntis Classic Gravel …), 6.885 → 6.975 Events.** Der erste Durchgang hat fünf Lücken gezeigt und nach dem Muster des Dreizehnten Durchgangs Regeln daraus gemacht (Serien mit mehreren Orten, Liechtenstein/Luxemburg/Norwegen, „Stafette"/„Relais"/Gruppen-Anmeldungen, „Kind"/U6–U18, „Warte Liste"/„Voranmeldung", Provinzkürzel, Italien außerhalb Südtirols über die Koordinaten) – und zwei Duplikat-Regeln in `scraper_lib.py`: „jedermann" ist keine Label-Gattung mehr (radsport-events beschriftet jede Strecke „Jedermannrennen N km"; vier echte Paare im Bestand), und ein Gattungswort, das nur die gemeinsame Kategorie wiederholt („MTB-Marathon 64 km" gegen „64km KINGMarathon", beide Mountainbike; sechs Paare, KronplatzKing und Innsbruck Alpine Trailrun Festival), trennt nicht mehr (`_GATTUNG_AUS_KATEGORIE`). |
| `time2win.at` (Zeitnehmer AT, 84 Zeilen im Bestand verlinken ihn) | robots.txt: `User-agent: ClaudeBot` → `Disallow: /` (ausdrücklich, wie bei ironman.com und swiss-cycling.ch) | **nicht als Quelle** – dieselbe Linie wie bei ironman.com; die Liste `/events` lädt ohnehin per JavaScript von `/General/EventList/SearchEvents` (antwortet 302), ein Impressum gibt es unter den üblichen Adressen nicht (404) |
| `my.raceresult.com` | robots.txt sperrt `/RREvents/` – genau die öffentliche Eventliste | **nicht als Quelle**; die Kontaktseiten einzelner Anmeldungen bleiben der Weg zur Veranstalterseite (`veranstalter_links.py sammeln`) |
| `pentek-payment.at` | robots.txt `Disallow: /` | nicht gelesen |
| `sportident.com` | robots.txt 404, Seite ist eine reine JavaScript-Anwendung; Schwerpunkt Orientierungslauf | nichts zu holen |
| `swiss-cycling.ch/de/veranstaltungen` | robots.txt sperrt ClaudeBot, Claude-SearchBot und Claude-User ausdrücklich | **nicht als Quelle**; die Schweizer Rennen kommen über datasport |
| `computerauswertung.at` (Zeitnahme/Anmeldung OÖ/NÖ, Markus Lindinger) | robots.txt leer (= frei), Impressum ohne Verbot | **kein Scraper**: die Liste nennt nur Name und Datum, die Detailseite nur Nennungslinks und die „Ausschreibung Cycling Austria" – jedes Rennen dort steht im ÖRV-Kalender (`cyclingaustria_scraper.py`) |
| **Landesverbände DE** – `hessen-radsport.de` (WordPress, robots.txt frei, Impressum ohne Verbot) | – | **kein Kalender**: die Disziplin-Seiten (`/disziplinen/strasse/#termine`) sind Nachrichtenlisten mit Ausschreibungen als PDF; Termine stehen nur in den PDFs und bei rad-net |
| `radsport-hh.de` (Hamburg; WordPress, robots.txt frei, Impressum mit dem üblichen Urheberrechtshinweis) | – | **dünn**: Events-Plugin (`/events/<slug>`) mit Name und Datum, ohne Ort und Veranstalterlink (Stevens Cyclocross Cup, Kaperfahrt, GP Volksdorf, Gravel to Hell); Kandidat, wenn der Nutzer will |
| `radsport-sh.de` (Schleswig-Holstein; TYPO3, robots.txt frei, Impressum ohne Verbot) | – | **dünn**: `/termine` und `/termin/<slug>` mit Datum, Uhrzeit und dem Link auf den Veranstalter („Veranstalter … findet ihr unter: www.rbc-1894.de"); acht RTF/CTF/Gravel-Termine Oktober–November, die als RTF/CTF schon über radsport-events.de kommen; Kandidat |
| `radsport-mv.de` (Mecklenburg-Vorpommern) | robots.txt: ClaudeBot `Crawl-delay: 10`; Impressum: Nachnutzung untersagt | nicht gelesen; die Liste ist ohnehin fast nur Verbandsarbeit (Landespokal, Kommission, Winterfestmachung) – zwei Rennen (GP Greifswald 01.05.2027, Ostthüringen-Tour) |
| `srb-saar.de` (Saarland; WordPress, robots.txt frei, Impressum ohne Verbot) | – | `/termineveranstaltungen/`: rad-net-Einbettung plus PDFs, zwei Datumsangaben – nichts Eigenes |
| `radsport-rlp.de`, `radsport-thueringen.de` | robots.txt frei | **kein Kalender** auf der Seite (Sitemaps: nur Kontakt, Dokumente, News) |
| `wrsv.de`, `badischer-radsportverband.de`, `bayerischer-radsportverband.de`, `radsportverband-nrw.de` | Vorbehalte im Impressum („Jede Verwertung bedarf der schriftlichen Zustimmung", NRW: „Speicherung in Datenbanken" untersagt); Kalender als rad-net-Einbettung bzw. PDF | nicht gelesen (Bayern deckt BRV Timing ab) |
| `radsport-brandenburg.de`, `rvn-online.de` (Niedersachsen), `rvsa.de` (Sachsen-Anhalt) | **403** für automatische Abrufe | nicht umgangen |
| Berlin, Bremen, Sachsen | keine Domain gefunden (18 Schreibweisen durchprobiert, Websuche und DOSB-Wissensnetz ohne Adresse) | offen – ihre Rennen stehen nur bei rad-net |
| **Landesverbände AT** – `cyclingaustria.at` (`radsportverband.at` leitet dorthin) | siehe Linkliste | **schon Quelle**; die Landesverbände verlinken diesen Kalender |
| `lrv-noe.at` (robots.txt frei, Impressum ohne Verbot) | – | `/aktuelles-infos/termine-noe`: Querfeldein-Trainingsrennen und Kinderrennen Oktober–November mit Ort, verlinkt auf cyclingaustria – redundant |
| `lrv-salzburg.at`, `lrv-burgenland.at` | Impressum: Vervielfältigung „nur mit vorheriger Zustimmung" bzw. „nur mit Genehmigung" | nicht gelesen (Salzburgs „offizieller Radsport-Kalender" ist der ÖRV-Kalender; Burgenland verlinkt computerauswertung.at) |
| `lrv-kaernten.at` (PDF-Ausschreibungen), `lrv-wien.at` (kein Kalender), `ooe-radsportverband.at` („Vervielfältigung nur mit Genehmigung"), `lrv-tirol.at` (kein Kalender), `radsport-vorarlberg.at` (leer, „nur für nichtkommerzielle Informationszwecke"), `lrv-steiermark.at` (Verbindung abgebrochen) | – | nichts zu holen; der ÖRV-Kalender deckt alle neun Bundesländer ab |
| **Swiss Cycling Regionen** – `swisscyclingaargau.ch` (Vorbehalt), Bern/Zürich/Ostschweiz/Nordwestschweiz (keine Domain gefunden) | – | offen; die Schweizer Rennen stehen bei datasport |

Was bleibt: Für die deutschen Lizenz- und Jedermannrennen unterhalb der
großen Serien gibt es **keinen frei lesbaren Kalender** – die
Landesverbände verweisen auf `rad-net.de`, und das sperrt. Der Weg dorthin
ist eine Anfrage an den BDR (rad-net) um Erlaubnis oder einen Export, für
das Schwimmen dieselbe Anfrage an den DSV (`dsvdaten.dsv.de`, `Disallow: /`)
– Punkt 1 des Plans vom 30.09.2026, den nur der Nutzer gehen kann.

### Neue Kalender für Rad und Schwimmen, zweite Suche (30.09.2026): Stadtrennen und kleine Serien

Auftrag des Nutzers: „neue Webseiten finden, die bisher noch nicht
verwendet wurden, für Fahrrad und Schwimmen – mehr auf Stadtrennen
schauen, also Rennen, wo unter 500 Leute mitmachen, kleine lokale
Rennradrennen". Rund 60 Domains gesichtet, davon ~35 neu (nicht in den
Tabellen oben); für jede Kandidatin robots.txt und Impressum gelesen.
**Am selben Tag vom Nutzer freigegeben („bitte alle die es erlauben
einbauen") – acht Scraper sind gebaut, siehe „Gebaut nach dem Ja"
unter den Tabellen.** Die Bilanz vorweg: Die kleinen Rennen stehen nicht auf Portalen, sondern bei den
**Serien** (Cross-Cups, Hobby-Cups, Regionalverbände) und bei den
**Zeitnehmern** – und die sind klein, regional und teils nur ein
Lauf-Sommer lang gepflegt.

**Brauchbar, robots.txt frei, Impressum ohne Verbot (Rad):**

| Quelle | Was drinsteht | Struktur | Anmerkung |
|---|---|---|---|
| `stevenscup.de/rennen` – STEVENS Cyclo-Cross-Cup, „größte Cross-Serie Deutschlands" (Nord: HH/SH/MV/NDS) | **16 Rennen 2026/27** (Neu Duvenstedt, Hannover, Bad Harzburg, Grambek, Norderstedt, Plate, Kaltenkirchen, Lüchow, Bad Oldesloe, Bad Doberan, Rostock, Kiel, Elmshorn, Wedel, Hamburg-Harburg, Buchholz), Lizenz UND Hobby offen | Tabelle: Datum, Name, Ort, Veranstalter, Link (Anmeldung über raceresult) | Contao; Betreiber Stevens Vertriebs GmbH, Impressum ohne Verbot – **erste Wahl** |
| `cyclocrosscup.de/rennen` – 360° Cyclocross Cup Rhein-Neckar (BW/RLP/HE, ein Rennen in Brumath/F) | 7 Rennen 2026/27 (Baiersbronn, Herxheim, Heidelberg, Rheinzabern, Darmstadt, Mannheim), drei Hobbyklassen, MTB/Gravel erlaubt | Liste mit Veranstalter je Rennen; Anmeldung `gregorhoops.de` (nur Login, keine Liste) | WordPress, robots frei, Impressum (Privatperson, Heidelberg) ohne Verbot |
| `crosscup.org` – GUNSHA Cross Challenge, „Mitteldeutschlands Cyclo-Crossserie" (SN/ST/TH) | 7 Rennen 2026 (Borna, Radibor, Granschütz, Erfurt, Jena, Frankenhain, Wittenberg) | Termine im Fließtext; Anmeldung über zpn-timing (siehe unten – dort stehen dieselben Rennen strukturiert) | WordPress, robots frei |
| `dsergebnis.de` – DS Ergebnisdienst (Zeitnehmer, Cloppenburg; West/Saar/Mitte) | **18 Termine 2027**, lauter kleine Straßenrennen und Kriterien (Herforder Frühjahrspreis, Überherrner Straßenrennen, GP Sparkasse Neuss, GP Buchholz, Erzgebirgs-Rundfahrt, Main-Spessart Rundfahrt, GP Trier, Nievenheimer Ortsschildsprint, Rund in Serrig, Troisdorf, Uni-Radrennen, Offenbach, Gießen Stadttheater, Spee-Cup Genthin …) | nur Datum + Name, **kein Ort, kein Link** (der Ort steckt meist im Namen) | Jimdo, `Crawl-Delay: 5`, Impressum ohne Verbot – genau die gesuchte Rennklasse, aber dünn: eher **Hinweisliste** für die Einzelprüfung als Scraper-Quelle; die Veranstalterseite müsste `veranstalter_links.py` suchen |
| `radsport-weser-ems.de/termine` – Radsportbezirk Weser-Ems | Weser-Ems-Cup Cross: 11 Termine 2026/27 (Oldenburg, Syke, Lohne, Bad Essen, Cloppenburg, Osnabrück ×2, Rheine-Elte, Engter, Melle), Hobby + U11/U13 | Liste Datum + Ort, keine Links | Jimdo, `Crawl-Delay: 5`; Impressum nicht gefunden (kein Link, nicht in der Sitemap) |
| `swiss-cycling-boe.ch/rennkalender-2026` – Regionalverband Berner Oberland/Emmental | **19 Rennen 2026, alle klein**: vier Frühlingsrennen Hindelbank, Einzelzeitfahren Langnau/Krauchthal/Thun/Bleienbach, Straßenrennen Deisswil/Mühlethurnen, Bergrennen Bantiger/Axalp/Gunten, King of Elsigen; Hobby-Kategorie zählt zur BOE-Meisterschaft | Tabelle: Datum, Name, Ort, Disziplin, PDF-Ausschreibung; Veranstalterlink nur bei einem | Jimdo, `Crawl-Delay: 5`; Impressum nicht gefunden. Datasport (schon Quelle) deckt einen Teil ab – abgleichen, bevor man baut |
| `swisscycling-fricktal.ch/kalender` – Regionalverband Fricktal (AG) | Fricktaler Cup: 5 Rennen im Jahr (Laufenburg, Kaisten, Gansingen Bergzeitfahren, Wittnau …), Ende September nur noch das Finale sichtbar | ClubDesk-Kalender | robots sperrt `.ics` und Aktions-URLs, die Seiten selbst frei; im Frühjahr 2027 erneut ansehen |
| `jedermannmasterradcup.at/veranstaltungen` – Macherhammer Jedermann Rad-Cup (Salzburg/OÖ/NÖ/Kärnten) | 6 Wertungsrennen 2026 (Waidhofner Frühlings-Radmarathon, ARBÖ Kärnten Radmarathon, Zeitfahren + Straßenrennen am Salzburgring, Gainfeld Classic Bergrennen Bischofshofen, Sauwald Giro) | Tabelle mit Datum, Ort, Distanz | robots frei, kein Impressum-Link (nur `/kontakt`); die Rennen stehen vermutlich schon über den ÖRV-Kalender/endure im Bestand – prüfen |

**Vorbehalt oder verboten (Rad):**

| Quelle | Befund |
|---|---|
| `zpn-timing.de/events` – Zeitnehmer für Sachsen/Thüringen/Brandenburg/Sachsen-Anhalt (auch Berlin, Bayern, Hessen, Niedersachsen) | **Die beste Struktur der ganzen Suche**: `event-card-new` je Event mit Datum, Titel, Untertitel (Serie), Ort und INFO-Link zur Veranstalterseite (Fläming-Race, Cyclocrosscup Brandenburg, GUNSHA-Läufe, F60-MTB-Marathon, Harz-Querung, Spessartritt …); 19 kommende + 208 vergangene Events, robots `Allow: /`. **Aber** Impressum (Privatperson, Bad Vilbel): „Downloads und Kopien dieser Seite sind nur für den privaten, nicht kommerziellen Gebrauch gestattet" – dieselbe Klausel, die bei `bike-x.de` als Vorbehalt galt. Entscheidung des Nutzers; eine E-Mail-Anfrage an den Betreiber wäre der saubere Weg |
| `s-r-b.de/wettkaempfe-und-events` – Sächsischer Radfahrer-Bund | Tabelle Datum/Veranstaltung/Ort/Disziplin mit Links (Kohlhau-Mountain-Cup, Radcross Borna/Grimma, Rund um die Chemnitzer Radrennbahn) – **Impressum verbietet** „Speicherung in Datenbanken" ausdrücklich → nicht lesen |
| `swiss-cyclocross.ch/kalender` – alle Schweizer Radquers (Illnau, Steinmaur, Schneisingen, Mettmenstetten, Hittnau, SM Dielsdorf; Afeno-Cup, ORC-Rennen) | Tabelle mit Veranstalterlinks – **Impressum verbietet** Reproduktion „ausgenommen für den privaten, persönlichen und nicht kommerziellen Gebrauch" (crossroads Event und Kommunikation GmbH) → nicht lesen |
| `bikeboard.at/termine/rennrad` (Thermenregion-Cup, Attersee Night Sprint, Kriterium Trumau …) | robots.txt nennt ClaudeBot (nur `/_uploads/` gesperrt, die Termine wären frei) – Impressum/Vorbehalt vom 22.09.2026 gilt weiter |
| `radsportmanager.com/termine.php`, `rad-net-regista.de` (BDR-Anmeldeplattform), `gregorhoops.de` | Anmeldeportale: Liste leer bzw. erst nach Login/JavaScript – nichts zu holen |
| `radsportverband-niedersachsen.de/veranstaltungen` (zweite Domain des RVN, WordPress „The Events Calendar", robots frei) | nur zwei Dauer-Gravel-Touren, sonst Verweis auf den rad-net-Breitensportkalender |
| `iamcycling.de/veranstaltungskalender` | WordPress-Kalender, international, nur Großveranstaltungen (Münsterland Giro, L'Etape) – nicht die gesuchte Klasse |
| `battistrada.com` (NL, weltweit, Gran Fondos/Cyclosportives), `radsportaktuell.de` (Cross-Bundesliga-News), `cyclocross24.com` (robots sperrt `?`-URLs; UCI-Rennen), `speed-ville.de`, `alpecincycling.com`, `meinbezirk.at` (Bergpreis-Berichte) | nur Großveranstaltungen oder Journalismus |
| `nrw-cup-or.de`, `fun-cup-austria.blogspot.com`, `hobbycup.at` | **Modellautorennen** (RC-Buggys) – Namensverwechslung, der „Hobby Cup" ist keiner |
| `radsporttermine.de` (404), `marathon-cup.at` (503), `hobbycup.at` (DNS), `germancyclingcup.de` (Verbindung abgebrochen) | nicht erreichbar |

**Schwimmen** – die Suche bestätigt den Befund vom 24.09.: Es gibt
**keinen** neuen Jedermann-Freiwasserkalender; die Landesschwimmverbände
führen Meisterschaften und Beckenwettkämpfe, die Jedermann-Seeschwimmen
liegen bei DLRG-Ortsgruppen, Wasserwachten und Vereinen je einzeln.

| Quelle | Befund |
|---|---|
| `mueritzquerung.de/freiwasserschwimmen.html` | **Liste von 10 Freiwasserschwimmen in Mecklenburg-Vorpommern** mit Ort, Distanz und Unterseite (Müritzschwimmen 1.950 m / Müritzman 3.800 m Waren, Malchower Inselschwimmen 825 m, Tollenseseeschwimmen Neubrandenburg, Kaiserbäder Seebrückenschwimmen Ahlbeck, Wariner See 1.600 m, Sundschwimmen Stralsund 2.315 m (DLRG), Greifswalder Boddenschwimmen 2.600 m, Schweriner Schlossschwimmen 2–10 km, Peeneschwimmen Anklam 1.600 m) – **aber Termine von 2024/2025**, kein Veranstalterlink; Contao, robots frei. Als Liste für `manual_events.json` im Frühjahr 2027 brauchbar, nicht als Scraper |
| `bsv-schwaben.de/…/termine-2027` (Bayerischer Schwimmverband, Bezirk Schwaben) | Terminkalender 2027 (Joomla, robots frei), darin **ein** Freiwasser-Termin: 23. Lindauer Seequerung 01.08.2027 – `manual_events.json` |
| `hamburg-schwimmt.de` (Infoportal, Kalender auf `kalender.digital`) | nur DM Masters Freiwasser und Norddeutsche Freiwassermeisterschaft (Datenregel 22); Wandsbeker Seeschwimmen 2026 abgesagt |
| `schwimmen.berlin/veranstaltungen` (ZIDI Allsports UG für den Berliner Schwimmverband), `lsv-brandenburg.de/schwimmen/wettkaempfe`, `hessischer-schwimm-verband.de/veranstaltungen`, `lsvsa.de/events`, `lsn-info.de` | nur Becken, Meisterschaften, Kampfrichter-Lehrgänge – **kein Jedermann-Freiwasser** |
| `freiwasser.schwimm-service.de` | leitet auf die EasyWk-Ergebnisübersicht der Hessischen Freiwassermeisterschaften 2026 – ein Wettkampf, kein Kalender |
| `dsv.de/…/freiwasserschwimmen/wettkampf/kalender` | robots erlaubt `/_my_media/Calendar/`, der Kalender lädt aber per JavaScript aus `dsvdaten.dsv.de` (`Disallow: /`) – bleibt gesperrt |
| `schwimmverband.at` (ÖSV) – `/schwimmen/rundschreiben-2` | Open-Water-Rundschreiben als PDF-Archiv, keine Terminliste; `schwimmverband-tirol.at/lsvt-openwater`: „Aktuell sind keine Termine vorhanden", verlinkt Alpen Open Water Cup, Austrian Swim Open, openwaterserie |
| `slrg.ch/de/1x-quer-ueber-den-see` | nur Tipps; verweist für die Seeüberquerungen auf swimsports.ch (schon Quelle) |
| `directory.openwaterswimming.com` (WOWSA) | 403 |
| `lsv-sachsen.de` (Pöhl-Cup) | 429 Too Many Requests; die Meisterschaft fällt ohnehin unter Datenregel 22 |
| `swim.de` (spomedis GmbH, robots frei) | kein Kalender, nur Artikel („8 Freiwasser-Events zum Mitschwimmen"); dieselben Veranstalter wie beim Alpen Open Water Cup |
| `germanaquatics.de` (Eisschwimmtage 2027) | Eisschwimmen, Vereinsanmeldung – nicht die Liste |

**Was daraus folgt:**

1. **Cross-Cups sind die ergiebigste Klasse** für Stadtrennen mit
   Hobbyklassen: Stevens (16), Rhein-Neckar (7), GUNSHA (7), Weser-Ems
   (11), Cyclocrosscup Brandenburg (über zpn) – zusammen rund 50
   Rennen je Winter, fast alle mit Veranstalter, keins im Bestand.
   `stevenscup.de` und `cyclocrosscup.de` sind ohne Vorbehalt lesbar.
2. **Die Zeitnehmer bleiben der Schlüssel zu den Straßenrennen** – wie
   BRV Timing für Bayern: `dsergebnis.de` (West) und `zpn-timing.de`
   (Ost) kennen genau die Kriterien und Rundstreckenrennen unter 500
   Startern, die sonst nur bei rad-net stehen. dsergebnis ist dünn,
   zpn trägt die Privat-Klausel.
3. **Schweizer Regionalverbände** (BOE, Fricktal; Aargau stand schon
   oben) führen die kleinsten Rennen überhaupt (Frühlingsrennen,
   Dorf-Zeitfahren, Bergrennen); Jimdo/ClubDesk, kleine Listen –
   lohnend, aber je ein eigener Parser für 5–20 Rennen.
4. **Schwimmen**: keine neue Kalenderquelle. Was es gibt, ist Handarbeit
   (MV-Liste, Lindau) oder gesperrt (DSV) – die DSV-Anfrage aus Punkt 1
   des Plans vom 30.09.2026 bleibt der Weg.

**Gebaut nach dem Ja des Nutzers (30.09.2026, „bitte alle die es erlauben
einbauen")** – je Quelle ein Modul, weil `check_robots()` je Domain
prüft; alle mit Test (`test_kleine_radquellen`), alle Fahrrad:

| Modul | Quelle | Was daraus wird | Erster Lauf |
|---|---|---|---|
| `stevenscup_scraper.py` | Stevens Cyclo-Cross Cup (`div.event`: Nummer/Ort, Name, `time`, Adresse, Ausrichter-Link, Meldeschluss, raceresult) | eine Zeile je Rennen, Cyclecross ohne Länge; **Ort aus der Adresse** („#04 - Mölln" fährt in Grambek) gegen `places.json`; Ausrichter-Link als Veranstalterseite, sonst raceresult | 15 kommende Rennen, **13 neu**, 2 in den Bestand (radsport-events) gemergt |
| `cyclocrosscup_scraper.py` | Cyclocross Cup Baden-Württemberg (`h2` „N. Lauf – Ort", `h3` „Name am Datum in Ort", Zeitplan-Tabelle Klasse/Renndauer) | **eine Zeile je Renndauer** (Datenregel 8, `dauer_h`), Label nennt die Klassen („Hobby, Masters 30 min"), Nachwuchsklassen (U11–U19) fallen, Brumath (Frankreich) fällt; Ort aus dem Titel, notfalls aus der Lauf-Überschrift (Heidelberg trägt seinen Titel als zweite `h2`); Herxheim ist zweimal in RLP → gemeldet, nicht geraten | 19 Zeilen, **15 neu** (Baiersbronn, Heidelberg, Rheinzabern, Mannheim; Darmstadt ohne Zeitplan) |
| `crosscup_scraper.py` | GUNSHA Crosscup (Menü → Rennseite: „Termin: 11.10.26", „Ort:", „GPS-Daten:", „Internetseite des Veranstalters:") | Koordinaten der Strecke selbst, „Streckenlänge 2,4 km" ist die Runde (keine Distanz), Veranstalterseite aus dem Text; Menü-Beschriftung als zweiter Ortskandidat („Volkspark Piesteritz" → Lutherstadt Wittenberg) | **7 neu** |
| `dsergebnis_scraper.py` | DS Ergebnisdienst (Textblock „Termine 2027", je Zeile Datum + Name) | Straße (Cross → Cyclecross), **Ort aus dem Namen** (`ort_im_text`); ohne eindeutigen Ort kein Eintrag (Buchholz ×5, Südliche Weinstrasse, Schmitter Nacht, Offenbach in `NICHT_EINDEUTIG`); Jahreszahl ≠ Überschrift = Tippfehler der Seite, gemeldet | 28 Zeilen (2026 + 2027), **10 neu**, 12 gemeldet |
| `weserems_scraper.py` | Weser-Ems-Cup (Zeilen „DD.MM.YYYY WEC Cross Ort") | Cyclecross, Ort aus der Zeile gegen Niedersachsen/NRW/Bremen; `KUERZEL` schreibt „Os" (Osnabrück), „Pr. Oldendorf", „Engter" (Bramsche) aus; bei zwei Orten der erste (Start) | 11 Termine, **8 neu** (2 vergangen, „BL Lohne" ohne eindeutigen Ort) |
| `boe_scraper.py` | Swiss Cycling BOE (`/rennkalender-<Jahr>/`, Download-Module „13.05. - Name" + „Organisation: X") | Straße/Zeitfahren, Abschnitt „Bikemeisterschaft" → Mountainbike; Ort aus dem Titel gegen den Kanton Bern; „Absage", „nur Kids" fallen; liest laufendes UND nächstes Jahr | 19 Termine 2026, **alle vergangen**, 2027 noch 404 – Wert kommt im Winter |
| `fricktal_scraper.py` | Raiffeisen Fricktaler Cup (ClubDesk `div.event-list`) | Mountainbike, nur Kacheln mit Rennwort (Absenden/GV fallen), Ort aus der Ort-Zeile gegen den Aargau (Wittnau AG, nicht Wittnau im Breisgau) | **1 neu** (Finale Wittnau) |
| `radsportsh_scraper.py` | Radsportverband Schleswig-Holstein (`/termine` → `/termin/<slug>`: `h1`, Veranstalterlink, `.-datum`) | RTF → Straße, CTF → Mountainbike (neues Stichwort `ctf`), Gravelride → Gravel; Ort aus dem Namen oder dem **Hostnamen** der Veranstalterseite (`ltvkiel-ost.de` → Kiel, `rst-luebeck.de` → Lübeck mit ue); Verbandstermine ohne Format fallen; zwei Formate in einem Namen → keine Länge | 6 Termine, **2 neu**, 4 schon über radsport-events.de im Bestand |

Dazu **`scraper_lib.ort_im_text()`** als gemeinsamer Ortsfinder (Zweiwort-
Orte vor Einwort, Adjektivform nur vor einem Rennwort – „Herforder
Frühjahrspreis" ja, „Kometen Schmitter Nacht" nein –, ein Wort hinter
einem Artikel ist kein Ort – „Die Mauer von Kendenich" –, Bindestrich-
Teile nur hinter einem Rennwort – „Bergrennen Stettlen-Bantiger" ja,
„Main-Spessart Rundfahrt" nein –, Mehrdeutiges nur mit Flagge und ohne
Koordinaten) und **`dedupe_key()` zählt ohne Distanz die Dauer mit**:
Die 30-, 40- und 60-Minuten-Rennen eines Cyclocross fielen sonst beim
Einsammeln auf eine Zeile zusammen (Datenregel 8 galt schon in
`is_same_event()`, nur nicht im schnellen Schlüssel). Nicht gebaut:
`jedermannmasterradcup.at` (Tabelle ohne Ort, die sechs Rennen stehen
über ÖRV/endure im Bestand) und `radsport-hh.de` (nur Name + Datum, die
Cross-Rennen kommen über den Stevens Cup). Mit Vorbehalt und deshalb
nicht gelesen: `zpn-timing.de`, `s-r-b.de`, `swiss-cyclocross.ch`,
`bikeboard.at`. Die **Lindauer Seequerung** (01.08.2027) steht in
`manual_events.json`. **Bilanz: 6.975 → 7.028 Events** (Fahrrad 824 →
876, Schwimmen 42 → 43); nächster Blick im Frühjahr 2027, wenn BOE,
Fricktal und dsergebnis die Saison eintragen.

### Dritte Suche und Linkprüfung (30.09.2026, abends): „nicht auf Sammelwebseiten verlinken"

Auftrag des Nutzers: noch einmal nach allen Webseiten schauen, in Ruhe
je Land und Bundesland; überall prüfen, ob `veranstalter_url` auf die
Originalseite zeigt und nicht auf eine Sammelseite; unkritische Quellen
gleich einbauen. Was dabei herauskam:

**Linkprüfung.** Erst die Hosts gezählt: 2.750 verschiedene, 520
Portalzeilen. Unter den Hosts mit vielen Veranstaltungen, die NICHT in
`PORTAL_DOMAINS` standen, waren Zeitnehmer und Verbandsportale versteckt
– jetzt drin: `ergebnisliste.de` (Sport-Service Kram), `ergebnisliste.at`
(Hightech Timing), `sportchrono.ch`, `vs-timing.ch`, `sptiming.ch`,
`performance-timing.ch`, `br-`/`taf-`/`ssf-timing`, `raceresult.de`,
`lauf-anmeldung.de`, `sportanmeldung.de`, `athleticon.bsvhh.de` (BSV
Hamburg), `ooe-radsportverband.at`, `k-lv.com` (Kärntner LV),
`bayerischer-schwimmverband.de`, `guide.swiss-running.ch`,
`lausitzer-sportevents.de`, `swim.de`. Serien- und Agenturseiten
(w3-sports, 808project, runningconcepts, Troia, Seenland, Uwe Laig) sind
dagegen die Veranstalter. Dann `veranstalter_links.py sammeln` über die
152 Portal-Veranstaltungen ohne Protokoll (19 gefunden) und die 40 neu
als Portal erkannten (11), dazu 17 aus **Geschwisterzeilen** derselben
Serie oder desselben Orts (die Winterserie Lehrte hängt an psvlehrte.de,
die Hamelner Winterlaufserie an esv-eintracht-hameln.de – verifiziert,
nicht geraten). **47 Veranstaltungen** haben damit ihre Originalseite.
Zwei Lehren: Das **Ortsadjektiv ist kein Beleg** („korschenbroicher" auf
citylauf-korschenbroich.com, die den Waldlauf nirgends nennt – Regel
enger), und eine Vereinsseite mit mehreren Rennen braucht die richtige
Unterseite (ooe-classics.at: Startseite statt `/eroeffnungsrennen`).
Nebenbei: **12 Meisterschaften im Rahmen eines Volkslaufs** als
Duplikate ausgeschlossen (DM Marathon = Marathon Hannover, DM
Halbmarathon = Frankfurter Halbmarathon, SLB-Marathon = SAARathon,
RLP-Cross = Rennbahncross Herxheim, U23-Ländermeisterschaft,
Junioren-Rundfahrt …, Datenregel 18), vier MTB-Fahrtechnikkurse raus
(radsport-events überspringt Kurse jetzt), und der Weser-Ems-Cup stand
doppelt, weil radsport-events.de ihn schon führte – `weserems_scraper.py`
benennt seine Zeilen jetzt gleich. Die Websuche je Einzelfall lohnt
nicht mehr: Für kleine Vereinsläufe liefert sie nur Portale und
Wanderführer; die 129 übrigen `unklar` sind private Serien, tote
laufen.de-Einträge und Läufe ohne Netzauftritt.

**Quellensuche.** Österreich zuerst: `laufkalender.at` (Startseite
„bald"), `laufcup.at` (Domain zu verkaufen), `laufevents.at` (leer),
`laufevent.at` (nicht erreichbar); die Landesverbände STLV, TLV, BLV,
OÖLV und der NÖTRV verlinken alle den ÖLV-Kalender (`oelv.athmin.at`,
schon Quelle) oder führen nur Verbandstermine – OÖLV und der Berglaufcup
mit Vorbehalt („nur mit Genehmigung"); `weinviertlerlaufcup.at` und
`steiermark-laeuft.at` sind Serien, deren Läufe der ÖLV-Kalender schon
hat (Poysdorfer Winzerlauf, Winter Run Graz …). Jede Suche endet bei
hdsports/runme (verboten). Deutschland je Bundesland: dieselben Portale
(runme/myraceland = RUNME, hdsports, finishers, laufpix mit Cloudflare,
trophyrunners ohne TLS, mylauf.de mit AGB-Vorbehalt, your-run.com nur
App, gotrail.run = running.life). Neu und frei: **`kilometerliebe.de`**
(gebaut, siehe unten), **`lv-pfalz.de`** (Volkslauf-Terminliste des
LV Pfalz mit Veranstalterlinks, gebaut), `laufkalendersachsen.de` (MEC,
zwölf Termine, Hälfte im Bestand – nicht gebaut), `laufkalender-mv.de`
(leer). Schweiz: `swiss-running.ch` sperrt ClaudeBot, `laufkalender-
schweiz.ch` antwortet 500. Südtirol: **`lck.it`** (Läuferclub Kaltern,
gebaut). Schwimmen und Rad: keine neue Kalenderquelle – die Suche
bestätigt den Befund vom Vormittag.

| Modul | Quelle | Was daraus wird | Erster Lauf |
|---|---|---|---|
| `kilometerliebe_scraper.py` | Kilometerliebe (Astro, statisch; Monatsseiten `/2026/oktober/` mit `<time>` + Link je Karte, Eventseite mit JSON-LD `SportsEvent`, Faktenliste Distanzen/Kategorie/Status, Knopf „Event-Website") | Laufen und Triathlon, je Distanz eine Zeile, „6 h" als Zeitrennen, Triathlon je Format; **Wandern (Megamarsch) fällt weg**; Koordinaten aus dem JSON-LD; Veranstalterlink vom Knopf. Latin-1-Mojibake repariert (kein Zeichensatz im Header). robots `Allow: /`, Impressum üblich | 501 Eventseiten ab dem 30.09.2026 (14 Monatsseiten), 884 Zeilen (45 Wander-Events weg), **336 neu**, 468 im Bestand; nach dem Aufräumen 7.016 → 7.194 Events (Laufen 5.609 → 5.738, Triathlon 500 → 552). Der Lauf hat die Namensregel um den **siebten Weg** erweitert (siehe unten) |
| `lvpfalz_scraper.py` | LV Pfalz, Terminliste Volksläufe (Contao, schema.org Event: Name, Datum, „Veranstalter: TSG Maxdorf", Strecken mit Semikolon, Link) | Laufen, je Strecke eine Zeile; **Ort aus dem Vereinsnamen** (TSG Maxdorf → Maxdorf) oder dem Laufnamen; ohne Ort kein Eintrag (LG Ohmbachsee, TV Offenbach) | 14 Läufe, **2 neu** (Holzland-Crosslauf, Silvesterlauf Schifferstadt), 8 im Bestand |
| `lck_scraper.py` | Läuferclub Kaltern, Südtirol (`inc_kalender.php?id=`: Fenster von vier Terminen um jede Seitenleisten-Id; Kategorie, Datum, „Distanz: 15km (230hm)", Text, Link) | Laufen, Südtirol, je Distanz eine Zeile; **Ort aus Name oder Text** gegen die 750 Südtiroler Orte – Trentiner Läufe (Fiemme Ultra Sky, Trento Half Marathon) haben keinen und fallen weg | 21 Termine, 12 Trentino, **8 neu** (Radlsee Hüttenlauf, Dorflauf Niederdorf, Latsch–St. Martin, Muterlauf, Crosslauf Kaltern, Tiefrastenlauf, Ahrntaler Sunnsatlauf) – Südtirol 19 → 27 Events |
| `dealgrid_scraper.py` | DealGrid Gravel-Kalender (`/gravel-events-deutschland-2026/`, eine Seite: JSON-LD `SportsEvent` mit Ort, Ländercode, Koordinaten, Veranstalter-`url`; Listenzeile `li.dgkal-row` mit Art und Meta „Ort · 43 · 67 · 101 km · 8 · 10 €“). robots.txt ohne Sperre, Impressum/Datenschutz ohne Vorbehalt; Affiliate-Seite → Link immer die Veranstalterseite, `dealgrid.de` in `PORTAL_DOMAINS` (08.10.2026, „Ja für dealgrid“) | Fahrrad, je Distanz eine Zeile, Gravel (CTF → Mountainbike, Ultracycling auf Asphalt → Straße). **Nicht geraten**: Spannen („20 bis 100 km“, „bis 155 km“), Rundenlängen, Kinderstrecken, Vorjahreswerte („(2026: …)“, „(Stand 2026)“); „10 × 5,8 km“ = 58 km. **Raus**: Camps, ganzjährige Serie, Ausland, Gegenden statt Orten („Harz“, „Pfälzerwald“, „Bayerischer Wald“ – Arber-Lehre). Ort gegen `places.json`, Koordinaten der Quelle nur ≤ 30 km vom Ort | 08.10.2026: 80 Termine, 13 raus, 110 Zeilen, **46 neu**, nach dem Aufräumen 6.946 → 6.986 Events (Fahrrad 853) |

**Der siebte Weg der Namensregel** (`_same_name()`, 30.09.2026): Nach dem
Kilometerliebe-Lauf standen 48 Paare doppelt, weil der Kalender Sponsor,
Auflage, Jahr oder den Ort in den Namen schreibt – „Sparkassen-SAARathon"
neben „SAARathon", „Vitamin Well Frauenlauf Berlin 2027" neben „Frauenlauf
Berlin", „24. Deutsche Post Marathon Bonn" neben „Marathon Bonn",
„Heilbronner Trollinger-Marathon 2027" neben „Trollinger Marathon". Die
Teilmengen-Regel sah das nicht, weil die Wettbewerbs-Labels mit in die
Wortmenge gehen. Jetzt gilt: Ist der **Kern** des einen Namens (ohne
Auflage, Jahr, Ort und Ortsadjektiv) eine Teilmenge des anderen, bei
gleicher Sportart, **demselben Standort** (Wortmenge, nicht 30 km –
„essen" steckt in „giessen") und Labels ohne unterscheidende Gattung, ist
es eine Zeile. Am Bestand nachgezählt: 96 Paare, alle durchgesehen –
darunter auch Altlasten wie „Allschwiler Klausenlauf"/„Klausenlauf
Allschwil", „42. Silvesterlauf"/„Silvesterlauf Mörschied", „4. Eckernförder
Winterlaufserie"/„Winterlaufserie Eckernförde"; der eine Fehltreffer war
der „29. Kölner Nikolauslauf", den die Quelle nach Bonn verortet hatte (per
Override nach Köln). Gegenproben im Test: zwei parkruns in Hamburg, „Hamburg
Halbmarathon" gegen „Alstertallauf Hamburg", Walking gegen Lauf, Essen
gegen Gießen. Die Meldung „Gleicher Tag, Ort und Distanz unter anderem
Namen" fällt damit von 120 auf 47.


### Achtzehnter Durchgang: alle Portallinks noch einmal (05.10.2026)

Der Nutzer wollte bei **allen Veranstaltungen, deren Link kein
Veranstalter ist** (Zeitnehmer, Anmeldeportale, Kalender), noch einmal
nach der originalen Seite suchen – „lass dir Zeit und check alles noch
einmal". 403 Veranstaltungen an 49 Hosts, davon 156 bei my.raceresult.com.

Drei Wege nacheinander, alle über `scripts/veranstalter_links.py`:

| Schritt | Werkzeug | Ergebnis |
|---|---|---|
| raceresult-Kontaktseiten erneut lesen (`sammeln --nur-host my.raceresult.com --auch-geprueft --pause 8`) | JSON-LD `organizer.url`, dazu neu der Veranstalter-NAME | **28** Veranstalter hatten seit September eine URL nachgetragen |
| die übrigen Portalseiten erneut lesen (`sammeln --ohne-host my.raceresult.com --auch-geprueft`) | externe Links der Portalseite | 24 Treffer, 5 davon bei der Durchsicht verworfen (Verbandskalender, Sponsor, Gemeindekalender, Tourismus-Seite) |
| Websuche je Veranstaltung (200 Suchen) und `verifizieren` | Namensregel | 88 angenommen |
| Handbelege (`begruendung` im Bericht) | Veranstalter aus Kontaktseite/Ausschreibung bekannt, Seite nennt den Lauf nur im Menü, als PDF oder gar nicht lesbar | 70 |

**194 Veranstaltungen (327 Zeilen) zeigen jetzt auf ihre Veranstalterseite;
204 Veranstaltungen behalten den Portallink** – private Zählmarathon-Serien
(Fun & Erlebnis Marathons, die Bremer Marathons, SOBVL, Speck-weg,
Northeim), Verbandsmeisterschaften, Vereine ohne Netzauftritt. 14 davon
sind `link_ok`: Der „Zeitnehmer" ist dort selbst der Veranstalter
(Lauflust-Events, Katjas Laufzeit, Lausitzer Sportevents, crosscup.org,
SWIM 100x100, der Radsport-Bezirk Weser-Ems bei seinem Cup).

Zwei technische Dinge aus dem Lauf: **raceresult drosselt** nach etwa 45
Abrufen im 2-Sekunden-Takt (HTTP 429, danach 404 für jede Kontaktseite) –
8 Sekunden Pause laufen durch, und ein Bericht mit 429/404-Zeilen gehört
weggeworfen, nicht fortgesetzt. Und die **Kontaktseite nennt den
Veranstalter-Namen auch ohne URL** („Veranstalter: Propain Bicycles GmbH,
Ausrichter: KJC Ravensburg e.V.") – `organizer_name_aus_jsonld()` schreibt
ihn als `veranstalter_name` in den Bericht, und `anwenden` trägt ihn in
die `unklar`-Notiz ein. Das ist für die nächste Websuche der halbe Weg.

Nebenbei gefunden: fünf FITLETIX-Termine (Fitness-Challenge mit
Kraftstationen, als „Laufen" in der Liste) und der BriggYard Staffel-Run –
per Override ausgeschlossen, Entscheidung des Nutzers in CLAUDE.md
(Punkt 23); ein Duplikat unter zwei Namen (Nikolaus Volkslauf Mingolsheim
= Nikolauslauf Bad Schönborn), zwei Tippfehler im Namen aus laufen.de
(„Maritn Dufter", „Brüder-Grimn-Lauf").

### Die Berichte nach dem Kilometerliebe-Lauf (01.10.2026)

Nach dem ersten Kilometerliebe-Lauf wurden die `⚠`-Berichte von
`clean_events.py` abgearbeitet, jeder Fall an der Veranstalterseite
geprüft: 123 Overrides, 70 Protokolleinträge in `geprueft.json`, neun
nachgetragene Zeilen (CANYON Rhein-Hunsrück Bike Marathon mit seinen
acht Strecken, Arber Radmarathon Gravel 95 km). 7.194 → 7.086 Events (Laufen 5.692, Fahrrad 829, Triathlon 522, Schwimmen 43; DE 5.090, AT 1.027, CH 942, Südtirol 26).

| Bericht | vorher | nachher |
|---|---|---|
| Mehrsport: Zeile sieht nach Teilstrecke aus | 16 | 4 (Aquabike/Swim&Run, echt) |
| Dieselbe Veranstaltung an zwei weit entfernten Punkten | 4 | 0 |
| Unplausible Laufdistanz an einem Tag | 3 | 0 |
| Gleicher Tag, Ort und Distanz, anderer Name | 47 | 12 (geprüft, keine Duplikate) |
| Gleiche Veranstalter-Seite, gleiche Distanz, anderer Name | 110 | 57 |

Die Fehlerklassen: Teilstrecken eines Triathlons als eigene Zeilen
(Lorsbach, Einhorn, Sempachersee, Chemnitz), Kilometerliebe-Zeilen mit
der Distanz im Namen („PUMelchen", „Schönbuch Ultra 50km"), zwei Labels
derselben Strecke aus zwei Quellen (20 Paare, per gleichem Label
zusammengeführt), gleichnamige Orte (Regen/Regensburg, zwei Herbolzheim,
Riggisberg/„Rüggisberg", Traun/Traunsee) und Meisterschaften im Rahmen
eines Volkslaufs (Datenregel 18). Ausführlich in `CLAUDE.md`
(„Siebzehnter Durchgang").


### Laufzeit

Ein **vollständiger Lauf dauert rund zwei Stunden**: laufen.de und
running.life rufen die Detailseite jedes Events ab (nur dort stehen die
einzelnen Wettbewerbe, das Land und die offizielle Veranstalter-Seite),
und die Pause zwischen den Requests kommt aus der jeweiligen robots.txt.
Grobe Verteilung: running.life ~71 Minuten (~2020 Detailseiten),
laufen.de ~26 Minuten (~750), Rest wenige Minuten, plus Geocoding neuer
Orte beim ersten Lauf.

Das ist der Grund, warum der Workflow `timeout-minutes: 360` setzt (seit
dem 27.10.2026, vorher 300; 360 ist das Maximum für gehostete Läufer) – und
warum man einen Datenlauf besser über „Actions → Run workflow" auslöst
als ihn lokal abzuwarten. Für schnelle Tests eines Scrapers:
`--max-pages 2 --no-details`.

### Alle Scraper gemeinsam ausführen: `update_events.py`

`scripts/update_events.py` ist das Hauptskript: Es findet automatisch alle
Scraper-Skripte in `scripts/` (Namensmuster `*_scraper.py` – aktuell alle
acht oben genannten, neue Scraper werden ohne Codeänderung automatisch mit
erkannt) und führt sie nacheinander aus. Die drei bewusst übersprungenen
Skripte (siehe oben) melden dabei einen Erfolg (Exit-Code 0) ohne
Änderung an `events.json`. Da
jeder Scraper sein Ergebnis bereits selbst dedupliziert (Name + Startdatum)
direkt in `events.json` schreibt, ergibt sich die Zusammenführung einfach
daraus, dass jeder nachfolgende Scraper schon die Ergebnisse der vorherigen
sieht und dagegen dedupliziert. Ein einzelner fehlschlagender Scraper (z. B.
weil eine Quelle gerade nicht erreichbar ist) bricht den Gesamtlauf nicht ab
– nur wenn *alle* Scraper fehlschlagen, endet das Skript mit Exit-Code 1.

```bash
pip install -r scripts/requirements.txt
python3 scripts/update_events.py --list        # gefundene Scraper anzeigen
python3 scripts/update_events.py --dry-run      # Testlauf, nichts verändern
python3 scripts/update_events.py                # echter Lauf, aktualisiert events.json
python3 scripts/update_events.py --only ironman_scraper.py   # nur ein Skript
```

Die Kernlogik (Auto-Discovery, Verkettung/Merge über mehrere Skripte hinweg,
Umgang mit teilweise fehlschlagenden Scrapern) ist mit simulierten
Mock-Scraper-Skripten end-to-end getestet.

### Wöchentliche automatische Aktualisierung (GitHub Action)

`.github/workflows/update-events.yml` führt `update_events.py` **einmal
pro Woche, montags** automatisch aus (Cron `0 5 * * 1` UTC, entspricht ca.
06:00 Uhr deutscher Zeit – GitHub-Cron kennt keine Zeitzonen, siehe Kommentar in der
Workflow-Datei für Details zur CET/CEST-Abweichung) und zusätzlich manuell
über den "Run workflow"-Button im Actions-Tab. Ändert sich `events.json`
dabei, wird sie automatisch committet und auf `claude/endurance-events-website-v1wruf`
gepusht – das stößt wiederum automatisch den bestehenden Pages-Deploy-Workflow
an, die Seite aktualisiert sich also von selbst. Der Geocoding-Cache
(`scripts/.geocode_cache.json`) wird dabei über GitHub Actions Cache
zwischen den Läufen wiederverwendet, um wiederholte Nominatim-Anfragen für
bereits bekannte Städte zu vermeiden.

**Vorher lief der Workflow täglich.** Solange die Seite nicht live ist,
bringt ein täglicher Lauf nichts außer ~2 Stunden Laufzeit und einem
großen `events.json`-Diff pro Tag; ein Veranstaltungskalender ändert sich
ohnehin nicht stündlich. Für einen Lauf zwischendurch genügt der
"Run workflow"-Button. Zurück auf täglich: `- cron: '0 5 * * *'`.

## Gedächtnis je Veranstaltung: Seiten und Strecken über den Jahreswechsel

Seit dem 05.10.2026 merkt sich `scripts/veranstalter_seiten.py` jede
Veranstaltung **ohne Datum** – unter dem Kern ihres Namens (ohne Auflage,
Jahr und Ort) plus Ort: „49. Nat. Nikolaus Volkslauf 2026" und „50. Nat.
Nikolaus Volkslauf 2027" in Bad Schönborn sind ein Eintrag. Gemerkt
werden Veranstalterseite, Koordinaten, Sportart, Land und die Strecken der
jüngsten Ausgabe (`scripts/veranstalter_seiten.json`, ~2 MB, 4.371
Veranstaltungen, 4.151 mit Seite).

Warum: Ein Override hängt an `<Name>|<Datum>`. Kommt die nächste Ausgabe
mit neuem Datum und Portallink, greift er nicht mehr, und die Linkarbeit
des Vorjahrs ist verloren – am 05.10.2026 zeigten 194 von 894
Link-Overrides auf vergangene Termine. Der Nutzer hat das Gedächtnis
deshalb gewünscht: „Der Sinn ist, dass wir irgendwann eine Liste mit allen
Events haben … Also müssen wir immer nur schauen, ob die alten Events am
nächsten Jahr wieder stattfinden."

Was `clean_events.py` damit tut (nach den Overrides, vor dem Entfernen
vergangener Events):

1. **Abgleich**: Welche Strecken der vorigen Ausgabe fehlen der neuen?
   Nur ein Bericht.
2. **Anwenden**: Eine neue Ausgabe mit Portallink (oder ohne Koordinaten)
   bekommt Seite und Lage der VORIGEN Ausgabe – nie von derselben, nie
   von einer späteren. Eine Seite, die für die bekannte Ausgabe bewusst
   entfernt wurde, gilt als zurückgezogen und wandert nicht weiter.
3. **Lernen**: Jede Zeile mit eigener Seite und jede Ausgabe mit ihren
   Strecken schreibt sich ins Gedächtnis (Override vor Scraper, jüngere
   Ausgabe vor älterer).

Und einmal pro Woche (`update_events.py`, vor dem Aufräumen) **prüft
`pruefen` die Seiten vergangener Veranstaltungen**, die in keiner Quelle
mehr stehen: Nennt die Seite einen Termin 10 bis 14 Monate nach der
letzten Ausgabe und den Lauf beim Namen, wird er als neue Ausgabe mit den
Strecken der vorigen in `scripts/manual_events.json` eingetragen
(`--uebernehmen`); Mehrdeutiges bleibt im Bericht
`scripts/veranstalter_seiten_pruefung.json`. Je Lauf höchstens 150
Seiten, jede Seite höchstens alle drei Wochen. Nachschlagen:

```bash
python3 scripts/veranstalter_seiten.py zeigen Nikolauslauf
python3 scripts/veranstalter_seiten.py pruefen --bericht /tmp/p.json --max 20
```

### Was das Gedächtnis aushält (05.10.2026, abends)

Der Nutzer hat gefragt, ob es „einwandfrei funktioniert … auch wenn im
nächsten Jahr die Webseite leicht geändert oder neu aufgesetzt wurde,
oder aus einem 10 km ein Halbmarathon wurde". Die ehrliche Antwort war:
noch nicht. Fünf Lücken, alle am selben Tag geschlossen und in
`test_gedaechtnis` festgehalten:

| Fall | vorher | jetzt |
|---|---|---|
| **Sponsorwechsel im Namen** („Sparkassen-SAARathon" → „SAARathon", „Vitamin Well Frauenlauf" → „Frauenlauf") | neuer Schlüssel, zweiter Eintrag ohne Seite und ohne Vorjahr | ein Kern, der im anderen steckt, findet den Eintrag (wie der siebte Weg der Duplikat-Erkennung) – nur mit unterscheidendem Wort, passendem Ort, gleicher Sportart und **einem Jahr Abstand**; Zahlen und Sportwörter im Unterschied sperren („Ironman 5150" neben „Ironman 70.3", „Vienna Triathlon" neben „Run Vienna"). Am Bestand: 5 echte Paare, 0 falsche |
| **Neue Domain** nach Umbau | ein per Override belegter Link der Ausgabe 2026 schlug die neue Seite, die der Scraper für 2027 lieferte – 2028 bekäme die tote Adresse | die **jüngere Ausgabe gewinnt**, der Rang entscheidet nur bei derselben Ausgabe |
| **Tote Unterseite** (1.520 gemerkte Adressen zeigen auf Unterseiten, 164 mit Jahreszahl im Pfad) | FEHLER, jede Woche wieder | `pruefen` ruft die Startseite ab; nennt sie den Lauf, tritt sie an die Stelle der toten Adresse. Eine Weiterleitung auf einen anderen Host wird übernommen |
| **Tote Seite** | wurde für immer an jede neue Ausgabe weitergegeben | nach zwei Prüfungen (≥ 3 Wochen auseinander) mit 404/410 oder ohne Host: `quelle` tot, `url` leer, die Adresse in `url_tot`; die nächste eigene Seite einer Quelle ersetzt sie. 403/429/5xx und Zeitüberschreitungen zählen nicht |
| **Aus 10 km wurde ein Halbmarathon** | `--uebernehmen` schrieb die Strecken des Vorjahrs blind in die neue Ausgabe; kam die Quelle später mit 21,1 km, standen beide | drei Sicherungen: (1) nennt die Seite Kilometer, kommen nur die Strecken mit, die dort noch stehen (`distanzen_aus`, jetzt EINE Fassung mit `seitenabgleich.py`); was die Seite zusätzlich nennt, steht in Notiz und Bericht, wird aber nie angelegt; (2) jede so angelegte Zeile trägt **`gedaechtnis: true`** in events.json – `clean_events.zurueckziehen_vorjahreskopien()` nimmt sie zurück, sobald eine Quelle die Ausgabe (±10 Tage) liefert, und `update_existing_event()`/`merge_duplicates()` nehmen nur die Markierung weg, wenn eine Quelle dieselbe Strecke bestätigt; (3) das Gedächtnis lernt seine eigene Kopie nicht als Bestand zurück (`strecken_uebernommen`) |

Dazu liest `daten_aus()` jetzt auch „12.10.27", „12/10/2027", Englisch,
Französisch und Italienisch („12 octobre 2027", „12 ottobre 2027" – die
Romandie, das Tessin und Südtirol schreiben so), und `uebernehmen()`
räumt vergangene Vorjahreskopien aus `manual_events.json`. Probelauf an
14 echten Seiten: 13 NICHTS (die Seiten zeigen noch 2026), 1
Zeitüberschreitung, kein falscher Fund.

Aus dem ersten vollen Lauf (05.10.2026, 637 Seiten) kamen drei weitere
Sicherungen: Ein Termin von der **Startseite** (tote Unterseite, oder die
Unterseite nennt keinen) ist nur ein Hinweis („NEU?") – der GENERALI 5K
hätte sonst den Termin des Berlin-Marathons bekommen; ein Termin auf
einem **anderen Wochentag** als die vorige Ausgabe ebenfalls;
**Tagesspannen** („24.–26. September 2027", „08./09. Mai 2027") ergeben
Start und Ende, nicht nur den letzten Tag. Die Fälle für die
Handprüfung listet `python3 scripts/veranstalter_seiten.py handpruefung` –
ohne die Fälle, deren Veranstaltung schon wieder eine Zeile in
`events.json` hat (von Hand übernommen oder von einer Quelle geliefert);
der Bericht selbst behält sie.

**Was bleibt**: Eine Seite, die den Lauf nicht beim Namen nennt (nur
Allerweltswörter wie „Seelauf", „Silvesterlauf"), kann nie „NEU" werden –
sie landet als „NEU?" im Bericht für die Handprüfung. Und Strecken, die
nur auf einer Unterseite stehen, prüft `pruefen` nicht; dann gilt das
Vorjahr, und die Zeile sagt es in ihrer Notiz.

## Login/Anmeldung einrichten

`index.html`, `events.html` und `karte.html` haben rechts neben dem
Home-Button einen „Anmelden"-Button (siehe `auth.js`). Er nutzt
**Firebase Authentication** (Google + E-Mail/Passwort mit Bestätigungs-
E-Mail).

Einen Apple-Login gibt es nicht. Die Hülle dafür (ausgeblendeter Button,
Icon, Schalter `SHOW_APPLE_SIGNIN`) stand bis zum 05.10.2026 in `auth.js`
und ist auf Wunsch des Nutzers gelöscht („Apple-Login bitte löschen").
Wer ihn je will, baut ihn neu: Apple-Developer-Konto (99 $ im Jahr) mit
Service ID, Key und Team ID in der Firebase-Konsole, dazu eine
`signInWithApple()` analog zu `signInWithGoogle()`
(`new firebase.auth.OAuthProvider('apple.com')`).

**Ohne Konfiguration ist der Button bereits jetzt sichtbar und öffnet
das fertige Modal**, zeigt darin aber einen Hinweis „Login ist in dieser
Vorschau noch nicht eingerichtet" statt kaputter Funktionalität - die
Seite bleibt also voll benutzbar, auch ohne die folgenden Schritte.

### Einmaliges Setup

> **Navigation**: Die Firebase-Konsole hat die linke Spalte umgestellt.
> Ältere Anleitungen (auch von Google selbst) sprechen noch von
> „Build → Authentication"; heute liegt **Authentication unter
> „Sicherheit"** und **Firestore unter „Datenbanken und Speicher"**.

1. Firebase-Projekt anlegen: <https://console.firebase.google.com/> →
   „Projekt hinzufügen". Der kostenlose **Spark-Tarif genügt** für Login
   und Firestore, keine Kreditkarte nötig. (Nur die optionale
   E-Mail-Benachrichtigung per Cloud Function braucht „Blaze", siehe
   unten.)
2. **Sicherheit → Authentication → Jetzt starten**, dann im Reiter
   „Sign-in method" bzw. „Anbieter" **Google** und **E-Mail/Passwort**
   aktivieren. Bei Google verlangt Firebase eine *Support-E-Mail* – die
   eigene Adresse genügt; sie erscheint im Google-Anmeldedialog.
   Zusätzlich über „Neuer Anbieter → Native Anbieter" den Anbieter
   **Anonym** aktivieren – den braucht das Melden von Datenfehlern
   (siehe „Fehler zu diesem Event melden" unten); ohne ihn bleibt der
   Rest des Logins unberührt, nur das Melde-Formular meldet einen
   Hinweis.
3. **Authentication → Einstellungen → Autorisierte Domains**:
   `antdon930.github.io` eintragen. **Dieser Schritt wird gern
   vergessen** – ohne ihn funktioniert der Login lokal, aber live auf
   GitHub Pages bricht er mit `auth/unauthorized-domain` ab.
4. **Datenbanken und Speicher → Firestore Database → Datenbank
   erstellen**. Der Assistent fragt drei Dinge:
   - *Version*: **Standardversion** (automatische Indexierung). Die
     Enterprise-Version ist für MongoDB-kompatible Workloads mit
     selbstverwalteter Indexierung – hier unnötig und teurer.
   - *Datenbank-ID und Speicherort*: ID **`(default)`** lassen (siehe
     Hinweis in `firestore.rules`: `auth.js` spricht immer die
     Standard-Datenbank an). Speicherort z. B. `europe-west3`
     (Frankfurt) – **nicht mehr änderbar**.
   - *Konfigurieren*: **Produktionsmodus**, nicht Testmodus – der wäre
     30 Tage lang weltweit lesbar UND beschreibbar.

   Danach unter **Regeln** den Inhalt von `firestore.rules` (in diesem
   Repo) einfügen und veröffentlichen. Nur für „Benachrichtige mich"
   nötig, nicht für den Login selbst – dieser Schritt lässt sich also
   nachholen.

   Wer die Firebase-CLI ohnehin installiert hat, spart sich das
   Kopieren: `firebase.json` verweist auf `firestore.rules`, also genügt

   ```bash
   firebase deploy --only firestore:rules
   ```

   Das geht auch im **Spark-Tarif** – nur das Deployen von *Functions*
   verlangt Blaze, Regeln nicht. Vorteil gegenüber der Konsole: Was live
   ist, entspricht dann garantiert der Datei im Repo.
5. **Projektübersicht → „App hinzufügen" → Web (`</>`)**, Namen vergeben,
   registrieren. Das dort angezeigte Config-Objekt in
   `firebase-config.js` einfügen (ersetzt die `REPLACE_ME`-Platzhalter).
   **Firebase Hosting dabei nicht einrichten** – die Seite läuft auf
   GitHub Pages.
6. Committen und pushen – der Login funktioniert danach auf allen drei
   Seiten (dasselbe `firebase-config.js`/`auth.js` wird überall geladen).

### Google-Login: Popup, Weiterleitung, In-App-Browser

Der Google-Login versucht zuerst ein **Popup**
(`signInWithPopup`) – das ist der angenehmere Weg, weil die Seite dabei
nicht verlassen und kein Filterzustand verworfen wird. Öffnet der
Browser gar kein Popup, schaltet `signInWithGoogle()` in `auth.js`
automatisch auf **Weiterleitung** um (`signInWithRedirect`) und zeigt
kurz „Weiterleitung zu Google …".

Umgeschaltet wird nur bei Fehlercodes, die bedeuten „das Popup ging
nicht auf": `auth/popup-blocked`,
`auth/operation-not-supported-in-this-environment`,
`auth/web-storage-unsupported`, `auth/internal-error`. **Nicht** bei
`auth/popup-closed-by-user` – wer das Fenster selbst zumacht, will sich
gerade nicht anmelden; eine Weiterleitung wäre übergriffig. Ein zweiter
Klick während ein Popup noch läuft (`auth/cancelled-popup-request`) wird
stillschweigend ignoriert.

Nach der Rückkehr wertet `handleRedirectResult()` das Ergebnis aus. Es
läuft beim Laden **jeder** Seite und ist ohne vorangegangene
Weiterleitung ein No-op. Dass überhaupt eine lief, merkt sich
`sessionStorage` unter `endurance-google-redirect`.

**Die Grenze des Fallbacks**: In eingebetteten Browsern (Instagram,
Facebook, LinkedIn) blockiert der Speicherschutz – auf iOS Safaris ITP –
den Datenaustausch mit der `*.firebaseapp.com`-Domain. Die Weiterleitung
kann dort also trotzdem scheitern, und zwar *stumm*: der Nutzer kommt
zurück und ist einfach nicht angemeldet. Genau diesen Fall fängt
`handleRedirectResult()` ab (Weiterleitung lief, aber kein `user`) und
sagt im Klartext, dass die Seite im normalen Browser geöffnet werden
muss. Lieber ein ehrlicher Hinweis als ein Button, der scheinbar nichts
tut.

Vollständig lösen ließe sich das nur, indem `authDomain` in
`firebase-config.js` auf eine eigene Domain zeigt, die per Reverse-Proxy
auf Firebase weiterleitet – das setzt eine eigene Domain samt Server
voraus und ist auf GitHub Pages nicht möglich.

### „Benachrichtige mich" (0 Treffer in der Liste)

Setzt jemand in `events.html` Filter, für die aktuell **kein** Event
existiert, erscheint statt der leeren Tabelle ein Hinweis mit einem
Button „Benachrichtigen, sobald verfügbar" (nicht angemeldet: „Anmelden,
um benachrichtigt zu werden", öffnet das Login-Modal). Ein Klick
speichert die aktuell aktiven Filter - **ohne den Datumsfilter** (das
gesuchte Event liegt ja per Annahme in der Zukunft und ist deshalb noch
nicht in `events.json`) - als Dokument in der Firestore-Collection
`filterSubscriptions` (siehe `auth.js: saveFilterSubscription()`).

Der Umkreis steht im Abo als `radiusKm` (Zahl in Kilometern) neben dem
`origin`. Ältere Abos tragen noch das Feld `radius` mit einer der vier
alten Stufen (`"0-5"` … `"50+"`); `eventMatchesFilters()` in
`functions/index.js` rechnet die weiterhin um - auf die Obergrenze der
Stufe, aus dem Ring wird also eine Kreisfläche. Das schließt höchstens
ein paar nähere Events zusätzlich ein und ist allemal besser, als ein
bestehendes Abo verstummen zu lassen.

Dass der Datumsfilter ignoriert wird, steht bewusst **nicht** im
Hinweistext (der Text ist auf „Kein Event entspricht deinen Filtern?
Lass dich per E-Mail benachrichtigen, sobald ein passendes Event
hinzugefügt wird." gekürzt) - technischer Hintergrund, der die
Aufforderung nur verwässert hätte.

Das Speichern des Abos funktioniert bereits mit den obigen 6 Schritten.
Damit bei einem passenden neuen Event auch tatsächlich eine E-Mail
rausgeht, sind zwei weitere, **optionale** Schritte nötig (siehe
`functions/index.js` für die vollständige Anleitung im Datei-Kopf):

1. Firebase-Projekt auf den **Blaze-Tarif** upgraden (nötig, damit Cloud
   Functions ausgehende HTTPS-Aufrufe von `update_events.py` entgegennehmen
   dürfen - im Rahmen dieses Projekts fallen dabei praktisch keine Kosten
   an) und die Function deployen:
   ```bash
   npm install -g firebase-tools
   firebase login
   cd functions && npm install && cd ..
   firebase functions:secrets:set NOTIFY_WEBHOOK_SECRET   # Wert frei wählen
   firebase deploy --only functions
   ```
   **`firebase init functions` ist nicht nötig** – `firebase.json` und
   `.firebaserc` liegen fertig im Repo (Projekt `endurance-5177a`). Der
   Assistent würde ohnehin anbieten, die vorhandene `functions/index.js`
   zu überschreiben.

   Der Secret-Schritt ist **Pflicht, nicht optional**: Ohne gesetztes
   `NOTIFY_WEBHOOK_SECRET` beantwortet die Function jeden Aufruf mit
   `503`. Das ist Absicht – früher stand in der Function
   `if (expectedSecret && …)`, die Prüfung entfiel also stillschweigend,
   wenn die Variable fehlte. Und genau das war der Normalfall: Bei
   Functions der 2. Generation ist `process.env` nach einem gewöhnlichen
   Deployment leer, der Wert muss im Secret Manager liegen. Ergebnis wäre
   eine Function gewesen, in die jeder mit Kenntnis der URL erfundene
   „neue Events" posten kann – echte Abonnenten bekommen eine E-Mail, und
   ihr Abo wird dabei auf `notified: true` verbrannt.

   Danach die ausgegebene Function-URL als GitHub-Actions-Secret
   `NOTIFY_WEBHOOK_URL` hinterlegen (Repo → Settings → Secrets and
   variables → Actions) und **denselben** Geheimniswert als
   `NOTIFY_WEBHOOK_SECRET`. Der Job `abo` in `pages.yml` ruft die URL
   seit dem 20.10.2026 nach dem ersten grünen Deploy jedes Datenlaufs
   auf (`scripts/abo_meldung.py senden`) und weist sich per Header
   `X-Notify-Secret` aus. Gemeldet wird, was seit der letzten Meldung
   sichtbar geworden ist – neue Zeilen des Datenlaufs UND über die
   Korrekturseite freigegebene; den Meldestand trägt `deploy.json` auf
   der Seite. Vorher rief `update_events.py` die URL noch im Datenlauf
   auf, also vor dem Deploy-Gate. Das Log des Jobs nennt die Antwort der
   Function (geprüfte Abos, verschickte Mails).
2. In der Firebase-Konsole unter **Extensions** die offizielle Extension
   **"Trigger Email from Firestore"** installieren und dort SMTP-
   Zugangsdaten (z. B. von SendGrid, Mailgun oder einem eigenen Postfach)
   hinterlegen - sie übernimmt den eigentlichen Versand für die
   `mail`-Dokumente, die `functions/index.js` anlegt.

**Wie die Mail aussieht** (seit dem 20.10.2026): `aboMail()` in
`functions/index.js` baut sie im Stil der Seite – Navy-Kopf mit der
Marke, eine Karte je Veranstaltung mit Datum samt Wochentag, Ort,
Sportart, allen Längen in der Schreibweise der Länge-Spalte, den Knöpfen
„Zum Event" (Liste mit der Suche nach dem Namen) und „Veranstalter-Seite",
darunter Abo beenden / verwalten / Impressum, dazu eine Textfassung.
Tabellen und Inline-Stile (Mail-Programme kennen kein Stylesheet),
keine Bilder, höchstens 30 Karten (Gmail kürzt lange Mails).
`test_abo_mail` rendert sie in node.

**Was die Function nicht tut**: Sie prüft ausschließlich die Events, die
`abo_meldung.py` ihr als *neu* meldet. Bestehende Abos werden also
**nicht** rückwirkend gegen die bereits vorhandenen Events geprüft – ein
gespeichertes Abo schlägt erst an, wenn nach dem Deployment ein passendes
Event dazukommt. Die Abos bleiben mit `notified: false` gültig und gehen
nicht verloren, aber wer heute ein Abo anlegt, dessen Event schon in
`events.json` steht, bekommt dafür keine Mail (er hätte es in der Liste
ja auch gefunden).

**Die Distanz-Kategorien sind doppelt gepflegt**: `DISTANCE_CATEGORIES`
steht sowohl in `events.html` als auch in `functions/index.js` und
**muss an beiden Stellen übereinstimmen**. Beim Ändern einer Kategorie
also immer beide anpassen.

Die Function ignorierte diesen Filter früher ganz, mit zwei Folgen, die
beide real auftraten:

- Ein Abo mit **nur** einer Kategorie („Marathon", ohne Von/Bis-Werte)
  traf auf **jedes** Event – es hätte eine E-Mail pro neuem Event gegeben
  (gegen den echten Datenstand geprüft: 1372 von 1372 Treffern statt der
  korrekten 155).
- Das erste echte Abo (Schwimmen 10+ km, zusätzlich 400–500 km) traf auf
  42 Events, obwohl die Webseite dafür 0 Treffer anzeigt. Ursache: Die
  Von/Bis-Prüfung überspringt Events **ohne** Distanzangabe, der
  Kategorie-Filter der Webseite verlangt dagegen eine bekannte Distanz –
  genau diese 42 Events ohne Distanz rutschten durch.

Beides ist behoben; die Function liefert jetzt dieselben Treffer wie die
Liste. Falls die Tabelle irgendwann wirklich geteilt statt kopiert werden
soll, wäre eine gemeinsame `distance-categories.js` der Weg – dafür
müsste `functions/` aber auf ES-Module oder einen Build-Schritt umgestellt
werden, was für eine Tabelle mit vier Sportarten unverhältnismäßig ist.

### „Fehler zu diesem Event melden" (Meldungen der Nutzer/innen)

Wer in `events.html` ein Event anklickt, findet im Detailbereich unter
dem Link zur Veranstalter-Website den Button **„Fehler zu diesem Event
melden"**. Er öffnet ein Formular mit einem Drop-down („Wo liegt der
Fehler?" – Länge, Datum, Ort/Land, Link, Sportart, Name, Doppelt,
Abgesagt, Sonstiges) und einem Freitextfeld (10–600 Zeichen).

**Warum überhaupt**: Die Liste hat über 4000 Einträge aus vier Quellen.
Ob bei einem einzelnen Lauf die Distanz stimmt, weiß realistisch nur,
wer ihn kennt – fast alle bisher gefundenen Datenfehler kamen aus
solchen Stichproben. Melden ist deshalb absichtlich niederschwellig:
**ohne Anmeldung**. Technisch meldet `auth.js` dafür bei Bedarf *anonym*
bei Firebase an (`signInAnonymously`), damit die Security Rules trotzdem
`request.auth != null` verlangen können – ein offener, völlig
unauthentifizierter Schreib-Endpunkt wäre eine Einladung zum Zuspammen.
Dafür muss in der Firebase-Konsole der Anbieter **„Anonym"** aktiv sein
(Authentication → Sign-in method → Neuer Anbieter → Native Anbieter →
Anonym). Ist er es nicht, sagt das Formular das im Klartext statt mit
einem Firebase-Fehlercode.

Gespeichert wird je Meldung ein Dokument in der Firestore-Collection
`errorReports`: Kategorie, Beschreibung, `uid`/`anonym` (und die E-Mail,
falls angemeldet), `status: "neu"` und ein **Schnappschuss des Events**
(Name, Datum, Standort, Land, Sportart, Distanz, Wettbewerb, Link). Der
Schnappschuss ist wichtig: die Daten ändern sich täglich, ohne ihn wäre
später nicht nachvollziehbar, worauf sich die Meldung bezog. Lesen kann
die Meldungen niemand über die Webseite (`firestore.rules`:
`allow read, update, delete: if false`) – nur das Admin-SDK.

#### Der Ablauf: gebündelt ansehen, einzeln bestätigen

Meldungen werden **nie automatisch** übernommen. Eine Meldung ist ein
Hinweis, kein Beweis – jemand kann sich irren, das Jahr verwechseln oder
Unsinn schreiben. Für alles andere gilt dieselbe Lektion wie bei den
Heuristiken weiter oben: erst prüfen, dann ändern.

```bash
# 1. Meldungen holen und pro Strecke bündeln
python3 scripts/review_reports.py fetch --credentials ~/serviceaccount.json
#    (ohne Zugangsdaten: Export aus der Konsole und
#     python3 scripts/review_reports.py fetch --from-json export.json)

# 2. ansehen - am häufigsten gemeldete Events zuerst
python3 scripts/review_reports.py show

# 3. nach Einzelprüfung (Websuche gegen die offizielle Ausschreibung)
#    einen Vorschlag anlegen - wirkt noch NICHT
python3 scripts/review_reports.py propose \
    --key "48. Hochgratlauf|2026-09-06|12.8" \
    --set laenge_km=12,4 \
    --grund "Ausschreibung 2026 nennt 12,4 km" \
    --quelle "https://www.tsv-oberstaufen.de/hochgratlauf" \
    --report-id <Meldungs-ID>

# 4. bestätigen (fragt jeden Vorschlag einzeln mit j/n ab)
python3 scripts/review_reports.py confirm
#    nicht-interaktiv: confirm --key 2026-09-16-01  bzw.  reject --key ...

# 5. Meldungen in Firestore abhaken, damit 'fetch' sie nicht wieder holt
python3 scripts/review_reports.py mark-done --credentials ~/serviceaccount.json
```

Erst Schritt 4 schreibt den Eintrag nach `scripts/manual_overrides.json`
(mit Begründung und Quelle im `_note`); wirksam wird er beim nächsten
`clean_events.py`-Lauf bzw. der nächtlichen Action. Dazwischen liegen die
Vorschläge in `scripts/pending_overrides.json` – die Datei ist im
Repository, der Zwischenstand also im PR sichtbar.

Drei Details, die in der Praxis zählen:

- **Gebündelt wird pro Strecke, nicht pro Veranstaltung.** Der
  Bündel-Schlüssel ist genau der distanzgenaue Override-Schlüssel
  `"<Name>|<Datum>|<km>"` (siehe `scraper_lib.override_keys()`). Sonst
  würde eine Meldung zur 10-km-Strecke am Ende die Marathonzeile
  derselben Veranstaltung korrigieren.
- **Der Schlüssel enthält die alte, falsche Distanz** – gewollt: der
  Override greift, *bevor* er die Distanz ersetzt, und muss das Event
  daher unter seinem gescrapten Wert finden.
- **Mehrfachmeldungen zuerst.** `show` sortiert nach Anzahl: drei
  unabhängige Meldungen zur selben Strecke sind ein deutlich stärkerer
  Hinweis als eine.

`scripts/reports_inbox.json` (die gebündelten Rohmeldungen) enthält
`uid` und ggf. E-Mail-Adressen und ist deshalb per `.gitignore` aus dem
Repository ausgenommen. In `manual_overrides.json` landet nur die
fachliche Begründung, nie die Person.

## Bedienung ohne Maus, und das Tippen auf dem Handy

Zwei Lücken, die beim Durchsehen der Seite aufgefallen sind und die
zusammengehören: Beide betreffen nicht das Aussehen, sondern ob man die
Liste überhaupt benutzen kann.

### Tippen auf eine Zeile zeigte nichts

Unter 900 px hat die Seite **eine** Spalte – der Detailbereich steht
also unter der Tabelle, und die ist 78vh hoch. Ein Tippen auf eine Zeile
füllte die Angaben rund einen Bildschirm weiter unten, ohne dass etwas
darauf hinwies: auf dem Handy wirkte es folgenlos.

`zeigeDetailbereich()` in `events.html` scrollt jetzt hin – aber nur,
wenn nötig:

- Es scrollt **nur, wenn der Bereich außerhalb des Bildes liegt**. Am
  Rechner steht er neben der Tabelle; dort darf sich nichts bewegen.
- Es scrollt **nicht beim Auf- und Zuklappen** einer zusammengefassten
  Veranstaltung: dann will man die Strecken sehen, die gerade an dieser
  Stelle erscheinen.
- Es scrollt **nicht bei der Pfeiltasten-Navigation** – sonst schöbe
  sich die Tabelle weg, in der man gerade navigiert.
- `prefers-reduced-motion` schaltet das sanfte Scrollen ab.

### Tastaturbedienung

Die Tabellenzeilen sind `<tr>` mit einem Listener am `<tbody>` (so
bleibt das Zeichnen schnell, siehe „Tempo der Seite") – von sich aus
sind sie damit weder fokussierbar noch auslösbar. Die Liste war ohne
Maus nicht zu bedienen.

Nachgerüstet ist das Muster, das Browser für lange Listen kennen
(**roving tabindex**): Jede Zeile trägt `tabindex="-1"`, aber nur
**eine** ist per Tab erreichbar (`setzeTabStop()`). 4.155 Tab-Stopps
wären eine Falle – man käme aus der Tabelle nicht mehr heraus. Innerhalb
der Tabelle bewegt man sich mit den Pfeiltasten, über **einen**
`keydown`-Listener am `<tbody>`:

| Taste | Wirkung |
|---|---|
| ↑ / ↓ | eine Zeile weiter; die Zeile wird dabei ausgewählt, die Angaben stehen sofort daneben |
| Home / End | erste / letzte Zeile |
| → / ← | zusammengefasste Veranstaltung auf- / zuklappen (nur bei mehreren Strecken) |
| Leertaste | klappt um (und blättert nicht die Seite weiter) |
| Enter | springt in die Angaben; von dort erreicht Tab die Links (Veranstalter, Kalender, Fehler melden) |

Am **Filter-Panel** (`filter-ui.js`, gilt für Liste *und* Karte):
Enter/Leertaste am Spaltenknopf öffnet es, Pfeil nach unten geht hinein,
**Escape** schließt es und gibt den Fokus an den Knopf zurück. Verlässt
der Fokus das Panel per Tab, schließt es sich – ein Panel, das man
verlassen hat, schwebte sonst weiter über der Seite. Wichtig dabei: ein
`focusout` **ohne** `relatedTarget` ist *kein* Verlassen (das Panel hat
sich nur selbst neu gezeichnet und das fokussierte Element ersetzt) und
darf nicht schließen. Die Knöpfe tragen `aria-haspopup="dialog"` und
`aria-expanded`.

**Dialoge** (Anmelden, „Fehler zu diesem Event melden") versprechen mit
`aria-modal="true"`, dass der Fokus darin bleibt – jetzt tut er das
auch: `dialogTasten(box, schliessen)` in `auth.js` fesselt Tab im Dialog
und schließt bei Escape, `openModal()`/`openReportModal()` merken sich,
woher der Fokus kam, und geben ihn beim Schließen zurück. Die Funktion
steht **einmal** in `auth.js` und wird von `events.html` mitbenutzt;
eingehängt wird sie dort erst beim ersten Öffnen, weil `auth.js` `defer`
trägt und beim Inline-Skript noch nicht existiert (dieselbe Reihenfolge
wie bei `EE_AUTH_QUEUE`).

Sichtbar ist der Fokus über `:focus-visible` (Zeile und Detailbereich
bekommen einen Rahmen in der Akzentfarbe) – `:focus-visible` statt
`:focus`, damit ein Mausklick, der die Zeile ebenfalls fokussiert,
keinen Rahmen hinterlässt.

Der Rauchtest prüft die ganze Kette: ein Tab-Stopp, Pfeiltaste bewegt
und wählt, End springt ans Ende, Enter landet im Detailbereich, Escape
schließt Panel und Dialog und gibt den Fokus zurück.

### Das Filter-Blatt auf dem Handy (13.10.2026)

Auf dem Handy und auf dem Tablet hochkant (bis 900 px) stehen die
Filterpillen nicht mehr in der Leiste, sondern in einem Blatt von unten:
In der Leiste bleiben das Suchfeld, ein Knopf „Filter" mit der Zahl
der gesetzten Filter, daneben „Sortieren" (seit dem 14.10.2026: öffnet
ein Blatt mit einer Zeile je Spalte, ein Tippen sortiert und schließt
es) und „E-Mail-Abo"; das Blatt trägt die
Pillen, „Karte" bzw. „Liste", „Filter löschen" und den Knopf „N Events
anzeigen". Auf der Karte steht in der Leiste „Filter – Standort –
E-Mail-Abo" und darunter die Legende als schmale Zeile (die vier
Sportfarben, ohne Trefferzahl) – über der Karte liegt auf dem Handy nur
noch der Zoom (seit dem 17.10.2026, vom Nutzer: „sehr unübersichtlich mit
dem Handy"; vorher lagen Legende und „Mein Standort" auf der Karte). Anlass
war eine Messung auf einem iPhone-Viewport: Die erste Veranstaltung lag
bei 601 px, also unter dem Bildrand; jetzt beginnt sie bei rund 326 px,
und die Karte füllt den Bildschirm bis zur Fußzeile. Am Rechner ist das
Blatt nur eine unsichtbare Hülle (`display: contents`) um dieselben
Pillen – kein zweites Markup. Die Spaltenköpfe der Tabelle sind auf dem
Handy ausgeblendet (die Sortierung steckt im Knopf), alle Tippflächen
sind mindestens 44 px hoch, und ein Web-Manifest macht aus „Zum Home-Bildschirm" eine
App mit Namen und Farbe. Einzelheiten in `CLAUDE.md` („Handy: das
Filter-Blatt").

## Nichts von fremden Servern (`vendor/`)

Leaflet, Leaflet.markercluster und die Firebase-SDKs liegen **im Repo**
(`vendor/`, 752 KB) statt auf unpkg bzw. gstatic.com. Zwei Gründe:

1. **Datenschutz.** Ein CDN-Abruf überträgt die IP-Adresse jedes
   Besuchers an Dritte – und zwar bei *jedem* Seitenaufruf, auch wenn
   sich niemand anmeldet und niemand die Karte öffnet. Was die Seite
   gar nicht an Dritte schickt, muss die Datenschutzerklärung auch
   nicht erklären.
2. **Verlässlichkeit.** Die Version im Ordner ist die Version, die
   ausgeliefert wird: kein fremder Ausfall, keine stille Änderung, und
   keine `integrity`-Prüfung nötig (gleiche Herkunft).

Es sind die unveränderten Originale – die SHA-256-Summen stimmen mit
den SRI-Werten überein, die vorher im HTML standen. Nachgeprüft mit
**blockiertem Netz** (jede Anfrage außer `127.0.0.1` abgewiesen): Alle
Seiten laden vollständig, Leaflet und die Bündelung arbeiten, Firebase
und der Anmelden-Knopf stehen, die Liste zeigt ihr Fenster – kein
Skriptfehler, kein 404.

**Die einzige fremde Anfrage bleiben die OpenStreetMap-Kacheln**, und
nur auf der Kartenseite: Eine Karte ohne Kartenbilder gibt es nicht.
Sie stehen deshalb in der Datenschutzerklärung. Strenger wäre, die
Kacheln erst nach einem Klick zu laden („Karte anzeigen") – das kostet
die Karte ihre Unmittelbarkeit und ist deshalb nicht gebaut.

`test_keine_fremden_dateien` hält den Zustand fest: kein `src` und kein
`<link href>` auf einen fremden Server in den fünf Seiten, kein
nachgeladenes fremdes Skript in `auth.js`/`filters.js`/`filter-ui.js`,
und jede `vendor/`-Datei, auf die verwiesen wird, liegt wirklich im
Repo. Ein `<a href>` auf `geonames.org` zählt bewusst **nicht** mit –
ein Link überträgt nichts, solange niemand klickt (genau daran ist die
Prüfung im ersten Versuch gescheitert).

**Aktualisieren**: neue Version in einen neuen Ordner
(`vendor/leaflet-1.9.4` → `…-1.9.5`) und die Verweise umhängen. Damit
ist der Pfad die Versionsangabe, und kein Browser-Cache kann einen
halben Stand mischen.

## Besucherstatistik: selbst gezählt, ohne Cookies (seit 13.10.2026)

Der Nutzer wollte sehen, wie viele Leute die Seite besuchen – „und alle
weiteren Daten tracken, die man so trackt". Ein fremder Zähldienst
(Google Analytics, Plausible, Umami) hätte dafür bei jedem Aufruf die
IP-Adresse jedes Besuchers an einen weiteren Server geschickt; Google
Analytics bräuchte dazu ein Einwilligungsbanner. Beides passt nicht zur
Linie der Seite (siehe „Nichts von fremden Servern"). Gebaut ist deshalb
eine **eigene Zählung auf dem Firebase-Projekt, das es ohnehin gibt** –
nach dem Verfahren von Plausible und Umami: keine Cookies, keine Kennung
über den Tag hinaus, die IP-Adresse wird nie gespeichert.

**Die Bausteine**

| Baustein | tut |
|---|---|
| `stats.js` (alle sechs Seiten, `defer`, mit `?v=`-Stempel) | schickt beim Laden EINEN Seitenaufruf (Seite, Referrer-Host, utm-Parameter, Zeitzone, Browsersprache, Seitensprache, Farbschema, Gerätetyp, Browser, Betriebssystem, Tab-Sitzung) und danach einzelne **Aktionen**: Event geöffnet, Klick zur Veranstalterseite, Kalender (ics/Google/Outlook), Teilen, Abo, Fehlermeldung, Event vorgeschlagen, Suchbegriff, gesetzter Filter, Standort gesetzt. `sendBeacon` mit `text/plain`, also ohne Vorab-Anfrage |
| `collect` (Cloud Function, `functions/index.js`) | prüft Herkunft (`Origin` gegen `STATS_ORIGINS`), verwirft Bots, prüft jedes Feld gegen eine geschlossene Liste mit Längen, hängt Tag und Stunde (Europe/Berlin) an und bildet die **Besucher-Kennung des Tages**: HMAC aus IP + Browser-String mit einem Schlüssel, der jeden Tag neu gewürfelt und dabei überschrieben wird (`stats_meta/salt`). Schreibt nach `hits` |
| `aggregateStats` (Cloud Function, stündlich zur Minute 7) | rechnet heute und gestern (und Lücken der letzten Woche) aus `hits` zu je EINEM Dokument `stats_daily/<Tag>` zusammen (`functions/stats_aggregate.js`) und löscht Rohtreffer, die älter als 35 Tage sind; seit dem 14.10.2026 schreibt sie dazu den **Stand der aktiven E-Mail-Abos** (`abos_aktiv`, `abos_rhythmus`, per Zählabfrage – nie die Adressen) in das Dokument des Tages |
| `admin.html` | das Dashboard: Zeitraum (7/30/90 Tage, **Monat mit ‹ ›**, Jahr, alles), sieben Kennzahlen mit Vergleich zum Zeitraum davor (seit 14.10.2026 auch die aktiven E-Mail-Abos), Verlauf (Besucher und Seitenaufrufe je Tag, mit Tabelle und CSV), **Monate** (zwölf Monate als Balken plus Tabelle = Mediadaten-Blatt), Tageszeit, **Wochentag**, **Zielgruppe** (Events und Veranstalter-Klicks je Sportart, Kreuztabelle Sportart je Region), **Bericht je Veranstaltung** (Geöffnet, Veranstalter-Klicks, Klickrate, Kalender, Geteilt, je Tag, als Text kopierbar), **Werbeplätze** (Einblendungen, Klicks, Klickrate je Platz), und Listen für Seiten, Einstiegs-/Ausstiegsseiten, Referrer, Kampagnen, Region, Sprachen, Geräte, Browser, Betriebssysteme, Farbschema, Aktionen, geöffnete Events, Veranstalter-Klicks, Kalender und Teilen je Event, Suchbegriffe, Filter. Nur mit Anmeldung UND Eintrag in `admins/<uid>` (Firestore-Regeln); nicht in der Navigation verlinkt |

**Begriffe**: Seitenaufrufe = Treffer; Besucher = verschiedene Kennungen
je Tag (über einen Zeitraum SUMMIERT, weil dieselbe Person am nächsten
Tag absichtlich nicht wiedererkennbar ist); Besuch = Folge von Aufrufen
einer Tab-Sitzung, eine Pause über 30 Minuten beginnt einen neuen;
Absprung = Besuch mit einem Aufruf; Besuchsdauer = letzter minus erster
Aufruf eines Besuchs mit mindestens zwei Aufrufen. Referrer und
Kampagnen zählen je Besuch (am ersten Aufruf). Die Region kommt aus der
Zeitzone des Browsers (Europe/Berlin = Deutschland, Vienna = Österreich,
Zurich = Schweiz, Rome = Italien – Südtirol lässt sich so nicht trennen),
nicht aus der IP-Adresse.

**Was nie gesendet wird**: die Koordinaten der Umkreissuche, Suchbegriffe
mit `@`, die volle Adresse der Seite (nur der Seitenname). Und gar nichts
auf `localhost`/`127.0.0.1` (Rauchtest, lokaler Server), bei
`navigator.webdriver`, bei Do Not Track oder Global Privacy Control, und
nachdem jemand in der Datenschutzerklärung „Statistik für dieses Gerät
abschalten" gedrückt hat (`localStorage` `endurance-stats` = `aus`).

**Die eigenen Besuche zählen nicht** (seit dem 25.11.2026): `admin.html`
sendet selbst nie, und wer sich dort als Admin anmeldet, schaltet die
Statistik für diesen Browser ab (derselbe Eintrag `endurance-stats`). Der
Knopf „Dieses Gerät zählt nicht mit“ im Dashboard schaltet um. Jeder
Browser zählt für sich – Safari, Chrome, die App auf dem Home-Bildschirm
und der Browser in der Instagram-App brauchen je eine Anmeldung im
Dashboard oder den Schalter in der Datenschutzerklärung.

**Inbetriebnahme** (einmalig, in der Google Cloud Shell wie beim
E-Mail-Versand):

```bash
git pull
firebase deploy --only functions,firestore:rules
```

Die CLI fragt beim ersten Deploy nach dem Parameter `STATS_ORIGINS` –
den Vorgabewert übernehmen (GitHub-Pages-Adresse plus
`endurance-events.de` mit und ohne `www`) – und schaltet die
Cloud-Scheduler-API frei. Danach `admin.html` öffnen, anmelden: Die
Seite zeigt die eigene `uid` und sagt, dass sie noch nicht freigeschaltet
ist. In der Firebase-Konsole (Firestore) die Sammlung `admins` anlegen
und darin ein Dokument mit genau dieser `uid` als Dokument-ID (Inhalt
beliebig, z. B. ein Feld `name`). Seite neu laden. Die erste Auswertung
erscheint zur nächsten vollen Stunde plus sieben Minuten.

**Kosten**: Bei rund 1.000 Treffern am Tag bleibt alles im kostenlosen
Rahmen von Firestore und Cloud Functions (ein Treffer = ein Schreibvorgang,
die stündliche Auswertung liest die Treffer von heute und gestern);
darüber sind es Cent-Beträge je Monat. Cloud Scheduler erlaubt drei
Zeitpläne kostenlos, das ist der erste.

**Grenzen, ehrlich**: Eine Stunde Verzug (die Auswertung läuft stündlich).
Kein Verlauf einzelner Personen – das ist Absicht und der Grund, warum
kein Banner nötig ist (Rechtsgrundlage berechtigtes Interesse, Art. 6
Abs. 1 lit. f DSGVO; keine Rechtsberatung). Die Datenschutzerklärung hat
seit dem 13.10.2026 den Abschnitt „Besucherstatistik" (DE und EN) samt
Schalter; wer an der Zählung etwas ändert (neues Feld, neue Aktion),
zieht ihn nach. `test_statistik` in `scripts/test_scraper_lib.py` hält
die Kopien zusammen (Ereignisliste in `stats.js` und `functions/index.js`,
Seitenliste, Abschalt-Eintrag, Regeln) und rechnet die Aggregation an
einem Beispiel mit node nach; der Rauchtest prüft, dass `admin.html`
ohne Anmeldung verschlossen bleibt, `stats.js` lokal schweigt und der
Schalter schaltet.

**Kennzahlen für Werbekunden (14.10.2026)**. Der Nutzer hat gefragt,
welche Zahlen er braucht, falls er einmal Werbung verkauft („Was
interessiert die Leute, damit ich denen sagen kann, dass es eine gute
Webseite ist?"). Mediadaten im deutschsprachigen Raum nennen Visits und
Seitenaufrufe je Monat, Verweildauer, Zielgruppe (Region, Gerät,
Interessen), das eigene Publikum (Abonnenten) und Wachstum – und sobald
Werbung läuft, Einblendungen und Klickrate je Platz. Sechs Punkte sind
gebaut, **ohne Änderung an der Datenschutzerklärung** (so vom Nutzer
entschieden), also ohne neue Datenerhebung über Personen:

| Punkt | Wo | Was dahintersteckt |
|---|---|---|
| Zielgruppe nach Sportart | `stats_aggregate.js` → Listen `sport_events`, `sport_veranstalter`, `sport_region`; Karten „Zielgruppe" in `admin.html` | Die Sportart (`sp`) wurde bei „Event geöffnet" und Veranstalter-Klick schon immer mitgeschickt, nur nicht ausgewertet. Die Region je Sitzung kommt vom ersten Seitenaufruf derselben Tab-Sitzung (Aktionen tragen selbst keine) – ohne Seitenaufruf „Unbekannt" |
| Kalendermonate | `admin.html`: Zeitraum „Monat" mit ‹ ›, Karte „Monate" | Vergleich ist der Vormonat über GLEICH VIELE Tage (der 14. Oktober gegen 1.–14. September). Die Monatstabelle zeigt Besucher, Besuche, Seitenaufrufe, Seiten je Besuch, Dauer und Abo-Stand zum Monatsende – das ist das Mediadaten-Blatt. Die letzten zwölf Monate werden beim Öffnen in EINER Abfrage geladen (~365 Dokumente), alles Weitere kommt aus dem Cache |
| Aktive E-Mail-Abos | `aggregateStats` → `abos_aktiv`/`abos_rhythmus` im Tagesdokument; Kachel und Monatstabelle | Zählabfragen (`count()`), nie die Adressen; „alle minus abgemeldete", weil die ältesten Abos das Feld `aktiv` nicht tragen. Function deployt am 14.10.2026 (`firebase deploy --only functions`); fehlt das Feld im jüngsten Tagesdokument, zeigt die Kachel „–" und sagt es |
| Wochentag | `admin.html`, Karte „Wochentag" | Ø Seitenaufrufe je Wochentag aus den Tagesdokumenten, Montag zuerst; keine neue Zählung |
| Werbeplätze | `stats.js` `EnduranceStats.anzeige(element, platz)`, Ereignisse `anzeige_sicht`/`anzeige_klick`, Karte „Werbeplätze" | Einblendung = Element zur Hälfte eine Sekunde im Bild (IAB-Maß für „viewable"), einmal je Seitenaufruf; jeder Klick darauf. **Noch ruft es keine Seite** – vor dem ersten Werbeplatz den Abschnitt „Besucherstatistik" in `datenschutz.html` ergänzen (er zählt die Aktionen auf) |
| Bericht je Veranstaltung | `admin.html`, Karte „Bericht je Veranstaltung"; Kalender und Teilen schicken seit dem Tag auch `ev`/`sp` (`event-detail.js`, `STATS_PROPS`) → Listen `events_kalender`, `events_teilen` | Geöffnet, Veranstalter-Klicks, Klickrate, Kalender, Geteilt für EIN Event über den Zeitraum, mit Tagen und „Bericht kopieren". Gerechnet aus den Tageslisten, die je Tag die 500 meistgenannten Events führen – ein winziges Event an einem riesigen Tag kann fehlen |

Nicht gebaut, weil es eine Datenschutz-Entscheidung wäre: Unique Users
je Monat (der Tagesschlüssel verhindert es absichtlich; Visits und
Seitenaufrufe sind ohnehin die IVW-Währung) und wiederkehrende Besucher.
Der Rauchtest prüft das Dashboard seitdem mit einer **Firebase-Attrappe**
(`pruefe_statistik_dashboard`: die SDKs werden durch ein Skript ersetzt,
das erfundene Tagesdokumente liefert und die Anmeldung durchwinkt) –
alle Karten, Monatswechsel, Bericht-Wechsel, DE/EN.

## Was ansteht: der Kalender im Dashboard (seit 12.11.2026)

Vom Nutzer gewünscht: „Ich brauch auf der admin Seite bitte eine Übersicht
was alles ansteht. Also ich brauch die Woche (nächsten 7 Tage inkl. Heute)
in Kalenderformat und dann was alles ansteht. Wann suchst du nach welchen
Daten, wann wird ein Blog veröffentlicht, welcher Blog wird veröffentlicht,
Wann suchst du nach weiteren Events,…“

Ganz oben in `admin.html` steht der Bereich **„Was ansteht“**: zwei
Spalten, heute und morgen (auf dem Handy ein Tag je Zeile; bis zum
22.11.2026 waren es sieben Tage, vom Nutzer: „Der ist am Anfang so groß und
unübersichtlich“, Konstante `PLAN_TAGE`), je Termin Uhrzeit, Titel
und wer ihn erledigt (automatisch, geplante Aufgabe, mit Claude in deiner
Sitzung, du); Antippen zeigt die Einzelheiten. Die Listen „Laufend“ und
„Danach“ darunter sind seit dem 22.11.2026 weg (vom Nutzer: „Das laufend
und danach kann man wegmachen“); die Legende nennt nur die Arten von heute
und morgen.

Die Daten kommen aus `wochenplan.json`, gebaut von `scripts/wochenplan.py`
im Pages-Workflow (nach dem Instagram-Plan, nie committet, 60 Tage weit):

| Termin | Woher |
|---|---|
| Datenlauf (montags), Club-Profile auf Instagram | `cron` in `update-events.yml` und `instagram.yml`, UTC → deutsche Zeit |
| Blog (Mo + Do 01:23) mit Thema | die nächsten offenen Zeilen in `scripts/blog_themen.md` der Reihe nach; erschienene Beiträge aus `blog.json` mit Link |
| Instagram | `marketing/instagram/plan.json` (Format und erster Satz der Caption) |
| Clubs-Abgleich (Mo + Do 08:56), Monatssuche (1. des Monats 10:41), Erinnerungen | geplante Aufgaben auf claude.ai – stehen nicht im Repo, deshalb als `GEPLANTE_AUFGABEN` im Skript; bei jeder Änderung einer Aufgabe nachziehen |
| Wochen-Check, Quartals-Check, Saisonstart, Firebase-Konsole, Monatsauswertung | die Rhythmen aus CLAUDE.md („Die längeren Rhythmen“) |

**Die große Monatssuche** (geplante Aufgabe seit dem 12.11.2026, vom Nutzer:
„Wir haben ja mal gesagt das wir nach neuen scraper Seiten alle 3 Monate
schauen, das würde ich aber gerne jeden Monat machen. Das wir eine große
Suche nach neuen Clubs und neuen Events die wir noch gar nicht auf dem
Schirm haben jeden Monatsanfang machen.“): am 1. jedes Monats neue Quellen
je Sportart und Region (Rechtslage live geprüft, ein Scraper nur mit Ja des
Nutzers), gesperrte Quellen erneut ansehen, neue Clubs, fehlende Events
(einzeln an der Veranstalterseite geprüft), dazu die Monatsroutine
(raceresult-Kontaktseiten, Seitenabgleich). Bericht als
`scripts/monatssuche/<JJJJ-MM>.md`.

## Instagram: der Account „AusdauerMaschine" (seit 14.10.2026)

Vom Nutzer gewünscht: ein Instagram-Account, der „so automatisiert wie
möglich" Reels postet, mit `endurance-events.de` in der Profilbeschreibung,
und im Dashboard sichtbar, wie viele Besucher über Instagram kommen.

### Warum keine Fernsehausschnitte

Die erste Idee waren geclippte „bekannte Sportmomente". Gebaut ist das
**nicht** mit TV- oder Streamingbildern (Olympia, Ironman, Tour de France,
Marathon-Majors): Diese Bilder gehören den Sendern und Veranstaltern,
Instagram erkennt sie automatisch (Rights Manager), sperrt die Reels und
löscht Accounts nach wiederholten Verstößen – und in Deutschland kommt die
Abmahnung an die Anschrift aus dem Impressum. Stattdessen:

- **Die Momente erzählen die FAKTEN** (`marketing/instagram/momente.json`,
  27 Einträge mit Wikipedia-Quelle) über lizenzfreiem Hintergrund – Fakten
  sind frei, Bilder nicht. Am Jahrestag („Heute vor 7 Jahren …") kommt
  der passende Moment von selbst.
- **Clips** gibt es trotzdem, aus `marketing/instagram/clips.json` – nur mit
  Lizenz: eigene Aufnahmen, Veranstaltervideos mit Genehmigung, Wikimedia
  Commons (CC0/CC BY/CC BY-SA), Pexels, Pixabay. Das Skript verweigert
  alles andere. **Der beste Weg zu guten Clips sind die Veranstalter**:
  Viele geben ihr Material gern für Werbung frei, die ihre Veranstaltung
  zeigt – eine Mail mit „Dürfen wir 15 Sekunden aus eurem Video zeigen,
  mit Nennung und Link?" genügt; die Antwort als `lizenz`
  („Genehmigung Veranstalter 20.10.2026") eintragen.
- **Die Hauptformate kommen aus den eigenen Daten** – die Termine, die es
  nur bei uns gesammelt gibt. Sie bringen die Besucher.

### Der Wochenplan (`scripts/insta_inhalte.py`) – seit 16.10.2026

Vom Nutzer verlangt: „Die Leute wollen keine langweiligen Zusammenfassungen
sehen." Jedes Reel beginnt deshalb in der **ersten Sekunde** mit einer
großen Zahl oder einem Satz (Folie `hook`/`satz`, sofort sichtbar), zeigt
die Rennen **einzeln und groß** (Folie `event`, im Takt) und endet mit
einer Aufforderung, die Instagram belohnt: teilen, speichern, kommentieren.

| Tag | Format | Inhalt | will erreichen |
|---|---|---|---|
| Mo | `krass` | „130 KM. ZU FUSS." – das längste Lauf-/Rad-/Zeit-/Triathlon-/Schwimmrennen der nächsten zwei Monate (Kategorie wechselt wöchentlich) | Staunen, Kommentare |
| Di | `naehe` | „15 Rennen rund um Bern in den nächsten 4 Wochen" – vier einzeln, „Schick das deinem Laufpartner" | Teilen |
| Mi | `wuerdest` | „Würdest du das laufen? 6,7 KM. Jede Stunde. Bis nur noch einer läuft." – Backyard, 24 h, Ultra, Hindernis, Freiwasser, Treppe, Nacht (wöchentlich wechselnd) | Kommentare (ja/nein) |
| Do | `humor` | Läuferhumor aus `marketing/instagram/humor.json`: Erwartung gegen Wirklichkeit (mit lizenzierten Clips: `clip`) | Teilen, Markieren |
| Fr | `wochenende` | „Was machst du am Wochenende? 120 Rennen" + drei Tipps | Kommentare |
| Sa | `saison` | „Speicher dir das: 5 Marathons im Februar" – 3–5 Monate voraus, Kategorie wechselt | Speichern |
| So | `moment` | ein großer Moment (Fakten mit Quelle) | Staunen |

Die alten Formate (`wochenvorschau`, `spotlight`, `region`) bleiben über
`--format` erreichbar. Ein Jahrestag ersetzt Di, Mi, Do und So.
Vorläufige Termine und Kinderläufe kommen in den neuen Formaten nie vor
(„Weniger anzeigen ist eine Datenqualitäts-Entscheidung").

**Stories** (`stories_fuer`, je Tag bis zu zwei, als Bild): das Rennen der
nächsten drei Tage („Morgen: Rennen des Tages") und ein **Countdown** zu
einem großen Rennen in genau 100/60/30/14/7 Tagen – sonst ein Hinweis auf
das neue Reel. Sie gehen im Abendlauf nach dem Reel raus, mit derselben
Freigabe (die Kennung des Tages umfasst sie). **Link-Sticker, Umfragen
und Musik gibt es über die Schnittstelle nicht** – die bleiben Handarbeit
in der App. Reels anderer Sportler in die eigene Story teilen geht nur
von Hand über den Papierflieger („Zu deiner Story hinzufügen"), das
erlaubt Instagram; Herunterladen und neu Hochladen nicht.

**Veranstalter erwähnen** (`scripts/insta_veranstalter.py`): Für jedes
gezeigte Rennen liest der Lauf die Veranstalterseite (nie ein Portal,
robots.txt, 2 s Pause je Host) und sucht Links auf `instagram.com/<name>`.
Ein Name gilt, mehrere nur, wenn genau einer ein Wort des Rennens oder
der Domain trägt. Die Caption bekommt „📣 Veranstalter: @name" – der
Veranstalter wird benachrichtigt und teilt das Reel oft in seiner Story.
Ergebnisse 30 Tage im Cache (`marketing/instagram/.cache/`). Die
Erwähnung kommt nach der Kennung in die Caption, das Dashboard zeigt sie
nicht. Von Hand prüfen: `python3 scripts/insta_veranstalter.py <url>`.

Ansehen ohne Video: `python3 scripts/insta_inhalte.py --tage 7`.

### Logo-Reels: der Monat und der Anmeldestart (seit 27.10.2026)

Zwei Tage im Monat zeigen statt des Wochenplans die großen Events mit
ihren Logos – vom Nutzer gewünscht: „ein schnelles Video von vielen Event
Logos … XX Events im November 2026 … Check it out! Link in Bio" und „welche
Events diesen Monat mit der Registrierung anfangen".

| Tag | Format | Inhalt |
|---|---|---|
| letzter Freitag | `monat` | „375 EVENTS IM NOVEMBER 2026", dann die bis zu 20 größten Events des nächsten Monats als Logo, ein Logo je Schlag, am Ende „Check it out!"; abwechselnd Farbe und Schwarzweiß |
| 1. des Monats | `anmeldung` | „6 TOP-RENNEN ÖFFNEN IM NOVEMBER DIE ANMELDUNG", je Event Logo, „Anmeldung ab 2. Nov" und Renntermin |

Die Events kommen aus `marketing/instagram/grosse_events.json` – eine
recherchierte Liste mit Starterzahl und Anmeldestart, je mit Quelle
(„die 10–20 größten Events im Monat", keine feste Schwelle). Der
Anmeldestart gilt für eine Ausgabe und muss jährlich nachgetragen werden.

**Logos** liegen geprüft in `marketing/instagram/logos/` (Quelle je Logo in
`logos.json`). Der tägliche Lauf holt keine Logos aus dem Netz – die
automatische Suche erwischte bei jedem vierten Event ein Sponsorlogo. Neue
Logos:

```bash
python3 scripts/insta_logos.py sammeln --uebersicht bogen.png   # Kandidaten + Kontaktbogen
python3 scripts/insta_logos.py uebernehmen <slug>               # angesehenes Logo übernehmen
python3 scripts/insta_logos.py uebernehmen <slug> --url <Bild>  # anderes Bild
python3 scripts/insta_logos.py bogen geprueft.png               # alle geprüften, Lücken rot
```

**Die größten einer Kategorie** (`top`, jeder zweite Samstag statt
„Speicher dir das"): die 3, 5, 7 oder 10 größten Marathon-, Halbmarathon-,
Ultra-, Trail-Events, Radmarathons oder Triathlons der nächsten 12 Monate –
nach Datum, ohne Rangfolge, gezählt nach allen Teilnehmenden der
Veranstaltung. Kategorie, Anzahl und Design wechseln jedes Mal; vier
Designs: Karte (Logos oben, Karte mit Punkten unten), einzeln (großes
Datum, Logo, kleine Karte), Raster (Kacheln füllen sich) und Zeitleiste
(Monatsachse, Logos am Termin). Die Karte zeichnet das Skript selbst aus
`laender.json`.

Fehlt ein Logo, zeigt die Folie den Namen groß auf einer Karte. Will ein
Veranstalter sein Logo nicht im Reel, die Datei löschen.

### Startwoche ab dem 02.11.2026, Rennjahr und Duell (27.10.2026)

Vor Montag, dem 2. November 2026, wird nichts gepostet
(`insta_freigabe.POST_START`). Die erste Woche steht fest in
`marketing/instagram/sonderplan.json`: Rennjahr (das größte Event jedes
Monats), Anmeldestart im November, die längsten Rennen, die fünf größten
Marathon-Events (Karte), Wochenende, die sieben größten Triathlons
(Raster), Duell Berlin-Marathon gegen Vienna City Marathon. Die Vorschauen
legt ein Handlauf von `instagram.yml` mit Datum 2026-11-02 ab; der Nutzer
sieht sie im Dashboard an und gibt sie frei. Neu sind die Formate `jahr`
und `duell` und ein überarbeiteter Look (Farblook, Tiefenschärfe, Korn,
Schatten, gestaffelte Animation, Wisch-Übergänge mit Whoosh) – Einzelheiten
in CLAUDE.md, „Instagram".

### Das Video (`scripts/insta_video.py`, `scripts/insta_musik.py`)

1080 × 1920, 30 Bilder/s, H.264/AAC, `faststart`, 10–16 s. Hintergrund:
ein Hochformat-Video von **Pexels** (wenn `PEXELS_API_KEY` gesetzt ist –
kostenloser Schlüssel auf pexels.com/api, als GitHub-Secret hinterlegen;
Lizenz erlaubt kommerzielle Nutzung) – **ohne Schlüssel nur ein
langsamer Zoom über ein Foto, also kaum Bewegung**. Die Fotos kommen seit
dem 17.10.2026 aus einem Pool (`marketing/instagram/hintergruende/`, 14
Commons-Fotos plus die der Startseite, Quellen und Lizenzen in
`hintergruende.json`): je Sportart vier bis fünf, Tag für Tag reihum, nie
zweimal hintereinander, Ausschnitt/Spiegelung/Zoom wechseln mit dem Tag. Bei
jedem Schnitt zoomt der Hintergrund kurz an („Punch"). Darauf
Navy-Verlauf, Marke, Folien in Barlow, Fortschrittsbalken in
Signal-Orange; Text nur in der sicheren Zone, die die Instagram-App nicht
überdeckt. Bei Clips sucht `highlight()` das spannendste Fenster.

**Ton**: ein **eigener Beat** (`insta_musik.py`, selbst erzeugt – keine
Lizenzfrage) in sechs Stilen, die mit dem Tag wechseln: Elektro-Pop, Trap,
Lo-Fi, Synthwave, Dembow und Drum & Bass (84–174 BPM), je mit eigenem
Rhythmus, eigenen Instrumenten und einer eigenen kleinen Melodie; Tonart und
Akkordfolge je Tag verschieden. Auch das Geräusch an den Schnitten, der
Schlussklang, der Bild-Übergang und die Art, wie Folien hereinkommen,
wechseln täglich – zwei Tage hintereinander sehen und klingen nie gleich.
Die Folien wechseln genau auf den Schlägen. Ein lizenziertes Stück in `marketing/instagram/musik/`
(`musik.json`: `{"stuecke": [{"datei": "x.mp3", "lizenz": "…"}]}`) geht
vor. **Die Musik aus der Instagram-Bibliothek kann die API nicht
anhängen**; wer sie will, postet das Artefakt von Hand.

**Auswertung**: Jeder Lauf mit Google-Zugang schreibt in die
Zusammenfassung (Actions → Lauf) die letzten 30 Beiträge mit Likes und
Kommentaren, dazu Aufrufe, Reichweite, Gespeichert und Geteilt, und den
Schnitt je Format (Format aus dem Wochenplan des Tages). Für die vier
letzten braucht der Schlüssel `instagram_business_manage_insights`: in der
Meta-App unter „Berechtigungen und Features" hinzufügen, dann in der Cloud
Shell `bash scripts/instagram_google_einrichten.sh --anmelden`.

```bash
python3 scripts/insta_lauf.py --vorschau            # nur PNGs der Folien
python3 scripts/insta_lauf.py --datum 2026-10-16    # Video nach marketing/instagram/ausgabe/
```

### Täglich automatisch (`.github/workflows/instagram.yml`)

Zwei Läufe am Tag, beide legen das Reel als Artefakt ab (14 Tage):

| Uhrzeit (deutsche Zeit) | Lauf | tut |
|---|---|---|
| 08:47 (Sommer) / 07:47 (Winter) | Vorschau | rendert nur – das Video liegt zum Ansehen in Actions → Lauf → „Artifacts" |
| 17:47 (Sommer) / 16:47 (Winter) | Posten | rendert und veröffentlicht, wenn der Tag **freigegeben** ist (nächster Abschnitt) oder die Variable `INSTAGRAM_AUTOPOST` = `ja` steht; „gesperrt" sperrt immer |

Von Hand: Actions → „Instagram-Reel" → Run workflow (Datum, Format, Haken
„posten" – der postet sofort, ohne Freigabeprüfung). Beide Läufe holen sich
vorher den Google-Zugang (Workload Identity, keine Schlüsseldatei) und
pflegen damit den Instagram-Schlüssel – siehe „Einrichtung". Musik aus der
Instagram-Bibliothek kann die API nicht anhängen; wer sie will, lädt das
Artefakt von Hand in der App hoch.

### Freigabe mit einem Klick (seit 14.10.2026)

Vom Nutzer gewünscht: „die ersten Videos alle gerne vorher mit einem Klick
einfach freigeben". Gebaut als Karte **„Instagram-Freigabe"** im Dashboard
(`admin.html`, direkt unter der Instagram-Statistik; seit dem 16.10.2026
zugeklappt mit einer Zeile Zahlen, und je Tag ein Knopf **„View“**, der das
Reel im Dashboard abspielt – der Morgenlauf legt die Reels der nächsten
sieben Tage als `vorschau/<Datum>-<Kennung>.mp4` im Video-Speicher ab):

1. **Der Plan**: Beim Deploy der Seite schreibt `pages.yml`
   `marketing/instagram/plan.json` – die Beiträge der nächsten 14 Tage
   (`scripts/insta_inhalte.py --plan 14`), je Tag Datum, Format, Folien,
   Caption und eine **Kennung des Inhalts** (`insta_inhalte.beitrag_hash`,
   SHA-256 über Format, Folien und Caption, 16 Stellen). Nie committet, wie
   `events.web.json`.
2. **Die Karte** zeigt je Tag die erste Folie, das Format, die Caption
   (aufklappbar) und den Status: *offen*, *freigegeben*, *gesperrt* oder
   *Inhalt geändert – bitte erneut freigeben*. Drei Knöpfe: **Freigeben**,
   **Sperren**, **Zurücknehmen**. Ein Klick schreibt
   `insta_freigaben/<Datum>` in Firestore (`status`, `hash`, `format`,
   `geaendert`) – lesen dürfen alle (nichts Persönliches), schreiben und
   löschen nur Admins (`firestore.rules`). Der Link „Videos ansehen" führt
   zu den Läufen in GitHub Actions, wo das Reel des Vorschau-Laufs liegt.
3. **Der Abendlauf** ruft `insta_lauf.py --posten --freigabe`:
   `scripts/insta_freigabe.py` liest das Dokument per REST (ohne
   Anmeldung, wie den Wartungsschalter) und entscheidet – freigegeben UND
   Kennung passt → posten; gesperrt → nie; `INSTAGRAM_AUTOPOST=ja` → posten,
   außer gesperrt; sonst nur rendern. Der Grund steht im Log und in der
   Zusammenfassung des Laufs (`beitrag.json`: `freigabe`).

**Warum die Kennung**: Zwischen Freigabe und Abend kann ein Datenlauf neue
Events bringen oder ein Moment korrigiert werden. Dann weicht der Inhalt
von dem ab, den der Nutzer gesehen hat – die Freigabe verfällt von selbst,
die Karte zeigt es und bittet um einen neuen Klick. Nichts geht raus, was
niemand gesehen hat.

**Was der Nutzer einmalig tun musste**: die Regeln deployen (`cd
Enduranceevents && git pull && firebase deploy --only firestore:rules`) –
**erledigt am 15.10.2026**. Vorher antwortete die Karte mit „Missing or
insufficient permissions" und der Abendlauf mit „Firestore antwortet 403 –
ohne Autopost wird nur gerendert".
`instagram.yml` steht seit dem 14.10.2026 abends mit beiden Zeitplänen und
der Freigabeprüfung auf `main` (Commit `e3251fc1`, vom Nutzer freigegeben)
– ändert sich die Datei, muss sie wieder mit, wie bei `update-events.yml`.

Der Rauchtest spielt die Karte mit der Firebase-Attrappe durch (Zeilen aus
`plan.json`, Freigeben, Sperren, Zurücknehmen); `test_insta_freigabe` hält
Kennung, Plan, Entscheidungstabelle, Regeln, Workflow und Dashboard-Texte
fest.

### Einrichtung (einmalig, nur der Nutzer)

**Anmeldung über Instagram, ohne Facebook-Seite** (vom Nutzer am 16.10.2026
gewählt: „Ich würde meinen privaten Facebook Account und die Webseite gerne
trennen. Da soll nichts zusammenhängen."). Keine Facebook-Seite, kein
Business-Portfolio, keine gemeinsame Kontenübersicht: Das Instagram-Konto
erlaubt nur unserer App das Posten, wie bei jedem Planungs-Tool. Ganz ohne
Facebook geht es nicht – den Entwicklerbereich von Meta betritt man nur mit
einem Facebook-Konto. **Dafür gibt es seit dem 16.10.2026 ein eigenes
Facebook-Profil auf `info@endurance-events.de`** (vom Nutzer: „Ich mache
jetzt ein eigenes Facebook Profil dafür!") – das private Profil kommt
nirgends vor. Das Projektprofil ist nur der Schlüssel zum Entwicklerbereich:
Es wird nicht mit Instagram verknüpft, es braucht keine Seite, und die App
sieht niemand. Meta erlaubt eigentlich EIN persönliches Profil je Person;
mit echtem Namen und ohne Auffälligkeiten ist das Risiko klein, aber nicht
null – wird das Profil gesperrt, braucht die App ein neues Entwicklerkonto
und einen neuen Schlüssel (Schritte 3–6), sonst nichts.

Zwei Dinge, die der Weg zusätzlich braucht, liegen im Google-Projekt hinter
Firebase (`endurance-5177a`), erreicht ohne Schlüsseldatei über Workload
Identity: der **Speicher** `gs://endurance-5177a-instagram`, aus dem
Instagram das Video abholt (Meta lädt bei diesem Weg selbst, die Bytes
direkt hochladen geht nur mit Facebook Login), und der **Tresor**
`instagram-token` (Secret Manager) für den Instagram-Schlüssel. Der
Schlüssel gilt 60 Tage; **jeder Lauf erneuert ihn, sobald er sieben Tage
alt ist** (`insta_posten.pflege_schluessel`), legt die neue Fassung in den
Tresor und vernichtet die alte. Damit läuft er nie ab, solange der Workflow
läuft – GitHub hält Zeitpläne in öffentlichen Repositories nach 60 Tagen
ohne Aktivität an, der wöchentliche Datenlauf committet aber jede Woche.
Kosten: keine (Speicher in `us-central1` und höchstens eine Fassung im
Tresor liegen im kostenlosen Kontingent von Google Cloud, das Video bleibt
nur Minuten liegen).

1. **Instagram-Account** `ausdauermaschine` anlegen → Einstellungen →
   Kontotyp → **professionelles Konto** (Creator oder Unternehmen).
   **Den Dialog „Facebook-Seite verknüpfen" überspringen** – über ihn
   hinge die Seite am privaten Facebook-Konto, und Instagram schlägt vor,
   beide in dieselbe Kontenübersicht zu legen.
2. **Profil**: Name „AusdauerMaschine", Kategorie Sport, Bio z. B.
   „Alle Läufe, Radrennen, Triathlons & Schwimm-Events in DE · AT · CH ·
   Südtirol 🏃🚴🏊 – jeden Tag neu". **Link**:
   `https://endurance-events.de/?utm_source=instagram&utm_medium=bio` –
   genau so, nur dann zählt das Dashboard den Besuch sicher als
   Instagram. Als zweiten Link das Impressum
   (`https://endurance-events.de/impressum.html`): Auch ein Profil braucht
   eine leicht erreichbare Anbieterkennzeichnung. Story-Links mit
   `utm_medium=story` und `utm_campaign=<name>` – das Dashboard zeigt beides.
3. **developers.facebook.com** → mit dem **Projektprofil**
   (`info@endurance-events.de`) anmelden – in einem privaten Fenster des
   Browsers, nicht über die Facebook-App: Ist dort das private Profil
   angemeldet, bietet Meta „Weiter als …" mit dem falschen Konto an. Dann
   „Loslegen" bzw. als Entwickler registrieren (E-Mail, Telefonnummer).
   Meldet Meta „Du kannst dich von diesem Gerät gerade nicht registrieren"
   (bei ganz neuen Profilen häufig), einen Tag warten und es mit demselben
   Gerät im selben WLAN erneut versuchen.
4. **App erstellen** → Name z. B. „AusdauerMaschine Reels" →
   Anwendungsfall **„Nachrichten und Inhalte auf Instagram verwalten"**
   (*Manage messaging & content on Instagram*) → bei der Frage nach dem
   Business-Portfolio **„Ich möchte noch kein Business-Portfolio
   verknüpfen"** → erstellen. Die App bleibt im Entwicklungsmodus: Für das
   eigene Konto reicht der Standardzugriff, eine App-Prüfung durch Meta ist
   nicht nötig. Verlangt Meta eine Datenschutz-URL:
   `https://endurance-events.de/datenschutz.html`.
5. In der App: Anwendungsfall → **„API-Einrichtung mit
   Instagram-Business-Login"** (*API setup with Instagram business login*)
   → Berechtigungen `instagram_business_basic` und
   `instagram_business_content_publish` → „Zugriffsschlüssel generieren":
   **Konto hinzufügen**, mit `ausdauermaschine` bei Instagram anmelden und
   erlauben → beim Konto **„Token generieren"** → kopieren (er erscheint
   nur einmal und gilt 60 Tage, ab dann erneuert ihn der Workflow). Lässt
   „Konto hinzufügen" das Konto nicht zu: App-Rollen → Rollen →
   „Instagram-Tester" hinzufügen und die Einladung in Instagram annehmen
   (im Browser: `instagram.com/accounts/manage_access/` → „Tester-Einladungen").
   **Den Schlüssel nie in einen Chat oder eine Mail kopieren** – nur in
   Schritt 6.
   **Hängt „Token generieren" an der Anmeldung** (am 16.10.2026 passiert:
   der Knopf verlangt jedes Mal eine frische Anmeldung, Instagram nahm das
   Passwort nicht an, und nach der Anmeldung per Code landete man im Feed
   statt bei „Zulassen"): In der App unter „Business-Login-Einstellungen"
   die OAuth-Weiterleitungs-URI `https://endurance-events.de/` eintragen
   und speichern, dann in der Cloud Shell `bash
   scripts/instagram_google_einrichten.sh --anmelden`. Das Skript gibt
   einen Anmeldelink aus; im Browser, in dem man bei Instagram schon
   angemeldet ist, öffnen → „Zulassen" → die Adresse mit `?code=…` aus der
   Adresszeile zurück ins Skript, dazu einmal den Instagram-App-Geheimcode
   (nur für den Tausch, wird nicht gespeichert). Es tauscht Code →
   kurzer Schlüssel → 60-Tage-Schlüssel und legt ihn ab wie Schritt 6.
6. **Google Cloud Shell** (shell.cloud.google.com, als Inhaber des
   Firebase-Projekts): `cd ~/Enduranceevents && git pull && bash
   scripts/instagram_google_einrichten.sh`. Das Skript schaltet die
   Dienste ein, legt Dienstkonto, Speicher, Tresor und die Anmeldung für
   GitHub an (nur `instagram.yml` aus diesem Repository bekommt Zugang)
   und fragt am Ende nach dem Schlüssel – die Eingabe bleibt unsichtbar.
   Es prüft ihn bei Instagram und meldet „@ausdauermaschine", bevor es ihn
   ablegt. Mehrfach ausführen schadet nicht. Später einen neuen Schlüssel
   hinterlegen: `bash scripts/instagram_google_einrichten.sh --schluessel`.
7. **GitHub**: Für Instagram ist **kein Secret nötig** – optional
   `PEXELS_API_KEY` für Videohintergründe (Settings → Secrets and
   variables → Actions). Die Variable `INSTAGRAM_AUTOPOST` = `ja` erst,
   wenn ohne Freigabe gepostet werden soll – bis dahin entscheidet die
   Karte „Instagram-Freigabe" im Dashboard (siehe oben).
8. **`instagram.yml` auf `main`** (Claude, mit Freigabe des Nutzers): Die
   Fassung mit dem Schritt „Google-Zugang" muss dort stehen, sonst laufen
   die Zeitpläne mit der alten.
9. **Probelauf**: Actions → „Instagram-Reel" → Run workflow erst OHNE
   Haken – im Log muss „Instagram-Schlüssel: 0 Tage alt" stehen. Dann mit
   Haken „posten" oder über die Freigabe im Dashboard. Schlägt etwas fehl,
   steht die Antwort von Google bzw. Meta im Log (Schlüssel sind dort
   geschwärzt). Vor der Einrichtung schlägt nur der Schritt
   „Google-Zugang" fehl, der Lauf bleibt grün und rendert.
10. ~~Einmal `firebase deploy --only firestore:rules` (Cloud Shell), damit
   die Freigabe-Dokumente geschrieben und gelesen werden dürfen.~~
   **Erledigt am 15.10.2026.** ~~Danach noch einmal `firebase deploy --only
   functions`, damit `aggregateStats` die Instagram-Besuche zählt.~~
   **Erledigt am 16.10.2026.**

**Was rot wird und was dann zu tun ist**: Kann ein Lauf den Schlüssel
nicht lesen oder erneuern, ist er rot (Mail), auch wenn an dem Tag nicht
gepostet werden sollte – sonst liefe der Schlüssel still in die 60 Tage.
Ist er abgelaufen (der Workflow lief zwei Monate nicht): in der App einen
neuen erzeugen (Schritt 5) und `--schluessel` (Schritt 6).

**Der frühere Weg** über eine Facebook-Seite, ein Business-Portfolio und
einen Systemnutzer (Resumable Upload über `rupload.facebook.com`, Secrets
`IG_USER_ID`/`IG_ACCESS_TOKEN`) steht in der Git-Geschichte bis Commit
`275d7dc5`; er ist nicht mehr gebaut.

### Im Dashboard

`admin.html` hat die Karte **„Instagram"** unter den Kennzahlen (Besucher,
Besuche, Anteil an allen Besuchen, Seiten je Besuch, geöffnete Events,
Klicks zum Veranstalter, Balken je Tag) und den Abschnitt „Instagram im
Detail" (über welchen Link, Einstiegsseite, Aktionen, Kampagne). Ein Besuch
zählt als Instagram, wenn er `utm_source=instagram`/`ig` trägt, von
`instagram.com` weitergeleitet wurde oder im Browser der Instagram-App lief
(`stats.js` meldet ihn als Browser „Instagram"). Unter „Herkunft" stehen
dazu alle **Kanäle** (Instagram, Suchmaschinen, andere soziale Netze,
Kampagnen, Webseiten, direkt). **Wirkt seit dem** `firebase deploy --only
functions` vom 16.10.2026 (die Auswertung steckt in `aggregateStats`, die nur
heute und gestern neu rechnet); ältere Tage zeigen 0.
Keine neue Datenkategorie – Referrer, utm und Browser nennt die
Datenschutzerklärung schon.

## Impressum und Datenschutzerklärung

`impressum.html` und `datenschutz.html` sind gebaut und von **jeder**
Seite aus verlinkt (§ 5 DDG verlangt „unmittelbar erreichbar"). Seit dem
05.10.2026 sind beide **vollständig**: Name und Anschrift (Anton Donauer,
Christophstraße 3, 80538 München) und die Kontaktadresse
`impressum@endurance-events.de` als `mailto:`-Link. Die gelben
Platzhalter und der Kasten „Es fehlt noch die Kontaktadresse" sind weg;
der Rauchtest prüft seitdem umgekehrt, dass kein Platzhalter mehr da ist
und Name und Adresse stehen – so fällt es auf, wenn eine Vorlage
zurückkäme.

Die **Datenschutzerklärung beschreibt den tatsächlichen Stand** der
Seite, nicht eine Wunschvorstellung:

| Was | Wann | Wohin |
|---|---|---|
| Server-Protokolle (IP, Zeit, Datei) | bei jedem Aufruf | GitHub Pages |
| Kartenbilder | nur auf `karte.html` | OpenStreetMap Foundation |
| Standort für die Umkreissuche | nach Erlaubnis | **bleibt im Browser** |
| Anmeldung, Konto | nur beim Anmelden | Firebase Auth (Google Irland) |
| anonyme Kennung | erst beim Absenden einer Fehlermeldung | Firebase Auth |
| Fehlermeldung, Abo-Filter | beim Absenden | Cloud Firestore (EU) |
| `endurance-lang`, `endurance-gruppiert` | immer | lokaler Speicher, bleibt auf dem Gerät |

Kein Tracking, keine Analyse, keine Werbung, keine Profilbildung –
und das steht so auch in der Erklärung. **Wird an der Seite etwas
verändert, das Daten betrifft, muss dieser Text mit.**

Die **GeoNames-Namensnennung ist umgezogen**: Sie stand in der Fußzeile
von `index.html` und steht jetzt im Impressum unter „Datenquellen und
Lizenzen" – zusammen mit OpenStreetMap (ODbL), Leaflet und dem
Firebase-SDK. Das Impressum ist von überall verlinkt, damit ist der
Namensnennung nach CC BY 4.0 Genüge getan.

Beide Seiten sind zweisprachig (dieselbe `data-i`-Mechanik wie die
Startseite, dieselbe Spracheinstellung in `localStorage`); die
deutsche Fassung ist die verbindliche. **Keine Rechtsberatung** – vor
dem Livegang prüfen (lassen).

## Schutz der Datenbank: Nutzungsbedingungen, TDM-Vorbehalt, Fangzeile (seit 14.10.2026)

Auf die Frage des Nutzers „Was hält jemanden davon ab, alle meine Events
auszulesen und die Seite zu kopieren? Kann ich das verbieten?" Technisch
lässt sich Kopieren nicht verhindern: Jeder Browser lädt
`events.web.json` vollständig, und das Repository ist öffentlich (privat
hieße GitHub Pro, das will der Nutzer noch nicht). Verbieten lässt es
sich aber, und das Verbot ist jetzt an fünf Stellen ausgesprochen.
Rechtlich geschützt ist die Sammlung als **Datenbank (§§ 87a ff.
UrhG)** wegen der Investition in Beschaffung und Prüfung, nicht die
einzelne Angabe. Das ist keine Rechtsberatung.

| Was | Wo | Wirkung |
|---|---|---|
| `robots.txt` | Wurzel | Suchmaschinen (Googlebot, Bingbot, DuckDuckBot, Applebot) dürfen alles außer den internen Seiten – auch die Datendateien, sonst sähen sie Liste und Karte leer. KI-Trainings-Crawler (GPTBot, ClaudeBot, CCBot, Google-Extended, Bytespider …) dürfen nichts. Alle anderen dürfen die Seiten, aber nicht `events.json`, `events.web.json`, `places.json`, `kalender/` |
| `/.well-known/tdmrep.json` + `<meta name="tdm-reservation" content="1">` in allen sieben Seiten | Wurzel, `<head>` | maschinenlesbarer **Vorbehalt nach § 44b Abs. 3 UrhG** (TDM Reservation Protocol). Ohne ihn wäre Text und Data Mining öffentlich zugänglicher Inhalte erlaubt |
| Abschnitt „Nutzungsbedingungen und Datenbankschutz" | `impressum.html#nutzung`, DE und EN | erlaubt: suchen, Kalender, teilen, verlinken; verboten: automatisiertes Auslesen, Übernahme in andere Angebote, systematisches Abschöpfen kleiner Teile |
| `LICENSE` | Repository | „Alle Rechte vorbehalten" – das öffentliche Repository ist nicht frei verwendbar; Ausnahmen mit eigener Lizenz: `vendor/`, Schriften, `bilder/`, `places.json` (GeoNames CC BY), `laender.json` (gemeinfrei) |
| Fangzeile | `scripts/fangzeile.py` | eine erfundene Zeile in den Datendateien, siehe unten |

**Die Fangzeile** („Großweiler Moosrunde", 12,4 km, Großweil) gibt es
nur in `events.json`, `events.web.json` und `kalender/`. Taucht sie auf
einer fremden Seite auf, ist dort abgeschrieben worden – der Beweis für
ein Verfahren. Sie trägt `pruefung_offen` und erscheint deshalb nie auf
der Seite, in keiner Abo-Mail und keinem Reel; `clean_events.py` nimmt
sie beim Laden heraus und setzt sie als letzten Schritt wieder ein (an
ihrem Platz in der Datumsfolge), sodass kein Override, kein Gedächtnis,
keine Duplikat-Erkennung und keine Korrekturliste sie sieht;
`seitenabgleich.py` und `veranstalter_links.py pruefen` lassen sie aus.
Der Termin ist immer der zweite Samstag des Monats acht Monate voraus –
nie vergangen, eine Änderung höchstens einmal im Monat. Der
Veranstalterlink zeigt auf endurance-events.de: Wer der Kopie folgt,
landet bei uns. **Grenze**: Wer den Code im öffentlichen Repository
liest, findet sie hier. **Nachsehen**, ob jemand kopiert: nach
„Großweiler Moosrunde" suchen.

**Nicht gebaut**: Bot-Sperren wie Cloudflare – ein fremder Dienst, der
jeden Besuch sieht (Linie „nichts von fremden Servern"). Unsere eigenen
Scraper halten sich an genau solche Verbote anderer Seiten.
`test_kopierschutz` hält alles fest.

## E-Mail-Abos: neue Events, im gewünschten Rhythmus

„Benachrichtige mich" war eine **Einmal-Zusage**: Eine Suche ging leer
aus, man hinterlegte die Filter, und sobald ein passendes Event auftauchte,
kam eine E-Mail – genau eine. Der Knopf erschien auch nur bei null
Treffern. Wer „alle neuen Schwimm-Events in Thüringen" oder „alles neue
im Umkreis von 25 km um München" wollte, kam gar nicht an ihn heran.

Daraus ist ein **Abo** geworden: dieselben Filter, aber dauerhaft, und
mit einem Rhythmus.

- **Der Knopf steht in der Werkzeugleiste** („Neue Events per E-Mail")
  und ist immer erreichbar. Die Box bei null Treffern führt jetzt in
  denselben Dialog – es gibt genau **einen** Weg, an dem ein Abo
  entsteht, und der kennt den Rhythmus.
- **„Welche Events?" steht im Dialog.** Die Filter der Liste *sind* die
  Auswahl – nur sah man das nicht: Wer ohne Filter auf den Knopf tippte,
  las „Alle neuen Events" und hatte im Dialog keine Möglichkeit, daraus
  „nur Radrennen im Umkreis von 25 km" zu machen. Der Dialog trägt
  deshalb dieselbe Knopfreihe wie die Karte (Name, Land, Stadt/Ort,
  Sportart, Kategorie, Länge), nur ohne „Datum".

  Drei Dinge waren dafür nötig, und alle drei sind dort begründet, wo sie
  stehen:

  1. **Ein eigener Filterzustand.** Der Dialog arbeitet auf einer Kopie
     der laufenden Suche (`EF.copyState(state, true)`, ohne Datum): Wer
     schon gefiltert hat, findet seine Filter vor, und was er im Dialog
     umstellt, verändert die Liste dahinter nicht. Es ist dieselbe
     Bedien-Datei (`filter-ui.js`), nur eine zweite Instanz – keine
     Kopie der Filterlogik.
  2. **Das Panel gehört in den Dialog.** An `<body>` gehängt lag es
     hinter dem Dialog (z-index 1000 gegen 2000) und außerhalb seiner
     Fokusfessel, war also per Tastatur unerreichbar. `EFU.create`
     nimmt dafür `panelParent`.
  3. **Auch Werte ohne heutige Events** (`alleWerte: true`). Die Liste
     bietet nur an, was in den Daten steht – sinnvoll dort, falsch hier:
     Als der Dialog entstand, stand in `events.json` kein einziges
     Radrennen, „Fahrrad" stand also gar nicht zur Wahl. (Inzwischen
     sind es neun – für die Schweiz und fürs Schwimmen gilt das
     Argument aber unverändert.) Ein Abo schaut aber in die Zukunft,
     und genau das war der Wunsch. Angeboten werden deshalb alle
     Sportarten und Länder, die die Seite kennt.

- **Der Dialog zeigt, was das Abo umfasst** – gebaut aus genau den
  Feldern, die auch gespeichert werden („Laufen · 25 km um München").
  Nicht aus den Filter-Chips: Die zeigen auch den Datumsfilter, und der
  gehört nicht dazu. Ein Abo schaut in die Zukunft; mit einem
  Datumsfilter könnte nie ein neues Event passen. Eine Änderung in der
  Filterleiste schreibt **nur diesen Kasten** neu – ein Neuzeichnen des
  ganzen Dialogs nähme den gewählten Rhythmus und den Fokus mit.
- **Drei Rhythmen**: `sofort`, `woechentlich`, `monatlich`. „Sofort" ist
  ehrlich beschriftet – die Daten werden wöchentlich erneuert, schneller
  als der Datenlauf kann kein Abo sein.
- **Mehrere Abos je Person** sind möglich, und der Dialog listet sie mit
  einem Löschen-Knopf. Ohne diese Liste käme man nur über die E-Mail
  wieder heraus.
- **Jede E-Mail hat einen Abmelde-Link, der ohne Anmeldung
  funktioniert.** Dafür trägt jedes Abo einen zufälligen `token`
  (16 Byte aus `crypto.getRandomValues`), und es gibt eine zweite Cloud
  Function `unsubscribe`, die Kennung und Token zeitkonstant vergleicht
  und das Abo auf `aktiv: false` setzt. Der Link steht zusätzlich im
  `List-Unsubscribe`-Kopf, damit Mail-Programme ihren eigenen
  Abmelde-Knopf zeigen – wer den nutzt, markiert die Nachricht nicht als
  Spam.

**Wie die Function sammelt und verschickt** (`functions/index.js`): Sie
wird nach jedem Datenlauf mit den **neu hinzugekommenen** Events
aufgerufen. Je Abo sammelt sie die Treffer in `wartend` (höchstens 50,
darüber zählt sie nur noch mit – Firestore-Dokumente dürfen 1 MB groß
werden) und schickt, sobald der Rhythmus fällig ist: `sofort` immer,
`woechentlich` nach 6 Tagen, `monatlich` nach 28. Sechs statt sieben Tage
ist Absicht: Der Lauf startet montags, aber nicht auf die Sekunde – bei
genau sieben Tagen fiele sonst eine Woche aus.

**Alte Abos behalten ihre Zusage.** Dokumente ohne `rhythmus` sind die
Einmal-Benachrichtigungen von früher; sie bleiben genau das („einmal,
dann Ruhe"). Kein Datenumzug nötig, und niemand bekommt plötzlich einen
Newsletter, den er nie bestellt hat.

**Die E-Mail verlinkt bewusst nicht die Detailseite** eines Events:
Deren Adresse enthält den `eventSlug`, und diese Regel steht schon
zweimal im Projekt (`events.html` und `build_ics.py`, gegeneinander
geprüft). Eine dritte Kopie in der Function würde irgendwann abweichen
und tote Links verschicken – die E-Mail verlinkt deshalb die
Veranstalter-Seite und die Liste.

**Was noch fehlt**: der Versand selbst. Er braucht die zwei
Blaze-Schritte (Cloud Functions deployen, Extension „Trigger Email"
plus SMTP) – siehe unten. Abos werden also schon gespeichert, aber es
geht noch keine E-Mail heraus; die Datenschutzerklärung sagt das auch so.

## Ein Ironman ist kein Lauf

Die vier aktiven Quellen sind **Laufkalender**. Ihre Konfiguration trägt
deshalb `default_art1 = "Laufen"` – und genau das stand dann auch bei
jedem Triathlon, den sie nebenbei mitlisten. Aufgefallen ist es an einer
Zeile, die es nicht geben darf:

> Ironman 70.3 Kraichgau · **Laufen** · Straße · 52 km

Bei einem Ironman kann man sich nicht für den Lauf allein anmelden.
**132 Einträge** waren betroffen: Triathlons, Duathlons, SwimRuns.

**Die Sportart kommt jetzt aus dem Namen**, nicht aus der Quelle:
`guess_art1()` (`scraper_lib.py`) überschreibt die Voreinstellung bei
einem eindeutigen Stichwort, `clean_events.fix_multisport_art1()` holt
den Bestand nach. Nur **eindeutige** Begriffe stehen in der Liste –
„Triathlon" und „Ironman" sind eindeutig, ein „Rad" im Namen ist es
nicht („Radrennbahn-Lauf"). Was nicht eindeutig ist, bleibt draußen;
dieselbe Vorsicht wie beim Löschen (siehe „Datenqualität").

**„Triathlon" ist die Mehrsport-Schublade.** Duathlon
(Laufen-Rad-Laufen), Aquathlon (Schwimmen-Laufen), SwimRun und
Quadrathlon sind keine Triathlons im Wortsinn, gehören aber zur selben
Familie – und die Seite hat nur vier Sportarten. Die genaue Form steht
in `art2`: **Straße, Cross, Duathlon, Aquathlon, Swimrun, Quadrathlon,
Indoor**. Damit ist auch das Kategorie-Panel für Triathlon gefüllt, das
bis dahin leer gewesen wäre.

Dabei gilt: **das Format vor dem Gelände**. Ein „Baltic X Cross
Duathlon" ist ein *Duathlon*, der im Gelände stattfindet – danach sucht
jemand, nicht nach „Cross".

### Was dabei noch aufgefallen ist (und nur gemeldet wird)

Zwei Sorten Fehler stecken noch in den Triathlon-Daten. Beide werden von
`clean_events.py` **gemeldet, nicht korrigiert** – aus demselben Grund
wie bei den verdächtigen Distanzen:

1. **Teilstrecken als eigene Zeile** (5 Fälle). Die Quellen listen bei
   einem Triathlon oft die drei Disziplinen einzeln auf, und daraus
   wurde je eine Zeile: „Ironman Hamburg · 42,2 km Laufen entlang der
   Alster" ist der Laufteil, keine Anmeldemöglichkeit. Ob so eine Zeile
   wirklich eine Teilstrecke ist oder doch ein eigener Wettbewerb (es
   gibt Staffeln und Einzelstarts), sagt die Ausschreibung – nicht ein
   Muster.
2. **Distanzen, die zu keinem Format passen** (44 Fälle). Ein Triathlon
   ist die Summe aus Schwimmen, Rad und Laufen; die üblichen Formate
   liegen bei ~26, ~52, 113 und 226 km. „Ironman Hamburg · 178 km" ist
   die Radstrecke, „Ironman 70.3 Kraichgau · 52 km" die olympische
   Distanz statt der 113 km einer 70.3. Automatisch überschreiben wäre
   falsch: Viele Ironman-Veranstaltungen tragen an einem Wochenende
   mehrere Wettbewerbe aus, die 52 km könnten also der 5150 sein, nur
   falsch zugeordnet. Geprüft wird das einzeln, bestätigte Fälle kommen
   als Override in `manual_overrides.json`.

Die Meldungen stehen bei jedem Lauf von `clean_events.py` im Bericht
(mit `--quiet` nur als Zahl).

**Die Länge eines Triathlons ist ein Format.** Seit dem 21.09.2026 zeigt
die Liste bei Triathlons nicht die Kilometer, sondern eines von sechs
Formaten, wie sie im Triathlon üblich sind (Vorgabe des Nutzers):
**Super-Sprint** (250–500 m / 6,5–13 km / 1,7–3,5 km), **Sprint**
(500–750 m / 18–22 km / 4,5–5,5 km), **Olympisch** (1,5 / 40 / 10 km,
auch Kurz- oder Standarddistanz), **Mitteldistanz (70.3)** (1,9 / 90 /
21,1 km = 113 km), **Langstrecke (140.6)** (3,8 / 180 / 42,2 km =
226 km) und **Ultra-Triathlon** (Vielfache davon). Erst zählt das
Wettbewerbs-Label des Veranstalters, sonst die Summe der Teilstrecken
(alles unter einem Sprint, also unter 23 km, ist Super-Sprint; bis 40 km
Sprint, bis 80 km Olympisch, bis 160 km Mitteldistanz, bis 230 km
Langstrecke; alles über der 140.6 ist Ultra). Eine
Veranstaltung mit mehreren Strecken steht als „Sprint & Olympisch" in
der Liste, die Box nennt zu jeder Strecke die Kilometer („Olympisch
(51,5 km)"). Die Filterkategorien sind dieselben sechs. Im selben Zug
wurden alle 43 Triathlons ohne Länge an der Ausschreibung nachgetragen
(98 Strecken) und die Teilstrecken-Zeilen (Ironman Hamburg 3,8 km,
Berlin Triathlon 5/9/19 km, …) bereinigt – siehe CLAUDE.md, „Zwölfter
Durchgang".

**Und umgekehrt: ein Lauf im Triathlon-Kalender.** Seit running.life
auch die Triathlon-Kalender liefert (`default_art1 = "Triathlon"`),
stand der „O-SEE Ultra Trail" – ein reines Trail-Lauf-Event, das
derselbe Veranstalter wie die O-SEE Challenge ausrichtet – als
Triathlon mit Kategorie „Trail" in der Liste, und seine vier
Kinder- und Canicross-Strecken unter 5 km blieben stehen, weil die
Mindestdistanz nur für Laufen gilt (vom Nutzer am 21.09.2026 gemeldet).
`guess_art1()` fällt deshalb im Triathlon-Kalender auf „Laufen" zurück,
wenn der Name ein Laufwort trägt (`LAUF_IM_TRIATHLONKALENDER`) und kein
Mehrsport-Stichwort – „XTERRA" oder „Swimrun" bleiben Triathlon. Für den
Bestand gilt der Override (`art1: "Laufen"`), und
`report_triathlon_mit_laufkategorie()` in `clean_events.py` meldet jede
Triathlon-Zeile mit einer reinen Laufkategorie (Trail, Bahn, Hindernis).

## Die Mastersuche

Ein Feld links von der Trefferzahl, das über **Eventname, Wettbewerb und
Ort** sucht: „münchen" findet die Events in München, „marathon" die
Marathons – **und zwar in beiden Sprachen**. Wer die Seite auf Deutsch
stehen hat, kann „Germany", „Munich" oder „running" eingeben und bekommt
dieselben Treffer wie mit „Deutschland", „München", „Laufen". Dafür
durchsucht `sucheHeuhaufen()` zusätzlich die Übersetzungen von Land,
Sportart, Kategorie und Ort. Dieselbe Regel steht ein zweites Mal in
`functions/index.js`, damit ein **Abo** genau das trifft, was die Suche
gezeigt hat; `test_suche_uebersetzungen` vergleicht beide Tabellen.

Städte mit einem eigenen englischen Namen stehen in der englischen
Fassung auch so da: **München → Munich, Köln → Cologne, Nürnberg →
Nuremberg, Hannover → Hanover, Braunschweig → Brunswick, Konstanz →
Constance, Wien → Vienna, Zürich → Zurich, Genf → Geneva, Luzern →
Lucerne**. Bewusst nur echte Exonyme – Orte, die im Englischen anders
*heißen*, nicht bloß anders geschrieben werden. Die übrigen ~1.500 Orte
bleiben in beiden Sprachen gleich. Die Filter je Spalte bleiben daneben bestehen – sie sind das
genaue Werkzeug (Umkreis, Zeitraum, Distanzkategorie), die Mastersuche
der schnelle Zugriff.

**Orte ohne eigenes Event** („Krailling") erkennt die Suche ebenfalls:
Die Vorschlagsliste bietet passende Orte aus `places.json` als
Umkreissuche an, und findet der eingegebene Text kein Event, heißt aber
ein Ort genau so, wird nach Enter oder einer kurzen Tipp-Pause
automatisch die Umkreissuche um diesen Ort gesetzt (wie im Filter
„Ort & Umkreis"). Nur bei null Treffern – „Lauf" oder „Halle" sind auch
Orte, gemeint ist dort aber meist das Wort.

Drei Entscheidungen dahinter:

1. **Ein eigener Filter, nicht das Namensfeld.** In `filters.js` gibt es
   jetzt `state.suche` (Adresse `?s=`) **neben** dem unveränderten
   `nameQuery` (`?q=`, Textfeld der Spalte „Name"). Würde die
   Mastersuche auf `nameQuery` schreiben, filterte der Spaltenfilter
   „Name" plötzlich auch nach Orten – ein Filter, der etwas anderes tut
   als seine Spalte sagt.
2. **Sie gilt auch für die Karte.** Weil sie in `EF.matchEvent()` steckt,
   filtert sie beide Seiten, steht als Chip in der Leiste und übersteht
   den Wechsel Liste → Karte → Liste.
3. **Sie gehört ins Abo.** Wer „München" gesucht hat und dann
   abonniert, will Events aus München – nicht alles. Damit steht die
   Regel ein drittes Mal in `functions/index.js` (wie schon
   `nameQuery`); sie ist dort absichtlich so schlicht wie hier
   (kleinschreiben, `includes`), damit die Kopien nicht auseinander
   laufen.

Gefiltert wird bei jedem Tastendruck, **neu gezeichnet erst nach
180 ms**: Über 4.000 Events zu filtern und die Tabelle zu bauen kostet
auf einem Handy mehr Zeit als der Abstand zwischen zwei Tastendrücken –
ohne die kurze Pause ruckelte das Tippen. Enter zeichnet sofort.

## Zwei Namen, ein Rennen

Am 19.09.2026 standen in Gefrees zwei Einträge mit 21 km nebeneinander:
„13. Fichtelgebirgstrailrun" und „Fichtellauf · Halbmarathon". Der
Veranstalter (SC Gefrees, fnwm.de) führt die Veranstaltung selbst als
**„Fichtellauf (Trail + Nordic Walking)"** mit den Strecken 8/14/21 km –
der Trail Run *ist* der Fichtellauf. Zwei Namen, ein Rennen.

Das automatische Dedupe hatte keine Chance: Es vergleicht Datum, Ort,
Distanz und **Namen**, und diese beiden Namen teilen kein einziges Wort.
Der Fall ist per Websuche gegen die Ausschreibung geprüft und mit
`"exclude": true` in `manual_overrides.json` erledigt (dazu die
Korrektur, dass der Fichtellauf ein Trailrun ist und nicht „Straße").

**Automatisch zusammenführen wäre hier falsch.** Die naheliegende Regel
„gleicher Tag + gleicher Ort + gleiche Distanz = Duplikat" würde auch
einen Straßenlauf und einen Trailrun desselben Veranstalters am selben
Tag verschmelzen – ein häufiger, echter Fall. Stattdessen **meldet**
`clean_events.py` solche Paare (aktuell 60), und sie werden einzeln
geprüft. Das ist dieselbe Linie wie bei den verdächtigen Distanzen, aus
demselben Grund.

Eine Falle dabei, die einen Nachmittag kosten kann: Die Distanz im
Override-Schlüssel wird mit `:g` formatiert, also `|21` und **nicht**
`|21.0`. Ein Schlüssel in der falschen Schreibweise wird stillschweigend
nie gefunden – der Override steht in der Datei, sieht richtig aus und
tut nichts. `test_override_schluessel` prüft das jetzt.

## Die Karte zeigt Europa, und die Welt nur einmal

Beim Herauszoomen lag Europa als Briefmarke in einer mehrfach
nebeneinander gezeichneten Weltkarte. Drei Einstellungen beheben das:

- **`noWrap: true`** an der Kachel-Ebene – das ist der Punkt gegen die
  Wiederholung: Ohne das zeichnet Leaflet die Kacheln links und rechts
  der Datumsgrenze beliebig oft weiter.
- **`maxBounds`** auf Europa, mit `maxBoundsViscosity: 1` (harte Kante
  statt Zurückfedern, das sich nach Fehler anfühlt). Europa statt DACH,
  damit die Karte nicht angefasst werden muss, wenn weitere Länder
  dazukommen.
- **Ein gerechneter kleinster Zoom.** Eine feste Zahl geht nicht: Auf
  390 px passt Europa erst bei Zoom 3 ins Bild, auf 1.400 px schon bei
  5. Gerechnet wird über Europas **Breite** (`getBoundsZoom` auf einen
  flachen Streifen über Europas Längengrade) – beide naheliegenden
  Varianten waren daneben, weil Europa hochkant liegt und ein
  Browserfenster quer: „Europa passt ganz ins Bild" ergab auf einem
  breiten, niedrigen Fenster Zoom 3 und damit Kanada bis China im Bild,
  „das Fenster liegt ganz in Europa" ergab Zoom 6 und man konnte DACH
  nicht mehr am Stück sehen.

### Die graue Maske: Deutschland, Österreich, Schweiz heben sich ab

Frankreich und Polen sind auf der Karte zu sehen – sie grenzen an –,
aber sie sind hier nicht das Thema, und ohne Maske sahen sie genauso aus
wie Deutschland. Jetzt liegt alles außerhalb der abgedeckten Länder
unter einem grauen Schleier: Städtenamen und Straßen bleiben lesbar,
treten aber zurück.

Es gab zwei Wege dorthin, und der Nutzer hat sich am 18.09.2026 für den
zweiten entschieden:

1. **Ein Kachel-Anbieter mit label-armem Stil.** Kostet keine eigenen
   Daten – wäre aber ein **zweiter fremder Server**, an den die
   IP-Adresse jedes Besuchers geht. Die OSM-Kacheln sind bisher die
   einzige Ausnahme, die dieses Projekt sich erlaubt. Verworfen.
2. **Eigene Ländergrenzen.** `scripts/build_laender.py` holt sie aus
   **Natural Earth** (`ne_10m_admin_0_countries`, Public Domain),
   schneidet die drei Länder heraus, vereinfacht sie auf ~100 m und
   schreibt `laender.json` (69 KB, 24 KB gezippt). Die Datei liegt im
   Repo und wird vom eigenen Server geliefert – es geht nichts an
   Dritte.

Wie die Maske gezeichnet wird:

- **Ein einziges Polygon**: ein Rechteck über die halbe Welt, mit den
  Ländern als Aussparungen. Das macht `fill-rule: evenodd` möglich, die
  Voreinstellung von Leaflet – jeder weitere Ring kehrt die Füllung um.
  Angenehmer Nebeneffekt: Ein Loch *innerhalb* eines Landes wird von
  selbst wieder grau, und genau das braucht es für Büsingen am
  Hochrhein (deutsch, liegt mitten in der Schweiz).
- **Eine eigene Ebene mit z-index 250**: über den Kartenbildern (200),
  unter Markern und Umkreis (400). Läge sie oben, wären die
  Bündel-Zahlen matt und der Ausgangspunkt halb verdeckt.
- **Sie fängt keine Klicks ab** (`pointer-events: none` und
  `interactive: false`) – sonst wäre kein Marker unter ihr mehr
  anklickbar. Der Rauchtest prüft beides.
- **Geladen wird sie nach den Events**, ohne `await`, und ein Fehlschlag
  bleibt still: Die Maske ist Beiwerk, die Marker sind der Zweck.

### Die flache Karte: Landfläche statt Kacheln in der Übersicht

Seit dem 21.09.2026 folgt die Karte einer Vorlage des Nutzers: In der
Übersicht (bis Zoom 7) ist sie **flach** – die drei Länder als helle
Fläche auf grauem Grund mit feinem Raster, ohne Straßen und Ortsnamen;
erst ab Zoom 8 kommen die OpenStreetMap-Kacheln, weil man dann Orte und
Wege braucht. Dafür zeichnet `zeichneMaske()` aus denselben Umrissen ein
zweites Polygon, die **Landfläche**, in ein Pane mit z-index 150 – also
*unter* den Kacheln (200): Solange die Kacheln per CSS ausgeblendet
sind (`.map-flach`), ist sie die Karte; mit Kacheln verschwindet sie
darunter. Die Kacheln werden dabei nicht abgeschaltet, nur unsichtbar
gemacht – so sind sie beim Hineinzoomen sofort da, und der Rauchtest
kann sie weiter zählen (die Prüfung gegen die doppelte Weltkarte).

**Ein Punkt je Veranstaltung, nicht je Strecke** (vom Nutzer am
21.09.2026 so gewünscht): Die Karte fasst die Zeilen wie die Liste über
Name + Starttag + Ort zusammen (`EED.groupKey`, ein Schlüssel für beide
Seiten und für die Strecken-Pillen der Box). Ein Marker zeigt die Zahl
der Veranstaltungen an seinem Ort, die Bündel summieren sie, und die
Legende nennt dieselbe Zahl wie die Liste beim Zusammenfassen. Welche
Distanzen eine Veranstaltung anbietet, sieht man nach dem Klick: in der
Box als Pillen, im Popup (ab drei Veranstaltungen an einem Ort) als
Spanne („5–42,2 km · 4 Strecken").

Was sonst zur Vorlage gehört: **Bündel** als Kreise in der Akzentfarbe
mit der Zahl der Veranstaltungen und dem Namen des größten Ortes darin
(„349 Köln"); **ein Ort mit genau einer Veranstaltung als Nadel** in der
Farbe ihrer Sportart (Orange Laufen, Grün Fahrrad, Blau Schwimmen, Violett
Triathlon – dieselben Farben wie die Legende unten links und die
Symbole in der Liste); **Orientierungsorte** (graue Punkte: Basel,
Bern, Linz, Wien, Graz …) dort, wo kein Bündel steht; **„Mein
Standort"** unter den Zoom-Knöpfen (öffnet das Ort-Panel und startet die
Ortung – derselbe Weg wie im Panel); die Trefferzahl in der **Legende**
statt in der Werkzeugleiste, die ohne Filter ganz verschwindet; ein
gestrichelter Umkreis; und in der Detail-Box statt des Veranstalters
die **Entfernung** vom Ausgangspunkt („14 km von deinem Standort") sowie
ein Knopf „In der Liste".

Die Beschriftungen ordnen sich selbst: Nach jedem Schwenk oder Zoom
prüft `ordneBeschriftungen()`, welche Ortsnamen einen Nachbarn
überschneiden – die wandern auf die linke Seite ihres Kreises oder
verschwinden (größte Bündel zuerst) –, und welche Orientierungsorte
unter einem Bündel, einem Namen oder einem wichtigeren Ort liegen. Ohne
das stand bei Zoom 6 „252 Hamburg" über dem Namen von Bremerhaven.

## Südtirol: die vierte Region

Seit dem 21.09.2026 deckt die Seite neben Deutschland, Österreich und der
Schweiz auch **Südtirol** ab (vom Nutzer gewünscht: dort gibt es sehr
viele Radrennen, und damit sind es alle Ausdauer-Events im
deutschsprachigen Raum). Im Filter heißt die Region „Italien (Südtirol)",
damit niemand ganz Italien erwartet. Was dafür umgebaut wurde:

- **Umriss**: `build_laender.py` holt Südtirol als Provinz Bozen (IT-BZ)
  aus `ne_10m_admin_1_states_provinces` (Natural Earth, Public Domain) –
  die Staaten weiter aus admin_0. `laender.json` hat damit vier Schlüssel;
  Karte (Maske und Landfläche) und die Erkennung im Scraper lesen
  dieselbe Datei.
- **Erkennung**: „Italien" ist nur ein Zwischenstand. Eine Südtiroler
  Postleitzahl (39010–39100) oder Koordinaten im Umriss
  (`scraper_lib.in_suedtirol`, Punkt-in-Polygon) machen daraus
  „Italien (Südtirol)"; was ohne beides „Italien" bleibt, wirft
  `clean_events.drop_ausserhalb()` nach dem Reverse-Geocoding heraus.
  So landet Trient nicht in der Liste, obwohl es in derselben Region
  liegt.
- **Ortsauswahl**: `build_places.py` liest GeoNames Italien, behält aber
  nur die Provinz Bozen (`TEILGEBIET`, admin2 „BZ") – 750 Orte mit
  deutschem und italienischem Namen, Region „Südtirol".
- **Texte**: Die Seite nennt sich „Ausdauersport im deutschsprachigen
  Raum"; Karte mit Bozen, Meran, Brixen und Bruneck als
  Orientierungsorten.

Daten aus Südtirol kommen erst mit einer Quelle, die der Nutzer
freigibt (Fahrplan, Punkt 1) – die Regeln stehen bereit.

## Die Startseite: eine Reise von oben (seit 11.11.2026)

Die Startseite (`index.html`) ist eine Strecke aus der Vogelperspektive,
die man herunterscrollt: Start → Laufen → Rad (Passstraße) → Schwimmen
(See) → Triathlon (Wechselzone) → Clubs (Sportplatz) → Karte (die Straße
führt durch die Karte mit allen Events) → Blog → Ziel. Links und rechts
stehen auf Höhe jeder Station die echten Zahlen („Entdecke 2.409
Lauf-Events – Klick hier“); ein Klick zoomt in die Strecke hinein und
öffnet die Seite im selben Fenster, die Lauf-, Rad-, Schwimm- und
Triathlon-Infos gleich mit dem Filter der Sportart. Die Kopfzeile bleibt
stehen, ihr Menüpunkt wird im passenden Abschnitt orange, und ein Klick
darauf fährt die Reise erst bis zur Station. Der Punkt auf der Strecke
trägt das Symbol des Abschnitts. Die Seite endet an der Fußzeile und
federt nicht nach; damit der Punkt trotzdem ins Ziel kommt, holt er auf
dem letzten Stück sanft auf und steht ganz unten knapp hinter der
Ziellinie (seit 13.11.2026). Was sich beim Scrollen bewegt (Linie, Punkt,
Konfetti), liegt in einer eigenen Ebene über der Landschaft – sonst zeichnet
Safari/WebKit bei jedem Bild die ganze Karte neu und die Fahrt ruckelt; und
weil Chrome auf iOS das Nachfedern nicht über CSS abschalten lässt, nimmt die
Seite ganz unten einen weiteren Zug nach unten nicht an.

Gezeichnet wird alles im Browser (ein SVG, keine Bilder, keine fremden
Server). Die Zahlen kommen aus denselben Quellen wie die Zielseiten:
`events.web.json` über `filters.js` (Veranstaltungen, wie die Liste beim
Zusammenfassen), `clubs.json` über `clubs.js`, `blog.json`, die Umrisse
aus `laender.json`. Ohne Skript sind die Infos ganz normale Links.
Entstanden ist sie nach einem Instagram-Reel des Nutzers, abgestimmt in
einer privaten Vorschau; die Einzelheiten stehen in `CLAUDE.md` („Die
Startseite ist eine Reise“). Die fünf Fotos der früheren Startseite
liegen weiter in `bilder/` (Instagram-Hintergründe).

## Der Style Guide (Design-System v1)

Seit dem 21.09.2026 richtet sich die Gestaltung nach dem Style Guide des
Nutzers („Bitte an den Style Guide halten"): Navy (`#0B1B33`) und
Signal-Orange (`#E8590C`), warme Neutrale (Kreide `#F4F2ED` als Grund,
Linie `#E2DED5`, Tinte `#0F1B20`, Grau `#66707F`, Ton `#EDF1F7`) und
vier Sportfarben als zweite Ebene für Icons, Marker und Tags – je mit
Tonfläche und Textfarbe darauf. Barlow Condensed für alles Große,
Barlow für Text und Bedienelemente; beide liegen als woff2 in
`vendor/fonts/` (SIL Open Font License) und werden **selbst gehostet** –
kein Abruf von Google-Servern, dieselbe Linie wie bei Leaflet und
Firebase. Radius 10 px für Bedienelemente, 14–16 px für Karten; Primär
ist Navy, das Orange (Sonne `#F97316`) bleibt dem Hero-CTA vorbehalten;
Klickflächen mindestens 40 px. Die Startseite trägt die Kopfzeile auf
Navy und seit dem 05.10.2026 Fotos: ein Marathonfeld als Hero unter
einem Navy-Verlauf und vier Sport-Kacheln (Laufen, Rad, Schwimmen,
Triathlon – immer in dieser Reihenfolge, `EF.SPORTARTEN`), alle von
Wikimedia Commons unter freien Lizenzen, selbst gehostet als WebP in
`bilder/` (Quellen in `bilder/QUELLEN.md`, Namensnennung im Impressum).
Überschrift „Finde jetzt deine nächste Herausforderung!“; die frühere
Bergketten-Illustration ist weg. Alle Werte stehen in `site.css` und in CLAUDE.md
(Frontend-Fallen, „Der Style Guide des Nutzers gilt").

## Zwei Farbschemata: hell und dunkel

Die Vorlage der Liste war dunkel, die der Karte hell – beide gelten.
Das Schema hängt an `data-theme` am `<html>` (die Werte in `site.css`:
`:root` dunkel, `:root[data-theme="light"]` hell). Gesetzt wird es von
einem kleinen, in allen drei Seiten wortgleichen Skript im `<head>` –
im Kopf, damit die Seite nicht erst im falschen Schema aufblitzt –, das
die gespeicherte Wahl (`endurance-theme` im lokalen Speicher) vor die
Systemeinstellung stellt. Der Knopf in der Kopfzeile (Sonne im Dunkeln,
Mond im Hellen) schaltet um und merkt sich die Wahl.
`test_farbschema_skript` vergleicht die drei Kopien; der Rauchtest
drückt den Knopf und prüft, dass die Wahl die nächste Seite überlebt.

**Ein weiteres Land dazu** heißt: eine Zeile in `build_laender.py`
(Name → ISO-Code), Skript laufen lassen, `laender.json` mit committen.
Die Schlüssel der Datei sind dieselben Ländernamen wie in `filters.js`
(`LAENDER`) und in `events.json` – `test_laender_maske` vergleicht die
Listen, damit ein neues Land nicht stillschweigend unter dem Schleier
liegen bleibt.

## Die Tabelle: eine Schrift, eine Zeilenhöhe, die ganze Seite

Nach dem ersten Blick des Nutzers auf die fertige Seite (18.09.2026) sind
fünf Dinge an der Liste geändert worden. Alle fünf sind kleine
Eingriffe mit einer klaren Begründung – und keiner davon sollte
zurückgedreht werden:

1. **Die Knöpfe stehen wieder rechts.** Sie waren nach links gerutscht,
   sobald die Reihe unter den Titel umbrach: Ein einzelnes Flex-Element
   auf einer neuen Zeile beginnt am linken Rand, und
   `justify-content: flex-end` am Kasten gilt nur innerhalb einer Zeile.
   `margin-left: auto` an der Knopfreihe löst beides. Dazu liegen alle
   Knöpfe jetzt in **einer** umbrechenden Reihe (der Teilen-Knopf lag
   vorher darunter) – der blaue Kasten ist damit rund 50 px flacher.

2. **Die E-Mail-Adresse steht nicht mehr im Kopf.** „Abmelden" allein
   sagt, dass jemand angemeldet ist; um welches Konto es geht, steht im
   Abo-Dialog. Nebeneffekt, der den Anstoß gab: Die lange Adresse machte
   die Knopfreihe so breit, dass sie überhaupt umbrach.

3. **Der Untertitel beschreibt die Liste, statt sie zu erklären.**
   „Klicke auf eine Kopfzeile-Filterschaltfläche (▾) …" war ein
   Handbuchsatz für etwas, das man sieht. Jetzt steht dort in einer
   Zeile, was drin ist und dass die Liste wöchentlich neu eingesammelt
   wird.

4. **Ab 901 px ist die Seite genau fensterhoch, und nur die Liste
   scrollt.** Vorher war die Tabelle auf `78vh` begrenzt, die Seite aber
   höher: Wer die Seite statt der Liste scrollte, sah die Liste enden und
   darunter eine leere Fläche. Jetzt ist `body` ein Flex-Container über
   die Fensterhöhe, die Liste nimmt den Rest, und Fußzeile samt
   „Event melden" stehen immer sichtbar unten. Auf dem Handy bleibt der
   Seiten-Scroll – dort steht der Detailbereich unter der Tabelle.

5. **Jede Zeile ist 52 px hoch, überall dieselbe Schrift.** Vorher
   sprangen drei Dinge: Unterzeilen und aufgeklappte Veranstaltungen
   waren kleiner gesetzt (0.82rem), die Längen standen als dunkel
   hinterlegte Marken – die aussahen, als könnte man sie anklicken –,
   und eine Veranstaltung mit 15 Wettbewerben hatte 15 solche Marken in
   einer Zelle und war vierfach so hoch wie jede andere Zeile.
   Stattdessen steht dort jetzt die **Spanne**: „5–51 km". Die einzelnen
   Distanzen sieht man aufgeklappt, eine Zeile je Strecke – Datenregel 1
   bleibt unberührt, das war schon vorher nur Anzeige.

Dazu das **Dezimaltrennzeichen**: im Deutschen ein Komma („42,2 km"), im
Englischen ein Punkt. Alles, was eine Zahl mit Nachkommastelle anzeigt,
geht durch `EF.formatNumber()` in `filters.js` – die Länge-Spalte, die
Entfernung, die Spanne, die Filter-Chips und die deutschen
Kategorie-Labels („Olympische Distanz (51,5 km)"; „70.3" bleibt mit
Punkt, das ist der Markenname). Bewusst **kein** `toLocaleString()`: Das
richtet sich nach der Spracheinstellung des Browsers, nicht nach dem
Umschalter DE/EN der Seite. Und bewusst **nicht** im Dateinamen der
Kalenderdatei bzw. im `eventSlug` – die müssen sprachunabhängig bleiben,
sonst zeigt ein geteilter Link ins Leere.

## „Wir haben dein Event nicht?"

Die Liste kommt aus vier Quellen und ist deshalb **nicht vollständig** –
für Österreich, die Schweiz, Schwimmen und Radrennen ist sie es
ausdrücklich nicht. Ein leerer Filter hat damit zwei mögliche Gründe, und
bis jetzt kannte die Seite nur einen davon:

1. Das Event findet noch nicht statt → **Abo** („Neue Events per
   E-Mail"), es kommt eine E-Mail, sobald es auftaucht.
2. Das Event findet statt, steht aber **nicht in unserer Liste** → dieser
   Weg hier.

Deshalb gibt es jetzt „Wir haben dein Event nicht?" – eine leise Zeile
unter der Liste (immer erreichbar) und ein zweiter Knopf in der Box bei
null Treffern. Beide öffnen denselben Dialog.

**Gefragt wird nur nach der Adresse der offiziellen Seite und dem
Namen**, dazu ein optionaler Hinweis. Das ist Absicht:

- Datum, Strecken, Ort und Sportart holen wir uns von genau dieser
  Seite. Abgetippte Angaben wären eine dritte Datenquelle neben den
  Scrapern und `manual_overrides.json` – und die offizielle Seite
  brauchen wir nach Datenregel 2 ohnehin.
- Je weniger Felder, desto eher wird das Formular auch ausgefüllt.
- Ein fehlendes `https://` ergänzt die Seite selbst; alles ohne Punkt im
  Hostnamen und jedes andere Schema wird abgewiesen – dieselbe Bedingung
  steht in den Security Rules.

Gespeichert wird in der Collection `eventSuggestions`: anonyme Anmeldung
wie bei den Fehlermeldungen (ein offener Schreib-Endpunkt wäre eine
Einladung zum Zuspammen), geschlossene Feldliste, und **niemand kann die
Collection lesen** – nur das Admin-SDK:

```bash
python3 scripts/review_reports.py suggestions --credentials <serviceaccount.json>
python3 scripts/review_reports.py suggestions --from-json export.json   # ohne Key
```

**„Dein Club fehlt?“ (seit dem 16.11.2026)** – derselbe Kasten auf
`clubs.html`, am Rechner rechts unter der Club-Box, auf dem Handy unter
der Liste. Der Dialog fragt einen Link (Webseite, Instagram oder Strava;
`@name` wird zum Instagram-Link), den Namen und – anders als bei den
Events – die **Stadt**, weil ein Instagram-Konto sie selten nennt.
Gespeichert wird in dieselbe Collection `eventSuggestions`, mit „Club: “
vor dem Namen und „Stadt: …“ vorn im Hinweis: keine neue Firestore-Regel,
kein Deploy, und `review_reports.py suggestions` zeigt Events und Clubs
zusammen. Am Rechner steht der Kasten genau neben der zweiten Kartenreihe
und ist so hoch wie sie, die leere Club-Box darüber neben der ersten
(`richteAus()` in `clubs.html`; eine gewählte Club-Box behält ihre Höhe).
Die Club-Box hat keinen eigenen Scrollbalken: Ist die Spalte höher als
das Fenster, wandert sie mit der Seite, bis ihre Unterkante bzw. beim
Hochscrollen ihre Oberkante im Bild ist (`passeSpalte()`).

**Übernommen wird nichts automatisch.** Ein Hinweis von außen ist eine
Adresse, kein Datensatz: erst robots.txt und Nutzungsbedingungen der
Quelle prüfen, dann ein Scraper oder ein Eintrag in
`manual_overrides.json`. Das ist dieselbe Linie wie bei den
Fehlermeldungen – und sie hat denselben Grund (siehe „Datenqualität").

## Ein einzelnes Event teilen

In der Detail-Box steht oben rechts ein Teilen-Knopf. Geteilt werden die
Angaben, die in der Box stehen, **plus ein Link auf genau dieses Event**
– kein PDF und kein Bild. Die Entscheidung, mit Begründung:

- **Der Link ist für den Empfänger mehr wert als ein Dokument.** Wer ihn
  antippt, landet genau bei diesem Event – mit „Zum Kalender
  hinzufügen", der Veranstalter-Seite und der Karte daneben. Ein PDF
  kann das nicht, und es veraltet: Verlegt der Veranstalter das Rennen,
  ist das PDF für immer falsch.
- **`navigator.share()` öffnet den Teilen-Dialog des Geräts.** Damit
  funktionieren WhatsApp, iMessage, Mail, Signal, Notizen und AirDrop
  auf einmal, ohne dass die Seite einen einzigen Dienst kennen muss.
- **Ein PDF bräuchte eine Bibliothek** (jsPDF o. Ä., ~150–400 KB) für
  ein schlechteres Ergebnis. Wo ein PDF wirklich etwas brächte: die
  ganze gefilterte Liste als Saisonplan. Das ist eine andere Funktion,
  und dafür reicht später ein Druck-Stylesheet (`@media print`) – der
  Browser schreibt daraus selbst ein PDF, ohne eine Zeile Bibliothek.
- **Ohne Teilen-Dialog** (Firefox am Rechner, ältere Safari-Versionen)
  wird Text + Link in die Ablage kopiert, mit derselben Kurzmeldung wie
  „Suche mit Freunden teilen".

Geteilt wird zum Beispiel:

```
Kölner TSC Marathons
17.09.2026 · Köln, Deutschland
Laufen / Straße · 42.2 km
https://…/events.html?event=2026-09-17-kolner-tsc-marathons-42-2km-koln
```

**Die Kennung im Link** ist der `eventSlug` – Datum, Name, Maßzahl, Ort,
dieselbe Zeichenfolge, die auch die `.ics`-Datei benennt (und die
`test_scraper_lib.py` gegen `build_ics.py` prüft). Eine laufende Nummer
wäre wertlos: Sie verschiebt sich, sobald ein Event dazukommt oder ein
vergangenes wegfällt – ein geteilter Link zeigte dann auf ein fremdes
Rennen.

Beim Öffnen eines geteilten Links wählt die Liste das Event aus, lässt
die Filter unangetastet (wer ein Event teilt, teilt nicht seine Suche)
und **scrollt auf Handybreite zur Box** – sonst sähe der Empfänger nur
eine Liste. Der Rauchtest prüft genau diesen Rückweg.

## Das Instagram-Konto großer Veranstaltungen (seit 27.10.2026)

Vom Nutzer gewünscht: „die größeren Events mit einem Instagram Account
verknüpfen … das Instagram Logo irgendwo klein hin auf dem Profil von dem
Event … Das muss nicht für jedes Event gemacht werden, aber für die
großen wär das schon gut, die auch einen eigenen Instagram Account
haben.“

**Wie es aussieht**: ein kleines quadratisches Instagram-Zeichen rechts
neben „Zur Veranstalterseite“, in der Box der Liste und der Karte. Es
führt auf `instagram.com/<konto>`; die Beschriftung nennt das Konto
(„@leipzigmarathon auf Instagram“). Das Zeichen ist eingebettet, nichts
wird von Instagram geladen – ein Link überträgt erst etwas, wenn jemand
klickt.

**Woher das Konto kommt** (`scripts/instagram_konten.py`):

1. *Sammeln*: Die eigene Veranstalterseite jedes künftigen Events (nie
   ein Kalenderportal oder Zeitnehmer) wird gelesen, und jedes
   Instagram-Konto, auf das sie verlinkt, landet je Adresse in
   `scripts/instagram_konten.json` – ohne Urteil. Nennt die Unterseite
   keines, wird die Startseite gelesen (der Link steht meist im Fuß).
   robots.txt, höchstens ein Abruf alle 2 s je Host, acht Hosts
   gleichzeitig; jede Seite alle 90 Tage neu, nach einem Fehler nach drei
   Wochen.
2. *Entscheiden* (`event_konto`): Nur ein Konto, dessen Name aus dem
   Namen der Veranstaltung besteht, gilt – mindestens 60 % seiner
   Buchstaben aus Wörtern von Name und Ort, und dazu ein Wort, das die
   Veranstaltung unterscheidet (kein Allerweltswort wie „marathon“,
   kein Vereinskürzel, nicht nur der Ort). Ort plus Veranstaltungswort
   („leipzigmarathon“) reicht auch, ebenso ein Name ganz aus zwei
   Namenswörtern („cityundtrail“).

Das ist zugleich der Filter „nur die großen“: Kleine Vereinsläufe
verlinken das Konto ihres Vereins, und das fällt durch.

| Konto auf der Seite | Veranstaltung | Ergebnis |
|---|---|---|
| `leipzigmarathon` | Leipzig Marathon | ✓ |
| `oetztalerradmarathon` | Ötztaler Radmarathon | ✓ |
| `temposport.einsiedelntriathlon` | Einsiedeln Triathlon | ✓ (unter sieben Konten der Seite) |
| `lsvham`, `tsvpenzberg` | Vereinsläufe | ✗ Verein |
| `alohasport.at` | Welser Halbmarathon | ✗ Agentur |
| `brooksrunning` | Brooks München Marathon | ✗ Sponsor |
| `pitztal` | Pitz Alpine Snow Trail | ✗ Tourismusverband |
| `erlentriathlon` | Einsiedeln Triathlon | ✗ Schwesterrennen |
| `heeslingersc`, `triathlon_club_bremen` | Vereinsläufe | ✗ Kürzel im Rest bzw. „club“ |
| `tgs.hausen`, `otb_osnabrueck` | Volkslauf der TGS Hausen, OTB Silvesterlauf | ✗ nur Kürzel + Ort, der Lauf fehlt |
| `usedom`, `meinmontafon` | Usedom Beach Marathon, Montafon Arlberg Marathon | ✗ Tourismus |
| `sportscheck`, `airportpad` | SportScheck RUN, Airport Run | ✗ Sperrliste (Händler, Flughafen) |

Nach dem ersten vollen Lauf (27.10.2026: 3.766 Seiten, 2.191 mit
Instagram-Link) nahm die Regel 696 Konten an; die Durchsicht aller 696
fand 30 Fehltreffer, daraus wurden die vier unteren Zeilen der Tabelle
(Regel) und die Sperrliste `KEIN_EVENT_KONTO` mit Grund je Konto. Danach
tragen 2.383 Zeilen ein Konto (2.093 sichtbar), 810 verschiedene Konten.

Abkürzungen sieht die Regel nicht (`trailvsb` für den Trail Verbier St
Bernard, `wtcshamburg`). Dafür gibt es den Override
`"instagram": "<konto>"` in `manual_overrides.json`;
`"instagram": null` schaltet ein Zeichen ab.

**Die großen Events sind recherchiert**: Für die 127 Events in
`marketing/instagram/grosse_events.json` (die Liste der Logo-Reels, mit
Starterzahlen und Quellen) gilt das dort eingetragene Konto vor der
Erkennung. Rangfolge: Override, dann diese Liste, dann die Erkennung.

**Ablauf**: Der Wochenlauf fragt vor dem Aufräumen bis zu 400 Seiten in
acht Minuten (neue zuerst), `clean_events.fix_instagram()` setzt danach
das Feld `instagram` an jede Zeile, deren Seite ein Event-Konto nennt,
und nimmt es weg, wenn nicht mehr. Nachschlagen:
`python3 scripts/instagram_konten.py zeigen <Suchwort>`.

## Seitensymbol und Vorschau beim Teilen

`favicon.svg` (498 Byte) ist das Symbol für Tab und Lesezeichen,
`apple-touch-icon.png` (180 × 180) das für den Startbildschirm von iPhone
und iPad. Beide zeigen dasselbe Streckenprofil in der Akzentfarbe
`#2563eb`; das PNG ist randvoll, weil iOS die Ecken selbst rundet, das SVG
bringt seine Rundung mit (`rx="14"`). Bewusst nur drei Linien und ein
Punkt: bei 16 px bleibt von mehr nichts übrig. Das PNG entsteht aus dem
SVG (Chromium, 180 × 180 abfotografiert) – wird das SVG geändert, muss es
neu erzeugt werden.

Vorher gab es gar kein Symbol. Jeder Browser fragt von sich aus
`/favicon.ico` an, und GitHub Pages antwortete darauf mit seiner
404-Seite: leerer Tab, und auf dem Startbildschirm ein Bildschirmfoto der
Seite statt eines Symbols.

Dazu im Kopf aller drei Seiten `description` und die Open-Graph-Angaben
(`og:title`, `og:description`, `og:site_name`, `twitter:card`). „Suche mit
Freunden teilen" verschickt einen Link auf `events.html`; ohne diese
Angaben zeigen WhatsApp, iMessage und Co. nur die nackte Adresse. Seit
dem 21.09.2026 gibt es auch ein `og:image` (`og-image.png`, 1200 × 630,
per Chromium-Screenshot aus einer HTML-Vorlage mit Marke, Sportfarben und
Barlow erzeugt – Illustration statt Foto, wie der Style Guide es
vorsieht); die absolute Adresse im `og:image`-Tag zeigt seit dem Livegang
auf `https://endurance-events.de/og-image.png` und muss bei einem
Domainwechsel in allen drei Seiten mitziehen (das Bild selbst trägt
keine Adresse).

## Livegang und ausgeblendete Zeilen (`pruefung_offen`)

Seit dem 13.10.2026 läuft die Seite auf `endurance-events.de`. Zeilen, die
noch in der Korrekturliste des Nutzers stehen (`scripts/korrekturliste.py
export`: Audit-Meldung ohne Eintrag in `geprueft.json`, vorläufiger
Termin, frühere Prüfung „unklar", exakt doppelte Zeile), tragen in
`events.json` das Feld `pruefung_offen: true`. `clean_events.py` setzt es
als letzten Schritt (`mark_pruefung_offen`, Regel in
`audit_events.offene_pruefungen`), die Seite lädt solche Zeilen nicht
(`EF.loadEvents` → `dropUnchecked`), und `abo_meldung.py` meldet sie
erst per E-Mail, wenn sie freigegeben sind. Die Zeilen bleiben in `events.json` und in `kalender/`;
sobald der Nutzer eine Zeile über `korrekturliste.py import` prüft, fällt
das Feld beim nächsten Aufräumen, und sie ist sichtbar. Ein geschätzter
Termin allein blendet nicht aus (Sternchen reicht,
`audit_events.NUR_HINWEIS`). Beim Livegang waren 1.256 von 6.940 Zeilen
ausgeblendet.

## Tempo der Seite

Die Seite lud spürbar träge – das Aufrufen der Liste ebenso wie jeder
Klick darin. Gemessen wurde mit Playwright unter Handy-Bedingungen
(vierfach gebremste CPU, 1,6 Mbit/s, 150 ms Latenz, Auslieferung mit
gzip wie bei GitHub Pages):

| Weg | vorher | nachher |
|---|---|---|
| `events.html` direkt aufrufen, bis die Liste steht | 3.041 ms | 2.356 ms |
| Startseite → Klick auf „Events" | 2.112 ms | 814 ms |
| Klick auf eine Zeile | 605 ms | 14 ms |
| JavaScript beim Seitenaufruf | + 344 KB Firestore | – |

Fünf Ursachen, fünf Änderungen:

**1. Das Firestore-SDK lud bei jedem Seitenaufruf mit.**
`firebase-firestore-compat.js` ist 344 KB (102 KB gzip) – mehr als App
und Auth zusammen. Gebraucht wird es an genau zwei Stellen, beide sind
Nutzerhandlungen: ein Filterabo speichern und eine Fehlermeldung
abschicken. `auth.js` lädt es jetzt selbst nach
(`ensureDb()`), und `prepareFirestore()` stößt das vorausschauend an,
sobald der Melde-Dialog aufgeht oder die Abo-Box erscheint – beim
Absenden ist dann nichts mehr zu warten.

**2. Die Firebase-Skripte blockierten den Start der Liste.**
Sie standen ohne `defer` vor dem Inline-Skript, und ein klassisches
Skript wartet auf alle davor: `events.json` wurde also erst angefordert,
nachdem eine halbe Megabyte Firebase da war. Jetzt hängt an allen vier
Skripten `defer`. Weil `window.EndauranceAuth` damit später da ist als
das Inline-Skript, gibt es die Warteschlange `window.EE_AUTH_QUEUE`:
Wer zu früh dran ist, legt seinen `onAuthChange`-Listener dort ab,
`auth.js` meldet ihn nach.

**3. Jeder Klick zeichnete die ganze Tabelle neu.**
`render()` baute pro Zeile ein `<tr>`, setzte dessen `innerHTML` (ein
eigener HTML-Parser-Lauf je Zeile), hängte einen eigenen Click-Listener
an und fügte es einzeln ein – bei 4.155 Einträgen viertausendmal alles
davon, und das auch dann, wenn nur eine Zeile ausgewählt wurde. Jetzt
entstehen alle Zeilen als **ein** HTML-String, die Klicks laufen über
**einen** Listener am `<tbody>` (Event-Delegation, die Zeile verrät sich
über `data-idx`/`data-g`). Zwei Folgen davon:

- `waehleZeile()` zeichnet die Tabelle **nicht** neu – eine Auswahl
  hängt nur die Markierung um und füllt den Detailbereich.
- `klappeGruppe()` rührt nur die Zeilen der einen Veranstaltung an
  (`insertAdjacentHTML` bzw. die `.sub-row`-Geschwister entfernen).
  Die Trefferzahl ändert sich dabei ohnehin nicht.

**4. Der Browser maß über 4.000 Zeilen, von denen zwanzig zu sehen sind.**
`tbody tr { content-visibility: auto; contain-intrinsic-size: auto 41px; }`
lässt ihn Layout und Zeichnen für alles überspringen, was gerade nicht
im Bild ist. Das geht nur, weil die Spaltenbreiten fest sind
(`table-layout: fixed`) – sonst müsste er doch jede Zeile ausmessen, um
die Spalten zu verteilen. Ältere Browser ignorieren beide Zeilen.

**5. `events.json` wurde erst am Ende angefordert.**
In `events.html` und `karte.html` steht jetzt ganz oben im Kopf
`<link rel="preload" href="events.json" as="fetch" crossorigin="anonymous">`
– der Download beginnt, bevor der Browser Stylesheet und Skripte
gesehen hat. (Das `crossorigin` muss sein: ohne es passt der
vorgeladene Eintrag nicht zum späteren `fetch()`, und die Datei käme ein
zweites Mal.) Die **Startseite** holt zusätzlich schon einmal
`events.html` und `events.json` per `rel="prefetch"` in den Cache –
niedrige Priorität, läuft erst, wenn die Startseite fertig ist. Deshalb
ist der Klick auf „Events" der Weg, der sich am deutlichsten geändert
hat.

Dazu auf der Karte: Die Popups der ~1.500 Marker entstanden alle sofort,
jedes mit eigenem `linkTo()`-Aufruf. `bindPopup()` nimmt auch eine
Funktion – der Inhalt entsteht jetzt beim Öffnen, und der Link trägt
dadurch sogar die Filter von genau diesem Moment.

Den größeren Teil bringt aber das **Bündeln der Marker**: Statt 1.486
Markern liegen bei Blick auf ganz D/A/CH nur noch 6 Zeichen im DOM.
Gemessen unter Handy-Bedingungen (4× gebremste CPU, 390 px, zwei Läufe
je Fall):

| | mit Bündeln | ohne |
|---|---|---|
| Laden bis zum ersten Marker | 727 / 1.511 ms | 2.000 / 2.437 ms |
| Umkreis 200 km um Stuttgart setzen | 374 / 429 ms | 809 / 885 ms |
| Marker im DOM | 7 | 539–1.486 |

Gemessen wurde mit derselben Seite: Der Fall „ohne" entsteht, indem man
`leaflet.markercluster.js` blockiert – dann greift der Rückfall auf
`L.layerGroup()`. Bei den geplanten >20.000 Events wächst der Unterschied
mit.

## Vorbereitung auf über 20.000 Events

Geplant ist ein großer Datenlauf mit **über 20.000 Events**. Ob die Seite
das trägt, war bisher geschätzt – jetzt ist es gemessen.
`scripts/bench_frontend.py` baut dafür einen synthetischen Datenstand
(die echten Events mehrfach, mit verschobenen Jahren, anderen Namen und
teils anderen Orten) und misst beide Stände unter denselben
Handy-Bedingungen wie oben: 4× gebremste CPU, 1,6 Mbit/s, gzip.

```bash
python3 scripts/bench_frontend.py               # heute + 5-facher Stand
python3 scripts/bench_frontend.py --faktor 10   # ~41.000 Events
```

Die echte `events.json` fasst das Skript nie an und prüft das am Ende
auch nach (einmal ist genau das schiefgegangen: der Messordner entstand
mit *Hardlinks*, und `open(..., "w")` traf dieselbe Inode).

### Gefunden: nicht die Datei war das Problem, sondern der DOM

Mit 20.770 Events lagen **alle** Zeilen im DOM: 317.913 Knoten, 12,2 MB
HTML. Und weil jede Änderung die Tabelle neu baut, kostete danach
*jeder* Handgriff Sekunden:

| 20.770 Events, Handy-Bedingungen | alle Zeilen im DOM | nur ein Fenster |
|---|---|---|
| bis die Liste steht | 8.559 ms | **6.272 ms** |
| Zeilen im DOM | 20.762 (317.913 Knoten, 12,2 MB) | **201 (3.195 Knoten, 0,2 MB)** |
| Zusammenfassen an | 8.203 ms | **237 ms** |
| Zusammenfassen aus | 5.217 ms | **135 ms** |
| nach Name sortieren | 4.580 ms | **742 ms** |
| Filter zurücksetzen | 4.404 ms | **145 ms** |
| Zeile auswählen | 350 ms | **44 ms** |
| Stadt/Ort-Panel öffnen | 4.691 ms | **357 ms** |

Auch beim heutigen Stand (4.154) ist der Unterschied deutlich:
Sortieren 982 → 137 ms, Zusammenfassen 758 → 89 ms, Filter zurücksetzen
736 → 53 ms.

**Das Fenster** (`FENSTER_SCHRITT = 200`, `zeigeMehr()` in
`events.html`) zeichnet nur die ersten 200 Einträge und hängt beim
Scrollen den nächsten Schub an – dieselbe Linie wie `klappeGruppe()`:
anhängen statt neu zeichnen. Wichtig dabei:

- **Gefiltert und sortiert wird weiter über alle Events.** Nur das
  Zeichnen ist begrenzt; die Trefferzahl nennt unverändert die volle
  Zahl („20.762 von 20.762 Events"). Der Rauchtest prüft genau das.
- Unter der letzten Zeile steht ein **Knopf** („Weitere 200 von 3.946
  anzeigen"). Beim Scrollen lädt der nächste Schub von selbst nach –
  der Knopf ist für die Tastatur, für Screenreader und weil die Zahl
  ehrlich sagt, wie viel noch kommt.
- **Mit der Tastatur** holt ↓ am unteren Rand des Fensters den nächsten
  Schub (`nachbarZeile()`), und `End` führt ans Ende des Geladenen. Ohne
  das wäre per Tastatur nur die erste Seite erreichbar.
- `idxZuGruppe` wird für **alle** Gruppen gefüllt, nicht nur für die
  gezeichneten: ausgewählt sein kann auch eine Strecke, die noch nicht
  im DOM steht.
- `content-visibility: auto` bleibt – es spart das Zeichnen der Zeilen
  im Fenster, die gerade nicht im Bild sind.

### Bleibt: die Datei selbst

Nach dem Fenster sind von den 6.272 ms noch **5.405 ms `events.json`**
(827 KB gzip, davon der größte Teil Download bei 1,6 Mbit/s). Das ist
der nächste Schritt, und die Varianten sind durchgerechnet (20.770
Events, gzip-Stufe 6):

| Format | roh | gzip |
|---|---|---|
| wie heute (`indent=2`) | 7,5 MB | 834 KB |
| ohne Einrückung | 6,4 MB | 812 KB |
| + leere Felder weg, `datum_ende` nur wenn mehrtägig | 5,9 MB | 799 KB |
| + Koordinaten auf 4 Stellen (11 m) | 5,8 MB | 747 KB |
| + kurze Schlüssel (`n`, `o`, `d`, …) | 4,5 MB | 714 KB |
| **Spalten-Arrays** (ein Array je Feld) | 3,9 MB | 516 KB |
| **Spalten-Arrays + Wörterbuch** für wiederkehrende Werte | 2,0 MB | **300 KB** |

Die Lehre daraus: Kürzere Schlüssel bringen fast nichts – gzip frisst
Wiederholungen ohnehin. Was wirklich zählt, ist die **Struktur**: ein
Array je Feld, und für Felder mit wenigen verschiedenen Werten (`land`,
`art1`, `art2`, `standort`, `veranstalter_url`) ein Wörterbuch plus
Zahlen-Indizes. 300 statt 827 KB heißt bei 1,6 Mbit/s rund 1,5 s statt
4,1 s.

**Der Weg – gebaut am 22.09.2026** (die Messung dazu steht darunter):

1. `events.json` bleibt **die Quelle**: lesbar, einzeln diffbar – der
   wöchentliche Commit muss durchsehbar bleiben. Scraper,
   `clean_events.py`, `manual_overrides.json`, `build_ics.py` und
   `review_reports.py` arbeiten weiter darauf.
2. Ein neues `scripts/build_web_data.py` erzeugt daraus die kompakte
   Fassung (`events.web.json`) – genau wie `build_ics.py` den Ordner
   `kalender/` erzeugt.
3. Die kompakte Datei wird **nicht committet**, sondern im
   Pages-Workflow vor dem Upload erzeugt. Sonst stünde in jedem
   wöchentlichen Commit ein 2-MB-Klotz, der sich komplett ändert, sobald
   ein Event dazukommt.
4. `filters.js` bekommt den Dekodierer (beide Seiten brauchen ihn), und
   der Loader versucht zuerst die kompakte Datei und **fällt auf
   `events.json` zurück**, wenn sie fehlt – damit `python3 -m
   http.server` lokal unverändert funktioniert.
5. Die CI prüft den Rückweg: `build_web_data.py` erzeugen, dekodieren,
   mit `events.json` vergleichen. Ein Format, das beim Dekodieren etwas
   verliert, fällt sofort auf.

So ist es gebaut: `scripts/build_web_data.py` (`kodieren()`/`dekodieren()`,
Format `endurance-web-1`: `felder`, je Feld ein Wörterbuch `werte` und
ein Index-Array `zeilen`, Index -1 = Feld fehlt – null bleibt ein Wert,
der Rückweg ist damit auch für „Feld fehlt“ gegen „Feld ist null“
verlustfrei), `EF.decodeWebData()` und `EF.loadEvents()` in `filters.js`
(Liste, Karte und Startseite laden über denselben Aufruf; `stand` kommt
aus der Datei – der Tag des letzten Datencommits, den der Workflow per
`git log` einträgt – sonst aus dem Last-Modified-Header), der Schritt
„events.web.json erzeugen“ in `pages.yml` (mit `fetch-depth: 0`, sonst
stünde der Deploy-Tag als Stand), `events.web.json` in `.gitignore`,
`test_web_data` in `test_scraper_lib.py` (Rückweg in Python UND mit dem
echten Dekodierer in node über den ganzen Bestand) und im Rauchtest die
Prüfung des Rückfalls: ohne die Datei lädt die Liste dieselbe Trefferzahl
aus `events.json`. Der Rauchtest und `bench_frontend.py` erzeugen die
Datei selbst (`--ohne-web` misst den alten Weg). Die `preload`-Zeile
zeigt auf `events.web.json`; lokal ohne die Datei ist das eine 404 in der
Konsole und sonst nichts.

Gemessen am 22.09.2026, Handy-Bedingungen wie oben (4× gebremste CPU,
1,6 Mbit/s, gzip), `bench_frontend.py --faktor 5` gegen `--ohne-web`:

| | `events.json` (alter Weg) | `events.web.json` |
|---|---|---|
| heutiger Stand (3.861 Events), gzip | 155 KB | **116 KB** |
| heutiger Stand, bis die Liste steht | 3.035 ms | 3.086 ms |
| 5-facher Stand (19.305 Events), gzip | ~830 KB | **249 KB** |
| 5-facher Stand, bis die Liste steht | 6.974 ms | **3.749 ms** |
| davon Datei (Netz + Parse) | – | 2.797 ms |

Beim heutigen Stand ändert sich nichts Messbares (die Datei ist so oder
so klein gegen die Skripte), beim großen Stand halbiert sich die
Ladezeit. Was bleibt, sind die 1,6 s bis DOMContentLoaded (Skripte und
Stylesheets) und das Parsen; das Sortieren nach Name (1,5 s bei 19.305
Events) ist der nächste Posten, falls er je stört.

Erst wenn das nicht mehr reicht (deutlich über 40.000 Events), lohnt das
Aufteilen nach Jahr mit Nachladen beim Filtern – das kostet die
Filterlisten ihre Vollständigkeit und ist deshalb der schwerere
Eingriff.

Kleinigkeit am Rande: Ein `favicon.ico` gibt es nicht, jeder
Seitenaufruf holt sich dafür eine 404.

## Clubs: Run Clubs, Social Rides, Schwimm-Treffs (seit 19.10.2026, live seit 04.11.2026)

Vom Nutzer gewünscht: „Falls der User mal an einem Wochenende in Hamburg
ist, sieht er auf meiner Karte, wo am Wochenende überall Run Clubs oder
Cycling oder Swim Clubs starten." Navigation überall: **Events – Clubs –
Karte**.

| Datei | Zweck |
|---|---|
| `clubs.json` | die Clubs, von Hand recherchiert, jede Angabe mit Beleg (`quelle`) |
| `clubs.js` | Termine aus der Regel, Stufe aus dem Tempo, Detail-Box, Kalender (.ics mit RRULE) – geteilt von `clubs.html` und `karte.html` |
| `clubs.css` | Club-Box, Kacheln der Liste, Schalter und Marker der Karte |
| `clubs.html` | die Liste: Suche, Sportart, Wann (Heute/Morgen/Wochenende/7 Tage), Stadt, Stufe, nur kostenlos – alles in der Adresse (`?art=Laufen&wann=wochenende&club=<id>`) |
| `karte.html` | Schalter **Events / Clubs / Beide** (`?ebene=`), bei Clubs dazu „Wann" (`?wann=`); Clubs sind Quadrate in der Sportfarbe, je Stadt gebündelt bis Zoom 11 |

**Der nächste Termin wird ausgerechnet, nie eingetragen.** `clubs.json`
trägt nur die Regel; so ist der Termin nie veraltet. Ein Club folgt auf
der Karte den Event-Filtern, die für einen Treff etwas bedeuten
(Sportart – Triathlon zeigt alle drei –, Land, Ort, Suche, Umkreis,
Datum/Zeitraum).

**Stufe aus dem Tempo** (wenn die Quelle keine nennt, `STUFEN_GRENZEN`
in `clubs.js`):

| Sportart | Anfänger | Mittel | Fortgeschritten |
|---|---|---|---|
| Laufen (min/km) | langsamer als 6:00 | 5:00–6:00 | schneller als 5:00 |
| Rad (km/h) | unter 25 | 25–30 | über 30 |
| Schwimmen (min/100 m) | langsamer als 2:15 | 1:45–2:15 | schneller als 1:45 |

### Format eines Eintrags

```json
{
  "id": "hamburg-beispiel-run-club",          // a-z, 0-9, -
  "name": "…", "art": "Laufen",              // Laufen | Fahrrad | Schwimmen
  "stadt": "Hamburg", "land": "Deutschland",
  "treffpunkt": "…", "lat": 53.55, "lon": 9.99,   // Koordinaten des TREFFPUNKTS
  "termine": [
    {"rhythmus": "woechentlich", "wochentag": 2, "uhrzeit": "19:00"},          // 1 = Mo … 7 = So
    {"rhythmus": "zweiwoechentlich", "wochentag": 6, "uhrzeit": "09:00", "ab": "2026-10-03"},  // ab: ein bekannter Termin
    {"rhythmus": "monatlich", "wochentag": 7, "uhrzeit": "10:00", "nter": 1}  // 1.–4., -1 = letzter
  ],                                          // je Einheit optional: bezeichnung, distanz_km, pace
  "distanz_km": [8, 10], "dauer_min": 60,
  "pace": {"von": "5:30", "bis": "6:30"},     // Rad: Zahlen in km/h; Schwimmen: min/100 m
  "stufen": ["anfaenger", "mittel"],          // nur wenn die Quelle es sagt
  "kosten": {"gratis": true, "betrag_eur": null, "text": null},
  "anmeldung": "nein",                        // nein | empfohlen | pflicht; dazu anmeldung_ueber
  "webseite": "https://…", "instagram": "https://…", "strava": "https://…",
  "sprachen": ["de", "en"],
  "merkmale": ["kaffee"],                     // anfaengerfreundlich, mehrere_gruppen, no_drop, kaffee, gepaeck, dusche, frauen
  "rad_typ": "Rennrad", "schwimm_ort": "Freiwasser",
  "saison": {"von": "05-01", "bis": "09-30"}, "ausfaelle": ["2026-12-24"],
  "pause": {"bis": "2027-04-01", "hinweis_de": "Winterpause"},   // optional, ohne bis = Neustart offen
  "beschreibung_de": "…", "beschreibung_en": "…",
  "quelle": ["https://…"], "geprueft": "2026-10-19",
  "zuletzt_aktiv": "2026-10-12"               // optional: jüngster Beleg, dass der Club noch trifft
}
```

**Ohne Preis ist ein Club kostenlos** (vom Nutzer am 30.11.2026: „solange wir
nirgendwo einen Preis finden dann sind alle Clubs kostenlos“): Fehlt `kosten`
(oder steht dort weder Betrag noch Text noch `gratis: false`), zeigt die Seite
„Kostenlos“, und der Filter „Nur kostenlos“ nimmt den Club mit
(`istGratis()` in `clubs.js`). Wer einen Preis findet, trägt ihn ein.

**Nur lebendige Clubs** (vom Nutzer am 26.10.2026: „Ich will nicht schlechte
Clubs drinnen haben die seit 2 Jahren inaktiv sind … eher auf Qualität gehen“):
Ein neuer Club kommt nur hinein, wenn ein Beleg aus den letzten Monaten zeigt,
dass er noch trifft (Beitrag, Strava-Termin, Ankündigung). Den Tag dieses
Belegs trägt `zuletzt_aktiv`. **Eine Winterpause ist keine Inaktivität**
(Nachtrag des Nutzers am selben Tag): Ein saisonaler Club mit Beleg aus
seiner Saison kommt hinein, mit `saison` oder `pause`. **Inaktivität allein
löscht nichts**: Clubs ohne aktuellen Beleg stehen in
`scripts/clubs_kandidaten.json` (`letzter_beleg`, `geprueft`) und werden
weiter geprüft, ob sie wieder treffen – jede Woche, nach zwei Jahren ohne
Lebenszeichen nur noch vierteljährlich (`clubs_instagram.faellig()`; das
Instagram-Auslesen nimmt ihre Handles mit). Fundstellen aus Suchverzeichnissen (z. B.
runningclubnearme.org, eine Meta-Suche über Google/Instagram/Meetup) sind nur
Hinweise – übernommen wird nichts von dort, jeder Club wird an seiner eigenen
Quelle geprüft.

**Pausierte Clubs** (seit dem 20.10.2026, vom Nutzer: „grau hinterlegen
und mit Pausiert markieren, damit die Leute sehen, dass die im Frühjahr
wieder starten"): Ein Club ist pausiert, wenn heute außerhalb seiner
`saison` liegt oder eine `pause` läuft (`EC.pausiert()`); bis zum Neustart
(`pause.bis`, einschließlich ab da) gibt es keine Termine. Die Liste zeigt
ihn grau am Ende mit „Pausiert · wieder ab …“ (ohne `bis`: „Neustart noch
offen“), die Box „Pausiert / Wieder ab …“, die Karte ein graues Quadrat.
In der Korrekturliste steht die Spalte „Pause“ („pausiert“, „pausiert bis
2027-04-01 (Winterpause)“).

**Instagram der Clubs automatisch** (seit dem 26.10.2026, vom Nutzer:
„Wir müssen unbedingt die Sachen auf Instagram auch automatisch auslesen!“):
Montags um 05:17 UTC holt der Job `clubs-instagram` in `instagram.yml`
über Metas **Business Discovery** die öffentlichen Beiträge der letzten 21
Tage aller Club-Profile aus `clubs.json` (`scripts/clubs_instagram.py`,
eine Anfrage alle 15 s, Pause bei Rate-Limit) und legt Texte und Bilder
unausgewertet auf den Branch `daten/clubs-instagram`. Die wöchentliche
Claude-Aufgabe („Strava-Clubs auslesen“, montags) liest Strava UND diesen
Branch und trägt Termine ein – wie bei einem Bildschirmfoto. Nur Business-
und Creator-Konten liefern etwas; private Profile stehen im Bericht unter
`fehler`. Voraussetzung (einmal, Nutzer): Facebook-Seite mit verknüpftem
Instagram-Konto, in der Meta-App Facebook Login mit `instagram_basic`,
`instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`,
dann `scripts/instagram_fb_einrichten.sh` in der Cloud Shell (Secret
`instagram-fb-token`, Seiten-Schlüssel ohne Ablauf). Der Zeitplan wirkt
erst, wenn `instagram.yml` auf `main` steht.

`test_clubs` (in `test_scraper_lib.py`) prüft jeden Eintrag (Pflichtfelder,
Wochentag des `ab`-Datums, Uhrzeit, Tempo-Format, Koordinaten in D/A/CH,
Beleg) und rechnet `clubs.js` an festen Daten nach; der Rauchtest
(`pruefe_clubs`) öffnet Liste und Karte.

### Vorschau und Launch

**Launch am 04.11.2026** (vom Nutzer: „So, wir pushen jetzt auch die Clubs
auf Live … ‚Coming soon‘ … zu einem ‚new‘“): Clubs-Branch in den
Entwicklungs-Branch gemerged, Vorschau (`vorschau.yml`,
`vorschau-sperre.js`, die Schritte in `pages.yml`, `Disallow: /vorschau/`)
entfernt, Menüpunkt „Clubs“ mit Schildchen „new“ (`.nav-neu`), `clubs.html`
in der Sitemap. Was unten über die Vorschau steht, ist Geschichte.

Die Clubs entstehen auf dem Branch `claude/clubs-feature-map-kycnmi`,
die Live-Seite bleibt auf `claude/endurance-events-website-v1wruf` und
nimmt weiter jede schnelle Korrektur an. Der Clubs-Branch holt sie per
Merge nach.

- **Vorschau**: `pages.yml` checkt bei jedem Deploy den Clubs-Branch nach
  `vorschau/` aus (Daten vom Live-Stand, `noindex`, `robots.txt` sperrt
  `/vorschau/`, `stats.js` zählt dort nicht). Ein Push auf den
  Clubs-Branch stößt den Deploy über `vorschau.yml` an. Adresse:
  `https://endurance-events.de/vorschau/clubs.html`.
- **Launch**: Clubs-Branch in den Entwicklungs-Branch mergen; danach die
  beiden Vorschau-Schritte in `pages.yml`, `.github/workflows/vorschau.yml`
  und `Disallow: /vorschau/` in `robots.txt` entfernen; die Cloud Function
  neu deployen (`firebase deploy --only functions` – `STATS_SEITEN`
  kennt `clubs` erst damit, vorher verwirft sie die Aufrufe der
  Clubs-Seite still).

## Blog (seit 04.11.2026, live)

Vom Nutzer gewünscht: „neben der Karte einen Reiter für unsere
Blogeinträge … Der Reiter soll einfach ‚Blog‘ heißen. Hier sammeln wir dann
alle Blogeinträge.“ Gebaut auf dem Clubs-Branch; **am 04.11.2026 vorab live geschaltet** (vom
Nutzer: „Ja, bitte veröffentliche den Blog“ – damit Google die Beiträge
früh findet), die Clubs folgten am selben Abend. Beide
Branches tragen dieselben Blogdateien; der einzige Unterschied ist der
Menüpunkt „Clubs“ (live mit Schildchen „coming soon“ – `blog.html` und
`build_blog.py` lassen ihn dann beim Sprachwechsel in Ruhe).

- **Navigation**: „Blog“ steht in jeder Seite hinter „Karte“ (Startseite,
  Liste, Clubs, Karte, Dashboard, Blog). Damit vier Menüpunkte auf dem
  Handy neben der Marke Platz haben, sind Marke und Menüschrift bis 440 px
  etwas kleiner (`site.css`); vorher rutschte das Menü in eine eigene Zeile.
- **`blog.html`** zeigt die Beiträge aus **`blog.json`** als Kacheln
  (neueste zuerst): `slug`, `titel`, `teaser`, `datum`, `sportart`,
  `kategorie`, `lesezeit_min`, `bild`, `bild_klein`, `bild_alt`.
- **Jeder Beitrag ist eine eigene Seite** `blog/<slug>.html`, damit
  Suchmaschinen ihn finden (Titel, Beschreibung, Open Graph, `canonical`,
  JSON-LD `BlogPosting`). Die Seite wird von **`scripts/build_blog.py`**
  erzeugt – aus dem Eintrag in `blog.json` und dem Text in
  **`scripts/blog_texte/<slug>.html`** (nur der Inhalt, ohne Kopf).
  Kopfzeile, Kopf-Skripte und `?v=`-Stempel übernimmt das Skript von
  `blog.html`, mit Pfaden eine Ebene höher; `stamp_assets.py` ruft es nach
  dem Stempeln auf. Erzeugte Seiten nicht von Hand ändern.
- **Neuer Beitrag**: Eintrag in `blog.json`, Text nach
  `scripts/blog_texte/<slug>.html`, dann `python3 scripts/build_blog.py`.
  Bilder nur mit freier Lizenz und Namensnennung (`bild_nachweis` in
  `blog.json`, HTML erlaubt – steht unter dem Titelbild; das Bild selbst
  gehört NICHT in den Text, die Seite setzt es als Titelbild); Bildregel
  des Nutzers (keine Einzelpersonen, keine erkennbaren Gesichter).
- **Ton** (04.11.2026, vom Nutzer: „Wir wollen den Leuten keine Angst machen sondern sie zum laufen motivieren!“): keine Angstthemen – keine Herzstillstand-, Ertrinkungs- oder Verletzungsstatistiken als Aufhänger, keine Warnkästen, keine Haftungsfloskeln. Sicherheitswissen positiv formulieren („so startest du gut vorbereitet“); ein Arztbesuch höchstens als kurzer, freundlicher Satz.
- **Lesbarkeit** (04.11.2026, vom Nutzer: „Generell muss nicht alles wissenschaftlich bewiesen sein … nur bei Schlüsselthemen ist es wichtig um Glaubwürdigkeit zu schaffen. Die Texte sollen auch nicht allzu wissenschaftlich sein“): Ergebnis statt Studiendesign (keine Teilnehmerzahlen, Konfidenzintervalle, „Meta-Analyse aus 27 Studien“), praktische Tipps vorn. **Seit dem 20.11.2026 vom Qualitätsanspruch (nächster Punkt) abgelöst**, wo er „kurze Sätze“ und „lockere Themen ohne Fußnoten“ sagte.
- **Qualitätsanspruch** (20.11.2026, vom Nutzer: „Kannst du in die Blog Beiträge bitte immer schon viel Aufwand/Arbeit reinstecken. Das soll nicht so klingen als wäre es von einem 5 Klasseleute geschrieben. Das soll schon alles fundiert sein. Aber nicht zu wissenschaftlich.“): Maßstab ist ein gutes Fachmagazin für Hobbysportler. Vor dem Schreiben vier bis sechs seriöse Quellen lesen; jeder Abschnitt erklärt das Warum, dann die Praxis, mit konkreten Zahlen, Einsteiger/Fortgeschrittene, typischen Fehlern; Fachbegriffe erlaubt und erklärt; Fließtext statt Tipps-Liste; jede Zahl und Wirkungsaussage mit Fußnote, **auch bei Praxis-Themen (L)**; kein Sammelsatz „Alle Tipps sind Erfahrungswerte“. Länge (vom Nutzer: „nicht länger als 5-8min Lesezeit“): Ratgeber 1.000–1.600 Wörter, Events 900–1.600, Wissenschaft 1.300–1.600 – nie über 1.600 (8 Min.). Die Punkte (seit dem 07.12.2026 acht) stehen in `scripts/blog_themen.md` (die Blog-Aufgabe liest sie vor jedem Beitrag; sie gehen ihrem Auftrag vor). **`test_blog` prüft jeden Beitrag ab dem 21.11.2026** (`build_blog.QUALITAET_AB`): Mindestwörter und -quellen (`MINDESTENS`: Ratgeber 1.000/3, Kategorie „Events“ 900/0, Serie Wissenschaft 1.300/8), höchstens 1.600 Wörter (`HOECHSTENS_WOERTER`), Lesezeit = Wörter ÷ 200 (±1), englische Fassung mindestens 85 % so lang, jede Fußnote mit Quelle und jede Quelle zitiert, kein Erfahrungs-Sammelsatz. Übersicht: `python3 scripts/build_blog.py --qualitaet`. Die 13 Beiträge davor bleiben unangetastet (alle kürzer).
- **Flüssig lesbar** (07.12.2026, vom Nutzer: „Die Blogs müssen bisschen flüssiger geschrieben werden. Ich finde die lesen sich noch zu schwer“): Schwer machte die Beiträge nicht die Satzlänge (im Schnitt 13–15 Wörter), sondern der Berichtston – fast jeder Absatz begann mit der Quelle („Die Fachgesellschaft X empfiehlt …“, „Eine Übersichtsarbeit fand …“). Jetzt: die Sache zuerst, die Quelle in die Fußnote, höchstens ein, zwei Studien als kleine Geschichte, Absätze vom Leser aus, Verben statt Substantivketten, ein Gedanke je Satz, höchstens zwei Zahlen je Absatz, Vorlesetest. Punkt 8 in `scripts/blog_themen.md` (mit Vorher-nachher-Beispiel); kein Test, das prüft die Selbstprüfung.
- **Suche** (20.11.2026, vom Nutzer: „Bei der Seite https://endurance-events.de/blog.html sollte es auch ein Suchfeld geben, wo man nach Blogs (also Stichwörtern) suchen kann“): Suchfeld über den Chips in `blog.html`. Gesucht wird in Titel und Teaser (aus `blog.json`) UND im ganzen Text beider Sprachen aus **`blog-suche.json`** – erzeugt von `build_blog.py` (Text bis zum Abschlusskasten, ohne Fußnotenzeichen und Quellenliste, ~50 KB gezippt), committet, von `test_blog` über `veraltet()` aktuell gehalten, erst beim ersten Antippen des Feldes geladen. Jedes Wort muss vorkommen; Treffer im Titel zählen sechsfach, im Teaser dreifach, im Text einfach, bei Gleichstand der neuere Beitrag zuerst. Umlaute in beiden Schreibweisen („Kälte“ = „Kaelte“). Beim Suchen gibt es keinen Aufmacher, jede Kachel trägt einen Satzausschnitt mit dem markierten Wort, darüber „3 Beiträge zu „Kälte““; ohne Treffer „Kein Beitrag zu „…“ – versuch ein anderes Stichwort.“ Suche und Chips wirken zusammen; `?q=` in der Adresse (teilbar), Escape und ✕ leeren. Gezählt wird die Blog-Suche NICHT (die Statistik nennt nur die Suche der Event-Liste; sonst müsste die Datenschutzerklärung mit). Rauchtest `pruefe_blog_suche` (sucht sich ein Wort, das nur im Text genau eines Beitrags steht).
- **Serie Wissenschaft** (20.11.2026, vom Nutzer: „Man kann mal als Abwechslung einen Wissenschaftlichen Blog hinzufügen wo man wirklich genau auf die Biologie und Ausdauer vom laufen eingeht. Aber das ist dann eine andere Serie.“): alle zwei Wochen donnerstags (Typ W in `blog_themen.md`, jede vierte Zeile; erste am 03.12.2026: Mitochondrien und Kapillaren). In `blog.json` `"serie": "wissenschaft"` → Etikett „Wissenschaft“/„Science“ in der Akzentfarbe neben der Sportart (Übersicht, Beitrag, „Weitere Beiträge“), Hinweis über dem Inhaltsverzeichnis mit Link auf `blog.html?serie=wissenschaft`, JSON-LD `articleSection`, und in der Übersicht ein Chip „Wissenschaft“ hinter den Sportarten (erscheint erst mit dem ersten Beitrag der Serie; ein Filter wählt Sportart ODER Serie). Die Namen stehen in `build_blog.SERIEN` und `SERIEN`/`I18N.serie` in `blog.html` – `test_blog` vergleicht sie und baut einen Beitrag probeweise als Serie. Eine weitere Serie: Eintrag in beiden, CSS `.blog-tag.serie-<name>`.
- **Montags und donnerstags ein neuer Beitrag** (04.11.2026, erst nur montags, gleich darauf „2x in der Woche … Donnerstag und Montag“): Themenplan in `scripts/blog_themen.md` (Typ Q/L/E), die geplante Aufgabe „Blog-Artikel am Montag und Donnerstag“ (seit dem 20.11.2026 **nachts um 01:23 Berlin**, vorher 06:37 – vom Nutzer: „Wir haben am Ende der Woche immer noch sehr viele Token offen. Da kannst du nachts einmal eine aktuelle Sitzung für den Blog Eintrag aufbrauchen.“; sie hat damit Stunden für Recherche und Text, der Beitrag ist morgens live) schreibt das oberste offene Thema, hakt es ab und pusht auf die Live-Branches (`claude/endurance-events-website-v1wruf` und `claude/website-access-9d9tg1`, derselbe Commit).
- **Quellen** (04.11.2026, Wunsch des Nutzers: „sehr gut recherchieren … schön zitieren … nur aus seriösen Quellen“): Jede Aussage, die man nachprüfen muss, trägt eine Fußnote `<sup class="q"><a href="#qN">[N]</a></sup>`, am Ende steht `<section class="beitrag-quellen">` (NACH dem Abschlusskasten, damit sie nicht ins Inhaltsverzeichnis rutscht) mit Abrufdatum. Nur Verbände, Behörden, Rettungsorganisationen, Fachgesellschaften und begutachtete Studien; jede Studie über Europe PMC (Titel, Band, Seiten, Abstract) gegengeprüft, jede Verbandsstelle im Wortlaut gelesen. Was nur Erfahrung ist, sagt der Text auch so. Titelbilder liegen in `bilder/blog/` (aus dem Instagram-Pool `marketing/instagram/hintergruende/`, Nachweis in `blog.json`).
- **Magazin-Aufbau** (04.11.2026, Vorlagen des Nutzers: ahotu Magazin,
  Spartan Life, STYRKR Hub): Die Übersicht hat einen **Aufmacher** (der
  neueste Beitrag über die ganze Breite, Bild und Text nebeneinander), die
  übrigen als Kacheln mit dem Sportart-Etikett AUF dem Bild, darüber
  **Sportart-Chips** (erst ab zwei Sportarten, `?sportart=` in der Adresse)
  und darunter ein Navy-Band zum E-Mail-Abo. Der Beitrag beginnt mit dem
  **Titelbild, Titel darauf** (Verlauf in Navy; bis 900 px steht der Titel
  unter dem Bild), dann Lead mit Signal-Strich, **Inhaltsverzeichnis** (ab
  drei Zwischenüberschriften, Anker aus den `h2` des Textes, der
  Abschlusskasten `beitrag-cta` zählt nicht), Text, **Teilen** (Teilen-
  Dialog, sonst Link kopieren), **Weitere Beiträge** (bis drei, gleiche
  Sportart zuerst) und ein dünner **Lesefortschritt** oben am Rand.
- **Sprache – jeder Beitrag deutsch UND englisch** (seit dem 10.11.2026,
  vom Nutzer gewählt: „Alles auf Englisch“; vorher waren die Beiträge nur
  deutsch und `blog.html` sagte das auf Englisch):
  - **Englischer Text** in `scripts/blog_texte/en/<slug>.html` – derselbe
    Aufbau, dieselben Klassen und Fußnoten (`aria-label="Source N"`,
    Überschrift „Sources“, „All sources accessed on …“). Links auf
    `../events.html`/`../karte.html` schreibt man wie im deutschen Text,
    `build_blog.py` setzt sie für die zweite Ordnerebene um; Verweise auf
    andere Beiträge stehen ohne Pfad (`tapering.html`) und zeigen damit auf
    deren englische Fassung. Britisches Englisch, du → you, Event- und
    Verbandsnamen im Original, Suchbegriffe in `?s=` deutsch (die Namen in
    der Liste sind es), Bedienelemente wie auf der englischen Seite („Place
    & radius“, „Date“, „Category“).
  - **Neu schreiben, nicht übersetzen** (vom Nutzer am 10.11.2026 nach der
    ersten Fassung: „Irgendwie ist es noch nicht ganz flüssig geschrieben.
    Man könnte auch bisschen die Überschriften spannender machen.
    ‚Tapering: Slow is smooth and smooth is fast‘ for example … intensiver
    gestalten“): Die englische Fassung klingt wie ein englischer Laufblog –
    Kurzformen (you'll, don't), wechselnde Satzlängen, Bilder statt
    Satzbau-Kopie („cashes in on all your hard work“, „Taper madness is
    real“), jede Zwischenüberschrift ein kleiner Haken statt einer
    Etikette, Schluss „The bottom line“. Der TITEL ist eine eigene Pointe
    mit Doppelpunkt, nicht der übersetzte deutsche („Tapering: train less,
    race faster“, „Finish the year strong: the best New Year's Eve
    races“, „Ride or race? Find the cycling event that's right for you“).
    **Die Pointe muss zum Inhalt passen**: „Slow is smooth, and smooth is
    fast“ stand bis zum 11.11.2026 über dem Tapering-Beitrag und ist
    zurückgenommen (vom Nutzer: „passt beim tapering nicht. Weil man soll
    ja nur reduzieren und nicht langsam laufen“) – beim Tapering sinkt
    der Umfang, das Tempo bleibt. Ein Spruch, der gut klingt, aber das
    Falsche sagt, ist schlechter als ein schlichter Titel. Der Spruch ist
    für einen Zone-2-Artikel vorgemerkt (vom Nutzer, `blog_themen.md`,
    Do 03.12.2026) – dort stimmt er.
    Inhalt, Zahlen, Fußnoten und Links bleiben exakt die des deutschen
    Textes – nur die Sprache ist frei.
  - **Keine ausgedachten Vergleiche – in beiden Sprachen** (vom Nutzer am
    10.11.2026: „Das Beispiel mit der Kerze. Das sagt doch niemand so“):
    Ein Bild nur, wenn es geläufig ist. Gestrichen wurden „wie eine Kerze,
    die nach oben spitz zuläuft“ (Tapering, DE und EN), „Dress like an
    onion“ (das Zwiebelprinzip ist deutsch, englisch heißt es „Layer up“)
    und „winter sofa syndrome“. Im Zweifel ohne Bild sagen, was gemeint ist,
    und Redewendungen nicht wörtlich in die andere Sprache tragen.
  - **Nur Wendungen, die es im Englischen gibt** (vom Nutzer am
    11.11.2026: „Run out the year – das ist kein gutes Englisch“; „to run
    out“ heißt „ausgehen, zur Neige gehen“). Jetzt „Finish the year
    strong“; dabei auch „your training plan with race bibs“ → „your training
    plan, race days included“, „races to get muddy at“ → „races worth getting muddy
    for“, „Which races is it worth it for?“ → „When is it worth it?“.
    Drei Titel vom Nutzer selbst (11.11.2026): „Into the blue“ (statt
    „Into the open“ – Anspielung auf den Film), „Your first triathlon:
    finding the right entry matters“, „Your first half marathon: from ‚Can
    I really do this?‘ to ‚I'm signing up for a marathon‘“ – ein Titel
    darf eine Pointe haben, die über den Text hinauszeigt.
    Vor dem Schreiben eines Titels prüfen: Würde ein englischer Laufblog
    genau so formulieren? Wortspiele mit Verben (run out, run down, run
    off) meiden – sie kippen fast immer in eine andere Bedeutung.
  - **In `blog.json`**: `titel_en`, `teaser_en`, `bild_alt_en`,
    `bild_nachweis_en` (im Nachweis nur der Text vor dem Link übersetzt).
  - **`build_blog.py`** schreibt `blog/en/<slug>.html` (`lang="en"`, Kopf,
    Menü „Map“, Fuß, Datum, „5 min read“, „Contents“, „More articles“ auf
    Englisch, Pfade `../../`), `hreflang` de/en/x-default in BEIDEN
    Fassungen, beide Adressen in der `sitemap.xml`, und räumt englische
    Seiten ohne Fassung weg (`verwaist()`).
  - **Sprachwahl**: DE/EN auf einer Beitragsseite wechselt zur anderen
    Fassung (merkt die Wahl in `endurance-lang`); wer EN gewählt hat,
    landet von einer deutschen Adresse auf der englischen und umgekehrt
    (kleines Skript im Kopf, `location.replace`, Merker `EE_UMLEITUNG`,
    damit die Seite davor nichts speichert – sonst schickten sich die
    beiden Fassungen gegenseitig hin und her). Suchmaschinen haben keine
    gespeicherte Wahl und bleiben auf der aufgerufenen Adresse.
    `blog.html` zeigt auf Englisch die englischen Titel und verlinkt
    `blog/en/`; der Hinweis „Some articles are only available in German“
    erscheint nur, wenn ein Beitrag keine englische Fassung hat.
  - **Statistik**: `stats.js` zählt `blog/en/<slug>.html` wie die deutschen
    Beiträge als Seite `blog`.
  - **`test_blog` verlangt die englische Fassung für JEDEN Beitrag**
    (ganz: Titel, Teaser, Bildtext, Text) – die Blog-Aufgabe läuft die Tests
    vor dem Push, ein Beitrag ohne Englisch kommt so nicht live. Der
    Rauchtest (`pruefe_blog`) schaltet die Übersicht auf EN, öffnet die
    englische Seite, wechselt zurück auf DE und prüft die Weiterleitung.
- **Statistik**: Beiträge zählen als Seite `blog` (`stats.js`,
  `STATS_SEITEN` in `functions/index.js` – wirkt erst nach dem nächsten
  Functions-Deploy, vorher verwirft `collect` die Aufrufe still).
- **Sitemap** (04.11.2026, mit dem Livegang): `build_blog.py` schreibt
  auch `sitemap.xml` (Startseite, Liste, Karte, Blog, Impressum,
  Datenschutz und jeder Beitrag mit Datum; NICHT clubs.html, admin.html,
  wartung.html), `robots.txt` nennt sie. Einmal in der Google Search
  Console einreichen (Eigenschaft `endurance-events.de` → Sitemaps →
  `sitemap.xml`); danach liest Google sie selbst.
- **Tests**: `test_blog` (Felder, Bilder, Texte, erzeugte Seiten aktuell,
  alle `../`-Verweise vorhanden, Reiter in jeder Seite) und im Rauchtest
  `pruefe_blog` (Kacheln, Beitrag ohne Fehler und 404, Rückweg, Menü neben
  der Marke).

## Lokal testen

Da `events.html` die Datei `events.json` per `fetch` lädt, funktioniert
das direkte Öffnen per Doppelklick in manchen Browsern nicht
(CORS-Einschränkung bei `file://`). Stattdessen lokal einen einfachen
Webserver starten, z. B.:

```bash
python3 -m http.server 8000
```

und dann `http://localhost:8000` im Browser öffnen.

### Rauchtest der Seite

`scripts/smoke_test_frontend.py` nimmt einem das Durchklicken ab. Das
Skript startet selbst einen Server auf einem freien Port, öffnet die drei
Seiten auf Handybreite (390 px) in Chromium und prüft 127 Punkte:

```bash
python3 scripts/smoke_test_frontend.py        # alles, unsichtbar
python3 scripts/smoke_test_frontend.py --sichtbar   # mit Browserfenster
```

Geprüft werden: Laden ohne Skriptfehler und ohne 404, Symbol- und
Vorschau-Angaben im Kopf, Knopfreihe innerhalb des blauen Kastens, kein
waagerechter Überlauf, Detailbereich samt Kalenderdatei (die `.ics` wird
wirklich abgerufen und muss als `text/calendar` kommen, ohne
`download`-Attribut), das Filter-Panel auf Handybreite, das Aufklappen der
zusammengefassten Veranstaltungen (N Strecken = N Zeilen, Marken nur im
zugeklappten Zustand), die Bündelung der Marker auf der Karte (Summe der
Bündel-Zahlen = Event-Zahl der Kopfzeile, Klick klappt ein Bündel auf,
Ausgangspunkt und Umkreis bleiben ungebündelt und verschwinden mit ihrem
Chip), das Fenster der Tabelle (nur ein Schub Zeilen im DOM, volle
Trefferzahl, der Knopf hängt den nächsten Schub an, Filter greifen über
alle Events), die Tastaturbedienung der Liste (genau ein Tab-Stopp,
Pfeiltasten, End, Enter in die Angaben, Escape am Filter-Panel, Fessel
und Fokusrückgabe im Melde-Dialog), der Abo-Dialog samt seiner
Filterleiste (vorbelegt aus der laufenden Suche, das Panel liegt im
Dialog und davor, auch Sportarten ohne heutige Events stehen zur Wahl,
die Liste dahinter bleibt unberührt, Escape schließt erst das Panel und
dann den Dialog), „Wir haben dein Event nicht?" (der Knopf unter der
Liste, die drei Felder, die eigenen Fehlermeldungen statt der
Browser-Blase, beide Wege in der Null-Treffer-Box), dass **alle Zeilen
der Tabelle gleich hoch** sind und dass die Distanz im Deutschen mit
Komma und im Englischen mit Punkt steht, die **Mastersuche** (findet
Orte UND Namen, Chip, `?s=` in der Adresse), das **zweizeilige Datum**
bei mehrtägigen Rennen, die **Startseite als Reise** (Zahlen, Karte, Menüpunkt im
Abschnitt, Zoom und Seite im selben Fenster, Rückweg), den
**Kartenrahmen** (Herauszoomen endet bei Europa, keine zweite Weltkarte
daneben), die **graue Maske** (vorhanden, unter den Markern, fängt keine
Klicks ab) sowie die Filter über den Weg Liste → Karte → Liste.

Ohne Playwright oder ohne startbares Chromium bricht das Skript mit einem
Hinweis ab und gibt 0 zurück – wie die übersprungenen Scraper. Es ersetzt
`test_scraper_lib.py` nicht, sondern ergänzt es um das, was sich nur im
Browser prüfen lässt.

## GitHub Pages aktivieren (einmalig)

1. Im Repository zu **Settings → Pages** gehen.
2. Unter **Build and deployment → Source** die Option **GitHub Actions**
   auswählen.
3. Nach dem nächsten Push auf diesen Branch deployt der Workflow
   automatisch (seit dem 13.10.2026 erst nach grünen Tests, siehe
   „Deploy-Gate und Wartungsmodus"), und die Seite ist unter der von
   GitHub angezeigten URL erreichbar (üblicherweise
   `https://antdon930.github.io/Enduranceevents/`).
