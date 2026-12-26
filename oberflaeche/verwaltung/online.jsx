// Einstellungen zur Online-Buchung: Schalter, späte Adresse, Profile, Wochenlimit und Anfragefrist.
import { Auswahl } from '@/components/ui/select';
import { Schalter } from '@/components/feld';
import { T, now, useApp } from './kern.js';
import { Profile } from './profile.jsx';
import { Teilen } from './teilen.jsx';
import { Link } from './teile.jsx';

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
