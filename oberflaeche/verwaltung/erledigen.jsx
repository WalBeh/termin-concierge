import { CheckCheck, Phone, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty } from '@/components/ui/empty';
import { ConciergeKnopf } from './concierge.jsx';
import { KIND, aufgaben, useApp, wann } from './kern.js';
import { Frueher, Sms, WhatsApp } from './nachricht.jsx';
const Kopf = ({ a, badge, variant }) => { const { oeffne } = useApp(); return <div className="flex items-start justify-between gap-3"><button type="button" className="grid text-left outline-none focus-visible:underline" onClick={() => oeffne(a.b.id)}><b className="font-display text-xl leading-tight">{a.b.name}</b><span>{a.b.alt ? `Statt ${wann(a.b.alt)}: ` : ''}{wann(a.b)}</span><span className="text-muted-foreground">{a.b.sname}</span></button><Badge variant={variant}>{badge}</Badge></div>; };
const Anruf = ({ b }) => b.phone ? <Button variant="ghost" size="sm" asChild><a href={'tel:' + b.phone.replace(/\s/g, '')}><Phone />Anrufen</a></Button> : null;
export function Erledigen() {
  const { rows, tu, offen, cfg } = useApp(), l = aufgaben(rows, cfg), g = art => l.filter(a => a.art === art), an = g('anfrage'), na = g('nachricht'), ei = g('eilig'), ne = g('news');
  if (!l.length) return <Empty icon={CheckCheck} titel="Alles erledigt">Neue Anfragen und Nachrichten erscheinen hier von selbst.</Empty>;
  const Gruppe = ({ titel, text, list, children }) => list.length > 0 && <section className="grid gap-3"><div><h2 className="text-2xl font-bold">{titel}</h2>{text && <p className="text-muted-foreground">{text}</p>}</div><div className="grid gap-3 md:grid-cols-2">{list.map(children)}</div></section>;
  return (
    <div className="grid gap-8">
      <Gruppe titel="Concierge informieren" list={g('concierge')}>{a => <Card key={a.b.id + a.was}><Kopf a={a} badge={a.was === 'ende' ? 'Ende melden' : 'Beginn melden'} variant="warnung" /><div className="flex flex-wrap items-center gap-1"><ConciergeKnopf b={a.b} was={a.was} /></div></Card>}</Gruppe>
      <Gruppe titel="Wissen noch nichts" text="Diese Kunden rechnen noch mit ihrem alten Termin." list={ei}>{a => <Card key={a.b.id + a.kind}><Kopf a={a} badge={KIND[a.kind]} variant="warnung" />
        {a.b.err && <p className="text-warnung">Automatisch hat es nicht geklappt: {a.b.err}</p>}
        <div className="flex flex-wrap items-center gap-1"><WhatsApp b={a.b} kind={a.kind} /><Sms b={a.b} kind={a.kind} /><Anruf b={a.b} /><Button variant="ghost" size="sm" onClick={() => tu('mark', { id: a.b.id, kind: a.kind, how: 'weg' }, { ok: 'Aus der Liste genommen.' })}>Weiß Bescheid</Button></div>
        {a.kind === 'absage' && <Frueher d={a.b.d} s={a.b.s} />}</Card>}</Gruppe>
      <Gruppe titel="Anfragen" text="Mit einem Tipp steht der Termin, und WhatsApp öffnet sich mit der fertigen Bestätigung." list={an}>{a => <Card key={a.b.id}><Kopf a={a} badge="Anfrage" variant="warnung" />
        <div className="grid gap-2"><WhatsApp b={a.b} kind="steht" vorher="confirm" size="lg">Bestätigen und schreiben</WhatsApp>
          <div className="flex flex-wrap gap-1"><Sms b={a.b} kind="steht" vorher="confirm">Bestätigen per SMS</Sms><Button variant="ghost" size="sm" onClick={() => tu('confirm', { id: a.b.id }, { ok: 'Bestätigt. Die Nachricht steht noch in deiner Liste.' })}>Nur bestätigen</Button><Button variant="ghost" size="sm" asChild><a href={'tel:' + a.b.phone.replace(/\s/g, '')}><Phone />Anrufen</a></Button><Button variant="ghost" size="sm" className="text-destructive" onClick={() => tu('cancel', { id: a.b.id }, { ok: 'Abgelehnt. Die Zeit ist wieder frei.' })}><X />Ablehnen</Button></div></div></Card>}</Gruppe>
      <Gruppe titel="Noch zu schreiben" text="Diese Kunden haben von dir noch keine Nachricht." list={na}>{a => <Card key={a.b.id + a.kind}><Kopf a={a} badge={KIND[a.kind]} variant="secondary" />
        {a.b.err && <p className="text-warnung">Automatisch hat es nicht geklappt: {a.b.err}</p>}
        <div className="flex flex-wrap items-center gap-1"><WhatsApp b={a.b} kind={a.kind} /><Sms b={a.b} kind={a.kind} /><Button variant="ghost" size="sm" onClick={() => tu('mark', { id: a.b.id, kind: a.kind, how: 'weg' }, { ok: 'Aus der Liste genommen.' })}>Nicht nötig</Button></div>
        {a.kind === 'abgelehnt' && <Frueher d={a.b.d} s={a.b.s} />}</Card>}</Gruppe>
      <Gruppe titel="Neuigkeiten" list={ne}>{a => <Card key={a.b.id}><Kopf a={a} badge={a.text} variant={['abgesagt', 'ohne', 'still'].includes(a.b.news) || a.b.err ? 'warnung' : 'gut'} />{a.b.err && <p>{a.b.err}</p>}
        {a.b.news === 'still' && <p>Die Frist ist vorbei, die vorgeschlagene Zeit ist wieder frei. Über den Link kann der Kunde noch selbst eine Zeit wählen.</p>}
        {a.b.news === 'abgesagt' && <Frueher d={a.b.d} s={a.b.s} />}<div className="flex flex-wrap gap-1">{a.b.news === 'still' && <Anruf b={a.b} />}<Button variant="secondary" size="sm" onClick={() => tu('seen', { id: a.b.id })}>Gesehen</Button></div></Card>}</Gruppe>
      {offen > 0 && <p className="text-muted-foreground">{offen} Rückzahlung{offen > 1 ? 'en laufen' : ' läuft'} noch.</p>}
    </div>
  );
}
