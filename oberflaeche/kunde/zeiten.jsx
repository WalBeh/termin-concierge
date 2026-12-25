// Leistung, Kalender und Vorschläge: hier sucht sich der Kunde seine Zeit aus.
import { CalendarDays, Check, Clock, Coffee, ConciergeBell, House, MapPin, RotateCcw, Sparkles, Sun, Sunrise, Sunset, Video, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Legende, Monat, balken } from '@/components/monat';
import { Piktogramm } from '@/components/piktogramm';
import { bildUrl } from '@/lib/bild';
import { cn } from '@/lib/utils';
import { T, angebot, dauer, letzter, name, preis, tagText, zeitraumText } from './sprache.js';
const ICON = { check: Check, clock: Clock, zap: Zap, coffee: Coffee, 'rotate-ccw': RotateCcw };

export const Ort = ({ c, ort, wo }) => wo ? <span className="inline-flex items-center gap-1"><MapPin className="size-4 shrink-0" />{wo}</span> : ort === 'kunde' ? <span className="inline-flex items-center gap-1"><House className="size-4" />{c.t('ort.kunde')}</span> : ort === 'online' ? <span className="inline-flex items-center gap-1"><Video className="size-4" />{c.t('ort.online')}</span> : null;
const preisArt = (s, x) => cn('tabular-nums', s.price == null && 'text-sm font-normal text-balance text-muted-foreground', x);
// Hat mindestens ein Angebot ein Bild, wird die Liste zur Galerie. Angebote ohne Bild zeigen dort ihr Piktogramm in derselben Größe.
const Galerie = ({ c, s }) => <RadioCard value={s.id} punkt={false} className="group flex-col items-stretch gap-0 overflow-hidden p-0">
  {s.bild ? <img src={bildUrl(s, true)} alt="" loading="lazy" className="aspect-3/2 w-full object-cover" /> : <span className="grid aspect-3/2 w-full place-items-center bg-primary/10 text-primary"><Piktogramm name={s.icon} className="size-10" /></span>}
  <span className="flex flex-1 flex-col gap-1 p-3"><ItemTitle className="wrap-break-word hyphens-auto">{name(c, s)}</ItemTitle><ItemDescription className="flex flex-wrap gap-x-3"><span>{dauer(c, s.dur)}</span><Ort c={c} ort={s.ort} wo={s.wo} /></ItemDescription>
    {zeitraumText(c, s) && <ItemDescription className="font-medium text-foreground">{zeitraumText(c, s)}</ItemDescription>}{s.info && <ItemDescription className="line-clamp-2 group-data-[state=checked]:line-clamp-none">{c.t(`inhalt.leistung.${s.id}.info`)}</ItemDescription>}
    {preis(c, s) && <span className={preisArt(s, 'mt-auto pt-1')}>{preis(c, s)}</span>}</span></RadioCard>;
export function Leistungen({ c, svc, setSvc }) {
  const l = angebot(c.now), galerie = l.some(s => s.bild);
  if (l.length < 2) return galerie && <img src={bildUrl(l[0])} alt={name(c, l[0])} className="aspect-3/2 w-full rounded-xl object-cover sm:max-w-lg" />;
  return <section className="grid gap-3">
    <h2 id="h-svc" className="text-2xl font-bold">{c.t('wahl.leistung')}</h2>
    <RadioGroup value={svc} onValueChange={setSvc} aria-labelledby="h-svc" className={galerie ? 'grid-cols-2 gap-3 sm:grid-cols-3' : 'sm:grid-cols-2'}>{l.map(s => galerie ? <Galerie key={s.id} c={c} s={s} /> : <RadioCard key={s.id} value={s.id} punkt={false} className="group gap-3.5 p-3">
      <ItemMedia className="group-data-[state=checked]:bg-primary group-data-[state=checked]:text-primary-foreground"><Piktogramm name={s.icon} /></ItemMedia>
      <ItemContent><ItemTitle>{name(c, s)}</ItemTitle><ItemDescription className="flex flex-wrap gap-x-3"><span>{dauer(c, s.dur)}</span><Ort c={c} ort={s.ort} wo={s.wo} /></ItemDescription>{zeitraumText(c, s) && <ItemDescription className="font-medium text-foreground">{zeitraumText(c, s)}</ItemDescription>}{s.info && <ItemDescription>{c.t(`inhalt.leistung.${s.id}.info`)}</ItemDescription>}</ItemContent>
      <span className={preisArt(s, cn('text-right', s.price == null && 'max-w-24'))}>{preis(c, s)}</span></RadioCard>)}</RadioGroup>
  </section>;
}

export function ZeitKarte({ x, erste, onPick, c, icon }) {
  const I = ICON[icon || x.icon] || Clock;
  return (
    <Button variant={erste ? 'default' : 'outline'} onClick={() => onPick(x)} data-zeit={`${x.d}|${x.s}`} className="grid h-auto grid-cols-[auto_1fr] items-center justify-start justify-items-start gap-x-4 gap-y-0 p-3.5 text-left whitespace-normal sm:grid-cols-1">
      <span className="row-span-2 text-3xl font-bold tabular-nums">{T.hm(x.s)}</span><span className="font-semibold">{tagText(x, c.now, c.lang)}</span>
      <span className="flex items-center gap-1.5 text-sm font-normal opacity-85"><I className="size-4" />{c.t('grund.' + x.why)}</span>
    </Button>
  );
}
export function Wieder({ c, meine, onPick, onVergessen }) {
  // Der letzte feste Termin zählt. Ist nur ein abgesagter oder verlegter da, geht es zuerst um den.
  const kommt = meine.filter(b => ['ok', 'req'].includes(b.st) && T.svc(b.svc)).at(-1), l = meine.length ? kommt : letzter(); if (!l) return null;
  const s = T.svc(l.svc), ok = c.online(s.plan), r = T.rhythm(c.bs, l, s.plan, c.now, x => T.buchbar(s, x.d, c.now) && ok(x), s.rhythmus); if (!r.length) return null;
  const war = l.d < c.now.d, k = war ? 'wieder.war' : 'wieder.kommt', { t } = c;
  return (
    <Card>
      <h2 className="text-xl font-bold">{t(k)}</h2><p>{t(k + '.text', { tag: T.dateText(l.d, c.lang), leistung: name(c, s) })}</p>
      <div className="grid gap-2 sm:grid-cols-3">{r.map((x, i) => <ZeitKarte key={x.d + x.s} x={{ ...x, svc: l.svc }} erste={!i} onPick={onPick} c={c} icon="rotate-ccw" />)}</div>
      {war && <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">{t('wieder.hinweis')}<Button variant="link" className="min-h-10 text-sm" onClick={onVergessen}>{t('wieder.vergessen')}</Button></p>}
    </Card>
  );
}

const Nichts = ({ c, s }) => <Alert><AlertDescription>{c.t(s?.von ? 'wahl.nichts.zeitraum' : 'wahl.nichts')}</AlertDescription></Alert>;
function Vorschlaege({ c, s, dur, wunsch, setWunsch, um, onPick }) {
  const { t, now, lang } = c, frei = T.versteht(lang), leer = { text: '', teil: null }, w0 = wunsch || leer;
  const w = w0.teil ? { vm: { from: 0, to: 720 }, nm: { from: 720, to: 1020 }, ab: { from: 960, to: 1440 }, wo: { days: [0, 1, 2, 3, 4, 5, 6].map(i => T.add(T.weekOf(now.d), 7 + i)) } }[w0.teil] : T.wunsch(frei ? w0.text : '', now, lang), hat = !!(w0.teil || w.hasTime);
  const r = T.suggest(c.bs, dur, now, w, { around: !hat && um, ok: c.online(dur), s }), chips = [[null, 'wahl.bald', Zap], ['vm', 'wahl.vormittag', Sunrise], ['nm', 'wahl.nachmittag', Sun], ['ab', 'wahl.abend', Sunset], ['wo', 'wahl.woche', CalendarDays]];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">{chips.map(([k, x, I]) => { const an = w0.teil === k && !w0.text && (k || !um); return <Button key={x} size="sm" variant={an ? 'default' : 'outline'} aria-pressed={!!an} onClick={() => setWunsch({ text: '', teil: k })}><I />{t(x)}</Button>; })}</div>
      {frei && <div className="relative">
        <Sparkles className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-primary" />
        <Input className="px-11" autoComplete="off" enterKeyHint="done" aria-label={t('wahl.wunsch')} placeholder={t('wahl.beispiel')} value={w0.text} onChange={e => setWunsch({ text: e.target.value, teil: null })} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />
        {w0.text && <Button variant="ghost" size="icon" className="absolute top-0.5 right-0.5" aria-label={t('app.leeren')} onClick={() => setWunsch(null)}><X /></Button>}
      </div>}
      <div className="grid gap-3" aria-live="polite">
        {!r.list.length ? <Nichts c={c} s={s} /> : w0.text.trim() && !w.hasTime ? <Alert><AlertDescription>{t('wahl.unklar')}</AlertDescription></Alert> : hat && !r.exact && <Alert><AlertDescription>{t('wahl.nah')}</AlertDescription></Alert>}
        <div className="grid gap-2 sm:grid-cols-3">{r.list.map((x, i) => <ZeitKarte key={x.d + x.s} x={x} erste={!i} onPick={onPick} c={c} />)}</div>
      </div>
    </div>
  );
}

export function webZeiten(c, d, dur, skip) {
  const alle = T.daySlots(c.bs, d, dur, c.now, T.WEB_LEAD, skip).filter(c.online(dur)), gut = alle.filter(x => !T.waste(c.bs, d, x.s, dur, skip).bad);
  return gut.length ? gut : alle;
}
const TEILE = [['tageszeit.vormittag', Sunrise, 0, 720], ['tageszeit.nachmittag', Sun, 720, 1020], ['tageszeit.abend', Sunset, 1020, 1441]];
// s: Leistung oder Regel mit Zeitraum und Pause. Monat links, Zeiten des gewählten Tages rechts, am Handy darunter. Wird auch beim Verschieben benutzt.
export function Kalender({ c, s, dur, onPick, skip, eng }) {
  const { t, lang, now } = c, [wahl, setWahl] = useState(null), unten = useRef(null), [von, bis] = T.spanne(s, now);
  const tage = useMemo(() => { const m = {}; for (let d = von; d <= bis; d = T.add(d, 1)) m[d] = T.passt(s, d) ? webZeiten(c, d, dur, skip) : []; return m; }, [c.bs, s, dur, now.d, Math.floor(now.m / 5), skip]);
  const tag = wahl && tage[wahl]?.length ? wahl : Object.keys(tage).find(d => tage[d].length);
  useEffect(() => { if (wahl && unten.current && unten.current.getBoundingClientRect().top > innerHeight * .7) unten.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [wahl]);
  if (!tag) return <Nichts c={c} s={s} />;
  const info = d => {
    if (!tage[d]) return null;
    const n = tage[d].length, x = balken(c.bs, d, now, c.st.halb[d]);
    if (!x || !T.passt(s, d)) return { art: 'zu', text: t('kalender.zu') };
    if (!n) return { art: 'voll', zu: [[0, 1]], text: t('kalender.voll') };
    return { art: x.frei >= .4 ? 'viel' : 'wenig', zu: x.zu, text: t('kalender.zeiten', { n }) };
  };
  return (
    <div className={cn('grid grid-cols-1 gap-5', !eng && 'md:grid-cols-[20rem_minmax(0,1fr)] md:gap-8')}>
      <div className="grid min-w-0 content-start gap-3">
        <Monat key={von} von={von} bis={bis} heute={now.d} tag={tag} onTag={setWahl} info={info} lang={T.LOC(lang)} vor={t('kalender.vor')} nach={t('kalender.nach')} />
        <Legende texte={{ viel: t('kalender.viel'), wenig: t('kalender.wenig'), voll: t('kalender.voll'), zu: t('kalender.zu') }} />
        <p className="text-sm text-muted-foreground">{t('kalender.balken')}</p>
      </div>
      <div ref={unten} className={cn('grid min-w-0 content-start gap-4 border-t pt-5', !eng && 'md:border-t-0 md:border-l md:pt-0 md:pl-8')} aria-live="polite">
        <div><h3 className="text-xl font-bold">{tagText({ d: tag }, now, lang)}</h3><p className="text-muted-foreground">{t('kalender.zeiten', { n: tage[tag].length })}</p></div>
        {TEILE.map(([k, I, a, b]) => { const l = tage[tag].filter(x => x.s >= a && x.s < b); return l.length > 0 && <div key={k} className="grid gap-2"><h4 className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><I className="size-4.5" />{t(k)}</h4><div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2">{l.map(x => <Button key={x.s} variant="outline" className="px-2 tabular-nums" data-zeit={`${x.d}|${x.s}`} onClick={() => onPick(x)}>{T.hm(x.s)}</Button>)}</div></div>; })}
      </div>
    </div>
  );
}

// Wie an der Rezeption: zuerst ein konkreter Vorschlag, einmal tippen genügt
function Tipp({ c, s, dur, onPick }) {
  const { t } = c, x = useMemo(() => T.suggest(c.bs, dur, c.now, {}, { ok: c.online(dur), s }).list[0], [c.bs, s, dur, c.now.d, Math.floor(c.now.m / 5)]); if (!x) return null;
  return <div data-slot="tipp" className="grid gap-3"><div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-primary/10 p-4"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><ConciergeBell className="size-6" /></span>
    <p className="grid flex-1 leading-snug"><span className="text-sm text-muted-foreground">{t('wahl.tipp')}</span><b className="text-lg">{tagText(x, c.now, c.lang)}, {t('zeit.uhr', { zeit: T.hm(x.s) })}</b></p><Button className="max-sm:w-full" onClick={() => onPick(x)}><Check />{t('wahl.tipp.ja')}</Button></div><p className="text-muted-foreground">{t('wahl.tipp.sonst')}</p></div>;
}

export function Wann({ c, s, dur, wunsch, setWunsch, um, knapp, seite, setSeite, onPick }) {
  const { t } = c, nur = zeitraumText(c, s);
  return (
    <section className="grid grid-cols-1 gap-3" id="wann">
      <h2 className="text-2xl font-bold">{t('wahl.wann')}</h2>
      {knapp && <Alert variant="warnung"><AlertDescription>{t('wahl.vergeben')}</AlertDescription></Alert>}
      {nur && <p className="flex items-center gap-2 font-medium"><CalendarDays className="size-5 shrink-0 text-primary" />{nur}</p>}
      {c.st.part !== 'all' && <p className="text-muted-foreground">{t(c.st.part === 'am' ? 'wahl.nurvormittag' : 'wahl.nurnachmittag')}</p>}
      {!knapp && !um && seite === 'kalender' && <Tipp c={c} s={s} dur={dur} onPick={onPick} />}
      <Card className="p-3 sm:p-5"><Tabs value={seite} onValueChange={setSeite}>
        <TabsList><TabsTrigger value="kalender"><CalendarDays />{t('wahl.kalender')}</TabsTrigger><TabsTrigger value="schnell"><Sparkles />{t('wahl.vorschlaege')}</TabsTrigger></TabsList>
        <TabsContent value="kalender"><Kalender c={c} s={s} dur={dur} onPick={onPick} /></TabsContent>
        <TabsContent value="schnell"><Vorschlaege c={c} s={s} dur={dur} wunsch={wunsch} setWunsch={setWunsch} um={um} onPick={onPick} /></TabsContent>
      </Tabs></Card>
    </section>
  );
}
