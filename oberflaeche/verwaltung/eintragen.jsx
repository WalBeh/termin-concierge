// Schnell eintragen, während der Kunde am Telefon ist: Name oder Nummer, vorgeschlagene Zeit antippen, fertig.
import { ChevronRight, Lock, MapPin, Phone, UserRound, UserRoundPlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Monat, balken } from '@/components/monat';
import { Flagge, Piktogramm } from '@/components/piktogramm';
import { jetzt } from '@/lib/server';
import { cn } from '@/lib/utils';
import { Reservieren } from './reservieren.jsx';
import { K, T, alleN, dauer, kurz, now, regel, stand, tagKurz, tagText, takt, useApp, wann } from './kern.js';
import { Merken, Rhythmus } from './merken.jsx';
import { Mitteilen, wege } from './nachricht.jsx';
import { DauerWahl } from './verlaengern.jsx';
// kasse: gerade abgeschlossener Termin, von dem aus gerechnet wird. cust: gewählter Kunde, neu: ausdrücklich niemand aus der Liste, tage und teil: angetippter Wunsch, sicht: passend, frei oder kalender
const LEER = {
  text: '',
  cust: null,
  neu: false,
  name: null,
  svc: null,
  wieder: null,
  kasse: null,
  phone: null,
  lang: null,
  dur: null,
  adr: null,
  tage: [],
  teil: null,
  sicht: null,
  tag: null,
  mehr: false,
  was: false,
};
export const Chip = ({ an, className, ...p }) => (
  <Button size="sm" variant={an ? 'default' : 'outline'} aria-pressed={!!an} className={className} {...p} />
);
const Reihe = ({ className, ...p }) => <div role="group" className={cn('flex flex-wrap gap-2', className)} {...p} />;

// Ein Termin für Kunden oder eine Zeit für dich selbst
export function Eintragen({ start, tag, onFertig }) {
  const [art, setArt] = useState('kunde'),
    [luecke, setLuecke] = useState(start?.fix || null);
  useEffect(() => setLuecke(start?.fix || null), [start]);
  const fertig = d => {
    onFertig?.(d);
    onFertig?.zu?.();
    setLuecke(null);
    setArt('kunde');
  };
  return (
    <Tabs value={art} onValueChange={setArt}>
      <TabsList>
        <TabsTrigger value="kunde">
          <UserRound />
          Für Kunden
        </TabsTrigger>
        <TabsTrigger value="ich">
          <Lock />
          Für mich
        </TabsTrigger>
      </TabsList>
      <TabsContent value="kunde">
        <FuerKunden start={start} onFertig={onFertig} />
      </TabsContent>
      <TabsContent value="ich">
        <Reservieren key={luecke ? luecke.d + luecke.s : tag} start={luecke} tag={tag} onFertig={fertig} />
      </TabsContent>
    </Tabs>
  );
}
const heisst = k => k.name || k.phone || 'Telefonkunde';
// Eine Zeile je Treffer, mit allem, woran man die richtige Person erkennt
function Treffer({ k, onWahl }) {
  const text = [
    k.name && k.phone,
    k.kommt ? `kommt ${wann(k.kommt)}` : k.war && `zuletzt ${T.dateText(k.war.d)}`,
    k.gesperrt && 'online gesperrt',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Item asChild>
      <button type="button" onClick={onWahl}>
        <ItemContent>
          <ItemTitle className="break-words">{heisst(k)}</ItemTitle>
          {text && <ItemDescription className="break-words">{text}</ItemDescription>}
        </ItemContent>
        <ItemActions>
          <ChevronRight className="size-5 text-muted-foreground" />
        </ItemActions>
      </button>
    </Item>
  );
}
// Was man am Telefon über den Kunden wissen möchte. Ältere Termine sind gelöscht, das steht dann ehrlich da.
function Karte({ k, svc, faellig, muster, onWeg }) {
  const oft = K.abstand(k, svc, now()),
    folgt = k.termine.some(b => b.svc === svc && T.active(b) && !K.besucht(b, now()));
  const { oeffne, tu } = useApp(),
    art = { req: 'Hat schon angefragt', vor: 'Vorschlag ist noch offen' }[k.kommt?.st] || 'Hat schon einen Termin';
  return (
    <section aria-label="Kunde" data-slot="kunde" className="grid gap-2 rounded-xl border bg-card px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="grid min-w-0">
          <b className="font-display text-lg leading-tight break-words">{heisst(k)}</b>
          {k.name && k.phone && <span className="text-muted-foreground tabular-nums">{k.phone}</span>}
        </div>
        <Button variant="ghost" size="sm" className="-mt-1.5 -mr-2" aria-label="Jemand anderer" onClick={onWeg}>
          Wechseln
        </Button>
      </div>
      <p>
        {k.vage && k.war ? (
          'Nur ein Vorname, ohne Nummer. Das können mehrere sein, deshalb schlägt die App keine Zeiten vor.'
        ) : k.war ? (
          <>
            Zuletzt da:{' '}
            <b className="font-medium">
              {T.DAYS[T.wd(k.war.d)]}, {T.dateText(k.war.d)}, {T.hm(k.war.s)} Uhr
            </b>
            , {k.war.sname || T.svc(k.war.svc)?.name}
          </>
        ) : (
          'In den letzten 30 Tagen nicht da. Ältere Besuche merkt sich die App nur mit Zustimmung.'
        )}
        {muster.length > 0 && (
          <>
            <br />
            Kommt meist: <b className="font-medium">{muster.join(', ')}</b>
          </>
        )}
        {oft && (
          <>
            <br />
            Kam zuletzt etwa {alleN(oft)}.
          </>
        )}
        {faellig && !folgt && (
          <>
            <br />
            {faellig.vorbei ? 'Fällig seit' : 'Wieder fällig um den'}{' '}
            <b className="font-medium">{T.dateText(faellig.am)}</b>, {alleN(faellig.takt)},{' '}
            {faellig.eigen ? 'so vereinbart' : 'wie beim Angebot üblich'}
          </>
        )}
      </p>
      {k.stamm && (
        <p className="text-sm text-muted-foreground">
          Zeiten gemerkt, zugestimmt am {tagKurz(k.stamm.seit)}.{' '}
          <Button
            variant="link"
            className="text-sm"
            onClick={() => tu('merkenWeg', { stamm: k.stamm.id }, { ok: 'Die gemerkten Zeiten sind gelöscht.' })}
          >
            Nicht mehr merken
          </Button>
        </p>
      )}
      {k.stamm && <Rhythmus key={k.stamm.id + svc} k={k.stamm} svc={svc} />}
      {k.notiz && <p className="text-sm break-words text-muted-foreground">Notiz: {k.notiz}</p>}
      {k.kommt && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-warnung-flaeche px-3 py-2 text-warnung">
          <span>
            <b className="font-semibold">{art}:</b> {kurz(k.kommt)}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="text-foreground"
            aria-label="Termin ansehen oder ändern"
            onClick={() => oeffne(k.kommt.id)}
          >
            Ändern
          </Button>
        </div>
      )}
      {(k.gefehlt > 0 || k.gesperrt) && (
        <p className="text-warnung">
          {[
            k.gefehlt > 0 && `${k.gefehlt === 1 ? 'Einmal' : `${k.gefehlt}-mal`} nicht gekommen.`,
            k.gesperrt &&
              `Online gesperrt${k.gesperrt.grund ? `: ${k.gesperrt.grund}` : ''}. Du selbst kannst eintragen.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
    </section>
  );
}
// Tag im Monat wählen, dann stehen alle freien Zeiten da
function ImKalender({ rows, dur, n, tag, setTag, zeit }) {
  const [alle, setAlle] = useState(false),
    bis = T.add(n.d, 400);
  if (!tag)
    return (
      <Monat
        immer
        von={n.d}
        bis={bis}
        start={n.d}
        heute={n.d}
        onTag={setTag}
        info={d => {
          if (d < n.d || d > bis) return null;
          const x = balken(rows, d, n),
            z = x ? T.daySlots(rows, d, dur, n, 0).length : 0;
          return !x
            ? { art: 'zu', text: 'geschlossen' }
            : { art: !z ? 'voll' : x.frei < 0.4 ? 'wenig' : 'viel', zu: x.zu, text: z ? 'frei' : 'nichts frei' };
        }}
      />
    );
  const l = T.daySlots(rows, tag, dur, n, 0),
    kurz = l.length > 12 ? l.filter(x => x.s % 30 === 0 || T.waste(rows, x.d, x.s, dur).touch) : l;
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <b className="font-medium">{tagText(tag)}</b>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setAlle(false);
            setTag(null);
          }}
        >
          Anderer Tag
        </Button>
      </div>
      {l.length ? (
        <div className="grid grid-cols-4 gap-2">
          {(alle ? l : kurz).map(x => (
            <Button key={x.s} variant="outline" className="px-0 text-lg tabular-nums" onClick={() => zeit(x)}>
              {T.hm(x.s)}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">
          {T.hours(tag) ? 'An diesem Tag ist nichts mehr frei.' : 'An diesem Tag ist zu.'}
        </p>
      )}
      {!alle && kurz.length < l.length && (
        <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setAlle(true)}>
          Alle Zeiten zeigen
        </Button>
      )}
    </div>
  );
}
function FuerKunden({ start, onFertig }) {
  const { rows, tu, cfg, sprachen, stamm } = useApp(),
    n = now(),
    alle = K.kunden(rows, cfg.sperrliste, n, stamm);
  const [q, setQ] = useState(() => {
      const { fix, von, ...x } = start || {};
      return { ...LEER, ...x, cust: von ? alle.find(k => k.termine.some(b => b.id === von))?.id || null : null };
    }),
    [fix, setFix] = useState(start?.fix || null),
    [fertig, setFertig] = useState(null),
    [runde, setRunde] = useState(0),
    laeuft = useRef(false),
    ruhe = useRef(0),
    erst = useRef(true);
  const set = x => setQ(o => ({ ...o, ...x })),
    leeren = () => {
      setQ(LEER);
      setFix(null);
      setRunde(r => r + 1);
    };
  useEffect(() => {
    if (erst.current) {
      erst.current = false;
      return;
    }
    if (start?.fix) {
      setFix(start.fix);
      setFertig(null);
      set({ sicht: null, wieder: null, tage: [], teil: null });
    }
  }, [start]);

  // Nach dem Antippen rückt alles nach. Der zweite Tipp eines Doppeltipps darf nicht treffen, was dann unter dem Finger liegt.
  const zuFrueh = () => Date.now() - ruhe.current < 500,
    waehle = x => {
      ruhe.current = Date.now();
      set(x);
    };
  // Wer? Name, Nummer oder ein ganzer Satz stehen im selben Feld
  const istNr = K.istNummer(q.text),
    p = T.parse(istNr ? '' : q.text, n),
    nr = q.phone ?? (istNr ? q.text.trim() : p.phone);
  const f = K.finden(alle, { name: q.name ?? p.name, nummer: nr }),
    c = q.cust ? alle.find(k => k.id === q.cust) : q.neu ? null : f.sicher,
    weg = !!q.cust && !c,
    unklar = weg || (!c && !q.neu && f.unklar); // weg: inzwischen gelöscht oder nicht mehr eindeutig
  const phone = c?.phone || nr || '',
    name = c?.name || (q.name ?? p.name ?? ''),
    leute = c || q.neu ? [] : f.treffer.slice(0, 5),
    getippt = !!(q.text.trim() || q.neu);
  // Was?
  const da = T.SERVICES.filter(s => !stand(s).vorbei),
    liste = da.length ? da : T.SERVICES,
    svc =
      [q.svc, p.svc, c?.svc].find(x => liste.some(s => s.id === x)) ||
      (liste.find(s => T.spanne(s, n)[0] === n.d) || liste[0]).id,
    lang = q.lang || (cfg.sprachen.an.includes(c?.lang) ? c.lang : cfg.sprachen.std);
  const leistung = T.svc(svc),
    adr = q.adr ?? (c?.adr || ''),
    dur = q.dur ? T.planen(q.dur) + (leistung.puf || 0) : leistung.plan,
    s = regel(leistung);
  const klar = !q.was && (p.svc || c?.svc) === svc; // schon bekannt: Dann stehen die Zeiten gleich darunter statt der ganzen Auswahl
  const eigener = K.rhythmus(c, leistung)?.takt,
    takte = [4, 5, 6].map(w => ({ n: w, e: 'w' }));
  if (eigener && !takte.some(w => takt(w) === takt(eigener))) takte.unshift(eigener);
  // Wann? Gesagt oder angetippt geht vor, „In 5 Wochen“ zählt ab heute. Sonst zählen Rhythmus und übliche Zeiten, gerechnet ab dem letzten Besuch.
  const zeiten = c ? K.zeiten(c, n, svc) : [],
    muster = K.muster(zeiten),
    getipptWunsch = q.tage.length > 0 || !!q.teil,
    gewuenscht = p.hasTime || getipptWunsch;
  const faellig = K.faellig(c, leistung, n),
    kasse = q.kasse?.svc === svc ? q.kasse : null,
    dran = kasse ? T.wiederAm(kasse.d, kasse.takt) : faellig?.am,
    ziel = q.wieder ? T.wiederAm(n.d, q.wieder) : dran > n.d ? dran : n.d,
    spaeter = ziel > n.d;
  const sicht = q.sicht || (fix || gewuenscht || q.wieder || kasse || zeiten.length ? 'passend' : 'frei');
  let r = [],
    at = null,
    hit = false,
    info;
  const rund = () => {
    const mo = T.weekOf(ziel);
    return T.quick(
      rows,
      dur,
      n,
      { days: [ziel, ...[0, 1, 2, 3, 4, 5].map(i => T.add(mo, i)).filter(d => d !== ziel)] },
      6,
      null,
      s,
    ).list;
  };
  if (sicht === 'frei') {
    r = K.naechste(rows, dur, n, s, q.mehr ? 18 : 6);
    info = 'Die nächsten freien Zeiten:';
  } else if (sicht === 'passend') {
    if (fix) {
      hit = T.isFree(rows, fix.d, fix.s, dur, n);
      const m = T.quick(rows, dur, n, { days: [fix.d], at: fix.s }).list;
      r = hit ? [fix, ...m.filter(x => x.s !== fix.s || x.d !== fix.d)].slice(0, 6) : m;
      at = fix.s;
    } else if (gewuenscht) {
      const x = T.quick(
        rows,
        dur,
        n,
        {
          ...(p.hasTime ? p : {}),
          ...(getipptWunsch
            ? {
                at: null,
                ...K.wunsch(
                  q.tage,
                  q.teil,
                  q.tage.length || spaeter ? (spaeter ? (T.weekOf(ziel) < n.d ? n.d : T.weekOf(ziel)) : n.d) : null,
                ),
              }
            : {}),
        },
        6,
        null,
        s,
      );
      r = x.list;
      hit = x.hit;
      at = getipptWunsch ? null : p.at;
      info = at == null && x.exact === false ? 'Da ist nichts frei. Am nächsten dran:' : 'Das passt zum Wunsch:';
    } else if (zeiten.length) {
      r = K.passend(rows, leistung, dur, zeiten, ziel, jetzt(), s);
      if (!r.length) r = rund();
      info = `${muster.length ? 'Passt zu den üblichen Zeiten' : 'Ähnlich wie beim letzten Mal'}${spaeter ? `, rund um den ${T.dateText(ziel)}` : ''}:`;
    } else if (q.wieder || kasse) {
      r = rund();
      info = `Rund um den ${T.dateText(ziel)}:`;
    } else
      info = c ? 'Übliche Zeiten sind nicht bekannt. Frag, wann es am besten passt:' : 'Frag, wann es am besten passt:';
  }
  if (hit) info = `${T.hm(at)} Uhr ist frei. Zeit antippen, fertig.`;
  else if (at != null) info = `${T.hm(at)} Uhr geht nicht. Am nächsten dran:`;
  const leer =
    !r.length &&
    (sicht === 'frei' || (sicht === 'passend' && (fix || gewuenscht || q.wieder || kasse || zeiten.length)));

  async function nimm(x) {
    if (laeuft.current || unklar || zuFrueh()) return;
    laeuft.current = true; // ein zweiter Tipp darf nicht doppelt eintragen
    try {
      const j = await tu(
        'add',
        {
          d: x.d,
          s: x.s,
          svc,
          name,
          phone,
          lang,
          ...(q.dur ? { dur: q.dur } : {}),
          ...(leistung.ort === 'kunde' ? { adr } : {}),
        },
        { ok: `${name || 'Telefonkunde'}: ${wann(x)}` },
      );
      if (!j) return;
      ruhe.current = Date.now();
      onFertig?.(x.d);
      if (phone) setFertig({ id: j.id });
      else {
        setFertig(null);
        if (onFertig?.zu) onFertig.zu();
      }
      leeren();
    } finally {
      laeuft.current = false;
    }
  }
  const wuensche = x => {
    setFix(null);
    set({ sicht: 'passend', ...x });
  };
  const gerade = fertig && rows.find(b => b.id === fertig.id);
  if (gerade?.st === 'ok')
    return (
      <div className="grid gap-4">
        <div className="rounded-xl bg-gut-flaeche p-4 text-gut">
          <b className="font-display text-xl">{gerade.name} steht</b>
          <p>
            {wann(gerade)}, {gerade.sname}
          </p>
        </div>
        {gerade.msg.steht === 'auto' ? (
          <p>Die Bestätigung geht automatisch raus.</p>
        ) : gerade.msg.steht === 'weg' ? (
          <p>
            {wege(gerade).length
              ? 'Am Telefon geklärt, es ist nichts mehr zu tun.'
              : 'Ans Festnetz geht keine Nachricht. Nenn Tag und Uhrzeit am besten gleich noch einmal.'}
          </p>
        ) : (
          gerade.msg.steht === 'offen' && <Mitteilen b={gerade} kind="steht" titel="Weiß der Kunde Bescheid?" />
        )}
        <Merken b={gerade} />
        <Button variant="secondary" onClick={() => setFertig(null)}>
          Noch einen eintragen
        </Button>
      </div>
    );
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <div className="relative">
          <Input
            className="pr-11"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            aria-label="Name oder Nummer, auch mit Angebot und Zeit"
            placeholder="Name oder Nummer"
            value={q.text}
            onChange={e => {
              const text = e.target.value;
              set({ text, kasse: null, cust: null, neu: false, name: null, phone: null, svc: null, sicht: null });
              if (!K.istNummer(text) && T.parse(text, n).hasTime) setFix(null);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (hit && r[0] && !unklar && !leute.length && !e.repeat) nimm(r[0]);
                else e.target.blur();
              }
            }}
          />
          {(q.text || q.cust || q.neu || q.svc || q.wieder || kasse || gewuenscht || fix) && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-0.5 right-0.5"
              aria-label="Leeren"
              onClick={leeren}
            >
              <X />
            </Button>
          )}
        </div>
        {!getippt && !c && (
          <p className="text-sm text-muted-foreground">
            Ein paar Buchstaben oder die letzten Ziffern genügen. Es geht auch ein ganzer Satz, zum Beispiel: Anna
            morgen halb vier.
          </p>
        )}
      </div>
      {c && (
        <Karte
          k={c}
          svc={svc}
          faellig={faellig}
          muster={muster}
          onWeg={() => {
            if (!zuFrueh())
              waehle({
                cust: null,
                kasse: null,
                neu: true,
                svc: null,
                sicht: null,
                name: q.cust && !q.text ? '' : null,
              });
          }}
        />
      )}
      {leute.length > 0 && (
        <div className="grid gap-2" aria-live="polite">
          <p className="font-medium">{unklar ? 'Wer ist es?' : 'Ist es jemand davon?'}</p>
          <ItemGroup>
            {leute.map(k => (
              <Treffer key={k.id} k={k} onWahl={() => waehle({ cust: k.id, phone: null })} />
            ))}
            <Item asChild>
              <button
                type="button"
                onClick={() => waehle({ neu: true, ...(istNr && !T.phoneOk(nr) ? { phone: '' } : {}) })}
              >
                <ItemContent>
                  <ItemTitle className="flex items-center gap-2">
                    <UserRoundPlus className="size-4.5" />
                    Jemand anderer
                  </ItemTitle>
                </ItemContent>
              </button>
            </Item>
          </ItemGroup>
          {f.treffer.length > 5 && (
            <p className="text-sm text-muted-foreground">Es gibt noch mehr. Tipp etwas mehr ein.</p>
          )}
        </div>
      )}
      {!unklar && ((!c && getippt) || (c && (!c.phone || !c.name))) && (
        <div className="grid gap-2">
          {!c && !(istNr && q.phone == null && !T.phoneOk(nr)) && (
            <p className="text-sm text-muted-foreground">
              Nicht gespeichert, wird neu eingetragen. Name oder Nummer reicht, beides ist freiwillig.
            </p>
          )}
          {(istNr || c ? !c?.name : q.name != null) && (
            <div className="relative">
              <UserRound className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-10"
                autoComplete="off"
                autoCapitalize="words"
                aria-label="Name (freiwillig)"
                placeholder="Name (freiwillig)"
                maxLength={60}
                value={q.name ?? ''}
                onChange={e => set({ name: e.target.value })}
              />
            </div>
          )}
          {!c?.phone && (
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-10"
                type="tel"
                autoComplete="off"
                aria-label="Handynummer (freiwillig)"
                placeholder="Handynummer (freiwillig)"
                value={nr || ''}
                onChange={e => set({ phone: e.target.value })}
              />
            </div>
          )}
          {!c?.phone &&
            (nr ? (
              !T.phoneOk(nr) && (
                <p className="text-sm text-warnung">
                  {istNr && q.phone == null
                    ? 'Dazu ist niemand gespeichert. Für einen neuen Kunden brauchst du die ganze Nummer, mit Vorwahl.'
                    : 'Die Nummer ist noch nicht vollständig, sie braucht die Vorwahl.'}
                </p>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                Ohne Nummer gibt es keine Bestätigung und keine Erinnerung.
              </p>
            ))}
        </div>
      )}
      {!klar && (
        <div className="grid gap-2">
          <p className="font-medium">Angebot und Dauer</p>
          <Reihe aria-label="Angebot">
            {liste.map(s => (
              <Chip key={s.id} an={svc === s.id} onClick={() => set({ svc: s.id, dur: null })}>
                <Piktogramm name={s.icon} />
                {s.name}
              </Chip>
            ))}
            <DauerWahl
              key={svc + runde}
              className="h-10"
              value={q.dur || leistung.dur}
              onChange={dur => set({ dur })}
            />
          </Reihe>
        </div>
      )}
      {leistung.ort === 'kunde' && (
        <div className="relative">
          <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-10"
            autoComplete="off"
            aria-label="Adresse des Kunden"
            placeholder="Adresse des Kunden"
            value={adr}
            onChange={e => set({ adr: e.target.value })}
          />
        </div>
      )}
      {phone && cfg.sprachen.an.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Nachrichten auf</span>
          {sprachen
            .filter(s => cfg.sprachen.an.includes(s.code))
            .map(s => (
              <Button
                key={s.code}
                variant={lang === s.code ? 'secondary' : 'ghost'}
                size="icon"
                aria-pressed={lang === s.code}
                aria-label={s.name}
                title={s.name}
                onClick={() => set({ lang: s.code })}
              >
                <Flagge code={s.flagge} className="size-6" />
              </Button>
            ))}
        </div>
      )}
      <div className="-mb-1 flex items-center justify-between gap-2">
        <h3 className="text-lg leading-snug font-bold">
          {!c && `${name || 'Telefonkunde'}, `}
          {leistung.name}, {dauer(q.dur || leistung.dur)}
        </h3>
        {klar && (
          <Button variant="outline" size="sm" aria-label="Angebot oder Dauer ändern" onClick={() => set({ was: true })}>
            Ändern
          </Button>
        )}
      </div>
      {unklar ? (
        <Alert variant="warnung">
          <AlertDescription>
            {weg
              ? 'Bei diesem Kunden hat sich gerade etwas geändert. Such ihn bitte noch einmal.'
              : 'Tipp zuerst oben an, wer es ist. Dann kommen die Zeiten.'}
          </AlertDescription>
        </Alert>
      ) : (
        <Tabs
          value={sicht}
          onValueChange={sicht => {
            if (sicht !== 'passend') setFix(null);
            set({ sicht, tag: null, mehr: false });
          }}
        >
          <TabsList>
            <TabsTrigger value="passend" className="px-1 text-[0.95rem] whitespace-nowrap">
              Passend
            </TabsTrigger>
            <TabsTrigger value="frei" className="px-1 text-[0.95rem] whitespace-nowrap">
              Nächste freie
            </TabsTrigger>
            <TabsTrigger value="kalender" className="px-1 text-[0.95rem] whitespace-nowrap">
              Im Kalender
            </TabsTrigger>
          </TabsList>
          <TabsContent value={sicht} className="grid gap-3">
            {sicht === 'kalender' ? (
              <ImKalender rows={rows} dur={dur} n={n} tag={q.tag} setTag={tag => set({ tag })} zeit={nimm} />
            ) : (
              <>
                <p role="status" className="text-muted-foreground">
                  {leer
                    ? `So lange am Stück ist ${s?.von ? 'in diesem Zeitraum' : 'in den nächsten 8 Wochen'} nichts frei. Wähl eine kürzere Dauer.`
                    : info}
                </p>
                {r.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {r.map((x, i) => (
                      <button
                        key={x.d + x.s}
                        type="button"
                        data-slot="zeit"
                        onClick={() => nimm(x)}
                        className={cn(
                          'grid content-start rounded-xl border px-1 py-2.5 text-center text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                          !i && (hit || x.warum)
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input bg-card hover:border-primary/60 hover:bg-accent',
                        )}
                      >
                        <b className="font-display text-2xl leading-tight tabular-nums">{T.hm(x.s)}</b>
                        {T.diff(n.d, x.d) < 2 ? T.dayName(x.d, n) : T.dayShort(x.d) + ', ' + T.dateText(x.d)}
                        {x.warum && <span className="font-medium">{x.warum}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {r.some(x => !T.passt(leistung, x.d)) && (
                  <p className="text-warnung">
                    Kunden können das an diesen Tagen nicht buchen ({stand(leistung).text}). Du kannst es trotzdem
                    eintragen.
                  </p>
                )}
                {sicht === 'frei' && !q.mehr && r.length === 6 && (
                  <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => set({ mehr: true })}>
                    Spätere zeigen
                  </Button>
                )}
                {sicht === 'passend' && (
                  <div className="grid gap-2 border-t pt-3">
                    {r.length > 0 && <span className="text-sm text-muted-foreground">Lieber anders?</span>}
                    <Reihe aria-label="Wochentag">
                      {[1, 2, 3, 4, 5, 6, 0]
                        .filter(w => T.OPEN[w])
                        .map(w => {
                          const an = q.tage.includes(w);
                          return (
                            <Chip
                              key={w}
                              an={an}
                              className="min-w-11 px-2.5"
                              aria-label={T.DAYS[w]}
                              onClick={() => wuensche({ tage: an ? q.tage.filter(x => x !== w) : [...q.tage, w] })}
                            >
                              {T.DAYS[w].slice(0, 2)}
                            </Chip>
                          );
                        })}
                    </Reihe>
                    <Reihe className="gap-1.5" aria-label="Tageszeit">
                      {K.TEILE.map(([k, l]) => (
                        <Chip
                          key={k}
                          className="px-2"
                          an={q.teil === k}
                          onClick={() => wuensche({ teil: q.teil === k ? null : k })}
                        >
                          {l}
                        </Chip>
                      ))}
                    </Reihe>
                    <Reihe className="gap-1.5" aria-label="Wieder in">
                      {takte.map(w => {
                        const jetzt = q.wieder || kasse?.takt,
                          an = !!jetzt && takt(jetzt) === takt(w);
                        return (
                          <Chip
                            key={takt(w)}
                            className="px-2"
                            an={an}
                            onClick={() => wuensche({ wieder: an ? null : w, kasse: null })}
                          >
                            In {takt(w)}
                          </Chip>
                        );
                      })}
                    </Reihe>
                  </div>
                )}
              </>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
