// Eigene Zeiten: ein Zahnarzttermin, ein freier Nachmittag, jeden Montag Büro. Kunden sehen nur, dass belegt ist.
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Feld, Schalter } from '@/components/feld';
import { Zeitraum } from '@/components/zeitraum';
import { T, dauer, now, useApp, wann } from './kern.js';
const WOFUER = ['Privat', 'Büro', 'Arzttermin', 'Fortbildung'],
  VIERTEL = Array.from({ length: 97 }, (_, i) => i * 15);
const zeiten = (x, von, bis) =>
  [...new Set([...VIERTEL.filter(m => m >= von && m <= bis), x])].sort((a, b) => a - b).map(m => [m, T.hm(m)]);
const MEHR = Object.fromEntries([
  [0, 'Nein'],
  [1, 'Jede Woche'],
  [2, 'Alle 2 Wochen'],
  [4, 'Alle 4 Wochen'],
]);

// b: eine bestehende eigene Zeit ändern. start: { d, s } aus einer angetippten Lücke
export function Reservieren({ b, start, tag, onFertig }) {
  const { rows, tu, oeffne } = useApp(),
    n = now(),
    d0 = b?.d || start?.d || (tag >= n.d ? tag : n.d),
    offen = T.OPEN[T.wd(d0)] || [540, 1020];
  const s0 = b?.s ?? start?.s ?? (d0 === n.d ? Math.min(1380, Math.max(offen[0], Math.ceil(n.m / 15) * 15)) : offen[0]);
  const [w, setW] = useState({
      from: d0,
      to: d0,
      s: s0,
      e: b ? b.s + b.dur : Math.min(1440, s0 + 60),
      titel: b?.name === 'Gesperrt' ? '' : b?.name || '',
      wdh: 0,
      monate: 6,
      voll: b ? !!b.voll : true,
    }),
    set = x => setW(o => ({ ...o, ...x }));
  const tage = Array.from({ length: Math.min(60, T.diff(w.from, w.to) + 1) }, (_, i) => T.add(w.from, i)),
    trifft = rows.filter(
      x => T.active(x) && x.src !== 'priv' && tage.includes(x.d) && x.s < w.e && x.s + T.span(x) > w.s,
    );
  const o = T.OPEN[T.wd(w.from)] || offen,
    mitte = o[2] ?? 720,
    teile = [
      ['Vormittag', o[0], mitte],
      ['Nachmittag', o[3] ?? mitte, o[1]],
      ['Ganzer Tag', o[0], o[1]],
    ].filter(x => x[2] > x[1]);
  const vorbei = w.from === n.d && w.e <= n.m;
  async function los(e) {
    e.preventDefault();
    const r = await tu(
      'block',
      { ...(b ? { id: b.id } : {}), ...w },
      {
        ok: b ? 'Geändert.' : `${w.titel.trim() || 'Privat'}: ${wann({ d: w.from, s: w.s })} ist für dich reserviert.`,
      },
    );
    if (r) onFertig?.(w.from);
  }
  return (
    <form onSubmit={los} className="grid gap-4">
      <div className="grid gap-2">
        <Feld
          label="Wofür"
          zusatz="freiwillig"
          hint="Das siehst nur du. Für Kunden ist die Zeit einfach belegt."
          maxLength={60}
          autoComplete="off"
          placeholder="z. B. Zahnarzt"
          value={w.titel}
          onChange={titel => set({ titel })}
        />
        <div className="flex flex-wrap gap-2">
          {WOFUER.map(x => (
            <Button
              key={x}
              size="sm"
              variant={w.titel === x ? 'default' : 'outline'}
              aria-pressed={w.titel === x}
              onClick={() => set({ titel: w.titel === x ? '' : x })}
            >
              {x}
            </Button>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5">
        <span className="font-medium">{b ? 'Tag' : 'Tag oder mehrere Tage'}</span>
        <Zeitraum einzeln={!!b} from={w.from} to={w.to} min={n.d} onChange={set} aria-label="Tag wählen" />
      </div>
      <div className="grid gap-2">
        <div className="grid grid-cols-2 gap-3">
          <Feld
            label="Von"
            liste={zeiten(w.s, 0, 1425)}
            value={w.s}
            onChange={s => set({ s, e: s < w.e ? w.e : Math.min(1440, s + 60) })}
          />
          <Feld label="Bis" liste={zeiten(w.e, w.s + 5, 1440)} value={w.e} onChange={e => set({ e })} />
        </div>
        <div className="flex flex-wrap gap-2">
          {teile.map(([t, s, e]) => (
            <Button
              key={t}
              size="sm"
              variant={w.s === s && w.e === e ? 'default' : 'outline'}
              aria-pressed={w.s === s && w.e === e}
              onClick={() => set({ s, e })}
            >
              {t}
            </Button>
          ))}
        </div>
      </div>
      {!b && (
        <div className="grid grid-cols-2 gap-3">
          <Feld
            label="Wiederholen"
            liste={Object.entries(MEHR).map(([k, v]) => [+k, v])}
            value={w.wdh}
            onChange={wdh => set({ wdh })}
          />
          {w.wdh > 0 && (
            <Feld
              label="Wie lange"
              liste={[
                [3, '3 Monate'],
                [6, '6 Monate'],
                [12, '1 Jahr'],
              ]}
              value={w.monate}
              onChange={monate => set({ monate })}
            />
          )}
        </div>
      )}
      {T.cfg.plaetze > 1 && (
        <Schalter
          checked={w.voll}
          onCheckedChange={voll => set({ voll })}
          hint={w.voll ? 'In dieser Zeit kann niemand buchen.' : 'Nur ein Platz ist belegt.'}
        >
          Alle Plätze sperren
        </Schalter>
      )}
      {trifft.length > 0 && (
        <Alert variant="warnung">
          <AlertDescription>
            <b>{trifft.length === 1 ? 'Ein Termin liegt' : trifft.length + ' Termine liegen'} in dieser Zeit.</b> Sie
            bleiben stehen, bis du sie verschiebst oder absagst.
            <div className="mt-1 grid justify-items-start">
              {trifft.slice(0, 4).map(x => (
                <Button key={x.id} variant="link" className="min-h-9 text-current" onClick={() => oeffne(x.id)}>
                  {x.name || 'Jemand bucht gerade'}, {wann(x)}
                  {x.st === 'vor' && ' (Vorschlag)'}
                </Button>
              ))}
            </div>
          </AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={vorbei}>
        <Lock />
        {vorbei
          ? 'Diese Zeit ist schon vorbei'
          : b
            ? 'Speichern'
            : `${dauer(w.e - w.s)}${tage.length > 1 ? ' an ' + tage.length + ' Tagen' : ''} reservieren`}
      </Button>
    </form>
  );
}
