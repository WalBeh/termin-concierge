// Was der Betrieb anbietet: Leistungen, Zeitplanung, Fragen an Kunden, Artikel zum Mitnehmen (im Code „produkte“).
import { ChevronDown, ChevronRight, Clock, ImageUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Entscheidung } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { toast } from '@/components/ui/sonner';
import { Progress } from '@/components/ui/progress';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Auswahl } from '@/components/ui/select';
import { Feld, Haken, Schalter } from '@/components/feld';
import { Switch } from '@/components/ui/switch';
import { Zeitraum } from '@/components/zeitraum';
import { Flagge, GRUPPEN, Piktogramm } from '@/components/piktogramm';
import { bildUrl, oeffneBild, rechneBild } from '@/lib/bild';
import { useOffen } from '@/lib/offen';
import { api } from '@/lib/server';
import { cn, waehrung } from '@/lib/utils';
import { DAUERN, T, dauer, now, preis, stand, tagKurz, takt, useApp } from './kern.js';
import { KopierLink } from './teilen.jsx';
import { Form, Speichern } from './teile.jsx';
import { IM_KALENDER } from '#/zustand.js';

export function Symbolwahl({ wert, onChange, label = 'Piktogramm wählen' }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="size-12" aria-label={label}>
          <Piktogramm name={wert} className="size-6" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid max-h-80 w-76 gap-3 overflow-y-auto">
        {Object.entries(GRUPPEN).map(([g, l]) => (
          <div key={g} className="grid gap-1">
            <span className="text-sm font-medium text-muted-foreground">{g}</span>
            <div className="grid grid-cols-6 gap-1">
              {l.map(n => (
                <PopoverClose key={n} asChild>
                  <Button
                    variant={n === wert ? 'default' : 'ghost'}
                    size="icon"
                    aria-label={n}
                    onClick={() => onChange(n)}
                  >
                    <Piktogramm name={n} className="size-5" />
                  </Button>
                </PopoverClose>
              ))}
            </div>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
const zahl = x => (x.trim() === '' ? null : Number(x.replace(/\s|€|CHF/g, '').replace(',', '.'))),
  text = n => (n == null ? '' : String(n).replace('.', ','));
const ORTE = [
  ['hier', 'Bei dir vor Ort'],
  ['kunde', 'Beim Kunden, mit Adresse'],
  ['online', 'Online'],
];

// Wann Kunden die Leistung buchen können: Schalter mit Datum zum Wiedereinschalten und freiwilliger Zeitraum
function Verfuegbar({ x, set }) {
  const { rows } = useApp(),
    n = now(),
    p = x.pause && !(x.pause.ab && x.pause.ab <= n.d) ? x.pause : null,
    vorbei = !!x.bis && x.bis < n.d;
  const tage = [];
  if (x.von) for (let d = x.von > n.d ? x.von : n.d; d <= x.bis; d = T.add(d, 1)) tage.push(d);
  const offen = tage.filter(d => T.hours(d)).length,
    daneben = x.id
      ? rows.filter(
          b => b.svc === x.id && IM_KALENDER.includes(b.st) && b.d >= n.d && !T.passt({ ...x, pause: p }, b.d),
        ).length
      : 0;
  return (
    <div className="grid gap-4">
      <Haken checked={!!x.von} onChange={v => set(v ? { von: n.d, bis: T.add(n.d, 6) } : { von: null, bis: null })}>
        Gibt es nur in einem bestimmten Zeitraum, zum Beispiel auf einer Tour
      </Haken>
      {x.von && (
        <div className="grid gap-1.5">
          <Label>Zeitraum</Label>
          <Zeitraum
            from={x.von}
            to={x.bis}
            min={n.d}
            aria-label={`Zeitraum ${T.zeitraum(x.von, x.bis, n)}`}
            onChange={({ from, to }) => set({ von: from, bis: to })}
          />
          <p className={vorbei || !offen ? 'text-sm text-warnung' : 'text-sm text-muted-foreground'}>
            {vorbei
              ? 'Der Zeitraum ist vorbei, Kunden sehen das nicht mehr. Wähl einen neuen oder lösch das Angebot.'
              : !offen
                ? 'An allen diesen Tagen ist geschlossen. So kann niemand buchen, prüf deine Öffnungszeiten.'
                : `${offen === 1 ? 'An einem Tag' : `An ${offen} Tagen`} davon ist geöffnet. Öffnungszeiten, Urlaub und Feiertage gelten auch hier.`}
          </p>
        </div>
      )}
      <Schalter
        checked={!p}
        onCheckedChange={v => set({ pause: v ? null : { von: n.d, ab: null } })}
        hint={
          p
            ? `${p.von > n.d ? `Bis ${tagKurz(T.add(p.von, -1))} läuft alles normal. ` : ''}${p.ab ? `Termine ab ${tagKurz(p.ab)} sind von selbst wieder buchbar.` : 'Bleibt aus, bis du es wieder einschaltest.'}`
            : undefined
        }
      >
        Kunden können das online buchen
      </Schalter>
      {p && (
        <>
          <div className="grid gap-1.5">
            <Label>Aus ab</Label>
            <Zeitraum
              einzeln
              from={p.von}
              to={p.von}
              min={n.d}
              aria-label={`Aus ab ${tagKurz(p.von)}`}
              onChange={({ from }) => set({ pause: { von: from, ab: p.ab && p.ab <= from ? T.add(from, 1) : p.ab } })}
            />
          </div>
          <Haken checked={!!p.ab} onChange={v => set({ pause: { ...p, ab: v ? T.add(p.von, 7) : null } })}>
            Automatisch wieder einschalten
          </Haken>
          {p.ab && (
            <div className="grid gap-1.5">
              <Label>Erster Tag, an dem es wieder geht</Label>
              <Zeitraum
                einzeln
                from={p.ab}
                to={p.ab}
                min={T.add(p.von, 1)}
                aria-label={`Wieder ab ${tagKurz(p.ab)}`}
                onChange={({ from }) => set({ pause: { ...p, ab: from } })}
              />
            </div>
          )}
        </>
      )}
      {daneben > 0 && (
        <Alert variant="warnung">
          <AlertDescription>
            {daneben === 1 ? 'Ein gebuchter Termin liegt' : `${daneben} gebuchte Termine liegen`} an Tagen, an denen es
            das dann nicht mehr gibt. Sie bleiben stehen, bis du sie verschiebst oder absagst.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
// Nach welcher Zeit Kunden normalerweise wiederkommen, und ob sie daran per E-Mail erinnert werden können
const EINHEITEN = [
  ['t', 'Tage'],
  ['w', 'Wochen'],
  ['m', 'Monate'],
];
function Wiederkommen({ x, set, fehler }) {
  const { on } = useApp(),
    r = x.rhythmus,
    ok = r && T.rhythmusOk({ ...r, n: +r.n }),
    tage = ok && T.vorlauf(now().d, { ...r, n: +r.n });
  return (
    <div className="grid gap-4">
      <Haken
        checked={!!r}
        onChange={v => set(v ? { rhythmus: { n: 5, e: 'w' }, erinnern: true } : { rhythmus: null, erinnern: false })}
      >
        Kunden kommen dafür regelmäßig wieder
      </Haken>
      {!r && (
        <p className="text-sm text-muted-foreground">
          Zum Beispiel ein Haarschnitt alle 5 Wochen, Physiotherapie alle 10 Tage oder eine Zahnkontrolle alle 6 Monate.
          Bei allem Einmaligen einfach leer lassen.
        </p>
      )}
      {r && (
        <>
          <div className="grid grid-cols-[6rem_1fr] items-end gap-3">
            <Feld
              label="Wieder nach"
              inputMode="numeric"
              maxLength={2}
              value={String(r.n)}
              onChange={n => set({ rhythmus: { ...r, n: n.replace(/\D/g, '') } })}
            />
            <Auswahl
              aria-label="Einheit"
              className="w-full"
              list={EINHEITEN}
              value={r.e}
              onChange={e => set({ rhythmus: { ...r, e } })}
            />
          </div>
          {fehler && (
            <p role="alert" className="-mt-2 text-sm font-medium text-destructive">
              {fehler}
            </p>
          )}
          <p className="-mt-2 text-sm text-muted-foreground">
            Danach richten sich auch die Vorschläge für den nächsten Termin.
          </p>
          <Schalter
            checked={!!x.erinnern}
            onCheckedChange={erinnern => set({ erinnern })}
            hint={`Einmal${tage ? `, etwa ${tage} Tage vorher` : ''}, mit freien Zeiten zum Antippen. Nur wer das beim Buchen ankreuzt, bekommt sie.`}
          >
            Erinnerung per E-Mail anbieten
          </Schalter>
          {x.erinnern && !on.mail && (
            <Alert variant="warnung">
              <AlertDescription>
                E-Mail ist noch nicht eingerichtet oder ausgeschaltet. Erst wenn sie unter „E-Mail an Kunden“ an ist,
                sehen Kunden das Häkchen.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
// Bild zum Angebot: Der Browser schneidet und verkleinert es erst beim Speichern. Was nicht ins Format passt, lässt sich verschieben.
function Bildwahl({ x, foto, setFoto, onWeg }) {
  const datei = useRef(null),
    src = foto ? foto.url : bildUrl(x);
  const nimm = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      setFoto(await oeffneBild(f));
    } catch {
      toast.error('Dieses Bild lässt sich nicht öffnen. Nimm bitte ein JPG oder PNG.');
    }
  };
  return (
    <div className="grid gap-2">
      <span className="font-medium">
        Bild <span className="font-normal text-muted-foreground">(freiwillig)</span>
      </span>
      {src && (
        <img
          src={src}
          alt="Vorschau"
          className="aspect-3/2 w-full rounded-xl border object-cover"
          style={foto && { objectPosition: `${foto.pos}% ${foto.pos}%` }}
        />
      )}
      {foto?.rest && (
        <div className="grid gap-2 py-1">
          <span className="text-sm text-muted-foreground">Ausschnitt verschieben</span>
          <Slider
            aria-label="Ausschnitt verschieben"
            min={0}
            max={100}
            step={1}
            value={[foto.pos]}
            onValueChange={([pos]) => setFoto({ ...foto, pos })}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => datei.current.click()}>
          <ImageUp />
          {src ? 'Anderes Bild' : 'Bild wählen'}
        </Button>
        {src && (
          <Button variant="ghost" size="sm" onClick={onWeg}>
            Bild entfernen
          </Button>
        )}
      </div>
      <input ref={datei} type="file" accept="image/*" hidden aria-label="Bild wählen" onChange={nimm} />
      <p className="text-sm text-muted-foreground">
        Größe und Format passt die App selbst an. Nimm nur Bilder, die du verwenden darfst.
      </p>
    </div>
  );
}
// Die Teile eines Angebots. Beim Anlegen kommen sie als Schritte nacheinander, beim Ändern stehen sie zum Aufklappen untereinander.
// kurz fasst zusammen, was eingestellt ist. pruefe nennt den Fehler, den sonst erst der Server beim Speichern meldet.
const TEILE = [
  {
    titel: 'Name und Bild',
    frage: 'Was bietest du an?',
    kurz: x => `${x.name.trim() || 'Noch kein Name'}, ${x.bild || x.foto ? 'mit' : 'ohne'} Bild`,
    pruefe: x => x.name.trim().length < 2 && 'Bitte gib dem Angebot einen Namen.',
  },
  {
    titel: 'Dauer und Preis',
    frage: 'Wie lange dauert es und was kostet es?',
    kurz: (x, cfg) =>
      [
        dauer(x.dur || cfg.slot) + (x.puf ? ` + ${x.puf} Min. Pause` : ''),
        Number.isNaN(zahl(x.price))
          ? 'Preis stimmt noch nicht'
          : preis({ ...x, price: zahl(x.price) }, cfg.land) || 'ohne Preis',
      ].join(', '),
    pruefe: x => {
      const n = zahl(x.price);
      return n != null && !(n >= 0 && n <= 20000) && 'Bitte prüf den Preis, zum Beispiel 25 oder 25,50.';
    },
  },
  {
    titel: 'Ort',
    frage: 'Wo findet der Termin statt?',
    kurz: x => (x.ort === 'hier' && x.wo?.trim()) || ORTE.find(o => o[0] === x.ort)[1],
  },
  {
    titel: 'Wann buchbar',
    frage: 'Wann können Kunden es buchen?',
    kurz: x => stand(x).text || 'Immer, wenn du geöffnet hast',
    pruefe: x => x.von && T.diff(now().d, x.von) > 365 && 'Der Zeitraum darf höchstens ein Jahr voraus beginnen.',
  },
  {
    titel: 'Wiederkommen',
    frage: 'Wann kommen Kunden wieder?',
    kurz: x =>
      !x.rhythmus
        ? 'Kein fester Rhythmus'
        : !T.rhythmusOk({ ...x.rhythmus, n: +x.rhythmus.n })
          ? 'Rhythmus stimmt noch nicht'
          : `Nach ${takt({ ...x.rhythmus, n: +x.rhythmus.n })}, ${x.erinnern ? 'mit' : 'ohne'} Erinnerung`,
    pruefe: x =>
      x.rhythmus &&
      !T.rhythmusOk({ ...x.rhythmus, n: +x.rhythmus.n }) &&
      `Bitte ${T.RHYTHMUS[x.rhythmus.e].join(' bis ')} ${EINHEITEN.find(e => e[0] === x.rhythmus.e)[1]} eintragen.`,
  },
];
function Teil({ nr, x, set, foto, setFoto, fehler }) {
  const { cfg } = useApp();
  if (nr === 0)
    return (
      <>
        <div className="grid grid-cols-[auto_1fr] items-start gap-3">
          <div className="pt-7.5">
            <Symbolwahl wert={x.icon} onChange={icon => set({ icon })} />
          </div>
          <Feld label="Name" value={x.name} onChange={name => set({ name })} maxLength={60} fehler={fehler} />
        </div>
        <Feld
          label="Kurze Beschreibung"
          zusatz="freiwillig"
          value={x.info}
          onChange={info => set({ info })}
          maxLength={160}
        />
        <Bildwahl
          x={x}
          foto={foto}
          setFoto={setFoto}
          onWeg={() => {
            setFoto(null);
            set({ bild: null });
          }}
        />
      </>
    );
  if (nr === 1)
    return (
      <>
        <div className="grid grid-cols-2 gap-3">
          <Feld
            label="Dauer"
            liste={[[0, `Standard (${dauer(cfg.slot)})`], ...DAUERN.map(d => [d, dauer(d)])]}
            value={x.dur || 0}
            onChange={d => set({ dur: d || null })}
          />
          <Feld
            label="Pause danach"
            liste={[0, 5, 10, 15, 20, 30, 45, 60, 90, 120].map(d => [d, d ? dauer(d) : 'keine'])}
            value={x.puf}
            onChange={puf => set({ puf })}
          />
        </div>
        <p className="-mt-2 text-sm text-muted-foreground">
          Der Kalender hält dafür {dauer(T.planen(x.dur || cfg.slot, cfg.sicher || 0) + x.puf)} frei, samt Pause. Die
          ist zum Beispiel für Anfahrt oder Aufräumen.
        </p>
        <Feld
          label={`Preis in ${waehrung(cfg.land)}`}
          hint="Leer lassen, wenn kein Preis dastehen soll. 0 heißt kostenlos."
          inputMode="decimal"
          value={x.price}
          onChange={price => set({ price })}
          fehler={fehler}
        />
        {zahl(x.price) !== 0 && (
          <Haken checked={x.ab} onChange={ab => set({ ab })}>
            {x.price.trim() ? 'Das ist ein Mindestpreis, zeig „ab“ davor' : '„nach Aufwand“ dazuschreiben'}
          </Haken>
        )}
      </>
    );
  if (nr === 2)
    return (
      <>
        <Feld
          label="Wo findet der Termin statt?"
          liste={ORTE}
          value={x.ort}
          onChange={ort => set({ ort })}
          hint={x.ort === 'online' ? 'Den Link zum Gespräch schickst du deinen Kunden selbst.' : undefined}
        />
        {x.ort === 'hier' && (
          <Feld
            label="Andere Adresse"
            zusatz="freiwillig"
            hint="Zum Beispiel auf einer Tour. Leer heißt: an deiner eigenen Adresse."
            value={x.wo || ''}
            onChange={wo => set({ wo })}
            maxLength={120}
          />
        )}
      </>
    );
  if (nr === 4) return <Wiederkommen x={x} set={set} fehler={fehler} />;
  return (
    <>
      <Verfuegbar x={x} set={set} />
      {fehler && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {fehler}
        </p>
      )}
    </>
  );
}
// Gemeinsam für Anlegen und Ändern: der Entwurf, die Prüfung je Teil und das Speichern samt Bild
function useEntwurf(s, onOk) {
  const [x, setX] = useState({ ...s, price: text(s.price) }),
    [foto, setFoto] = useState(null),
    [fehler, setFehler] = useState(null),
    [laeuft, setLaeuft] = useState(false);
  useEffect(() => {
    if (foto) return () => URL.revokeObjectURL(foto.url);
  }, [foto?.url]);
  useOffen([x, foto]);
  const pruefe = nr => {
    const t = TEILE[nr].pruefe?.(x);
    setFehler(t ? { nr, text: t } : null);
    return !t;
  };
  const sichern = async () => {
    if (laeuft) return;
    setLaeuft(true);
    try {
      let bildNeu;
      try {
        bildNeu = foto && (await rechneBild(foto));
      } catch {
        return toast.error('Dieses Bild lässt sich nicht verarbeiten. Nimm bitte ein anderes.');
      }
      await onOk({
        ...x,
        price: zahl(x.price),
        rhythmus: x.rhythmus ? { ...x.rhythmus, n: +x.rhythmus.n } : null,
        ...(bildNeu ? { bildNeu } : {}),
      });
    } finally {
      setLaeuft(false);
    }
  };
  const teil = nr => ({
    nr,
    x,
    foto,
    setFoto,
    set: y => {
      setX(o => ({ ...o, ...y }));
      setFehler(null);
    },
    fehler: fehler?.nr === nr ? fehler.text : undefined,
  });
  return { teil, pruefe, sichern, laeuft, kurz: (nr, cfg) => TEILE[nr].kurz({ ...x, foto }, cfg) };
}
// Neues Angebot: ein Schritt nach dem anderen, am Ende ein Überblick. Gespeichert wird erst dort.
function Assistent({ s, onOk }) {
  const { cfg } = useApp(),
    e = useEntwurf(s, onOk),
    [nr, setNr] = useState(0),
    [gesehen, setGesehen] = useState(false),
    kopf = useRef(null),
    letzter = TEILE.length,
    ende = nr === letzter;
  const geh = n => {
    setNr(n);
    if (n === letzter) setGesehen(true);
  };
  useEffect(() => {
    if (!nr && !gesehen) return;
    kopf.current.closest('.overflow-y-auto')?.scrollTo(0, 0);
    kopf.current.focus({ preventScroll: true });
  }, [nr]);
  return (
    <Form onSubmit={() => (ende ? e.sichern() : e.pruefe(nr) && geh(gesehen ? letzter : nr + 1))}>
      <div className="grid gap-2">
        <Progress value={((nr + 1) / (letzter + 1)) * 100} aria-label="Fortschritt" />
        <p className="text-sm text-muted-foreground">
          Schritt {nr + 1} von {letzter + 1}
        </p>
        <h3 ref={kopf} tabIndex={-1} className="text-xl leading-snug font-semibold outline-none">
          {ende ? 'Passt alles?' : TEILE[nr].frage}
        </h3>
      </div>
      {ende ? (
        <>
          <p className="-mt-2 text-muted-foreground">Tipp auf eine Zeile, um sie zu ändern.</p>
          <ItemGroup>
            {TEILE.map((t, i) => (
              <Item key={t.titel} asChild>
                <button type="button" className="hover:bg-accent/60" onClick={() => geh(i)}>
                  <ItemContent>
                    <ItemDescription>{t.titel}</ItemDescription>
                    <ItemTitle className="break-words first-letter:uppercase">{e.kurz(i, cfg)}</ItemTitle>
                  </ItemContent>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </Item>
            ))}
          </ItemGroup>
        </>
      ) : (
        <Teil key={nr} {...e.teil(nr)} />
      )}
      <div className="flex justify-between gap-2">
        {nr > 0 ? (
          <Button variant="outline" disabled={e.laeuft} onClick={() => geh(nr - 1)}>
            Zurück
          </Button>
        ) : (
          <span />
        )}
        <Speichern text={ende ? 'Hinzufügen' : gesehen ? 'Zum Überblick' : 'Weiter'} disabled={e.laeuft} />
      </div>
    </Form>
  );
}
// Führt Kunden gleich zu diesem Angebot. Die Kennung bleibt beim Umbenennen gleich, verteilte Links gelten also weiter.
function DirektLink({ id }) {
  return (
    <div data-slot="direktlink" className="grid gap-2">
      <b className="font-medium">Eigener Link</b>
      <p className="text-sm text-muted-foreground">
        Öffnet die Kundenseite gleich mit diesem Angebot. Zum Beispiel für Instagram, eine Nachricht oder einen QR-Code.
      </p>
      <KopierLink link={`${location.origin}/#angebot=${id}`} />
    </div>
  );
}
// Was Kunden in anderen Sprachen lesen. Die KI übersetzt nach dem Speichern, hier lässt sich jeder Text ausbessern. Eigene Texte überschreibt sie nicht.
const HERKUNFT = {
  ki: ['secondary', 'Mit KI übersetzt'],
  eigen: ['outline', 'Von dir'],
  fest: ['outline', 'Mitgeliefert'],
};
function Uebersetzt({ code, x, name, onNeu }) {
  const { tu } = useApp(),
    [v, setV] = useState(x.text),
    info = x.key.endsWith('.info'),
    [variant, text] = HERKUNFT[x.art] || ['warnung', 'Kunden sehen das Original'];
  useEffect(() => setV(x.text), [x.text]);
  const gesichert = useOffen(v),
    sichern = async (t, ok) => {
      if (await tu('spracheText', { code, key: x.key, text: t }, { ok })) {
        gesichert();
        onNeu();
      }
    };
  return (
    <div className="grid gap-1.5">
      <Textarea
        rows={1}
        className="min-h-11 [field-sizing:content]"
        lang={code}
        maxLength={info ? 400 : 150}
        aria-label={`${info ? 'Beschreibung' : 'Name'} auf ${name}`}
        placeholder={info ? 'Beschreibung' : 'Name'}
        value={v}
        onChange={e => setV(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={variant}>{text}</Badge>
        {v !== x.text && v.trim() && (
          <Button size="sm" onClick={() => sichern(v, 'Gespeichert.')}>
            Speichern
          </Button>
        )}
        {x.art === 'eigen' && (
          <Button size="sm" variant="ghost" onClick={() => sichern('', 'Zurückgesetzt.')}>
            Zurücksetzen
          </Button>
        )}
      </div>
    </div>
  );
}
function Uebersetzungen({ id }) {
  const { sv, ki, cfg } = useApp(),
    [l, setL] = useState(null),
    lade = () =>
      api('/admin/angebot/' + id).then(
        r => setL(r.sprachen),
        () => setL([]),
      );
  useEffect(() => {
    lade();
  }, [id, sv]);
  if (!l?.length) return null;
  const ohne = l.filter(s => s.texte.some(x => !x.art)).length;
  return (
    <Collapsible data-slot="uebersetzungen">
      <CollapsibleTrigger asChild>
        <Item asChild variant="outline">
          <button type="button" className="group w-full hover:bg-accent/60">
            <ItemContent>
              <ItemTitle>In anderen Sprachen</ItemTitle>
              <ItemDescription>
                {ohne
                  ? cfg.uebersetzen && ki.offen && !ki.grund
                    ? 'Wird gerade übersetzt …'
                    : `In ${ohne === 1 ? 'einer Sprache' : `${ohne} Sprachen`} sehen Kunden das Original`
                  : l.length === 1
                    ? l[0].name
                    : `${l.length} Sprachen, ansehen und ausbessern`}
              </ItemDescription>
            </ItemContent>
            <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </button>
        </Item>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid grid-cols-1 gap-5 px-1 pt-4">
        {l.map(s => (
          <section key={s.code} className="grid gap-2">
            <h3 className="flex items-center gap-2 font-medium">
              <Flagge code={s.flagge} className="size-5" />
              {s.name}
            </h3>
            {s.texte.map(x => (
              <Uebersetzt key={x.key} code={s.code} name={s.name} x={x} onNeu={lade} />
            ))}
          </section>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
// Bestehendes Angebot: alle Teile auf einen Blick, nur der angetippte ist offen
function LeistungBlatt({ s, onOk, onWeg }) {
  const { cfg } = useApp(),
    e = useEntwurf(s, onOk),
    [auf, setAuf] = useState(null);
  const los = () => {
    const falsch = TEILE.findIndex((_, i) => !e.pruefe(i));
    if (falsch < 0) return e.sichern();
    setAuf(falsch);
  };
  return (
    <Form onSubmit={los}>
      <ItemGroup>
        {TEILE.map((t, i) => (
          <Collapsible key={t.titel} open={auf === i} onOpenChange={v => setAuf(v ? i : null)}>
            <CollapsibleTrigger asChild>
              <Item asChild>
                <button type="button" className="group hover:bg-accent/60">
                  <ItemContent>
                    <ItemTitle>{t.titel}</ItemTitle>
                    <ItemDescription className="break-words first-letter:uppercase">{e.kurz(i, cfg)}</ItemDescription>
                  </ItemContent>
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                </button>
              </Item>
            </CollapsibleTrigger>
            <CollapsibleContent className="grid grid-cols-1 gap-5 px-4 pt-2 pb-5">
              <Teil {...e.teil(i)} />
            </CollapsibleContent>
          </Collapsible>
        ))}
      </ItemGroup>
      <DirektLink id={s.id} />
      <div className="flex justify-between gap-2">
        <Speichern disabled={e.laeuft} />
        {onWeg && (
          <Button variant="ghost" className="text-destructive" onClick={onWeg}>
            <Trash2 />
            Löschen
          </Button>
        )}
      </div>
    </Form>
  );
}
export function Leistungen() {
  const { cfg, tu } = useApp(),
    l = cfg.services,
    [auf, setAuf] = useState(null),
    s =
      auf === 'neu'
        ? { id: '', name: '', icon: cfg.look.icon, dur: null, puf: 0, price: null, ab: false, ort: 'hier', info: '' }
        : l[auf];
  // Hat der Betrieb Übersetzungen selbst geschrieben und ändert nun das Original, entscheidet er, ob sie noch passen
  const [frage, setFrage] = useState(null);
  const sichern = async (services, ok, x = { fragen: true }) => {
    const r = await tu('cfg', { set: { services }, ...x }, { fn: r => (r.frage ? '' : ok) });
    if (r?.frage) setFrage({ services, ok, sprachen: r.frage });
    else if (r) setAuf(null);
  };
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Mit dem Schalter nimmst du etwas aus der Online-Buchung. Tipp auf den Namen, um etwas zu ändern. Unter „Wann
        buchbar“ stehen Zeitraum und Pause.
      </p>
      <ItemGroup>
        {l.map((s, i) => {
          const z = stand(s);
          return (
            <div key={s.id} className="flex items-center">
              <Item asChild className="min-w-0 flex-1">
                <button type="button" onClick={() => setAuf(i)} className="hover:bg-accent/60">
                  {s.bild ? (
                    <img
                      src={bildUrl(s, true)}
                      alt=""
                      className={cn(
                        'size-10 shrink-0 rounded-lg object-cover',
                        (z.aus || z.vorbei) && 'opacity-50 grayscale',
                      )}
                    />
                  ) : (
                    <ItemMedia className={z.aus || z.vorbei ? 'bg-muted text-muted-foreground' : ''}>
                      <Piktogramm name={s.icon} />
                    </ItemMedia>
                  )}
                  <ItemContent>
                    <ItemTitle>{s.name}</ItemTitle>
                    <ItemDescription>
                      {dauer(s.dur || cfg.slot)}
                      {s.puf ? ` + ${s.puf} Min. Pause` : ''}
                      {preis(s, cfg.land) && `, ${preis(s, cfg.land)}`}
                      {s.ort !== 'hier' && `, ${s.ort === 'kunde' ? 'beim Kunden' : 'online'}`}
                    </ItemDescription>
                    {z.text && (
                      <ItemDescription className="font-medium text-warnung first-letter:uppercase">
                        {z.text}
                      </ItemDescription>
                    )}
                  </ItemContent>
                  <ItemActions>
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </ItemActions>
                </button>
              </Item>
              {!z.vorbei && (
                <span className="px-4">
                  <Switch
                    checked={!z.aus}
                    aria-label={`${s.name} online buchbar`}
                    onCheckedChange={v =>
                      sichern(
                        l.map((y, k) => (k === i ? { ...y, pause: v ? null : { von: now().d, ab: null } } : y)),
                        v ? `${s.name} ist wieder online buchbar.` : `${s.name} ist aus. Gebuchte Termine bleiben.`,
                      )
                    }
                  />
                </span>
              )}
            </div>
          );
        })}
      </ItemGroup>
      <Button variant="outline" className="justify-self-start" disabled={l.length >= 30} onClick={() => setAuf('neu')}>
        <Plus />
        Angebot dazu
      </Button>
      <Sheet open={!!s} onOpenChange={v => !v && setAuf(null)}>
        <SheetContent title={auf === 'neu' ? 'Neues Angebot' : 'Angebot ändern'}>
          {auf === 'neu' ? (
            <Assistent s={s} onOk={x => sichern([...l, x], `${x.name.trim()} ist dabei.`)} />
          ) : (
            s && (
              <LeistungBlatt
                key={auf}
                s={s}
                onOk={x =>
                  sichern(
                    l.map((y, i) => (i === auf ? x : y)),
                    'Gespeichert.',
                  )
                }
                onWeg={
                  l.length > 1
                    ? () =>
                        sichern(
                          l.filter((_, i) => i !== auf),
                          'Gelöscht. Schon gebuchte Termine bleiben.',
                        )
                    : null
                }
              />
            )
          )}
          {s && auf !== 'neu' && <Uebersetzungen id={s.id} />}
        </SheetContent>
      </Sheet>
      <Entscheidung
        auf={!!frage}
        titel="Passen deine Übersetzungen noch?"
        text={`Du hast den Text geändert, aber eigene Übersetzungen dafür geschrieben: ${frage?.sprachen.join(', ')}.`}
        ja="Ja, behalten"
        nein={cfg.uebersetzen ? 'Neu übersetzen' : 'Verwerfen'}
        onZu={() => setFrage(null)}
        onWahl={behalten => {
          const { services, ok } = frage;
          setFrage(null);
          sichern(services, ok, { behalten });
        }}
      />
    </div>
  );
}

// Slotlänge, Sicherheit und gleichzeitige Termine. Die Vorschau rechnet mit einem echten Öffnungstag.
export function Planung({ knopf = 'Speichern', danach }) {
  const { cfg, tu } = useApp(),
    [slot, setSlot] = useState(cfg.slot),
    [sicher, setSicher] = useState(cfg.sicher),
    [plaetze, setPl] = useState(cfg.plaetze),
    plan = T.planen(slot, sicher),
    tag = Object.values(cfg.open)[0];
  const passen = n =>
      tag
        ? plaetze *
          (tag[2] != null
            ? Math.floor((tag[2] - tag[0]) / n) + Math.floor((tag[1] - tag[3]) / n)
            : Math.floor((tag[1] - tag[0]) / n))
        : 0,
    eigene = cfg.services.filter(s => s.dur).length,
    vz = (sicher > 0 ? '+' : sicher < 0 ? '−' : '') + Math.abs(sicher) + ' %';
  const gesichert = useOffen([slot, sicher, plaetze], !danach);
  return (
    <Form
      onSubmit={async () => {
        if (await tu('cfg', { set: { slot, sicher, plaetze } }, { ok: 'Gespeichert. Gilt für neue Termine.' })) {
          gesichert();
          danach?.();
        }
      }}
    >
      <Feld
        label="Wie lange dauert ein Termin bei dir normalerweise?"
        liste={[...new Set([...DAUERN, slot])].sort((a, b) => a - b).map(d => [d, dauer(d)])}
        value={slot}
        onChange={setSlot}
        hint={
          eigene
            ? `${eigene === 1 ? 'Ein Angebot hat' : `${eigene} Angebote haben`} eine eigene Dauer. Alle anderen richten sich danach.`
            : 'Einzelne Angebote können eine eigene Dauer haben.'
        }
      />
      <div className="grid gap-3">
        <div className="flex items-end justify-between">
          <Label>Sicherheit</Label>
          <b className="text-lg tabular-nums">{vz}</b>
        </div>
        <ToggleGroup
          type="single"
          className="w-full"
          value={String(sicher)}
          onValueChange={v => v && setSicher(+v)}
          aria-label="Sicherheit schnell wählen"
        >
          {[
            [-20, 'Dicht'],
            [0, 'Genau'],
            [20, 'Mit Luft'],
          ].map(([n, l]) => (
            <ToggleGroupItem key={n} value={String(n)} className="flex-1">
              {l}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Slider
          aria-label="Sicherheit in Prozent"
          aria-valuetext={vz}
          min={-50}
          max={50}
          step={5}
          value={[Math.min(50, sicher)]}
          onValueChange={([v]) => setSicher(v)}
        />
        <p className="text-sm text-muted-foreground">
          Mit Minus passt mehr in den Tag, weil ein Termin kürzer verplant wird, als du ihn angibst. Mit Plus bleibt
          Luft, falls es länger dauert.
        </p>
      </div>
      <Alert>
        <Clock />
        <AlertDescription className="row-span-2">
          <b>
            {dauer(slot)} werden als {dauer(plan)} verplant.
          </b>
          {tag &&
            ` Von ${T.hm(tag[0])} bis ${T.hm(tag[1])} Uhr passen ${passen(plan)} Termine${sicher ? ` statt ${passen(slot)}` : ''}.`}
        </AlertDescription>
      </Alert>
      <Feld
        label="Wie viele Termine gehen gleichzeitig?"
        hint="Zum Beispiel zwei Hebebühnen oder zwei Behandlungsräume."
        liste={[1, 2, 3, 4, 5, 6].map(n => [n, n === 1 ? 'Einer nach dem anderen' : `${n} gleichzeitig`])}
        value={plaetze}
        onChange={setPl}
      />
      <Speichern text={knopf} />
    </Form>
  );
}

const ARTEN = [
  ['text', 'Kurzer Text'],
  ['lang', 'Langer Text'],
  ['janein', 'Ankreuzen'],
  ['auswahl', 'Auswahl'],
];
const Frageform = ({ werte, ...p }) => {
  useOffen(werte);
  return <Form {...p} />;
};
export function Fragen() {
  const { cfg, tu } = useApp(),
    l = cfg.felder,
    [auf, setAuf] = useState(null),
    [x, setX] = useState(null),
    set = y => setX(o => ({ ...o, ...y })),
    oeffne = (i, f) => {
      setX({ ...f, optionen: f.optionen.join('\n') });
      setAuf(i);
    };
  const sichern = async (felder, ok) => {
    if (await tu('cfg', { set: { felder } }, { ok })) setAuf(null);
  };
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        Name und Handynummer fragt die App immer. Hier kommt dazu, was du sonst noch wissen musst, zum Beispiel ein
        Kennzeichen. Frag nur, was du wirklich brauchst.
      </p>
      {cfg.branche === 'arzt' && (
        <Alert variant="warnung">
          <AlertDescription>
            Frag online nicht nach Beschwerden oder Diagnosen. Gesundheitsdaten sind besonders geschützt.
          </AlertDescription>
        </Alert>
      )}
      {l.length > 0 && (
        <ItemGroup>
          {l.map((f, i) => (
            <Item key={f.id} asChild>
              <button type="button" className="hover:bg-accent/60" onClick={() => oeffne(i, f)}>
                <ItemContent>
                  <ItemTitle>{f.label}</ItemTitle>
                  <ItemDescription>
                    {ARTEN.find(a => a[0] === f.typ)[1]}
                    {f.pflicht ? ', Pflicht' : ', freiwillig'}
                  </ItemDescription>
                </ItemContent>
                <ChevronRight className="size-5 text-muted-foreground" />
              </button>
            </Item>
          ))}
        </ItemGroup>
      )}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={l.length >= 8}
        onClick={() => oeffne('neu', { id: '', label: '', typ: 'text', pflicht: false, optionen: [] })}
      >
        <Plus />
        Frage dazu
      </Button>
      <Sheet open={auf != null} onOpenChange={v => !v && setAuf(null)}>
        <SheetContent title={auf === 'neu' ? 'Neue Frage' : 'Frage ändern'}>
          {x && (
            <Frageform
              werte={x}
              onSubmit={() => {
                const f = { ...x, optionen: x.optionen.split('\n') };
                sichern(auf === 'neu' ? [...l, f] : l.map((y, i) => (i === auf ? f : y)), 'Gespeichert.');
              }}
            >
              <Feld label="Frage" value={x.label} maxLength={80} onChange={label => set({ label })} />
              <Feld label="Art der Antwort" liste={ARTEN} value={x.typ} onChange={typ => set({ typ })} />
              {x.typ === 'auswahl' && (
                <div className="grid gap-1.5">
                  <Label htmlFor="opt">Antworten, eine pro Zeile</Label>
                  <Textarea id="opt" value={x.optionen} onChange={e => set({ optionen: e.target.value })} />
                </div>
              )}
              <Haken checked={x.pflicht} onChange={pflicht => set({ pflicht })}>
                Muss beantwortet werden
              </Haken>
              <div className="flex justify-between gap-2">
                <Speichern />
                {auf !== 'neu' && (
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() =>
                      sichern(
                        l.filter((_, i) => i !== auf),
                        'Gelöscht.',
                      )
                    }
                  >
                    <Trash2 />
                    Löschen
                  </Button>
                )}
              </div>
            </Frageform>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
export function Produkte() {
  const { cfg, tu } = useApp(),
    [l, set] = useState(cfg.produkte.liste.map(p => ({ ...p, price: text(p.price) }))),
    an = (i, y) => set(l.map((p, j) => (j === i ? { ...p, ...y } : p))),
    gesichert = useOffen(l);
  const sichern = (an, ok) =>
    tu('cfg', { set: { produkte: { an, liste: l.map(p => ({ ...p, price: zahl(p.price) ?? NaN })) } } }, { ok }).then(
      r => {
        if (r) gesichert();
      },
    );
  return (
    <div className="grid gap-5">
      <Schalter
        hint="Kunden wählen beim Buchen dazu, was bereitliegen soll. Bezahlt wird bei dir."
        checked={cfg.produkte.an}
        onCheckedChange={v => sichern(v, v ? 'Artikel sind sichtbar.' : 'Artikel sind ausgeblendet.')}
      >
        Artikel zum Mitnehmen anbieten
      </Schalter>
      <Form onSubmit={() => sichern(cfg.produkte.an, 'Gespeichert.')}>
        {l.map((p, i) => (
          <div
            key={i}
            className="grid grid-cols-[auto_1fr_auto] items-center gap-2 border-b pb-3 sm:grid-cols-[auto_1fr_6rem_auto] sm:border-0 sm:pb-0"
          >
            <Symbolwahl wert={p.icon} onChange={icon => an(i, { icon })} />
            <Input
              aria-label="Artikel"
              placeholder="Artikel"
              value={p.name}
              onChange={e => an(i, { name: e.target.value })}
            />
            <Input
              className="max-sm:order-last max-sm:col-start-2"
              aria-label={`Preis ${p.name}`}
              placeholder={`Preis in ${waehrung(cfg.land)}`}
              inputMode="decimal"
              value={p.price}
              onChange={e => an(i, { price: e.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${p.name} löschen`}
              onClick={() => set(l.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => set([...l, { id: '', name: '', icon: 'package', price: '' }])}
        >
          <Plus />
          Artikel dazu
        </Button>
        <Speichern />
      </Form>
    </div>
  );
}
