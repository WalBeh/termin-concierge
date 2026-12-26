// Einstellungen: eine Liste, jeder Punkt öffnet eine eigene Seite. Die Einrichtung benutzt dieselben Formulare.
import {
  Archive,
  ArrowLeft,
  Ban,
  Bot,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Clock,
  ConciergeBell,
  CreditCard,
  DatabaseBackup,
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
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { Leistungen } from './angebot.jsx';
import { Aussehen } from './aussehen.jsx';
import { Betrieb } from './betrieb.jsx';
import { Concierge } from './concierge.jsx';
import { EMail } from './email.jsx';
import { Fragen } from './fragen.jsx';
import { T, fehlend, now, useApp } from './kern.js';
import { KundeLoeschenSeite } from './loeschen.jsx';
import { Online } from './online.jsx';
import { Planung } from './planung.jsx';
import { Produkte } from './produkte.jsx';
import { AlteDaten } from './schluessel.jsx';
import { Sicherung } from './sicherung.jsx';
import { Sperrliste } from './sperre.jsx';
import { Sprachen } from './sprachen.jsx';
import { Link } from './teile.jsx';
import { Urlaub } from './urlaub.jsx';
import { Anzahlung, AutoWhatsApp, KalenderAbo, Passwort, Schutz } from './verbindungen.jsx';
import { Zeiten } from './zeiten.jsx';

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
