// Öffnet WhatsApp oder SMS mit fertigem Text in der Sprache des Kunden. Senden tippt der Betrieb dort selbst.
import { Mail, MessageCircle, MessageSquareText, Pencil, Phone, PhoneCall, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import { jetzt } from '@/lib/server';
import { N, T, now, useApp } from './kern.js';
// Beim Vorschlag nennt der Text die Frist. Sie zählt ab dem Öffnen, deshalb geht sie mit zum Server.
function useBrief(b, kind, extra, vorher, onFertig, art, { leise, onStart, onFehler } = {}) {
  const { tu, nachricht } = useApp(),
    v = kind === 'vorschlag',
    x = v ? { ...b, until: T.frist(jetzt(), b.d, b.s) || b.until } : b;
  const auf = async () => {
    if (onStart) setTimeout(onStart); // erst danach, sonst verschwindet der Link, bevor ihn der Browser öffnet
    if (vorher) {
      const [op, args] = [vorher].flat();
      if (!(await tu(op, { id: b.id, ...args }, { leise: true }))) {
        if (v)
          toast.error(
            `Das hat nicht geklappt, es ist nichts abgesagt. Schick die Nachricht in ${art} bitte nicht ab.`,
            { duration: 12000 },
          );
        onFehler?.();
        return;
      }
    }
    // Direkt nach dem Absagen ohne Rückgängig: Das würde nur den Vermerk zurücknehmen, nicht die Absage
    const direkt = v && vorher,
      ok = `${art} geöffnet. Dort noch auf Senden tippen.`;
    if (
      kind !== 'frueher' &&
      (await tu('mark', { id: b.id, kind, ...(v ? { bis: x.until } : {}) }, { ok, leise: leise || direkt })) &&
      direkt
    )
      toast(ok, { id: 'tat', duration: 5000, action: undefined });
    onFertig?.();
  };
  return [nachricht(kind, x, extra), auf];
}
export function WhatsApp({ b, kind, vorher, children, extra, onFertig, ...p }) {
  const [m, auf] = useBrief(b, kind, extra, vorher, onFertig, 'WhatsApp');
  return (
    <Button variant="whatsapp" asChild {...p}>
      <a href={N.waLink(b.phone, m)} target="_blank" rel="noopener" onClick={auf}>
        <MessageCircle />
        {children || 'WhatsApp öffnen'}
      </a>
    </Button>
  );
}
export function Sms({ b, kind, vorher, onFertig, children, ...p }) {
  const [m, auf] = useBrief(b, kind, undefined, vorher, onFertig, 'SMS');
  return (
    <Button variant="ghost" size="sm" asChild {...p}>
      <a href={N.smsLink(b.phone, m)} onClick={auf}>
        {children || 'Lieber SMS'}
      </a>
    </Button>
  );
}
// Das Zeichen von WhatsApp (Simple Icons, CC0), damit man es sofort erkennt
const WaZeichen = p => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
);
export const WEG = {
  wa: {
    name: 'WhatsApp',
    icon: WaZeichen,
    variant: 'whatsapp',
    da: b => T.mobil(b.phone),
    link: (b, m) => N.waLink(b.phone, m),
  },
  sms: {
    name: 'SMS',
    icon: MessageSquareText,
    variant: 'sms',
    da: b => T.mobil(b.phone),
    link: (b, m) => N.smsLink(b.phone, m),
  },
  mail: {
    name: 'E-Mail',
    icon: Mail,
    variant: 'mail',
    da: b => !!b.email && !b.mailTot,
    link: (b, m) => N.mailLink(b.email, m),
  },
};
export const wege = b => Object.keys(WEG).filter(k => WEG[k].da(b));
function Pille({ weg, b, kind, vorher, onStart, onFehler, onFertig, leise, klein, ruhig, className }) {
  const { name, icon: I, variant, link } = WEG[weg],
    [m, auf] = useBrief(b, kind, undefined, vorher, onFertig, name, {
      leise,
      onStart: onStart && (() => onStart(weg)),
      onFehler,
    });
  return (
    <Button
      variant={klein || ruhig ? 'outline' : variant}
      size={klein ? 'sm' : 'lg'}
      className={cn('rounded-full', className)}
      asChild
    >
      <a href={link(b, m)} {...(weg === 'wa' ? { target: '_blank', rel: 'noopener' } : {})} onClick={auf}>
        <I className={klein ? 'size-4.5' : 'size-5.5'} />
        {name}
      </a>
    </Button>
  );
}
// Alle Wege, auf denen dieser Kunde die Nachricht bekommen kann, als Pillen. Ab drei Wegen ist nur der farbig, den der Kunde beim Buchen gewählt hat. Er steht vorne, am Handy über die ganze Breite.
export function Wege({ label, klein, ...p }) {
  const da = wege(p.b),
    haupt = p.b.via === 'mail' && da.includes('mail') ? 'mail' : da[0],
    viele = da.length > 2,
    l = viele ? [haupt, ...da.filter(w => w !== haupt)] : da;
  if (!l.length) return null;
  return (
    <div
      role="group"
      aria-label={label}
      className={klein ? 'flex flex-wrap gap-2' : 'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap'}
    >
      {l.map((w, i) => (
        <Pille
          key={w}
          weg={w}
          klein={klein}
          ruhig={viele && w !== haupt}
          {...p}
          className={klein ? '' : cn('sm:min-w-36', l.length % 2 && !i && 'max-sm:col-span-2')}
        />
      ))}
    </div>
  );
}
// Kleiner gelber Hinweis, warum WhatsApp und SMS fehlen. Mit nachtragen lässt sich die E-Mail-Adresse gleich ergänzen, wenn die App E-Mails verschickt.
// Kommt an der Adresse nichts an, lässt sie sich immer ändern, oft ist es nur ein Tippfehler. Mit Handynummer genügt dafür der Knopf, der Satz darüber sagt schon alles.
export function Fehlt({ b, nachtragen }) {
  const { tu, on } = useApp(),
    [auf, setAuf] = useState(false),
    [email, setEmail] = useState(''),
    tot = !!b.mailTot,
    mobil = T.mobil(b.phone),
    ohne = !b.email || tot;
  if (mobil && !tot) return null;
  const sichern = async e => {
    e.preventDefault();
    if (await tu('email', { id: b.id, email: email.trim() }, { ok: 'E-Mail-Adresse gespeichert.' })) setAuf(false);
  };
  return (
    <div className="grid gap-2" data-slot="fehlt-weg">
      <div className="flex flex-wrap items-center gap-2">
        {!mobil && (
          <Badge variant="warnung">
            <X aria-hidden="true" />
            Keine Handynummer
          </Badge>
        )}
        {ohne && !mobil && (
          <Badge variant="warnung">
            <X aria-hidden="true" />
            {tot ? 'E-Mail kommt nicht an' : 'Keine E-Mail'}
          </Badge>
        )}
        {(nachtragen || tot) && on.mail && ohne && !auf && (
          <Button
            variant="link"
            size="sm"
            className="h-10 px-1"
            onClick={() => {
              setEmail(b.email || '');
              setAuf(true);
            }}
          >
            {tot ? <Pencil /> : <Plus />}
            {tot ? 'E-Mail ändern' : 'E-Mail eintragen'}
          </Button>
        )}
      </div>
      {auf && ohne && (
        <form className="flex gap-2" onSubmit={sichern}>
          <Input
            autoFocus
            type="email"
            required
            autoComplete="off"
            className="min-w-0"
            aria-label={`E-Mail-Adresse von ${b.name}`}
            placeholder="name@beispiel.at"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            Speichern
          </Button>
        </form>
      )}
    </div>
  );
}
// Diese Nachrichten erübrigen sich, wenn der Kunde es schon am Telefon gehört hat
export const GEKLAERT = ['steht', 'verschoben', 'laenger'];
export function Geklaert({ b, kind, onFertig, ...p }) {
  const { tu } = useApp();
  return (
    <Button
      variant="outline"
      size="lg"
      className="rounded-full"
      {...p}
      onClick={async () => {
        if (await tu('mark', { id: b.id, kind, how: 'weg' }, { ok: 'Am Telefon geklärt. Es ist nichts mehr zu tun.' }))
          onFertig?.();
      }}
    >
      <PhoneCall />
      Am Telefon geklärt
    </Button>
  );
}
// Nach dem Eintragen oder Ändern: schreiben oder es war schon am Telefon klar, beides ist gleich gut
export function Mitteilen({ b, kind, titel, onFertig }) {
  const da = wege(b).length > 0;
  return (
    <div className="grid gap-2">
      <b className="font-medium">{titel}</b>
      <Fehlt b={b} />
      <Geklaert b={b} kind={kind} onFertig={onFertig} />
      {da && (
        <>
          <span className="text-muted-foreground">Oder schreiben per</span>
          <Wege label={titel} b={b} kind={kind} />
        </>
      )}
    </div>
  );
}
// Selbst ein Gespräch anfangen. Es wird nichts vermerkt, und der Stand des Termins ändert sich nicht. Ans Festnetz geht nur ein Anruf.
export function KontaktAufnehmen({ b }) {
  const { kontakt } = useApp(),
    text = kontakt(b);
  return (
    <section className="grid gap-2" aria-label="Kontakt aufnehmen">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <b className="font-medium">Kontakt aufnehmen</b>
        <span className="text-muted-foreground tabular-nums">{b.phone}</span>
      </div>
      <div className="grid grid-flow-col auto-cols-fr gap-2">
        {T.mobil(b.phone) && (
          <>
            <Button variant="outline" className="rounded-full px-2" asChild>
              <a href={N.weg.wa(b.phone, text)} target="_blank" rel="noopener">
                <WaZeichen className="size-4.5" />
                WhatsApp
              </a>
            </Button>
            <Button variant="outline" className="rounded-full px-2" asChild>
              <a href={N.weg.sms(b.phone, text)}>
                <MessageSquareText />
                SMS
              </a>
            </Button>
          </>
        )}
        <Button variant="outline" className="rounded-full px-2" asChild>
          <a href={'tel:' + b.phone.replace(/\s/g, '')}>
            <Phone />
            Anrufen
          </a>
        </Button>
      </div>
    </section>
  );
}
// Eine Zeit ist frei geworden: Wer wollte früher kommen?
export function Frueher({ d, s }) {
  const { rows } = useApp(),
    n = now();
  if (!T.isFree(rows, d, s, T.cfg.dur, n)) return null;
  const c = rows
    .filter(
      b =>
        b.wait &&
        b.st === 'ok' &&
        b.phone &&
        (b.d > d || (b.d === d && b.s > s)) &&
        T.isFree(rows, d, s, T.span(b), n, 0, b.id),
    )
    .slice(0, 3);
  if (!c.length) return null;
  return (
    <div className="grid gap-2 border-t pt-3">
      <b>Möchten gern früher kommen:</b>
      {c.map(b => (
        <div key={b.id} className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {b.name}
            <span className="text-muted-foreground">, jetzt {T.dateText(b.d)}</span>
          </span>
          <WhatsApp b={{ ...b, d, s }} kind="frueher" size="sm" extra="">
            Fragen
          </WhatsApp>
        </div>
      ))}
    </div>
  );
}
