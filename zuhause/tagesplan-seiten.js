/* Zuhause - die Seite „Heute“ der Hausverwaltung: der Tagesplan je Person mit Bürotag oder Außentag.
 * Gerechnet wird in tagesplan.js, hier wird nur gezeigt und eingetragen. */
(function () {
  'use strict';
  const P = window.ZuhauseTagesplan, R = window.ZuhauseRechte, D = window.ZuhauseDaten;
  window.ZuhauseTagesplanSeiten = function (x) {
    const esc = x.esc, finde = x.finde, I = x.I, alsDatum = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12), JAHR = /^20\d\d-\d\d-\d\d$/;
    const rund = (u) => { const m = Math.round((+u.slice(0, 2) * 60 + +u.slice(3)) / 5) * 5; return ende(m); };
    const WO = { buero: 'Bürotag', aussen: 'Außentag', frei: 'Frei' }, ARTEN = [['mail', 'E-Mail beantworten'], ['anruf', 'Anrufen'], ['buero', 'Etwas im Büro erledigen'], ['vorort', 'Zum Haus fahren']];
    const zeit = (m) => { m = Math.round(m / 5) * 5 || (m ? 5 : 0); return m < 60 ? m + ' Min.' : Math.floor(m / 60) + ' Std.' + (m % 60 ? ' ' + m % 60 + ' Min.' : ''); };
    const tagText = (t, o) => alsDatum(t).toLocaleDateString('de-DE', o || { weekday: 'long', day: 'numeric', month: 'long' }), hausVon = (id) => finde(x.S.haeuser, id), vorname = (p) => p.name.split(' ')[0];
    const darf = () => !!x.ich && R.verwalten(x.ich), plan = (tag) => P.plan(x.S, tag, x.heute(), { dran: x.dran });
    const link = (tag, wer) => '#/start/' + tag + (wer && wer !== x.ich.id ? '/' + esc(wer) : '');
    const ort = (a) => (a.haus && hausVon(a.haus) ? x.hausName(hausVon(a.haus)) + (a.wohnung && finde(x.S.wohnungen, a.wohnung) ? ', ' + finde(x.S.wohnungen, a.wohnung).lage : '') : '');

    /* Eine Aufgabe: links abhaken oder ein Zeichen, in der Mitte der Weg zur Sache, rechts verschieben. */
    function zeile(a, imHaus) {
      const zeichen = a.abhaken ? '<button type="button" class="abhaken" data-a="' + (a.eintrag ? 'aufgabe-fertig' : 'todo-fertig') + '" data-id="' + esc(a.eintrag || a.todo) + '" aria-label="' + esc(a.titel) + ' erledigt"><span>' + I.haken + '</span></button>' : '<span class="abhaken' + (a.rang ? '' : ' rot-text') + '">' + (a.rang === 0 ? I.achtung : a.art === 'termin' ? I.kalender : a.art === 'todo' ? I.todo : I.meldung) + '</span>';
      const art = a.eintrag && a.art !== 'vorort' && a.art !== 'buero' ? (a.art === 'mail' ? 'E-Mail' : 'Anruf') : '', w = finde(x.S.wohnungen, a.wohnung);
      const klein = [a.uhr ? '<b class="uhr">' + a.uhr + ' Uhr</b>' : '', a.warum ? '<span class="' + (a.rang < 2 && a.art !== 'termin' ? 'rot-text' : '') + '">' + esc(a.warum) + '</span>' : a.rang === 1 && a.art !== 'termin' ? '<span class="rot-text">Dringend</span>' : '', esc(art), esc(imHaus ? (w ? w.lage : '') : ort(a)), esc('ca. ' + zeit(a.minuten))].filter(Boolean).join(' · ');
      const text = '<b>' + esc(a.titel) + '</b><small>' + klein + '</small>';
      return '<div class="zeile">' + zeichen + (a.link ? '<a class="ziel" href="' + esc(a.link) + '">' + text + '</a>' : a.termin ? '<button type="button" class="ziel" data-a="termin" data-id="' + esc(a.termin) + '">' + text + '</button>' : '<button type="button" class="ziel" data-a="aufgabe-aendern" data-id="' + esc(a.eintrag) + '">' + text + '</button>') + (a.art === 'termin' ? '' : '<button type="button" class="verschieben" data-a="einplanen" data-id="' + esc(a.key) + '" aria-label="' + esc(a.titel) + ' verschieben">' + I.kalender + '</button>') + '</div>';
    }

    function halt(h, i) {
      const haus = hausVon(h.haus), ziel = D.route(haus);
      return '<li class="halt"><div class="halt-kopf"><span class="nr">' + (i + 1) + '</span><div><b><a href="#/haus/' + esc(h.haus) + '">' + esc(x.hausName(haus)) + '</a></b><small>' + esc([h.fahrt ? 'ca. ' + zeit(h.fahrt) + ' Fahrt' : '', 'gegen ' + rund(h.an) + ' Uhr', 'ca. ' + zeit(h.minuten) + ' vor Ort'].filter(Boolean).join(' · ')) + '</small>' + (h.spaet ? '<small class="rot-text">Der Termin um ' + esc(h.uhr) + ' Uhr ist so nicht zu schaffen.</small>' : '') + '</div>' + (ziel ? '<a class="kontaktweg" href="' + esc(ziel) + '" target="_blank" rel="noopener noreferrer" aria-label="Route zu ' + esc(D.adresse(haus)) + '">' + I.ort + 'Route</a>' : '') + '</div>' +
        x.liste(h.aufgaben.map((a) => zeile(a, true)), '') + (h.standort ? '' : '<p class="leise klein">Der Standort fehlt, die Reihenfolge ist geraten. ' + x.knopf('standort-hier', 'Ich bin gerade hier', { id: h.haus, k: 'textknopf' }) + ' ' + x.knopf('standort', 'Eintragen', { id: h.haus, k: 'textknopf' }) + '</p>') + '</li>';
    }

    function seite(tag0, wer0) {
      const heute = x.heute(), tage = P.naechste(heute, 5), tag = JAHR.test(tag0 || '') && tage.includes(tag0) ? tag0 : tage[0], leute = P.team(x.S), p = finde(leute, wer0) || finde(leute, x.ich.id), pl = plan(tag), q = pl.je[p.id], ich = p.id === x.ich.id, erster = tag === tage[0];
      const dringend = q.buero.filter((a) => a.rang < 2), rest = q.buero.filter((a) => a.rang >= 2), n = q.buero.length + q.haus.length + q.fest.length, halte = q.route.halte, wege = D.routeDurch(halte.map((h) => hausVon(h.haus)));
      const kopf = x.seite(tag === heute ? 'Heute' : tagText(tag, { weekday: 'long' }), (tag === heute ? tagText(tag) : tagText(tag, { day: 'numeric', month: 'long' })) + ' · ' + (ich ? '' : p.name + ' · ') + WO[q.einsatz], x.knopf('aufgabe-neu', 'Aufgabe', { i: I.plus }) + x.knopf('melden', 'Meldung', { i: I.plus, k: 'knopf zwei' }));
      const woche = '<nav class="tagwahl" aria-label="Tag">' + tage.map((t) => '<a href="' + link(t, p.id) + '"' + (t === tag ? ' aria-current="page"' : '') + '><b>' + (t === heute ? 'Heute' : esc(tagText(t, { weekday: 'short', day: 'numeric' }))) + '</b><small>' + WO[P.einsatz(x.S, p.id, t)] + '</small></a>').join('') + '</nav>';
      const wahl = leute.length > 1 ? '<nav class="tagwahl leute" aria-label="Person">' + leute.map((y) => { const z = pl.je[y.id]; return '<a href="' + link(tag, y.id) + '"' + (y.id === p.id ? ' aria-current="page"' : '') + '><b>' + esc(y.id === x.ich.id ? 'Ich' : vorname(y)) + '</b><small>' + WO[z.einsatz] + ', ' + (z.buero.length + z.haus.length + z.fest.length) + '</small></a>'; }).join('') + '</nav>' : '';
      const stand = '<p class="tagesstand">' + (n ? '<b>' + (n === 1 ? 'Eine Aufgabe' : n + ' Aufgaben') + '</b>, ungefähr ' + zeit(q.minuten) + (q.route.fahrt ? ', davon ' + zeit(q.route.fahrt) + ' Fahrt' : '') : q.einsatz === 'frei' ? 'Heute frei.'.replace('Heute', tag === heute ? 'Heute' : 'An diesem Tag') : erster ? 'Alles erledigt.' : 'Noch nichts geplant. Was vorher liegen bleibt, kommt von selbst dazu.') + '</p>' + (q.minuten > 480 ? '<div class="kasten still"><b>Das ist mehr als ein Arbeitstag</b><span>Über den Kalender rechts an der Aufgabe lässt sie sich auf einen anderen Tag oder eine andere Person legen.</span></div>' : '');
      const verwaist = pl.offen.length ? '<div class="kasten"><b>Niemand eingeteilt</b><span>' + (pl.offen.length === 1 ? 'Eine Aufgabe hat' : pl.offen.length + ' Aufgaben haben') + ' an diesem Tag niemanden.</span></div>' + x.liste(pl.offen.map((a) => zeile(a)), '') : '';
      const reise = halte.length ? x.abschnitt('Unterwegs', '<ol class="halte">' + halte.map(halt).join('') + '</ol>' + (q.route.heim ? '<p class="leise klein">Zurück im Büro gegen ' + esc(rund(ende(q.route.ende))) + ' Uhr. Zeiten geschätzt, bei Abfahrt um ' + esc((x.S.wechsel || {}).beginn || '09:00') + ' Uhr und ohne Verkehr.</p>' : ''), wege && halte.length > 1 ? '<a class="textknopf" href="' + esc(wege) + '" target="_blank" rel="noopener noreferrer">' + I.ort + 'Ganze Route</a>' : '') : '';
      const buero = q.einsatz === 'buero' || q.buero.length ? (dringend.length ? x.abschnitt('Zuerst', x.liste(dringend.map((a) => zeile(a)), '')) : '') + (rest.length || !dringend.length ? x.abschnitt(q.einsatz === 'aussen' ? 'Von unterwegs' : dringend.length ? 'Danach' : 'Zu tun', x.liste(rest.map((a) => zeile(a)), 'Gerade nichts zu tun.')) : '') : '';
      const links = verwaist + (q.fest.length ? x.abschnitt('Feste Termine', x.liste(q.fest.map((a) => zeile(a)), '')) : '') + (q.einsatz === 'aussen' ? (reise || (n ? '' : x.abschnitt('Unterwegs', '<p class="leer">Kein Haus wartet auf einen Besuch.</p>'))) + buero : buero + reise);
      const spaeter = erster && q.einsatz === 'buero' ? pl.spaeter.slice(0, 6) : [];
      const rechts = (erster ? x.besuche() : '') + (spaeter.length ? x.abschnitt('Wenn noch Zeit ist', x.liste(spaeter.map((a) => zeile(Object.assign({}, a, { warum: 'Fällig ' + x.wann(a.faellig || a.tag) }))), '')) : '') + x.terminListe();
      return kopf + woche + wahl + stand + '<div class="spalten"><div>' + links + '</div><div>' + rechts + '</div></div>' + (R.aktion(x.S, x.ich, 'wechsel') ? '<p class="textwege">' + x.knopf('tag-aendern', 'Diesen Tag ändern', { id: tag, k: 'textknopf' }) + x.knopf('wechsel', 'Büro und Außentag einstellen', { k: 'textknopf' }) + '</p>' : '');
    }
    const ende = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

    /* ---------- Eintragen ---------- */
    const felder = (a) => [{ n: 'art', typ: 'wahl', label: 'Was ist es?', opt: ARTEN, wert: a.art || 'mail' }, { n: 'text', label: 'Worum geht es?', wert: a.text, pflicht: true, hilfe: 'Zum Beispiel: Frau Falk, Frage zur Jahresabrechnung' }, { n: 'haus', typ: 'wahl', label: 'Haus', opt: [['', 'Ohne Haus']].concat(x.S.haeuser.map((h) => [h.id, x.hausName(h)])), wert: a.haus || '' }, { n: 'faellig', typ: 'date', label: 'Bis wann?', wert: a.faellig || x.heute(), pflicht: true }, { n: 'minuten', typ: 'number', label: 'Wie viele Minuten ungefähr?', wert: a.minuten || '', hilfe: 'Freiwillig' }, { n: 'dringend', typ: 'haken', label: 'Dringend', wert: a.dringend }];
    const minuten = (t) => { if (t === '') return undefined; const n = +t; return Number.isInteger(n) && n > 0 && n <= 600 ? n : NaN; };
    const lese = (f) => { const m = minuten(f.minuten); if (Number.isNaN(m)) return 'Bitte 1 bis 600 Minuten angeben.'; if (f.art === 'vorort' && !f.haus) return 'Bitte das Haus wählen.'; return { art: f.art, text: f.text, haus: f.haus || undefined, faellig: f.faellig, minuten: m, dringend: f.dringend || undefined }; };
    const punkt = (t) => { const m = String(t).match(/(-?\d{1,2}[.]\d+)\s*[,; ]\s*(-?\d{1,3}[.]\d+)/), lat = m && +m[1], lon = m && +m[2]; return m && lat > 47 && lat < 56 && lon > 5 && lon < 16 ? { lat: lat, lon: lon } : null; }, alsText = (o) => (o ? o.lat + ', ' + o.lon : '');
    const ORTHILFE = 'So wie Google Maps sie zeigt, zum Beispiel 48.137, 11.575';
    const A = {
      'aufgabe-neu'() { if (!darf()) return; x.formular('Aufgabe eintragen', felder({}), 'Eintragen', (f) => { const a = lese(f); if (typeof a === 'string') return a; x.aendern(() => { (x.S.aufgaben = x.S.aufgaben || []).push(Object.assign({ id: x.neueId('g') }, a)); }, 'Eingetragen'); }); },
      'aufgabe-aendern'(id) { const a0 = finde(x.S.aufgaben || [], id); if (!a0 || !darf()) return; x.formular('Aufgabe ändern', felder(a0), 'Speichern', (f) => { const a = finde(x.S.aufgaben, id), neu = lese(f); if (!a) return x.VERALTET; if (typeof neu === 'string') return neu; x.aendern(() => { Object.assign(a, neu); }, 'Gespeichert'); }); },
      'aufgabe-fertig'(id) { const a = finde(x.S.aufgaben || [], id); if (!a || !darf()) return; x.aendern(() => { x.S.aufgaben = x.S.aufgaben.filter((q) => q.id !== id); if (a.art === 'vorort') x.S.protokoll.push({ id: x.neueId('p'), haus: a.haus, zeit: x.jetzt(), text: a.text, wer: x.ich.id, fotos: [], intern: true }); }, 'Erledigt'); },
      einplanen(key) {
        const suche = () => P.aufgaben(x.S, x.heute(), { dran: x.dran }).find((q) => q.key === key), a = suche(); if (!a || !darf()) return;
        x.formular(a.titel, [{ n: 'tag', typ: 'date', label: 'An welchem Tag?', wert: a.tag, pflicht: true }, { n: 'wer', typ: 'wahl', label: 'Wer?', opt: [['', 'Wer an dem Tag dran ist']].concat(P.team(x.S).filter((p) => p.id !== a.nicht && (!a.leitung || P.leitet(p))).map((p) => [p.id, p.name])), wert: a.wer || '' }].concat(a.haus ? [{ n: 'ort', typ: 'wahl', label: 'Wo?', opt: [['buero', 'Im Büro'], ['haus', 'Am Haus']], wert: a.ort }] : [], [{ n: 'minuten', typ: 'number', label: 'Wie viele Minuten ungefähr?', wert: a.minuten, pflicht: true }]), 'Einplanen', (f) => {
          const b = suche(), m = minuten(f.minuten); if (!b || b.stand !== a.stand) return x.VERALTET; if (Number.isNaN(m)) return 'Bitte 1 bis 600 Minuten angeben.'; if (f.tag < x.heute()) return 'Dieser Tag ist schon vorbei.';
          if (!P.arbeitstag(f.tag)) return 'An diesem Tag wird nicht gearbeitet' + (P.feiertag(f.tag) ? ' (' + P.feiertag(f.tag) + ')' : '') + '.'; if (f.wer && P.einsatz(x.S, f.wer, f.tag) === 'frei') return 'Diese Person hat an dem Tag frei.';
          if (!b.rang && f.tag > P.abTag(x.heute())) return 'Ein Notfall kann nicht warten.';
          x.aendern(() => { (x.S.planung = x.S.planung || {})[key] = { stand: b.stand, tag: f.tag, wer: f.wer || undefined, ort: f.ort || b.ort, minuten: m }; }, 'Eingeplant für ' + tagText(f.tag));
        });
      },
      'tag-aendern'(tag) {
        if (!darf() || !JAHR.test(tag)) return; const leute = P.team(x.S);
        x.formular(tagText(tag), leute.map((p, i) => ({ n: 'p' + i, typ: 'wahl', label: p.name, opt: Object.entries(WO), wert: P.einsatz(x.S, p.id, tag) })), 'Speichern', (f) => { x.aendern(() => { x.S.tage = x.S.tage || {}; leute.forEach((p, i) => { const k = p.id + '|' + tag; delete x.S.tage[k]; if (P.einsatz(x.S, p.id, tag) !== f['p' + i]) x.S.tage[k] = f['p' + i]; }); Object.keys(x.S.tage).forEach((k) => { if (k.split('|')[1] < x.heute()) delete x.S.tage[k]; }); }, 'Gespeichert'); });
      },
      wechsel() {
        if (!darf()) return; const leute = P.team(x.S), w = x.S.wechsel || {}, drin = P.wechsel(x.S);
        x.formular('Büro und Außentag', [{ n: 'info', typ: 'html', html: '<p class="leise">Wer hier angehakt ist, wechselt sich jeden Tag ab: einer im Büro, die anderen unterwegs. Wer nicht angehakt ist, ist immer im Büro.</p>' }].concat(leute.map((p, i) => ({ n: 'p' + i, typ: 'haken', label: p.name, wert: drin.includes(p.id) })), [{ n: 'beginn', typ: 'time', label: 'Abfahrt am Außentag', wert: w.beginn || '09:00', pflicht: true }, { n: 'ort', label: 'Standort des Büros', wert: alsText(w.standort), hilfe: ORTHILFE + '. Von dort beginnt die Route.' }]), 'Speichern', (f) => {
          const o = f.ort ? punkt(f.ort) : null; if (f.ort && !o) return 'Den Standort bitte so angeben: 48.137, 11.575'; x.aendern(() => { x.S.wechsel = { wer: leute.filter((p, i) => f['p' + i]).map((p) => p.id), beginn: f.beginn, standort: o || undefined }; }, 'Gespeichert');
        });
      },
      standort(hId) { const h0 = hausVon(hId); if (!h0 || !darf()) return; x.formular('Standort ' + x.hausName(h0), [{ n: 'ort', label: 'Standort', wert: alsText(h0.standort), pflicht: true, hilfe: ORTHILFE + '. Damit stimmt die Reihenfolge der Route.' }], 'Speichern', (f) => { const h = hausVon(hId), o = punkt(f.ort); if (!h) return x.VERALTET; if (!o) return 'Bitte so angeben: 48.137, 11.575'; x.aendern(() => { h.standort = o; }, 'Gespeichert'); }); },
      'standort-hier'(hId) {
        if (!hausVon(hId) || !darf()) return; if (!navigator.geolocation) { x.hinweis('Dieses Gerät kennt seinen Standort nicht.'); return; }
        navigator.geolocation.getCurrentPosition((g) => { const h = hausVon(hId), r = (n) => Math.round(n * 1e5) / 1e5; if (h) x.aendern(() => { h.standort = { lat: r(g.coords.latitude), lon: r(g.coords.longitude) }; }, 'Standort gemerkt'); }, () => x.hinweis('Der Standort wurde nicht freigegeben.'), { enableHighAccuracy: true, timeout: 15000 });
      }
    };
    return { seite: seite, aktionen: A };
  };
})();
