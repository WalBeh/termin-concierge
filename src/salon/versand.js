// Arbeitet den Postausgang ab. Geht etwas nicht, wird es später noch einmal versucht.
import * as D from '../dienste.js';
import { terminDatei } from '../kalender.js';
import { kennung } from '../kennung.js';
import { N, S, T } from './gemeinsam.js';
import { HOUR, MIN } from './hilfen.js';
import { vorlagen } from './kanaele.js';
import { gescheitert, kundenbrief } from './nachrichten.js';
import { texteIn } from './sprachen.js';
import { sicht, titelVon } from './termin.js';
import { folgeMail } from './wiederkommen.js';
import { istUeberholt, sende } from './zustellung.js';

export async function verschicke(salon) {
  if (salon.sending) return salon.sending;
  salon.sending = (async () => {
    for (let i = 0; i < 40; i++) {
      const r = salon.speicher.ausgangNaechste();
      if (!r) break;
      const x = JSON.parse(r.data);
      try {
        await stelleZu(salon, r, x);
        salon.speicher.ausgangErledigt(r.id);
      } catch (e) {
        const n = r.versuche + 1,
          fest = e.status >= 400 && e.status < 500 && ![408, 409, 429].includes(e.status);
        if (r.art !== 'refund' && (n >= 5 || fest)) {
          salon.speicher.ausgangErledigt(r.id);
          gescheitert(salon, r.termin, x.kind, e.message);
        } else {
          salon.speicher.ausgangSpaeter(r.id, n, Date.now() + Math.min(12 * HOUR, MIN * 5 ** Math.min(n, 5)));
          if (r.art === 'refund')
            gescheitert(
              salon,
              r.termin,
              null,
              'Rückzahlung hat noch nicht geklappt, die App versucht es weiter. ' + e.message,
            );
        }
      }
    }
  })().finally(() => {
    salon.sending = null;
  });
  await salon.sending;
  await salon.wake();
}

export async function stelleZu(salon, r, x) {
  if (r.art === 'wieder') return folgeMail(salon, r);
  let c = salon.speicher.cfg(),
    b = salon.speicher.byId(r.termin);
  if (r.art === 'refund') {
    const s = await D.stripe(
      salon.env,
      await salon.speicher.secret('stripe'),
      'POST',
      '/refunds',
      { payment_intent: x.pi },
      're-' + x.pi,
    );
    salon.speicher.zahlung(s.id, -x.amount, 'zurück', r.termin);
    b = salon.speicher.byId(r.termin);
    if (b?.err) {
      salon.speicher.save({ ...b, err: '' });
      salon.push();
    }
    return; // neu lesen, der Termin kann inzwischen gelöscht sein
  }
  if (!b || istUeberholt(b, x)) return;
  {
    const x = sicht(b, c);
    b = x.b;
    c = { ...c, salon: x.salon };
  } // ab hier wird nichts mehr gespeichert
  const tx = texteIn(salon, b.lang, c),
    m = N.message(x.kind, b, { tx, betrieb: c.salon.name, base: c.base, extra: x.extra });
  if (r.art === 'mail') {
    if (c.mail.aus) throw new D.DienstFehler('E-Mail ist ausgeschaltet.', 400); // stand noch im Ausgang, landet in der Liste zum Selberschicken
    if (b.mailTot) throw new D.DienstFehler('An diese E-Mail-Adresse kommt nichts an.', 400); // kam heraus, während die Nachricht noch wartete
    const cal = ['steht', 'verschoben', 'laenger'].includes(x.kind),
      key = await salon.speicher.secret('resend');
    if (!key) throw new D.DienstFehler('Der Resend-Schlüssel fehlt.', 400);
    const links = cal ? T.calendarLinks(b, titelVon(salon, b, c), m.url) : null,
      s = c.salon,
      sig = [s.name, s.street, s.city, s.phone].filter(Boolean),
      kal = n => S.fuelle(tx['termin.kalender.ein'], { name: n });
    await sende(
      salon,
      key,
      {
        from: c.mail.from,
        to: b.email,
        replyTo: s.email || undefined,
        subject: m.subject,
        text: `${m.text}\n\n${m.button}:\n${m.url}\n\n${sig.join('\n')}`,
        ics: cal ? terminDatei(kennung(salon.env), b, s, m.url, titelVon(salon, b, c)) : null,
        html: kundenbrief(
          c,
          {
            lang: b.lang,
            titel: m.subject,
            text: m.kern,
            extra: x.extra,
            knopf: m.button,
            url: m.url,
            links: links
              ? [
                  [kal('Google'), links.google],
                  [kal('Outlook'), links.outlook],
                ]
              : [],
          },
          b,
          tx,
          ['absage', 'abgelehnt', 'abgesagt'].includes(x.kind),
        ),
      },
      r.id,
      id => {
        const n = salon.speicher.byId(r.termin);
        if (n) salon.speicher.save({ ...n, post: { ...n.post, [x.kind]: { id, st: 'raus', t: 0 } } });
      },
    );
  } else {
    const lang = c.sprachen.an.includes(b.lang) ? b.lang : c.sprachen.std,
      v = vorlagen(salon, c).find(v => v.kind === x.kind && v.code === lang),
      t = texteIn(salon, lang, c);
    const werte = {
      name: b.name.split(' ')[0],
      wann: N.when(b, t, lang),
      leistung: t['inhalt.leistung.' + b.svc] || b.sname,
      ...(x.kind === 'laenger' ? N.laenge(b, t, lang) : {}),
      ...(x.kind === 'vorschlag' ? { alt: N.when(b.alt, t, lang), bis: N.bis(b.until, t, lang) } : {}),
    };
    await D.waSend(salon.env, await salon.speicher.secret('wa'), c.wa.phoneId, {
      to: T.phoneKey(b.phone).slice(1),
      template: v.name,
      lang: v.language,
      vars: v.felder.map(k => werte[k]),
      token: m.url.includes('#t=') ? b.token : null,
    });
  }
}
