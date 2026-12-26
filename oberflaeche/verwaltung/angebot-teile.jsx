// Einzelne Abschnitte für das Anlegen und Ändern eines Angebots: Zeitraum/Pause, Wiederkommen und Bild.
import { ImageUp } from 'lucide-react';
import { useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Auswahl } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { toast } from '@/components/ui/sonner';
import { Feld, Haken, Schalter } from '@/components/feld';
import { Zeitraum } from '@/components/zeitraum';
import { bildUrl, oeffneBild } from '@/lib/bild';
import { T, now, tagKurz, useApp } from './kern.js';
import { IM_KALENDER } from '#/zustand.js';

export const ORTE = [
  ['hier', 'Bei dir vor Ort'],
  ['kunde', 'Beim Kunden, mit Adresse'],
  ['online', 'Online'],
];

export const EINHEITEN = [
  ['t', 'Tage'],
  ['w', 'Wochen'],
  ['m', 'Monate'],
];

// Wann Kunden die Leistung buchen können: Schalter mit Datum zum Wiedereinschalten und freiwilliger Zeitraum
export function Verfuegbar({ x, set }) {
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
export function Wiederkommen({ x, set, fehler }) {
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
export function Bildwahl({ x, foto, setFoto, onWeg }) {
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
          style={foto ? { objectPosition: `${foto.pos}% ${foto.pos}%` } : undefined}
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
