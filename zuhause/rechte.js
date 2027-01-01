/* Zuhause - wer sieht und darf was. Eine einzige Stelle für alle drei
 * Zugänge, ohne Oberfläche, damit scripts/zuhause_pruefen.js sie testen kann.
 *
 * ACHTUNG: Im Prototyp laufen diese Regeln nur im Browser. Das ist KEIN
 * Schutz. Vor echten Daten müssen dieselben Regeln auf dem Server gelten. */
(function (G) {
  'use strict';
  const D = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./daten.js') : G.ZuhauseDaten;
  const finde = (liste, id) => liste.find((x) => x.id === id);

  /* Gehört diese Wohnung zu mir - als Mieter oder als Vermieter? */
  function meine(S, ich, wId) {
    const w = wId && finde(S.wohnungen, wId);
    if (!w) return false;
    /* Garagen und Stellplätze sind Einheiten wie Wohnungen (art: 'garage'), ihr Mietvertrag steht an der Einheit. */
    if (ich.rolle === 'mieter') return ich.wohnung === wId || (!!w.vertrag && w.vertrag.mieter === ich.id);
    if (ich.rolle === 'vermieter') return w.vermieter === ich.id;
    return ich.rolle === 'verwaltung';
  }
  /* Nach einem Verkauf sieht der neue Eigentümer nicht, was sein Vorgänger bezahlt hat. */
  const gehoerte = (S, ich, wId, tag) => { const w = wId && finde(S.wohnungen, wId); return !!w && D.eigentuemerAm(w, tag) === ich.id; };
  /* Wer nur eine Garage gemietet hat, wohnt nicht im Haus und sieht dort nichts weiter. */
  const haus = (S, ich, hId) => ich.rolle === 'verwaltung' || (ich.rolle === 'hausmeister' ? (finde(S.haeuser, hId) || {}).hausmeister === ich.id : S.wohnungen.some((w) => w.haus === hId && !(ich.rolle === 'mieter' && w.art === 'garage') && meine(S, ich, w.id)));
  /* Wohnungsbezogenes sieht nur, wem die Wohnung gehört oder wer dort wohnt;
   * was das ganze Haus betrifft, sehen alle im Haus. */
  const sieht = (S, ich, x) => (x.wohnung ? meine(S, ich, x.wohnung) : haus(S, ich, x.haus));

  /* Rollen in der Hausverwaltung. Meldungen, Termine, To-dos und Aufträge bis zur Freigabegrenze gehören zu jeder Rolle, alles
   * andere wird einzeln erlaubt. Die Geschäftsführung (ohne `aufgabe`) darf immer alles; nur sie vergibt Rollen. */
  const RECHTE = [
    ['teuer', 'Über der Grenze beauftragen', 'Aufträge über der Freigabegrenze vergeben und ohne Antwort des Vermieters weitermachen'],
    ['geld', 'Geld', 'Finanzen, Rechnungen, Gebühren, Hausgeld, Rücklage und Abrechnungen sehen und bearbeiten'],
    ['freigabe', 'Jahresabrechnung prüfen und freigeben', 'Als zweite Person nach dem Vier-Augen-Prinzip'],
    ['vertraege', 'Mieter und Verträge', 'Ein- und Auszug, Mietverträge, Schlüssel, Bewerber und Ordner für Vermieter'],
    ['haeuser', 'Häuser', 'Häuser, Wohnungen und Leistungen anlegen und ändern, neue Häuser übernehmen'],
    ['personen', 'Personen', 'Vermieter, Handwerker und Firmen anlegen und ändern, Zugänge einladen']];
  const AKTIONEN = {
    geld: 'rechnung heizkosten schluessel-haus anteile bezahlt gebuehr plan plan-beschluss plan-oeffnen plan-pdf zahlung monat-verbuchen zahlung-weg ruecklage-neu kontostand erlaeuterung einreichen zurueckziehen korrektur abrechnung-pdf beschluss beschluss-vermerk nachzahlung-beschluss nachzahlung-zurueck nachzahlung-verbuchen lohn steuer-pdf nk-zahlen nk-kosten nk-kosten-weg nk-fertig nk-korrigieren nk-pdf nk-arten',
    freigabe: 'handzahlen zurueckgeben freigabe-weg',
    vertraege: 'mieter-neu auszug haushalt garage-vermieten garage-frei inventar schluessel frueher-anschrift frueher-dokument frueher-weg ordner-neu ordner-name ordner-weg bewerber bewerber-weg ordner-dokument hochladen wohnung-nutzung',
    haeuser: 'haus-neu adresse wohnung-neu garage-neu leistungen wartungen uebernahme-fertig wohnungen-speichern dokument-ohne',
    personen: 'handwerker eigentuemer eigentuemerwechsel eigentuemerwechsel-zurueck einladen einladung-senden alle-einladen',
    leitung: 'wechsel tag-aendern kollege rolle-zuteilen rolle-aendern rolle-loeschen'
  };
  const BRAUCHT = {}; Object.keys(AKTIONEN).forEach((k) => AKTIONEN[k].split(' ').forEach((a) => { BRAUCHT[a] = k; }));
  const leitung = (ich) => ich.rolle === 'verwaltung' && (!ich.aufgabe || ich.aufgabe === 'leitung');
  const recht = (S, ich, k) => ich.rolle === 'verwaltung' && (leitung(ich) || (k !== 'leitung' && ((finde(S.rollen || [], ich.aufgabe) || {}).rechte || []).includes(k)));

  const R = {
    RECHTE: RECHTE,
    leitung: leitung,
    recht: recht,
    /* Gilt nur für die Hausverwaltung; bei allen anderen prüft die Aktion selbst. */
    aktion: (S, ich, a) => !ich || ich.rolle !== 'verwaltung' || !BRAUCHT[a] || recht(S, ich, BRAUCHT[a]),
    seite(S, ich, teile) {
      if (ich.rolle !== 'verwaltung') return true;
      const k = { geld: 'geld', kosten: 'geld', uebernahme: 'haeuser', zugaenge: 'personen', rollen: 'leitung', ordner: 'vertraege' }[teile[0]];
      if (teile[0] !== 'weg') return !k || recht(S, ich, k);
      return ['versammlung', 'eigentuemer'].includes(teile[2]) || recht(S, ich, 'geld') || (teile[2] === 'abrechnung' && recht(S, ich, 'freigabe'));
    },
    /* Darf diese Person einen Auftrag zu diesem Betrag direkt vergeben? Notfälle immer. */
    beauftragen: (S, ich, m, kosten, notfall) => recht(S, ich, 'teuer') || notfall || !!m.freigegeben || !(kosten > R.grenze(S, m.haus)),
    meine: meine,
    haus: haus,
    /* Alle, die am Haus arbeiten, haben denselben Zugang; der Beruf steht an der Person. Nur der Hausmeister
     * ist für ganze Häuser zuständig, alle anderen sehen nur ihre Aufträge und Termine. */
    arbeitet: (ich) => ['hausmeister', 'handwerker'].includes(ich.rolle),
    /* Der Hausmeister sieht das Haus, aber keine Kosten, Verläufe oder Personen (nur Nachnamen wie am Klingelschild):
     * nur die Meldungen, die ihm gegeben wurden, seine To-dos und was er selbst eingetragen hat. */
    todo: (S, ich, t) => ich.rolle === 'verwaltung' || (ich.rolle === 'hausmeister' && t.fuer === 'hausmeister' && haus(S, ich, t.haus)),
    meldung(S, ich, m) {
      if (R.arbeitet(ich)) return m.auftragnehmer === ich.id && ['beauftragt', 'abgeschlossen'].includes(m.status);
      /* Aufträge des Vermieters gehen den Mieter nichts an. */
      if (ich.rolle === 'mieter' && m.art === 'auftrag') return false;
      /* Zur Wohnung nur die eigenen: Der Nachmieter sieht nichts vom Vorgänger. */
      if (ich.rolle === 'mieter' && m.wohnung) return (m.mieter || m.von) === ich.id;
      return sieht(S, ich, m);
    },
    /* Zum Abstimmen braucht er die Nummer: nur bei einem Auftrag in dieser Wohnung und nur, bis er geschlossen ist. */
    telefon: (S, ich, m) => R.arbeitet(ich) && !!m.wohnung && m.status !== 'abgeschlossen' && R.meldung(S, ich, m),
    protokoll(S, ich, p) {
      if (p.intern) return ich.rolle === 'verwaltung';
      if (ich.rolle === 'hausmeister' && p.wer === ich.id) return haus(S, ich, p.haus);
      if (ich.rolle === 'mieter' && (p.wohnung || p.wohnungen)) return false;
      /* Ein Besuch in mehreren Wohnungen: Jeder Vermieter sieht ihn bei seinen eigenen. */
      if (p.wohnungen && ich.rolle === 'vermieter') return p.wohnungen.some((w) => meine(S, ich, w));
      return sieht(S, ich, p);
    },
    /* Ein Dokument gehört zu Mieter UND Wohnung: Der Nachmieter sieht nichts vom Vorgänger.
     * Unterlagen an einer Meldung (Angebot, Rechnung) nennen Kosten; `mieter` tragen
     * sie nur, wenn der Mieter sie selbst angehängt hat. */
    /* Betrifft das ganze Haus, zum Beispiel eine Bekanntmachung. */
    hausDokument: (d) => !d.wohnung && !d.meldung && !d.ordner,
    /* Ordner, die die Hausverwaltung für einen Vermieter anlegt, auch mit Bewerbungen: nur für genau diesen Vermieter. */
    ordner: (S, ich, o) => recht(S, ich, 'vertraege') || (ich.rolle === 'vermieter' && !!o && o.vermieter === ich.id),
    dokument: (S, ich, d) => (ich.rolle === 'verwaltung' && (!d.ordner || recht(S, ich, 'vertraege'))) || (d.ordner ? R.ordner(S, ich, finde(S.ordner, d.ordner)) : R.hausDokument(d) ? d.fuer !== 'verwaltung' && haus(S, ich, d.haus) && (ich.rolle === 'vermieter' || (d.fuer === 'alle' && d.art !== 'Verwaltervertrag')) : (ich.rolle === 'mieter' ? d.mieter === ich.id : d.von === ich.id || meine(S, ich, d.wohnung))),
    /* `eigen`: Der Vermieter hat den Termin selbst eingetragen. Ihn sieht nur er, auf Wunsch auch die Verwaltung.
     * fuer: 'vermieter' (Eigentümerversammlung), 'mieter' (jemand muss zu Hause sein, zum Beispiel für den Schornsteinfeger)
     * 'alle' oder 'info': Arbeiten außerhalb der Wohnungen. Niemand im Haus muss dafür etwas tun, also ist es für Mieter und
     * Vermieter kein Termin; sie lesen es im Hausprotokoll. Vermieter lesen den Besuch eines Schornsteinfegers erst danach im Wohnungsprotokoll. */
    termin: (S, ich, t) => t.eigen ? t.eigen === ich.id || (ich.rolle === 'verwaltung' && t.fuer === 'verwaltung') : t.handwerker === ich.id || (R.arbeitet(ich) && t.meldung ? R.meldung(S, ich, finde(S.meldungen, t.meldung) || {}) : sieht(S, ich, t) && (ich.rolle === 'verwaltung' || t.fuer === 'alle' || (t.fuer === 'info' ? ich.rolle === 'hausmeister' : t.fuer === (ich.rolle === 'vermieter' ? 'vermieter' : 'mieter')))),
    /* An eine Meldung anhängen: Verwaltung, der Vermieter der Wohnung und wer sie aufgegeben hat. */
    anhaengen: (S, ich, m) => R.meldung(S, ich, m) && (ich.rolle === 'verwaltung' || m.von === ich.id || m.mieter === ich.id || (ich.rolle === 'vermieter' && meine(S, ich, m.wohnung))),
    person: (S, ich, p) => ich.rolle === 'verwaltung' || p.id === ich.id || (p.rolle === 'mieter' && ich.rolle === 'vermieter' && (meine(S, ich, p.wohnung) || S.wohnungen.some((w) => meine(S, ich, w.id) && (w.frueher || []).some((f) => f.mieter === p.id)))),
    /* Kosten: Verwaltung immer, Vermieter nur für die eigene Wohnung, Mieter nie. */
    kosten: (S, ich, m) => ich.rolle === 'verwaltung' || (ich.rolle === 'vermieter' && !!m.wohnung && meine(S, ich, m.wohnung)),
    /* Rechnungen: Verwaltung alle; Vermieter die für eigene Wohnungen, die sie selbst zahlen, und die der Gemeinschaft in Häusern, an denen sie beteiligt sind; alle anderen keine. */
    gemeinschaft: (r) => !r.wohnung && !r.eigen && (r.zahlt || 'gemeinschaft') === 'gemeinschaft',
    /* `eigen`: Der Vermieter hat sie selbst für seine Unterlagen eingetragen, dann sieht nur er sie. */
    rechnung: (S, ich, r) => (r.eigen ? r.eigen === ich.id : ich.rolle === 'verwaltung' ? recht(S, ich, 'geld') || !!r.meldung : (ich.rolle === 'vermieter' && (R.gemeinschaft(r) ? haus(S, ich, r.haus) && S.wohnungen.some((w) => w.haus === r.haus && gehoerte(S, ich, w.id, r.heizkosten ? r.heizkosten + '-12-31' : r.datum)) : !!r.wohnung && (r.zahlt || 'vermieter') === 'vermieter' && gehoerte(S, ich, r.wohnung, r.datum)))),
    /* Wer eine Störung im Haus gemeldet hat, erfahren die Nachbarn nicht. */
    melder: (S, ich, m) => ich.rolle === 'verwaltung' || m.von === ich.id || (!!m.wohnung && meine(S, ich, m.wohnung)),
    /* WEG: Den Eigentümern gehört das alles gemeinsam, also sehen sie Pläne, Rücklage und Beschlüsse. Die Jahresabrechnung erst nach der
     * Freigabe durch eine zweite Person, Zahlungen anderer Eigentümer nie. */
    weg: (S, ich, hId) => (finde(S.haeuser, hId) || {}).weg === true && (ich.rolle === 'verwaltung' || (ich.rolle === 'vermieter' && haus(S, ich, hId))),
    abrechnung: (S, ich, a) => recht(S, ich, 'geld') || recht(S, ich, 'freigabe') || ich.rolle !== 'verwaltung' && (R.weg(S, ich, a.haus) && ['freigegeben', 'ersetzt'].includes(a.status)),
    zahlung: (S, ich, z) => recht(S, ich, 'geld') || recht(S, ich, 'freigabe') || (ich.rolle === 'vermieter' && (z.von ? z.von === ich.id : gehoerte(S, ich, z.wohnung, z.datum))),
    gehoerte: gehoerte,
    /* Nebenkostenabrechnung für den Mieter: Der Vermieter und die Verwaltung bearbeiten sie, der Mieter sieht seine erst, wenn sie fertig ist. */
    nebenkosten: (S, ich, n) => recht(S, ich, 'geld') || (ich.rolle === 'vermieter' ? n.vermieter === ich.id : ich.rolle === 'mieter' && n.mieter === ich.id && !!n.werte),
    /* Vier Augen: Wer eingereicht hat, prüft nicht selbst. */
    pruefen: (S, ich, a) => recht(S, ich, 'freigabe') && a.status === 'pruefung' && a.erstellt.wer !== ich.id,
    verwalten: (ich) => ich.rolle === 'verwaltung',
    freigeben: (S, ich, m) => m.status === 'freigabe' && ich.rolle === 'vermieter' && !!m.wohnung && meine(S, ich, m.wohnung),
    /* Ist beim Haus nichts vereinbart, gilt der allgemeine Wert. */
    grenze: (S, hausId) => { const h = S.haeuser.find((x) => x.id === hausId); return h && h.grenze != null ? h.grenze : S.grenze; },
    /* Über der Grenze fragt die App zuerst den Vermieter. Notfälle, eigene
     * Aufträge des Vermieters, Arbeiten am Haus und was jemand anderes zahlt, werden direkt beauftragt. */
    naechsterStatus: (S, m, kosten, notfall, zahlt) => ((zahlt || 'vermieter') === 'vermieter' && m.art === 'schaden' && m.wohnung && !notfall && !m.freigegeben && kosten > R.grenze(S, m.haus) ? 'freigabe' : 'beauftragt')
  };
  if (typeof module !== 'undefined') module.exports = R; else G.ZuhauseRechte = R;
})(typeof window !== 'undefined' ? window : globalThis);
