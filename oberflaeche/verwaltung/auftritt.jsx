// Wie der Betrieb nach außen auftritt: Angaben, Aussehen, Sprachen.
import { ClipboardCopy, Download, FileUp, ImageUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Feld, Schalter } from '@/components/feld';
import { Flagge } from '@/components/piktogramm';
import { DESIGNS, designZu } from '@/designs';
import { fotoUrl, rechneFoto } from '@/lib/bild';
import { farben } from '@/lib/look';
import { api } from '@/lib/server';
import { useOffen } from '@/lib/offen';
import { cn } from '@/lib/utils';
import { S, useApp } from './kern.js';
import { Symbolwahl } from './angebot.jsx';
import { Form, Speichern } from './teile.jsx';

const LAENDER = [
  ['AT', 'Österreich'],
  ['DE', 'Deutschland'],
  ['CH', 'Schweiz'],
];
export function Betrieb({ knopf, danach, kurz }) {
  const { cfg, tu } = useApp(),
    [s, set] = useState(cfg.salon),
    [land, setLand] = useState(cfg.land),
    f = (k, label, x) => (
      <Feld
        key={k}
        label={label}
        value={s[k]}
        onChange={v => set({ ...s, [k]: v })}
        fehler={!kurz && ['owner', 'street', 'city', 'phone', 'email'].includes(k) && !s[k]?.trim() && 'Fehlt noch'}
        {...x}
      />
    );
  const gesichert = useOffen([s, land], !kurz);
  return (
    <Form
      onSubmit={async () => {
        if (await tu('cfg', { set: { salon: s, land } }, { ok: 'Gespeichert.' })) {
          gesichert();
          danach?.();
        }
      }}
    >
      {f('name', 'Name des Betriebs')}
      {!kurz && f('slogan', 'Satz darunter', { zusatz: 'freiwillig', hint: 'Steht oben auf der Seite für Kunden.' })}
      {f('owner', 'Dein voller Name', { autoComplete: 'name', hint: 'Muss im Impressum stehen.' })}
      {f('street', 'Straße und Hausnummer', { autoComplete: 'street-address' })}
      {f('city', 'PLZ und Ort')}
      <Feld
        label="Land"
        liste={LAENDER}
        value={land}
        onChange={setLand}
        hint="Bestimmt Feiertage, Währung und Vorwahl."
      />
      {f('phone', 'Telefonnummer für Kunden', { type: 'tel', autoComplete: 'tel' })}
      {f('whatsapp', 'WhatsApp-Nummer für Kunden', {
        type: 'tel',
        zusatz: 'freiwillig',
        hint: 'Damit können dir Kunden schreiben, die keinen Termin finden. Leer lassen, wenn es die Handynummer oben ist.',
      })}
      {f('email', 'Deine E-Mail-Adresse', {
        type: 'email',
        autoComplete: 'email',
        hint: 'Steht im Impressum. Antworten von Kunden landen hier.',
      })}
      {!kurz && (
        <>
          {f('taetigkeit', 'Tätigkeit', { hint: 'So steht sie im Impressum.' })}
          {f('kammer', 'Kammer oder Verband', { zusatz: 'freiwillig' })}
          {f('uid', 'UID-Nummer', { zusatz: 'freiwillig' })}
        </>
      )}
      <Speichern text={knopf} />
    </Form>
  );
}

const FARBEN = [
  '#2546c7',
  '#334155',
  '#4338ca',
  '#7e22ce',
  '#be185d',
  '#b91c1c',
  '#c2410c',
  '#b45309',
  '#15803d',
  '#0f766e',
  '#0e7490',
  '#1d70b8',
];
// Verkleinert das Logo im Browser, damit es überall schnell lädt
async function lade(datei) {
  const url = URL.createObjectURL(datei),
    i = new Image();
  i.src = url;
  await i.decode();
  const m = Math.min(1, 480 / Math.max(i.naturalWidth || 480, i.naturalHeight || 480)),
    c = document.createElement('canvas');
  c.width = Math.round((i.naturalWidth || 480) * m);
  c.height = Math.round((i.naturalHeight || 480) * m);
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL('image/png');
}
// Kleine Vorschau eines Designs mit den eigenen Angeboten, Farben und Bildern. Die Farben stehen am Element selbst, der Rest der Verwaltung bleibt, wie er ist.
function Muster({ design: d, look, cfg }) {
  const l = { ...look, design: d.id },
    dienste = cfg.services.slice(0, 2),
    titel = l.titel > 0 && (
      <img
        src={fotoUrl(l, 'titel')}
        alt=""
        className="size-full object-cover"
        style={{ objectPosition: `50% ${l.titelPos}%` }}
      />
    );
  return (
    <span
      data-slot="muster"
      data-design={d.id}
      style={farben(l)}
      aria-hidden="true"
      className={cn(
        'grid h-44 content-start overflow-hidden rounded-md border bg-background font-sans text-foreground',
        d.immerDunkel && 'dark',
      )}
    >
      {d.auftakt === 'persoenlich' && <span className="block h-11 bg-primary/15">{titel}</span>}
      {d.auftakt === 'kraeftig' && titel && (
        <span className="relative block h-14">
          {titel}
          <span className="absolute inset-0 bg-linear-to-t from-background to-transparent" />
        </span>
      )}
      <span className="grid gap-2 p-3">
        {d.portrait && (
          <span className="-mt-8 size-10 overflow-hidden rounded-full border-2 border-background bg-primary">
            {l.portrait > 0 && <img src={fotoUrl(l, 'portrait')} alt="" className="size-full object-cover" />}
          </span>
        )}
        <span
          className={cn(
            'truncate font-display leading-none font-bold',
            d.id === 'kraeftig' ? 'text-3xl' : 'text-lg',
            d.id === 'persoenlich' && 'font-semibold',
          )}
        >
          {cfg.salon.name}
        </span>
        <span className="grid divide-y overflow-hidden rounded-lg border bg-card text-xs font-normal">
          {dienste.map(s => (
            <span key={s.id} className="truncate px-2 py-1.5">
              {s.name}
            </span>
          ))}
        </span>
        <span className="justify-self-start rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">
          15:30
        </span>
      </span>
    </span>
  );
}
function Foto({ art, titel, hint, look }) {
  const { tu } = useApp(),
    datei = useRef(null),
    da = look[art] > 0,
    [pos, setPos] = useState(look.titelPos);
  useEffect(() => setPos(look.titelPos), [look.titelPos]);
  const nimm = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let daten;
    try {
      daten = await rechneFoto(f, art);
    } catch {
      return toast.error('Dieses Bild lässt sich nicht öffnen. Nimm bitte ein JPG oder PNG.');
    }
    tu('foto', { art, daten }, { ok: `${titel} gespeichert.` });
  };
  return (
    <div className="grid gap-2">
      <span className="font-medium">{titel}</span>
      {da && (
        <img
          src={fotoUrl(look, art)}
          alt=""
          className={art === 'titel' ? 'h-32 w-full rounded-lg object-cover' : 'size-24 rounded-full object-cover'}
          style={art === 'titel' ? { objectPosition: `50% ${pos}%` } : undefined}
        />
      )}
      {da && art === 'titel' && (
        <div className="grid gap-2 py-1">
          <span className="text-sm text-muted-foreground">Ausschnitt verschieben</span>
          <Slider
            aria-label="Ausschnitt verschieben"
            min={0}
            max={100}
            step={1}
            value={[pos]}
            onValueChange={([p]) => setPos(p)}
            onValueCommit={([titelPos]) => tu('cfg', { set: { look: { titelPos } } }, { leise: true })}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => datei.current.click()}>
          <ImageUp />
          {da ? 'Anderes Bild' : 'Bild wählen'}
        </Button>
        {da && (
          <Button variant="ghost" onClick={() => tu('foto', { art }, { ok: `${titel} entfernt.` })}>
            <Trash2 />
            Entfernen
          </Button>
        )}
        <input ref={datei} type="file" accept="image/*" hidden onChange={nimm} />
      </div>
      {!da && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
// Was nur Designs mit eigenem Auftakt zeigen
function Auftakt({ design }) {
  const { cfg, tu } = useApp(),
    [ueber, setUeber] = useState(cfg.salon.ueber || ''),
    neu = ueber.trim() !== (cfg.salon.ueber || ''),
    gesichert = useOffen(ueber);
  return (
    <div data-slot="auftakt-felder" className="grid gap-6 rounded-xl border p-4">
      <Foto
        art="titel"
        titel="Titelbild"
        look={cfg.look}
        hint="Am besten ein Foto im Querformat, zum Beispiel von deinem Betrieb."
      />
      {design.portrait && (
        <Foto
          art="portrait"
          titel="Porträt"
          look={cfg.look}
          hint="Ohne Porträt steht dort dein Logo oder Piktogramm."
        />
      )}
      <div className="grid gap-2">
        <Feld
          label="Über dich"
          zusatz="freiwillig"
          lang
          maxLength={500}
          value={ueber}
          onChange={setUeber}
          hint="Zwei, drei Sätze: Wer bist du, und was ist dir wichtig?"
        />
        {neu && (
          <Button
            className="justify-self-start"
            onClick={async () => {
              if (await tu('cfg', { set: { salon: { ...cfg.salon, ueber } } }, { ok: 'Gespeichert.' })) gesichert();
            }}
          >
            Speichern
          </Button>
        )}
      </div>
    </div>
  );
}
export function Aussehen({ knopf, danach }) {
  const { cfg, tu } = useApp(),
    l = cfg.look,
    design = designZu(l.design),
    datei = useRef(null),
    setze = x => tu('cfg', { set: { look: x } }, { leise: true });
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <span className="font-medium" id="des">
          Design
        </span>
        <RadioGroup
          aria-labelledby="des"
          value={design.id}
          onValueChange={design => setze({ design })}
          className="sm:grid-cols-2"
        >
          {DESIGNS.map(d => (
            <RadioCard key={d.id} value={d.id} punkt={false} className="grid content-start gap-3 p-3">
              <Muster design={d} look={l} cfg={cfg} />
              <span className="grid">
                <b>{d.name}</b>
                <span className="text-sm font-normal text-muted-foreground">„{d.satz}“</span>
              </span>
            </RadioCard>
          ))}
        </RadioGroup>
        <p className="text-sm text-muted-foreground">
          {design.immerDunkel
            ? 'Dieses Design ist immer dunkel.'
            : 'Hell oder dunkel stellt jeder oben rechts für sich selbst ein.'}
          {!design.verwaltung && ' Es gilt nur für deine Kunden, hier in der Verwaltung bleibt alles ruhig.'}{' '}
          <a className="text" href="/" target="_blank" rel="noopener">
            Kundenseite ansehen
          </a>
        </p>
      </div>
      {design.auftakt && <Auftakt design={design} />}
      <div className="grid gap-2">
        <span className="font-medium" id="far">
          Hauptfarbe
        </span>
        <div role="radiogroup" aria-labelledby="far" className="flex flex-wrap gap-2">
          {FARBEN.map(f => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={l.farbe === f}
              aria-label={f}
              onClick={() => setze({ farbe: f })}
              style={{ background: f }}
              className={cn(
                'size-10 rounded-full ring-offset-2 ring-offset-background outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60',
                l.farbe === f && 'ring-2 ring-foreground',
              )}
            />
          ))}
          <label className="flex h-10 items-center gap-2 rounded-full border px-3 focus-within:ring-[3px] focus-within:ring-ring/50">
            <input
              type="color"
              className="size-6 cursor-pointer border-0 bg-transparent p-0"
              value={l.farbe}
              onChange={e => {
                clearTimeout(window.farbzeit);
                const farbe = e.target.value;
                window.farbzeit = setTimeout(() => setze({ farbe }), 350);
              }}
            />
            Eigene
          </label>
        </div>
        <p className="text-sm text-muted-foreground">
          Die App macht zu blasse Farben von selbst kräftiger, damit alles lesbar bleibt.
        </p>
      </div>
      <div className="grid gap-2">
        <span className="font-medium">Logo oder Piktogramm</span>
        <div className="flex flex-wrap items-center gap-3">
          <Symbolwahl wert={l.icon} onChange={icon => setze({ icon })} />
          <Button variant="outline" onClick={() => datei.current.click()}>
            <ImageUp />
            {l.logo ? 'Anderes Logo' : 'Logo hochladen'}
          </Button>
          {l.logo > 0 && (
            <Button variant="ghost" onClick={() => tu('logo', {}, { ok: 'Logo entfernt.' })}>
              <Trash2 />
              Entfernen
            </Button>
          )}
          <input
            ref={datei}
            type="file"
            accept="image/*"
            hidden
            onChange={async e => {
              const f = e.target.files[0];
              e.target.value = '';
              if (!f) return;
              try {
                await tu('logo', { daten: await lade(f) }, { ok: 'Logo gespeichert.' });
              } catch {
                toast.error('Dieses Bild kann ich nicht lesen. Nimm bitte ein PNG oder JPG.');
              }
            }}
          />
        </div>
      </div>
      {danach && (
        <Button size="lg" onClick={danach}>
          {knopf}
        </Button>
      )}
    </div>
  );
}

const laden = async md => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([md.md], { type: 'text/markdown' }));
  a.download = md.meta.code + '.md';
  a.click();
};
async function kopiere(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Kopiert. Füg das jetzt in deine KI ein.');
  } catch {
    toast.error('Kopieren geht hier nicht. Lad die Datei stattdessen herunter.');
  }
}

function NeueSprache({ start = '', onFertig }) {
  const { tu, cfg } = useApp(),
    [ziel, setZiel] = useState(''),
    [md, setMd] = useState(start),
    [p, setP] = useState(null),
    [laeuft, setL] = useState(false),
    datei = useRef(null);
  useOffen([ziel, md]);
  const pruefe = async (text = md) => {
    setMd(text);
    setL(true);
    setP(await tu('sprache', { md: text, probe: true }, { leise: true }));
    setL(false);
  };
  return (
    <div className="grid gap-5">
      {!start && (
        <div className="grid gap-3">
          <b>1. Übersetzen lassen</b>
          <Feld label="Welche Sprache soll dazu?" placeholder="z. B. Italienisch" value={ziel} onChange={setZiel} />
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={!ziel.trim()}
            onClick={async () => {
              const v = await api('/admin/sprache/' + cfg.sprachen.std);
              kopiere(S.auftrag(ziel.trim(), v.md));
            }}
          >
            <ClipboardCopy />
            Auftrag für die KI kopieren
          </Button>
          <p className="text-sm text-muted-foreground">
            Füg den Auftrag in Claude, ChatGPT oder eine andere KI ein. Er enthält alle Texte und die Regeln. Du
            brauchst dafür keinen Schlüssel.
          </p>
        </div>
      )}
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="md" className="font-bold">
            {start ? 'Sprachpaket als Markdown' : '2. Antwort hier einfügen'}
          </Label>
          <Button variant="ghost" size="sm" onClick={() => datei.current.click()}>
            <FileUp />
            Datei
          </Button>
          <input
            ref={datei}
            type="file"
            accept=".md,.txt,text/*"
            hidden
            onChange={async e => {
              const f = e.target.files[0];
              e.target.value = '';
              if (f) pruefe(await f.text());
            }}
          />
        </div>
        <Textarea
          id="md"
          spellCheck={false}
          className="h-52 font-mono text-sm"
          value={md}
          onChange={e => {
            setMd(e.target.value);
            setP(null);
          }}
        />
        {!p && (
          <Button className="justify-self-start" disabled={!md.trim() || laeuft} onClick={() => pruefe()}>
            Prüfen
          </Button>
        )}
      </div>
      {p && (
        <div className="grid gap-3">
          <Alert variant={p.fehlt.length || p.falsch.length ? 'warnung' : 'gut'}>
            <AlertDescription className="grid gap-1.5">
              <span className="flex items-center gap-2 font-semibold">
                <Flagge code={p.flagge} className="size-6" />
                {p.name}: {p.anzahl} Texte passen
              </span>
              {p.fehlt.length > 0 && (
                <span>
                  {p.fehlt.length === 1 ? 'Ein Text fehlt und bleibt' : `${p.fehlt.length} fehlen und bleiben`} vorerst
                  in deiner Standardsprache.
                </span>
              )}
              {p.falsch.length > 0 && (
                <span>
                  {p.falsch.length === 1 ? 'Ein Text wird' : `${p.falsch.length} werden`} nicht übernommen, weil dort
                  Platzhalter wie {'{betrieb}'} fehlen: {p.falsch.slice(0, 4).join(', ')}
                  {p.falsch.length > 4 && ' …'}
                </span>
              )}
              {p.unbekannt.length > 0 && (
                <span>
                  {p.unbekannt.length === 1
                    ? 'Eine unbekannte Zeile wird'
                    : `${p.unbekannt.length} unbekannte Zeilen werden`}{' '}
                  übersprungen.
                </span>
              )}
            </AlertDescription>
          </Alert>
          <Button
            size="lg"
            onClick={async () => {
              const r = await tu('sprache', { md }, { ok: `${p.name} ist gespeichert.` });
              if (r) {
                if (!cfg.sprachen.an.includes(r.code) && !p.da)
                  await tu(
                    'cfg',
                    { set: { sprachen: { std: cfg.sprachen.std, an: [...cfg.sprachen.an, r.code] } } },
                    { ok: `${p.name} ist gespeichert und für Kunden sichtbar.` },
                  );
                onFertig();
              }
            }}
          >
            {p.da ? 'Änderungen übernehmen' : 'Sprache hinzufügen'}
          </Button>
        </div>
      )}
    </div>
  );
}

function Text({ k, vorlage, wert, code, eigen, ki, onNeu }) {
  const { tu } = useApp(),
    [v, setV] = useState(wert || ''),
    id = 'tx-' + k;
  useEffect(() => setV(wert || ''), [wert]);
  const gesichert = useOffen(v);
  return (
    <div className="grid gap-1.5 border-t py-3">
      <Label htmlFor={id} className="font-normal text-muted-foreground">
        {vorlage}
        {ki && <span className="text-xs"> · Mit KI übersetzt</span>}
      </Label>
      <Textarea
        id={id}
        rows={1}
        className="min-h-11 [field-sizing:content]"
        placeholder="Noch nicht übersetzt"
        value={v}
        onChange={e => setV(e.target.value)}
      />
      {(v !== (wert || '') || eigen) && (
        <div className="flex gap-1">
          {v !== (wert || '') && (
            <Button
              size="sm"
              onClick={async () => {
                if (await tu('spracheText', { code, key: k, text: v }, { ok: 'Gespeichert.' })) {
                  gesichert();
                  onNeu();
                }
              }}
            >
              Speichern
            </Button>
          )}
          {eigen && (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (await tu('spracheText', { code, key: k, text: '' }, { ok: 'Zurückgesetzt.' })) onNeu();
              }}
            >
              Zurücksetzen
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
function SpracheBlatt({ code, onZu }) {
  const { cfg, tu, sprachen } = useApp(),
    [p, setP] = useState(null),
    [vor, setVor] = useState(null),
    [q, setQ] = useState(''),
    m = sprachen.find(s => s.code === code),
    std = cfg.sprachen.std;
  const lade = () =>
    Promise.all([api('/admin/sprache/' + code), api('/admin/sprache/' + (code === std ? 'de' : std))]).then(
      ([a, b]) => {
        setP(a);
        setVor(b);
      },
      e => toast.error(e.message),
    );
  useEffect(() => {
    lade();
  }, [code]);
  const gruppen = useMemo(() => {
    if (!vor) return [];
    const f = q.trim().toLowerCase(),
      r = {};
    for (const [k, g] of S.gliederung(vor.md)) {
      const a = vor.texte[k] || p.texte[k] || '';
      if (f && ![a, p.texte[k] || ''].some(x => x.toLowerCase().includes(f))) continue;
      if (f !== '' || !p.fehlt.length || p.fehlt.includes(k) || q === ' ') (r[g] ||= []).push([k, a]);
    }
    return Object.entries(r);
  }, [p, vor, q]);
  if (!p) return <Skeleton className="h-72" />;
  return (
    <Tabs defaultValue="texte">
      <TabsList>
        <TabsTrigger value="texte">
          <Pencil />
          Einzelne Texte
        </TabsTrigger>
        <TabsTrigger value="md">
          <FileUp />
          Als Datei
        </TabsTrigger>
      </TabsList>
      <TabsContent value="texte" className="grid gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-10"
            aria-label="Text suchen"
            placeholder="Text suchen"
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </div>
        {p.fehlt.length > 0 && !q && (
          <Alert variant="warnung">
            <AlertDescription>
              {p.fehlt.length === 1
                ? 'Ein Text fehlt noch. Hier steht nur dieser.'
                : `${p.fehlt.length} Texte fehlen noch. Hier stehen nur diese.`}{' '}
              <Button variant="link" className="min-h-0" onClick={() => setQ(' ')}>
                Alle zeigen
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <p className="text-sm text-muted-foreground">
          Wörter in Klammern wie {'{betrieb}'} ersetzt die App. Sie müssen im Text bleiben.
        </p>
        {gruppen.map(([g, l]) => (
          <section key={g}>
            <h3 className="pb-2 font-bold">{g}</h3>
            {l.map(([k, a]) => (
              <Text
                key={k}
                k={k}
                vorlage={a}
                wert={p.texte[k]}
                code={code}
                eigen={p.eigen.includes(k)}
                ki={p.ki.includes(k)}
                onNeu={lade}
              />
            ))}
          </section>
        ))}
        {!gruppen.length && <p className="text-muted-foreground">Dazu gibt es keinen Text.</p>}
      </TabsContent>
      <TabsContent value="md" className="grid gap-5">
        <Button variant="outline" className="justify-self-start" onClick={() => laden(p)}>
          <Download />
          {code}.md herunterladen
        </Button>
        <NeueSprache key={p.md} start={p.md} onFertig={lade} />
        {(!m.dabei || m.geaendert) && (
          <Rueckfrage
            titel={m.dabei ? 'Alle Änderungen zurücknehmen?' : `${m.name} löschen?`}
            text={
              m.dabei
                ? 'Danach gelten wieder die mitgelieferten Texte.'
                : 'Das Sprachpaket ist danach weg. Lad es vorher herunter, wenn du es behalten willst.'
            }
            ja={m.dabei ? 'Zurücknehmen' : 'Löschen'}
            onJa={async () => {
              if (await tu('spracheWeg', { code }, { ok: 'Erledigt.' })) m.dabei ? lade() : onZu();
            }}
          >
            <Button variant="ghost" className="justify-self-start text-destructive">
              <Trash2 />
              {m.dabei ? 'Eigene Änderungen verwerfen' : 'Sprache löschen'}
            </Button>
          </Rueckfrage>
        )}
      </TabsContent>
    </Tabs>
  );
}
export function Sprachen() {
  const { cfg, tu, sprachen, ki } = useApp(),
    { std, an } = cfg.sprachen,
    [auf, setAuf] = useState(null),
    setze = (x, ok) => tu('cfg', { set: { sprachen: { std, an, ...x } } }, { ok });
  return (
    <div className="grid gap-5">
      <Feld
        label="Standardsprache"
        hint="Gilt, wenn der Browser eines Kunden keine der aktiven Sprachen spricht."
        liste={sprachen.map(s => [s.code, s.name])}
        value={std}
        onChange={v =>
          setze(
            { std: v, an: an.filter(x => x !== std || !/^de/.test(v) || !/^de/.test(std)) },
            'Standardsprache geändert.',
          )
        }
      />
      <div className="grid gap-2">
        <span className="font-medium">Sprachen für Kunden</span>
        <p className="text-sm text-muted-foreground">
          Kunden wählen oben rechts aus einer Liste. Tipp auf den Stift, um Texte zu ändern.
        </p>
        <ItemGroup>
          {[...sprachen]
            .sort((a, b) => an.includes(b.code) - an.includes(a.code))
            .map(s => (
              <Item key={s.code}>
                <Flagge code={s.flagge} className="size-8" />
                <ItemContent>
                  <ItemTitle>{s.name}</ItemTitle>
                  {(s.code === std || !s.dabei) && (
                    <ItemDescription>{s.code === std ? 'Standard' : 'Von dir'}</ItemDescription>
                  )}
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${s.name} bearbeiten`}
                    onClick={() => setAuf(s.code)}
                  >
                    <Pencil />
                  </Button>
                  <Switch
                    aria-label={`${s.name} für Kunden`}
                    disabled={s.code === std}
                    checked={an.includes(s.code)}
                    onCheckedChange={v =>
                      setze(
                        { an: v ? [...an, s.code] : an.filter(x => x !== s.code) },
                        v ? `${s.name} ist an.` : `${s.name} ist aus.`,
                      )
                    }
                  />
                </ItemActions>
              </Item>
            ))}
        </ItemGroup>
      </div>
      {an.length > 1 && (
        <div data-slot="ki" className="grid gap-2">
          <Schalter
            checked={cfg.uebersetzen}
            onCheckedChange={v =>
              tu(
                'cfg',
                { set: { uebersetzen: v } },
                {
                  ok: v
                    ? 'Die KI übersetzt, was fehlt.'
                    : 'Ausgeschaltet. Kunden sehen das Original oder deine eigenen Übersetzungen.',
                },
              )
            }
            hint="Angebote, Fragen, Artikel und dein Satz unter dem Namen. Kunden sehen dazu einen kleinen Hinweis. Lies die Texte einmal durch, ausbessern kannst du sie im Angebot oder mit dem Stift."
          >
            Deine Texte mit KI übersetzen
          </Schalter>
          {cfg.uebersetzen &&
            ki.offen > 0 &&
            (ki.grund ? (
              <Alert variant="warnung">
                <AlertDescription className="grid justify-items-start gap-2">
                  {ki.grund === 'kontingent'
                    ? 'Für heute ist das kostenlose Kontingent bei Cloudflare verbraucht. Morgen geht es von selbst weiter.'
                    : 'Die Übersetzung ist gerade nicht erreichbar. Die App versucht es von selbst wieder.'}{' '}
                  Bis dahin sehen Kunden das Original.
                  <Button size="sm" variant="outline" onClick={() => tu('kiJetzt', {}, { leise: true })}>
                    Jetzt noch einmal
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                Wird gerade übersetzt …
              </p>
            ))}
        </div>
      )}
      <Button variant="outline" className="justify-self-start" onClick={() => setAuf('neu')}>
        <Plus />
        Neue Sprache mit KI
      </Button>
      <Sheet open={!!auf} onOpenChange={v => !v && setAuf(null)}>
        <SheetContent title={auf === 'neu' ? 'Neue Sprache' : sprachen.find(s => s.code === auf)?.name || ''}>
          {auf === 'neu' ? (
            <NeueSprache onFertig={() => setAuf(null)} />
          ) : (
            auf && <SpracheBlatt code={auf} onZu={() => setAuf(null)} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
