// Sprachen für Kunden: Auswahl, KI-Übersetzung und eigene Sprachpakete als Markdown.
import { ClipboardCopy, Download, FileUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Feld, Schalter } from '@/components/feld';
import { Flagge } from '@/components/piktogramm';
import { useOffen } from '@/lib/offen';
import { api } from '@/lib/server';
import { S, useApp } from './kern.js';

function laden(md) {
  const url = URL.createObjectURL(new Blob([md.md], { type: 'text/markdown' })),
    a = document.createElement('a');
  a.href = url;
  a.download = md.meta.code + '.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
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
