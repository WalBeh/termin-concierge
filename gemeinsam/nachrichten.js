// Baut Nachrichten an Kunden aus den Sprachpaketen. Der Server verschickt sie, die Verwaltung füllt damit WhatsApp vor.
(function (root) {
  const T = root.Termin,
    S = root.Sprache;
  const KINDS = [
    'bestaetigen',
    'steht',
    'erinnerung',
    'verschoben',
    'laenger',
    'vorschlag',
    'absage',
    'abgelehnt',
    'abgesagt',
    'frueher',
  ];
  // Immer mit Wochentag und Datum, denn „morgen“ stimmt nicht mehr, wenn jemand die Nachricht später liest
  const when = (b, tx, lang = b.lang) =>
    `${T.dayName(b.d, { d: '2000-01-01' }, lang)}, ${T.dateText(b.d, lang)}, ${S.fuelle(tx['zeit.uhr'], { zeit: T.hm(b.s) })}`;
  const eigen = kind => !['abgelehnt', 'abgesagt'].includes(kind);
  // Frist als Tag und Uhrzeit, ms seit 1970
  const bis = (ms, tx, lang) => {
    const w = T.wien(ms);
    return when({ d: w.d, s: w.m }, tx, lang);
  };
  // Neue Dauer: b.bisher ist die, mit der der Kunde noch rechnet
  const laenge = (b, tx, lang = b.lang) => ({
    dauer: S.dauer(tx, b.dur, lang),
    bisher: S.dauer(tx, b.bisher ?? b.dur, lang),
    ende: S.fuelle(tx['zeit.uhr'], { zeit: T.hm(b.s + b.dur) }),
  });
  // text: ganze Nachricht, kern: ohne den Zusatz (Gutscheincode, Rückzahlung), den die E-Mail eigens zeigt
  // tx: alle Texte der Sprache des Kunden, betrieb: Name, base: Adresse der App
  function message(kind, b, { tx, betrieb, base, extra = '' }) {
    const a = {
      name: b.name.trim().split(/\s+/)[0],
      wann: when(b, tx),
      leistung: tx['inhalt.leistung.' + b.svc] || b.sname,
      betrieb,
      ...(kind === 'laenger' ? laenge(b, tx) : {}),
      ...(kind === 'vorschlag' ? { alt: when(b.alt, tx, b.lang), bis: bis(b.until, tx, b.lang) } : {}),
    };
    return {
      subject: S.fuelle(tx[`nachricht.${kind}.betreff`], a),
      kern: S.fuelle(tx[`nachricht.${kind}.text`], a),
      text: S.fuelle(tx[`nachricht.${kind}.text`], a) + (extra ? ' ' + extra : ''),
      button: S.fuelle(tx[`nachricht.${kind}.knopf`], a),
      url: eigen(kind) && b.token ? `${base}/#t=${b.token}` : base + '/',
    };
  }
  // Öffnet WhatsApp oder SMS mit fertigem Text. Verschickt wird erst, wenn der Betrieb dort auf Senden tippt.
  const plain = m => `${m.text}\n\n${m.button}: ${m.url}`;
  const waLink = (phone, m) => weg.wa(phone, plain(m));
  const smsLink = (phone, m) => weg.sms(phone, plain(m));
  // Für das eigene Mailprogramm, wenn die App selbst keine E-Mails verschickt oder eine nicht zugestellt wurde
  const mailLink = (an, m) =>
    `mailto:${encodeURIComponent(an).replace(/%40/g, '@')}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(plain(m).replace(/\n/g, '\r\n'))}`;
  // Erste Zeile, wenn der Betrieb selbst ein Gespräch anfängt. Ohne Angebot, damit nichts Privates auf dem Sperrbildschirm steht.
  const kontakt = (b, { tx, betrieb }) =>
    S.fuelle(tx['nachricht.kontakt.text'], { name: b.name.trim().split(/\s+/)[0], betrieb, wann: when(b, tx) });
  const nummer = p => T.phoneKey(p).replace(/\D/g, ''),
    weg = {
      wa: (p, text) => `https://wa.me/${nummer(p)}?text=${encodeURIComponent(text)}`,
      sms: (p, text) => `sms:${T.phoneKey(p)}?&body=${encodeURIComponent(text)}`,
    };
  root.Nachricht = { KINDS, message, when, bis, laenge, waLink, smsLink, mailLink, weg, kontakt, eigen };
})(globalThis);
