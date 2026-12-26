// Buchungsprofile: Vorlagen, die festlegen, wie viel an einem Tag online geht. Ein Standard gilt immer, Ausnahmen setzt man im Kalender.
import { ChevronRight, DoorOpen, Gauge, Phone, Plus, Settings, Sun, Sunrise, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Feld, Schalter } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { cn } from '@/lib/utils';
import { T, now, tagText, useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const FARBEN = {
  gruen: ['Grün', 'bg-emerald-700 text-white'],
  gelb: ['Gelb', 'bg-amber-400 text-black'],
  blau: ['Blau', 'bg-sky-700 text-white'],
  lila: ['Lila', 'bg-violet-700 text-white'],
  rot: ['Rot', 'bg-rose-700 text-white'],
  grau: ['Grau', 'bg-slate-600 text-white'],
};
// Das Symbol ergibt sich aus den Regeln und stimmt deshalb immer
const symbol = p =>
  p.vm === 0 && p.nm === 0
    ? Phone
    : p.nm === 0
      ? Sunrise
      : p.vm === 0
        ? Sun
        : p.vm == null && p.nm == null
          ? DoorOpen
          : Gauge;
export const Zeichen = ({ p, className }) => {
  const I = symbol(p);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full [&>svg]:size-[60%]',
        FARBEN[p.farbe]?.[1],
        className,
      )}
    >
      <I />
    </span>
  );
};
const wie = n => (n == null ? 'offen' : n === 0 ? 'zu' : `höchstens ${n}`);
const regeln = p =>
  p.vm == null && p.nm == null
    ? 'Den ganzen Tag offen'
    : p.vm === 0 && p.nm === 0
      ? 'Online geht nichts, nur über dich'
      : `Vormittags ${wie(p.vm)}, nachmittags ${wie(p.nm)}`;
const zeitraum = (a, b) => (a === b ? tagText(a) : `${T.dateText(a)} bis ${T.dateText(b)}`);

// Zeile über dem Tag: welches Profil gilt und wie voll es ist. Antippen ändert es für den Tag oder die Woche.
export function TagesProfil({ tag }) {
  const { cfg, rows } = useApp(),
    [auf, setAuf] = useState(false);
  if (tag < now().d || !T.hours(tag)) return null;
  const p = T.profil(cfg, tag),
    extra = T.ausnahme(cfg, tag),
    max = cfg.prof.max,
    w = max ? T.onlineCount(rows, tag) : 0;
  const stand = [p.vm, p.nm]
    .map((n, i) => n > 0 && `${i ? 'nachmittags' : 'vormittags'} ${T.zahlHaelfte(rows, tag, i)} von ${n} vergeben`)
    .filter(Boolean)
    .join(', ');
  return (
    <>
      <button
        type="button"
        data-slot="profil"
        onClick={() => setAuf(true)}
        className="flex min-h-14 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Zeichen p={p} />
        <span className="grid min-w-0 flex-1 leading-snug">
          <span>
            <span className="text-muted-foreground">Online: </span>
            <b className="font-semibold">{p.name}</b>
            {!extra && <span className="text-muted-foreground"> (Standard)</span>}
          </span>
          <span className="text-sm text-muted-foreground">
            {!cfg.web ? 'Online-Buchung ist aus' : stand ? stand[0].toUpperCase() + stand.slice(1) : regeln(p)}
            {cfg.web && max > 0 && `. Woche: ${w} von ${max} online`}
          </span>
        </span>
        <span className="shrink-0 text-sm font-medium underline underline-offset-4">Ändern</span>
      </button>
      <Sheet open={auf} onOpenChange={setAuf}>
        <SheetContent title="Was geht online?">{auf && <Wahl tag={tag} onZu={() => setAuf(false)} />}</SheetContent>
      </Sheet>
    </>
  );
}
function Wahl({ tag, onZu }) {
  const { cfg, tu, zuSeite } = useApp(),
    [woche, setWoche] = useState(false),
    n = now().d,
    mo = T.weekOf(tag),
    from = woche ? (mo < n ? n : mo) : tag,
    to = woche ? T.add(mo, 6) : tag;
  const gilt = new Set(
      Array.from({ length: T.diff(from, to) + 1 }, (_, i) => T.ausnahme(cfg, T.add(from, i))?.id || cfg.std),
    ),
    std = T.profil({ ...cfg, tage: {} }),
    liste = [std, ...cfg.profile.filter(p => p !== std)];
  const nimm = async p => {
    if (await tu('profil', { from, to, profil: p === std ? null : p.id }, { ok: `${p.name}: ${zeitraum(from, to)}.` }))
      onZu();
  };
  return (
    <>
      {!cfg.web && (
        <Alert variant="warnung">
          <AlertDescription>
            Die Online-Buchung ist gerade aus. Das Profil zählt, sobald du sie einschaltest.
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-1.5">
        <ToggleGroup
          type="single"
          className="w-full"
          aria-label="Wofür"
          value={woche ? 'woche' : 'tag'}
          onValueChange={v => v && setWoche(v === 'woche')}
        >
          <ToggleGroupItem value="tag" className="flex-1">
            Nur dieser Tag
          </ToggleGroupItem>
          <ToggleGroupItem value="woche" className="flex-1">
            Ganze Woche
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="text-center font-medium" aria-live="polite">
          {zeitraum(from, to)}
        </p>
      </div>
      <ItemGroup>
        {liste.map(p => {
          const an = gilt.size === 1 && gilt.has(p.id);
          return (
            <Item key={p.id} asChild className={an ? 'bg-primary/10' : ''}>
              <button
                type="button"
                data-profil={p.id}
                aria-pressed={an}
                className="hover:bg-accent/60"
                onClick={() => nimm(p)}
              >
                <Zeichen p={p} />
                <ItemContent>
                  <ItemTitle>{p.name}</ItemTitle>
                  <ItemDescription>{regeln(p)}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  {an ? <Badge>gilt</Badge> : p === std && <Badge variant="secondary">Standard</Badge>}
                </ItemActions>
              </button>
            </Item>
          );
        })}
      </ItemGroup>
      <p className="text-sm text-muted-foreground">
        Danach gilt von selbst wieder der Standard. Schon gebuchte Termine bleiben, und du selbst kannst immer mehr
        eintragen.
      </p>
      <Button
        variant="ghost"
        className="justify-self-start"
        onClick={() => {
          onZu();
          zuSeite('online');
        }}
      >
        <Settings />
        Profile bearbeiten
      </Button>
    </>
  );
}
// Welche Ausnahmen im Monat vorkommen
export function ProfilLegende() {
  const { cfg } = useApp(),
    n = now().d,
    da = cfg.profile.filter(p => Object.keys(cfg.tage).some(d => d >= n && T.ausnahme(cfg, d) === p));
  if (!da.length) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
      {da.map(p => (
        <span key={p.id} className="flex items-center gap-1.5">
          <Zeichen p={p} className="size-4.5" />
          {p.name}
        </span>
      ))}
    </div>
  );
}

const MENGE = [[-1, 'Offen'], [0, 'Zu'], ...Array.from({ length: 12 }, (_, i) => [i + 1, `Höchstens ${i + 1}`])];
function Blatt({ p, neu, onZu }) {
  const { cfg, tu } = useApp(),
    [x, setX] = useState(p),
    set = y => setX(o => ({ ...o, ...y })),
    ist = !neu && cfg.std === p.id,
    [std, setStd] = useState(ist),
    tage = Object.keys(cfg.tage).filter(d => d >= now().d && T.ausnahme(cfg, d)?.id === p.id).length;
  useOffen([x, std]);
  const sichern = async (s, ok) => {
    if (await tu('cfg', { set: s }, { ok })) onZu();
  };
  const menge = (k, label) => (
    <Feld
      label={label}
      liste={x[k] > 12 ? [...MENGE, [x[k], `Höchstens ${x[k]}`]] : MENGE}
      value={x[k] ?? -1}
      onChange={n => set({ [k]: n < 0 ? null : n })}
    />
  );
  return (
    <Form
      onSubmit={() =>
        sichern(
          {
            profile: neu ? [...cfg.profile, x] : cfg.profile.map(y => (y.id === p.id ? x : y)),
            std: std ? x.id : cfg.std,
          },
          'Gespeichert.',
        )
      }
    >
      <Feld
        label="Name"
        maxLength={40}
        placeholder="z. B. Ruhiger Nachmittag"
        value={x.name}
        onChange={name => set({ name })}
      />
      <div className="grid grid-cols-2 gap-3">
        {menge('vm', 'Vormittag')}
        {menge('nm', 'Nachmittag')}
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        Der Nachmittag beginnt um 12 Uhr. Beim Höchstwert zählen alle Termine, auch die von dir eingetragenen. Ist er
        erreicht, geht online nichts mehr.
      </p>
      <div className="grid gap-1.5">
        <Label asChild>
          <span id="pfarbe">Farbe im Kalender</span>
        </Label>
        <div role="group" aria-labelledby="pfarbe" className="flex flex-wrap gap-2">
          {Object.entries(FARBEN).map(([k, [l]]) => (
            <button
              key={k}
              type="button"
              aria-label={l}
              aria-pressed={x.farbe === k}
              onClick={() => set({ farbe: k })}
              className={cn(
                'rounded-full p-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                x.farbe === k && 'ring-2 ring-foreground',
              )}
            >
              <Zeichen p={{ ...x, farbe: k }} />
            </button>
          ))}
        </div>
      </div>
      <Schalter
        checked={std}
        disabled={ist}
        onCheckedChange={setStd}
        hint={
          ist
            ? 'Zum Wechseln mach ein anderes Profil zum Standard.'
            : 'Gilt an allen Tagen, für die du nichts anderes wählst.'
        }
      >
        Standardprofil
      </Schalter>
      <div className="flex justify-between gap-2">
        <Speichern text={neu ? 'Hinzufügen' : 'Speichern'} />
        {!neu && !ist && (
          <Rueckfrage
            titel={`„${p.name}“ löschen?`}
            text={
              tage
                ? `Es ist noch für ${tage === 1 ? 'einen Tag' : `${tage} Tage`} gewählt. Dort gilt dann der Standard.`
                : 'Es ist gerade für keinen Tag gewählt.'
            }
            ja="Löschen"
            onJa={() => sichern({ profile: cfg.profile.filter(y => y.id !== p.id) }, 'Gelöscht.')}
          >
            <Button variant="ghost" className="text-destructive">
              <Trash2 />
              Löschen
            </Button>
          </Rueckfrage>
        )}
      </div>
    </Form>
  );
}
export function Profile() {
  const { cfg, tu } = useApp(),
    [auf, setAuf] = useState(null),
    n = now().d,
    neu = auf === 'neu';
  // Aufeinanderfolgende Tage mit demselben Profil als ein Zeitraum
  const aus = [];
  for (const d of Object.keys(cfg.tage).sort()) {
    const p = T.ausnahme(cfg, d),
      z = aus.at(-1);
    if (d < n || !p) continue;
    if (z?.p === p && T.add(z.to, 1) === d) z.to = d;
    else aus.push({ p, from: d, to: d });
  }
  return (
    <div className="grid gap-5 border-t pt-5">
      <div className="grid gap-3">
        <div className="grid gap-1">
          <h2 className="text-lg font-bold">Buchungsprofile</h2>
          <p className="text-muted-foreground">
            Vorlagen dafür, wie viel an einem Tag online geht. Der Standard gilt immer. Für einzelne Tage oder Wochen
            wählst du im Kalender ein anderes Profil.
          </p>
        </div>
        <ItemGroup>
          {cfg.profile.map(p => (
            <Item key={p.id} asChild>
              <button type="button" data-profil={p.id} className="hover:bg-accent/60" onClick={() => setAuf(p)}>
                <Zeichen p={p} />
                <ItemContent>
                  <ItemTitle>{p.name}</ItemTitle>
                  <ItemDescription>{regeln(p)}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  {p.id === cfg.std && <Badge variant="secondary">Standard</Badge>}
                  <ChevronRight className="size-5 text-muted-foreground" />
                </ItemActions>
              </button>
            </Item>
          ))}
        </ItemGroup>
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={cfg.profile.length >= 12}
          onClick={() => setAuf('neu')}
        >
          <Plus />
          Profil dazu
        </Button>
      </div>
      {aus.length > 0 && (
        <div className="grid gap-3">
          <h2 className="text-lg font-bold">Ausnahmen</h2>
          <ItemGroup>
            {aus.map(z => (
              <Item key={z.from}>
                <Zeichen p={z.p} />
                <ItemContent>
                  <ItemTitle>{zeitraum(z.from, z.to)}</ItemTitle>
                  <ItemDescription>{z.p.name}</ItemDescription>
                </ItemContent>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    tu('profil', { from: z.from, to: z.to, profil: null }, { ok: 'Hier gilt wieder der Standard.' })
                  }
                >
                  Aufheben
                </Button>
              </Item>
            ))}
          </ItemGroup>
        </div>
      )}
      <Sheet open={!!auf} onOpenChange={v => !v && setAuf(null)}>
        <SheetContent title={neu ? 'Neues Profil' : 'Profil ändern'}>
          {auf && (
            <Blatt
              key={neu ? 'neu' : auf.id}
              neu={neu}
              p={
                neu
                  ? {
                      id: 'b' + crypto.randomUUID().slice(0, 8),
                      name: '',
                      farbe: Object.keys(FARBEN).find(f => !cfg.profile.some(p => p.farbe === f)) || 'grau',
                      vm: null,
                      nm: 2,
                    }
                  : auf
              }
              onZu={() => setAuf(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
