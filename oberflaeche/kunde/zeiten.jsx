// Leistung, Kalender und Vorschläge: hier sucht sich der Kunde seine Zeit aus.
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  House,
  MapPin,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { RadioCard, RadioGroup, TippCard } from '@/components/ui/radio-group';
import { Monat, TagKnopf } from '@/components/monat';
import { Piktogramm } from '@/components/piktogramm';
import { alsDatum } from '@/components/ui/calendar';
import { bildUrl } from '@/lib/bild';
import { cn } from '@/lib/utils';
import { T, angebot, dauer, letzter, name, preis, tagText, wann, zeitraumText } from './sprache.js';
const ICON = { check: Check, clock: Clock, zap: Zap, coffee: Coffee, 'rotate-ccw': RotateCcw };

export const Ort = ({ c, ort, wo }) =>
  wo ? (
    <span className="inline-flex items-center gap-1">
      <MapPin className="size-4 shrink-0" />
      {wo}
    </span>
  ) : ort === 'kunde' ? (
    <span className="inline-flex items-center gap-1">
      <House className="size-4" />
      {c.t('ort.kunde')}
    </span>
  ) : ort === 'online' ? (
    <span className="inline-flex items-center gap-1">
      <Video className="size-4" />
      {c.t('ort.online')}
    </span>
  ) : null;
const preisArt = (s, x) =>
  cn('tabular-nums', s.price == null && 'text-sm font-normal text-balance text-muted-foreground', x);
// Hat mindestens ein Angebot ein Bild, wird die Liste zur Galerie. Angebote ohne Bild zeigen dort ihr Piktogramm in derselben Größe.
const Galerie = ({ c, s, Karte, karte }) => (
  <Karte {...karte} className="group flex-col items-stretch gap-0 overflow-hidden p-0">
    {s.bild ? (
      <img
        src={bildUrl(s, true)}
        srcSet={c.gross ? `${bildUrl(s, true)} 600w, ${bildUrl(s)} 1200w` : undefined}
        sizes={c.gross ? '(min-width: 640px) 430px, 100vw' : undefined}
        alt=""
        loading="lazy"
        className="aspect-3/2 w-full object-cover"
      />
    ) : (
      <span className="grid aspect-3/2 w-full place-items-center bg-primary/10 text-primary">
        <Piktogramm name={s.icon} className="size-10" />
      </span>
    )}
    <span className="flex flex-1 flex-col gap-1 p-3">
      <ItemTitle className="wrap-break-word hyphens-auto">{name(c, s)}</ItemTitle>
      <ItemDescription className="flex flex-wrap gap-x-3">
        <span>{dauer(c, s.dur)}</span>
        <Ort c={c} ort={s.ort} wo={s.wo} />
      </ItemDescription>
      {zeitraumText(c, s) && (
        <ItemDescription className="font-medium text-foreground">{zeitraumText(c, s)}</ItemDescription>
      )}
      {s.info && (
        <ItemDescription className="line-clamp-2 group-data-[state=checked]:line-clamp-none">
          {c.t(`inhalt.leistung.${s.id}.info`)}
        </ItemDescription>
      )}
      {preis(c, s) && <span className={preisArt(s, 'mt-auto pt-1')}>{preis(c, s)}</span>}
    </span>
  </Karte>
);
// Ohne Bilder stehen die Angebote als eine Liste mit feinen Trennlinien da, am Computer in zwei Spalten
const ZEILE =
  'gap-3.5 rounded-none border-0 bg-card px-4 py-3 shadow-none hover:bg-accent focus-visible:ring-inset data-[state=checked]:bg-[color-mix(in_oklab,var(--primary)_10%,var(--card))] data-[state=checked]:ring-2 data-[state=checked]:ring-inset sm:last:odd:col-span-2 dark:bg-card';
// tippen: Am Handy führt jede Karte gleich zum nächsten Schritt, vorausgewählt ist dort nichts
export function Leistungen({ c, svc, setSvc, tippen }) {
  const l = angebot(c.now),
    galerie = l.some(s => s.bild);
  if (l.length < 2)
    return (
      galerie && (
        <img
          src={bildUrl(l[0])}
          alt={name(c, l[0])}
          className="aspect-3/2 w-full rounded-xl object-cover sm:max-w-lg"
        />
      )
    );
  const Karte = tippen ? TippCard : RadioCard,
    karte = s => (tippen ? { 'data-angebot': s.id, onClick: () => setSvc(s.id) } : { value: s.id, punkt: false });
  const Gruppe = tippen ? 'div' : RadioGroup,
    gruppe = tippen ? { role: 'group' } : { value: svc, onValueChange: setSvc };
  return (
    <section className="grid gap-3">
      <h2 id="h-svc" tabIndex={-1} className="text-2xl font-bold outline-none">
        {c.t('wahl.leistung')}
      </h2>
      <Gruppe
        {...gruppe}
        aria-labelledby="h-svc"
        data-slot="angebote"
        className={cn(
          'grid',
          galerie
            ? c.gross
              ? 'gap-4 sm:grid-cols-2'
              : 'grid-cols-2 gap-3 sm:grid-cols-3'
            : 'gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2',
        )}
      >
        {l.map(s =>
          galerie ? (
            <Galerie key={s.id} c={c} s={s} Karte={Karte} karte={karte(s)} />
          ) : (
            <Karte key={s.id} {...karte(s)} className={ZEILE}>
              <Piktogramm name={s.icon} className="size-5 shrink-0 text-primary" />
              <ItemContent>
                <ItemTitle>{name(c, s)}</ItemTitle>
                <ItemDescription className="flex flex-wrap gap-x-3">
                  <span>{dauer(c, s.dur)}</span>
                  <Ort c={c} ort={s.ort} wo={s.wo} />
                </ItemDescription>
                {zeitraumText(c, s) && (
                  <ItemDescription className="font-medium text-foreground">{zeitraumText(c, s)}</ItemDescription>
                )}
                {s.info && <ItemDescription>{c.t(`inhalt.leistung.${s.id}.info`)}</ItemDescription>}
              </ItemContent>
              <span className={preisArt(s, cn('text-right', s.price == null && 'max-w-24'))}>{preis(c, s)}</span>
              {tippen && <ChevronRight className="-mr-1 size-5 shrink-0 text-muted-foreground" />}
            </Karte>
          ),
        )}
      </Gruppe>
    </section>
  );
}
// Das gewählte Angebot als eine Zeile, damit am Handy gleich darunter Tag und Uhrzeit stehen. Im Formular steht die gewählte Zeit darüber.
export const Gewaehlt = ({ c, s, zeit, onAendern }) => (
  <div data-slot="gewaehlt" className="flex items-center gap-3.5 border-b pb-4">
    {s.bild ? (
      <img src={bildUrl(s, true)} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
    ) : (
      <Piktogramm name={s.icon} className="size-6 shrink-0 text-primary" />
    )}
    <ItemContent>
      {zeit ? (
        <p className="text-lg leading-snug font-bold">{wann(zeit, c)}</p>
      ) : (
        <ItemTitle className="wrap-break-word">{name(c, s)}</ItemTitle>
      )}
      <ItemDescription className="flex flex-wrap gap-x-3">
        {zeit && <span className="wrap-break-word">{name(c, s)}</span>}
        <span>{dauer(c, s.dur)}</span>
        {preis(c, s) && <span className="tabular-nums">{preis(c, s)}</span>}
        <Ort c={c} ort={s.ort} wo={s.wo} />
      </ItemDescription>
    </ItemContent>
    {onAendern && (
      <Button
        variant="outline"
        size="sm"
        onClick={onAendern}
        aria-label={zeit && `${c.t('app.aendern')}: ${c.t('buchung.andere')}`}
      >
        {c.t('app.aendern')}
      </Button>
    )}
  </div>
);

export function ZeitKarte({ x, erste, onPick, c, icon }) {
  const I = ICON[icon || x.icon] || Clock;
  return (
    <Button
      variant={erste ? 'default' : 'outline'}
      onClick={() => onPick(x)}
      data-zeit={`${x.d}|${x.s}`}
      className="grid h-auto grid-cols-[auto_1fr] items-center justify-start justify-items-start gap-x-4 gap-y-0 p-3.5 text-left whitespace-normal sm:grid-cols-1"
    >
      <span className="row-span-2 text-3xl font-bold tabular-nums">{T.hm(x.s)}</span>
      <span className="font-semibold">{tagText(x, c.now, c.lang)}</span>
      <span className="flex items-center gap-1.5 text-sm font-normal opacity-85">
        <I className="size-4" />
        {c.t('grund.' + x.why)}
      </span>
    </Button>
  );
}
export function Wieder({ c, meine, onPick, onVergessen }) {
  // Der letzte feste Termin zählt. Ist nur ein abgesagter oder verlegter da, geht es zuerst um den.
  const kommt = meine.filter(b => ['ok', 'req'].includes(b.st) && T.svc(b.svc)).at(-1),
    l = meine.length ? kommt : letzter();
  if (!l) return null;
  const s = T.svc(l.svc),
    ok = c.online(s.plan),
    r = T.rhythm(c.bs, l, s.plan, c.now, x => T.buchbar(s, x.d, c.now) && ok(x), s.rhythmus);
  if (!r.length) return null;
  const war = l.d < c.now.d,
    k = war ? 'wieder.war' : 'wieder.kommt',
    { t } = c;
  return (
    <Card>
      <h2 className="text-xl font-bold">{t(k)}</h2>
      <p>{t(k + '.text', { tag: T.dateText(l.d, c.lang), leistung: name(c, s) })}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {r.map((x, i) => (
          <ZeitKarte key={x.d + x.s} x={{ ...x, svc: l.svc }} erste={!i} onPick={onPick} c={c} icon="rotate-ccw" />
        ))}
      </div>
      {war && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          {t('wieder.hinweis')}
          <Button variant="link" className="min-h-10 text-sm" onClick={onVergessen}>
            {t('wieder.vergessen')}
          </Button>
        </p>
      )}
    </Card>
  );
}

const Nichts = ({ c, s }) => (
  <Alert>
    <AlertDescription>{c.t(s?.von ? 'wahl.nichts.zeitraum' : 'wahl.nichts')}</AlertDescription>
  </Alert>
);
function Vorschlaege({ c, s, dur, wunsch, setWunsch, um, onPick }) {
  const { t, now, lang } = c,
    frei = T.versteht(lang),
    leer = { text: '', teil: null },
    w0 = wunsch || leer;
  const w = w0.teil
      ? {
          vm: { from: 0, to: 720 },
          nm: { from: 720, to: 1020 },
          ab: { from: 960, to: 1440 },
          wo: { days: [0, 1, 2, 3, 4, 5, 6].map(i => T.add(T.weekOf(now.d), 7 + i)) },
        }[w0.teil]
      : T.wunsch(frei ? w0.text : '', now, lang),
    hat = !!(w0.teil || w.hasTime);
  const r = T.suggest(c.bs, dur, now, w, { around: !hat && um, ok: c.online(dur), s }),
    chips = [
      [null, 'wahl.bald', Zap],
      ['vm', 'wahl.vormittag', Sunrise],
      ['nm', 'wahl.nachmittag', Sun],
      ['ab', 'wahl.abend', Sunset],
      ['wo', 'wahl.woche', CalendarDays],
    ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {chips.map(([k, x, I]) => {
          const an = w0.teil === k && !w0.text && (k || !um);
          return (
            <Button
              key={x}
              size="sm"
              variant={an ? 'default' : 'outline'}
              aria-pressed={!!an}
              onClick={() => setWunsch({ text: '', teil: k })}
            >
              <I />
              {t(x)}
            </Button>
          );
        })}
      </div>
      {frei && (
        <div className="relative">
          <Sparkles className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-primary" />
          <Input
            className="px-11"
            autoComplete="off"
            enterKeyHint="done"
            aria-label={t('wahl.wunsch')}
            placeholder={t('wahl.beispiel')}
            value={w0.text}
            onChange={e => setWunsch({ text: e.target.value, teil: null })}
            onKeyDown={e => e.key === 'Enter' && e.target.blur()}
          />
          {w0.text && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-0.5 right-0.5"
              aria-label={t('app.leeren')}
              onClick={() => setWunsch(null)}
            >
              <X />
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-3" aria-live="polite">
        {!r.list.length ? (
          <Nichts c={c} s={s} />
        ) : w0.text.trim() && !w.hasTime ? (
          <Alert>
            <AlertDescription>{t('wahl.unklar')}</AlertDescription>
          </Alert>
        ) : (
          hat &&
          !r.exact && (
            <Alert>
              <AlertDescription>{t('wahl.nah')}</AlertDescription>
            </Alert>
          )
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          {r.list.map((x, i) => (
            <ZeitKarte key={x.d + x.s} x={x} erste={!i} onPick={onPick} c={c} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function webZeiten(c, d, dur, skip) {
  const alle = T.daySlots(c.bs, d, dur, c.now, T.WEB_LEAD, skip).filter(c.online(dur)),
    gut = alle.filter(x => !T.waste(c.bs, d, x.s, dur, skip).bad);
  return gut.length ? gut : alle;
}
const WENIG = 3; // ab so wenigen freien Zeiten steht die Zahl im Tag
const TEILE = [
  ['tageszeit.vormittag', 0, 720],
  ['tageszeit.nachmittag', 720, 1020],
  ['tageszeit.abend', 1020, 1441],
];
// Über den Uhrzeiten am Handy: die Woche des gewählten Tages. Die Pfeile springen zum ersten freien Tag der nächsten Woche, in der etwas frei ist.
function Woche({ c, tag, tage, info, onTag }) {
  const { t, lang, now } = c,
    mo = T.weekOf(tag),
    frei = Object.keys(tage).filter(d => tage[d].length),
    nach = frei.find(d => d >= T.add(mo, 7)),
    davor = frei.filter(d => d < mo).at(-1),
    vor = davor && frei.find(d => d >= T.weekOf(davor));
  const kurz = d =>
    new Intl.DateTimeFormat(T.LOC(lang, { weekday: 'short' }), { weekday: 'short' })
      .format(alsDatum(d))
      .replace('.', '');
  const Pfeil = ({ d, text, I }) => (
    <Button variant="outline" size="icon" aria-label={text} disabled={!d} onClick={() => onTag(d)}>
      <I />
    </Button>
  );
  return (
    <div data-slot="woche" className="grid gap-3">
      <div className="flex items-center gap-2">
        {Pfeil({ d: vor, text: t('kalender.woche.vor'), I: ChevronLeft })}
        <h3
          id="h-zeit"
          tabIndex={-1}
          className="flex-1 text-center text-xl leading-tight font-bold text-balance outline-none"
        >
          {tagText({ d: tag }, now, lang)}
        </h3>
        {Pfeil({ d: nach, text: t('kalender.woche.nach'), I: ChevronRight })}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {[0, 1, 2, 3, 4, 5, 6].map(i => {
          const d = T.add(mo, i),
            x = info(d) || { art: 'zu', text: t('kalender.zu') };
          return (
            <TagKnopf
              key={d}
              d={d}
              x={x}
              an={d === tag}
              heute={d === now.d}
              oben={kurz(d)}
              aria-label={`${T.dateText(d, lang)}, ${x.text}`}
              onClick={() => onTag(d)}
              className="h-16"
            />
          );
        })}
      </div>
    </div>
  );
}
// s: Leistung oder Regel mit Zeitraum und Pause. Monat links, Zeiten des gewählten Tages rechts, bei eng darunter. Wird auch beim Verschieben benutzt.
// teil: Am Handy ist beim Buchen immer nur eines zu sehen, zuerst 'tage', dann 'zeiten'. tag und onTag kommen dann von außen.
export function Kalender({ c, s, dur, onPick, skip, eng, teil, tag: fix, onTag }) {
  const { t, lang, now } = c,
    [selbst, setSelbst] = useState(null),
    wahl = onTag ? fix : selbst,
    setWahl = onTag || setSelbst,
    unten = useRef(null),
    [von, bis] = T.spanne(s, now);
  const tage = useMemo(() => {
    const m = {};
    for (let d = von; d <= bis; d = T.add(d, 1)) m[d] = T.passt(s, d) ? webZeiten(c, d, dur, skip) : [];
    return m;
  }, [c.bs, s, dur, now.d, Math.floor(now.m / 5), skip]);
  const erster = Object.keys(tage).find(d => tage[d].length),
    gut = wahl && tage[wahl]?.length ? wahl : null,
    tag = teil === 'zeiten' ? wahl : gut || erster;
  useEffect(() => {
    if (wahl && !teil && unten.current && unten.current.getBoundingClientRect().top > innerHeight * 0.7)
      unten.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [wahl]);
  if (!erster) return <Nichts c={c} s={s} />;
  const info = d => {
    if (!tage[d]) return null;
    const n = tage[d].length;
    if (n) return { art: 'frei', text: t('kalender.zeiten', { n }), kurz: n <= WENIG && t('kalender.tag.noch', { n }) };
    return T.hours(d) && T.passt(s, d)
      ? { art: 'voll', text: t('kalender.voll'), kurz: t('kalender.tag.voll') }
      : { art: 'zu', text: t('kalender.zu') };
  };
  const zeiten = tage[tag] || [];
  return (
    <div className={cn('grid grid-cols-1 gap-5', !eng && !teil && 'md:grid-cols-[20rem_minmax(0,1fr)] md:gap-8')}>
      {teil !== 'zeiten' && (
        <div className="grid min-w-0 content-start gap-3">
          <Monat
            key={von}
            von={von}
            bis={bis}
            heute={now.d}
            tag={teil ? gut : tag}
            start={tag}
            onTag={setWahl}
            info={info}
            lang={lang}
            vor={t('kalender.vor')}
            nach={t('kalender.nach')}
            leer={{ hier: t('kalender.leer'), tag: d => t('kalender.naechster', { tag: tagText({ d }, now, lang) }) }}
          />
        </div>
      )}
      {teil !== 'tage' && (
        <div
          ref={unten}
          className={cn(
            'grid min-w-0 content-start gap-4',
            !teil && 'border-t pt-5',
            !eng && !teil && 'md:border-t-0 md:border-l md:pt-0 md:pl-8',
          )}
          aria-live="polite"
        >
          {teil ? (
            <Woche c={c} tag={tag} tage={tage} info={info} onTag={setWahl} />
          ) : (
            <h3 className="text-xl font-bold">{tagText({ d: tag }, now, lang)}</h3>
          )}
          {!zeiten.length && <p className="text-muted-foreground">{t('kalender.keine')}</p>}
          {TEILE.map(([k, a, b]) => {
            const l = zeiten.filter(x => x.s >= a && x.s < b);
            return (
              l.length > 0 && (
                <div key={k} className="grid gap-2">
                  <h4 className="text-sm font-medium text-muted-foreground">{t(k)}</h4>
                  <div
                    className={cn(
                      'grid gap-2',
                      teil ? 'grid-cols-3' : 'grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))]',
                    )}
                  >
                    {l.map(x => (
                      <Button
                        key={x.s}
                        variant="outline"
                        className={cn('px-2 tabular-nums', teil && 'h-13 text-lg')}
                        data-zeit={`${x.d}|${x.s}`}
                        onClick={() => onPick(x)}
                      >
                        {T.hm(x.s)}
                      </Button>
                    ))}
                  </div>
                </div>
              )
            );
          })}
        </div>
      )}
    </div>
  );
}

// Wie an der Rezeption: zuerst ein konkreter Vorschlag, einmal tippen genügt
function Tipp({ c, s, dur, onPick }) {
  const { t } = c,
    x = useMemo(
      () => T.suggest(c.bs, dur, c.now, {}, { ok: c.online(dur), s }).list[0],
      [c.bs, s, dur, c.now.d, Math.floor(c.now.m / 5)],
    );
  if (!x) return null;
  return (
    <div data-slot="tipp" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-primary/10 p-4">
      <p className="grid flex-1 leading-snug">
        <span className="text-sm text-muted-foreground">{t('wahl.tipp')}</span>
        <b className="text-lg">
          {tagText(x, c.now, c.lang)}, {t('zeit.uhr', { zeit: T.hm(x.s) })}
        </b>
      </p>
      <Button className="max-sm:w-full" onClick={() => onPick(x)}>
        <Check />
        {t('wahl.tipp.ja')}
      </Button>
    </div>
  );
}

export function Wann({ c, s, dur, wunsch, setWunsch, um, knapp, seite, setSeite, onPick, tag, onTag, teil }) {
  const { t } = c,
    nur = zeitraumText(c, s);
  return (
    <section className="grid grid-cols-1 gap-3" id="wann">
      <h2 id="h-wann" tabIndex={-1} className="text-2xl font-bold outline-none">
        {t('wahl.wann')}
      </h2>
      {knapp && (
        <Alert variant="warnung">
          <AlertDescription>{t('wahl.vergeben')}</AlertDescription>
        </Alert>
      )}
      {nur && (
        <p className="flex items-center gap-2 font-medium">
          <CalendarDays className="size-5 shrink-0 text-primary" />
          {nur}
        </p>
      )}
      {c.st.part !== 'all' && (
        <p className="text-muted-foreground">{t(c.st.part === 'am' ? 'wahl.nurvormittag' : 'wahl.nurnachmittag')}</p>
      )}
      {!knapp && !um && seite === 'kalender' && <Tipp c={c} s={s} dur={dur} onPick={onPick} />}
      {seite === 'kalender' ? (
        <>
          <Card className="max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:pt-2 max-sm:shadow-none">
            <Kalender c={c} s={s} dur={dur} onPick={onPick} tag={tag} onTag={onTag} teil={teil} />
          </Card>
          <Button
            variant="link"
            className="justify-self-start px-0 has-[>svg]:px-0"
            onClick={() => setSeite('schnell')}
          >
            <Sparkles />
            {t('wahl.vorschlaege')}
          </Button>
        </>
      ) : (
        <>
          <Button
            variant="link"
            className="justify-self-start px-0 has-[>svg]:px-0"
            onClick={() => setSeite('kalender')}
          >
            <ChevronLeft />
            {t('wahl.kalender')}
          </Button>
          <Vorschlaege c={c} s={s} dur={dur} wunsch={wunsch} setWunsch={setWunsch} um={um} onPick={onPick} />
        </>
      )}
    </section>
  );
}
