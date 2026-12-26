// Termine: eintragen, verschieben, verlängern, absagen und was dabei zu merken ist.
import * as K from '../../krypto.js';
import { machFest, sageAb } from '../folgetermin.js';
import { T } from '../gemeinsam.js';
import { HOUR, isMail, MIN, must, str } from '../hilfen.js';
import { istGeklaert, kanalFuer, melde } from '../nachrichten.js';
import { ausAngebot, knapp, verschiebe } from '../termin.js';
import { GEKLAERT } from '../vorgaben.js';

export const aktionen = {
  add(salon, x, { b, c, free, auto, laenge }) {
    let undo = null;

    const phone = str(x.phone, 30),
      name = str(x.name, 60) || 'Telefonkunde',
      svc = T.svc(x.svc);
    must(svc, 'Bitte wähl ein Angebot.');
    must(!phone || T.phoneOk(phone), 'Bitte prüf die Handynummer.');
    const dur = x.dur ? laenge(x.dur) : svc.dur,
      plan = x.dur ? T.planen(dur) + svc.puf : svc.plan;
    free(x.d, x.s, plan);
    b = salon.speicher.save({
      id: 'b' + K.random(9),
      token: K.random(),
      d: x.d,
      s: x.s,
      ...ausAngebot(svc),
      dur,
      plan,
      ...(svc.ort === 'kunde' && x.adr ? { adr: str(x.adr, 160) } : {}),
      ...(x.notiz ? { notiz: str(x.notiz, 300) } : {}),
      name,
      phone,
      email: '',
      lang: c.sprachen.an.includes(x.lang) ? x.lang : c.sprachen.std,
      via: 'wa',
      src: 'tel',
      st: 'ok',
      created: Date.now(),
      msg: {},
      pay: null,
      amount: 0,
    });
    if (!phone || T.mobil(phone)) melde(salon, b, 'steht');
    else salon.speicher.save({ ...b, msg: { steht: 'weg' } }); // ans Festnetz geht keine Nachricht
    if (!auto(b, 'steht')) undo = salon.snap({ id: b.id, neu: true });
    return { undo, id: b.id };
  },
  // tel: am Telefon mit dem Kunden geklärt, weil der Betrieb absagen muss
  move(salon, x, { b, need, free, auto, alteZeit, ohne }) {
    let undo = null;

    need('ok', 'vor');
    free(x.d, x.s, T.span(b), null, ohne());
    const vor = b.st === 'vor',
      frei = !auto(b, vor ? 'steht' : 'verschoben'),
      alt = vor || (x.tel && b.src !== 'priv') ? alteZeit(x, x.sperren === true) : { z: [b] };
    if (frei) undo = salon.snap(...alt.z);
    if (vor) {
      b = machFest(salon, b, x.d, x.s, '', false);
      if (x.tel && !auto(b, 'steht')) istGeklaert(salon, b);
      return { undo };
    }
    b = verschiebe(salon, b, x.d, x.s);
    if (x.tel && knapp(salon, x.d, x.s)) b = salon.speicher.save({ ...b, kulant: true });
    if (b.src === 'priv') return { undo };
    if (b.msg.steht === 'offen') {
      const { steht, ...msg } = b.msg;
      b = { ...b, msg };
    } // die neue Zeit genügt, zwei Nachrichten braucht niemand
    melde(salon, b, 'verschoben');
    if (x.tel && !auto(b, 'verschoben')) istGeklaert(salon, b);
    return { undo };
  },
  // Neue Dauer, der Beginn bleibt. Kürzer geht es nur zurück, höchstens bis zur gebuchten Dauer. Belegte Zeit ist immer tabu, Pause und Feierabend gehen mit trotzdem.
  dauer(salon, x, { b, now, rows, need, auto, laenge }) {
    let undo = null;

    need('ok');
    must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
    must(b.d >= now.d, 'Dieser Termin ist schon vorbei.', 409);
    const dur = laenge(x.dur),
      dur0 = b.dur0 ?? b.dur;
    must(dur !== b.dur, 'So lange dauert der Termin schon.', 409);
    must(dur >= dur0, 'Kürzer als gebucht geht nicht.');
    const v = T.dehnen(rows, b, dur),
      wer = v.wer.map(r => (r.st === 'hold' ? 'jemand bucht gerade online' : r.name)).join(', ');
    must(
      v.passt,
      wer
        ? `Ab ${T.hm(v.frei)} Uhr ist belegt: ${wer}. Es ist nichts geändert.`
        : 'So lange geht es an diesem Tag nicht.',
      409,
    );
    must(
      !v.zu || x.trotzdem === true,
      v.zu === 'pause' ? 'Das reicht in deine Pause.' : 'Das reicht über deine Öffnungszeit hinaus.',
      409,
      { zu: v.zu },
    );
    // Hat der Betrieb die letzte Änderung noch nicht geschrieben, rechnet der Kunde noch mit der Dauer davor
    const kommt = T.toMs(b.d, b.s) > Date.now(),
      offen = b.msg?.laenger === 'offen',
      bisher = offen ? b.bisher : b.dur,
      { laenger, ...msg } = b.msg || {};
    if (!kommt || !auto(b, 'laenger')) undo = salon.snap(b);
    b = salon.speicher.save({ ...b, dur, dur0, plan: v.plan, bisher, msg, seq: (b.seq || 0) + 1 });
    if (kommt && dur !== bisher) melde(salon, b, 'laenger');
    return { undo }; // läuft der Termin schon, ist der Kunde da
  },
  // Absagen und gleich eine neue Zeit freihalten, oder einen offenen Vorschlag ändern
  vorschlag(salon, x, { b, c, need, free, alteZeit, ohne, nochVor }) {
    let undo = null;

    need('ok', 'vor');
    must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
    nochVor();
    const selbst = !kanalFuer(salon, b, 'vorschlag', c),
      bis = T.frist(Date.now(), x.d, x.s);
    must(!selbst || b.phone, 'Ohne Handynummer geht das nur am Telefon.');
    must(x.d !== b.d || x.s !== b.s, 'Das ist die bisherige Zeit.');
    free(x.d, x.s, T.span(b), null, ohne());
    must(bis, 'So kurzfristig geht das nur am Telefon.');
    const vor = b.st === 'vor',
      alt = vor ? b.alt : { d: b.d, s: b.s },
      { id: sperre, z } = alteZeit(x, x.sperren !== false);
    // Von Hand geschickt, zählt die Frist erst, wenn WhatsApp geöffnet wurde. Bis dahin bleibt die Zeit bis kurz vorher frei gehalten.
    b = salon.speicher.save({
      ...b,
      st: 'vor',
      d: x.d,
      s: x.s,
      alt,
      sperre,
      runde: (b.runde || 0) + !vor,
      until: selbst ? T.toMs(x.d, x.s) - 3 * HOUR : bis,
      seq: (b.seq || 0) + 1,
      wait: false,
      news: '',
      err: '',
      extra: '',
      msg: {},
    });
    melde(salon, b, 'vorschlag');
    if (selbst) undo = salon.snap(...z);
    return { undo };
  },
  // ohne: schon am Telefon geklärt, der Kunde bekommt keine Bestätigung
  confirm(salon, x, { b, need, auto }) {
    let undo = null;
    need('req');
    if (x.ohne === true || !auto(b, 'steht')) undo = salon.snap(b);
    b = salon.speicher.save({
      ...b,
      st: 'ok',
      until: null,
      news: '',
      ...(x.ohne === true ? { msg: { ...b.msg, steht: 'weg' } } : {}),
    });
    if (x.ohne !== true) melde(salon, b, 'steht');
    return { undo };
  },
  cancel(salon, x, { b, need, auto, alteZeit, nochVor }) {
    let undo = null;

    need('ok', 'req', 'vor');
    nochVor();
    const frei = !auto(b, b.st === 'req' ? 'abgelehnt' : 'absage') && !b.pay,
      z = b.st === 'ok' && x.sperren === true ? alteZeit(null, true).z : [b];
    if (frei) undo = salon.snap(...z);
    sageAb(salon, b, 'money', 'betrieb');
    return { undo };
  },
  done(salon, x, { b, need }) {
    need('ok');
    const undo = salon.snap(b);
    salon.speicher.save({ ...b, st: 'done' });
    return { undo };
  },
  noshow(salon, x, { b, need }) {
    need('ok');
    const undo = salon.snap(b);
    salon.speicher.save({ ...b, st: 'no' });
    return { undo };
  },
  // how: weg (nicht nötig), offen (doch nicht gesendet, kommt wieder in die Liste), sonst geöffnet
  mark(salon, x, { b, need }) {
    need();
    must(b.msg?.[x.kind], 'Diese Nachricht gibt es nicht.');
    const undo = salon.snap(b);
    if (x.how === 'offen') {
      salon.speicher.save({
        ...b,
        msg: { ...b.msg, [x.kind]: 'offen' },
        ...(x.kind === 'vorschlag' && b.st === 'vor' ? { until: T.toMs(b.d, b.s) - 3 * HOUR } : {}),
      });
      return { undo };
    }
    if (x.kind === 'vorschlag') {
      // die Frist, die im Text steht
      need('vor');
      const max = T.frist(Date.now(), b.d, b.s);
      must(max || x.how === 'weg', 'Dafür ist es zu knapp. Ruf bitte an.', 409);
      if (max) b.until = Number.isInteger(x.bis) && x.bis > Date.now() ? Math.min(x.bis, max) : max;
    }
    if (x.how === 'weg' && GEKLAERT.includes(x.kind)) {
      istGeklaert(salon, { ...b, msg: { ...b.msg, [x.kind]: 'weg' } });
      return { undo };
    }
    salon.speicher.save({ ...b, msg: { ...b.msg, [x.kind]: x.how === 'weg' ? 'weg' : 'auf' }, err: '' });
    return { undo };
  },
  seen(salon, x, { b, need }) {
    need();
    salon.speicher.save({ ...b, news: '', err: '' });
  },
  lang(salon, x, { b, c, need }) {
    need();
    must(c.sprachen.an.includes(x.lang), 'Diese Sprache ist nicht aktiv.');
    salon.speicher.save({ ...b, lang: x.lang });
  },
  // Adresse nachtragen, zum Beispiel am Telefon erfragt. Ab dann gehen Nachrichten per E-Mail raus, wenn das eingerichtet ist.
  email(salon, x, { b, need }) {
    need('req', 'ok', 'vor');
    must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
    const email = str(x.email, 120).toLowerCase();
    must(isMail(email), 'Bitte prüf die E-Mail-Adresse.');
    const undo = salon.snap(b);
    const { mailTot, ...r } = b;
    salon.speicher.save({ ...r, email });
    return { undo };
  },
  notiz(salon, x, { b, need }) {
    need();
    salon.speicher.save({ ...b, notiz: str(x.notiz, 300) });
  },
  // Beginn oder Ende an den Concierge gemeldet. Die App öffnet WhatsApp oder SMS nur, gesendet wird dort von Hand.
  concierge(salon, x, { b, need }) {
    need('ok', 'done', 'no');
    must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
    must(['beginn', 'ende'].includes(x.was), 'Ungültig.');
    must(x.was === 'beginn' || b.concierge?.beginn, 'Der Beginn ist noch nicht gemeldet.', 409);
    const undo = salon.snap(b);
    salon.speicher.save({ ...b, concierge: { ...(x.was === 'ende' ? b.concierge : {}), [x.was]: Date.now() } });
    return { undo };
  },
  undo(salon, x, { c, now }) {
    const u = salon.back;
    must(u && u.id === x.undo, 'Das lässt sich nicht mehr rückgängig machen.', 409);
    for (const r of u.rows) {
      if (r.neu) {
        salon.speicher.drop(r.id);
        continue;
      }
      must(
        r.src === 'priv' ||
          !T.active(r) ||
          r.d < now.d ||
          !T.busy(salon.speicher.active(now), r.d, r.id).some(([a, e]) => a < r.s + T.span(r) && e > r.s),
        'Die alte Zeit ist inzwischen vergeben.',
        409,
      );
      salon.speicher.save(r.st === 'req' ? { ...r, until: Math.max(r.until || 0, Date.now() + 15 * MIN) } : r); // eine Anfrage läuft nicht im selben Moment ab
    }
    if (u.tage) salon.speicher.setCfg({ ...c, tage: u.tage });
    salon.back = null;
  },
};
