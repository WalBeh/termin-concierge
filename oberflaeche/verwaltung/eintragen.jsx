// Schnell eintragen, während der Kunde am Telefon ist: ein Satz oder ein paar Tipps, Zeit antippen, fertig.
import { Lock, MapPin, Phone, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Flagge, Piktogramm } from '@/components/piktogramm';
import { cn } from '@/lib/utils';
import { Reservieren } from './reservieren.jsx';
import { T, dauer, kunden, now, regel, stand, takt, useApp, wann } from './kern.js';
import { Wege } from './nachricht.jsx';
import { DauerWahl } from './verlaengern.jsx';
const LEER = { text: '', cust: null, svc: null, wieder: null, phone: null, lang: null, dur: null, adr: null };
export const Chip = ({ an, className, ...p }) => <Button size="sm" variant={an ? 'default' : 'outline'} aria-pressed={!!an} className={className} {...p} />;

// Ein Termin für Kunden oder eine Zeit für dich selbst
export function Eintragen({ start, tag, onFertig }) {
  const [art, setArt] = useState('kunde'), [luecke, setLuecke] = useState(start?.fix || null);
  const fertig = d => { onFertig?.(d); onFertig?.zu?.(); setLuecke(null); setArt('kunde'); };
  return <Tabs value={art} onValueChange={setArt}><TabsList><TabsTrigger value="kunde"><UserRound />Für Kunden</TabsTrigger><TabsTrigger value="ich"><Lock />Für mich</TabsTrigger></TabsList>
    <TabsContent value="kunde"><FuerKunden start={start} onFertig={onFertig} /></TabsContent>
    <TabsContent value="ich"><Reservieren key={luecke ? luecke.d + luecke.s : tag} start={luecke} tag={tag} onFertig={fertig} /></TabsContent></Tabs>;
}
function FuerKunden({ start, onFertig }) {
  const { rows, tu, cfg, sprachen } = useApp(), [q, setQ] = useState({ ...LEER, ...start }), [fix, setFix] = useState(start?.fix || null), [fertig, setFertig] = useState(null), [runde, setRunde] = useState(0), n = now(), alle = kunden(rows);
  const set = x => setQ(o => ({ ...o, ...x })), leeren = () => { setQ(LEER); setFix(null); setRunde(r => r + 1); };
  const p = T.parse(q.text, n, alle), c = q.cust ? alle.find(x => x.id === q.cust) : p.cust, da = T.SERVICES.filter(s => !stand(s).vorbei), liste = da.length ? da : T.SERVICES, svc = [q.svc, p.svc, c?.svc].find(x => liste.some(s => s.id === x)) || (liste.find(s => T.spanne(s, n)[0] === n.d) || liste[0]).id, phone = q.phone ?? (p.phone || c?.phone || ''), name = c?.name || p.name || '', lang = q.lang || c?.lang || cfg.sprachen.std;
  const leistung = T.svc(svc), adr = q.adr ?? (c?.adr || ''), dur = q.dur ? T.planen(q.dur) + (leistung.puf || 0) : leistung.plan, s = regel(leistung);
  const eigener = leistung.rhythmus, takte = [4, 5, 6].map(w => ({ n: w, e: 'w' })); if (eigener && !takte.some(w => takt(w) === takt(eigener))) takte.unshift(eigener);
  let r, at = null, hit = false, daneben = false;
  if (fix) { hit = T.isFree(rows, fix.d, fix.s, dur, n); const m = T.quick(rows, dur, n, { days: [fix.d], at: fix.s }).list; r = hit ? [fix, ...m.filter(x => x.s !== fix.s || x.d !== fix.d)].slice(0, 6) : m; at = fix.s; }
  else if (q.wieder && !p.hasTime) { const z = T.wiederAm(n.d, q.wieder), mo = T.weekOf(z); r = T.quick(rows, dur, n, { days: [z, ...[0, 1, 2, 3, 4, 5].map(i => T.add(mo, i)).filter(d => d !== z)] }, 6, null, s).list; }
  else { const x = T.quick(rows, dur, n, p, 6, null, s); r = x.list; hit = x.hit; at = p.at; daneben = p.hasTime && at == null && x.exact === false; }
  const treffer = p.hits?.length > 1 && !q.cust ? p.hits.slice(0, 5) : null, leute = treffer || (q.text.trim() && p.name ? (c ? [c] : []) : alle.slice(0, 6));
  async function nimm(x) {
    const j = await tu('add', { d: x.d, s: x.s, svc, name, phone, lang, ...(q.dur ? { dur: q.dur } : {}), ...(leistung.ort === 'kunde' ? { adr } : {}) }, { ok: `${name || 'Telefonkunde'}: ${wann(x)}` }); if (!j) return;
    onFertig?.(x.d); if (phone) setFertig({ id: j.id }); else { setFertig(null); if (onFertig?.zu) onFertig.zu(); } leeren();
  }
  const gerade = fertig && rows.find(b => b.id === fertig.id);
  if (gerade?.st === 'ok') return (
    <div className="grid gap-4"><div className="rounded-xl bg-gut-flaeche p-4 text-gut"><b className="font-display text-xl">{gerade.name} steht</b><p>{wann(gerade)}, {gerade.sname}</p></div>
      {gerade.msg.steht === 'auto' ? <p>Die Bestätigung geht automatisch raus.</p> : gerade.msg.steht === 'offen' && <><b className="font-medium">Bestätigung schreiben per</b><Wege label="Bestätigung schreiben" b={gerade} kind="steht" /><p className="text-sm text-muted-foreground">Du kannst das auch später machen, es steht in deiner Liste.</p></>}
      <Button variant="secondary" onClick={() => setFertig(null)}>Noch einen eintragen</Button></div>);
  return (
    <div className="grid gap-4">
      <div className="relative"><Input className="pr-11" autoComplete="off" autoCapitalize="words" enterKeyHint="done" aria-label="Name, Angebot und Zeit" placeholder="z. B. Mehmet morgen halb vier" value={q.text} onChange={e => { set({ text: e.target.value, cust: null, svc: null }); if (T.parse(e.target.value, n).hasTime) setFix(null); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (hit && r[0]) nimm(r[0]); else e.target.blur(); } }} />
        {(q.text || q.cust || q.svc || q.wieder || fix) && <Button variant="ghost" size="icon" className="absolute top-0.5 right-0.5" aria-label="Leeren" onClick={leeren}><X /></Button>}</div>
      {leute.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Kunde">{leute.map(x => <Chip key={x.id} an={c?.id === x.id} onClick={() => set({ cust: q.cust === x.id ? null : x.id, svc: null, phone: null })}>{x.name}</Chip>)}</div>}
      <div className="flex flex-wrap gap-2" aria-label="Angebot">{liste.map(s => <Chip key={s.id} an={svc === s.id} onClick={() => set({ svc: s.id, dur: null })}><Piktogramm name={s.icon} />{s.name}</Chip>)}</div>
      <div className="flex flex-wrap gap-2" aria-label="Wieder in">{takte.map(w => { const an = q.wieder && takt(q.wieder) === takt(w); return <Chip key={takt(w)} an={an} onClick={() => { setFix(null); set({ wieder: an ? null : w }); }}>In {takt(w)}</Chip>; })}</div>
      <div className="grid grid-cols-[1fr_auto] items-center gap-2"><div className="relative"><Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" /><Input className="pl-10" type="tel" autoComplete="off" aria-label="Handynummer (freiwillig)" placeholder="Handynummer (freiwillig)" value={phone} onChange={e => set({ phone: e.target.value })} /></div>
        <DauerWahl key={svc + runde} value={q.dur || leistung.dur} onChange={dur => set({ dur })} /></div>
      {leistung.ort === 'kunde' && <div className="relative"><MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" /><Input className="pl-10" autoComplete="off" aria-label="Adresse des Kunden" placeholder="Adresse des Kunden" value={adr} onChange={e => set({ adr: e.target.value })} /></div>}
      {phone && cfg.sprachen.an.length > 1 && <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-muted-foreground">Nachrichten auf</span>{sprachen.filter(s => cfg.sprachen.an.includes(s.code)).map(s => <Button key={s.code} variant={lang === s.code ? 'secondary' : 'ghost'} size="icon" aria-pressed={lang === s.code} aria-label={s.name} title={s.name} onClick={() => set({ lang: s.code })}><Flagge code={s.flagge} className="size-6" /></Button>)}</div>}
      <div><h3 className="text-lg font-bold">{name || 'Telefonkunde'}, {leistung.name}, {dauer(q.dur || leistung.dur)}</h3><p role="status" className="text-muted-foreground">{!r.length ? `So lange am Stück ist ${s?.von ? 'in diesem Zeitraum' : 'in den nächsten 8 Wochen'} nichts frei. Wähl eine kürzere Dauer.` : hit ? `${T.hm(at)} Uhr ist frei. Zeit antippen, fertig.` : at != null ? `${T.hm(at)} Uhr geht nicht. Am nächsten dran:` : daneben ? 'Da ist nichts frei. Am nächsten dran:' : 'Zeit antippen, und der Termin steht.'}</p>{r.some(x => !T.passt(leistung, x.d)) && <p className="mt-1 text-warnung">Kunden können das an diesen Tagen nicht buchen ({stand(leistung).text}). Du kannst es trotzdem eintragen.</p>}</div>
      <div className="grid grid-cols-3 gap-2">{r.map((x, i) => <button key={x.d + x.s} type="button" onClick={() => nimm(x)} className={cn('grid rounded-xl border px-2 py-2.5 text-center text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', !i && hit ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card hover:border-primary/60 hover:bg-accent')}><b className="font-display text-2xl leading-tight tabular-nums">{T.hm(x.s)}</b>{T.diff(n.d, x.d) < 2 ? T.dayName(x.d, n) : T.dayShort(x.d) + ', ' + T.dateText(x.d)}</button>)}</div>
    </div>
  );
}
