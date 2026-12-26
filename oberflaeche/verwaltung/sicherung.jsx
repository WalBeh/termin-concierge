// Sicherung: alle Daten in einer verschlüsselten Datei herunterladen und in eine frische Installation einspielen.
import { Check, Download, Upload } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Feld } from '@/components/feld';
import { api } from '@/lib/server';
import { T, useApp } from './kern.js';
import { Form, Hilfe, Speichern } from './teile.jsx';

const wann = ms => {
  const w = T.wien(ms);
  return `${T.dateText(w.d)}, ${T.hm(w.m)} Uhr`;
};
let ergebnis = null; // Beim Einspielen wechselt die Ansicht, das Ergebnis soll danach noch dastehen

export function Einspielen() {
  const { laden, zuSeite } = useApp(),
    [datei, setD] = useState(null),
    [k, setK] = useState(''),
    [f, setF] = useState({}),
    [l, setL] = useState(false);
  const los = async () => {
    setL(true);
    setF({});
    try {
      let inhalt;
      try {
        inhalt = JSON.parse(await datei.text());
      } catch {
        setF({ datei: 'Das ist keine Sicherung dieser App.' });
        return setL(false);
      }
      ergebnis = await api('/admin/sicherung', { datei: inhalt, schluessel: k.trim() });
      await laden();
      zuSeite('sicherung');
    } catch (e) {
      setF({ [e.daten?.field || 'datei']: e.message });
      setL(false);
    }
  };
  return (
    <Form onSubmit={los}>
      <label data-slot="datei" className="grid gap-1.5">
        <span className="font-medium">Sicherungsdatei</span>
        <input
          type="file"
          accept=".json,application/json"
          className="min-h-12 w-full rounded-md border border-input p-2.5 text-base file:mr-3 file:font-medium"
          aria-invalid={!!f.datei || undefined}
          onChange={e => {
            setD(e.target.files[0] || null);
            setF({});
          }}
        />
        {f.datei && (
          <span role="alert" className="text-sm font-medium text-destructive">
            {f.datei}
          </span>
        )}
      </label>
      <Feld
        label="Schlüssel der alten Installation"
        hint="Der Schlüssel für die Kundendaten aus deinem Passwortmanager. Er bleibt nicht gespeichert."
        type="password"
        autoComplete="off"
        value={k}
        onChange={setK}
        fehler={f.schluessel}
      />
      <Speichern text={l ? 'Wird eingespielt …' : 'Einspielen'} disabled={!datei || l} />
    </Form>
  );
}
export function Sicherung() {
  const { gesichert, leer } = useApp(),
    r = ergebnis;
  return (
    <div className="grid gap-5">
      {r && (
        <Alert variant="gut">
          <Check />
          <AlertDescription>
            <p>
              <b>Die Sicherung vom {wann(r.am)} ist eingespielt.</b>{' '}
              {r.termine === 1 ? 'Ein kommender Termin ist' : `${r.termine} kommende Termine sind`} wieder da.
            </p>
            <ol className="mt-2 grid list-decimal gap-1 pl-5">
              <li>Trag Termine nach, die seit der Sicherung dazugekommen sind.</li>
              <li>Sieh unter „Zu erledigen“ nach, wer noch eine Nachricht braucht.</li>
              <li>
                Trag deine Schlüssel für E-Mail, WhatsApp, Anzahlung und Roboterschutz neu ein, falls du sie nutzt.
              </li>
              <li>
                Schalte die Online-Buchung wieder ein. Sie ist aus, damit niemand eine Zeit bucht, die schon vergeben
                war.
              </li>
            </ol>
          </AlertDescription>
        </Alert>
      )}
      <p>
        Geht die App bei Cloudflare verloren, bringt dich nur eine eigene Sicherung zurück. Sie enthält Termine, Kunden
        und Einstellungen.
      </p>
      <div className="grid gap-2">
        <Button asChild className="justify-self-start">
          <a href="/api/admin/sicherung" download>
            <Download />
            Sicherung herunterladen
          </a>
        </Button>
        <p data-slot="gesichert" className="text-sm text-muted-foreground">
          {gesichert ? `Zuletzt heruntergeladen: ${wann(gesichert)}` : 'Noch nie heruntergeladen.'}
        </p>
      </div>
      <ul className="grid list-disc gap-1 pl-5">
        <li>Am besten einmal in der Woche und vor jedem Update.</li>
        <li>
          Die Datei ist verschlüsselt. Öffnen lässt sie sich nur mit deinem Schlüssel für die Kundendaten. Heb beide
          getrennt auf.
        </li>
        <li>
          Lösch die alte Datei, sobald du eine neue hast. Darin stehen sonst Kunden, deren Daten längst gelöscht sind.
        </li>
      </ul>
      <Hilfe zu="betrieb/wiederherstellen#nach-einem-verlust">So kommst du nach einem Verlust zurück</Hilfe>
      {leer && (
        <section className="grid gap-4 border-t pt-5" aria-labelledby="h-ein">
          <h3 id="h-ein" className="flex items-center gap-2 text-lg font-bold">
            <Upload className="size-5" />
            Sicherung einspielen
          </h3>
          <p>
            Hier gibt es noch keine Kundendaten. Du kannst eine Sicherung aus einer früheren Installation einspielen.
          </p>
          <Einspielen />
        </section>
      )}
    </div>
  );
}
