// E-Mail-Versand über Resend, Zustellmeldungen und gemeinsames Eingabefeld für geheime Schlüssel.
import { Check } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Feld, Schalter } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { POST, grund, useApp } from './kern.js';
import { Form, Link, Speichern } from './teile.jsx';

export function Schluessel({ name, label, hint, onOk }) {
  // Schlüssel gehen verschlüsselt auf den Server und werden nie wieder angezeigt
  const { has, tu } = useApp(),
    [v, set] = useState(''),
    [neu, setNeu] = useState(false);
  useOffen(v);
  if (has[name] && !neu)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Check className="size-5 text-gut" />
          {label} ist gespeichert
        </span>
        <span>
          <Button variant="ghost" size="sm" onClick={() => setNeu(true)}>
            Ändern
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => tu('secret', { name, value: '' }, { ok: 'Entfernt.' })}
          >
            Entfernen
          </Button>
        </span>
      </div>
    );
  return (
    <Form
      onSubmit={async () => {
        if (await tu('secret', { name, value: v }, { ok: 'Sicher gespeichert.' })) {
          set('');
          setNeu(false);
          onOk?.();
        }
      }}
    >
      <Feld label={label} hint={hint} type="password" autoComplete="off" value={v} onChange={set} />
      <Speichern text="Schlüssel speichern" variant="secondary" disabled={!v} />
    </Form>
  );
}

export function EMail() {
  const { cfg, has, on, tu } = useApp(),
    [from, set] = useState(cfg.mail.from.match(/<(.+)>/)?.[1] || cfg.mail.from),
    gesichert = useOffen(from);
  return (
    <div className="grid gap-5">
      {has.resend && cfg.mail.from && (
        <Schalter
          checked={!cfg.mail.aus}
          onCheckedChange={v =>
            tu(
              'cfg',
              { set: { mail: { aus: !v } } },
              { ok: v ? 'E-Mails an Kunden sind an.' : 'E-Mails an Kunden sind aus.' },
            )
          }
        >
          E-Mails an Kunden schicken
        </Schalter>
      )}
      {cfg.mail.aus ? (
        <Alert>
          <AlertDescription>
            E-Mails sind aus. Kunden buchen nur noch mit WhatsApp, und Nachrichten schickst du selbst. Sie stehen unter
            „Zu erledigen“. Schlüssel und Absender bleiben gespeichert.
          </AlertDescription>
        </Alert>
      ) : (
        on.mail && (
          <Alert variant="gut">
            <Check />
            <AlertDescription>
              E-Mails sind eingeschaltet. Bestätigung und Erinnerung gehen automatisch raus.
            </AlertDescription>
          </Alert>
        )
      )}
      <ol className="grid list-decimal gap-1 pl-5">
        <li>
          Bei <Link href="https://resend.com">resend.com</Link> kostenlos anmelden.
        </li>
        <li>
          Dort unter „Domains“ deine eigene Domain eintragen und bestätigen. Ohne eigene Domain kommen Mails nur bei dir
          selbst an.
        </li>
        <li>
          Unter „API Keys“ einen Schlüssel erstellen und hier einfügen. Mit „Full access“ richtet die App auch die
          Zustellung selbst ein, mit „Sending access“ machst du das unten von Hand.
        </li>
      </ol>
      <Schluessel name="resend" label="Resend-Schlüssel" hint="Beginnt mit re_" />
      <Form
        onSubmit={async () => {
          if (await tu('cfg', { set: { mail: { from } } }, { ok: 'Gespeichert. Schick dir jetzt eine Testmail.' }))
            gesichert();
        }}
      >
        <Feld label="Absender" hint="Zum Beispiel termine@deine-domain.at" type="email" value={from} onChange={set} />
        <Speichern variant="secondary" disabled={!from} />
      </Form>
      <Button
        disabled={!has.resend || !cfg.mail.from}
        onClick={async () => {
          await tu(
            'mailTest',
            {},
            {
              fn: r =>
                r.eigene
                  ? `Testmail ist unterwegs an ${cfg.salon.email}.`
                  : 'Testmail ist raus. Für Mails an Kunden brauchst du noch einen Absender mit eigener Domain.',
            },
          );
        }}
      >
        Testmail an mich schicken
      </Button>
      {has.resend && <Zustellung />}
    </div>
  );
}

// Kam die E-Mail an? Dafür muss Resend die Adresse der App kennen. Darf der Schlüssel das eintragen, geht es mit einem Tipp, sonst von Hand.
function Zustellung() {
  const { cfg, has, probe, tu } = useApp(),
    [nein, setNein] = useState(null),
    [hand, setHand] = useState(false),
    url = cfg.base + '/api/resend';
  const weg = async () => {
    await tu(
      'secret',
      { name: 'resendHook', value: '' },
      {
        fn: r =>
          r.weg
            ? 'Die Zustellung wird nicht mehr gemeldet.'
            : 'Hier ist es aus. Lösch den Eintrag bitte auch bei Resend unter „Webhooks“.',
      },
    );
  };
  return (
    <section className="grid gap-3 border-t pt-5" aria-labelledby="h-zu">
      <h3 id="h-zu" className="text-lg font-bold">
        Kam die E-Mail an?
      </h3>
      {has.resendHook ? (
        <>
          <p className="flex items-center gap-2">
            <Check className="size-5 shrink-0 text-gut" />
            Resend meldet der App, ob E-Mails zugestellt sind.
          </p>
          {probe && (
            <p data-slot="probe" className={probe.st === 'nicht' ? 'text-warnung' : 'text-muted-foreground'}>
              Letzte Testmail:{' '}
              {probe.st === 'raus'
                ? 'noch keine Meldung. Das dauert meist nur ein paar Sekunden.'
                : `${POST[probe.st]}. ${grund(probe)}`}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Du siehst es im Termin. Kommt eine E-Mail nicht an, steht der Kunde unter „Zu erledigen“. Zugestellt heißt,
            der Mailserver des Kunden hat sie angenommen. Ob sie gelesen wurde oder im Spam liegt, weiß die App nicht.
          </p>
          <Button variant="ghost" size="sm" className="justify-self-start text-destructive" onClick={weg}>
            Nicht mehr melden
          </Button>
        </>
      ) : (
        <>
          <p>
            Resend kann der App melden, ob eine E-Mail zugestellt wurde. Die App trägt dafür bei Resend unter „Webhooks“
            ihre Adresse ein.
          </p>
          <Button
            variant="secondary"
            className="justify-self-start"
            onClick={async () => {
              const r = await tu(
                'mailMelden',
                {},
                { fn: r => (r.melden.grund ? '' : 'Eingerichtet. Schick dir eine Testmail zum Ausprobieren.') },
              );
              if (r) {
                setNein(r.melden.grund ? r.melden : null);
                setHand(r.melden.grund === 'recht');
              }
            }}
          >
            Zustellung einrichten
          </Button>
          {nein && (
            <Alert variant="warnung">
              <AlertDescription>
                {nein.grund === 'recht' ? (
                  'Dein Schlüssel darf nur E-Mails verschicken. Das ist sicherer, also lass ihn so und trag die Adresse einmal selbst ein.'
                ) : nein.grund === 'voll' ? (
                  <>
                    Resend nimmt keinen weiteren Eintrag an: „{nein.text}“ Im kostenlosen Tarif ist nur einer möglich,
                    und bei dir gibt es schon einen. Die App lässt ihn, wie er ist.
                  </>
                ) : (
                  <>
                    Das hat nicht geklappt: „{nein.text}“ Versuch es später noch einmal oder trag die Adresse selbst
                    ein.
                  </>
                )}
              </AlertDescription>
            </Alert>
          )}
          {hand ? (
            <div className="grid gap-4">
              <ol className="grid list-decimal gap-1 pl-5">
                <li>
                  Bei Resend <Link href="https://resend.com/webhooks">„Webhooks“</Link> öffnen und auf „Add Webhook“
                  tippen.
                </li>
                <li>
                  Diese Adresse eintragen: <code className="rounded bg-muted px-1 break-all select-all">{url}</code>
                </li>
                <li>
                  Diese Ereignisse wählen: <code className="break-words">email.delivered</code>,{' '}
                  <code>email.delivery_delayed</code>, <code>email.bounced</code>, <code>email.failed</code>,{' '}
                  <code>email.suppressed</code>.
                </li>
                <li>Den Schlüssel „Signing Secret“ kopieren und hier einfügen.</li>
              </ol>
              <Schluessel name="resendHook" label="Schlüssel für die Meldungen" hint="Beginnt mit whsec_" />
            </div>
          ) : (
            <Button variant="link" className="justify-self-start px-0" onClick={() => setHand(true)}>
              Selbst eintragen
            </Button>
          )}
        </>
      )}
    </section>
  );
}
