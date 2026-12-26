// Concierge informieren: eine vertraute Person bekommt zu Beginn und am Ende eine kurze WhatsApp oder SMS. Gesendet wird dort von Hand.
import { ConciergeBell } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Feld, Haken, Schalter } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { jetzt } from '@/lib/server';
import { N, T, now, useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const ART = { wa: 'WhatsApp', sms: 'SMS' };
// Ohne Namen, Nummer und Angebot des Kunden. Das Ende rechnet ab jetzt, falls es später losgeht.
export function conciergeText(was, b, cfg) {
  const uhr = m => `${T.hm(m % 1440)} Uhr`,
    n = now();
  if (was === 'ende') return `Alles gut, ich bin fertig. (${uhr(n.m)})`;
  return [
    `Mein Termin beginnt jetzt, ${uhr(n.m)}. Voraussichtlich fertig um ${uhr(Math.max(n.d === b.d ? n.m : 0, b.s) + b.dur)}.`,
    cfg.concierge.adr && b.adr && b.ort !== 'online' && `Adresse: ${b.adr}`,
    'Ich melde mich, sobald ich fertig bin.',
  ]
    .filter(Boolean)
    .join('\n');
}
export function ConciergeKnopf({ b, was, children, ...p }) {
  const { cfg, tu } = useApp(),
    { weg, phone } = cfg.concierge,
    url = N.weg[weg](phone, conciergeText(was, b, cfg));
  return (
    <Button variant="outline" asChild {...p}>
      <a
        href={url}
        {...(weg === 'wa' ? { target: '_blank', rel: 'noopener' } : {})}
        onClick={() => tu('concierge', { id: b.id, was }, { ok: `${ART[weg]} geöffnet. Dort noch auf Senden tippen.` })}
      >
        <ConciergeBell />
        {children || (was === 'ende' ? 'Concierge: Ich bin fertig' : 'Concierge informieren')}
      </a>
    </Button>
  );
}
const um = ms => `${T.hm(T.wien(ms).m)} Uhr`;
// Im Termin: am Tag selbst, bis das Ende gemeldet ist
export function ConciergeTermin({ b }) {
  const { cfg } = useApp(),
    c = b.concierge || {};
  if (!cfg.concierge.an || !['ok', 'done', 'no'].includes(b.st) || (!c.beginn && (b.st !== 'ok' || b.d !== now().d)))
    return null;
  return (
    <div className="grid gap-2">
      {!c.ende && <ConciergeKnopf b={b} was={c.beginn ? 'ende' : 'beginn'} />}
      {c.beginn && (
        <p className="text-sm text-muted-foreground">
          Nachricht an Concierge geöffnet: Beginn {um(c.beginn)}
          {c.ende ? `, Ende ${um(c.ende)}` : ''}.
          {!c.ende && jetzt() - c.beginn < 12e5 && (
            <>
              {' '}
              Nicht gesendet?{' '}
              <ConciergeKnopf b={b} was="beginn" variant="link" size="sm" className="h-auto p-0">
                Noch einmal öffnen
              </ConciergeKnopf>
            </>
          )}
        </p>
      )}
    </div>
  );
}
export function Concierge() {
  const { cfg, tu } = useApp(),
    [phone, set] = useState(cfg.concierge.phone),
    [adr, setAdr] = useState(cfg.concierge.adr),
    [weg, setWeg] = useState(cfg.concierge.weg),
    gesichert = useOffen([phone, adr, weg]);
  return (
    <div className="grid gap-5">
      <p>
        Eine Person deines Vertrauens weiß, wann dein Termin beginnt und wann du fertig bist. Du tippst im Termin auf
        „Concierge informieren“, WhatsApp oder SMS öffnet sich mit fertigem Text, und du tippst dort auf Senden.
      </p>
      <Form
        onSubmit={async () => {
          if (
            await tu(
              'cfg',
              { set: { concierge: { phone, adr, weg, an: cfg.concierge.an || !cfg.concierge.phone } } },
              { ok: 'Gespeichert.' },
            )
          )
            gesichert();
        }}
      >
        <Feld label="Handynummer des Concierge" type="tel" autoComplete="off" value={phone} onChange={set} />
        <Feld label="Nachricht per" liste={Object.entries(ART)} value={weg} onChange={setWeg} />
        <Haken checked={adr} onChange={setAdr}>
          Adresse des Termins mitschicken
        </Haken>
        <Speichern disabled={!phone.trim()} />
      </Form>
      <Schalter
        disabled={!cfg.concierge.phone}
        checked={cfg.concierge.an}
        onCheckedChange={an =>
          tu('cfg', { set: { concierge: { an } } }, { ok: an ? 'Concierge ist an.' : 'Concierge ist aus.' })
        }
      >
        Concierge informieren
      </Schalter>
      <Alert>
        <AlertDescription>
          Die App schickt nichts von selbst und merkt nicht, ob du dich meldest. Macht aus, was passieren soll, wenn
          deine Nachricht am Ende ausbleibt.
        </AlertDescription>
      </Alert>
    </div>
  );
}
