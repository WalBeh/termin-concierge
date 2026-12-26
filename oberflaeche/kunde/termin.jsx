// Der eigene Termin über den persönlichen Link: ansehen, bestätigen, verschieben, absagen.
import {
  BellRing,
  CalendarClock,
  CalendarPlus,
  Check,
  Hourglass,
  Mail,
  MessageCircle,
  RotateCcw,
  Ticket,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Feld, Haken } from '@/components/feld';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { api } from '@/lib/server';
import { Countdown, Zettel, rechnung } from './buchen.jsx';
import { T, fest, langerTag, letzter, takt, wann } from './sprache.js';
import { Kalender as Monatskalender } from './zeiten.jsx';

const apple =
    /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
  android = /Android/.test(navigator.userAgent);
const nurTest = () => toast('Nur ein Test, hier passiert nichts.');
function Eintragen({ b, c, probe }) {
  const { t } = c,
    l = T.calendarLinks(b, t('termin.name', { betrieb: c.st.salon.name }), `${location.origin}/#t=${b.token}`),
    ics = `/api/t/${b.token}/termin.ics`;
  // Der Kalender, der zum Gerät passt, steht zuerst
  const liste = [
      ['Apple', ics, apple],
      ['Google', l.google, android],
      ['Outlook', l.outlook, false],
    ].sort((x, y) => y[2] - x[2]),
    haupt = liste[0][2] ? liste.shift() : null;
  const A = ({ x, ...p }) => (
    <Button asChild {...p}>
      <a
        onClick={
          probe &&
          (e => {
            e.preventDefault();
            nurTest();
          })
        }
        href={x[1]}
        {...(x[1] === ics ? {} : { target: '_blank', rel: 'noopener' })}
      >
        {p.children || x[0]}
      </a>
    </Button>
  );
  return (
    <div className="grid gap-2">
      {haupt ? (
        <A x={haupt} size="lg">
          <CalendarPlus />
          {t('termin.kalender.ein', { name: haupt[0] })}
        </A>
      ) : (
        <b className="flex items-center gap-2 font-medium">
          <CalendarPlus className="size-5" />
          {t('termin.kalender')}
        </b>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {haupt && <span className="text-sm text-muted-foreground">{t('termin.kalender.andere')}</span>}
        {liste.map(x => (
          <A key={x[0]} x={x} variant="outline" size="sm" />
        ))}
      </div>
    </div>
  );
}

// Den Termin in diesem Browser merken. Kennt er schon einen, gilt das von selbst weiter und die Frage entfällt.
function useMerken(b, probe) {
  const [da] = useState(() => !!letzter()),
    [an, setAn] = useState(false);
  return da
    ? null
    : {
        an,
        setze: async v => {
          if (!probe)
            try {
              await api('/last', v ? { d: b.d, s: b.s, svc: b.svc, t: b.token } : { alles: true });
            } catch {
              return;
            }
          setAn(v);
        },
      };
}
// Freiwilliges steht erst nach dem Buchen da, damit das Formular kurz bleibt
function Wuensche({ b, c, tu, probe, laeuft }) {
  const { t } = c,
    m = b.mehr,
    merken = useMerken(b, probe),
    [auf, setAuf] = useState(false),
    [mail, setMail] = useState(''),
    [fehler, setFehler] = useState(''),
    s = T.svc(b.svc),
    erinnern = m?.erinnern && s?.rhythmus;
  if (!m?.frueher && !erinnern && !merken) return null;
  const sende = e => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(mail.trim())) return setFehler(t('fehler.email'));
    tu('wunsch', { wieder: true, wmail: mail });
  };
  return (
    <section data-slot="wuensche" aria-labelledby="h-wunsch" className="grid gap-4 border-t pt-5">
      <h2 id="h-wunsch" className="text-lg font-bold">
        {t('termin.wunsch')}
      </h2>
      {m?.frueher && (
        <Haken checked={b.wait} disabled={laeuft} onChange={wait => tu('wunsch', { wait })}>
          {t('buchung.frueher')}
        </Haken>
      )}
      {erinnern && (
        <Haken checked={auf} disabled={laeuft} onChange={v => (m.mail ? tu('wunsch', { wieder: true }) : setAuf(v))}>
          {t('buchung.wieder', { dauer: takt(c, s.rhythmus) })}
        </Haken>
      )}
      {erinnern && auf && (
        <form noValidate onSubmit={sende} className="grid gap-2 pl-9">
          <Feld
            label={t('buchung.wieder.mail')}
            type="email"
            autoComplete="email"
            value={mail}
            onChange={v => {
              setMail(v);
              setFehler('');
            }}
            fehler={fehler}
          />
          <Button type="submit" variant="outline" className="justify-self-start" disabled={laeuft}>
            {t('termin.wunsch.ja')}
          </Button>
        </form>
      )}
      {merken && (
        <Haken checked={merken.an} onChange={merken.setze}>
          {t('buchung.merken')}
        </Haken>
      )}
    </section>
  );
}

export const Gesendet = ({ b, c, probe, onWeiter, onHome }) => (
  // direkt nach der Buchung mit Bestätigung per Nachricht
  <div className="grid gap-5">
    <h1 className="text-3xl font-bold">{c.t('termin.fast')}</h1>
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      <Zettel b={b} c={c} zeilen={rechnung(c, b)} />
      <div className="grid gap-4">
        <Alert variant="warnung">
          {b.via === 'mail' ? <Mail /> : <MessageCircle />}
          <AlertTitle>{c.t(b.via === 'mail' ? 'termin.fast.mail' : 'termin.fast.wa')}</AlertTitle>
          <AlertDescription>{c.t('termin.fast.text', { betrieb: c.st.salon.name })}</AlertDescription>
        </Alert>
        {b.via === 'mail' && <p className="text-muted-foreground">{c.t('termin.spam')}</p>}
        <Wuensche b={b} c={c} probe={probe} />
        {probe && <Button onClick={onWeiter}>Weiter, als hätte der Kunde bestätigt</Button>}
        <Button variant="outline" onClick={onHome}>
          {c.t('app.start')}
        </Button>
      </div>
    </div>
  </div>
);

// probe: der Termin einer Probebuchung. Er steht nur hier, der Server kennt ihn nicht.
export function MeinTermin({ token, probe, c, onHome, onWieder }) {
  const { t } = c,
    betrieb = c.st.salon.name,
    [b, setB] = useState(probe || null),
    [weg, setWeg] = useState(false),
    [blatt, setBlatt] = useState(null),
    [laeuft, setLaeuft] = useState(false),
    [neu, setNeu] = useState(false);
  const laden = () =>
    !probe && api('/t/' + token).then(setB, e => (e.status === 404 ? setWeg(true) : toast.error(c.fehler(e))));
  useEffect(() => {
    laden();
  }, [token]);
  useEffect(() => {
    if (b && ['req', 'pay', 'vor'].includes(b.st)) {
      const i = setInterval(laden, 8000);
      return () => clearInterval(i);
    }
  }, [b?.st]);
  useEffect(() => {
    if (b?.lang) c.setLangEinmal(b.lang);
  }, [b?.token]);
  // Merkt sich dieser Browser den Termin schon, dann ab jetzt samt Schlüssel, damit die Startseite den Status zeigen kann
  useEffect(() => {
    const l = b && !probe && !b.past && letzter();
    if (l && l.d === b.d && l.s === b.s) api('/last', { d: b.d, s: b.s, svc: b.svc, t: b.token }).catch(() => {});
  }, [b?.token]);
  async function tu(was, body, danach) {
    if (probe) {
      setBlatt(null);
      return nurTest();
    }
    setLaeuft(true);
    try {
      const r = await api(`/t/${token}/${was}`, body || {}),
        l = letzter(),
        meiner = l && [b, b.alt].some(x => x && l.d === x.d && l.s === x.s);
      if (meiner && r.st === 'off') await api('/last', {}).catch(() => {});
      if (meiner && ['move', 'zusagen', 'waehlen'].includes(was))
        await api('/last', { d: r.d, s: r.s, svc: r.svc, t: r.token }).catch(() => {});
      setB(r.gone ? { ...b, st: 'off', end: { by: 'kunde', how: 'frei' } } : r);
      setBlatt(null);
      setNeu(['zusagen', 'waehlen'].includes(was));
      danach?.(r);
      if (was !== 'wunsch') scrollTo(0, 0);
    } catch (e) {
      toast.error(c.fehler(e));
      laden();
    } finally {
      setLaeuft(false);
    }
  }
  if (weg)
    return (
      <div className="grid justify-items-start gap-4">
        <h1 className="text-3xl font-bold">{t('termin.fehlt')}</h1>
        <p>{t('fehler.weg')}</p>
        <Button size="lg" onClick={onHome}>
          {t('termin.neu')}
        </Button>
      </div>
    );
  if (!b)
    return (
      <div className="grid gap-4">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-52" />
      </div>
    );
  const offen = ['ok', 'req', 'verify', 'pay'].includes(b.st) && !b.past,
    vor = b.st === 'vor',
    preis = c.geld(b.amount || 0);
  const titel = vor
    ? 'termin.vorschlag'
    : b.st === 'off'
      ? b.end?.by === 'frist'
        ? 'termin.verfallen'
        : 'termin.abgesagt'
      : b.past || b.st === 'done' || b.st === 'no'
        ? 'termin.vorbei'
        : { req: 'termin.anfrage', verify: 'termin.offen', pay: 'termin.zahlung' }[b.st] || 'termin.steht';
  // „Wieder?“ nur, wenn der passende Tag schon buchbar ist
  const s = T.svc(b.svc),
    ziel = s?.rhythmus && T.wiederAm(b.d, s.rhythmus),
    nochmal = !ziel || ziel <= T.spanne(s, c.now)[1];
  const rest =
      b.end?.how === 'voucher'
        ? t('termin.gutschein', { preis, code: b.end.code })
        : ['money', 'revoke'].includes(b.end?.how)
          ? t('termin.zurueck', { preis })
          : b.end?.how === 'late'
            ? t('termin.behalten', { betrieb })
            : t(
                b.end?.by === 'frist'
                  ? 'termin.verfallen.text'
                  : b.end && b.end.by !== 'kunde'
                    ? 'termin.vonuns'
                    : 'termin.frei',
                { betrieb },
              ),
    ende = b.wahl && b.end.how !== 'frei' ? `${t('termin.vonuns', { betrieb })} ${rest}` : rest;
  // Der eigene Termin steht beim Verschieben nicht im Weg
  const eigener = c.bs.findIndex(x => x.d === b.d && x.s === b.s && x.plan === b.plan),
    halb = { ...c.st.halb, [b.d]: b.halb },
    ohne = { ...c, st: { ...c.st, halb }, bs: c.bs.filter((_, i) => i !== eigener) };
  // Hat der Betrieb abgesagt, zählt seine Wochengrenze für diesen Kunden nicht
  ohne.online = dur => x => T.erlaubt(halb[x.d], x.s, dur) && (vor || b.wahl || !c.st.full.includes(T.weekOf(x.d)));
  const zu = v => !v && setBlatt(null),
    z = t('app.schliessen');
  return (
    <div className="grid gap-5">
      <h1 className="text-3xl font-bold">{t(titel, { name: b.name, tag: langerTag(b.d, c.lang) })}</h1>
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
        <Zettel b={b} c={c} weg zeilen={rechnung(c, b, b.pay ? b.amount : 0, t('buchung.angezahlt'))} />
        <div className="grid gap-4">
          {b.st === 'off' && (
            <>
              <Alert>
                <XCircle />
                <AlertDescription className="row-span-2">{ende}</AlertDescription>
              </Alert>
              {b.wahl ? (
                <Button size="lg" onClick={() => setBlatt('waehlen')}>
                  <CalendarClock />
                  {t('termin.vorschlag.andere')}
                </Button>
              ) : (
                <Button size="lg" onClick={onHome}>
                  {t('termin.neu')}
                </Button>
              )}
            </>
          )}
          {vor && (
            <>
              <p>
                {t('termin.vorschlag.text', {
                  alt: fest(b.alt, c),
                  bis: fest({ d: T.wien(b.until).d, s: T.wien(b.until).m }, c),
                })}
              </p>
              <div className="grid gap-2">
                <Button size="lg" disabled={laeuft} onClick={() => tu('zusagen', { d: b.d, s: b.s })}>
                  <Check />
                  {t('termin.vorschlag.ja')}
                </Button>
                <Button size="lg" variant="outline" onClick={() => setBlatt('waehlen')}>
                  <CalendarClock />
                  {t('termin.vorschlag.andere')}
                </Button>
                <Button variant="ghost" onClick={() => setBlatt('cancel')}>
                  {t('termin.vorschlag.nein')}
                </Button>
              </div>
            </>
          )}
          {b.gut && (
            <Alert>
              <Ticket />
              <AlertDescription className="row-span-2">
                {t('termin.gutschein', { preis: c.geld(b.gut.wert), code: b.gut.code })}
              </AlertDescription>
            </Alert>
          )}
          {b.st === 'req' && offen && (
            <Alert variant="warnung">
              <Hourglass />
              <AlertTitle>{t('termin.anfrage.text', { betrieb })}</AlertTitle>
              <AlertDescription>
                {t('termin.anfrage.mehr')}
                {b.until &&
                  ` ${t('termin.anfrage.bis', { bis: fest({ d: T.wien(b.until).d, s: T.wien(b.until).m }, c) })}`}
              </AlertDescription>
            </Alert>
          )}
          {b.st === 'verify' && offen && (
            <>
              <Button size="lg" disabled={laeuft} onClick={() => tu('confirm')}>
                <Check />
                {t('termin.bestaetigen')}
              </Button>
              <p>
                {t('buchung.reserviert')} <Countdown bis={b.until} onEnde={laden} />
              </p>
            </>
          )}
          {b.st === 'pay' && offen && (
            <>
              <Button size="lg" asChild>
                <a href={b.url}>{t('termin.zahlen', { preis })}</a>
              </Button>
              <p>
                {t('buchung.reserviert')} <Countdown bis={b.until} onEnde={laden} />
              </p>
            </>
          )}
          {b.st === 'ok' && !b.past && (
            <>
              <Alert variant="gut">
                <Check />
                <AlertTitle className="row-span-2">{t('termin.steht.text')}</AlertTitle>
              </Alert>
              {neu && <p>{t('termin.vorschlag.alt')}</p>}
              <Eintragen b={b} c={c} probe={probe} />
            </>
          )}
          {['ok', 'req'].includes(b.st) && offen && <Wuensche b={b} c={c} tu={tu} probe={probe} laeuft={laeuft} />}
          {offen && (
            <div className="grid gap-2 border-t pt-4">
              {b.st === 'ok' && !b.late && (
                <Button variant="outline" onClick={() => setBlatt('move')}>
                  <CalendarClock />
                  {t('termin.verschieben')}
                </Button>
              )}
              {b.st === 'ok' && b.late && T.cfg.cancel > 0 && (
                <p className="text-muted-foreground">
                  {t('termin.spaet', { stunden: T.cfg.cancel, betrieb })}
                  {c.st.salon.phone && (
                    <>
                      {' '}
                      <a className="text" href={'tel:' + c.st.salon.phone.replace(/\s/g, '')}>
                        {c.st.salon.phone}
                      </a>
                    </>
                  )}
                </p>
              )}
              <Button variant="outline" onClick={() => setBlatt('cancel')}>
                <XCircle />
                {t('termin.absagen')}
              </Button>
              {b.revoke && (
                <Button variant="link" className="justify-self-start" onClick={() => setBlatt('revoke')}>
                  {t('termin.widerruf')}
                </Button>
              )}
            </div>
          )}
          {(b.st === 'ok' || b.past) && b.st !== 'off' && nochmal && (
            <Button variant="secondary" onClick={() => onWieder(b)}>
              <RotateCcw />
              {ziel ? t('termin.wieder.in', { dauer: takt(c, s.rhythmus) }) : t('termin.wieder')}
            </Button>
          )}
          {b.wieder && !['off', 'no'].includes(b.st) && (
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              <span className="flex items-start gap-2">
                <BellRing className="mt-0.5 size-4 shrink-0" />
                {t('termin.erinnern')}
              </span>
              <Button
                variant="link"
                className="min-h-10 text-sm"
                disabled={laeuft}
                onClick={() => tu('vergessen', {}, () => toast.success(t('termin.erinnern.weg')))}
              >
                {t('termin.erinnern.aus')}
              </Button>
            </p>
          )}
          {b.st !== 'off' && !vor && (
            <Button variant="ghost" onClick={onHome}>
              {t('app.start')}
            </Button>
          )}
        </div>
      </div>
      <Sheet open={blatt === 'move'} onOpenChange={zu}>
        <SheetContent zu={z} title={t('termin.neuezeit')} description={t('termin.bisher', { wann: wann(b, c) })}>
          <Monatskalender
            c={ohne}
            s={b.regel}
            dur={b.plan}
            eng
            onPick={x =>
              !laeuft &&
              tu('move', x, () =>
                toast.success(t('termin.verschoben', { wann: wann(x, c) }), {
                  description: t('termin.verschoben.text'),
                }),
              )
            }
          />
        </SheetContent>
      </Sheet>
      <Sheet open={blatt === 'waehlen'} onOpenChange={zu}>
        <SheetContent zu={z} title={t('termin.neuezeit')}>
          <Monatskalender c={ohne} s={b.regel} dur={b.plan} eng onPick={x => !laeuft && tu('waehlen', x)} />
        </SheetContent>
      </Sheet>
      <Sheet open={blatt === 'cancel'} onOpenChange={zu}>
        <SheetContent
          zu={z}
          title={t(vor ? 'termin.vorschlag.nein.frage' : 'termin.absagen.frage')}
          description={wann(b, c)}
        >
          {b.pay && b.late && <p>{t('termin.absagen.spaet', { betrieb })}</p>}
          {b.pay && !b.late ? (
            <>
              {b.pay === 'card' && (
                <Button variant="outline" disabled={laeuft} onClick={() => tu('cancel', { how: 'money' })}>
                  <Undo2 />
                  {t('termin.absagen.geld', { preis })}
                </Button>
              )}
              <Button variant="outline" disabled={laeuft} onClick={() => tu('cancel', { how: 'voucher' })}>
                <Ticket />
                {t('termin.absagen.gutschein', { preis })}
              </Button>
            </>
          ) : (
            <Button variant="destructive" size="lg" disabled={laeuft} onClick={() => tu('cancel')}>
              {t(vor ? 'termin.vorschlag.nein' : 'termin.absagen.ja')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setBlatt(null)}>
            {t(vor ? 'app.zurueck' : 'termin.absagen.nein')}
          </Button>
        </SheetContent>
      </Sheet>
      <Sheet open={blatt === 'revoke'} onOpenChange={zu}>
        <SheetContent zu={z} title={t('termin.widerruf')} description={wann(b, c)}>
          <p>{t('termin.widerruf.text')}</p>
          <Button variant="destructive" size="lg" disabled={laeuft} onClick={() => tu('cancel', { how: 'revoke' })}>
            {t('termin.widerruf.ja')}
          </Button>
        </SheetContent>
      </Sheet>
    </div>
  );
}
