// Einstellungen: eine Liste, jeder Punkt öffnet eine eigene Seite. Die Einrichtung benutzt dieselben Formulare.
import {
  Archive,
  DatabaseBackup,
  ArrowLeft,
  Ban,
  Bot,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  Clock,
  ConciergeBell,
  CreditCard,
  Gauge,
  Globe,
  KeyRound,
  Languages,
  ListChecks,
  LogOut,
  Mail,
  MessageCircle,
  MessageCircleQuestion,
  Package,
  Paintbrush,
  Palmtree,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Auswahl } from '@/components/ui/select';
import { Feld, Haken, Schalter } from '@/components/feld';
import { Zeitraum } from '@/components/zeitraum';
import { useOffen } from '@/lib/offen';
import { cn, waehrung } from '@/lib/utils';
import { Fragen, Leistungen, Planung, Produkte } from './angebot.jsx';
import { Aussehen, Betrieb, Sprachen } from './auftritt.jsx';
import { Concierge } from './concierge.jsx';
import { POST, T, fehlend, grund, now, useApp, wann } from './kern.js';
import { Teilen } from './teilen.jsx';
import { KundeLoeschenSeite } from './loeschen.jsx';
import { Profile } from './profile.jsx';
import { Sperrliste } from './sperre.jsx';
import { Sicherung } from './sicherung.jsx';
import { AlteDaten } from './schluessel.jsx';
import { Form, Link, Speichern } from './teile.jsx';
import { IM_KALENDER } from '#/zustand.js';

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
function Schluessel({ name, label, hint, onOk }) {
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
export function Online() {
  const { cfg, tu, rows } = useApp(),
    n = T.onlineCount(rows, now().d);
  return (
    <div className="grid gap-5">
      <div className="grid gap-4">
        <Schalter
          checked={cfg.web}
          onCheckedChange={v =>
            tu('cfg', { set: { web: v } }, { ok: v ? 'Kunden können jetzt online buchen.' : 'Online-Buchung ist aus.' })
          }
        >
          Kunden können online buchen
        </Schalter>
        <p className="text-sm text-muted-foreground">
          Deine Seite: <Link href="/">{cfg.base.replace(/^https?:\/\//, '')}</Link>. Was du selbst einträgst, ist nie
          begrenzt.
        </p>
      </div>
      <Schalter
        checked={cfg.adrSpaet}
        onCheckedChange={v =>
          tu(
            'cfg',
            { set: { adrSpaet: v } },
            {
              ok: v
                ? 'Kunden sehen die Adresse erst, wenn der Termin steht.'
                : 'Die Adresse steht wieder offen auf der Seite.',
            },
          )
        }
        hint="Bei Anfragen also erst nach deiner Zusage. Im Impressum steht, was du bei „Dein Betrieb“ einträgst. Einen anderen Treffpunkt trägst du beim Angebot ein."
      >
        Adresse erst zeigen, wenn der Termin steht
      </Schalter>
      <Profile />
      <div className="grid gap-2 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">Online gebucht pro Woche</span>
          <Auswahl
            aria-label="Pro Woche"
            value={cfg.prof.max}
            onChange={max => tu('cfg', { set: { prof: { max } } }, { leise: true })}
            list={[...new Set([0, 3, 5, 8, 10, 15, 20, cfg.prof.max])]
              .sort((a, b) => a - b)
              .map(x => [x, x ? 'höchstens ' + x : 'unbegrenzt'])}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Gilt zusätzlich zu den Profilen und zählt nur online gebuchte Termine. In dieser Woche{' '}
          {n === 1 ? 'ist es 1' : `sind es ${n}`}.
        </p>
      </div>
      <div className="grid gap-2 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">Anfragen beantworten innerhalb von</span>
          <Auswahl
            aria-label="Anfragen beantworten innerhalb von"
            value={cfg.anfrageFrist}
            onChange={anfrageFrist => tu('cfg', { set: { anfrageFrist } }, { leise: true })}
            list={[
              [12, '12 Stunden'],
              [24, '24 Stunden'],
              [48, '2 Tagen'],
              [72, '3 Tagen'],
              [168, 'einer Woche'],
            ]}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Antwortest du nicht rechtzeitig, wird die Zeit wieder frei, und der Kunde liest das auf seiner Seite. An
          geschlossenen Tagen läuft nichts ab. Gilt für neue Anfragen.
        </p>
      </div>
      <div className="border-t pt-5">
        <Teilen />
      </div>
    </div>
  );
}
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
function Anzahlung() {
  const { cfg, has, tu } = useApp(),
    [a, set] = useState(String(cfg.dep.amount)),
    gesichert = useOffen(a);
  return (
    <div className="grid gap-4">
      <p>
        Kunden zahlen beim Buchen online einen Teil an. Dafür brauchst du ein Konto bei{' '}
        <Link href="https://stripe.com/at">stripe.com</Link>. Probier es zuerst mit einem Testschlüssel (sk_test_) aus.
      </p>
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
function AutoWhatsApp() {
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
function Schutz() {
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
function KalenderAbo() {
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
function Passwort() {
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
const anaus = x => (x ? ['an', 'gut'] : ['aus']);
// Gleiche Zeiten zusammenfassen: „Mo bis Fr, 9–17 Uhr“
function zeitenKurz(open) {
  const tage = [1, 2, 3, 4, 5, 6, 0].filter(i => open[i]);
  if (!tage.length) return 'Kein Tag geöffnet';
  const n = i => T.DAYS[i].slice(0, 2),
    folge = tage.length > 2 && tage.every((d, i) => !i || (d || 7) - (tage[i - 1] || 7) === 1),
    gleich = tage.every(d => String(open[d].slice(0, 2)) === String(open[tage[0]].slice(0, 2)));
  return (
    (folge ? `${n(tage[0])} bis ${n(tage.at(-1))}` : tage.map(n).join(', ')) +
    (gleich ? `, ${T.hm(open[tage[0]][0])} bis ${T.hm(open[tage[0]][1])}` : ', verschieden')
  );
}
const urlaubKurz = cfg => {
  const a = cfg.away.filter(a => a.to >= now().d).sort((x, y) => x.from.localeCompare(y.from))[0];
  return a
    ? `${a.note}, ${a.from === a.to ? T.dateText(a.from) : `${T.dateText(a.from)} bis ${T.dateText(a.to)}`}`
    : 'Nichts eingetragen';
};
const seiten = ({ cfg, on, beiseite, gesichert }, auf) => [
  [
    'Termine und Zeiten',
    [
      ['online', Globe, 'Online-Buchung', `Profil „${T.profil({ ...cfg, tage: {} }).name}“`, Online, anaus(cfg.web)],
      ['zeiten', Clock, 'Öffnungszeiten', zeitenKurz(cfg.open), Zeiten],
      ['urlaub', Palmtree, 'Urlaub und freie Tage', urlaubKurz(cfg), Urlaub],
      [
        'planung',
        Gauge,
        'Zeitplanung',
        `${cfg.slot} Min. je Termin, Sicherheit ${cfg.sicher > 0 ? '+' : ''}${cfg.sicher} %`,
        Planung,
      ],
    ],
  ],
  [
    'Angebot und Buchung',
    [
      [
        'leistungen',
        ListChecks,
        'Angebote und Preise',
        cfg.services.length + (cfg.services.length === 1 ? ' Angebot' : ' Angebote'),
        Leistungen,
      ],
      [
        'fragen',
        MessageCircleQuestion,
        'Fragen beim Buchen',
        cfg.felder.length ? `${cfg.felder.length} eigene` : 'Nur Name und Nummer',
        Fragen,
      ],
      [
        'produkte',
        Package,
        'Artikel zum Mitnehmen',
        'Kunden wählen sie beim Buchen dazu',
        Produkte,
        anaus(cfg.produkte.an),
      ],
      ['dep', CreditCard, 'Anzahlung', 'Beim Buchen über Stripe', Anzahlung, anaus(on.dep)],
    ],
  ],
  [
    'Dein Auftritt',
    [
      ['betrieb', Store, 'Dein Betrieb', 'Name, Adresse, Impressum', BetriebSeite],
      ['aussehen', Paintbrush, 'Aussehen', 'Design, Farbe, Logo', Aussehen],
      [
        'sprachen',
        Languages,
        'Sprachen',
        cfg.sprachen.an.length === 1 ? 'Eine Sprache' : `${cfg.sprachen.an.length} Sprachen`,
        Sprachen,
      ],
    ],
  ],
  [
    'Nachrichten und Kalender',
    [
      ['mail', Mail, 'E-Mail an Kunden', 'Bestätigung und Erinnerung', EMail, anaus(on.mail)],
      ['wa', MessageCircle, 'WhatsApp automatisch', 'Über ein Firmenkonto bei Meta', AutoWhatsApp, anaus(on.wa)],
      [
        'concierge',
        ConciergeBell,
        'Concierge informieren',
        'Nachricht zu Beginn und am Ende',
        Concierge,
        anaus(cfg.concierge.an),
      ],
      ['kalender', CalendarDays, 'Apple-Kalender', 'Termine auf iPhone und Mac', KalenderAbo],
    ],
  ],
  [
    'Kundendaten und Sicherheit',
    [
      [
        'sperre',
        Ban,
        'Gesperrte Kunden',
        cfg.sperrliste.length ? `${cfg.sperrliste.length} gesperrt` : 'Niemand gesperrt',
        Sperrliste,
      ],
      ['loeschen', Trash2, 'Kundendaten löschen', 'Wenn ein Kunde es verlangt', KundeLoeschenSeite],
      [
        'sicherung',
        DatabaseBackup,
        'Sicherung',
        gesichert ? `Zuletzt am ${T.dateText(T.wien(gesichert).d)}` : 'Noch keine',
        Sicherung,
      ],
      ...(beiseite.length || auf === 'alte'
        ? [['alte', Archive, 'Alte Kundendaten', 'Alten Schlüssel eintragen', AlteDaten, ['beiseitegelegt']]]
        : []),
      ['bot', Bot, 'Schutz vor Robotern', 'Gegen Massenbuchungen', Schutz],
      ['pw', KeyRound, 'Passwort ändern', 'Für die Verwaltung', Passwort],
    ],
  ],
];
const BetriebSeite = () => (
  <div className="grid gap-5">
    <Betrieb />
    <p className="text-sm text-muted-foreground">
      Daraus entstehen <Link href="/impressum">Impressum</Link> und <Link href="/datenschutz">Datenschutz</Link>. Beides
      sind Entwürfe, lass sie vor dem Start prüfen, zum Beispiel bei deiner Kammer.
    </p>
  </div>
);
// Wo die Liste am Handy stand, bevor von dort eine Seite aufging
let listeY = 0,
  vonListe = false;
export function Einstellungen({ onAb, auf, gehe }) {
  const app = useApp(),
    breit = matchMedia('(min-width: 1024px)').matches,
    alle = seiten(app, auf),
    /* „alte“ bleibt nach dem Zurückholen offen, dort steht das Ergebnis */ flach = alle.flatMap(g => g[1]),
    fehlt = fehlend(app),
    s = flach.find(x => x[0] === auf) || (breit ? flach[0] : null),
    leiste = useRef(null);
  useLayoutEffect(() => {
    scrollTo(0, s ? 0 : listeY);
    if (!s) {
      listeY = 0;
      vonListe = false;
    }
    leiste.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [s?.[0]]);
  useEffect(
    () => () => {
      listeY = 0;
      vonListe = false;
    },
    [],
  );
  const oeffne = k => {
      if (!s) {
        listeY = scrollY;
        vonListe = true;
      }
      gehe(k);
    },
    zurueck = () => (vonListe ? history.back() : gehe(null)),
    gruppe = s && alle.find(g => g[1].includes(s))[0];
  const hinweis = fehlt.length > 0 && (
    <section data-slot="fehlt" className="grid gap-1 rounded-xl bg-warnung-flaeche p-4 text-warnung">
      <h2 className="flex items-center gap-2 font-semibold">
        <CircleAlert className="size-5 shrink-0" />
        Das fehlt noch
      </h2>
      {fehlt.map(([k, text]) => (
        <button
          key={text}
          type="button"
          className="flex min-h-11 items-center justify-between gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={() => oeffne(k)}
        >
          <span>{text}</span>
          <span className="shrink-0 font-medium underline underline-offset-4">Ergänzen</span>
        </button>
      ))}
    </section>
  );
  const fuss = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <Button
        variant="outline"
        onClick={async () => {
          await app.tu('logout', {}, { leise: true, ohne: true });
          onAb();
        }}
      >
        <LogOut />
        Abmelden
      </Button>
      <p data-slot="version" className="text-sm text-muted-foreground">
        Version {app.version} · <Link href="/docs/changelog/">Was ist neu?</Link>
      </p>
    </div>
  );
  const seite =
    s &&
    (() => {
      const [k, I, titel, , Seite] = s;
      return (
        <div className="grid min-w-0 gap-4">
          {!breit && (
            <Button variant="ghost" className="-ml-3 justify-self-start" onClick={zurueck}>
              <ArrowLeft />
              Alle Einstellungen
            </Button>
          )}
          <div className="grid gap-1">
            <p className="text-sm text-muted-foreground">{gruppe}</p>
            <h1 className="flex items-center gap-3 text-2xl font-bold">
              <I className="size-7 text-primary" />
              {titel}
            </h1>
          </div>
          <Card key={k}>
            <Seite />
          </Card>
        </div>
      );
    })();
  if (breit)
    return (
      <div className="mx-auto grid w-full max-w-5xl items-start gap-10 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        <aside ref={leiste} className="sticky top-14 -ml-3 grid max-h-[calc(100dvh-4rem)] gap-4 overflow-y-auto pb-4">
          <nav aria-label="Einstellungen" className="grid gap-4">
            {alle.map(([g, l]) => (
              <section key={g} className="grid gap-0.5">
                <h2 className="px-3 pb-1 text-sm text-muted-foreground">{g}</h2>
                {l.map(x => {
                  const [k, I, titel, , , info] = x,
                    an = x === s;
                  return (
                    <button
                      key={k}
                      type="button"
                      data-seite={k}
                      aria-current={an ? 'page' : undefined}
                      onClick={() => gehe(k)}
                      className={cn(
                        'flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-1.5 text-left outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
                        an && 'bg-primary/10 font-medium text-primary',
                      )}
                    >
                      <I className="size-4.5 shrink-0" />
                      <span className="flex-1">{titel}</span>
                      {fehlt.some(f => f[0] === k) ? (
                        <CircleAlert aria-label="fehlt noch etwas" className="size-4.5 text-warnung" />
                      ) : (
                        info && (
                          <span className={cn('text-sm', info[1] ? 'text-gut' : 'text-muted-foreground')}>
                            {info[0]}
                          </span>
                        )
                      )}
                    </button>
                  );
                })}
              </section>
            ))}
          </nav>
        </aside>
        <div className="grid max-w-2xl min-w-0 gap-6">
          {hinweis}
          {seite}
          <div className="mt-4 border-t pt-5">{fuss}</div>
        </div>
      </div>
    );
  if (s) return <div className="mx-auto w-full max-w-2xl">{seite}</div>;
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6">
      <h1 className="text-2xl font-bold">Einstellungen</h1>
      {hinweis}
      {alle.map(([g, l]) => (
        <section key={g} className="grid gap-2">
          <h2 className="font-medium text-muted-foreground">{g}</h2>
          <ItemGroup>
            {l.map(([k, I, titel, text, , info]) => (
              <Item key={k} asChild>
                <button type="button" data-seite={k} className="hover:bg-accent/60" onClick={() => oeffne(k)}>
                  <ItemMedia>
                    <I />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{titel}</ItemTitle>
                    <ItemDescription>{text}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    {fehlt.some(x => x[0] === k) && <Badge variant="warnung">fehlt noch etwas</Badge>}
                    {info && <Badge variant={info[1] || 'secondary'}>{info[0]}</Badge>}
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </ItemActions>
                </button>
              </Item>
            ))}
          </ItemGroup>
        </section>
      ))}
      {fuss}
    </div>
  );
}
