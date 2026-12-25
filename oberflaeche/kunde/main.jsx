import { ConciergeBell, Languages, Phone } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from '@/components/ui/sonner';
import { Flagge, Marke } from '@/components/piktogramm';
import { ThemaKnopf } from '@/components/thema';
import { api, jetzt, uhr, useLaden, useLeitung, useTakt } from '@/lib/server';
import { zeigeLook } from '@/lib/look';
import { cn, geld } from '@/lib/utils';
import { Kontakt } from './kontakt.jsx';
import { MeineTermine, useMeine } from './mein.jsx';
import { Buchen } from './buchen.jsx';
import { T, angebot, macheT } from './sprache.js';
import { Gesendet, MeinTermin } from './termin.jsx';
import { Leistungen, Wann, Wieder } from './zeiten.jsx';

const LEER = { name: '', phone: '', email: '', adr: '', felder: {}, prod: {}, via: 'wa', okwa: false, pay: 'card', code: '', ok1: false, ok2: false, wait: false, wieder: false, wmail: '', merken: false, bot: '' };
const tokenAus = () => location.hash.match(/^#t=([\w-]{20,40})$/)?.[1] || null;
// Links aus der Erinnerung an den nächsten Termin: #wieder und #buchen nennen Angebot, Tag und Minute, #aus meldet ab
const linkAus = () => { const m = location.hash.match(/^#(wieder|buchen)=([a-z][a-z0-9_-]{0,30})\.(\d{4}-\d\d-\d\d)\.(\d{1,4})$/), aus = location.hash.match(/^#aus=([0-9a-f]{32})$/)?.[1]; return aus ? { aus } : m && { art: m[1], svc: m[2], d: m[3], s: +m[4] }; };
const gemerkt = () => { try { return localStorage.getItem('sprache') || 'auto'; } catch { return 'auto'; } };

function App() {
  const { stand: st, setStand, fehler, laden } = useLaden('/state');
  useLeitung('/api/live', m => m ? (uhr(m.ts), setStand(m)) : laden()); useTakt();
  const [wahl, setWahl] = useState(gemerkt), [texte, setTexte] = useState(null), [token, setToken] = useState(tokenAus), [link, setLink] = useState(linkAus), [svc, setSvc] = useState(null), [wunsch, setWunsch] = useState(null), [um, setUm] = useState(null), [knapp, setKnapp] = useState(false), [seite, setSeite] = useState('kalender'), [zeit, setZeit] = useState(null), [halten, setHalten] = useState(null), [form, setForm] = useState(LEER), [gesendet, setGesendet] = useState(null), [runde, neu] = useState(0), [wartet, setWartet] = useState(false);
  const daheim = !token && !link?.aus && !gesendet && !zeit, meine = useMeine(daheim ? st : null, runde);
  useEffect(() => { let da = true; api('/sprache/' + wahl).then(x => da && setTexte(x), () => {}); return () => { da = false; }; }, [wahl, st?.sv]);
  useEffect(() => { const f = () => { setToken(tokenAus()); setLink(linkAus()); setZeit(null); setGesendet(null); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const lang = texte?.code || 'de', t = useMemo(() => macheT(texte?.texte), [texte]);
  useEffect(() => { document.documentElement.lang = lang.split('-')[0]; if (st) zeigeLook(st.look, t('start.titel', { betrieb: st.salon.name })); }, [lang, t, st?.look, st?.salon.name]);
  // Aus der E-Mail: das Angebot ist schon gewählt. Eine angetippte Zeit wird gleich reserviert, ist sie weg, stehen die nächsten da.
  const folge = useRef(null); useEffect(() => { if (link?.art && st && texte) { setLink(null); history.replaceState(null, '', '/'); folge.current?.(link); } }, [link, st, texte]);
  const bs = useMemo(() => { if (!st) return []; T.configure(st); return st.busy.map(([d, s, dur], i) => ({ id: 'x' + i, d, s, plan: dur, st: 'ok' })); }, [st]);
  const sprache = l => { setWahl(l); setWunsch(null); try { localStorage.setItem('sprache', l); } catch {} };
  // Die App ist angehalten, weil der Schlüssel für die Kundendaten nicht passt. Kunden brauchen nur zu wissen, wie sie den Betrieb erreichen.
  if (fehler?.daten?.error === 'schluessel') { const { name, phone } = fehler.daten; return <main className="mx-auto max-w-4xl px-4 py-6"><Alert variant="warnung"><AlertTitle>Online-Buchung ist gerade nicht möglich. · Online booking is currently unavailable.</AlertTitle><AlertDescription>{phone && <p>{name}: <a className="font-semibold underline underline-offset-4" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></p>}<Button variant="outline" className="mt-2" onClick={laden}>Noch einmal · Try again</Button></AlertDescription></Alert></main>; }
  // Ohne Verbindung gibt es noch keine Texte, deshalb steht dieser eine Hinweis fest hier
  if (!st || !texte) return <main className="mx-auto max-w-4xl px-4 py-6">{fehler && !st ? <Alert variant="warnung"><AlertTitle>{fehler.status === 503 ? 'Hier entsteht gerade eine Terminbuchung.' : 'Die Seite lädt gerade nicht. · The page can’t load right now.'}</AlertTitle><AlertDescription><Button variant="outline" className="mt-2" onClick={laden}>Noch einmal · Try again</Button></AlertDescription></Alert> : <div className="grid gap-4"><Skeleton className="h-12 w-56" /><Skeleton className="h-44" /><Skeleton className="h-80" /></div>}</main>;
  const c = { st, bs, t, lang, now: T.wien(jetzt()), setLangEinmal: setWahl, geld: n => geld(n, st.land, T.LOC(lang)), fehler: e => (e.daten?.key && t(e.daten.key, e.daten)) || t(e.status === 0 ? 'fehler.netz' : 'fehler.allgemein'),
    online: dur => x => T.erlaubt(st.halb[x.d], x.s, dur) && !st.full.includes(T.weekOf(x.d)) };
  // Ohne Wahl zuerst etwas, das schon ab heute zu haben ist
  const da = angebot(c.now), leistung = da.some(s => s.id === svc) ? svc : (da.find(s => T.spanne(s, c.now)[0] === c.now.d) || da[0])?.id, zuWann = () => setTimeout(() => document.getElementById('wann')?.scrollIntoView({ behavior: 'smooth' }));
  const heim = () => { if (location.hash) history.pushState(null, '', '/'); setToken(null); setLink(null); setZeit(null); setGesendet(null); scrollTo(0, 0); };
  const zuSpaet = x => { setZeit(null); setHalten(null); setWunsch(null); setUm(x); setKnapp(true); setSeite('schnell'); laden(); zuWann(); };
  async function waehle(x) {
    if (wartet) return; setWartet(true);
    try { const h = await api('/hold', { d: x.d, s: x.s, svc: x.svc || leistung, hid: halten?.hid }); setSvc(x.svc || leistung); setHalten(h); setZeit({ d: x.d, s: x.s }); setKnapp(false); scrollTo(0, 0); }
    catch (e) { if (e.daten.taken) zuSpaet(x); else toast.error(c.fehler(e)); } finally { setWartet(false); }
  }
  folge.current = x => {
    if (!st.web || !da.some(s => s.id === x.svc)) return; setSvc(x.svc);
    if (x.art === 'buchen') waehle(x); else { setUm({ d: x.d, s: x.s }); setWunsch(null); setSeite('schnell'); zuWann(); }
  };
  const loslassen = () => { if (halten?.hid) api('/unhold', { hid: halten.hid }).catch(() => {}); setHalten(null); setZeit(null); scrollTo(0, 0); };
  const vergessen = async () => { await api('/last', { alles: true }).catch(() => {}); neu(n => n + 1); toast(t('wieder.geloescht')); };
  // Der Betrieb hat die Leistung abgeschaltet, während das Formular offen war: nie still auf eine andere wechseln
  if (zeit && svc !== leistung) return <Weg onWeg={() => { loslassen(); toast.error(t('fehler.leistung')); }} />;
  let inhalt;
  if (link?.aus) inhalt = <Abmelden schluessel={link.aus} c={c} onHome={heim} />;
  else if (token) inhalt = <MeinTermin key={token} token={token} c={c} onHome={heim} onWieder={b => { heim(); if (T.svc(b.svc)) setSvc(b.svc); const r = T.svc(b.svc)?.rhythmus; setUm({ d: r ? T.wiederAm(b.d, r) : T.add(b.d, 35), s: b.s }); setWunsch(null); setSeite('schnell'); zuWann(); }} />;
  else if (gesendet) inhalt = <Gesendet b={gesendet} c={c} onHome={heim} />;
  else if (zeit) inhalt = <Buchen c={c} zeit={zeit} svc={leistung} halten={halten} form={form} setForm={setForm} onZurueck={loslassen} onWeg={zuSpaet}
    onAbgelaufen={() => { setZeit(null); setHalten(null); toast(t('buchung.abgelaufen')); }}
    onFertig={(r, b) => { setForm(f => ({ ...LEER, name: f.name, phone: f.phone, email: f.email, adr: f.adr, via: f.via })); setZeit(null); setHalten(null); if (r.token) { history.pushState(null, '', '/#t=' + r.token); setToken(r.token); } else setGesendet(b); scrollTo(0, 0); }} />;
  else inhalt = (
    <div className="grid min-w-0 grid-cols-1 gap-9">
      <div className="grid gap-1.5"><p className="flex items-center gap-2 font-medium text-primary"><ConciergeBell className="size-5" />{t(c.now.m < 660 ? 'start.gruss.morgen' : c.now.m < 1050 ? 'start.gruss.tag' : 'start.gruss.abend')}</p><h1 className="text-3xl leading-tight font-bold text-balance sm:text-4xl">{t('start.titel', { betrieb: st.salon.name })}</h1><p className="text-lg text-muted-foreground">{t('inhalt.slogan') || t('start.text')}</p></div>
      {meine && !st.neu && <MeineTermine c={c} meine={meine} onVergessen={vergessen} />}
      {st.web && leistung ? <>
        {meine && <Wieder c={c} meine={meine} onPick={waehle} onVergessen={vergessen} />}
        <Leistungen c={c} svc={leistung} setSvc={setSvc} />
        <Wann c={c} s={T.svc(leistung)} dur={T.svc(leistung).plan} wunsch={wunsch} setWunsch={v => { setWunsch(v); setUm(null); setKnapp(false); }} um={um} knapp={knapp} seite={seite} setSeite={setSeite} onPick={waehle} />
      </> : <Alert><Phone /><AlertTitle>{t(st.neu ? 'start.neu' : 'start.aus')}</AlertTitle><AlertDescription>{st.salon.phone ? <>{t('start.anrufen')} <a className="text" href={'tel:' + st.salon.phone.replace(/\s/g, '')}>{st.salon.phone}</a></> : t('start.spaeter')}</AlertDescription></Alert>}
      {!st.neu && <Kontakt c={c} svc={svc} vorname={form.name} />}
    </div>);
  return (
    <div className="flex min-h-dvh flex-col">
      <header data-slot="kopf" className="border-b"><div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
        <button type="button" onClick={zeit ? loslassen : heim} aria-label={`${st.salon.name}, ${t('app.start')}`} className="min-w-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"><Marke look={st.look} name={st.salon.name} /></button>
        <div className="flex shrink-0 items-center"><Sprachen liste={st.sprachen} lang={lang} setze={sprache} t={t} /><ThemaKnopf t={t} /></div></div></header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">{inhalt}</main>
      <footer className="border-t"><div className="mx-auto flex max-w-4xl flex-wrap gap-x-5 gap-y-1 px-4 py-6 text-sm text-muted-foreground">{st.salon.street && <span>{st.salon.name}, {st.salon.street}, {st.salon.city}</span>}<a className="underline underline-offset-4" href="/impressum">{t('app.impressum')}</a><a className="underline underline-offset-4" href="/datenschutz">{t('app.datenschutz')}</a></div></footer>
      <Toaster />
    </div>
  );
}
// Erst der Knopf meldet ab, denn manche Mailprogramme öffnen Links von selbst
function Abmelden({ schluessel, c, onHome }) {
  const { t } = c, [fertig, setFertig] = useState(false), [laeuft, setLaeuft] = useState(false);
  const los = async () => { setLaeuft(true); try { await api('/aus/' + schluessel, {}); setFertig(true); } catch (e) { toast.error(c.fehler(e)); } finally { setLaeuft(false); } };
  return <div className="grid justify-items-start gap-4" aria-live="polite"><h1 className="text-3xl font-bold">{t(fertig ? 'abmelden.fertig' : 'abmelden.titel')}</h1><p className="text-lg text-muted-foreground">{t(fertig ? 'abmelden.fertig.text' : 'abmelden.text')}</p>
    <div className="flex flex-wrap gap-2">{!fertig && <Button size="lg" disabled={laeuft} onClick={los}>{t('abmelden.ja')}</Button>}<Button size="lg" variant="outline" onClick={onHome}>{t('app.start')}</Button></div></div>;
}
function Weg({ onWeg }) { useEffect(onWeg, []); return null; }
// Sprachen nur als Flaggen. Der Name steht für Vorleseprogramme dabei. Bei mehr als dreien klappt eine Auswahl auf.
function Sprachen({ liste, lang, setze, t }) {
  if (liste.length < 2) return null;
  const Knopf = ({ s, ...p }) => <Button variant="ghost" size="icon" lang={s.code} aria-label={s.name} title={s.name} aria-pressed={s.code === lang} {...p}><Flagge code={s.flagge} className={cn('ring-offset-2 ring-offset-background', s.code === lang ? 'ring-2 ring-current' : 'opacity-75')} /></Button>;
  if (liste.length <= 3) return <div role="group" aria-label={t('app.sprache')} className="flex">{liste.map(s => <Knopf key={s.code} s={s} onClick={() => setze(s.code)} />)}</div>;
  return <Popover><PopoverTrigger asChild><Button variant="ghost" className="gap-1.5 px-2" aria-label={t('app.sprache')}><Languages /><Flagge code={liste.find(s => s.code === lang)?.flagge || 'un'} /></Button></PopoverTrigger><PopoverContent className="grid grid-cols-4 gap-1.5">{liste.map(s => <PopoverClose key={s.code} asChild><Knopf s={s} onClick={() => setze(s.code)} /></PopoverClose>)}</PopoverContent></Popover>;
}
createRoot(document.getElementById('app')).render(<App />);
