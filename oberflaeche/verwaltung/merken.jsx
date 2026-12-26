// Zeiten merken: Nur wenn der Kunde Ja sagt, bleiben seine Zeiten länger als 30 Tage bekannt. Das Häkchen ist nie vorausgewählt.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Auswahl } from '@/components/ui/select';
import { Feld, Haken } from '@/components/feld';
import { K, T, alleN, tagKurz, useApp } from './kern.js';
// Der mit dem Kunden vereinbarte Rhythmus für ein Angebot. Ohne eigenen gilt der des Angebots. k: der gemerkte Kunde
export function Rhythmus({ k, svc }) {
  const { tu } = useApp(),
    [x, setX] = useState(null),
    s = T.svc(svc),
    r = s && K.rhythmus({ stamm: k }, s);
  if (!s) return null;
  if (k.v !== 2)
    return (
      <p className="text-sm text-muted-foreground">
        Neu: Du kannst dir auch einen eigenen Rhythmus merken. Frag vorher noch einmal, denn dann bleiben der letzte
        Besuch je Angebot und der Rhythmus gespeichert, bei langem Rhythmus bis 3 Monate nach dem passenden Tag.{' '}
        <Button
          variant="link"
          className="text-sm"
          onClick={() => tu('merkenNeu', { stamm: k.id }, { ok: 'Die neue Zustimmung ist gespeichert.' })}
        >
          Hat zugestimmt
        </Button>
      </p>
    );
  const neu = x && { n: +x.n, e: x.e },
    gut = neu && T.rhythmusOk(neu),
    sichern = async takt => {
      if (
        await tu(
          'stammTakt',
          { stamm: k.id, svc, takt },
          { ok: takt ? 'Der Rhythmus ist gemerkt.' : 'Es gilt wieder der Rhythmus des Angebots.' },
        )
      )
        setX(null);
    };
  if (!x)
    return (
      <p className="text-sm text-muted-foreground">
        {s.name}:{' '}
        {r ? `${alleN(r.takt)}, ${r.eigen ? 'mit dem Kunden vereinbart' : 'wie beim Angebot üblich'}` : 'kein Rhythmus'}
        .{' '}
        <Button
          variant="link"
          className="text-sm"
          aria-label={`Rhythmus für ${s.name} ändern`}
          onClick={() => setX(r?.takt || { n: 5, e: 'w' })}
        >
          Ändern
        </Button>
      </p>
    );
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[6rem_1fr] items-end gap-3">
        <Feld
          label="Kommt alle"
          inputMode="numeric"
          maxLength={2}
          value={String(x.n)}
          onChange={n => setX({ ...x, n: n.replace(/\D/g, '') })}
        />
        <Auswahl
          aria-label="Einheit"
          className="w-full"
          list={[
            ['t', 'Tage'],
            ['w', 'Wochen'],
            ['m', 'Monate'],
          ]}
          value={x.e}
          onChange={e => setX({ ...x, e })}
        />
      </div>
      {!gut && (
        <p className="text-sm text-warnung">Möglich sind 7 bis 90 Tage, 1 bis 52 Wochen oder 1 bis 24 Monate.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!gut} onClick={() => sichern(neu)}>
          Speichern
        </Button>
        {r?.eigen && (
          <Button size="sm" variant="outline" onClick={() => sichern(null)}>
            Wie beim Angebot
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setX(null)}>
          Abbrechen
        </Button>
      </div>
    </div>
  );
}
export function Merken({ b }) {
  const { stamm, tu } = useApp();
  if (!b.phone || !T.phoneOk(b.phone) || !b.name || b.name === 'Telefonkunde') return null;
  const k = K.stammVon(b, stamm),
    andere = k ? [] : stamm.filter(x => T.phoneKey(x.phone) === T.phoneKey(b.phone)).map(x => x.name),
    vorname = b.name.split(' ')[0];
  return (
    <div className="grid gap-2 rounded-lg border px-4 py-3">
      <Haken
        checked={!!k}
        onChange={an =>
          tu(an ? 'merken' : 'merkenWeg', an ? { id: b.id } : { stamm: k.id }, {
            ok: an ? 'Die Zeiten werden gemerkt.' : 'Die gemerkten Zeiten sind gelöscht.',
          })
        }
      >
        <b className="font-medium">Zeiten merken</b>
        <span className="block text-sm text-muted-foreground">
          {k
            ? `${vorname} hat am ${tagKurz(k.seit)} zugestimmt. Häkchen weg heißt: gleich löschen.`
            : `Nur wenn ${vorname} Ja sagt. Frag zum Beispiel: „Darf ich mir merken, wann du gern kommst?“ Name, Nummer, Sprache, übliche Zeiten, letzter Besuch und Rhythmus je Angebot bleiben dann bis 12 Monate nach dem letzten Besuch, bei längerem Rhythmus bis 3 Monate nach dem passenden Tag.`}
          {andere.length > 0 &&
            ` Unter dieser Nummer schon gemerkt: ${andere.join(', ')}. Dieses Häkchen gilt nur für ${b.name}.`}
        </span>
      </Haken>
      {k && <Rhythmus k={k} svc={b.svc} />}
    </div>
  );
}
