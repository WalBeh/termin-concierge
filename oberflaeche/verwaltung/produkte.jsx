// Artikel zum Mitnehmen (im Code „produkte“): Kunden wählen sie beim Buchen dazu.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Schalter } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { preisText, preisZahl, waehrung } from '@/lib/utils';
import { useApp } from './kern.js';
import { Symbolwahl } from './symbolwahl.jsx';
import { Form, Speichern } from './teile.jsx';

export function Produkte() {
  const { cfg, tu } = useApp(),
    naechsterKey = useRef(0),
    gesendet = useRef(null),
    neuKey = () => `_neu_${++naechsterKey.current}`,
    [l, set] = useState(() => cfg.produkte.liste.map(p => ({ ...p, _k: p.id || neuKey(), price: preisText(p.price) }))),
    an = (k, y) => set(l.map(p => (p._k === k ? { ...p, ...y } : p))),
    gesichert = useOffen(l.map(({ name, icon, price }) => [name, icon, price]));

  // Übernimmt nur die vom Server neu vergebenen IDs passend zum gespeicherten Stand; _k und eingetippte Preis-Schreibweisen (z. B. „16,50“) bleiben unberührt.
  useEffect(() => {
    const w = gesendet.current,
      srv = cfg.produkte.liste;
    if (!w || srv.length !== w.length) return;
    if (!srv.every((p, i) => p.name === w[i].name && p.price === w[i].price)) return;
    gesendet.current = null;
    const idZuKey = new Map(w.map((g, i) => [g._k, srv[i].id]));
    set(alt => alt.map(p => (!p.id && idZuKey.has(p._k) ? { ...p, id: idZuKey.get(p._k) } : p)));
  }, [cfg.produkte.liste]);

  const sichern = async (ein, ok) => {
    const liste = l.map(({ _k, ...p }) => ({ ...p, price: preisZahl(p.price) }));
    gesendet.current = l.map((p, i) => ({
      _k: p._k,
      name: p.name.trim(),
      price: Math.round((liste[i].price ?? NaN) * 100) / 100,
    }));
    const r = await tu('cfg', { set: { produkte: { an: ein, liste } } }, { ok });
    if (r) gesichert();
    else gesendet.current = null;
  };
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
        {l.map(p => (
          <div
            key={p._k}
            className="grid grid-cols-[auto_1fr_auto] items-center gap-2 border-b pb-3 sm:grid-cols-[auto_1fr_6rem_auto] sm:border-0 sm:pb-0"
          >
            <Symbolwahl wert={p.icon} onChange={icon => an(p._k, { icon })} />
            <Input
              aria-label="Artikel"
              placeholder="Artikel"
              value={p.name}
              onChange={e => an(p._k, { name: e.target.value })}
            />
            <Input
              className="max-sm:order-last max-sm:col-start-2"
              aria-label={`Preis ${p.name}`}
              placeholder={`Preis in ${waehrung(cfg.land)}`}
              inputMode="decimal"
              value={p.price}
              onChange={e => an(p._k, { price: e.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${p.name} löschen`}
              onClick={() => set(l.filter(x => x._k !== p._k))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => set([...l, { _k: neuKey(), id: '', name: '', icon: 'package', price: '' }])}
        >
          <Plus />
          Artikel dazu
        </Button>
        <Speichern />
      </Form>
    </div>
  );
}
