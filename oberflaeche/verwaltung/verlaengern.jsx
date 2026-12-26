// Ein bestehender Termin dauert länger. Der Beginn bleibt, und in belegte Zeit reicht er nie hinein.
import { ClockPlus, List } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Auswahl } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { DAUERN, T, dauer, kommt, useApp } from './kern.js';

// Übliche Dauern zum Antippen, dazu jede andere in Minuten. Gerechnet wird in Schritten von 5 Minuten.
export function DauerWahl({ value, liste = DAUERN, min = 5, onChange, className }) {
  const [text, setText] = useState(null);
  const tippe = v => {
    v = v.replace(/\D/g, '').slice(0, 4);
    setText(v);
    onChange(v ? Math.min(1440, Math.max(min, Math.ceil(v / 5) * 5)) : null);
  };
  if (text == null)
    return (
      <Auswahl
        className={cn('h-12', className)}
        aria-label="Dauer"
        value={value}
        placeholder="Andere Dauer"
        list={[
          ...[...new Set([...liste, ...(value ? [value] : [])])].sort((a, b) => a - b).map(x => [x, dauer(x)]),
          ['frei', 'Andere …'],
        ]}
        onChange={v => (v === 'frei' ? setText('') : onChange(v))}
      />
    );
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <div className="relative">
        <Input
          autoFocus
          className="w-28 pr-12"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Dauer in Minuten"
          value={text}
          onChange={e => tippe(e.target.value)}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
          Min.
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Dauer aus der Liste wählen"
        onClick={() => {
          setText(null);
          onChange(null);
        }}
      >
        <List />
      </Button>
    </div>
  );
}

export function Verlaengern({ b, onZurueck }) {
  const { rows, tu, on, oeffne } = useApp(),
    dur0 = b.dur0 ?? b.dur,
    mehr = [...new Set([b.dur + 10, b.dur + 15, b.dur + 20, b.dur + 30, b.dur + 60, b.dur * 2])]
      .filter(n => n % 5 === 0 && n <= 1440)
      .sort((x, y) => x - y)
      .slice(0, 6);
  const [dur, setDur] = useState(null),
    v = dur && T.dehnen(rows, b, dur),
    bis = n => T.hm(b.s + n),
    vorname = b.name.split(' ')[0],
    neu = dur && dur !== b.dur;
  const auto = (b.email && on.mail) || (b.via === 'wa' && b.phone && on.waFrei?.includes('laenger')),
    info = !kommt(b)
      ? 'Der Termin läuft schon, deshalb geht keine Nachricht raus.'
      : auto
        ? `${vorname} bekommt die neue Dauer automatisch geschickt.`
        : b.phone
          ? 'Danach kannst du die neue Dauer mit fertigem Text schicken.'
          : 'Hier fehlt eine Handynummer. Sag es dem Kunden bitte selbst.';
  const los = async () => {
    if (
      await tu(
        'dauer',
        { id: b.id, dur, ...(v.zu ? { trotzdem: true } : {}) },
        { ok: `${b.name}: jetzt ${dauer(dur)}, bis ${bis(dur)} Uhr.` },
      )
    )
      onZurueck();
  };
  return (
    <>
      <p>
        Bisher {dauer(b.dur)}, von {T.hm(b.s)} bis {bis(b.dur)} Uhr. Der Beginn bleibt.
      </p>
      <div role="group" aria-label="Neue Dauer" className="grid grid-cols-3 gap-2">
        {mehr.map(n => {
          const geht = T.dehnen(rows, b, n).passt;
          return (
            <Button
              key={n}
              variant={dur === n ? 'default' : 'outline'}
              aria-pressed={dur === n}
              className={cn('h-auto flex-col gap-0 px-1 py-2.5', !geht && dur !== n && 'text-muted-foreground')}
              onClick={() => setDur(n)}
            >
              <span className="text-base leading-tight font-bold">{dauer(n)}</span>
              <span className="text-sm font-medium">{geht ? `bis ${bis(n)}` : 'belegt'}</span>
            </Button>
          );
        })}
      </div>
      <DauerWahl
        className="w-fit"
        value={mehr.includes(dur) ? null : dur}
        liste={DAUERN.filter(n => n >= dur0 && n !== b.dur)}
        min={dur0}
        onChange={setDur}
      />
      {neu && !v.passt && (
        <Alert variant="warnung">
          <AlertDescription className="grid gap-2">
            <span>
              {v.wer.length
                ? `${dauer(dur)} geht nicht, ab ${T.hm(v.frei)} Uhr ist belegt. Verschieb zuerst, was dort steht, oder wähl eine kürzere Dauer.`
                : 'So lange geht es an diesem Tag nicht.'}
            </span>
            {v.wer.map(x =>
              x.st === 'hold' ? (
                <span key={x.id}>Dort bucht gerade jemand online. Versuch es in ein paar Minuten noch einmal.</span>
              ) : (
                <Button
                  key={x.id}
                  variant="outline"
                  size="sm"
                  className="justify-self-start text-foreground"
                  onClick={() => oeffne(x.id)}
                >
                  {T.hm(x.s)} {x.name}
                </Button>
              ),
            )}
          </AlertDescription>
        </Alert>
      )}
      {neu && v.passt && (
        <>
          {v.zu && (
            <Alert variant="warnung">
              <AlertDescription>
                {v.zu === 'pause' ? 'Das reicht in deine Pause.' : 'Das reicht über deine Öffnungszeit hinaus.'}
              </AlertDescription>
            </Alert>
          )}
          <Button size="lg" onClick={los}>
            <ClockPlus />
            {v.zu ? 'Trotzdem auf' : 'Auf'} {dauer(dur)} {dur > b.dur ? 'verlängern' : 'kürzen'}
          </Button>
          <p className="text-sm text-muted-foreground">
            Neu von {T.hm(b.s)} bis {bis(dur)} Uhr. {info}
          </p>
        </>
      )}
      <Button variant="ghost" onClick={onZurueck}>
        Zurück
      </Button>
    </>
  );
}
