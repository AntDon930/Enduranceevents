/* Zuhause - ein neues Haus übernehmen: Checkliste, Einladungen und die Seite zum Passwort festlegen.
 * Die Checkliste merkt sich nichts selbst. Sie liest aus den Daten, was schon da ist, und kann deshalb nie falsch abgehakt sein. */
(function () {
  'use strict';
  const W = window.ZuhauseWeg, R = window.ZuhauseRechte, D = window.ZuhauseDaten;
  window.ZuhauseUebernahme = function (x) {
    const esc = x.esc, finde = x.finde, darf = () => R.verwalten(x.ich);
    const wohnungen = (h) => x.S.wohnungen.filter((w) => w.haus === h && w.art !== 'garage'), person = (id) => finde(x.S.personen, id);
    const eigentuemer = (h) => [...new Set(x.S.wohnungen.filter((w) => w.haus === h).map((w) => w.vermieter))].map(person).filter(Boolean);
    const mieter = (h) => [...new Set(x.S.wohnungen.filter((w) => w.haus === h).map((w) => x.mieterVon(w.id)).filter(Boolean))];
    /* Was bei der Übergabe von der alten Verwaltung kommen sollte: [Art, Bezeichnung, wozu, nur WEG] */
    const GRUNDDOKUMENTE = [['Teilungserklärung', 'Teilungserklärung mit Gemeinschaftsordnung', 'Miteigentumsanteile und Verteilerschlüssel. Die Eigentümer sehen sie.', true], ['Verwaltervertrag', 'Verwaltervertrag', 'Unser Auftrag für dieses Haus.'], ['Hausordnung', 'Hausordnung', 'Alle im Haus sehen sie.'], ['Versicherung', 'Versicherungsschein der Gebäudeversicherung', 'Wichtig bei einem Wasserschaden.'],
      ['Alte Abrechnung', 'Letzte Jahresabrechnung und Wirtschaftsplan', 'Damit die neuen Zahlen anschließen.', true], ['Protokoll', 'Protokolle und Beschluss-Sammlung', 'Beschlüsse gelten weiter.', true], ['Energieausweis', 'Energieausweis', 'Wird bei jeder Neuvermietung gebraucht.']];
    const dokumenteZu = (h, art) => x.S.dokumente.filter((d) => d.haus === h && !d.wohnung && !d.ordner && d.art === art);
    const zugang = (p) => (p.ohneApp ? 'Ohne App' : p.aktiv ? 'Aktiv' : p.eingeladen ? 'Eingeladen am ' + x.datum(p.eingeladen) : 'Noch nicht eingeladen');
    const anzahl = (n, eins, viele) => (n === 1 ? eins : n + ' ' + viele);

    function schritte(h) {
      const ws = wohnungen(h.id), es = eigentuemer(h.id), ms = mieter(h.id), weg = !!h.weg, nr = [], mea = x.S.wohnungen.filter((w) => w.haus === h.id).reduce((n, w) => n + Math.round((w.mea || 0) * 100), 0), nenner = Math.round((h.nenner || 1000) * 100);
      const ohneQm = ws.filter((w) => !w.qm).length, ohneMail = es.filter((p) => !p.mail).length, unklar = ws.filter((w) => !x.mieterVon(w.id) && !w.nutzung), noetig = GRUNDDOKUMENTE.filter((d) => !d[3] || weg), fehlt = noetig.filter((d) => !dokumenteZu(h.id, d[0]).length && !(h.ohne || []).includes(d[0]));
      const jahr = x.heute().slice(0, 4), konten = x.S.kontostaende.some((k) => k.haus === h.id && k.konto === 'giro') && x.S.kontostaende.some((k) => k.haus === h.id && k.konto === 'ruecklage'), leute = es.concat(ms).filter((p) => !p.ohneApp), offen = leute.filter((p) => !p.eingeladen && !p.aktiv);
      nr.push({ k: 'adresse', titel: 'Adresse und Art des Hauses', ok: !!(h.plz && h.strasse), stand: (weg ? 'WEG, ' : 'Miethaus, ') + D.adresse(h), tun: x.knopf('adresse', 'Ändern', { id: h.id, k: 'textknopf' }) });
      nr.push({ k: 'wohnungen', titel: weg ? 'Wohnungen, Eigentümer und Anteile' : 'Wohnungen und Eigentümer', ok: ws.length > 0 && !ohneQm && (!weg || mea === nenner), stand: anzahl(ws.length, 'Eine Wohnung', 'Wohnungen') + (ohneQm ? ', bei ' + (ohneQm === 1 ? 'einer' : ohneQm) + ' fehlt die Größe' : '') + (weg && mea !== nenner ? ', Anteile zusammen ' + mea / 100 + ' statt ' + nenner / 100 : ''), tun: '<a class="textknopf" href="#/uebernahme/' + esc(h.id) + '/wohnungen">Eintragen</a>' });
      nr.push({ k: 'eigentuemer', titel: 'Kontakte der Eigentümer', ok: es.length > 0 && !ohneMail, stand: anzahl(es.length, 'Ein Eigentümer', 'Eigentümer') + (ohneMail ? ', bei ' + (ohneMail === 1 ? 'einem' : ohneMail) + ' fehlt die E-Mail' : ''), tun: '', mehr: x.liste(es.map((p) => '<div class="zeile"><div><b>' + esc(p.name) + '</b><small>' + esc([p.mail || 'E-Mail fehlt', p.tel, p.anschrift].filter(Boolean).join(' · ')) + '</small></div>' + x.knopf('eigentuemer', 'Ändern', { id: p.id, k: 'textknopf' }) + '</div>'), 'Noch keine.') });
      nr.push({ k: 'mieter', titel: 'Mieter', ok: ws.length > 0 && !unklar.length, stand: unklar.length ? 'Bei ' + anzahl(unklar.length, 'einer Wohnung', 'Wohnungen') + ' ist noch offen, wer dort wohnt' : 'Für jede Wohnung geklärt', tun: '', mehr: unklar.length ? x.liste(unklar.map((w) => '<div class="zeile umbruch"><div><b>' + esc(w.lage) + '</b></div><span class="textwege">' + x.knopf('mieter-neu', 'Mieter eintragen', { id: w.id, k: 'textknopf' }) + x.knopf('wohnung-nutzung', 'Steht leer', { id: w.id + '/leer', k: 'textknopf' }) + x.knopf('wohnung-nutzung', 'Eigentümer wohnt selbst', { id: w.id + '/selbst', k: 'textknopf' }) + '</span></div>'), '') : '' });
      nr.push({ k: 'dokumente', titel: 'Grunddokumente', ok: !fehlt.length, stand: fehlt.length ? noetig.length - fehlt.length + ' von ' + noetig.length + ' vorhanden' : 'Alles vorhanden', tun: '', mehr: x.liste(noetig.map((d) => { const da = dokumenteZu(h.id, d[0]), ohne = (h.ohne || []).includes(d[0]); return '<div class="zeile umbruch">' + (da.length ? x.I.haken : x.I.dokument) + '<div><b>' + esc(d[1]) + '</b><small>' + esc(da.length ? da.map((y) => y.titel).join(', ') : ohne ? 'Gibt es nicht' : d[2]) + '</small></div>' + (da.length ? '' : '<span class="textwege">' + x.knopf('haus-dokument', 'Hochladen', { id: h.id + '/' + d[0], k: 'textknopf', i: x.I.plus }) + x.knopf('dokument-ohne', ohne ? 'Doch nötig' : 'Gibt es nicht', { id: h.id + '/' + d[0], k: 'textknopf' }) + '</span>') + '</div>'; }), '') });
      if (weg) nr.push({ k: 'konten', titel: 'Kontostände', ok: konten, stand: konten ? 'Hausgeld- und Rücklagenkonto eingetragen' : 'Mit welchem Stand geht es los?', tun: x.knopf('kontostand', konten ? 'Ändern' : 'Eintragen', { id: h.id, k: 'textknopf' }) }, { k: 'plan', titel: 'Wirtschaftsplan ' + jahr, ok: !!(W.planVon(x.S, h.id, jahr) || {}).beschlossenAm, stand: (W.planVon(x.S, h.id, jahr) || {}).beschlossenAm ? 'Beschlossen' : W.planVon(x.S, h.id, jahr) ? 'Eingetragen, der Beschluss fehlt' : 'Daraus ergibt sich das Hausgeld', tun: '<a class="textknopf" href="#/weg/' + esc(h.id) + '/plan/' + jahr + '">Öffnen</a>' });
      nr.push({ k: 'leistungen', titel: 'Leistungen und Wartungen', ok: !!h.leistungen, stand: h.leistungen ? 'Festgelegt, die To-dos laufen' : 'Was wird wie oft gemacht?', tun: x.knopf('leistungen', h.leistungen ? 'Ändern' : 'Festlegen', { id: h.id, k: 'textknopf' }) });
      nr.push({ k: 'einladungen', titel: 'Einladungen verschicken', ok: leute.length > 0 && !offen.length, stand: !leute.length ? 'Zuerst Eigentümer und Mieter eintragen' : offen.length ? offen.length + ' von ' + leute.length + ' sind noch nicht eingeladen' : 'Alle eingeladen', tun: offen.filter((p) => p.mail).length > 1 ? x.knopf('alle-einladen', 'Alle einladen', { id: h.id, k: 'textknopf' }) : '', mehr: zugangsListe(leute) });
      return nr;
    }
    const zugangsListe = (leute) => x.liste(leute.map((p) => '<div class="zeile"><div><b>' + esc(p.name) + '</b><small>' + esc(x.rolleVon(p) + ' · ' + (p.mail || 'E-Mail fehlt') + ' · ' + zugang(p)) + '</small></div>' + (p.rolle === 'verwaltung' && p.id !== x.ich.id ? x.knopf('rolle-zuteilen', 'Rolle', { id: p.id, k: 'textknopf' }) : '') + (p.ohneApp || (p.rolle === 'verwaltung' && !R.leitung(x.ich)) ? '' : p.mail ? x.knopf('einladen', p.aktiv ? 'Neues Passwort' : p.eingeladen ? 'Neu einladen' : 'Einladen', { id: p.id, k: 'textknopf' }) : '') + '</div>'), 'Noch niemand.');
    const offene = (h) => schritte(h).filter((s) => !s.ok).length;

    function seite(hId, teil) {
      const h = finde(x.S.haeuser, hId); if (!h || !darf()) return null;
      if (teil === 'wohnungen') return wohnungenSeite(h);
      const nr = schritte(h), gut = nr.filter((s) => s.ok).length;
      return x.zurueck('#/haus/' + esc(h.id), x.hausName(h)) + x.seite('Haus übernehmen', x.hausName(h) + ', ' + gut + ' von ' + nr.length + ' Schritten erledigt', h.uebernommen ? '' : x.knopf('uebernahme-fertig', 'Übernahme abschließen', { id: h.id, k: gut === nr.length ? 'knopf' : 'knopf zwei' })) +
        '<div class="fortschritt" role="img" aria-label="' + gut + ' von ' + nr.length + ' Schritten erledigt"><i style="width:' + Math.round(100 * gut / nr.length) + '%"></i></div><ol class="schritte">' +
        nr.map((s) => '<li class="' + (s.ok ? 'gut' : 'offen') + '"><span class="marke-schritt">' + (s.ok ? x.I.haken : '') + '</span><div class="schritt"><div class="schritt-kopf"><div><h2>' + esc(s.titel) + '</h2><p>' + esc(s.stand) + '</p></div>' + s.tun + '</div>' + (!s.mehr ? '' : s.ok ? '<details><summary>Ansehen</summary>' + s.mehr + '</details>' : '<div class="schritt-liste">' + s.mehr + '</div>') + '</div></li>').join('') + '</ol>';
    }
    /* Alle Wohnungen in einer Tabelle, damit man die Liste aus der Teilungserklärung einfach abtippen kann. */
    function wohnungenSeite(h) {
      const alle = x.S.personen.filter((p) => p.rolle === 'vermieter'), z = (n) => (n == null || n === '' ? '' : String(n).replace('.', ',')), feld = (id, n, wert, was, zahl) => '<input name="' + n + '-' + esc(id) + '" value="' + esc(wert) + '" aria-label="' + esc(was) + '"' + (zahl ? ' inputmode="decimal" class="kurz"' : '') + ' autocomplete="off">';
      return x.zurueck('#/uebernahme/' + esc(h.id), 'Haus übernehmen') + x.seite('Wohnungen eintragen', x.hausName(h), x.knopf('eigentuemer', 'Eigentümer anlegen', { i: x.I.plus, id: 'neu/' + h.id, k: 'knopf zwei' })) +
        '<form id="wohnungsform" novalidate>' + (h.weg ? '<div class="feld kurzfeld"><label for="nenner">Anteile im Haus zusammen</label><input id="nenner" name="nenner" inputmode="decimal" value="' + esc(z(h.nenner || 1000)) + '"><small>Steht in der Teilungserklärung, meist 1000 oder 10000.</small></div>' : '') +
        '<div class="eingabetafel"><table><thead><tr><th scope="col">Lage</th><th scope="col">m²</th>' + (h.weg ? '<th scope="col">Anteil</th>' : '') + '<th scope="col">Eigentümer</th></tr></thead><tbody>' + wohnungen(h.id).map((w) => '<tr><td>' + feld(w.id, 'lage', w.lage, 'Lage') + '</td><td>' + feld(w.id, 'qm', z(w.qm), 'Größe in Quadratmetern, ' + w.lage, 1) + '</td>' + (h.weg ? '<td>' + feld(w.id, 'mea', z(w.mea), 'Miteigentumsanteil, ' + w.lage, 1) + '</td>' : '') + '<td><select name="v-' + esc(w.id) + '" aria-label="Eigentümer, ' + esc(w.lage) + '">' + alle.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === w.vermieter ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></td></tr>').join('') + '</tbody></table></div>' +
        '<p id="wohnungsfehler" class="fehler" role="alert" hidden></p><div class="knoepfe">' + x.knopf('wohnungen-speichern', 'Speichern', { id: h.id }) + x.knopf('wohnung-neu', 'Wohnung hinzufügen', { id: h.id, k: 'knopf zwei' }) + '</div></form>';
    }

    /* ---------- Einladung ---------- */
    const INHALT = { mieter: 'Dort finden Sie Ihren Mietvertrag und alle Dokumente, sehen Termine im Haus und können einen Schaden melden.', vermieter: 'Dort sehen Sie Ihre Wohnungen, alle Dokumente, Rechnungen und Abrechnungen und können uns Aufträge geben.', hausmeister: 'Dort sehen Sie Ihre Häuser und Aufgaben und melden, was erledigt ist.', handwerker: 'Dort sehen Sie Ihre Aufträge, tragen Termine ein und melden, was erledigt ist.', verwaltung: 'Damit arbeiten Sie an allen Häusern, die wir verwalten.' };
    const verwaltung = () => x.S.personen.find((p) => p.rolle === 'verwaltung') || {};
    /* Als eigenständiges HTML mit Stilen an jedem Element: E-Mail-Programme kennen kein Stylesheet. */
    function mail(p) {
      const v = verwaltung(), F = D.FIRMA, P = 'margin:0 0 16px;font-size:16px;line-height:1.5;color:#03203D';
      return { an: p.mail, von: F.name + ' <' + (v.mail || '') + '>', betreff: 'Ihr Zugang zu ' + F.app + ', der App Ihrer Hausverwaltung', html: '<div style="background:#E7F0F6;padding:24px 12px;font-family:Arial,Helvetica,sans-serif"><div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden"><div style="background:#03203D;padding:22px 28px;color:#fff;font-size:20px;font-weight:bold">' + '<img src="icon-192.png" width="34" height="34" alt="" style="display:inline-block;vertical-align:middle;margin-right:10px">' + esc(F.name) + '</div><div style="padding:28px 28px 12px"><p style="' + P + '">Guten Tag ' + esc(p.name) + ',</p><p style="' + P + '">ab sofort erreichen Sie uns auch über unsere App ' + esc(F.app) + '. ' + esc(INHALT[p.rolle] || '') + '</p><p style="' + P + '">Bitte legen Sie zuerst Ihr Passwort fest:</p><p style="margin:0 0 24px"><a href="#/passwort/' + esc(p.id) + '" target="_blank" style="display:inline-block;background:#03203D;color:#fff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 24px;border-radius:10px">Passwort festlegen</a></p><p style="' + P + '">Der Link gilt sieben Tage und nur einmal. Danach schicken wir Ihnen gern einen neuen.</p><p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#51677B">Sie haben diese E-Mail nicht erwartet? Dann löschen Sie sie bitte und geben Sie den Link nicht weiter.</p></div><div style="padding:16px 28px 22px;border-top:1px solid #C9DCE9;font-size:13px;line-height:1.5;color:#51677B">' + [F.name, v.anschrift, [v.tel, v.mail].filter(Boolean).join(' · ')].filter(Boolean).map(esc).join('<br>') + '</div></div></div>' };
    }
    const einladen = (p) => { p.eingeladen = x.heute(); };

    /* Die Seite hinter dem Link in der E-Mail. In der Vorführung wird kein Passwort gespeichert. */
    function passwortSeite(id) {
      const p = person(id); if (!p) return '';
      return x.TUER_BILD() + '<main class="tuer-wahl"><h1 tabindex="-1">Passwort festlegen</h1><p class="leise">Für ' + esc(p.name) + ', ' + esc(p.mail) + '</p><form id="passwortform" class="blatt-form" novalidate style="display:grid;gap:16px"><div class="feld"><label for="pw1">Neues Passwort</label><input id="pw1" type="password" autocomplete="new-password" minlength="10" required aria-describedby="pwhilfe"><small id="pwhilfe">Mindestens 10 Zeichen. Gut sind drei oder vier Wörter hintereinander.</small></div><div class="feld"><label for="pw2">Noch einmal</label><input id="pw2" type="password" autocomplete="new-password" required></div><p class="fehler" role="alert" hidden></p>' + x.knopf('passwort-setzen', 'Speichern und anmelden', { id: p.id }) + '</form><p class="demo klein leise">Vorführung: Das Passwort wird nicht gespeichert. Bitte kein echtes eingeben.</p></main></div>';
    }

    /* ---------- Rollen in der Hausverwaltung ---------- */
    const rollenFeld = (wert) => ({ n: 'rolle', typ: 'wahl', label: 'Rolle', pflicht: true, wert: wert, opt: [['', 'Bitte wählen']].concat(x.S.rollen.map((r) => [r.id, r.name]), [['leitung', 'Geschäftsführung, darf alles']]) });
    const kollegen = (id) => x.S.personen.filter((p) => p.rolle === 'verwaltung' && (id === 'leitung' ? R.leitung(p) : p.aufgabe === id));
    function rollen() {
      if (!R.leitung(x.ich)) return null;
      const zeile = (gut, titel, text) => '<div class="zeile recht' + (gut ? '' : ' aus') + '">' + (gut ? x.I.haken : x.I.zu) + '<div><b>' + esc(titel) + '</b><small>' + esc(text) + '</small></div></div>', wer = (id) => '<p class="leise">' + esc(kollegen(id).map((p) => p.name).join(', ') || 'Noch niemand') + '</p>';
      const immer = zeile(true, 'Tagesgeschäft', 'Meldungen annehmen und beantworten, Termine, To-dos, Firmen bis zur Freigabegrenze beauftragen. Notfälle immer.');
      return x.zurueck('#/zugaenge', 'Zugänge') + x.seite('Rollen und Rechte', 'Wer in der Hausverwaltung was darf', x.knopf('rolle-aendern', 'Neue Rolle', { i: x.I.plus, id: 'neu' })) +
        x.S.rollen.map((r) => x.abschnitt(r.name, wer(r.id) + immer + R.RECHTE.map((q) => zeile(r.rechte.includes(q[0]), q[1], q[2])).join(''), x.knopf('rolle-aendern', 'Ändern', { id: r.id, k: 'textknopf' }))).join('') +
        x.abschnitt('Geschäftsführung', wer('leitung') + zeile(true, 'Alles', 'Nur sie vergibt Rollen und legt Personen der Hausverwaltung an.'));
    }

    const A = {
      'rolle-aendern'(id) {
        if (!R.leitung(x.ich)) return; const r0 = finde(x.S.rollen, id) || { rechte: [], neu: true };
        x.formular(r0.neu ? 'Neue Rolle' : 'Rolle ändern', [{ n: 'name', label: 'Name', wert: r0.name, pflicht: true, hilfe: r0.neu ? 'Zum Beispiel: Buchhaltung' : '' }, { n: 'info', typ: 'html', html: '<p class="leise">Das Tagesgeschäft gehört zu jeder Rolle. Was darf sie zusätzlich?</p>' }].concat(R.RECHTE.map((q) => ({ n: 'r-' + q[0], typ: 'haken', label: q[1] + ': ' + q[2], wert: r0.rechte.includes(q[0]) }))).concat(!r0.neu && !kollegen(id).length ? [{ n: 'weg', typ: 'html', html: x.knopf('rolle-loeschen', 'Rolle löschen', { id: id, k: 'textknopf' }) }] : []), 'Speichern', (f) => {
          const rechte = R.RECHTE.map((q) => q[0]).filter((k) => f['r-' + k]), r = finde(x.S.rollen, id); if (!r0.neu && !r) return x.VERALTET;
          if (f.name.toLowerCase() === 'geschäftsführung' || x.S.rollen.some((q) => q !== r && q.name.toLowerCase() === f.name.toLowerCase())) return 'Diese Rolle gibt es schon.';
          x.aendern(() => { if (r) { r.name = f.name; r.rechte = rechte; } else x.S.rollen.push({ id: x.neueId('ro'), name: f.name, rechte: rechte }); }, 'Gespeichert. Gilt sofort.');
        });
      },
      'rolle-loeschen'(id) { if (!R.leitung(x.ich) || kollegen(id).length) return; x.blatt.close(); x.aendern(() => { x.S.rollen = x.S.rollen.filter((r) => r.id !== id); }, 'Rolle gelöscht'); },
      'rolle-zuteilen'(id) {
        const p0 = person(id); if (!R.leitung(x.ich) || !p0 || p0.rolle !== 'verwaltung' || id === x.ich.id) return;
        x.formular('Rolle von ' + p0.name, [rollenFeld(R.leitung(p0) ? 'leitung' : p0.aufgabe)], 'Speichern', (f) => { const p = person(id); if (!p) return x.VERALTET; x.aendern(() => { if (f.rolle === 'leitung') delete p.aufgabe; else p.aufgabe = f.rolle; }, 'Gespeichert. Gilt sofort.'); });
      },
      'uebernahme-fertig'(hId) {
        const h = finde(x.S.haeuser, hId); if (!h || !darf()) return; const n = offene(h);
        if (!n) { x.aendern(() => { h.uebernommen = x.heute(); }, 'Übernahme abgeschlossen', '#/haus/' + hId); return; }
        x.formular('Übernahme abschließen', [{ n: 'info', typ: 'html', html: '<p>' + (n === 1 ? 'Ein Schritt ist' : n + ' Schritte sind') + ' noch offen. Die Checkliste bleibt beim Haus unter „Adresse“ erreichbar.</p>' }, { n: 'ja', typ: 'haken', label: 'Trotzdem abschließen' }], 'Abschließen', (f) => { if (!f.ja) return 'Bitte zuerst bestätigen.'; const h1 = finde(x.S.haeuser, hId); if (!h1) return x.VERALTET; x.aendern(() => { h1.uebernommen = x.heute(); }, 'Übernahme abgeschlossen', '#/haus/' + hId); });
      },
      'wohnungen-speichern'(hId) {
        const h = finde(x.S.haeuser, hId), f = document.getElementById('wohnungsform'), aus = document.getElementById('wohnungsfehler'); if (!h || !darf() || !f) return;
        const lies = (n) => { const e = f.elements[n]; return e ? e.value.trim() : ''; }, sag = (t) => { aus.textContent = t; aus.hidden = false; aus.scrollIntoView({ block: 'nearest' }); }, neu = {};
        for (const w of wohnungen(hId)) { const q = { lage: lies('lage-' + w.id), qm: x.betrag(lies('qm-' + w.id)), vermieter: lies('v-' + w.id) }; if (h.weg) q.mea = x.betrag(lies('mea-' + w.id)); if (!q.lage) { sag('Bei einer Wohnung fehlt die Lage.'); return; } if (Number.isNaN(q.qm) || Number.isNaN(q.mea)) { sag('Bitte die Zahlen bei „' + q.lage + '“ prüfen.'); return; } neu[w.id] = q; }
        const n = h.weg ? x.betrag(lies('nenner')) : null; if (h.weg && !n) { sag('Bitte eintragen, wie viele Anteile es zusammen sind.'); return; }
        const summe = Object.values(neu).reduce((a, q) => a + Math.round((q.mea || 0) * 100), 0) + x.S.wohnungen.filter((w) => w.haus === hId && w.art === 'garage').reduce((a, w) => a + Math.round((w.mea || 0) * 100), 0), passt = !h.weg || summe === Math.round(n * 100);
        x.aendern(() => { if (h.weg) h.nenner = n; wohnungen(hId).forEach((w) => { const q = neu[w.id]; w.lage = q.lage; w.qm = q.qm || undefined; w.vermieter = q.vermieter; if (h.weg) w.mea = q.mea || undefined; }); }, passt ? 'Gespeichert' : 'Gespeichert. Die Anteile ergeben zusammen ' + summe / 100 + ' statt ' + n + '.', '#/uebernahme/' + hId);
      },
      /* Kennung: Person oder „neu/Haus“. */
      eigentuemer(kennung) {
        if (!darf()) return; const neu = kennung.startsWith('neu/'), p0 = neu ? null : person(kennung); if (!neu && !(p0 && p0.rolle === 'vermieter')) return; const o = p0 || {};
        x.formular(neu ? 'Eigentümer anlegen' : 'Eigentümer ändern', [{ n: 'name', label: 'Name', wert: o.name, pflicht: true }, { n: 'mail', typ: 'email', label: 'E-Mail', wert: o.mail, hilfe: 'Dorthin geht die Einladung.' }, { n: 'tel', typ: 'tel', label: 'Telefon', wert: o.tel }, { n: 'anschrift', label: 'Anschrift', wert: o.anschrift, hilfe: 'Für Abrechnung und Einladung zur Versammlung' }], 'Speichern', (f) => {
          if (f.mail && !/^\S+@\S+\.\S+$/.test(f.mail)) return 'Bitte die E-Mail-Adresse prüfen.'; if (f.mail && x.S.personen.some((q) => q !== p0 && q.mail === f.mail)) return 'Diese E-Mail-Adresse gehört schon zu einer anderen Person.';
          const p = neu ? null : person(kennung); if (!neu && !p) return x.VERALTET;
          x.aendern(() => { if (neu) x.S.personen.push({ id: x.neueId('v'), name: f.name, rolle: 'vermieter', mail: f.mail, tel: f.tel, anschrift: f.anschrift }); else Object.assign(p, { name: f.name, mail: f.mail, tel: f.tel, anschrift: f.anschrift }); }, neu ? 'Angelegt. In der Liste lässt sich die Wohnung jetzt zuordnen.' : 'Gespeichert');
        });
      },
      'wohnung-nutzung'(kennung) { const [wId, was] = kennung.split('/'), w = finde(x.S.wohnungen, wId); if (!w || !darf() || !['leer', 'selbst'].includes(was)) return; x.aendern(() => { w.nutzung = was; }, was === 'leer' ? w.lage + ' steht leer' : 'In ' + w.lage + ' wohnt der Eigentümer selbst'); },
      'dokument-ohne'(kennung) { const i = kennung.indexOf('/'), h = finde(x.S.haeuser, kennung.slice(0, i)), art = kennung.slice(i + 1); if (!h || !darf()) return; x.aendern(() => { const o = h.ohne || []; h.ohne = o.includes(art) ? o.filter((a) => a !== art) : o.concat(art); }, 'Vermerkt'); },
      einladen(id) {
        const p = person(id); if (!p || !darf() || !p.mail) return; const m = mail(p);
        x.oeffne('Einladung an ' + p.name, '<dl class="angaben"><div><dt>An</dt><dd>' + esc(m.an) + '</dd></div><div><dt>Betreff</dt><dd>' + esc(m.betreff) + '</dd></div></dl><div class="mailbild">' + m.html + '</div>' + x.knopf('einladung-senden', 'Einladung senden', { id: id }) + (x.einladen ? '' : '<p class="klein leise">Vorführung: Es geht keine E-Mail hinaus.</p>'));
      },
      /* Für das Vier-Augen-Prinzip braucht die Hausverwaltung mindestens zwei Personen. */
      kollege() {
        if (!darf()) return;
        x.formular('Person der Hausverwaltung anlegen', [{ n: 'info', typ: 'html', html: '<p class="leise">Was sie darf, bestimmt ihre Rolle.</p>' }, { n: 'name', label: 'Name', pflicht: true }, { n: 'mail', typ: 'email', label: 'E-Mail', pflicht: true, hilfe: 'Dorthin geht die Einladung.' }, { n: 'tel', typ: 'tel', label: 'Telefon' }, rollenFeld('')], 'Anlegen', (f) => {
          if (!/^\S+@\S+\.\S+$/.test(f.mail)) return 'Bitte die E-Mail-Adresse prüfen.';
          if (x.S.personen.some((p) => (p.mail || '').toLowerCase() === f.mail.toLowerCase())) return 'Diese E-Mail-Adresse gehört schon zu einer anderen Person.';
          x.aendern(() => x.S.personen.push({ id: x.neueId('f'), name: f.name, rolle: 'verwaltung', firma: x.ich.firma, anschrift: x.ich.anschrift, mail: f.mail, tel: f.tel || x.ich.tel, aufgabe: f.rolle === 'leitung' ? undefined : f.rolle }), 'Angelegt. Jetzt fehlt noch die Einladung.');
        });
      },
      'einladung-senden'(id) { const p = person(id); if (!p || !darf() || !p.mail) return; x.blatt.close(); if (x.einladen) x.einladen([p], p.name + ' ist eingeladen'); else x.aendern(() => einladen(p), p.name + ' ist eingeladen'); },
      'alle-einladen'(hId) {
        const h = finde(x.S.haeuser, hId); if (!h || !darf()) return; const ps = eigentuemer(hId).concat(mieter(hId)).filter((p) => !p.ohneApp && p.mail && !p.eingeladen && !p.aktiv); if (!ps.length) return;
        x.formular('Alle einladen', [{ n: 'info', typ: 'html', html: '<p class="leise">Jede Person bekommt eine eigene E-Mail mit ihrem Link.</p>' }].concat(ps.map((p) => ({ n: 'p-' + p.id, typ: 'haken', label: p.name + ', ' + p.mail, wert: true }))), 'Einladungen senden', (f) => { const da = ps.filter((p) => f['p-' + p.id]).map((p) => person(p.id)).filter(Boolean); if (!da.length) return 'Bitte mindestens eine Person auswählen.'; const text = da.length === 1 ? 'Eine Einladung verschickt' : da.length + ' Einladungen verschickt'; if (x.einladen) x.einladen(da, text); else x.aendern(() => da.forEach(einladen), text); });
      },
      'passwort-setzen'(id) {
        const p = person(id), f = document.getElementById('passwortform'); if (!p || !f || x.einladen) return; const a = f.querySelector('#pw1').value, aus = f.querySelector('.fehler'), sag = (t) => { aus.textContent = t; aus.hidden = false; };
        if (a.length < 10) { sag('Das Passwort braucht mindestens 10 Zeichen.'); return; } if (a !== f.querySelector('#pw2').value) { sag('Die beiden Eingaben sind verschieden.'); return; }
        x.aendern(() => { p.aktiv = x.heute(); }); x.rein(id);
      }
    };
    /* Alle Zugänge auf einen Blick, nach Rolle. */
    function zugaenge() {
      if (!darf()) return null;
      const g = [['vermieter', 'Vermieter'], ['mieter', 'Mieter'], ['hausmeister', 'Hausmeister'], ['handwerker', 'Handwerker'], ['verwaltung', 'Hausverwaltung']];
      return x.zurueck('#/personal', 'Personal') + x.seite('Zugänge', 'Wer eingeladen ist und wer sich schon angemeldet hat', R.leitung(x.ich) ? '<a class="knopf zwei" href="#/rollen">Rollen und Rechte</a>' : '') + g.map((r) => { const ps = x.S.personen.filter((p) => p.rolle === r[0] && (r[0] !== 'mieter' || p.wohnung)); return x.abschnitt(r[1], zugangsListe(ps), r[0] === 'verwaltung' ? x.knopf('kollege', 'Kollegen anlegen', { k: 'textknopf', i: x.I.plus }) : ''); }).join('');
    }
    return { seite: seite, zugaenge: zugaenge, rollen: rollen, passwortSeite: passwortSeite, offene: offene, aktionen: A };
  };
})();
