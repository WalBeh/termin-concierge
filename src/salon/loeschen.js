// Kundendaten auf Wunsch löschen: suchen, zeigen, löschen.
import { VEREINBART } from '../../gemeinsam/zustand.js';
import { Suche, T } from './gemeinsam.js';
import { isMail, must, str } from './hilfen.js';

// Alle Termine eines Kunden, gesucht über Termin, Nummer oder E-Mail. Hat ein Treffer eine weitere Nummer oder E-Mail, zählt auch die.
// Vorgemerkte Erinnerungen gehören dazu. kennungen kommt aus dieser Methode, damit danach alles ohne Wartezeit läuft.
export async function alleKennungen(salon, x) {
  const m = new Map();
  for (const p of new Set(
    [
      str(x.phone, 30),
      T.phoneOk(str(x.q, 30)) ? str(x.q, 30) : '',
      ...[...salon.speicher.rows(), ...salon.speicher.stammleute()].map(b => b.phone),
    ]
      .filter(Boolean)
      .map(T.phoneKey),
  ))
    m.set(p, await salon.speicher.wer(p));
  for (const e of new Set(
    [
      x.email,
      x.q,
      ...salon.speicher.rows().flatMap(b => [b.email, b.wieder?.email]),
      ...salon.speicher.vorgemerkt().map(w => w.email),
    ]
      .map(e => str(e, 120).toLowerCase())
      .filter(isMail),
  ))
    m.set(e, await salon.speicher.abmeldung(e));
  return m;
}

export function spurenVon(salon, x, kennungen) {
  const b0 = x.id ? salon.speicher.byId(x.id) : null,
    phone = str(x.phone, 30),
    email = str(x.email, 120).toLowerCase();
  must(!x.id || (b0 && b0.src !== 'priv' && b0.st !== 'hold'), 'Diesen Termin gibt es nicht mehr.', 409);
  must(b0 || phone || email, 'Trag eine Handynummer oder E-Mail-Adresse ein.');
  must(!phone || T.phoneOk(phone), 'Bitte prüf die Handynummer.');
  must(!email || isMail(email), 'Bitte prüf die E-Mail-Adresse.');
  const tel = new Set(phone ? [T.phoneKey(phone)] : []),
    mails = new Set(email ? [email] : []),
    da = new Set(),
    alle = salon.speicher.rows("st <> 'hold'").filter(b => b.src !== 'priv'),
    vor = [
      ...salon.speicher.vorgemerkt(),
      ...salon.speicher.gewohnte(),
      ...salon.speicher.stammleute().map(k => ({ ...k, stamm: true })),
    ],
    erinnerungen = new Set();
  for (let mehr = true; mehr;) {
    mehr = false;
    for (const b of alle)
      if (
        !da.has(b) &&
        (b.id === b0?.id ||
          (b.phone && tel.has(T.phoneKey(b.phone))) ||
          (b.email && mails.has(b.email)) ||
          (b.wieder && mails.has(b.wieder.email)) ||
          [...erinnerungen].some(
            w => w.termin === b.id || (b.phone && w.wer && w.wer === kennungen.get(T.phoneKey(b.phone))),
          ))
      ) {
        da.add(b);
        if (b.phone) tel.add(T.phoneKey(b.phone));
        if (b.email) mails.add(b.email);
        if (b.wieder) mails.add(b.wieder.email);
        mehr = true;
      }
    for (const w of vor)
      if (
        !erinnerungen.has(w) &&
        (mails.has(w.email) ||
          (w.aus && [...mails].some(e => kennungen.get(e) === w.aus)) ||
          (w.wer && [...tel].some(t => kennungen.get(t) === w.wer)) ||
          (w.stamm && tel.has(T.phoneKey(w.phone))) ||
          [...da].some(b => b.id === w.termin))
      ) {
        erinnerungen.add(w);
        if (w.email) mails.add(w.email);
        mehr = true;
      }
  }
  return { phone, email, tel, mails, termine: alle.filter(b => da.has(b)), erinnerungen: [...erinnerungen] };
}

// Unscharfe Suche nach Name, Nummer oder E-Mail. Sie schlägt nur Kunden vor. Gelöscht wird immer über die genauen Angaben des gewählten Kunden.
export function kundeFinden(salon, x, c, kennungen) {
  const q = str(x.q, 120),
    wert = y => Suche.treffer(q, y),
    liste = [],
    da = new Set(),
    nummern = new Set();
  must(q.length >= 2, 'Bitte tipp mindestens zwei Zeichen ein.');
  const gut = l =>
    l
      .map(y => [wert(y), y])
      .filter(([w]) => w < 9)
      .sort((a, b) => a[0] - b[0] || (b[1].d || '').localeCompare(a[1].d || ''));
  const dazu = (w, wer, y) => {
      const s = spurenVon(salon, wer, kennungen);
      for (const r of [...s.termine, ...s.erinnerungen]) da.add(r.id);
      for (const t of s.tel) nummern.add(t);
      const zuletzt = s.termine.at(-1),
        name = y.name || zuletzt?.name || '';
      liste.push({
        wer,
        name,
        phone: y.phone || zuletzt?.phone || '',
        email: [y.email].flat().find(Boolean) || [...s.mails][0] || '',
        namen: [...new Set(s.termine.map(b => b.name))].filter(n => n !== name).slice(0, 3),
        anzahl: s.termine.length,
        letzter: zuletzt?.d,
        erinnerung: s.erinnerungen.some(w => w.email),
        gewohnt: s.erinnerungen.some(w => w.zeiten && !w.stamm),
        stamm: s.erinnerungen.some(w => w.stamm),
        gesperrt: c.sperrliste.some(z => s.tel.has(z.phone)),
        genau: w === 0,
      });
    },
    voll = () => liste.length >= 12;
  let mehr = false;
  const nimm = (l, schon, wer) => {
    for (const [w, y] of l) {
      if (schon(y)) continue;
      if (voll()) {
        mehr = true;
        return;
      }
      dazu(w, wer(y), y);
    }
  };
  nimm(
    gut(
      salon.speicher
        .rows("st <> 'hold'")
        .filter(b => b.src !== 'priv')
        .map(b => ({ id: b.id, d: b.d, name: b.name, phone: b.phone, email: [b.email, b.wieder?.email] })),
    ),
    y => da.has(y.id),
    y => ({ id: y.id }),
  );
  nimm(
    gut(salon.speicher.stammleute().map(k => ({ id: k.id, d: k.war?.d, name: k.name, phone: k.phone }))),
    y => da.has(y.id),
    y => ({ phone: y.phone }),
  );
  nimm(
    gut(salon.speicher.vorgemerkt().map(w => ({ id: w.id, d: w.d, email: w.email }))),
    y => da.has(y.id),
    y => ({ email: y.email }),
  );
  nimm(
    gut(c.sperrliste.map(s => ({ name: s.name, phone: s.phone }))),
    y => nummern.has(y.phone),
    y => ({ phone: y.phone }),
  );
  // Übliche Zeiten haben nur Kennungen, die findet nur die genaue Nummer oder E-Mail
  const qm = q.toLowerCase(),
    k = isMail(qm) ? { email: qm } : T.phoneOk(q) ? { phone: q } : null,
    z = k && kennungen.get(k.email || T.phoneKey(q));
  if (z)
    nimm(
      salon.speicher
        .gewohnte()
        .filter(g => [g.wer, g.aus].includes(z))
        .map(g => [0, { id: g.id, ...k }]),
      y => da.has(y.id),
      () => k,
    );
  return { treffer: liste.sort((a, b) => b.genau - a.genau), mehr };
}

// Solange zu einem kommenden Termin Geld offen ist, muss er zuerst abgesagt werden. Sonst wüsste niemand mehr, wem es gehört.
export function geldOffen(b) {
  return b.st === 'pay'
    ? 'zahlt'
    : b.pay && VEREINBART.includes(b.st) && T.toMs(b.d, b.s) > Date.now()
      ? 'anzahlung'
      : undefined;
}

export function spurenZeigen(salon, x, c, kennungen) {
  const { tel, termine, erinnerungen } = spurenVon(salon, x, kennungen),
    offen = code => (code && salon.speicher.gutscheinOffen(code) ? code : undefined);
  return {
    termine: termine.map(b => ({
      id: b.id,
      d: b.d,
      s: b.s,
      st: b.st,
      name: b.name,
      phone: b.phone,
      email: b.email,
      sname: b.sname,
      kommt: T.active(b) && T.toMs(b.d, b.s) > Date.now(),
      bezahlt: !!b.pay,
      geld: geldOffen(b),
      code: offen(b.end?.code || b.gut?.code),
    })),
    erinnerungen: erinnerungen.map(w => ({
      id: w.id,
      termin: w.termin,
      email: w.email,
      d: w.stamm ? w.war?.d : w.d,
      ...(w.stamm
        ? {
            stamm: true,
            name: w.name,
            je: Object.entries(w.je || {}).map(([svc, x]) => ({
              sname: T.svc(svc)?.name || svc,
              d: x.d,
              takt: x.takt,
            })),
          }
        : {}),
      zeiten: w.zeiten && T.gewohnheit(w.zeiten).map(g => [g.wd, g.s]),
      sname: T.svc(w.svc)?.name || '',
    })),
    sperren: c.sperrliste.filter(s => tel.has(s.phone)),
  };
}

// ids: was weg soll, gesehen: was die Vorschau gezeigt hat. Kam inzwischen etwas dazu, wird nichts gelöscht.
// Zahlungsbelege und offene Rückzahlungen bleiben, darin stehen keine Namen. Neue Tabellen mit Kundendaten gehören auch hierher und in die Vorschau.
export function kundeLoeschen(salon, x, c, kennungen) {
  const { phone, tel, termine, erinnerungen } = spurenVon(salon, x, kennungen),
    alle = [...termine, ...erinnerungen],
    liste = l => (Array.isArray(l) ? l.map(String) : []),
    ids = new Set(liste(x.ids)),
    gesehen = new Set(liste(x.gesehen)),
    weg = termine.filter(b => ids.has(b.id)),
    mailWeg = erinnerungen.filter(w => ids.has(w.id));
  must(
    gesehen.size === alle.length && alle.every(b => gesehen.has(b.id)) && weg.length + mailWeg.length === ids.size,
    'Inzwischen hat sich etwas geändert. Es ist nichts gelöscht, bitte sieh noch einmal nach.',
    409,
  );
  must(
    !weg.some(b => geldOffen(b)),
    'Zu einem kommenden Termin gibt es eine Anzahlung. Sag ihn zuerst ab, dann kannst du löschen.',
    409,
  );
  const nummern = new Set([
      ...(phone ? [T.phoneKey(phone)] : []),
      ...weg.filter(b => b.phone).map(b => T.phoneKey(b.phone)),
    ]),
    betroffen = c.sperrliste.filter(s => tel.has(s.phone) && nummern.has(s.phone));
  must(weg.length || mailWeg.length || betroffen.length, 'Es ist nichts zum Löschen ausgewählt.');
  for (const b of weg) {
    salon.speicher.ausgangLeeren(b.id);
    salon.speicher.limitWeg('wahl:' + b.id);
    salon.speicher.drop(b.id);
  }
  for (const w of mailWeg) {
    salon.speicher.ausgangLeeren(w.id);
    salon.speicher.wiederLoeschen(w.id);
    salon.speicher.ungewohnt(w.id);
    salon.speicher.stammWeg(w.id);
  }
  // Eine Sperre bleibt nur als Nummer, außer der Betrieb hebt sie gleich mit auf
  if (betroffen.length)
    salon.speicher.setCfg({
      ...c,
      sperrliste:
        x.entsperren === true
          ? c.sperrliste.filter(s => !betroffen.includes(s))
          : c.sperrliste.map(s => (betroffen.includes(s) ? { ...s, name: '', grund: '' } : s)),
    });
  salon.back = null; // sonst käme der Kunde über „Rückgängig“ zurück
  return { anzahl: weg.length };
}
