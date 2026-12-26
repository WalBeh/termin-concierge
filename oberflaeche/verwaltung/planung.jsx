// Slotlänge, Sicherheit und gleichzeitige Termine. Die Vorschau rechnet mit einem echten Öffnungstag.
import { Clock } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Feld } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { DAUERN, T, dauer, useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

export function Planung({ knopf = 'Speichern', danach }) {
  const { cfg, tu } = useApp(),
    [slot, setSlot] = useState(cfg.slot),
    [sicher, setSicher] = useState(cfg.sicher),
    [plaetze, setPl] = useState(cfg.plaetze),
    plan = T.planen(slot, sicher),
    tag = Object.values(cfg.open)[0];
  const passen = n =>
      tag
        ? plaetze *
          (tag[2] != null
            ? Math.floor((tag[2] - tag[0]) / n) + Math.floor((tag[1] - tag[3]) / n)
            : Math.floor((tag[1] - tag[0]) / n))
        : 0,
    eigene = cfg.services.filter(s => s.dur).length,
    vz = (sicher > 0 ? '+' : sicher < 0 ? '−' : '') + Math.abs(sicher) + ' %';
  const gesichert = useOffen([slot, sicher, plaetze], !danach);
  return (
    <Form
      onSubmit={async () => {
        if (await tu('cfg', { set: { slot, sicher, plaetze } }, { ok: 'Gespeichert. Gilt für neue Termine.' })) {
          gesichert();
          danach?.();
        }
      }}
    >
      <Feld
        label="Wie lange dauert ein Termin bei dir normalerweise?"
        liste={[...new Set([...DAUERN, slot])].sort((a, b) => a - b).map(d => [d, dauer(d)])}
        value={slot}
        onChange={setSlot}
        hint={
          eigene
            ? `${eigene === 1 ? 'Ein Angebot hat' : `${eigene} Angebote haben`} eine eigene Dauer. Alle anderen richten sich danach.`
            : 'Einzelne Angebote können eine eigene Dauer haben.'
        }
      />
      <div className="grid gap-3">
        <div className="flex items-end justify-between">
          <Label>Sicherheit</Label>
          <b className="text-lg tabular-nums">{vz}</b>
        </div>
        <ToggleGroup
          type="single"
          className="w-full"
          value={String(sicher)}
          onValueChange={v => v && setSicher(+v)}
          aria-label="Sicherheit schnell wählen"
        >
          {[
            [-20, 'Dicht'],
            [0, 'Genau'],
            [20, 'Mit Luft'],
          ].map(([n, l]) => (
            <ToggleGroupItem key={n} value={String(n)} className="flex-1">
              {l}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Slider
          aria-label="Sicherheit in Prozent"
          aria-valuetext={vz}
          min={-50}
          max={50}
          step={5}
          value={[Math.min(50, sicher)]}
          onValueChange={([v]) => setSicher(v)}
        />
        <p className="text-sm text-muted-foreground">
          Mit Minus passt mehr in den Tag, weil ein Termin kürzer verplant wird, als du ihn angibst. Mit Plus bleibt
          Luft, falls es länger dauert.
        </p>
      </div>
      <Alert>
        <Clock />
        <AlertDescription className="row-span-2">
          <b>
            {dauer(slot)} werden als {dauer(plan)} verplant.
          </b>
          {tag &&
            ` Von ${T.hm(tag[0])} bis ${T.hm(tag[1])} Uhr passen ${passen(plan)} Termine${sicher ? ` statt ${passen(slot)}` : ''}.`}
        </AlertDescription>
      </Alert>
      <Feld
        label="Wie viele Termine gehen gleichzeitig?"
        hint="Zum Beispiel zwei Hebebühnen oder zwei Behandlungsräume."
        liste={[1, 2, 3, 4, 5, 6].map(n => [n, n === 1 ? 'Einer nach dem anderen' : `${n} gleichzeitig`])}
        value={plaetze}
        onChange={setPl}
      />
      <Speichern text={knopf} />
    </Form>
  );
}
