// Wenige kurze Schritte beim ersten Start. Jeder Schritt wird sofort gespeichert, man kann jederzeit aufhören.
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ItemMedia } from '@/components/ui/item';
import { Progress } from '@/components/ui/progress';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { Piktogramm } from '@/components/piktogramm';
import { Leistungen } from './angebot.jsx';
import { Aussehen } from './aussehen.jsx';
import { Betrieb } from './betrieb.jsx';
import { EMail } from './email.jsx';
import { Planung } from './planung.jsx';
import { Einspielen } from './sicherung.jsx';
import { Zeiten } from './zeiten.jsx';
import { B, useApp } from './kern.js';
import { Teilen } from './teilen.jsx';
function Branche({ danach }) {
  const { cfg, tu } = useApp(),
    [b, setB] = useState(cfg.branche),
    v = B.BRANCHEN.find(x => x.id === b);
  return (
    <div className="grid gap-4">
      <RadioGroup value={b} onValueChange={setB} aria-label="Branche" className="sm:grid-cols-2">
        {B.BRANCHEN.map(x => (
          <RadioCard key={x.id} value={x.id} punkt={false}>
            <ItemMedia>
              <Piktogramm name={x.icon} />
            </ItemMedia>
            {x.name}
          </RadioCard>
        ))}
      </RadioGroup>
      {v?.hinweis && (
        <Alert variant="warnung">
          <AlertDescription>{v.hinweis}</AlertDescription>
        </Alert>
      )}
      <Button
        size="lg"
        disabled={!b}
        onClick={async () => {
          if (await tu('branche', { branche: b }, { leise: true })) danach();
        }}
      >
        Weiter
      </Button>
    </div>
  );
}
export function Einrichtung() {
  const { cfg, on, tu, leer } = useApp(),
    [alt, setAlt] = useState(false),
    n = cfg.setup,
    weiter = s => tu('cfg', { set: { setup: s } }, { leise: true }).then(() => scrollTo(0, 0)),
    w = () => weiter(n + 1);
  const S = [
      [
        'Was machst du?',
        'Damit füllt die App Angebote, Zeiten und Fragen sinnvoll vor. Alles lässt sich danach ändern.',
        () => <Branche danach={w} />,
      ],
      [
        'Dein Betrieb',
        'Name und Adresse stehen auf der Seite und im Impressum.',
        () => <Betrieb kurz knopf="Weiter" danach={w} />,
      ],
      [
        'Angebote und Preise',
        'Das wählen deine Kunden aus. Alles hier sind Beispiele, tipp sie an und trag deine ein.',
        () => (
          <div className="grid gap-5">
            <Leistungen />
            <Button size="lg" onClick={w}>
              Weiter
            </Button>
          </div>
        ),
      ],
      [
        'Zeitplanung',
        'Wie lange ein Termin dauert und wie dicht du planst.',
        () => <Planung knopf="Weiter" danach={w} />,
      ],
      ['Öffnungszeiten', 'Nur in diesen Zeiten kann jemand buchen.', () => <Zeiten knopf="Weiter" danach={w} />],
      ['Aussehen', 'So sehen deine Kunden die Seite.', () => <Aussehen knopf="Weiter" danach={w} />],
      [
        'E-Mail an Kunden',
        'Freiwillig. Damit gehen Bestätigung und Erinnerung von selbst raus. Ohne E-Mail schreibst du deinen Kunden mit einem Tipp per WhatsApp.',
        () => (
          <div className="grid gap-5">
            <EMail />
            <Button variant={on.mail ? 'default' : 'secondary'} size="lg" onClick={w}>
              {on.mail ? 'Weiter' : 'Später machen'}
            </Button>
          </div>
        ),
      ],
      [
        'Bereit!',
        'Probier es einmal selbst aus. Wenn du willst, können Kunden danach online buchen. Du kannst das jederzeit wieder ausschalten.',
        () => (
          <div className="grid gap-2">
            <Teilen />
            <div className="mt-3 border-t" />
            <Button
              size="lg"
              onClick={() => tu('cfg', { set: { web: true, setup: 9 } }, { ok: 'Kunden können jetzt online buchen.' })}
            >
              Online-Buchung einschalten
            </Button>
            <Button variant="secondary" size="lg" onClick={() => weiter(9)}>
              Erst einmal nur für mich
            </Button>
          </div>
        ),
      ],
    ],
    s = S[Math.min(n, 7)];
  return (
    <div className="mx-auto grid w-full max-w-xl gap-5">
      <div className="grid gap-2">
        <Progress value={((n + 1) / 8) * 100} aria-label="Fortschritt" />
        <p className="text-muted-foreground">Schritt {Math.min(n, 7) + 1} von 8</p>
        <h1 className="text-3xl font-bold">{s[0]}</h1>
        <p>{s[1]}</p>
      </div>
      <Card key={n}>{s[2]()}</Card>
      {n === 0 &&
        leer &&
        (alt ? (
          <Card data-slot="einspielen" className="grid gap-4">
            <h2 className="text-xl font-bold">Sicherung einspielen</h2>
            <p>Damit sind Termine, Kunden und Einstellungen einer früheren Installation wieder da.</p>
            <Einspielen />
          </Card>
        ) : (
          <Button variant="ghost" onClick={() => setAlt(true)}>
            Ich habe eine Sicherung
          </Button>
        ))}
      {n > 0 && n < 7 && (
        <Button variant="ghost" onClick={() => weiter(9)}>
          Einrichtung später fertig machen
        </Button>
      )}
    </div>
  );
}
