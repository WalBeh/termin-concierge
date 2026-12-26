import { ArrowLeft, ChevronDown, Phone } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Auffangnetz } from '@/components/auffangnetz';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from '@/components/ui/sonner';
import { Marke } from '@/components/piktogramm';
import { ThemaKnopf } from '@/components/thema';
import { api, jetzt, uhr, useLaden, useLeitung, useTakt } from '@/lib/server';
import { zeigeLook } from '@/lib/look';
import { designZu } from '@/designs';
import { cn, geld } from '@/lib/utils';
import { AUFTAKT } from './auftakt.jsx';
import { Kontakt } from './kontakt.jsx';
import { MeineTermine, useMeine } from './mein.jsx';
import { Buchen } from './buchen.jsx';
import { T, angebot, kiHinweis, macheT } from './sprache.js';
import { Gesendet, MeinTermin } from './termin.jsx';
import { Gewaehlt, Kalender, Leistungen, Wann, Wieder } from './zeiten.jsx';

const LEER = {
  name: '',
  phone: '',
  email: '',
  adr: '',
  felder: {},
  prod: {},
  via: 'wa',
  okwa: false,
  pay: 'card',
  code: '',
  ok1: false,
  ok2: false,
  bot: '',
};
// Probebuchung aus der Verwaltung. Gilt nur für diesen Tab und bleibt dort auch nach dem Neuladen, damit aus der Probe nie eine echte Buchung wird.
const PROBE = (() => {
  try {
    if (location.hash === '#probe') {
      sessionStorage.setItem('probe', '1');
      history.replaceState(null, '', '/');
    }
    return sessionStorage.getItem('probe') === '1';
  } catch {
    return false;
  }
})();
const probeEnde = () => {
  try {
    sessionStorage.removeItem('probe');
  } catch {}
  location.replace('/admin');
};
const Probe = () => (
  <div data-slot="probe" className="sticky top-0 z-20 bg-foreground text-background dark:bg-muted dark:text-foreground">
    <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2 text-sm">
      <p>
        <b>Nur ein Test.</b> Es entsteht kein Termin, und niemand bekommt eine Nachricht.
      </p>
      <button
        type="button"
        className="min-h-11 shrink-0 font-semibold underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onClick={probeEnde}
      >
        Beenden
      </button>
    </div>
  </div>
);
const tokenAus = () => location.hash.match(/^#t=([\w-]{20,40})$/)?.[1] || null;
// Links aus der Erinnerung an den nächsten Termin: #wieder und #buchen nennen Angebot, Tag und Minute, #aus meldet ab.
// #angebot=… ist der eigene Link eines Angebots, den der Betrieb verteilt
const linkAus = () => {
  const a = location.hash.match(/^#angebot=([a-z][a-z0-9_-]{0,30})$/)?.[1];
  if (a) return { art: 'angebot', svc: a };
  const m = location.hash.match(/^#(wieder|buchen)=([a-z][a-z0-9_-]{0,30})\.(\d{4}-\d\d-\d\d)\.(\d{1,4})$/),
    aus = location.hash.match(/^#aus=([0-9a-f]{32})$/)?.[1];
  return aus ? { aus } : m && { art: m[1], svc: m[2], d: m[3], s: +m[4] };
};
// Jeder Schritt beim Buchen ist ein Eintrag im Verlauf des Browsers: { schritt: angebot | tag | uhrzeit | form, von, svc, tag, zeit, hid }.
// So führt die Zurück-Taste einen Schritt zurück statt von der Seite weg, und Neuladen bleibt, wo man war. Am Computer stehen die ersten drei zusammen auf einer Seite.
const SCHRITTE = ['angebot', 'tag', 'uhrzeit'],
  lage = () => {
    const x = history.state || {},
      k = x.schritt === 'form' ? x.von : x.schritt;
    return { schritt: SCHRITTE.includes(k) ? k : 'angebot', svc: x.svc || null, tag: x.tag || null };
  };
const schmal = matchMedia('(max-width: 767px)');
const useHandy = () =>
  useSyncExternalStore(
    f => {
      schmal.addEventListener('change', f);
      return () => schmal.removeEventListener('change', f);
    },
    () => schmal.matches,
  );
const gemerkt = () => {
  try {
    return localStorage.getItem('sprache') || 'auto';
  } catch {
    return 'auto';
  }
};

function App() {
  const { stand, setStand, fehler, laden } = useLaden('/state'),
    st = useMemo(() => (PROBE && stand ? { ...stand, web: true, neu: false } : stand), [stand]),
    [probe, setProbe] = useState(null);
  useEffect(() => {
    if (PROBE) api('/probe').catch(e => e.status === 401 && probeEnde());
  }, []);
  useLeitung('/api/live', m => (m ? (uhr(m.ts), setStand(m)) : laden()));
  useTakt();
  const [wahl, setWahl] = useState(gemerkt),
    [texte, setTexte] = useState(null),
    [token, setToken] = useState(tokenAus),
    [link, setLink] = useState(linkAus),
    [svc, setSvc] = useState(() => lage().svc),
    [schritt, setSchritt] = useState(() => lage().schritt),
    [tag, setTag] = useState(() => lage().tag),
    handy = useHandy(),
    [wunsch, setWunsch] = useState(null),
    [um, setUm] = useState(null),
    [knapp, setKnapp] = useState(false),
    [seite, setSeite] = useState('kalender'),
    [zeit, setZeit] = useState(null),
    [halten, setHalten] = useState(null),
    [form, setForm] = useState(LEER),
    [gesendet, setGesendet] = useState(null),
    [runde, neu] = useState(0);
  const wartet = useRef(false),
    lauf = useRef(0),
    hid = useRef(history.state?.hid),
    verlauf = useRef(null);
  const daheim = !token && !link?.aus && !gesendet && !probe && !zeit,
    meine = useMeine(daheim && !PROBE ? st : null, runde);
  useEffect(() => {
    let da = true;
    api('/sprache/' + wahl).then(
      x => da && setTexte(x),
      () => {},
    );
    return () => {
      da = false;
    };
  }, [wahl, st?.sv]);
  useEffect(() => {
    history.scrollRestoration = 'manual';
    const f = () => verlauf.current?.();
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []); // kommt auch, wenn sich nur der Teil nach # ändert
  const lang = texte?.code || 'de',
    t = useMemo(() => macheT(texte?.texte), [texte]);
  useEffect(() => {
    document.documentElement.lang = lang.split('-')[0];
    if (st) zeigeLook(st.look, t('start.titel', { betrieb: st.salon.name }));
  }, [lang, t, st?.look, st?.salon.name]);
  // Aus der E-Mail: das Angebot ist schon gewählt. Eine angetippte Zeit wird gleich reserviert, ist sie weg, stehen die nächsten da.
  const folge = useRef(null);
  useEffect(() => {
    if (link?.art && st && texte) {
      setLink(null);
      history.replaceState(null, '', '/');
      folge.current?.(link);
    }
  }, [link, st, texte]);
  // Neu geladen, während das Formular offen war: dieselbe Zeit noch einmal reservieren
  const bereit = !!st && !!texte;
  useEffect(() => {
    if (bereit && history.state?.schritt === 'form') verlauf.current?.();
  }, [bereit]);
  const bs = useMemo(() => {
    if (!st) return [];
    T.configure(st);
    return st.busy.map(([d, s, dur], i) => ({ id: 'x' + i, d, s, plan: dur, st: 'ok' }));
  }, [st]);
  const sprache = l => {
    setWahl(l);
    setWunsch(null);
    try {
      localStorage.setItem('sprache', l);
    } catch {}
  };
  // Die App ist angehalten, weil der Schlüssel für die Kundendaten nicht passt. Kunden brauchen nur zu wissen, wie sie den Betrieb erreichen.
  if (fehler?.daten?.error === 'schluessel') {
    const { name, phone } = fehler.daten;
    return (
      <main className="mx-auto max-w-4xl px-4 py-6">
        <Alert variant="warnung">
          <AlertTitle>Online-Buchung ist gerade nicht möglich. · Online booking is currently unavailable.</AlertTitle>
          <AlertDescription>
            {phone && (
              <p>
                {name}:{' '}
                <a className="font-semibold underline underline-offset-4" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                  {phone}
                </a>
              </p>
            )}
            <Button variant="outline" className="mt-2" onClick={laden}>
              Noch einmal · Try again
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }
  // Ohne Verbindung gibt es noch keine Texte, deshalb steht dieser eine Hinweis fest hier
  if (!st || !texte)
    return (
      <main className="mx-auto max-w-4xl px-4 py-6">
        {fehler && !st ? (
          <Alert variant="warnung">
            <AlertTitle>
              {fehler.status === 503
                ? 'Hier entsteht gerade eine Terminbuchung.'
                : 'Die Seite lädt gerade nicht. · The page can’t load right now.'}
            </AlertTitle>
            <AlertDescription>
              <Button variant="outline" className="mt-2" onClick={laden}>
                Noch einmal · Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="grid gap-4">
            <Skeleton className="h-12 w-56" />
            <Skeleton className="h-44" />
            <Skeleton className="h-80" />
          </div>
        )}
      </main>
    );
  const c = {
    st,
    bs,
    t,
    lang,
    ki: !!texte.ki,
    now: T.wien(jetzt()),
    setLangEinmal: setWahl,
    geld: n => geld(n, st.land, T.LOC(lang)),
    fehler: e => (e.daten?.key && t(e.daten.key, e.daten)) || t(e.status === 0 ? 'fehler.netz' : 'fehler.allgemein'),
    online: dur => x => T.erlaubt(st.halb[x.d], x.s, dur) && !st.full.includes(T.weekOf(x.d)),
  };
  // Ohne Wahl zuerst etwas, das schon ab heute zu haben ist
  const da = angebot(c.now),
    leistung = da.some(s => s.id === svc) ? svc : (da.find(s => T.spanne(s, c.now)[0] === c.now.d) || da[0])?.id,
    zuWann = () => setTimeout(() => document.getElementById('wann')?.scrollIntoView({ behavior: 'smooth' }));
  const gewaehlt = da.length === 1 || da.some(s => s.id === svc),
    stufe = !handy
      ? 'alles'
      : !gewaehlt || (da.length > 1 && schritt === 'angebot')
        ? 'angebot'
        : schritt === 'uhrzeit' && tag
          ? 'uhrzeit'
          : 'tag';
  const setze = x => {
    if ('schritt' in x) setSchritt(x.schritt);
    if ('svc' in x) setSvc(x.svc);
    if ('tag' in x) setTag(x.tag);
  };
  // Ein neuer Eintrag im Verlauf, oder mit ersetzen der jetzige neu beschrieben. von merkt sich, was davor zu sehen war.
  const gehe = (x, ersetzen) => {
    const alt = history.state || {};
    history[ersetzen ? 'replaceState' : 'pushState'](
      { ...alt, zeit: undefined, hid: undefined, von: ersetzen ? alt.von : alt.schritt || 'angebot', ...x },
      '',
      '/',
    );
    setze(x);
  };
  const zurueck = ziel => (history.state?.von === ziel ? history.back() : gehe({ schritt: ziel, von: null }, true));
  const frei = () => {
    if (halten?.hid) api('/unhold', { hid: halten.hid }).catch(() => {});
    setHalten(null);
    setZeit(null);
  };
  const heim = () => {
    lauf.current++;
    frei();
    if (location.hash || zeit || gesendet || probe || (handy && stufe !== 'angebot'))
      history.pushState({ schritt: 'angebot' }, '', '/');
    setSchritt('angebot');
    setToken(null);
    setLink(null);
    setGesendet(null);
    setProbe(null);
    scrollTo(0, 0);
  };
  // Zurück, vor oder ein persönlicher Link: zeigen, was zu diesem Eintrag gehört
  verlauf.current = () => {
    const x = history.state || {},
      ziel = tokenAus(),
      l = linkAus(),
      amFormular = !!zeit;
    lauf.current++;
    frei();
    setToken(ziel);
    setLink(l);
    setGesendet(null);
    setProbe(null);
    setKnapp(false);
    if (ziel || l) return scrollTo(0, 0);
    setze(lage());
    if (x.schritt === 'form') return waehle({ ...x.zeit, svc: x.svc }, true);
    if (amFormular && !handy) zuWann();
    else scrollTo(0, 0);
  };
  const zuSpaet = x => {
    gehe({ schritt: 'tag', von: null, svc: x.svc || leistung, tag: null }, true);
    setZeit(null);
    setHalten(null);
    setWunsch(null);
    setUm(x);
    setKnapp(true);
    setSeite('schnell');
    laden();
    zuWann();
  };
  // Reserviert die Zeit und öffnet das Formular. nochmal: Der Eintrag im Verlauf ist schon da, nach Neuladen oder „Vor“.
  async function waehle(x, nochmal) {
    if (wartet.current) return;
    wartet.current = true;
    const nr = lauf.current,
      neu = { svc: x.svc || leistung, tag: x.d },
      zeit = { d: x.d, s: x.s };
    try {
      const h = await api('/hold', { ...zeit, svc: neu.svc, hid: hid.current, ...(PROBE ? { probe: true } : {}) });
      hid.current = h.hid;
      if (nr !== lauf.current) {
        if (h.hid) api('/unhold', { hid: h.hid }).catch(() => {});
        return;
      } // inzwischen woanders
      if (!nochmal) gehe(neu, true);
      gehe({ schritt: 'form', zeit, hid: h.hid }, nochmal);
      setSchritt(lage().schritt);
      setHalten(h);
      setZeit(zeit);
      setKnapp(false);
      scrollTo(0, 0);
    } catch (e) {
      if (nr !== lauf.current) return;
      if (e.daten?.taken) return zuSpaet(x);
      if (nochmal) gehe({ schritt: lage().schritt, von: null }, true);
      toast.error(c.fehler(e));
    } finally {
      wartet.current = false;
    }
  }
  folge.current = x => {
    if (!st.web) return;
    if (!da.some(s => s.id === x.svc)) {
      if (x.art === 'angebot') toast.error(t('fehler.leistung'));
      return;
    }
    gehe({ schritt: 'tag', von: null, svc: x.svc, tag: null }, true);
    if (x.art === 'angebot') {
      if (!handy) zuWann();
    } else if (x.art === 'buchen') waehle(x);
    else {
      setUm({ d: x.d, s: x.s });
      setWunsch(null);
      setSeite('schnell');
      zuWann();
    }
  };
  const loslassen = () => history.back(); // gibt die Zeit frei, siehe verlauf
  const nimm = id => {
    setUm(null);
    setKnapp(false);
    setWunsch(null);
    gehe({ svc: id }, true);
    gehe({ schritt: 'tag', tag: null });
  };
  const nimmTag = d => {
    if (!handy) return setTag(d);
    gehe({ tag: d }, true);
    gehe({ schritt: 'uhrzeit' });
  };
  const vergessen = async () => {
    await api('/last', { alles: true }).catch(() => {});
    neu(n => n + 1);
    toast(t('wieder.geloescht'));
  };
  // Der Betrieb hat die Leistung abgeschaltet, während das Formular offen war: nie still auf eine andere wechseln
  if (zeit && svc !== leistung)
    return (
      <Weg
        onWeg={() => {
          loslassen();
          toast.error(t('fehler.leistung'));
        }}
      />
    );
  const design = designZu(st.look.design);
  c.gross = design.id === 'kraeftig';
  let inhalt, auftakt;
  if (link?.aus) inhalt = <Abmelden schluessel={link.aus} c={c} onHome={heim} />;
  else if (token)
    inhalt = (
      <MeinTermin
        key={token}
        token={token}
        c={c}
        onHome={heim}
        onWieder={b => {
          heim();
          gehe({ schritt: 'tag', von: null, svc: T.svc(b.svc) ? b.svc : svc, tag: null }, true);
          const r = T.svc(b.svc)?.rhythmus;
          setUm({ d: r ? T.wiederAm(b.d, r) : T.add(b.d, 35), s: b.s });
          setWunsch(null);
          setSeite('schnell');
          zuWann();
        }}
      />
    );
  else if (gesendet)
    inhalt = (
      <Gesendet
        b={gesendet}
        c={c}
        probe={probe}
        onWeiter={() => {
          setGesendet(null);
          scrollTo(0, 0);
        }}
        onHome={heim}
      />
    );
  else if (probe) inhalt = <MeinTermin probe={probe} c={c} onHome={heim} onWieder={heim} />;
  else if (zeit)
    inhalt = (
      <Buchen
        c={c}
        probe={PROBE}
        zeit={zeit}
        svc={leistung}
        halten={halten}
        form={form}
        setForm={setForm}
        onZurueck={loslassen}
        onWeg={zuSpaet}
        onAbgelaufen={() => {
          loslassen();
          toast(t('buchung.abgelaufen'));
        }}
        onFertig={(r, b) => {
          setForm(f => ({ ...LEER, name: f.name, phone: f.phone, email: f.email, adr: f.adr, via: f.via }));
          setZeit(null);
          setHalten(null);
          if (r.probe) {
            setProbe(r.probe);
            history.replaceState({ schritt: 'gesendet' }, '', '/');
            if (r.st === 'verify') setGesendet(b);
          } else if (r.token) {
            history.replaceState(null, '', '/#t=' + r.token);
            setToken(r.token);
          } else {
            history.replaceState({ schritt: 'gesendet' }, '', '/');
            setGesendet(b);
          }
          scrollTo(0, 0);
        }}
      />
    );
  else {
    const s = T.svc(leistung),
      anfang = ['alles', da.length > 1 ? 'angebot' : 'tag'].includes(stufe),
      Auftakt = anfang && AUFTAKT[design.auftakt];
    if (Auftakt) auftakt = <Auftakt look={st.look} betrieb={st.salon.name} t={t} />;
    inhalt = (
      <div className={cn('grid min-w-0 grid-cols-1', anfang ? 'gap-9' : 'gap-5')}>
        <Fokus stufe={stufe} />
        {auftakt ? null : anfang ? (
          <div className="grid gap-1.5">
            <p className="text-muted-foreground">
              {t(c.now.m < 660 ? 'start.gruss.morgen' : c.now.m < 1050 ? 'start.gruss.tag' : 'start.gruss.abend')}
            </p>
            <h1 className="text-3xl leading-tight font-bold text-balance sm:text-4xl">
              {t('start.titel', { betrieb: st.salon.name })}
            </h1>
            {t('inhalt.slogan') && <p className="text-lg text-muted-foreground">{t('inhalt.slogan')}</p>}
          </div>
        ) : (
          <h1 className="sr-only">{t('start.titel', { betrieb: st.salon.name })}</h1>
        )}
        {anfang && meine && !st.neu && <MeineTermine c={c} meine={meine} onVergessen={vergessen} />}
        {st.web && leistung ? (
          <>
            {anfang && meine && <Wieder c={c} meine={meine} onPick={waehle} onVergessen={vergessen} />}
            {anfang && (
              <Leistungen
                c={c}
                svc={leistung}
                setSvc={stufe === 'angebot' ? nimm : setSvc}
                tippen={stufe === 'angebot'}
              />
            )}
            {!anfang && <Gewaehlt c={c} s={s} onAendern={stufe === 'tag' ? () => zurueck('angebot') : undefined} />}
            {kiHinweis(c) && (
              <p data-slot="ki" className="-mt-2 text-xs text-muted-foreground">
                {kiHinweis(c)}
              </p>
            )}
            {stufe === 'uhrzeit' ? (
              <section className="grid grid-cols-1 gap-3">
                <Button variant="ghost" className="-ml-3 justify-self-start" onClick={() => zurueck('tag')}>
                  <ArrowLeft />
                  {t('wahl.kalender')}
                </Button>
                <Card>
                  <Kalender
                    c={c}
                    s={s}
                    dur={s.plan}
                    onPick={waehle}
                    tag={tag}
                    onTag={d => gehe({ tag: d }, true)}
                    teil="zeiten"
                  />
                </Card>
              </section>
            ) : (
              stufe !== 'angebot' && (
                <Wann
                  c={c}
                  s={s}
                  dur={s.plan}
                  wunsch={wunsch}
                  setWunsch={v => {
                    setWunsch(v);
                    setUm(null);
                    setKnapp(false);
                  }}
                  um={um}
                  knapp={knapp}
                  seite={seite}
                  setSeite={setSeite}
                  onPick={waehle}
                  tag={tag}
                  onTag={nimmTag}
                  teil={handy ? 'tage' : undefined}
                />
              )
            )}
          </>
        ) : (
          <Alert>
            <Phone />
            <AlertTitle>{t(st.neu ? 'start.neu' : 'start.aus')}</AlertTitle>
            <AlertDescription>
              {st.salon.phone ? (
                <>
                  {t('start.anrufen')}{' '}
                  <a className="text" href={'tel:' + st.salon.phone.replace(/\s/g, '')}>
                    {st.salon.phone}
                  </a>
                </>
              ) : (
                t('start.spaeter')
              )}
            </AlertDescription>
          </Alert>
        )}
        {!st.neu && <Kontakt c={c} svc={svc} vorname={form.name} />}
      </div>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col">
      {PROBE && <Probe />}
      <header data-slot="kopf" className="border-b">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={heim}
            aria-label={`${st.salon.name}, ${t('app.start')}`}
            className="min-w-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Marke look={st.look} name={st.salon.name} className={auftakt && 'sr-only'} />
          </button>
          <div className="flex shrink-0 items-center">
            <Sprachen liste={st.sprachen} lang={lang} setze={sprache} t={t} />
            {!design.immerDunkel && <ThemaKnopf t={t} />}
          </div>
        </div>
      </header>
      {auftakt}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">{inhalt}</main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-4xl flex-wrap gap-x-5 gap-y-1 px-4 py-6 text-sm text-muted-foreground">
          {st.salon.street && (
            <span>
              {st.salon.name}, {st.salon.street}, {st.salon.city}
            </span>
          )}
          <a className="underline underline-offset-4" href="/impressum">
            {t('app.impressum')}
          </a>
          <a className="underline underline-offset-4" href="/datenschutz">
            {t('app.datenschutz')}
          </a>
        </div>
      </footer>
      <Toaster />
    </div>
  );
}
// Erst der Knopf meldet ab, denn manche Mailprogramme öffnen Links von selbst
function Abmelden({ schluessel, c, onHome }) {
  const { t } = c,
    [fertig, setFertig] = useState(false),
    [laeuft, setLaeuft] = useState(false);
  const los = async () => {
    setLaeuft(true);
    try {
      await api('/aus/' + schluessel, {});
      setFertig(true);
    } catch (e) {
      toast.error(c.fehler(e));
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <div className="grid justify-items-start gap-4" aria-live="polite">
      <h1 className="text-3xl font-bold">{t(fertig ? 'abmelden.fertig' : 'abmelden.titel')}</h1>
      <p className="text-lg text-muted-foreground">{t(fertig ? 'abmelden.fertig.text' : 'abmelden.text')}</p>
      <div className="flex flex-wrap gap-2">
        {!fertig && (
          <Button size="lg" disabled={laeuft} onClick={los}>
            {t('abmelden.ja')}
          </Button>
        )}
        <Button size="lg" variant="outline" onClick={onHome}>
          {t('app.start')}
        </Button>
      </div>
    </div>
  );
}
// Nach jedem Schritt oben anfangen und die neue Überschrift ansteuern, damit Vorleseprogramme mitkommen
function Fokus({ stufe }) {
  const vorher = useRef(stufe);
  useEffect(() => {
    if (vorher.current === stufe) return;
    vorher.current = stufe;
    if (stufe === 'alles') return;
    document
      .getElementById({ angebot: 'h-svc', tag: 'h-wann', uhrzeit: 'h-zeit' }[stufe])
      ?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }, [stufe]);
  return null;
}
function Weg({ onWeg }) {
  useEffect(onWeg, []);
  return null;
}
// Oben nur das Kürzel, in der Liste jede Sprache mit ihrem eigenen Namen. Flaggen stehen für Länder, nicht für Sprachen.
const KUERZEL = { bs: 'BKS' },
  kuerzel = code => KUERZEL[code] || code.split('-')[0].toUpperCase();
function Sprachen({ liste, lang, setze, t }) {
  if (liste.length < 2) return null;
  const name = s => s.name.replace(/ \(Sie\)$/, ''),
    jetzt = liste.find(s => s.code === lang) || liste[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="min-w-11 gap-1 px-2.5 text-sm"
          aria-label={`${t('app.sprache')}: ${name(jetzt)}`}
        >
          {kuerzel(jetzt.code)}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        collisionPadding={12}
        className="max-h-(--radix-dropdown-menu-content-available-height) min-w-52 overflow-y-auto"
      >
        <DropdownMenuRadioGroup value={lang} onValueChange={setze}>
          {liste.map(s => (
            <DropdownMenuRadioItem key={s.code} value={s.code} lang={s.code}>
              {name(s)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
createRoot(document.getElementById('app')).render(
  <Auffangnetz fuer="kunde">
    <App />
  </Auffangnetz>,
);
