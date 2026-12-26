import { CalendarClock, Check, ClockPlus, MapPin, Package, RotateCcw, Trash2, UserX, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Flagge } from '@/components/piktogramm';
import { geld } from '@/lib/utils';
import { Absagen } from './absagen.jsx';
import { ConciergeTermin } from './concierge.jsx';
import {
  K,
  KIND,
  N,
  POST,
  T,
  antwortBis,
  dauer,
  nichtDa,
  now,
  preis,
  regel,
  rhythmus,
  takt,
  useApp,
  vonSelbst,
  wann,
} from './kern.js';
import { Fehlt, Frueher, GEKLAERT, KontaktAufnehmen, Mitteilen, Wege, wege } from './nachricht.jsx';
import { Merken } from './merken.jsx';
import { Reservieren } from './reservieren.jsx';
import { KundeLoeschen } from './loeschen.jsx';
import { SperrKnopf } from './sperre.jsx';
import { Verlaengern } from './verlaengern.jsx';
import { VEREINBART } from '#/zustand.js';
const STAND = {
  offen: 'noch offen',
  auf: 'WhatsApp oder SMS geöffnet',
  auto: 'automatisch verschickt',
  weg: 'nicht nötig',
};
// Bei E-Mails steht hier, was Resend gemeldet hat, solange nicht von Hand geschrieben wurde
const standText = (b, k, v) => {
  const p = b.post?.[k];
  return p && v === 'auto' ? POST[p.st] : p?.st === 'nicht' && v === 'offen' ? `${POST.nicht}, noch offen` : STAND[v];
};
export function TerminBlatt({ id, onZu, onWieder, setTag }) {
  const { rows, tu, cfg, on, sprachen, stamm } = useApp(),
    b = rows.find(x => x.id === id),
    [neu, setNeu] = useState(false),
    [verschoben, setVerschoben] = useState(false),
    [ab, setAb] = useState(false),
    [lang, setLang] = useState(false),
    [weg, setWeg] = useState(false),
    [text, setText] = useState(''),
    [notiz, setNotiz] = useState(b?.notiz || ''),
    n = now();
  // Der Termin kann verschwinden, während er offen ist, zum Beispiel durch „Rückgängig“ an einem zweiten Gerät. Alle Hooks stehen deshalb vor dem return.
  const laeuft = useRef(false),
    auf = useRef(Date.now()),
    da = !!b;
  useEffect(() => {
    if (!da) onZu();
  }, [da]);
  if (!b) return null;
  const wieder = K.stammVon(b, stamm)?.je?.[b.svc]?.takt || rhythmus(b.svc); // der vereinbarte Rhythmus geht vor
  const zu = () => {
      onZu();
      setNeu(false);
      setText('');
    },
    priv = b.src === 'priv',
    begonnen = b.d < n.d || (b.d === n.d && b.s <= n.m);
  // Nur wenn es geklappt hat, geht das Blatt zu und es geht weiter. Sonst steht der Fehler da und man kann es noch einmal versuchen. Ein zweiter Tipp zählt nicht,
  // auch nicht der eines Doppeltipps im Kalender, der gleich nach dem Öffnen auf einen Knopf hier fällt.
  const mach = async (op, x, o) => {
    if (laeuft.current || Date.now() - auf.current < 500) return false;
    laeuft.current = true;
    try {
      const r = await tu(op, { id: b.id, ...x }, o);
      if (r) zu();
      return !!r;
    } finally {
      laeuft.current = false;
    }
  };
  // Danach gleich fragen, ob der Kunde es schon weiß. Geht die Nachricht von selbst raus oder fehlt die Nummer, ist nichts mehr zu fragen.
  const verschiebe = async x => {
    if (!(await tu('move', { id: b.id, d: x.d, s: x.s }, { ok: `${b.name} ist jetzt ${wann(x)}.` }))) return;
    setTag(x.d);
    if (!b.phone || vonSelbst(on, b, 'verschoben')) zu();
    else {
      setNeu(false);
      setText('');
      setVerschoben(true);
    }
  };
  const l = neu
      ? T.quick(rows, T.span(b), n, T.parse(text, n), 7, b.id, regel(b))
          .list.filter(x => !(x.d === b.d && x.s === b.s))
          .slice(0, 6)
      : [],
    offen = Object.keys(KIND).filter(k => b.msg?.[k] === 'offen');
  const fehler =
    b.st === 'req'
      ? nichtDa(b)
      : offen.map(k => nichtDa(b, k)).find(Boolean) || (b.mailTot && VEREINBART.includes(b.st) ? nichtDa(b, '') : '');
  return (
    <Sheet open onOpenChange={v => !v && zu()}>
      <SheetContent
        title={
          weg
            ? `Daten von ${b.name} löschen`
            : lang
              ? `${b.name} verlängern`
              : !ab
                ? b.name
                : b.st === 'vor'
                  ? `Vorschlag für ${b.name} ändern`
                  : `${b.name} absagen`
        }
        description={`${wann(b)}${priv ? '' : `, ${b.sname}, ${dauer(b.dur)}`}`}
      >
        {weg ? (
          <KundeLoeschen b={b} onZu={zu} onZurueck={() => setWeg(false)} />
        ) : ab && VEREINBART.includes(b.st) ? (
          <Absagen b={b} onZu={zu} onZurueck={() => setAb(false)} setTag={setTag} />
        ) : lang && b.st === 'ok' ? (
          <Verlaengern b={b} onZurueck={() => setLang(false)} />
        ) : priv && b.st === 'off' ? (
          <>
            <p>Die Zeit ist wieder frei.</p>
            <Frueher d={b.d} s={b.s} />
          </>
        ) : neu ? (
          <>
            <Input
              autoFocus
              autoComplete="off"
              aria-label="Neue Wunschzeit"
              placeholder="z. B. nächste Woche ab 14 Uhr"
              value={text}
              onChange={e => setText(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-2">
              {l.map(x => (
                <Button
                  key={x.d + x.s}
                  variant="outline"
                  className="h-auto flex-col gap-0 py-2.5"
                  onClick={() => verschiebe(x)}
                >
                  <span className="font-display text-2xl leading-tight font-bold tabular-nums">{T.hm(x.s)}</span>
                  <span className="text-sm font-medium">
                    {T.dayShort(x.d)}, {T.dateText(x.d)}
                  </span>
                </Button>
              ))}
            </div>
            <Button variant="ghost" onClick={() => setNeu(false)}>
              Zurück
            </Button>
          </>
        ) : verschoben && b.st === 'ok' && b.msg?.verschoben === 'offen' ? (
          <>
            <div className="rounded-xl bg-gut-flaeche p-4 text-gut">
              <b className="font-display text-xl">Ist verschoben</b>
              <p>
                {wann(b)}, {b.sname}
              </p>
            </div>
            <Mitteilen b={b} kind="verschoben" titel="Kennt der Kunde die neue Zeit?" onFertig={zu} />
            <Button variant="ghost" onClick={zu}>
              Später
            </Button>
          </>
        ) : priv ? (
          <>
            <Reservieren
              b={b}
              onFertig={d => {
                zu();
                setTag(d);
              }}
            />
            {b.serie && (
              <p className="text-sm text-muted-foreground">
                Das wiederholt sich. Änderungen gelten nur für diesen Tag.
              </p>
            )}
            <div className="grid gap-2 border-t pt-4">
              <Button
                variant="outline"
                onClick={() =>
                  b.abs
                    ? tu('blockWeg', { id: b.id }, { ok: 'Wieder frei.' })
                    : mach('blockWeg', {}, { ok: 'Wieder frei.' })
                }
              >
                <Trash2 />
                {b.serie ? 'Nur diesen Tag freigeben' : 'Zeit wieder freigeben'}
              </Button>
              {b.serie && (
                <Button
                  variant="outline"
                  onClick={() => mach('blockWeg', { alle: true }, { ok: 'Ab hier wieder frei.' })}
                >
                  <Trash2 />
                  Diesen und alle folgenden freigeben
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            {b.phone && <KontaktAufnehmen b={b} />}
            <p>
              {b.src === 'tel' ? 'Von dir eingetragen' : 'Online gebucht'}
              {b.pay
                ? `, ${geld(b.amount, cfg.land)} ${b.pay === 'voucher' ? 'mit Gutschein' : 'angezahlt'}`
                : ''}. {preis(b, cfg.land) && `Preis: ${preis(b, cfg.land)}.`}
              {b.wait && ' Möchte gern früher kommen.'}
              {b.email && (
                <>
                  <br />
                  {b.email}
                </>
              )}
              {b.wieder && (
                <>
                  <br />
                  Möchte per E-Mail an den nächsten Termin erinnert werden
                  {b.wieder.email !== b.email && `: ${b.wieder.email}`}
                </>
              )}
            </p>
            {(b.adr || b.felder || b.prod) && (
              <dl className="grid gap-2 rounded-lg border px-4 py-3">
                {b.adr && (
                  <div className="flex gap-2">
                    <dt>
                      <MapPin className="mt-0.5 size-5 text-muted-foreground" />
                      <span className="sr-only">Adresse</span>
                    </dt>
                    <dd>
                      <a
                        className="text"
                        target="_blank"
                        rel="noopener"
                        href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.adr)}
                      >
                        {b.adr}
                      </a>
                    </dd>
                  </div>
                )}
                {b.felder?.map(f => (
                  <div key={f.label}>
                    <dt className="text-sm text-muted-foreground">{f.label}</dt>
                    <dd className="break-words">{f.wert}</dd>
                  </div>
                ))}
                {b.prod && (
                  <div className="flex gap-2">
                    <dt>
                      <Package className="mt-0.5 size-5 text-muted-foreground" />
                      <span className="sr-only">Artikel zum Mitnehmen</span>
                    </dt>
                    <dd>{b.prod.map(p => `${p.n} × ${p.name} (${geld(p.n * p.price, cfg.land)})`).join(', ')}</dd>
                  </div>
                )}
              </dl>
            )}
            {b.err && <p className="text-warnung">{b.err}</p>}
            {b.st === 'req' && b.until && (
              <p data-slot="frist" className="text-muted-foreground">
                Antworte bis {antwortBis(b)}. Sonst wird die Zeit wieder frei.
              </p>
            )}
            {b.st === 'off' && b.end?.by === 'frist' && (
              <p className="text-warnung">Die Anfrage ist abgelaufen. Die Zeit ist wieder frei.</p>
            )}
            {b.st === 'req' && (
              <div className="grid gap-2">
                <Fehlt b={b} nachtragen />
                {vonSelbst(on, b, 'steht') ? (
                  <Button
                    size="lg"
                    onClick={() => mach('confirm', {}, { ok: 'Bestätigt. Die Nachricht geht von selbst raus.' })}
                  >
                    <Check />
                    Bestätigen
                  </Button>
                ) : (
                  wege(b).length > 0 && (
                    <>
                      <b className="font-medium">Bestätigen und schreiben per</b>
                      <Wege label="Bestätigen und schreiben" b={b} kind="steht" vorher="confirm" />
                    </>
                  )
                )}
                <Button variant="outline" onClick={() => mach('confirm', { ohne: true }, { ok: 'Bestätigt.' })}>
                  <Check />
                  Ohne Nachricht bestätigen
                </Button>
                <Button
                  variant="outline"
                  onClick={() => mach('cancel', {}, { ok: 'Abgelehnt. Die Zeit ist wieder frei.' })}
                >
                  <XCircle />
                  Ablehnen
                </Button>
              </div>
            )}
            {b.st === 'verify' && (
              <p className="text-muted-foreground">
                Der Kunde muss noch auf den Link in seiner Nachricht tippen. Sonst wird die Zeit nach 30 Minuten wieder
                frei.{b.post?.bestaetigen && ` ${POST[b.post.bestaetigen.st]}.`}
              </p>
            )}
            {b.st === 'pay' && <p className="text-muted-foreground">Der Kunde ist gerade bei der Zahlung.</p>}
            {b.phone && Object.keys(b.msg || {}).some(k => KIND[k]) && (
              <dl className="grid gap-1 rounded-lg bg-muted px-4 py-3">
                {Object.entries(b.msg)
                  .filter(([k]) => KIND[k])
                  .map(([k, v]) => (
                    <div key={k} className="flex flex-wrap justify-between gap-x-3">
                      <dt>{KIND[k]}</dt>
                      <dd className={v === 'offen' ? 'font-semibold text-warnung' : 'text-muted-foreground'}>
                        {standText(b, k, v)}
                        {v === 'weg' && b.st === 'ok' && GEKLAERT.includes(k) && wege(b).length > 0 && (
                          <Button
                            variant="link"
                            size="sm"
                            className="h-auto px-0 pl-2"
                            onClick={() =>
                              tu('mark', { id: b.id, kind: k, how: 'offen' }, { ok: 'Jetzt kannst du schreiben.' })
                            }
                          >
                            Doch schreiben
                          </Button>
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
            {Object.entries(b.msg || {}).some(
              ([k, v]) => v === 'auto' && KIND[k] && ['da', 'spaeter'].includes(b.post?.[k]?.st),
            ) && (
              <p className="-mt-2 text-sm text-muted-foreground">
                {Object.entries(b.msg).some(([k, v]) => v === 'auto' && b.post?.[k]?.st === 'spaeter')
                  ? 'Verzögert heißt: Das Postfach nimmt gerade nichts an, Resend versucht es weiter. Eilt es, ruf an.'
                  : 'Zugestellt heißt: Der Mailserver des Kunden hat sie angenommen. Sie kann trotzdem im Spam liegen oder ungelesen sein.'}
              </p>
            )}
            {fehler && (
              <p data-slot="nicht-da" className="break-words text-warnung">
                {fehler}
              </p>
            )}
            {fehler &&
              b.st !== 'req' &&
              !offen.some(k => GEKLAERT.includes(k) && b.st === 'ok') &&
              VEREINBART.includes(b.st) && <Fehlt b={b} />}
            {offen.map(k =>
              GEKLAERT.includes(k) && b.st === 'ok' ? (
                <Mitteilen key={k} b={b} kind={k} titel={KIND[k]} />
              ) : (
                wege(b).length > 0 && (
                  <div key={k} className="grid gap-2">
                    <b className="font-medium">{KIND[k]} per</b>
                    <Wege label={KIND[k]} b={b} kind={k} />
                  </div>
                )
              ),
            )}
            {b.st === 'vor' && (
              <>
                <p className="rounded-lg bg-warnung-flaeche px-4 py-3 text-warnung">
                  <b>{b.msg?.vorschlag === 'offen' ? 'Der Kunde weiß noch nichts.' : 'Wartet auf Antwort.'}</b> Der
                  Termin am {wann(b.alt)} ist abgesagt, diese Zeit ist als Ersatz vorgeschlagen und reserviert
                  {b.msg?.vorschlag === 'offen' ? '.' : ` bis ${N.bis(b.until, { 'zeit.uhr': '{zeit} Uhr' }, 'de')}.`}
                </p>
                <div className="grid gap-2">
                  <Button
                    variant="outline"
                    onClick={() => mach('move', { d: b.d, s: b.s, tel: true }, { ok: `${b.name} kommt ${wann(b)}.` })}
                  >
                    <Check />
                    Am Telefon zugesagt
                  </Button>
                  <Button variant="outline" onClick={() => setAb(true)}>
                    <CalendarClock />
                    Vorschlag ändern oder absagen
                  </Button>
                </div>
              </>
            )}
            <ConciergeTermin b={b} />
            {b.st === 'ok' && (
              <div className="grid gap-2">
                {b.d >= n.d && (
                  <Button variant="outline" className={begonnen ? 'order-last' : ''} onClick={() => setLang(true)}>
                    <ClockPlus />
                    Verlängern
                  </Button>
                )}
                {begonnen ? (
                  <>
                    <Button onClick={() => mach('done', {}, { ok: 'Erledigt.' })}>
                      <Check />
                      Fertig
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (await mach('done', {}, { leise: true })) onWieder(b, wieder);
                      }}
                    >
                      <RotateCcw />
                      Fertig, wieder in {takt(wieder)}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => mach('noshow', {}, { ok: 'Vermerkt. Die restliche Zeit ist wieder frei.' })}
                    >
                      <UserX />
                      Nicht gekommen
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => setNeu(true)}>
                      <CalendarClock />
                      Verschieben
                    </Button>
                    <Button variant="outline" onClick={() => setAb(true)}>
                      <XCircle />
                      Absagen
                    </Button>
                  </>
                )}
              </div>
            )}
            {!priv && (
              <div className="grid gap-1.5">
                <Textarea
                  className="min-h-16"
                  aria-label="Eigene Notiz"
                  placeholder="Eigene Notiz, die nur du siehst"
                  maxLength={300}
                  value={notiz}
                  onChange={e => setNotiz(e.target.value)}
                />
                {notiz !== (b.notiz || '') && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="justify-self-start"
                    onClick={() => tu('notiz', { id: b.id, notiz }, { ok: 'Notiz gespeichert.' })}
                  >
                    Notiz speichern
                  </Button>
                )}
              </div>
            )}
            {b.phone && b.st !== 'off' && cfg.sprachen.an.length > 1 && (
              <div className="flex items-center justify-between gap-3">
                <span id="spr">Nachrichten auf</span>
                <ToggleGroup
                  type="single"
                  aria-labelledby="spr"
                  value={b.lang}
                  onValueChange={v => v && tu('lang', { id: b.id, lang: v }, { leise: true })}
                >
                  {sprachen
                    .filter(s => cfg.sprachen.an.includes(s.code))
                    .map(s => (
                      <ToggleGroupItem key={s.code} value={s.code} aria-label={s.name} title={s.name}>
                        <Flagge code={s.flagge} className="size-6" />
                      </ToggleGroupItem>
                    ))}
                </ToggleGroup>
              </div>
            )}
            <Merken b={b} />
            <SperrKnopf b={b} />
            <Button
              variant="ghost"
              size="sm"
              className="-mt-2 justify-self-start text-muted-foreground"
              onClick={() => setWeg(true)}
            >
              <Trash2 />
              Kundendaten löschen
            </Button>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
