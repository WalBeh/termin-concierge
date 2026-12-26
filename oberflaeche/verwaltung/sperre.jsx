// Gesperrte Kunden: Ihre Nummer kann online weder buchen noch verschieben.
import { Ban } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Feld } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { T, useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

export const istGesperrt = (cfg, phone) => !!phone && cfg.sperrliste.some(x => x.phone === T.phoneKey(phone));
export function SperrKnopf({ b }) {
  const { cfg, tu } = useApp(),
    [auf, setAuf] = useState(false),
    [grund, set] = useState('');
  if (!b.phone) return null;
  if (istGesperrt(cfg, b.phone))
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg bg-warnung-flaeche px-4 py-2 text-warnung">
        <span className="flex items-center gap-2">
          <Ban className="size-5" />
          Für Online-Buchungen gesperrt
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => tu('entsperren', { phone: T.phoneKey(b.phone) }, { ok: 'Sperre aufgehoben.' })}
        >
          Aufheben
        </Button>
      </div>
    );
  if (!auf)
    return (
      <Button
        variant="ghost"
        size="sm"
        className="justify-self-start text-muted-foreground"
        onClick={() => setAuf(true)}
      >
        <Ban />
        Kunden sperren
      </Button>
    );
  return (
    <Form
      onSubmit={async () => {
        if (
          await tu('sperren', { id: b.id, grund }, { ok: 'Gesperrt. Bestehende Termine bleiben, bis du sie absagst.' })
        )
          setAuf(false);
      }}
    >
      <Feld label="Grund" zusatz="freiwillig, nur für dich" maxLength={120} value={grund} onChange={set} />
      <div className="flex gap-2">
        <Speichern text="Sperren" variant="destructive" />
        <Button variant="ghost" onClick={() => setAuf(false)}>
          Zurück
        </Button>
      </div>
    </Form>
  );
}
export function Sperrliste() {
  const { cfg, tu } = useApp(),
    [x, set] = useState({ phone: '', name: '', grund: '' }),
    f = (k, label, p) => <Feld label={label} value={x[k]} onChange={v => set({ ...x, [k]: v })} {...p} />;
  useOffen(x);
  return (
    <div className="grid gap-5">
      <p>
        Mit einer gesperrten Nummer kann niemand online buchen oder verschieben. Der Kunde liest nur, dass es online
        gerade nicht geht. Du selbst kannst ihn weiter eintragen.
      </p>
      <Form
        onSubmit={async () => {
          if (await tu('sperren', x, { ok: 'Gesperrt.' })) set({ phone: '', name: '', grund: '' });
        }}
      >
        {f('phone', 'Handynummer', { type: 'tel', autoComplete: 'off' })}
        {f('name', 'Name', { zusatz: 'freiwillig', maxLength: 60, autoComplete: 'off' })}
        {f('grund', 'Grund', { zusatz: 'freiwillig, nur für dich', maxLength: 120 })}
        <Speichern text="Sperren" disabled={!x.phone.trim()} />
      </Form>
      {cfg.sperrliste.length > 0 && (
        <ItemGroup>
          {cfg.sperrliste.map(s => (
            <Item key={s.phone}>
              <ItemMedia>
                <Ban />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{s.name || s.phone}</ItemTitle>
                <ItemDescription>
                  {[s.name && s.phone, s.grund, `seit ${T.dateText(s.seit)}`].filter(Boolean).join(', ')}
                </ItemDescription>
              </ItemContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() => tu('entsperren', { phone: s.phone }, { ok: 'Sperre aufgehoben.' })}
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
