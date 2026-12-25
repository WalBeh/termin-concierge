// Ein Kunde möchte, dass seine Daten gelöscht werden: erst zeigen, was da ist, dann endgültig löschen.
import { Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Rueckfrage } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Feld, Haken } from '@/components/feld';
import { T, useApp, wann } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const STAND = { req: 'Anfrage', verify: 'noch nicht bestätigt', pay: 'zahlt gerade', vor: 'Vorschlag offen', done: 'erledigt', no: 'nicht gekommen', off: 'abgesagt' };
const termine = n => n === 1 ? '1 Termin' : `${n} Termine`;

// b: der Termin, aus dem heraus gelöscht wird. wer: Nummer oder E-Mail aus den Einstellungen.
export function KundeLoeschen({ b, wer = { id: b.id }, onZu, onZurueck }) {
  const { tu } = useApp(), [da, setDa] = useState(null), [aus, setAus] = useState([]), [entsperren, setEnt] = useState(false);
  const suche = async () => { const r = await tu('kundeSuche', wer, { leise: true, ohne: true }); if (r) { setDa(r); setAus([]); } else onZurueck(); };
  useEffect(() => { suche(); }, []);
  if (!da) return <Skeleton className="h-40" />;
  const zurueck = <Button variant="ghost" onClick={onZurueck}>Zurück</Button>;
  if (!da.termine.length && !da.erinnerungen.length && !da.sperren.length) return <><p>Zu diesen Angaben ist nichts gespeichert.</p><div>{zurueck}</div></>;
  const weg = da.termine.filter(t => !aus.includes(t.id)), kommend = weg.filter(t => t.kommt), geld = weg.find(t => t.geld), codes = weg.filter(t => t.code), beleg = weg.some(t => t.st === 'no' && t.bezahlt), mails = da.erinnerungen.filter(w => !aus.includes(w.id)), namen = new Set(da.termine.map(t => t.name.toLowerCase())).size > 1;
  const loeschen = async () => { if (await tu('kundeLoeschen', { ...wer, ids: [...weg, ...mails].map(t => t.id), gesehen: [...da.termine, ...da.erinnerungen].map(t => t.id), entsperren }, { ok: 'Die Kundendaten sind gelöscht.' })) onZu(); else suche(); };
  return <div className="grid gap-5">
    {da.termine.length > 0 && <div className="grid gap-3"><p>{termine(da.termine.length)} gefunden, mit Namen, Kontakt, Antworten und Notizen.{namen && ' Es kommen verschiedene Namen vor. Nimm das Häkchen weg, wo es jemand anderer ist.'}</p>
      {da.termine.map(t => <Haken key={t.id} checked={!aus.includes(t.id)} onChange={v => setAus(v ? aus.filter(x => x !== t.id) : [...aus, t.id])}><b className="font-medium">{t.name}</b>, {wann(t)}<span className="block text-sm break-words text-muted-foreground">{[t.sname, STAND[t.st], t.phone, t.email].filter(Boolean).join(', ')}</span></Haken>)}</div>}
    {da.erinnerungen.length > 0 && <div className="grid gap-3"><p>Vorgemerkt für die Erinnerung an den nächsten Termin:</p>{da.erinnerungen.map(w => <Haken key={w.id} checked={!aus.includes(w.id)} onChange={v => setAus(v ? aus.filter(x => x !== w.id) : [...aus, w.id])}><span className="break-words">{w.email}</span><span className="block text-sm text-muted-foreground">{[w.sname, `zuletzt am ${T.dateText(w.d)}`].filter(Boolean).join(', ')}</span></Haken>)}</div>}
    {da.sperren.length > 0 && <Haken checked={entsperren} onChange={setEnt}>Auch die Sperre aufheben<span className="block text-sm text-muted-foreground">Sonst bleibt nur die gesperrte Nummer gespeichert, ohne Name und Grund.</span></Haken>}
    {geld ? <Alert variant="warnung"><AlertDescription>{geld.geld === 'zahlt' ? `${geld.name} ist gerade bei der Zahlung. Versuch es in einer halben Stunde noch einmal.` : `Für den Termin ${wann(geld)} gibt es eine Anzahlung. Sag ihn zuerst ab, dann kannst du löschen.`}</AlertDescription></Alert>
      : kommend.length > 0 && <Alert variant="warnung"><AlertDescription><b>{kommend.length === 1 ? 'Ein Termin kommt' : `${kommend.length} Termine kommen`} noch.</b> Mit dem Löschen {kommend.length === 1 ? 'fällt er' : 'fallen sie'} aus, und die Zeit wird wieder frei. Der Kunde bekommt keine Nachricht.</AlertDescription></Alert>}
    {codes.length > 0 && <Alert><AlertDescription>Noch nicht eingelöst: {codes.map(t => t.code).join(', ')}. Der Gutschein gilt weiter. Schick dem Kunden den Code, bevor du löschst.</AlertDescription></Alert>}
    {beleg && <Alert><AlertDescription>Ein Termin mit Anzahlung wurde nicht wahrgenommen. Nach dem Löschen siehst du bei Rückfragen zur Zahlung nicht mehr, zu wem sie gehört.</AlertDescription></Alert>}
    <p className="text-sm text-muted-foreground">Zahlungsbelege ohne Namen bleiben. Chats, Anrufe und Kontakte auf deinem Handy löschst du selbst.</p>
    <div className="flex flex-wrap gap-2"><Rueckfrage titel="Endgültig löschen?" text={`${[weg.length && `${termine(weg.length)} mit allen Angaben`, mails.length && (mails.length === 1 ? 'eine vorgemerkte Erinnerung' : `${mails.length} vorgemerkte Erinnerungen`)].filter(Boolean).join(' und ') || 'Name und Grund der Sperre'}. Das lässt sich nicht rückgängig machen.`} ja="Endgültig löschen" onJa={loeschen}><Button variant="destructive" disabled={!!geld || (!weg.length && !mails.length && !da.sperren.length)}><Trash2 />Daten löschen</Button></Rueckfrage>{zurueck}</div>
  </div>;
}
export function KundeLoeschenSeite() {
  const [x, set] = useState({ phone: '', email: '' }), [wer, setWer] = useState(null);
  if (wer) return <KundeLoeschen wer={wer} onZu={() => { set({ phone: '', email: '' }); setWer(null); }} onZurueck={() => setWer(null)} />;
  return <div className="grid gap-5"><p>Möchte ein Kunde, dass du seine Daten löschst, such ihn hier. Du siehst zuerst, was gespeichert ist. Ohne Wunsch musst du nichts tun: 30 Tage nach dem Termin löscht die App von selbst.</p>
    <Form onSubmit={() => setWer(x)}><Feld label="Handynummer" type="tel" autoComplete="off" value={x.phone} onChange={phone => set({ ...x, phone })} /><Feld label="E-Mail" type="email" zusatz="wenn bekannt" autoComplete="off" value={x.email} onChange={email => set({ ...x, email })} /><Speichern text={<><Search />Suchen</>} disabled={!x.phone.trim() && !x.email.trim()} /></Form>
    <p className="text-sm text-muted-foreground">Hast du jemanden ohne Nummer eingetragen, öffne den Termin im Kalender und tipp dort unten auf „Kundendaten löschen“.</p></div>;
}
