// Kunden-Trefferliste und Kundenkarte für die telefonische Terminaufnahme.
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { K, T, alleN, kurz, now, tagKurz, useApp, wann } from './kern.js';
import { Rhythmus } from './merken.jsx';

const heisst = k => k.name || k.phone || 'Telefonkunde';

// Eine Zeile je Treffer, mit allem, woran man die richtige Person erkennt
export function Treffer({ k, onWahl }) {
  const text = [
    k.name && k.phone,
    k.kommt ? `kommt ${wann(k.kommt)}` : k.war && `zuletzt ${T.dateText(k.war.d)}`,
    k.gesperrt && 'online gesperrt',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Item asChild>
      <button type="button" onClick={onWahl}>
        <ItemContent>
          <ItemTitle className="break-words">{heisst(k)}</ItemTitle>
          {text && <ItemDescription className="break-words">{text}</ItemDescription>}
        </ItemContent>
        <ItemActions>
          <ChevronRight className="size-5 text-muted-foreground" />
        </ItemActions>
      </button>
    </Item>
  );
}

// Was man am Telefon über den Kunden wissen möchte. Ältere Termine sind gelöscht, das steht dann ehrlich da.
export function Karte({ k, svc, faellig, muster, onWeg }) {
  const oft = K.abstand(k, svc, now()),
    folgt = k.termine.some(b => b.svc === svc && T.active(b) && !K.besucht(b, now()));
  const { oeffne, tu } = useApp(),
    art = { req: 'Hat schon angefragt', vor: 'Vorschlag ist noch offen' }[k.kommt?.st] || 'Hat schon einen Termin';
  return (
    <section aria-label="Kunde" data-slot="kunde" className="grid gap-2 rounded-xl border bg-card px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="grid min-w-0">
          <b className="font-display text-lg leading-tight break-words">{heisst(k)}</b>
          {k.name && k.phone && <span className="text-muted-foreground tabular-nums">{k.phone}</span>}
        </div>
        <Button variant="ghost" size="sm" className="-mt-1.5 -mr-2" aria-label="Jemand anderer" onClick={onWeg}>
          Wechseln
        </Button>
      </div>
      <p>
        {k.vage && k.war ? (
          'Nur ein Vorname, ohne Nummer. Das können mehrere sein, deshalb schlägt die App keine Zeiten vor.'
        ) : k.war ? (
          <>
            Zuletzt da:{' '}
            <b className="font-medium">
              {T.DAYS[T.wd(k.war.d)]}, {T.dateText(k.war.d)}, {T.hm(k.war.s)} Uhr
            </b>
            , {k.war.sname || T.svc(k.war.svc)?.name}
          </>
        ) : (
          'In den letzten 30 Tagen nicht da. Ältere Besuche merkt sich die App nur mit Zustimmung.'
        )}
        {muster.length > 0 && (
          <>
            <br />
            Kommt meist: <b className="font-medium">{muster.join(', ')}</b>
          </>
        )}
        {oft && (
          <>
            <br />
            Kam zuletzt etwa {alleN(oft)}.
          </>
        )}
        {faellig && !folgt && (
          <>
            <br />
            {faellig.vorbei ? 'Fällig seit' : 'Wieder fällig um den'}{' '}
            <b className="font-medium">{T.dateText(faellig.am)}</b>, {alleN(faellig.takt)},{' '}
            {faellig.eigen ? 'so vereinbart' : 'wie beim Angebot üblich'}
          </>
        )}
      </p>
      {k.stamm && (
        <p className="text-sm text-muted-foreground">
          Zeiten gemerkt, zugestimmt am {tagKurz(k.stamm.seit)}.{' '}
          <Button
            variant="link"
            className="text-sm"
            onClick={() => tu('merkenWeg', { stamm: k.stamm.id }, { ok: 'Die gemerkten Zeiten sind gelöscht.' })}
          >
            Nicht mehr merken
          </Button>
        </p>
      )}
      {k.stamm && <Rhythmus key={k.stamm.id + svc} k={k.stamm} svc={svc} />}
      {k.notiz && <p className="text-sm break-words text-muted-foreground">Notiz: {k.notiz}</p>}
      {k.kommt && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-warnung-flaeche px-3 py-2 text-warnung">
          <span>
            <b className="font-semibold">{art}:</b> {kurz(k.kommt)}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="text-foreground"
            aria-label="Termin ansehen oder ändern"
            onClick={() => oeffne(k.kommt.id)}
          >
            Ändern
          </Button>
        </div>
      )}
      {(k.gefehlt > 0 || k.gesperrt) && (
        <p className="text-warnung">
          {[
            k.gefehlt > 0 && `${k.gefehlt === 1 ? 'Einmal' : `${k.gefehlt}-mal`} nicht gekommen.`,
            k.gesperrt &&
              `Online gesperrt${k.gesperrt.grund ? `: ${k.gesperrt.grund}` : ''}. Du selbst kannst eintragen.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
    </section>
  );
}
