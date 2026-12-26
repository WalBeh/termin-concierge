// Monatsansicht und freie Zeiten für einen gewählten Tag beim Eintragen am Telefon.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Monat, balken } from '@/components/monat';
import { T, tagText } from './kern.js';

// Tag im Monat wählen, dann stehen alle freien Zeiten da
export function ImKalender({ rows, dur, n, tag, setTag, zeit }) {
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
