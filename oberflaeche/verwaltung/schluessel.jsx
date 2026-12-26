// Schlüssel für die Kundendaten: was der Betrieb sieht, wenn er fehlt oder nicht passt, und wie er sich selbst hilft.
import { CircleAlert, Copy, KeyRound, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { toast } from '@/components/ui/sonner';
import { Feld, Haken } from '@/components/feld';
import { ThemaKnopf } from '@/components/thema';
import { useOffen } from '@/lib/offen';
import { api } from '@/lib/server';
import { T, useApp, wann } from './kern.js';
import { Form, Hilfe, Link, Speichern } from './teile.jsx';

// Entsteht nur hier im Browser und geht nicht an den Server
const erzeuge = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
const Eintragen = ({ worker }) => (
  <ol className="grid list-decimal gap-1.5 pl-5">
    <li>
      Öffne <Link href="https://dash.cloudflare.com">dash.cloudflare.com</Link> und dort „Workers &amp; Pages“.
    </li>
    <li>Wähl {worker ? <b className="font-semibold">{worker}</b> : 'diese App'} und dann „Settings“.</li>
    <li>
      Unter „Variables and Secrets“ auf „Add“. Gibt es <code className="break-all">KUNDEN_SCHLUESSEL</code> dort schon,
      bearbeite diesen Eintrag.
    </li>
    <li>
      Typ „Secret“, Name <code className="break-all">KUNDEN_SCHLUESSEL</code>, als Wert den Schlüssel einfügen, dann
      „Deploy“.
    </li>
  </ol>
);
function NeuerSchluessel({ worker }) {
  const [k, setK] = useState(null),
    [da, setDa] = useState(false);
  if (!k)
    return (
      <Button variant="outline" className="justify-self-start" onClick={() => setK(erzeuge())}>
        <KeyRound />
        Neuen Schlüssel erzeugen
      </Button>
    );
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <p>Das ist dein neuer Schlüssel. Du siehst ihn nur jetzt.</p>
        <code data-slot="schluessel" className="rounded-md border bg-muted p-3 break-all select-all">
          {k}
        </code>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            navigator.clipboard.writeText(k).then(
              () => toast('Kopiert.'),
              () => toast.error('Kopieren geht hier nicht. Markier den Schlüssel von Hand.'),
            )
          }
        >
          <Copy />
          Kopieren
        </Button>
      </div>
      <Haken checked={da} onChange={setDa}>
        Ich habe ihn in meinem Passwortmanager gespeichert und eine zweite Kopie an einem anderen Ort.
      </Haken>
      {da && (
        <>
          <p>Jetzt trägst du ihn bei Cloudflare ein:</p>
          <Eintragen worker={worker} />
          <p>Danach hier auf „Noch einmal prüfen“.</p>
        </>
      )}
    </div>
  );
}
function Weiter({ laden }) {
  const [alt, setAlt] = useState('beiseite'),
    [schluessel, setS] = useState(''),
    [wort, setW] = useState(''),
    [f, setF] = useState({}),
    [l, setL] = useState(false),
    weg = alt === 'loeschen',
    soll = weg ? 'LÖSCHEN' : 'WEITER';
  const los = async () => {
    setL(true);
    setF({});
    try {
      await api('/admin/schluessel', { alt, schluessel, wort });
      await laden();
    } catch (e) {
      setF({ [e.daten.field || 'schluessel']: e.message });
      setL(false);
    }
  };
  return (
    <div className="grid gap-5">
      <RadioGroup
        value={alt}
        onValueChange={v => {
          setAlt(v);
          setW('');
          setF({});
        }}
        aria-label="Was passiert mit den alten Daten?"
      >
        <RadioCard value="beiseite">
          <span className="grid">
            Alte Daten beiseitelegen
            <span className="text-sm font-normal text-muted-foreground">
              Findest du den alten Schlüssel in den nächsten 180 Tagen, holst du sie in den Einstellungen zurück.
            </span>
          </span>
        </RadioCard>
        <RadioCard value="loeschen">
          <span className="grid">
            Alte Daten endgültig löschen
            <span className="text-sm font-normal text-muted-foreground">
              Auch mit dem alten Schlüssel kommt dann nichts mehr zurück.
            </span>
          </span>
        </RadioCard>
      </RadioGroup>
      <p>
        Angebote, Öffnungszeiten und andere Einstellungen bleiben. Gesperrte Kunden und der Concierge sind erst einmal
        leer. Die Zeiten der alten Termine bleiben im Kalender belegt, nur ohne Namen, denn diese Kunden kommen
        trotzdem. Ihre Links gehen nicht mehr, und den Apple-Kalender abonnierst du neu.
      </p>
      <Feld
        label="Neuer Schlüssel"
        hint="So, wie du ihn gesichert hast. Damit ist klar, dass du ihn wirklich hast."
        type="password"
        autoComplete="off"
        value={schluessel}
        onChange={setS}
        fehler={f.schluessel}
      />
      <Feld
        label={`Tipp zur Bestätigung ${soll}`}
        autoComplete="off"
        autoCapitalize="characters"
        value={wort}
        onChange={setW}
        fehler={f.wort}
      />
      <Rueckfrage
        titel={weg ? 'Alte Kundendaten endgültig löschen?' : 'Ohne die alten Kundendaten weiterarbeiten?'}
        text={
          weg
            ? 'Das lässt sich nicht rückgängig machen.'
            : 'Die alten Daten bleiben verschlüsselt liegen, bis du den alten Schlüssel einträgst.'
        }
        ja={weg ? 'Endgültig löschen' : 'Weiterarbeiten'}
        onJa={los}
      >
        <Button
          variant="destructive"
          className="justify-self-start"
          disabled={l || !schluessel || wort.trim().toUpperCase() !== soll}
        >
          {weg ? 'Löschen und weiterarbeiten' : 'Beiseitelegen und weiterarbeiten'}
        </Button>
      </Rueckfrage>
    </div>
  );
}
// Steht statt der Verwaltung da, auch mitten im Betrieb: Der alte Stand auf dem Bildschirm wäre irreführend.
export function Angehalten({ d, laden }) {
  const [verloren, setV] = useState(false),
    alt = ['fehlt', 'ungueltig', 'falsch'].includes(d.grund);
  return (
    <main className="mx-auto grid min-h-dvh max-w-2xl content-center gap-5 px-4 py-8">
      <div className="flex items-center justify-between">
        <b className="text-lg">Terminverwaltung</b>
        <ThemaKnopf />
      </div>
      <Card className="grid gap-5">
        <div role="alert" className="grid gap-3">
          <CardTitle className="flex items-start gap-2 text-2xl">
            <CircleAlert className="mt-1 size-6 shrink-0 text-destructive" />
            {d.text}
          </CardTitle>
          <p>
            <b className="font-semibold">Es ist nichts verloren und nichts verändert.</b> Die App hält an, damit das so
            bleibt. Solange kann niemand online buchen, und es geht keine Nachricht raus.
          </p>
        </div>
        {d.grund === 'neu' ? (
          <Hilfe zu="betrieb/sicherheit#schlüssel-sichern">Wozu der Schlüssel da ist und wie du ihn sicherst</Hilfe>
        ) : (
          <Hilfe zu="betrieb/sicherheit#schlüssel-fehlt-oder-passt-nicht">
            Was hier passiert und was du tun kannst
          </Hilfe>
        )}
        {alt && (
          <>
            <p>Nimm den Schlüssel aus deinem Passwortmanager oder von deiner zweiten Kopie:</p>
            <Eintragen worker={d.worker} />
          </>
        )}
        {d.grund === 'neu' && (
          <>
            <p>
              Mit dem Schlüssel werden die Daten deiner Kunden verschlüsselt. Leg ihn einmal an und bewahr ihn gut auf.
            </p>
            <NeuerSchluessel worker={d.worker} />
          </>
        )}
        {d.grund === 'umstellung' && <p>Bitte Claude Code im Ordner der App um Hilfe. Lösch bis dahin nichts.</p>}
        <Button size="lg" onClick={laden}>
          Noch einmal prüfen
        </Button>
      </Card>
      {alt && (
        <Card data-slot="gefahr" className="grid gap-5 border-destructive">
          <CardTitle className="flex items-center gap-2 text-xl text-destructive">
            <TriangleAlert className="size-5 shrink-0" />
            Danger Zone
          </CardTitle>
          <Hilfe zu="betrieb/sicherheit#danger-zone-schlüssel-verloren">
            Was bleibt, was weg ist und was zurückkommen kann
          </Hilfe>
          {!verloren ? (
            <>
              <p>
                Nur wenn du den Schlüssel wirklich nicht mehr findest: Ohne ihn kann niemand die bisherigen Kundendaten
                lesen. Du kannst aber mit einem neuen Schlüssel weiterarbeiten.
              </p>
              <Button variant="outline" className="justify-self-start text-destructive" onClick={() => setV(true)}>
                Der Schlüssel ist verloren
              </Button>
            </>
          ) : d.grund === 'falsch' ? (
            <>
              <p>
                Bei Cloudflare liegt ein Schlüssel, der nicht zu den alten Daten passt. Hast du ihn neu angelegt und
                gesichert, geht es hier weiter. Wenn nicht, erzeuge zuerst einen neuen.
              </p>
              <Weiter laden={laden} />
              <details className="grid gap-3">
                <summary className="cursor-pointer font-medium">Ich habe noch keinen neuen Schlüssel</summary>
                <div className="pt-3">
                  <NeuerSchluessel worker={d.worker} />
                </div>
              </details>
            </>
          ) : (
            <>
              <p>
                Erzeuge zuerst einen neuen Schlüssel. Danach wählst du hier, was mit den alten Daten passieren soll.
              </p>
              <NeuerSchluessel worker={d.worker} />
            </>
          )}
        </Card>
      )}
    </main>
  );
}
// Einstellungen: beiseitegelegte Daten zurückholen oder löschen
export function AlteDaten() {
  const { beiseite, tu } = useApp(),
    [k, set] = useState(''),
    [wort, setW] = useState(''),
    [r, setR] = useState(null),
    tag = ms => T.dateText(T.wien(ms).d);
  useOffen([k, wort]);
  const ergebnis = r && (
    <Alert variant={r.doppelt.length ? 'warnung' : 'gut'}>
      <AlertDescription>
        <p>
          <b>{r.anzahl === 1 ? 'Ein Eintrag ist' : `${r.anzahl} Einträge sind`} wieder da.</b> Sie sind jetzt mit dem
          neuen Schlüssel verschlüsselt, den alten brauchst du nicht mehr.
        </p>
        {r.doppelt.length > 0 && (
          <>
            <p>Diese überschneiden sich mit neuen Terminen. Verschieb oder sag einen davon ab:</p>
            <ul className="list-disc pl-5">
              {r.doppelt.map((b, i) => (
                <li key={i}>
                  {b.name}, {wann(b)}
                </li>
              ))}
            </ul>
          </>
        )}
      </AlertDescription>
    </Alert>
  );
  if (!beiseite.length) return ergebnis || <p>Es liegen keine alten Daten mehr beiseite.</p>;
  return (
    <div className="grid gap-5">
      {ergebnis}
      <p>
        Diese Daten sind mit einem früheren Schlüssel verschlüsselt. Hast du ihn wiedergefunden, trag ihn hier ein. Die
        App holt die Daten zurück und verschlüsselt sie mit dem heutigen Schlüssel.
      </p>
      <Hilfe zu="betrieb/sicherheit#alte-daten-zurückholen">Was beim Zurückholen passiert</Hilfe>
      <Form
        onSubmit={async () => {
          const x = await tu('alteDaten', { schluessel: k }, { leise: true });
          if (x) {
            setR(x);
            set('');
          }
        }}
      >
        <Feld label="Alter Schlüssel" type="password" autoComplete="off" value={k} onChange={set} />
        <Speichern text="Daten zurückholen" disabled={!k} />
      </Form>
      <div className="grid gap-4 border-t pt-5">
        <p className="text-sm text-muted-foreground">
          Die Suche unter „Kundendaten löschen“ findet hier nichts, weil niemand die Daten lesen kann. Verlangt ein
          Kunde die Löschung, lösch den ganzen Bestand.
        </p>
        <Feld
          label="Zum Löschen LÖSCHEN eintippen"
          autoComplete="off"
          autoCapitalize="characters"
          value={wort}
          onChange={setW}
        />
        {beiseite.map(b => (
          <div key={b.satz} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {b.termine === 1 ? '1 Eintrag' : `${b.termine} Einträge`}, beiseitegelegt am {tag(b.am)}
              <span className="block text-sm text-muted-foreground">
                Verschwindet von selbst spätestens am {tag(b.bis)}
              </span>
            </span>
            <Rueckfrage
              titel="Alte Daten endgültig löschen?"
              text="Auch mit dem alten Schlüssel kommt dann nichts mehr zurück."
              ja="Endgültig löschen"
              onJa={async () => {
                if (await tu('alteDatenWeg', { satz: b.satz, wort }, { ok: 'Die alten Daten sind gelöscht.' }))
                  setW('');
              }}
            >
              <Button variant="destructive" size="sm" disabled={wort.trim().toUpperCase() !== 'LÖSCHEN'}>
                Löschen
              </Button>
            </Rueckfrage>
          </div>
        ))}
      </div>
    </div>
  );
}
