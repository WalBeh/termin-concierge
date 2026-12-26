// Design, Farbe, Logo und Auftakt-Bilder der Kundenseite.
import { ImageUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { Slider } from '@/components/ui/slider';
import { toast } from '@/components/ui/sonner';
import { Feld } from '@/components/feld';
import { DESIGNS, designZu } from '@/designs';
import { fotoUrl, rechneFoto, rechneLogo } from '@/lib/bild';
import { farben } from '@/lib/look';
import { useOffen } from '@/lib/offen';
import { cn } from '@/lib/utils';
import { useApp } from './kern.js';
import { Symbolwahl } from './symbolwahl.jsx';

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
    farbzeit = useRef(null),
    setze = x => tu('cfg', { set: { look: x } }, { leise: true });
  useEffect(() => () => clearTimeout(farbzeit.current), []);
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
              onClick={() => {
                clearTimeout(farbzeit.current);
                setze({ farbe: f });
              }}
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
                clearTimeout(farbzeit.current);
                const farbe = e.target.value;
                farbzeit.current = setTimeout(() => setze({ farbe }), 350);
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
                await tu('logo', { daten: await rechneLogo(f) }, { ok: 'Logo gespeichert.' });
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
