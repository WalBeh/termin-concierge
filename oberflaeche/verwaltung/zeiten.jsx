// Öffnungszeiten, Pausen, Feiertage und Absagefrist.
import { X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Auswahl } from '@/components/ui/select';
import { Feld, Haken } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { T, useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const ZEIT = [];
for (let m = 0; m <= 1440; m += 15) ZEIT.push([m, T.hm(m)]);

export function Zeiten({ knopf, danach }) {
  const { cfg, tu } = useApp(),
    [o, set] = useState(cfg.open),
    [cancel, setC] = useState(cfg.cancel),
    [frei, setFrei] = useState(cfg.frei),
    wahl = (label, i, k) => (
      <Auswahl
        aria-label={`${T.DAYS[i]} ${label}`}
        className="gap-1 px-2 tabular-nums"
        value={o[i][k]}
        list={ZEIT}
        onChange={v => set({ ...o, [i]: o[i].map((x, j) => (j === k ? v : x)) })}
      />
    );
  const gesichert = useOffen([o, cancel, frei], !danach);
  return (
    <Form
      onSubmit={async () => {
        if (await tu('cfg', { set: { open: o, cancel, frei } }, { ok: 'Gespeichert.' })) {
          gesichert();
          danach?.();
        }
      }}
    >
      <div className="grid grid-cols-1 divide-y">
        {[1, 2, 3, 4, 5, 6, 0].map(i => (
          <div key={i} className="grid gap-2 py-2.5">
            <div className="flex min-h-11 items-center justify-between gap-2">
              <Haken
                checked={!!o[i]}
                onChange={v => {
                  const x = { ...o };
                  if (v) x[i] = Object.values(o)[0] || [540, 1020];
                  else delete x[i];
                  set(x);
                }}
                aria-label={T.DAYS[i]}
              >
                <span className="font-medium">
                  <span className="sm:hidden">{T.DAYS[i].slice(0, 2)}</span>
                  <span className="hidden sm:inline">{T.DAYS[i]}</span>
                </span>
              </Haken>
              {o[i] ? (
                <span className="flex items-center gap-1.5">
                  {wahl('von', i, 0)}bis{wahl('bis', i, 1)}
                </span>
              ) : (
                <span className="text-muted-foreground">geschlossen</span>
              )}
            </div>
            {o[i] && (
              <div className="flex min-h-10 items-center justify-end gap-1.5 text-sm">
                {o[i].length > 2 ? (
                  <>
                    <span className="text-muted-foreground">Pause</span>
                    <span className="flex items-center gap-1.5">
                      {wahl('Pause von', i, 2)}bis{wahl('Pause bis', i, 3)}
                    </span>
                  </>
                ) : null}
                {o[i].length > 2 ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-mr-2 size-10"
                    aria-label={`Pause am ${T.dayShort(T.add('2027-01-03', i))} entfernen`}
                    onClick={() => set({ ...o, [i]: o[i].slice(0, 2) })}
                  >
                    <X />
                  </Button>
                ) : (
                  <Button
                    variant="link"
                    className="min-h-10 text-sm"
                    onClick={() => set({ ...o, [i]: [...o[i], 720, 780] })}
                  >
                    Pause dazu
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <Haken checked={frei} onChange={setFrei}>
        An gesetzlichen Feiertagen geschlossen
      </Haken>
      <Feld
        label="Kunden dürfen verschieben bis"
        value={cancel}
        onChange={setC}
        liste={[[0, 'zum Termin'], ...[12, 24, 48, 72].map(x => [x, x + ' Stunden vorher'])]}
      />
      <p className="text-sm text-muted-foreground">
        Gilt für neue Buchungen. Bestehende Termine bleiben, wie sie sind.
      </p>
      <Speichern text={knopf} />
    </Form>
  );
}
