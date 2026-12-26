// Urlaub und andere geschlossene Tage, mit Warnung bei betroffenen Terminen.
import { Palmtree } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle, ItemMedia } from '@/components/ui/item';
import { Feld } from '@/components/feld';
import { Zeitraum } from '@/components/zeitraum';
import { useOffen } from '@/lib/offen';
import { T, now, useApp, wann } from './kern.js';
import { IM_KALENDER } from '#/zustand.js';

export function Urlaub() {
  const { cfg, tu, rows, oeffne } = useApp(),
    n = now(),
    [w, set] = useState({ from: T.add(n.d, 1), to: T.add(n.d, 1), note: 'Urlaub' }),
    len = T.diff(w.from, w.to) + 1,
    hit = rows.filter(b => IM_KALENDER.includes(b.st) && b.src !== 'priv' && b.d >= w.from && b.d <= w.to);
  const gesichert = useOffen(w);
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        Für ganze Tage. Nur ein paar Stunden reservierst du im Kalender unter „Termin eintragen“, „Für mich“.
      </p>
      <div className="grid gap-1.5">
        <span className="font-medium">Zeitraum</span>
        <Zeitraum from={w.from} to={w.to} min={n.d} onChange={x => set({ ...w, ...x })} aria-label="Zeitraum wählen" />
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          [1, '1 Tag'],
          [7, '1 Woche'],
          [14, '2 Wochen'],
          [21, '3 Wochen'],
        ].map(([k, l]) => (
          <Button
            key={k}
            size="sm"
            variant={len === k ? 'default' : 'outline'}
            aria-pressed={len === k}
            onClick={() => set({ ...w, to: T.add(w.from, k - 1) })}
          >
            {l}
          </Button>
        ))}
      </div>
      <Feld label="Notiz, die nur du siehst" maxLength={40} value={w.note} onChange={note => set({ ...w, note })} />
      {hit.length > 0 && (
        <Alert variant="warnung">
          <AlertDescription>
            <b>{hit.length === 1 ? 'Ein Termin liegt' : hit.length + ' Termine liegen'} in dieser Zeit.</b> Sie bleiben
            stehen, bis du sie verschiebst oder absagst.
            <div className="mt-2 grid justify-items-start gap-1">
              {hit.slice(0, 6).map(b => (
                <Button key={b.id} variant="link" className="min-h-9 text-current" onClick={() => oeffne(b.id)}>
                  {b.name}, {wann(b)}
                  {b.st === 'vor' && ' (Vorschlag)'}
                </Button>
              ))}
              {hit.length > 6 && <span>und {hit.length - 6} weitere</span>}
            </div>
          </AlertDescription>
        </Alert>
      )}
      <Button
        className="justify-self-start"
        onClick={async () => {
          if (await tu('away', w, { ok: `Gesperrt von ${T.dateText(w.from)} bis ${T.dateText(w.to)}.` })) gesichert();
        }}
      >
        {hit.length ? 'Trotzdem sperren, Termine behalten' : 'Sperren'}
      </Button>
      {cfg.away.some(a => a.to >= n.d) && (
        <ItemGroup>
          {cfg.away
            .filter(a => a.to >= n.d)
            .map(a => (
              <Item key={a.id}>
                <ItemMedia>
                  <Palmtree />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{a.note}</ItemTitle>
                  <ItemDescription>
                    {T.dateText(a.from)} bis {T.dateText(a.to)}
                  </ItemDescription>
                </ItemContent>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => tu('awayDel', { away: a.id }, { ok: 'Wieder offen.' })}
                >
                  Aufheben
                </Button>
              </Item>
            ))}
        </ItemGroup>
      )}
    </div>
  );
}
