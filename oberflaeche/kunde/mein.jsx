// Kommende Termine dieses Browsers, ganz oben auf der Kundenseite. Der Stand kommt immer frisch vom Server.
import { Ban, CalendarClock, Check, ChevronRight, CreditCard, Hourglass } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Piktogramm } from '@/components/piktogramm';
import { api, jetzt } from '@/lib/server';
import { cn } from '@/lib/utils';
import { T, fest, letzter, name, tagText } from './sprache.js';

const ART = {
  ok: [Check, 'mein.bestaetigt', 'gut'],
  req: [Hourglass, 'mein.angefragt', 'warnung'],
  verify: [Hourglass, 'mein.offen', 'warnung'],
  pay: [CreditCard, 'termin.zahlung', 'warnung'],
  vor: [CalendarClock, 'mein.vorschlag', 'warnung'],
  off: [Ban, 'termin.abgesagt', 'rot'],
  link: [CalendarClock, 'mein.gemerkt', 'grau'],
};
const FARBE = {
  gut: ['border-gut', 'bg-gut-flaeche text-gut'],
  warnung: ['border-warnung', 'bg-warnung-flaeche text-warnung'],
  rot: ['border-destructive', 'bg-destructive text-destructive-foreground'],
  grau: ['', 'bg-muted'],
};

// null, solange noch geladen wird. Jede Änderung im Betrieb kommt als neuer Stand an und löst ein Nachladen aus.
export function useMeine(st, runde) {
  const [l, setL] = useState(null);
  useEffect(() => {
    if (!st) return;
    let da = true;
    api('/mein').then(
      r => da && setL(r.termine),
      () => da && setL(x => x || []),
    );
    return () => {
      da = false;
    };
  }, [st, runde]);
  return l && l.filter(b => T.toMs(b.d, b.s) > jetzt());
}

export function MeineTermine({ c, meine, onVergessen }) {
  const { t } = c,
    l = letzter();
  // Vor diesem Stand gemerkt oder noch nicht bestätigt: Datum bekannt, Status nur über den Link in der Nachricht
  const liste = meine.length
    ? meine
    : l && T.toMs(l.d, l.s) > jetzt() && c.bs.some(b => b.d === l.d && b.s === l.s)
      ? [{ ...l, st: 'link' }]
      : [];
  if (!liste.length) return null;
  return (
    <section className="grid gap-3" aria-labelledby="h-mein">
      <h2 id="h-mein" className="text-2xl font-bold">
        {t(liste.length > 1 ? 'mein.titel.mehr' : 'mein.titel')}
      </h2>
      {liste.map(b => (
        <Karte key={b.token || 'link'} b={b} c={c} />
      ))}
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
        {t('mein.hinweis')}
        <Button variant="link" className="min-h-10 text-sm" onClick={onVergessen}>
          {t('wieder.vergessen')}
        </Button>
      </p>
    </section>
  );
}

function Karte({ b, c }) {
  const { t } = c,
    betrieb = c.st.salon.name,
    [I, status, ton] = b.frist ? [Hourglass, 'termin.verfallen', 'warnung'] : ART[b.st],
    [rand, flaeche] = FARBE[ton],
    s = T.svc(b.svc),
    aus = b.st === 'off';
  const text = {
    req: t('termin.anfrage.text', { betrieb }),
    off: t(b.frist ? 'termin.verfallen.text' : 'termin.vonuns', { betrieb }),
    vor: b.alt && t('mein.statt', { alt: fest(b.alt, c) }),
    link: t('mein.link'),
  }[b.st];
  return (
    <div
      data-slot="mein-termin"
      data-st={b.st}
      className={cn('overflow-hidden rounded-xl border-2 bg-card shadow-xs', rand)}
    >
      <p className={cn('flex items-center gap-2.5 px-4 py-2.5 text-lg font-bold sm:px-5', flaeche)}>
        <I className="size-5.5 shrink-0" strokeWidth={2.5} />
        {t(status)}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-4 sm:p-5">
        <div className="grid min-w-0 flex-1 basis-60 gap-1">
          <p className={cn('text-2xl leading-tight font-bold sm:text-3xl', aus && 'line-through opacity-70')}>
            {tagText(b, c.now, c.lang)},{' '}
            <span className="whitespace-nowrap tabular-nums">{t('zeit.uhr', { zeit: T.hm(b.s) })}</span>
          </p>
          <p className="flex items-center gap-2 text-lg">
            {s && <Piktogramm name={s.icon} className="size-5 shrink-0" />}
            {name(c, b.sname ? b : s)}
          </p>
          {text && <p className="text-muted-foreground">{text}</p>}
        </div>
        {b.token && (
          <Button
            asChild
            size="lg"
            variant={['vor', 'verify', 'pay', 'off'].includes(b.st) ? 'default' : 'outline'}
            className="max-sm:w-full"
          >
            <a href={'/#t=' + b.token}>
              {t(b.st === 'vor' ? 'mein.antworten' : aus && b.wahl ? 'termin.vorschlag.andere' : 'mein.ansehen')}
              <ChevronRight />
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}
