// Erinnerung an den nächsten Termin und die üblichen Zeiten, beides nur mit Zustimmung des Kunden.
import { FEST, KOMMEND } from '../../gemeinsam/zustand.js';
import * as D from '../dienste.js';
import * as K from '../krypto.js';
import { brief, strecke, zeitenBox } from '../post.js';
import { F, Kunden, N, S, T } from './gemeinsam.js';
import { mailOn } from './kanaele.js';
import { sqlListe } from './speicher.js';
import { texteIn } from './sprachen.js';
import { KEEP_DAYS, NACHFRIST } from './vorgaben.js';

// Bietet der Betrieb für diese Leistung eine Erinnerung an, und kann sie gerade rausgehen?
export function kannErinnern(salon, s, c) {
  return !!(s?.rhythmus && s.erinnern && mailOn(salon, c));
}

// bis: so lange nach dem passenden Tag wie der Rhythmus selbst, mindestens 30 und höchstens 180 Tage
export function merkeZeiten(salon, b, wer, aus, r) {
  const alt = salon.speicher.gewohntVon(wer, b.svc),
    ziel = T.wiederAm(b.d, r),
    bis = T.add(ziel, Math.max(30, Math.min(180, T.diff(b.d, ziel))));
  salon.speicher.legeGewohnt({
    id: alt?.id || 'g' + K.random(9),
    bis,
    wer,
    aus,
    svc: b.svc,
    zeiten: [[T.wd(b.d), b.s], ...(alt?.zeiten || [])],
  });
}

// Täglich vor dem Löschen: Aus Terminen, die gleich verschwinden, bleibt bei diesen Kunden die Zeit. Die Fristen stehen in behalten() in gemeinsam/kunden.js.
export function stammPflegen(salon, n) {
  if (!salon.speicher.stammleute().length) return;
  const alle = salon.speicher.rows("st <> 'hold'").filter(b => b.src !== 'priv'),
    ab = T.add(n.d, -KEEP_DAYS);
  for (const b of alle)
    if (b.d < ab && FEST.includes(b.st)) {
      const k = salon.speicher.stammVon(b);
      if (k) salon.speicher.legeStamm(Kunden.dazu(k, b));
    }
  const l = salon.speicher.stammleute(),
    hat = new Map(l.map(k => [k.id, []]));
  for (const b of alle) if (b.d >= ab) hat.get(salon.speicher.stammVon(b, l)?.id)?.push(b);
  for (const k of l) {
    const neu = Kunden.behalten(k, hat.get(k.id), n, svc => T.svc(svc)?.rhythmus);
    if (!neu) salon.speicher.stammWeg(k.id);
    else if (JSON.stringify(neu) !== JSON.stringify(k)) salon.speicher.legeStamm(neu);
  }
}

// Abmelden gilt für die Adresse, also für alle Angebote. Ob es sie gab, erfährt niemand.
export async function meldeAb(salon, schluessel) {
  for (const g of salon.speicher.gewohnte()) if (g.aus === schluessel) salon.speicher.ungewohnt(g.id);
  const l = new Set([
    ...salon.speicher.vorgemerkt().map(w => w.email),
    ...salon.speicher
      .rows()
      .filter(b => b.wieder)
      .map(b => b.wieder.email),
  ]);
  for (const email of l) if ((await salon.speicher.abmeldung(email)) === schluessel) wiederWeg(salon, email);
}

export function wiederWeg(salon, email) {
  salon.speicher.wiederLoeschenVon(email);
  for (const { wieder, ...b } of salon.speicher.rows().filter(b => b.wieder?.email === email)) {
    salon.speicher.save(b);
    salon.vergiss(b.id);
  } // „Rückgängig“ darf die Adresse nicht zurückholen
}

// Täglich: vergangene Termine mit Häkchen vormerken, Fälliges verschicken. Der Termin selbst wird nach 30 Tagen gelöscht, vorgemerkt bleibt nur das Nötigste.
export async function planeErinnerungen(salon, n) {
  const phones = new Set(
      salon.speicher
        .rows(`st IN (${sqlListe([...KOMMEND, 'done'])})`)
        .map(b => b.phone)
        .concat(salon.speicher.cfg().sperrliste.map(x => x.phone))
        .filter(Boolean),
    ),
    hash = new Map();
  for (const p of phones) hash.set(p, await salon.speicher.wer(p));
  const aus = new Map();
  for (const e of new Set(
    salon.speicher
      .rows()
      .map(b => b.wieder?.email)
      .filter(Boolean),
  ))
    aus.set(e, await salon.speicher.abmeldung(e));
  // Ab hier ohne Wartezeit. Was währenddessen dazukam und noch keine Kennung hat, ist morgen dran.
  const c = salon.speicher.cfg(),
    da = salon.speicher
      .rows(`st IN (${sqlListe(FEST)})`)
      .filter(b => b.d < n.d && b.src !== 'priv' && hash.has(b.phone) && (!b.wieder || aus.has(b.wieder.email)));
  for (const b of da) {
    const wer = hash.get(b.phone),
      alt = salon.speicher.vorgemerkt().filter(w => w.svc === b.svc && (w.wer === wer || w.email === b.wieder?.email));
    if (b.wieder) {
      const takt = T.svc(b.svc)?.rhythmus;
      if (takt && wer) merkeZeiten(salon, b, wer, aus.get(b.wieder.email), takt);
      const { wieder, ...r } = b;
      salon.speicher.save(r);
      salon.vergiss(b.id);
      for (const w of alt) salon.speicher.wiederLoeschen(w.id);
      const neuer = alt.find(w => w.d > b.d);
      salon.speicher.merke({
        id: 'w' + K.random(9),
        email: wieder.email,
        seit: wieder.seit,
        wer,
        svc: b.svc,
        lang: b.lang,
        d: neuer?.d || b.d,
        s: neuer?.s ?? b.s,
        termin: neuer?.termin || b.id,
      });
    } else for (const w of alt) if (w.d < b.d) salon.speicher.merke({ ...w, d: b.d, s: b.s, termin: b.id }); // war inzwischen wieder da, der Rhythmus beginnt neu
  }
  const kommt = salon.speicher.rows(`d >= ? AND st IN (${sqlListe(KOMMEND)})`, n.d).filter(b => b.src !== 'priv'),
    sperre = new Set(c.sperrliste.map(x => hash.get(x.phone)));
  for (const w of salon.speicher.vorgemerkt()) {
    const s = T.svc(w.svc),
      b = salon.speicher.byId(w.termin),
      ziel = s?.rhythmus && T.wiederAm(w.d, s.rhythmus);
    // Angebot oder Rhythmus gibt es nicht mehr, der Kunde ist nicht gekommen oder gesperrt, oder es ist zu spät
    if (!ziel || (b && !FEST.includes(b.st)) || sperre.has(w.wer) || n.d > T.add(ziel, NACHFRIST)) {
      salon.speicher.wiederLoeschen(w.id);
      continue;
    }
    if (n.d < T.add(ziel, -T.vorlauf(w.d, s.rhythmus)) || !c.web || !kannErinnern(salon, s, c)) continue;
    if (kommt.some(b => hash.get(b.phone) === w.wer || b.email === w.email)) continue; // hat schon einen Termin
    if (!freieZeiten(salon, w, s, ziel, c).length || salon.speicher.ausgangHat('wieder', w.id)) continue; // nichts frei: morgen wieder
    salon.speicher.queue('wieder', w.id, { kind: 'wieder' });
  }
  // Übliche Zeiten verschwinden, wenn der Kunde länger nicht bucht. Kommt noch ein Termin mit Häkchen, warten sie auf den.
  for (const g of salon.speicher.gewohnte())
    if (
      !T.svc(g.svc)?.rhythmus ||
      sperre.has(g.wer) ||
      (n.d > g.bis && !kommt.some(b => b.wieder && b.svc === g.svc && hash.get(b.phone) === g.wer))
    )
      salon.speicher.ungewohnt(g.id);
}

// Bis zu drei freie Zeiten an verschiedenen Tagen rund um den passenden Tag, nur was der Kunde auch online buchen kann.
// Zuerst die üblichen Zeiten des Kunden, der Rest möglichst zur selben Uhrzeit.
export function freieZeiten(salon, w, s, ziel, c) {
  const now = salon.speicher.now(),
    rows = salon.speicher.active(now);
  if (!T.angeboten(s, now)) return [];
  const um = ziel < now.d ? now.d : ziel,
    zeiten = salon.speicher.gewohntVon(w.wer, w.svc)?.zeiten || [],
    passt = x => T.online(c, rows, x, s.plan);
  const l = T.gewohnt(rows, s, s.plan, zeiten, um, now, passt, Math.min(7, T.vorlauf(w.d, s.rhythmus))),
    ok = x => !l.some(y => y.d === x.d) && passt(x),
    zeit = T.gewohnheit(zeiten)[0]?.s ?? w.s;
  while (l.length < 3) {
    const x = T.suggest(rows, s.plan, now, {}, { around: { d: um, s: zeit }, ok, s }).list[0];
    if (!x) break;
    l.push(x);
  }
  return l.sort((a, b) => (a.d < b.d ? -1 : 1));
}

export async function folgeMail(salon, r) {
  const key = await salon.speicher.secret('resend'),
    erst = salon.speicher.vorgemerkt().find(w => w.id === r.termin),
    aus = erst && (await salon.speicher.abmeldung(erst.email));
  // Nach dem Warten neu lesen: Der Kunde kann sich inzwischen abgemeldet haben
  const c = salon.speicher.cfg(),
    w = salon.speicher.vorgemerkt().find(w => w.id === r.termin),
    s = w && T.svc(w.svc);
  if (!w || !key || !kannErinnern(salon, s, c)) return;
  const lang = c.sprachen.an.includes(w.lang) ? w.lang : c.sprachen.std,
    tx = texteIn(salon, lang, c),
    ziel = T.wiederAm(w.d, s.rhythmus),
    farbe = F.toene(c.look.farbe).hell.farbe,
    betrieb = c.adrSpaet ? { ...c.salon, street: '' } : c.salon;
  const a = { betrieb: betrieb.name, leistung: tx['inhalt.leistung.' + s.id] || s.name, dauer: S.takt(tx, s.rhythmus) },
    titel = S.fuelle(tx['nachricht.wieder.betreff'], a),
    text = S.fuelle(tx['nachricht.wieder.text'], a),
    knopf = tx['nachricht.wieder.knopf'];
  const link = (art, x) => `${c.base}/#${art}=${s.id}.${x.d}.${x.s}`,
    zeiten = freieZeiten(salon, w, s, ziel, c).map(x => ({ d: x.d, s: x.s, oft: x.oft, url: link('buchen', x) })),
    davor = tx[zeiten.some(x => x.oft) ? 'nachricht.wieder.gewohnt' : 'nachricht.wieder.zeiten'],
    url = link('wieder', { d: ziel, s: w.s }),
    weg = `${c.base}/#aus=${aus}`;
  await D.mail(
    salon.env,
    key,
    {
      from: c.mail.from,
      to: w.email,
      replyTo: betrieb.email || undefined,
      subject: titel,
      headers: {
        'List-Unsubscribe': `<${c.base}/api/aus/${aus}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      text: [
        text,
        ...(zeiten.length ? [[davor, ...zeiten.map(x => `${N.when(x, tx, lang)}: ${x.url}`)].join('\n')] : []),
        `${knopf}:\n${url}`,
        [betrieb.name, betrieb.street, betrieb.city, betrieb.phone].filter(Boolean).join('\n'),
        `${tx['nachricht.wieder.grund']} ${tx['nachricht.wieder.aus']}: ${weg}`,
      ].join('\n\n'),
      html: brief({
        lang,
        titel,
        text,
        knopf,
        url,
        gruss: tx['nachricht.gruss'],
        box:
          strecke({ d: w.d, ziel, svc: s.id, sname: s.name, lang }, { tx, farbe }) +
          (zeiten.length ? zeitenBox(zeiten, { titel: davor, tx, lang, farbe }) : ''),
        fussnote: { text: tx['nachricht.wieder.grund'], link: tx['nachricht.wieder.aus'], url: weg },
        salon: betrieb,
        look: c.look,
        base: c.base,
      }),
    },
    r.id,
  );
  salon.speicher.wiederLoeschen(w.id); // genau eine E-Mail, danach ist die Adresse weg
}
