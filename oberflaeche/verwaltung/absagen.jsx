// Der Betrieb sagt ab und hält dem Kunden gleich eine neue Zeit frei. Dient auch dazu, einen offenen Vorschlag zu ändern.
import { MessageCircle, Phone, PhoneCall, Send } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Schalter } from '@/components/feld';
import { jetzt } from '@/lib/server';
import { T, now, regel, useApp, wann } from './kern.js';
import { Sms, WhatsApp } from './nachricht.jsx';

const gleich = (a, b) => a.d === b.d && a.s === b.s;
export function Absagen({ b, onZu, onZurueck, setTag }) {
  const { rows, tu, on, cfg } = useApp(),
    n = now(),
    ms = jetzt(),
    vor = b.st === 'vor',
    alt = vor ? b.alt : { d: b.d, s: b.s },
    dur = T.span(b),
    r = regel(b);
  const [text, setText] = useState(''),
    [wahl, setWahl] = useState(null),
    [zu, setZu] = useState(true);
  const andere = rows.filter(x => x.id !== b.id && x.id !== b.sperre),
    geht = x => T.frist(ms, x.d, x.s) && !gleich(x, b);
  // Beim Ändern steht auch die alte Zeit zur Wahl, falls es doch klappt
  const doch = vor && geht(alt) && T.isFree(andere, alt.d, alt.s, dur, n) ? [{ ...alt, doch: true }] : [];
  // Von selbst schlägt die App nur Zeiten vor, die das Buchungsprofil zulässt. Gesucht und eingetragen werden kann alles.
  const folge = ok => T.folge(andere, alt, dur, ms, null, 4, ok, r).filter(geht).slice(0, 3),
    passend = folge(x => T.online({ ...cfg, prof: { max: 0 } }, andere, x, dur));
  const liste = text.trim()
    ? T.quick(andere, dur, n, T.parse(text, n), 9, null, r).list.filter(geht).slice(0, 6)
    : [...doch, ...(passend.length ? passend : folge())];
  const x = liste.find(y => wahl && gleich(y, wahl)) || liste.find(y => !y.doch) || liste[0],
    auto = (b.email && on.mail) || (b.via === 'wa' && b.phone && on.waFrei?.includes('vorschlag'));
  const bald = T.toMs(alt.d, alt.s) - ms < 24 * 36e5,
    runde = (b.runde || 0) + !vor,
    mobil = T.mobil(b.phone),
    vorname = b.name.split(' ')[0];
  const plan = x && { ...b, d: x.d, s: x.s, alt },
    args = x && { d: x.d, s: x.s, sperren: zu },
    fertig = () => {
      onZu();
      setTag(x.d);
    };
  const mach = async (op, a, o) => {
    if (await tu(op, { id: b.id, ...a }, o)) {
      onZu();
      if (a.d) setTag(a.d);
    }
  };
  const anruf = b.phone && (
    <Button variant={bald || runde > 1 || !mobil ? 'default' : 'secondary'} asChild>
      <a href={'tel:' + b.phone.replace(/\s/g, '')}>
        <Phone />
        {vorname} anrufen
      </a>
    </Button>
  );
  const oben = bald || runde > 1;
  return (
    <>
      {oben && (
        <Alert variant="warnung">
          <AlertDescription>
            {runde > 1
              ? 'Du sagst diesem Kunden schon zum zweiten Mal ab. Ein Anruf kommt da besser an als eine Nachricht.'
              : 'Der Termin ist schon bald. Ruf lieber an, eine Nachricht könnte zu spät gelesen werden.'}
          </AlertDescription>
        </Alert>
      )}
      {oben && anruf}
      <div className="grid gap-2">
        <b>{vor ? 'Andere Zeit vorschlagen' : 'Folgetermin vorschlagen'}</b>
        <Input
          autoComplete="off"
          aria-label="Andere Zeit suchen"
          placeholder="Andere Zeit, z. B. nächste Woche ab 14 Uhr"
          value={text}
          onChange={e => {
            setText(e.target.value);
            setWahl(null);
          }}
        />
        {liste.length ? (
          <div
            role="group"
            aria-label="Zeit wählen"
            className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2"
          >
            {liste.map(y => (
              <Button
                key={y.d + y.s}
                variant={gleich(x, y) ? 'default' : 'outline'}
                aria-pressed={gleich(x, y)}
                className="h-auto flex-col gap-0 py-2.5"
                onClick={() => setWahl(y)}
              >
                <span className="font-display text-2xl leading-tight font-bold tabular-nums">{T.hm(y.s)}</span>
                <span className="text-sm font-medium">
                  {T.dayShort(y.d)}, {T.dateText(y.d)}
                </span>
                {y.doch && <span className="text-sm">wie bisher</span>}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">
            {text.trim()
              ? 'Dazu finde ich keine freie Zeit.'
              : r?.von
                ? 'In diesem Zeitraum ist danach nichts mehr frei.'
                : 'In den nächsten 8 Wochen ist nichts frei.'}{' '}
            Du kannst auch ohne Vorschlag absagen.
          </p>
        )}
      </div>
      {!vor && (
        <Schalter
          checked={zu}
          onCheckedChange={setZu}
          hint={zu ? `${wann(alt)} kann niemand buchen.` : `${wann(alt)} ist sofort wieder buchbar.`}
        >
          Alte Zeit gesperrt lassen
        </Schalter>
      )}
      {x && (
        <div className="grid gap-2">
          {auto ? (
            <Button
              size="lg"
              onClick={() =>
                mach('vorschlag', args, {
                  ok: `${vorname} bekommt den Vorschlag. Die Zeit ist bis zu 48 Stunden reserviert.`,
                })
              }
            >
              <Send />
              {vor ? 'Neuen Vorschlag schicken' : 'Absagen und Vorschlag schicken'}
            </Button>
          ) : mobil ? (
            <>
              <WhatsApp b={plan} kind="vorschlag" extra="" vorher={['vorschlag', args]} onFertig={fertig} size="lg">
                {vor ? 'Neuen Vorschlag schicken' : 'Absagen und Vorschlag schicken'}
              </WhatsApp>
              <Sms b={plan} kind="vorschlag" vorher={['vorschlag', args]} onFertig={fertig} />
            </>
          ) : (
            <p className="text-muted-foreground">
              {b.phone
                ? 'Das ist keine Handynummer, eine Nachricht kommt dort nicht an.'
                : 'Hier fehlt eine Handynummer.'}{' '}
              Klär die neue Zeit am Telefon.
            </p>
          )}
          {(auto || mobil) && (
            <p className="text-sm text-muted-foreground">
              {vorname} kann zusagen oder selbst eine andere Zeit wählen. Ohne Zusage gibt es keinen Termin.
              {b.pay ? ' Die Anzahlung bleibt so lange beim Termin.' : ''}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-2 border-t pt-4">
        {!oben && !mobil && anruf}
        {x && (
          <Button
            variant="outline"
            className="h-auto min-h-11 whitespace-normal"
            onClick={() =>
              mach('move', { d: x.d, s: x.s, tel: true, sperren: zu }, { ok: `${b.name} kommt ${wann(x)}.` })
            }
          >
            <PhoneCall />
            Am Telefon geklärt: {T.dayShort(x.d)}, {T.dateText(x.d)}, {T.hm(x.s)}
          </Button>
        )}
        <Rueckfrage
          titel="Ohne Vorschlag absagen?"
          text={`${b.name}, ${wann(alt)}.${b.pay ? ' Die Anzahlung geht zurück.' : ''}${cfg.web ? ' Über den Link in der Nachricht kann der Kunde selbst eine neue Zeit wählen.' : ''}`}
          ja="Ja, absagen"
          nein="Behalten"
          onJa={() => mach('cancel', { sperren: zu }, { ok: `${b.name} ist abgesagt.` })}
        >
          <Button variant="outline">
            <MessageCircle />
            Ohne Vorschlag absagen
          </Button>
        </Rueckfrage>
        <Button variant="ghost" onClick={onZurueck}>
          Zurück
        </Button>
      </div>
    </>
  );
}
