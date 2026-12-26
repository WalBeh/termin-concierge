import { ArrowLeft, Phone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Auffangnetz } from '@/components/auffangnetz';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Toaster, toast } from '@/components/ui/sonner';
import { designZu } from '@/designs';
import { zeigeLook } from '@/lib/look';
import { api, uhr, useLaden, useLeitung, useTakt } from '@/lib/server';
import { cn, geld } from '@/lib/utils';
import { AUFTAKT } from './auftakt.jsx';
import { Buchen } from './buchen.jsx';
import { Kontakt } from './kontakt.jsx';
import { MeineTermine, useMeine } from './mein.jsx';
import { Abmelden, Fokus, Fuss, Kopf, LadeZustand, Probe, SchluesselFehler, Weg } from './rahmen.jsx';
import { T, kiHinweis, macheT } from './sprache.js';
import { Gesendet, MeinTermin } from './termin.jsx';
import { PROBE, gemerkt, probeEnde, useBuchungsVerlauf } from './verlauf.js';
import { Gewaehlt, Kalender, Leistungen, Wann, Wieder } from './zeiten.jsx';

function App() {
  const { stand, setStand, fehler, laden } = useLaden('/state'),
    st = useMemo(() => (PROBE && stand ? { ...stand, web: true, neu: false } : stand), [stand]);
  useLeitung('/api/live', m => (m ? (uhr(m.ts), setStand(m)) : laden()));
  useTakt();

  const [wahl, setWahl] = useState(gemerkt),
    [texte, setTexte] = useState(null),
    [runde, neu] = useState(0);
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

  const lang = texte?.code || 'de',
    woerter = texte?.texte,
    t = macheT(woerter),
    fehlerText = e =>
      (e.daten?.key && t(e.daten.key, e.daten)) || t(e.status === 0 ? 'fehler.netz' : 'fehler.allgemein');

  useEffect(() => {
    document.documentElement.lang = lang.split('-')[0];
    if (st) zeigeLook(st.look, macheT(woerter)('start.titel', { betrieb: st.salon.name }));
  }, [lang, woerter, st?.look, st?.salon.name]);

  const bs = useMemo(() => {
    if (!st) return [];
    T.configure(st);
    return st.busy.map(([d, s, dur], i) => ({ id: 'x' + i, d, s, plan: dur, st: 'ok' }));
  }, [st]);

  const v = useBuchungsVerlauf({ st, texte, t, fehlerText, laden }),
    meine = useMeine(v.daheim && !PROBE ? st : null, runde);

  const sprache = l => {
    setWahl(l);
    v.setWunsch(null);
    try {
      localStorage.setItem('sprache', l);
    } catch {}
  };

  if (fehler?.daten?.error === 'schluessel') return <SchluesselFehler daten={fehler.daten} onNeu={laden} />;
  if (!st || !texte) return <LadeZustand fehler={fehler && !st ? fehler : null} onNeu={laden} />;

  const design = designZu(st.look.design),
    c = {
      st,
      bs,
      t,
      lang,
      ki: !!texte.ki,
      gross: design.id === 'kraeftig',
      now: v.now,
      setLangEinmal: setWahl,
      geld: n => geld(n, st.land, T.LOC(lang)),
      fehler: fehlerText,
      online: dur => x => T.erlaubt(st.halb[x.d], x.s, dur) && !st.full.includes(T.weekOf(x.d)),
    };

  const vergessen = async () => {
    await api('/last', { alles: true }).catch(() => {});
    neu(n => n + 1);
    toast(t('wieder.geloescht'));
  };

  // Der Betrieb hat die Leistung abgeschaltet, während das Formular offen war: nie still auf eine andere wechseln
  if (v.zeit && v.svc !== v.leistung)
    return (
      <Weg
        onWeg={() => {
          v.loslassen();
          toast.error(t('fehler.leistung'));
        }}
      />
    );

  let inhalt, auftakt;
  if (v.link?.aus) inhalt = <Abmelden schluessel={v.link.aus} c={c} onHome={v.heim} />;
  else if (v.token)
    inhalt = <MeinTermin key={v.token} token={v.token} c={c} onHome={v.heim} onWieder={v.wiederBuchen} />;
  else if (v.gesendet)
    inhalt = (
      <Gesendet
        b={v.gesendet}
        c={c}
        probe={v.probe}
        onWeiter={() => {
          v.setGesendet(null);
          scrollTo(0, 0);
        }}
        onHome={v.heim}
      />
    );
  else if (v.probe) inhalt = <MeinTermin probe={v.probe} c={c} onHome={v.heim} onWieder={v.heim} />;
  else if (v.zeit)
    inhalt = (
      <Buchen
        c={c}
        probe={PROBE}
        zeit={v.zeit}
        svc={v.leistung}
        halten={v.halten}
        form={v.form}
        setForm={v.setForm}
        onZurueck={v.loslassen}
        onWeg={v.zuSpaet}
        onAbgelaufen={() => {
          v.loslassen();
          toast(t('buchung.abgelaufen'));
        }}
        onFertig={v.gebucht}
      />
    );
  else {
    const s = T.svc(v.leistung),
      anfang = ['alles', v.da.length > 1 ? 'angebot' : 'tag'].includes(v.stufe),
      Auftakt = anfang && AUFTAKT[design.auftakt];
    if (Auftakt) auftakt = <Auftakt look={st.look} betrieb={st.salon.name} t={t} />;
    inhalt = (
      <div className={cn('grid min-w-0 grid-cols-1', anfang ? 'gap-9' : 'gap-5')}>
        <Fokus stufe={v.stufe} />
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
        {st.web && v.leistung ? (
          <>
            {anfang && meine && <Wieder c={c} meine={meine} onPick={v.waehle} onVergessen={vergessen} />}
            {anfang && (
              <Leistungen
                c={c}
                svc={v.leistung}
                setSvc={v.stufe === 'angebot' ? v.nimm : v.setSvc}
                tippen={v.stufe === 'angebot'}
              />
            )}
            {!anfang && <Gewaehlt c={c} s={s} onAendern={v.stufe === 'tag' ? () => v.zurueck('angebot') : undefined} />}
            {kiHinweis(c) && (
              <p data-slot="ki" className="-mt-2 text-xs text-muted-foreground">
                {kiHinweis(c)}
              </p>
            )}
            {v.stufe === 'uhrzeit' ? (
              <section className="grid grid-cols-1 gap-3">
                <Button variant="ghost" className="-ml-3 justify-self-start" onClick={() => v.zurueck('tag')}>
                  <ArrowLeft />
                  {t('wahl.kalender')}
                </Button>
                <Card>
                  <Kalender
                    c={c}
                    s={s}
                    dur={s.plan}
                    onPick={v.waehle}
                    tag={v.tag}
                    onTag={d => v.gehe({ tag: d }, true)}
                    teil="zeiten"
                  />
                </Card>
              </section>
            ) : (
              v.stufe !== 'angebot' && (
                <Wann
                  c={c}
                  s={s}
                  dur={s.plan}
                  wunsch={v.wunsch}
                  setWunsch={w => {
                    v.setWunsch(w);
                    v.setUm(null);
                    v.setKnapp(false);
                  }}
                  um={v.um}
                  knapp={v.knapp}
                  seite={v.seite}
                  setSeite={v.setSeite}
                  onPick={v.waehle}
                  tag={v.tag}
                  onTag={v.nimmTag}
                  teil={v.handy ? 'tage' : undefined}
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
        {!st.neu && <Kontakt c={c} svc={v.svc} vorname={v.form.name} />}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {PROBE && <Probe onEnde={probeEnde} />}
      <Kopf
        st={st}
        t={t}
        lang={lang}
        sprache={sprache}
        immerDunkel={design.immerDunkel}
        versteckeMarke={!!auftakt}
        onHome={v.heim}
      />
      {auftakt}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">{inhalt}</main>
      <Fuss salon={st.salon} t={t} />
      <Toaster />
    </div>
  );
}

createRoot(document.getElementById('app')).render(
  <Auffangnetz fuer="kunde">
    <App />
  </Auffangnetz>,
);
