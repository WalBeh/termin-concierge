// Externe Verbindungen und Zugang: Anzahlung (Stripe), automatisches WhatsApp (Meta), Turnstile, Kalender-Abo und Passwort.
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Feld, Schalter } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { waehrung } from '@/lib/utils';
import { Schluessel } from './email.jsx';
import { useApp } from './kern.js';
import { Form, Link, Speichern } from './teile.jsx';

export function Anzahlung() {
  const { cfg, has, tu } = useApp(),
    [a, set] = useState(String(cfg.dep.amount)),
    gesichert = useOffen(a);
  return (
    <div className="grid gap-4">
      <p>
        Kunden zahlen beim Buchen online einen Teil an. Dafür brauchst du ein Konto bei{' '}
        <Link href="https://stripe.com/at">stripe.com</Link>.
      </p>
      <Alert>
        <AlertDescription>
          Noch experimentell: Probier Ablauf und Rückerstattung vor dem echten Einsatz unbedingt zuerst mit einem
          Testschlüssel (<code>sk_test_…</code>) aus.
        </AlertDescription>
      </Alert>
      <Schluessel name="stripe" label="Geheimer Stripe-Schlüssel" hint="Beginnt mit sk_ oder rk_" />
      <Form
        onSubmit={async () => {
          if (await tu('cfg', { set: { dep: { on: cfg.dep.on, amount: Number(a) } } }, { ok: 'Gespeichert.' }))
            gesichert();
        }}
      >
        <Feld label={`Höhe in ${waehrung(cfg.land)}`} inputMode="numeric" value={a} onChange={set} />
        <Speichern variant="secondary" />
      </Form>
      <Schalter
        disabled={!has.stripe}
        checked={cfg.dep.on}
        onCheckedChange={v =>
          tu(
            'cfg',
            { set: { dep: { on: v, amount: cfg.dep.amount } } },
            { ok: v ? 'Kunden zahlen jetzt beim Buchen an.' : 'Anzahlung ist aus.' },
          )
        }
      >
        Anzahlung verlangen
      </Schalter>
    </div>
  );
}

export function AutoWhatsApp() {
  const { cfg, has, on, tu } = useApp(),
    [w, set] = useState(cfg.wa),
    gesichert = useOffen([w.phoneId, w.wabaId]);
  return (
    <div className="grid gap-4">
      <p>
        Nur nötig, wenn Nachrichten ohne dein Zutun rausgehen sollen. Dafür brauchst du eine eigene Nummer und ein
        Firmenkonto bei Meta, einzelne Nachrichten können etwas kosten. Der WhatsApp-Knopf in deiner Liste funktioniert
        auch ohne.
      </p>
      <Alert>
        <AlertDescription>
          Noch experimentell: Die Anbindung an Meta ist vorbereitet, sollte vor dem Alltagseinsatz aber erst mit einer
          Testnummer geprüft werden.
        </AlertDescription>
      </Alert>
      <Schluessel name="wa" label="Zugriffsschlüssel von Meta" />
      <Form
        onSubmit={async () => {
          if (await tu('cfg', { set: { wa: { phoneId: w.phoneId, wabaId: w.wabaId } } }, { ok: 'Gespeichert.' }))
            gesichert();
        }}
      >
        <Feld
          label="Phone Number ID"
          inputMode="numeric"
          value={w.phoneId}
          onChange={phoneId => set({ ...w, phoneId })}
        />
        <Feld
          label="WhatsApp Business Account ID"
          inputMode="numeric"
          value={w.wabaId}
          onChange={wabaId => set({ ...w, wabaId })}
        />
        <Speichern variant="secondary" />
      </Form>
      {on.waNeu && (
        <Alert variant="warnung">
          <AlertDescription>
            Es gibt neue Nachrichten, zum Beispiel für Absagen mit Folgetermin. Reich sie bei Meta ein, bis dahin
            schreibst du diese über deine Liste. Alles andere läuft weiter.
          </AlertDescription>
        </Alert>
      )}
      {cfg.wa.on && !on.wa && (
        <Alert variant="warnung">
          <AlertDescription>
            Ein Text, eine Sprache oder der Name deines Betriebs hat sich geändert. Meta muss die neuen Vorlagen erst
            freigeben. Reich sie noch einmal ein, bis dahin schreibst du über deine Liste.
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={!has.wa}
          onClick={() =>
            tu('waTemplates', {}, { ok: 'Vorlagen eingereicht. Meta prüft sie, das kann einen Tag dauern.' })
          }
        >
          Nachrichten einreichen
        </Button>
        <Button
          variant="outline"
          disabled={!has.wa}
          onClick={() => tu('waCheck', {}, { fn: r => `${r.ok} von ${r.all} Vorlagen sind freigegeben.` })}
        >
          Freigabe prüfen
        </Button>
      </div>
      <Schalter
        disabled={!has.wa}
        checked={cfg.wa.on}
        onCheckedChange={v =>
          tu(
            'cfg',
            { set: { wa: { on: v } } },
            { ok: v ? 'WhatsApp geht jetzt automatisch raus.' : 'Automatisches WhatsApp ist aus.' },
          )
        }
      >
        Automatisch schicken
      </Schalter>
    </div>
  );
}

export function Schutz() {
  const { cfg, tu } = useApp(),
    [s, set] = useState(cfg.bot.site),
    gesichert = useOffen(s);
  return (
    <div className="grid gap-4">
      <p>
        Massenbuchungen sind schon begrenzt: höchstens zwei offene Termine je Nummer und wenige offene Anfragen
        gleichzeitig. Falls trotzdem Roboter kommen, hilft Cloudflare Turnstile, kostenlos in deinem Cloudflare-Konto.
      </p>
      <Form
        onSubmit={async () => {
          if (await tu('cfg', { set: { bot: { site: s } } }, { ok: 'Gespeichert.' })) gesichert();
        }}
      >
        <Feld label="Websiteschlüssel" value={s} onChange={set} />
        <Speichern variant="secondary" />
      </Form>
      <Schluessel name="bot" label="Geheimer Turnstile-Schlüssel" />
    </div>
  );
}

export function KalenderAbo() {
  const { abo, tu, cfg } = useApp();
  return (
    <div className="grid gap-4">
      <p>
        Deine Termine erscheinen auch im Apple-Kalender auf iPhone, iPad und Mac. Änderungen machst du weiter hier. Der
        Apple-Kalender lädt sie nur ab und zu neu.
      </p>
      <Button asChild className="justify-self-start">
        <a href={abo.replace(/^https?:/, 'webcal:')}>
          <CalendarDays />
          In iCloud abonnieren
        </a>
      </Button>
      <Schalter
        checked={cfg.aboNeutral}
        onCheckedChange={v =>
          tu(
            'cfg',
            { set: { aboNeutral: v } },
            { ok: v ? 'Im Kalender steht nur noch „Termin“.' : 'Im Kalender stehen wieder alle Angaben.' },
          )
        }
        hint="Dort steht dann nur „Termin“ und die Zeit, ohne Namen, Angebot, Nummer und Adresse."
      >
        Neutrale Einträge
      </Schalter>
      <p className="text-sm text-muted-foreground">
        Der Link ist geheim: Wer ihn kennt, sieht deine Termine.{' '}
        <Button
          variant="link"
          className="text-sm"
          onClick={() => tu('aboNeu', {}, { ok: 'Neuer Link. Der alte gilt nicht mehr.' })}
        >
          Neuen Link erzeugen
        </Button>
      </p>
    </div>
  );
}

export function Passwort() {
  const { tu } = useApp(),
    [a, setA] = useState(''),
    [b, setB] = useState('');
  useOffen([a, b]);
  return (
    <Form
      onSubmit={async () => {
        if (
          await tu('password', { old: a, password: b }, { ok: 'Neues Passwort gilt. Andere Geräte sind abgemeldet.' })
        ) {
          setA('');
          setB('');
        }
      }}
    >
      <Feld label="Bisheriges Passwort" type="password" autoComplete="current-password" value={a} onChange={setA} />
      <Feld
        label="Neues Passwort"
        hint="Mindestens 10 Zeichen"
        type="password"
        autoComplete="new-password"
        value={b}
        onChange={setB}
      />
      <Speichern />
    </Form>
  );
}
