// Zeiten merken: Nur wenn der Kunde Ja sagt, bleiben seine Zeiten länger als 30 Tage bekannt. Das Häkchen ist nie vorausgewählt.
import { Haken } from '@/components/feld';
import { K, T, tagKurz, useApp } from './kern.js';
export function Merken({ b }) {
  const { stamm, tu } = useApp(); if (!b.phone || !T.phoneOk(b.phone) || !b.name || b.name === 'Telefonkunde') return null;
  const k = K.stammVon(b, stamm), andere = k ? [] : stamm.filter(x => T.phoneKey(x.phone) === T.phoneKey(b.phone)).map(x => x.name), vorname = b.name.split(' ')[0];
  return <div className="rounded-lg border px-4 py-3"><Haken checked={!!k} onChange={an => tu(an ? 'merken' : 'merkenWeg', an ? { id: b.id } : { stamm: k.id }, { ok: an ? 'Die Zeiten werden gemerkt.' : 'Die gemerkten Zeiten sind gelöscht.' })}><b className="font-medium">Zeiten merken</b>
    <span className="block text-sm text-muted-foreground">{k ? `${vorname} hat am ${tagKurz(k.seit)} zugestimmt. Häkchen weg heißt: gleich löschen.` : `Nur wenn ${vorname} Ja sagt. Frag zum Beispiel: „Darf ich mir merken, wann du gern kommst?“ Name, Nummer, Sprache, letzter Besuch und übliche Zeiten bleiben dann bis 12 Monate nach dem letzten Besuch.`}{andere.length > 0 && ` Unter dieser Nummer schon gemerkt: ${andere.join(', ')}. Dieses Häkchen gilt nur für ${b.name}.`}</span></Haken></div>;
}
