// Einstellungen: eine Liste, jeder Punkt öffnet eine eigene Seite. Die Einrichtung benutzt dieselben Formulare.
import { Archive, ArrowLeft, Ban, Bot, CalendarDays, Check, ChevronRight, CircleAlert, Clock, ConciergeBell, CreditCard, Gauge, Globe, KeyRound, Languages, ListChecks, LogOut, Mail, MessageCircle, MessageCircleQuestion, Package, Paintbrush, Palmtree, Store, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Auswahl } from '@/components/ui/select';
import { Feld, Haken, Schalter } from '@/components/feld';
import { Zeitraum } from '@/components/zeitraum';
import { waehrung } from '@/lib/utils';
import { Fragen, Leistungen, Planung, Produkte } from './angebot.jsx';
import { Aussehen, Betrieb, Sprachen } from './auftritt.jsx';
import { Concierge } from './concierge.jsx';
import { T, fehlend, now, useApp, wann } from './kern.js';
import { KundeLoeschenSeite } from './loeschen.jsx';
import { Profile } from './profile.jsx';
import { Sperrliste } from './sperre.jsx';
import { AlteDaten } from './schluessel.jsx';
import { Form, Link, Speichern } from './teile.jsx';

const ZEIT = []; for (let m = 0; m <= 1440; m += 15) ZEIT.push([m, T.hm(m)]);
export function Zeiten({ knopf, danach }) {
  const { cfg, tu } = useApp(), [o, set] = useState(cfg.open), [cancel, setC] = useState(cfg.cancel), [frei, setFrei] = useState(cfg.frei), wahl = (label, i, k) => <Auswahl aria-label={`${T.DAYS[i]} ${label}`} className="gap-1 px-2 tabular-nums" value={o[i][k]} list={ZEIT} onChange={v => set({ ...o, [i]: o[i].map((x, j) => j === k ? v : x) })} />;
  return <Form onSubmit={async () => { if (await tu('cfg', { set: { open: o, cancel, frei } }, { ok: 'Gespeichert.' })) danach?.(); }}>
    <div className="grid grid-cols-1 divide-y">{[1, 2, 3, 4, 5, 6, 0].map(i => <div key={i} className="grid gap-2 py-2.5"><div className="flex min-h-11 items-center justify-between gap-2"><Haken checked={!!o[i]} onChange={v => { const x = { ...o }; if (v) x[i] = Object.values(o)[0] || [540, 1020]; else delete x[i]; set(x); }} aria-label={T.DAYS[i]}><span className="font-medium"><span className="sm:hidden">{T.DAYS[i].slice(0, 2)}</span><span className="hidden sm:inline">{T.DAYS[i]}</span></span></Haken>{o[i] ? <span className="flex items-center gap-1.5">{wahl('von', i, 0)}bis{wahl('bis', i, 1)}</span> : <span className="text-muted-foreground">geschlossen</span>}</div>
      {o[i] && <div className="flex min-h-10 items-center justify-end gap-1.5 text-sm">{o[i].length > 2 ? <><span className="text-muted-foreground">Pause</span><span className="flex items-center gap-1.5">{wahl('Pause von', i, 2)}bis{wahl('Pause bis', i, 3)}</span></> : null}{o[i].length > 2 ? <Button variant="ghost" size="icon" className="-mr-2 size-10" aria-label={`Pause am ${T.dayShort(T.add('2027-01-03', i))} entfernen`} onClick={() => set({ ...o, [i]: o[i].slice(0, 2) })}><X /></Button> : <Button variant="link" className="min-h-10 text-sm" onClick={() => set({ ...o, [i]: [...o[i], 720, 780] })}>Pause dazu</Button>}</div>}</div>)}</div>
    <Haken checked={frei} onChange={setFrei}>An gesetzlichen Feiertagen geschlossen</Haken>
    <Feld label="Kunden dürfen verschieben bis" value={cancel} onChange={setC} liste={[[0, 'zum Termin'], ...[12, 24, 48, 72].map(x => [x, x + ' Stunden vorher'])]} />
    <p className="text-sm text-muted-foreground">Gilt für neue Buchungen. Bestehende Termine bleiben, wie sie sind.</p><Speichern text={knopf} /></Form>;
}
function Schluessel({ name, label, hint, onOk }) { // Schlüssel gehen verschlüsselt auf den Server und werden nie wieder angezeigt
  const { has, tu } = useApp(), [v, set] = useState(''), [neu, setNeu] = useState(false);
  if (has[name] && !neu) return <div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-2"><Check className="size-5 text-gut" />{label} ist gespeichert</span><span><Button variant="ghost" size="sm" onClick={() => setNeu(true)}>Ändern</Button><Button variant="ghost" size="sm" className="text-destructive" onClick={() => tu('secret', { name, value: '' }, { ok: 'Entfernt.' })}>Entfernen</Button></span></div>;
  return <Form onSubmit={async () => { if (await tu('secret', { name, value: v }, { ok: 'Sicher gespeichert.' })) { set(''); setNeu(false); onOk?.(); } }}><Feld label={label} hint={hint} type="password" autoComplete="off" value={v} onChange={set} /><Speichern text="Schlüssel speichern" variant="secondary" disabled={!v} /></Form>;
}
export function EMail() {
  const { cfg, has, on, tu } = useApp(), [from, set] = useState(cfg.mail.from.match(/<(.+)>/)?.[1] || cfg.mail.from);
  return <div className="grid gap-5">
    {has.resend && cfg.mail.from && <Schalter checked={!cfg.mail.aus} onCheckedChange={v => tu('cfg', { set: { mail: { aus: !v } } }, { ok: v ? 'E-Mails an Kunden sind an.' : 'E-Mails an Kunden sind aus.' })}>E-Mails an Kunden schicken</Schalter>}
    {cfg.mail.aus ? <Alert><AlertDescription>E-Mails sind aus. Kunden buchen nur noch mit WhatsApp, und Nachrichten schickst du selbst. Sie stehen unter „Zu erledigen“. Schlüssel und Absender bleiben gespeichert.</AlertDescription></Alert>
      : on.mail && <Alert variant="gut"><Check /><AlertDescription>E-Mails sind eingeschaltet. Bestätigung und Erinnerung gehen automatisch raus.</AlertDescription></Alert>}
    <ol className="grid list-decimal gap-1 pl-5"><li>Bei <Link href="https://resend.com">resend.com</Link> kostenlos anmelden.</li><li>Dort unter „Domains“ deine eigene Domain eintragen und bestätigen. Ohne eigene Domain kommen Mails nur bei dir selbst an.</li><li>Unter „API Keys“ einen Schlüssel erstellen und hier einfügen.</li></ol>
    <Schluessel name="resend" label="Resend-Schlüssel" hint="Beginnt mit re_" />
    <Form onSubmit={() => tu('cfg', { set: { mail: { from } } }, { ok: 'Gespeichert. Schick dir jetzt eine Testmail.' })}><Feld label="Absender" hint="Zum Beispiel termine@deine-domain.at" type="email" value={from} onChange={set} /><Speichern variant="secondary" disabled={!from} /></Form>
    <Button disabled={!has.resend || !cfg.mail.from} onClick={async () => { await tu('mailTest', {}, { fn: r => r.eigene ? `Testmail ist unterwegs an ${cfg.salon.email}.` : 'Testmail ist raus. Für Mails an Kunden brauchst du noch einen Absender mit eigener Domain.' }); }}>Testmail an mich schicken</Button>
  </div>;
}
export function Online() {
  const { cfg, tu, rows } = useApp(), n = T.onlineCount(rows, now().d);
  return <div className="grid gap-5">
    <div className="grid gap-4"><Schalter checked={cfg.web} onCheckedChange={v => tu('cfg', { set: { web: v } }, { ok: v ? 'Kunden können jetzt online buchen.' : 'Online-Buchung ist aus.' })}>Kunden können online buchen</Schalter>
      <p className="text-sm text-muted-foreground">Deine Seite: <Link href="/">{cfg.base.replace(/^https?:\/\//, '')}</Link>. Was du selbst einträgst, ist nie begrenzt.</p></div>
    <Schalter checked={cfg.adrSpaet} onCheckedChange={v => tu('cfg', { set: { adrSpaet: v } }, { ok: v ? 'Kunden sehen die Adresse erst, wenn der Termin steht.' : 'Die Adresse steht wieder offen auf der Seite.' })} hint="Bei Anfragen also erst nach deiner Zusage. Im Impressum steht, was du bei „Dein Betrieb“ einträgst. Einen anderen Treffpunkt trägst du beim Angebot ein.">Adresse erst zeigen, wenn der Termin steht</Schalter>
    <Profile />
    <div className="grid gap-2 border-t pt-5"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">Online gebucht pro Woche</span><Auswahl aria-label="Pro Woche" value={cfg.prof.max} onChange={max => tu('cfg', { set: { prof: { max } } }, { leise: true })} list={[...new Set([0, 3, 5, 8, 10, 15, 20, cfg.prof.max])].sort((a, b) => a - b).map(x => [x, x ? 'höchstens ' + x : 'unbegrenzt'])} /></div>
      <p className="text-sm text-muted-foreground">Gilt zusätzlich zu den Profilen und zählt nur online gebuchte Termine. In dieser Woche {n === 1 ? 'ist es 1' : `sind es ${n}`}.</p></div></div>;
}
export function Urlaub() {
  const { cfg, tu, rows, oeffne } = useApp(), n = now(), [w, set] = useState({ from: T.add(n.d, 1), to: T.add(n.d, 1), note: 'Urlaub' }), len = T.diff(w.from, w.to) + 1, hit = rows.filter(b => ['ok', 'req', 'vor'].includes(b.st) && b.src !== 'priv' && b.d >= w.from && b.d <= w.to);
  return <div className="grid gap-4"><p className="text-muted-foreground">Für ganze Tage. Nur ein paar Stunden reservierst du im Kalender unter „Termin eintragen“, „Für mich“.</p><div className="grid gap-1.5"><span className="font-medium">Zeitraum</span><Zeitraum from={w.from} to={w.to} min={n.d} onChange={x => set({ ...w, ...x })} aria-label="Zeitraum wählen" /></div>
    <div className="flex flex-wrap gap-2">{[[1, '1 Tag'], [7, '1 Woche'], [14, '2 Wochen'], [21, '3 Wochen']].map(([k, l]) => <Button key={k} size="sm" variant={len === k ? 'default' : 'outline'} aria-pressed={len === k} onClick={() => set({ ...w, to: T.add(w.from, k - 1) })}>{l}</Button>)}</div>
    <Feld label="Notiz, die nur du siehst" maxLength={40} value={w.note} onChange={note => set({ ...w, note })} />
    {hit.length > 0 && <Alert variant="warnung"><AlertDescription><b>{hit.length === 1 ? 'Ein Termin liegt' : hit.length + ' Termine liegen'} in dieser Zeit.</b> Sie bleiben stehen, bis du sie verschiebst oder absagst.<div className="mt-2 grid justify-items-start gap-1">{hit.slice(0, 6).map(b => <Button key={b.id} variant="link" className="min-h-9 text-current" onClick={() => oeffne(b.id)}>{b.name}, {wann(b)}{b.st === 'vor' && ' (Vorschlag)'}</Button>)}{hit.length > 6 && <span>und {hit.length - 6} weitere</span>}</div></AlertDescription></Alert>}
    <Button className="justify-self-start" onClick={() => tu('away', w, { ok: `Gesperrt von ${T.dateText(w.from)} bis ${T.dateText(w.to)}.` })}>{hit.length ? 'Trotzdem sperren, Termine behalten' : 'Sperren'}</Button>
    {cfg.away.some(a => a.to >= n.d) && <ItemGroup>{cfg.away.filter(a => a.to >= n.d).map(a => <Item key={a.id}><ItemMedia><Palmtree /></ItemMedia><ItemContent><ItemTitle>{a.note}</ItemTitle><ItemDescription>{T.dateText(a.from)} bis {T.dateText(a.to)}</ItemDescription></ItemContent><Button variant="outline" size="sm" onClick={() => tu('awayDel', { away: a.id }, { ok: 'Wieder offen.' })}>Aufheben</Button></Item>)}</ItemGroup>}</div>;
}
function Anzahlung() {
  const { cfg, has, tu } = useApp(), [a, set] = useState(String(cfg.dep.amount));
  return <div className="grid gap-4"><p>Kunden zahlen beim Buchen online einen Teil an. Dafür brauchst du ein Konto bei <Link href="https://stripe.com/at">stripe.com</Link>. Probier es zuerst mit einem Testschlüssel (sk_test_) aus.</p><Schluessel name="stripe" label="Geheimer Stripe-Schlüssel" hint="Beginnt mit sk_ oder rk_" />
    <Form onSubmit={() => tu('cfg', { set: { dep: { on: cfg.dep.on, amount: Number(a) } } }, { ok: 'Gespeichert.' })}><Feld label={`Höhe in ${waehrung(cfg.land)}`} inputMode="numeric" value={a} onChange={set} /><Speichern variant="secondary" /></Form>
    <Schalter disabled={!has.stripe} checked={cfg.dep.on} onCheckedChange={v => tu('cfg', { set: { dep: { on: v, amount: cfg.dep.amount } } }, { ok: v ? 'Kunden zahlen jetzt beim Buchen an.' : 'Anzahlung ist aus.' })}>Anzahlung verlangen</Schalter></div>;
}
function AutoWhatsApp() {
  const { cfg, has, on, tu } = useApp(), [w, set] = useState(cfg.wa);
  return <div className="grid gap-4"><p>Nur nötig, wenn Nachrichten ohne dein Zutun rausgehen sollen. Dafür brauchst du eine eigene Nummer und ein Firmenkonto bei Meta, einzelne Nachrichten können etwas kosten. Der WhatsApp-Knopf in deiner Liste funktioniert auch ohne.</p><Schluessel name="wa" label="Zugriffsschlüssel von Meta" />
    <Form onSubmit={() => tu('cfg', { set: { wa: { phoneId: w.phoneId, wabaId: w.wabaId } } }, { ok: 'Gespeichert.' })}><Feld label="Phone Number ID" inputMode="numeric" value={w.phoneId} onChange={phoneId => set({ ...w, phoneId })} /><Feld label="WhatsApp Business Account ID" inputMode="numeric" value={w.wabaId} onChange={wabaId => set({ ...w, wabaId })} /><Speichern variant="secondary" /></Form>
    {on.waNeu && <Alert variant="warnung"><AlertDescription>Es gibt neue Nachrichten, zum Beispiel für Absagen mit Folgetermin. Reich sie bei Meta ein, bis dahin schreibst du diese über deine Liste. Alles andere läuft weiter.</AlertDescription></Alert>}
    {cfg.wa.on && !on.wa && <Alert variant="warnung"><AlertDescription>Ein Text, eine Sprache oder der Name deines Betriebs hat sich geändert. Meta muss die neuen Vorlagen erst freigeben. Reich sie noch einmal ein, bis dahin schreibst du über deine Liste.</AlertDescription></Alert>}
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!has.wa} onClick={() => tu('waTemplates', {}, { ok: 'Vorlagen eingereicht. Meta prüft sie, das kann einen Tag dauern.' })}>Nachrichten einreichen</Button><Button variant="outline" disabled={!has.wa} onClick={() => tu('waCheck', {}, { fn: r => `${r.ok} von ${r.all} Vorlagen sind freigegeben.` })}>Freigabe prüfen</Button></div>
    <Schalter disabled={!has.wa} checked={cfg.wa.on} onCheckedChange={v => tu('cfg', { set: { wa: { on: v } } }, { ok: v ? 'WhatsApp geht jetzt automatisch raus.' : 'Automatisches WhatsApp ist aus.' })}>Automatisch schicken</Schalter></div>;
}
function Schutz() {
  const { cfg, tu } = useApp(), [s, set] = useState(cfg.bot.site);
  return <div className="grid gap-4"><p>Massenbuchungen sind schon begrenzt: höchstens zwei offene Termine je Nummer und wenige offene Anfragen gleichzeitig. Falls trotzdem Roboter kommen, hilft Cloudflare Turnstile, kostenlos in deinem Cloudflare-Konto.</p><Form onSubmit={() => tu('cfg', { set: { bot: { site: s } } }, { ok: 'Gespeichert.' })}><Feld label="Websiteschlüssel" value={s} onChange={set} /><Speichern variant="secondary" /></Form><Schluessel name="bot" label="Geheimer Turnstile-Schlüssel" /></div>;
}
function KalenderAbo() {
  const { abo, tu, cfg } = useApp();
  return <div className="grid gap-4"><p>Deine Termine erscheinen auch im Apple-Kalender auf iPhone, iPad und Mac. Änderungen machst du weiter hier. Der Apple-Kalender lädt sie nur ab und zu neu.</p><Button asChild className="justify-self-start"><a href={abo.replace(/^https?:/, 'webcal:')}><CalendarDays />In iCloud abonnieren</a></Button><Schalter checked={cfg.aboNeutral} onCheckedChange={v => tu('cfg', { set: { aboNeutral: v } }, { ok: v ? 'Im Kalender steht nur noch „Termin“.' : 'Im Kalender stehen wieder alle Angaben.' })} hint="Dort steht dann nur „Termin“ und die Zeit, ohne Namen, Angebot, Nummer und Adresse.">Neutrale Einträge</Schalter><p className="text-sm text-muted-foreground">Der Link ist geheim: Wer ihn kennt, sieht deine Termine. <Button variant="link" className="text-sm" onClick={() => tu('aboNeu', {}, { ok: 'Neuer Link. Der alte gilt nicht mehr.' })}>Neuen Link erzeugen</Button></p></div>;
}
function Passwort() {
  const { tu } = useApp(), [a, setA] = useState(''), [b, setB] = useState('');
  return <Form onSubmit={async () => { if (await tu('password', { old: a, password: b }, { ok: 'Neues Passwort gilt. Andere Geräte sind abgemeldet.' })) { setA(''); setB(''); } }}><Feld label="Bisheriges Passwort" type="password" autoComplete="current-password" value={a} onChange={setA} /><Feld label="Neues Passwort" hint="Mindestens 10 Zeichen" type="password" autoComplete="new-password" value={b} onChange={setB} /><Speichern /></Form>;
}
const anaus = x => x ? ['an', 'gut'] : ['aus'];
const seiten = ({ cfg, on, beiseite }, auf) => [
  ['Alltag', [['online', Globe, 'Online-Buchung', 'Ein, aus und Buchungsprofile', Online, anaus(cfg.web)], ['urlaub', Palmtree, 'Urlaub und freie Tage', '', Urlaub], ['zeiten', Clock, 'Öffnungszeiten', 'Mit Pausen und Feiertagen', Zeiten], ['concierge', ConciergeBell, 'Concierge informieren', 'Nachricht zu Beginn und am Ende', Concierge, anaus(cfg.concierge.an)], ['sperre', Ban, 'Gesperrte Kunden', cfg.sperrliste.length ? `${cfg.sperrliste.length} gesperrt` : '', Sperrliste], ['loeschen', Trash2, 'Kundendaten löschen', 'Wenn ein Kunde es verlangt', KundeLoeschenSeite], ...(beiseite.length || auf === 'alte' ? [['alte', Archive, 'Alte Kundendaten', 'Alten Schlüssel eintragen', AlteDaten, ['beiseitegelegt']]] : [])]],
  ['Was du anbietest', [['leistungen', ListChecks, 'Angebote und Preise', cfg.services.length + (cfg.services.length === 1 ? ' Angebot' : ' Angebote'), Leistungen], ['planung', Gauge, 'Zeitplanung', `Slot ${cfg.slot} Min., Sicherheit ${cfg.sicher > 0 ? '+' : ''}${cfg.sicher} %`, Planung], ['fragen', MessageCircleQuestion, 'Fragen beim Buchen', cfg.felder.length ? `${cfg.felder.length} eigene` : 'nur Name und Nummer', Fragen], ['produkte', Package, 'Artikel zum Mitnehmen', '', Produkte, anaus(cfg.produkte.an)]]],
  ['Auftritt', [['betrieb', Store, 'Dein Betrieb', 'Name, Adresse, Impressum', BetriebSeite], ['aussehen', Paintbrush, 'Aussehen', 'Design, Farbe, Logo', Aussehen], ['sprachen', Languages, 'Sprachen', `${cfg.sprachen.an.length} aktiv`, Sprachen]]],
  ['Verbindungen', [['mail', Mail, 'E-Mail an Kunden', '', EMail, anaus(on.mail)], ['kalender', CalendarDays, 'Apple-Kalender', '', KalenderAbo], ['dep', CreditCard, 'Anzahlung', '', Anzahlung, anaus(on.dep)], ['wa', MessageCircle, 'WhatsApp automatisch', '', AutoWhatsApp, anaus(on.wa)], ['bot', Bot, 'Schutz vor Robotern', '', Schutz], ['pw', KeyRound, 'Passwort ändern', '', Passwort]]],
];
const BetriebSeite = () => <div className="grid gap-5"><Betrieb /><p className="text-sm text-muted-foreground">Daraus entstehen <Link href="/impressum">Impressum</Link> und <Link href="/datenschutz">Datenschutz</Link>. Beides sind Entwürfe, lass sie vor dem Start prüfen, zum Beispiel bei deiner Kammer.</p></div>;
export function Einstellungen({ onAb, start }) {
  const app = useApp(), [auf, setAuf] = useState(start || null), fehlt = fehlend(app), gehe = k => { setAuf(k); scrollTo(0, 0); }, alle = seiten(app, auf), /* bleibt nach dem Zurückholen offen, dort steht das Ergebnis */ s = alle.flatMap(g => g[1]).find(x => x[0] === auf);
  if (s) { const [, I, titel, , Seite] = s; return <div className="mx-auto grid w-full max-w-2xl gap-4"><Button variant="ghost" className="-ml-3 justify-self-start" onClick={() => gehe(null)}><ArrowLeft />Einstellungen</Button><h1 className="flex items-center gap-3 text-2xl font-bold"><I className="size-7 text-primary" />{titel}</h1><Card><Seite /></Card></div>; }
  return <div className="mx-auto grid w-full max-w-5xl gap-6"><h1 className="text-2xl font-bold">Einstellungen</h1>
    {fehlt.length > 0 && <section data-slot="fehlt" className="grid gap-1 rounded-xl bg-warnung-flaeche p-4 text-warnung"><h2 className="flex items-center gap-2 font-semibold"><CircleAlert className="size-5 shrink-0" />Das fehlt noch</h2>{fehlt.map(([k, text]) => <button key={text} type="button" className="flex min-h-11 items-center justify-between gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={() => gehe(k)}><span>{text}</span><span className="shrink-0 font-medium underline underline-offset-4">Ergänzen</span></button>)}</section>}
    <div className="grid items-start gap-6 md:grid-cols-2">{alle.map(([g, l]) => <section key={g} className="grid gap-2"><h2 className="font-medium text-muted-foreground">{g}</h2><ItemGroup>{l.map(([k, I, titel, text, , info]) => <Item key={k} asChild><button type="button" data-seite={k} className="hover:bg-accent/60" onClick={() => gehe(k)}><ItemMedia><I /></ItemMedia><ItemContent><ItemTitle>{titel}</ItemTitle>{text && <ItemDescription>{text}</ItemDescription>}</ItemContent><ItemActions>{fehlt.some(x => x[0] === k) && <Badge variant="warnung">fehlt noch etwas</Badge>}{info && <Badge variant={info[1] || 'secondary'}>{info[0]}</Badge>}<ChevronRight className="size-5 text-muted-foreground" /></ItemActions></button></Item>)}</ItemGroup></section>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><Button variant="outline" onClick={async () => { await app.tu('logout', {}, { leise: true, ohne: true }); onAb(); }}><LogOut />Abmelden</Button><p data-slot="version" className="text-sm text-muted-foreground">Version {app.version} · <Link href="/docs/changelog/">Was ist neu?</Link></p></div></div>;
}
