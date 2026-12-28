/* Zuhause - Verbindung zum Server. Die Vorführung hat keinen: Ohne <meta name="zuhause-server"> bleibt alles im Browser,
 * und diese Datei tut nichts. Welche Daten jemand bekommt und ändern darf, entscheidet allein der Server. */
(function () {
  'use strict';
  const ort = document.querySelector('meta[name="zuhause-server"]');
  window.ZuhauseServer = !ort ? null : function (x) {
    const URL_ = ort.content, esc = x.esc;
    let stand = 0, offen = 0, reihe = Promise.resolve(), einrichten = false;

    const klage = (text, status) => Object.assign(new Error(text), { fuerMenschen: true, status: status });
    async function frage(t, was) {
      let a;
      try {
        a = await fetch(URL_ + '?t=' + t, was === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zuhause': '1' }, body: JSON.stringify(was) });
      } catch (e) { throw klage('Keine Verbindung. Bitte noch einmal versuchen, sobald das Internet wieder da ist.', 0); }
      let j = null; try { j = await a.json(); } catch (e) { /* keine Antwort der App */ }
      if (!a.ok || !j) throw klage((j && j.fehler) || 'Das hat nicht geklappt. Bitte später noch einmal versuchen.', a.status);
      return j;
    }
    function uebernimm(a) { stand = a.stand; einrichten = false; x.setze(a.daten, a.ich); }
    const abgemeldet = () => { stand = 0; x.setze(null, null); };

    /* Was die Hausverwaltung geändert hat, je Datensatz: vorher und nachher. */
    function unterschied(vorher, nachher) {
      const l = [];
      Object.keys(nachher).forEach((s) => {
        if (!Array.isArray(nachher[s])) return;
        const alt = new Map(vorher[s].map((y) => [y.id, y])), neu = new Map(nachher[s].map((y) => [y.id, y]));
        neu.forEach((y, id) => { const a = alt.get(id) || null; if (!a || JSON.stringify(a) !== JSON.stringify(y)) l.push({ s: s, alt: a, neu: y }); });
        alt.forEach((y, id) => { if (!neu.has(id)) l.push({ s: s, alt: y, neu: null }); });
      });
      return l;
    }
    /* Eine Änderung nach der anderen. Der Bildschirm zeigt sie sofort; „Gespeichert“ steht erst da, wenn der Server sie hat. */
    function sende(t, was, text, danach) {
      offen++; if (text) x.hinweis('Wird gespeichert …', null, true);
      reihe = reihe.then(async () => {
        let a = null, fehler = null;
        try { a = await frage(t, was); } catch (e) { fehler = e; }
        offen--;
        if (fehler) { await zuruecksetzen(fehler); return; }
        if (!offen) { uebernimm(a); x.zeichne(); }
        if (a.fehler) x.hinweis(a.fehler); else if (text) x.hinweis(text, danach);
      });
      return reihe;
    }
    /* Hat es nicht geklappt, gilt wieder, was der Server weiß. */
    async function zuruecksetzen(fehler) {
      if (fehler.status === 401) { abgemeldet(); x.zeichne(true); x.hinweis(fehler.message); return; }
      try { const a = await frage('daten'); if (!offen) { uebernimm(a); x.zeichne(); } } catch (e) { x.wieVorher(); }
      x.hinweis(fehler.message, null, true);
    }
    const rueckgaengig = () => sende('zurueck', {}, 'Rückgängig gemacht');
    const fuerMich = (was) => { frage('gesehen', was).catch(() => { /* beim nächsten Mal */ }); };

    /* Nachsehen, ob sich etwas getan hat, aber niemandem die Eingabe wegnehmen. */
    async function nachsehen() {
      if (!stand || offen || document.hidden || x.beschaeftigt()) return;
      try {
        if ((await frage('stand')).stand === stand || offen) return;
        const a = await frage('daten'); if (offen || x.beschaeftigt()) return;
        uebernimm(a); x.zeichne();
      } catch (e) { if (e.status === 401) { abgemeldet(); x.zeichne(true); } }
    }
    setInterval(nachsehen, 20000);
    document.addEventListener('visibilitychange', nachsehen);

    /* ---------- Seiten vor der Anmeldung ---------- */
    const feld = (id, label, typ, mehr, hilfe) => '<div class="feld"><label for="' + id + '">' + label + '</label><input id="' + id + '" name="' + id + '" type="' + typ + '" required ' + mehr + '>' + (hilfe ? '<small>' + hilfe + '</small>' : '') + '</div>';
    const seite = (titel, unter, name, felder, knopf, danach) => x.TUER_BILD() + '<main class="tuer-wahl"><h1 tabindex="-1">' + titel + '</h1><p class="leise">' + unter + '</p><form data-tuer="' + name + '" class="blatt-form" novalidate style="display:grid;gap:16px">' + felder + '<p class="fehler" role="alert" hidden></p><button class="knopf" type="submit">' + knopf + '</button></form>' + (danach || '') + '</main></div>';
    const PASSWORTFELDER = feld('pw1', 'Neues Passwort', 'password', 'autocomplete="new-password"', 'Mindestens 10 Zeichen. Gut sind drei oder vier Wörter hintereinander.') + feld('pw2', 'Noch einmal', 'password', 'autocomplete="new-password"');
    const MAILFELD = feld('mail', 'E-Mail', 'email', 'autocomplete="username" autocapitalize="off" spellcheck="false" inputmode="email"');
    function tuer(teile) {
      if (teile[0] === 'vergessen') return seite('Neues Passwort', 'Wir schicken Ihnen einen Link, mit dem Sie ein neues Passwort festlegen.', 'vergessen', MAILFELD, 'Link schicken', '<p><a class="textknopf" href="#/login">Zurück zum Login</a></p>');
      if (einrichten) return seite('App einrichten', 'Das erste Konto gehört der Hausverwaltung. Alle anderen legt sie danach selbst an.', 'einrichten', feld('code', 'Einrichtungscode', 'password', 'autocomplete="off"', 'Er steht in der Datei „einstellungen.php“.') + feld('name', 'Ihr Name', 'text', 'autocomplete="name"') + MAILFELD + PASSWORTFELDER, 'Einrichten');
      return seite('Login', 'Die Zugangsdaten kommen von Ihrer Hausverwaltung.', 'anmelden', MAILFELD + feld('pw', 'Passwort', 'password', 'autocomplete="current-password"'), 'Anmelden', '<p><a class="textknopf" href="#/vergessen">Passwort vergessen?</a></p>');
    }
    /* Der Link aus der E-Mail: erst fragen, für wen er gilt. */
    function passwortSeite(geheim, ziel) {
      ziel.innerHTML = x.TUER_BILD() + '<main class="tuer-wahl"><h1 tabindex="-1">Passwort festlegen</h1><p class="leise">Einen Moment …</p></main></div>';
      frage('link', { geheim: geheim }).then((a) => {
        ziel.innerHTML = seite('Passwort festlegen', 'Für ' + esc(a.name) + ', ' + esc(a.mail), 'passwort', '<input type="email" name="mail" autocomplete="username" value="' + esc(a.mail) + '" readonly hidden>' + PASSWORTFELDER, 'Speichern und anmelden');
      }, (e) => { ziel.innerHTML = x.TUER_BILD() + '<main class="tuer-wahl"><h1 tabindex="-1">Passwort festlegen</h1><p>' + esc(e.message) + '</p><p><a class="knopf" href="#/vergessen">Neuen Link anfordern</a></p></main></div>'; });
    }
    document.addEventListener('submit', async (ev) => {
      const f = ev.target, was = f.dataset && f.dataset.tuer; if (!was) return;
      ev.preventDefault(); const kn = f.querySelector('[type=submit]'), aus = f.querySelector('.fehler'), w = (n) => f.elements[n].value; if (kn.disabled) return;
      const sag = (t) => { aus.textContent = t; aus.hidden = !t; }; sag('');
      const leer = [...f.elements].find((e) => e.required && !e.value.trim()); if (leer) { sag('Bitte ausfüllen: ' + f.querySelector('label[for="' + leer.id + '"]').textContent); leer.focus(); return; }
      if (f.elements.pw1 && w('pw1') !== w('pw2')) { sag('Die beiden Passwörter sind verschieden.'); f.elements.pw2.focus(); return; }
      kn.disabled = true;
      try {
        if (was === 'vergessen') { await frage('vergessen', { mail: w('mail') }); f.outerHTML = '<p>Falls es zu dieser Adresse einen Zugang gibt, ist die E-Mail unterwegs. Bitte auch im Spam-Ordner nachsehen.</p>'; return; }
        const a = was === 'anmelden' ? await frage('anmelden', { mail: w('mail'), passwort: w('pw') }) : was === 'passwort' ? await frage('passwort', { geheim: location.hash.split('/')[2], passwort: w('pw1') }) : await frage('einrichten', { code: w('code'), name: w('name'), mail: w('mail'), passwort: w('pw1') });
        uebernimm(a); x.hinein();
      } catch (e) { kn.disabled = false; sag(e.fuerMenschen ? e.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.'); }
    });

    return {
      unterschied: unterschied, sende: sende, rueckgaengig: rueckgaengig, fuerMich: fuerMich, tuer: tuer, passwortSeite: passwortSeite,
      datei: (d) => URL_ + '?t=datei&id=' + d.slice(6, 38),
      abmelden: () => frage('abmelden', {}).catch(() => {}).then(() => { abgemeldet(); x.zeichne(true); }),
      passwort: (alt, neu) => frage('neues-passwort', { alt: alt, neu: neu }),
      einladen: (ids, text) => sende('einladen', { personen: ids }, text),
      anfang: () => frage('anfang').then((a) => { if (a.ich) uebernimm(a); else einrichten = !!a.einrichten; })
    };
  };
})();
