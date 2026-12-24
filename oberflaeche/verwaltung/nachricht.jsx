// Öffnet WhatsApp oder SMS mit fertigem Text in der Sprache des Kunden. Senden tippt der Betrieb dort selbst.
import { MessageCircle, MessageSquareText, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { jetzt } from '@/lib/server';
import { N, T, now, useApp } from './kern.js';
// Beim Vorschlag nennt der Text die Frist. Sie zählt ab dem Öffnen, deshalb geht sie mit zum Server.
function useBrief(b, kind, extra, vorher, onFertig, art) {
  const { tu, nachricht } = useApp(), v = kind === 'vorschlag', x = v ? { ...b, until: T.frist(jetzt(), b.d, b.s) || b.until } : b;
  const auf = async () => {
    if (vorher) { const [op, args] = [vorher].flat(); if (!await tu(op, { id: b.id, ...args }, { leise: true })) { if (v) toast.error(`Das hat nicht geklappt, es ist nichts abgesagt. Schick die Nachricht in ${art} bitte nicht ab.`, { duration: 12000 }); return; } }
    // Direkt nach dem Absagen ohne Rückgängig: Das würde nur den Vermerk zurücknehmen, nicht die Absage
    const direkt = v && vorher, ok = `${art} geöffnet. Dort noch auf Senden tippen.`;
    if (kind !== 'frueher' && await tu('mark', { id: b.id, kind, ...(v ? { bis: x.until } : {}) }, { ok, leise: direkt }) && direkt) toast(ok, { id: 'tat', duration: 5000, action: undefined });
    onFertig?.();
  };
  return [nachricht(kind, x, extra), auf];
}
export function WhatsApp({ b, kind, vorher, children, extra, onFertig, ...p }) {
  const [m, auf] = useBrief(b, kind, extra, vorher, onFertig, 'WhatsApp');
  return <Button variant="whatsapp" asChild {...p}><a href={N.waLink(b.phone, m)} target="_blank" rel="noopener" onClick={auf}><MessageCircle />{children || 'WhatsApp öffnen'}</a></Button>;
}
export function Sms({ b, kind, vorher, onFertig, children, ...p }) {
  const [m, auf] = useBrief(b, kind, undefined, vorher, onFertig, 'SMS');
  return <Button variant="ghost" size="sm" asChild {...p}><a href={N.smsLink(b.phone, m)} onClick={auf}>{children || 'Lieber SMS'}</a></Button>;
}
// Selbst ein Gespräch anfangen. Es wird nichts vermerkt, und der Stand des Termins ändert sich nicht. Ans Festnetz geht nur ein Anruf.
export function KontaktAufnehmen({ b }) {
  const { kontakt } = useApp(), text = kontakt(b);
  return <section className="grid gap-2" aria-label="Kontakt aufnehmen"><div className="flex flex-wrap items-baseline justify-between gap-x-3"><b className="font-medium">Kontakt aufnehmen</b><span className="text-muted-foreground tabular-nums">{b.phone}</span></div>
    <div className="grid grid-flow-col auto-cols-fr gap-2">{T.mobil(b.phone) && <><Button variant="outline" className="px-2" asChild><a href={N.weg.wa(b.phone, text)} target="_blank" rel="noopener"><MessageCircle />WhatsApp</a></Button><Button variant="outline" className="px-2" asChild><a href={N.weg.sms(b.phone, text)}><MessageSquareText />SMS</a></Button></>}<Button variant="outline" className="px-2" asChild><a href={'tel:' + b.phone.replace(/\s/g, '')}><Phone />Anrufen</a></Button></div></section>;
}
// Eine Zeit ist frei geworden: Wer wollte früher kommen?
export function Frueher({ d, s }) {
  const { rows } = useApp(), n = now(); if (!T.isFree(rows, d, s, T.cfg.dur, n)) return null;
  const c = rows.filter(b => b.wait && b.st === 'ok' && b.phone && (b.d > d || (b.d === d && b.s > s)) && T.isFree(rows, d, s, T.span(b), n, 0, b.id)).slice(0, 3); if (!c.length) return null;
  return <div className="grid gap-2 border-t pt-3"><b>Möchten gern früher kommen:</b>{c.map(b => <div key={b.id} className="flex flex-wrap items-center justify-between gap-2"><span>{b.name}<span className="text-muted-foreground">, jetzt {T.dateText(b.d)}</span></span><WhatsApp b={{ ...b, d, s }} kind="frueher" size="sm" extra="">Fragen</WhatsApp></div>)}</div>;
}
