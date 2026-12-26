// Ein Kunde möchte, dass seine Daten gelöscht werden: erst zeigen, was da ist, dann endgültig löschen.
import { ChevronRight, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { Skeleton } from '@/components/ui/skeleton';
import { Feld, Haken } from '@/components/feld';
import { K, T, alleN, useApp, wann } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const STAND = {
  req: 'Anfrage',
  verify: 'noch nicht bestätigt',
  pay: 'zahlt gerade',
  vor: 'Vorschlag offen',
  done: 'erledigt',
  no: 'nicht gekommen',
  off: 'abgesagt',
};
const termine = n => (n === 1 ? '1 Termin' : `${n} Termine`);

// Was nicht zur gewählten Person gehört: Hängen an einer Nummer oder E-Mail mehrere Namen, ist nur diese eine Person vorausgewählt.
const fremd = (r, name) => {
  const ich = K.kennung(name),
    alle = [...r.termine, ...r.erinnerungen.filter(w => w.stamm)];
  if (new Set(alle.map(t => K.kennung(t.name))).size < 2) return [];
  const mein = new Set(alle.filter(t => K.kennung(t.name) === ich).map(t => t.id));
  return [...r.termine, ...r.erinnerungen].filter(t => !mein.has(t.id) && !mein.has(t.termin)).map(t => t.id);
};
// b: der Termin, aus dem heraus gelöscht wird. wer: der in den Einstellungen gewählte Kunde.
export function KundeLoeschen({ b, wer = { id: b.id }, name = b?.name, onZu, onZurueck }) {
  const { tu } = useApp(),
    [da, setDa] = useState(null),
    [aus, setAus] = useState([]),
    [entsperren, setEnt] = useState(false);
  const suche = async () => {
    const r = await tu('kundeSuche', wer, { leise: true, ohne: true });
    if (r) {
      setDa(r);
      setAus(fremd(r, name));
    } else onZurueck();
  };
  useEffect(() => {
    suche();
  }, []);
  if (!da) return <Skeleton className="h-40" />;
  const zurueck = (
    <Button variant="ghost" onClick={onZurueck}>
      Zurück
    </Button>
  );
  if (!da.termine.length && !da.erinnerungen.length && !da.sperren.length)
    return (
      <>
        <p>Zu diesen Angaben ist nichts gespeichert.</p>
        <div>{zurueck}</div>
      </>
    );
  const weg = da.termine.filter(t => !aus.includes(t.id)),
    kommend = weg.filter(t => t.kommt),
    geld = weg.find(t => t.geld),
    codes = weg.filter(t => t.code),
    beleg = weg.some(t => t.st === 'no' && t.bezahlt),
    merk = da.erinnerungen.filter(w => !aus.includes(w.id)),
    mails = merk.filter(w => w.email),
    ueblich = merk.length > mails.length,
    namen = fremd(da, name).length > 0;
  const loeschen = async () => {
    if (
      await tu(
        'kundeLoeschen',
        {
          ...wer,
          ids: [...weg, ...merk].map(t => t.id),
          gesehen: [...da.termine, ...da.erinnerungen].map(t => t.id),
          entsperren,
        },
        { ok: 'Die Kundendaten sind gelöscht.' },
      )
    )
      onZu();
    else suche();
  };
  return (
    <div className="grid gap-5">
      {da.termine.length > 0 && (
        <div className="grid gap-3">
          <p>
            {termine(da.termine.length)} gefunden, mit Namen, Kontakt, Antworten und Notizen.
            {namen &&
              ' Es kommen verschiedene Namen vor, vielleicht eine Familie. Das Häkchen ist nur bei dieser Person gesetzt. Setz es auch dort, wo es dieselbe ist.'}
          </p>
          {da.termine.map(t => (
            <Haken
              key={t.id}
              checked={!aus.includes(t.id)}
              onChange={v => setAus(v ? aus.filter(x => x !== t.id) : [...aus, t.id])}
            >
              <b className="font-medium">{t.name}</b>, {wann(t)}
              <span className="block text-sm break-words text-muted-foreground">
                {[t.sname, STAND[t.st], t.phone, t.email].filter(Boolean).join(', ')}
              </span>
            </Haken>
          ))}
        </div>
      )}
      {da.erinnerungen.length > 0 && (
        <div className="grid gap-3">
          <p>Für später gemerkt:</p>
          {da.erinnerungen.map(w => (
            <Haken
              key={w.id}
              checked={!aus.includes(w.id)}
              onChange={v => setAus(v ? aus.filter(x => x !== w.id) : [...aus, w.id])}
            >
              <span className="break-words">
                {w.email || (w.stamm ? `${w.name}, Zeiten gemerkt mit Zustimmung` : 'Übliche Zeiten')}
              </span>
              <span className="block text-sm text-muted-foreground">
                {[
                  w.sname,
                  w.d && `zuletzt am ${T.dateText(w.d)}`,
                  w.zeiten?.map(([t, s]) => `${T.DAYS[t]} ${T.hm(s)}`).join(', '),
                  w.je
                    ?.map(
                      x =>
                        `${x.sname}${x.d ? ` zuletzt am ${T.dateText(x.d)}` : ''}${x.takt ? ` ${alleN(x.takt)}` : ''}`,
                    )
                    .join(', '),
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </Haken>
          ))}
        </div>
      )}
      {da.sperren.length > 0 && (
        <Haken checked={entsperren} onChange={setEnt}>
          Auch die Sperre aufheben
          <span className="block text-sm text-muted-foreground">
            Sonst bleibt nur die gesperrte Nummer gespeichert, ohne Name und Grund.
          </span>
        </Haken>
      )}
      {geld ? (
        <Alert variant="warnung">
          <AlertDescription>
            {geld.geld === 'zahlt'
              ? `${geld.name} ist gerade bei der Zahlung. Versuch es in einer halben Stunde noch einmal.`
              : `Für den Termin ${wann(geld)} gibt es eine Anzahlung. Sag ihn zuerst ab, dann kannst du löschen.`}
          </AlertDescription>
        </Alert>
      ) : (
        kommend.length > 0 && (
          <Alert variant="warnung">
            <AlertDescription>
              <b>{kommend.length === 1 ? 'Ein Termin kommt' : `${kommend.length} Termine kommen`} noch.</b> Mit dem
              Löschen {kommend.length === 1 ? 'fällt er' : 'fallen sie'} aus, und die Zeit wird wieder frei. Der Kunde
              bekommt keine Nachricht.
            </AlertDescription>
          </Alert>
        )
      )}
      {codes.length > 0 && (
        <Alert>
          <AlertDescription>
            Noch nicht eingelöst: {codes.map(t => t.code).join(', ')}. Der Gutschein gilt weiter. Schick dem Kunden den
            Code, bevor du löschst.
          </AlertDescription>
        </Alert>
      )}
      {beleg && (
        <Alert>
          <AlertDescription>
            Ein Termin mit Anzahlung wurde nicht wahrgenommen. Nach dem Löschen siehst du bei Rückfragen zur Zahlung
            nicht mehr, zu wem sie gehört.
          </AlertDescription>
        </Alert>
      )}
      <p className="text-sm text-muted-foreground">
        Zahlungsbelege ohne Namen bleiben. Chats, Anrufe und Kontakte auf deinem Handy löschst du selbst.
      </p>
      <div className="flex flex-wrap gap-2">
        <Rueckfrage
          titel="Endgültig löschen?"
          text={`${
            [
              weg.length &&
                `${termine(weg.length)} von ${[...new Set(weg.map(t => t.name))].join(', ')} mit allen Angaben`,
              mails.length &&
                (mails.length === 1 ? 'eine vorgemerkte Erinnerung' : `${mails.length} vorgemerkte Erinnerungen`),
              ueblich && 'die gemerkten Zeiten',
            ]
              .filter(Boolean)
              .join(', ')
              .replace(/, (?=[^,]*$)/, ' und ') || 'Name und Grund der Sperre'
          }. Das lässt sich nicht rückgängig machen.`}
          ja="Endgültig löschen"
          onJa={loeschen}
        >
          <Button variant="destructive" disabled={!!geld || (!weg.length && !merk.length && !da.sperren.length)}>
            <Trash2 />
            Daten löschen
          </Button>
        </Rueckfrage>
        {zurueck}
      </div>
    </div>
  );
}
// Ein Vorschlag aus der Suche, mit allem, woran man die richtige Person erkennt
function Treffer({ t, onWahl }) {
  const text = [t.name && t.phone, t.name && t.email, t.namen.length > 0 && `auch als ${t.namen.join(', ')}`]
      .filter(Boolean)
      .join(', '),
    stand = [
      t.anzahl > 0 && `${termine(t.anzahl)}, ${t.anzahl > 1 ? 'letzter ' : ''}am ${T.dateText(t.letzter)}`,
      t.erinnerung && 'Erinnerung vorgemerkt',
      (t.gewohnt || t.stamm) && 'übliche Zeiten gemerkt',
      t.gesperrt && 'gesperrt',
    ]
      .filter(Boolean)
      .join(', ');
  return (
    <Item asChild>
      <button type="button" className="w-full text-left" onClick={onWahl}>
        <ItemContent>
          <ItemTitle className="break-words">{t.name || t.email || t.phone}</ItemTitle>
          <ItemDescription className="line-clamp-none break-words">
            {text}
            {text && stand && <br />}
            {stand}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <ChevronRight className="size-5 text-muted-foreground" />
        </ItemActions>
      </button>
    </Item>
  );
}
// Suchen, die richtige Person antippen, erst dann kommt die Seite zum Löschen. Nur ein einziger genauer Treffer öffnet sich gleich.
export function KundeLoeschenSeite() {
  const { tu } = useApp(),
    [q, setQ] = useState(''),
    [l, setL] = useState(null),
    [wahl, setWahl] = useState(null);
  const suche = async gleich => {
    const r = await tu('kundeFinden', { q }, { leise: true, ohne: true });
    if (!r) return;
    setL(r);
    const [t] = r.treffer;
    if (gleich && r.treffer.length === 1 && t.genau) setWahl({ ...t, allein: true });
  };
  if (wahl)
    return (
      <KundeLoeschen
        wer={wahl.wer}
        name={wahl.name}
        onZu={() => {
          setWahl(null);
          suche();
        }}
        onZurueck={() => {
          setWahl(null);
          if (wahl.allein) setL(null);
        }}
      />
    );
  return (
    <div className="grid gap-5">
      <p>
        Möchte ein Kunde, dass du seine Daten löschst, such ihn hier. Du siehst zuerst, was gespeichert ist. Ohne Wunsch
        musst du nichts tun: 30 Tage nach dem Termin löscht die App von selbst.
      </p>
      <Form onSubmit={() => suche(true)}>
        <Feld
          label="Name, Handynummer oder E-Mail"
          hint="Ein Teil genügt, kleine Tippfehler machen nichts."
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={120}
          value={q}
          onChange={v => {
            setQ(v);
            setL(null);
          }}
        />
        <Speichern
          text={
            <>
              <Search />
              Suchen
            </>
          }
          disabled={q.trim().length < 2}
        />
      </Form>
      {l && (
        <div className="grid gap-3" aria-live="polite">
          {l.treffer.length ? (
            <>
              <p className="font-medium">{l.treffer.length === 1 ? 'Ist es dieser Kunde?' : 'Welcher Kunde ist es?'}</p>
              <ItemGroup>
                {l.treffer.map(t => (
                  <Treffer key={JSON.stringify(t.wer)} t={t} onWahl={() => setWahl(t)} />
                ))}
              </ItemGroup>
              {l.mehr && (
                <p className="text-sm text-muted-foreground">
                  Es gibt noch mehr Treffer. Tipp etwas mehr ein, zum Beispiel den ganzen Namen.
                </p>
              )}
            </>
          ) : (
            <p>Dazu ist nichts gespeichert. Versuch es auch mit der Nummer oder der E-Mail.</p>
          )}
        </div>
      )}
    </div>
  );
}
