// Buchungsverlauf auf der Kundenseite: Browser-History (Zurück/Vor), Kurz-Reservierung (/hold, /unhold), Direktlinks und Probebuchung.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from '@/components/ui/sonner';
import { api, jetzt } from '@/lib/server';
import { T, angebot } from './sprache.js';

export const LEER = {
  name: '',
  phone: '',
  email: '',
  adr: '',
  felder: {},
  prod: {},
  via: 'wa',
  okwa: false,
  pay: 'card',
  code: '',
  ok1: false,
  ok2: false,
  bot: '',
};

// Probebuchung aus der Verwaltung. Gilt nur für diesen Tab und bleibt dort auch nach dem Neuladen, damit aus der Probe nie eine echte Buchung wird.
export const PROBE = (() => {
  try {
    if (location.hash === '#probe') {
      sessionStorage.setItem('probe', '1');
      history.replaceState(null, '', '/');
    }
    return sessionStorage.getItem('probe') === '1';
  } catch {
    return false;
  }
})();
export const probeEnde = () => {
  try {
    sessionStorage.removeItem('probe');
  } catch {}
  location.replace('/admin');
};

export const tokenAus = () => location.hash.match(/^#t=([\w-]{20,40})$/)?.[1] || null;
// Links aus der Erinnerung an den nächsten Termin: #wieder und #buchen nennen Angebot, Tag und Minute, #aus meldet ab.
// #angebot=… ist der eigene Link eines Angebots, den der Betrieb verteilt.
export const linkAus = () => {
  const a = location.hash.match(/^#angebot=([a-z][a-z0-9_-]{0,30})$/)?.[1];
  if (a) return { art: 'angebot', svc: a };
  const m = location.hash.match(/^#(wieder|buchen)=([a-z][a-z0-9_-]{0,30})\.(\d{4}-\d\d-\d\d)\.(\d{1,4})$/),
    aus = location.hash.match(/^#aus=([0-9a-f]{32})$/)?.[1];
  return aus ? { aus } : m && { art: m[1], svc: m[2], d: m[3], s: +m[4] };
};

// Jeder Schritt beim Buchen ist ein Eintrag im Verlauf des Browsers: { schritt: angebot | tag | uhrzeit | form, von, svc, tag, zeit, hid }.
// So führt die Zurück-Taste einen Schritt zurück statt von der Seite weg, und Neuladen bleibt, wo man war. Am Computer stehen die ersten drei zusammen auf einer Seite.
const SCHRITTE = ['angebot', 'tag', 'uhrzeit'],
  lage = () => {
    const x = history.state || {},
      k = x.schritt === 'form' ? x.von : x.schritt;
    return { schritt: SCHRITTE.includes(k) ? k : 'angebot', svc: x.svc || null, tag: x.tag || null };
  };

const schmal = matchMedia('(max-width: 767px)');
export const useHandy = () =>
  useSyncExternalStore(
    f => {
      schmal.addEventListener('change', f);
      return () => schmal.removeEventListener('change', f);
    },
    () => schmal.matches,
  );

export const gemerkt = () => {
  try {
    return localStorage.getItem('sprache') || 'auto';
  } catch {
    return 'auto';
  }
};

export const zuWann = () => setTimeout(() => document.getElementById('wann')?.scrollIntoView({ behavior: 'smooth' }));

export function useBuchungsVerlauf({ st, texte, t, fehlerText, laden }) {
  const [probe, setProbe] = useState(null),
    [token, setToken] = useState(tokenAus),
    [link, setLink] = useState(linkAus),
    [svc, setSvc] = useState(() => lage().svc),
    [schritt, setSchritt] = useState(() => lage().schritt),
    [tag, setTag] = useState(() => lage().tag),
    handy = useHandy(),
    [wunsch, setWunsch] = useState(null),
    [um, setUm] = useState(null),
    [knapp, setKnapp] = useState(false),
    [seite, setSeite] = useState('kalender'),
    [zeit, setZeit] = useState(null),
    [halten, setHalten] = useState(null),
    [form, setForm] = useState(LEER),
    [gesendet, setGesendet] = useState(null);

  const wartet = useRef(false),
    lauf = useRef(0),
    hid = useRef(history.state?.hid),
    verlauf = useRef(null),
    folge = useRef(null);

  useEffect(() => {
    if (PROBE) api('/probe').catch(e => e.status === 401 && probeEnde());
  }, []);

  useEffect(() => {
    history.scrollRestoration = 'manual';
    const f = () => verlauf.current?.();
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []); // kommt auch, wenn sich nur der Teil nach # ändert

  // Aus der E-Mail: das Angebot ist schon gewählt. Eine angetippte Zeit wird gleich reserviert, ist sie weg, stehen die nächsten da.
  useEffect(() => {
    if (link?.art && st && texte) {
      setLink(null);
      history.replaceState(null, '', '/');
      folge.current?.(link);
    }
  }, [link, st, texte]);

  // Neu geladen, während das Formular offen war: dieselbe Zeit noch einmal reservieren
  const bereit = !!st && !!texte;
  useEffect(() => {
    if (bereit && history.state?.schritt === 'form') verlauf.current?.();
  }, [bereit]);

  const now = st ? T.wien(jetzt()) : null,
    da = now ? angebot(now) : [],
    leistung = da.some(s => s.id === svc) ? svc : (da.find(s => T.spanne(s, now)[0] === now.d) || da[0])?.id,
    gewaehlt = da.length === 1 || da.some(s => s.id === svc),
    stufe = !handy
      ? 'alles'
      : !gewaehlt || (da.length > 1 && schritt === 'angebot')
        ? 'angebot'
        : schritt === 'uhrzeit' && tag
          ? 'uhrzeit'
          : 'tag';

  const setze = x => {
    if ('schritt' in x) setSchritt(x.schritt);
    if ('svc' in x) setSvc(x.svc);
    if ('tag' in x) setTag(x.tag);
  };
  // Ein neuer Eintrag im Verlauf, oder mit ersetzen der jetzige neu beschrieben. von merkt sich, was davor zu sehen war.
  const gehe = (x, ersetzen) => {
    const alt = history.state || {};
    history[ersetzen ? 'replaceState' : 'pushState'](
      { ...alt, zeit: undefined, hid: undefined, von: ersetzen ? alt.von : alt.schritt || 'angebot', ...x },
      '',
      '/',
    );
    setze(x);
  };
  const zurueck = ziel => (history.state?.von === ziel ? history.back() : gehe({ schritt: ziel, von: null }, true));
  const frei = () => {
    if (halten?.hid) api('/unhold', { hid: halten.hid }).catch(() => {});
    setHalten(null);
    setZeit(null);
  };
  const heim = () => {
    lauf.current++;
    frei();
    if (location.hash || zeit || gesendet || probe || (handy && stufe !== 'angebot'))
      history.pushState({ schritt: 'angebot' }, '', '/');
    setSchritt('angebot');
    setToken(null);
    setLink(null);
    setGesendet(null);
    setProbe(null);
    scrollTo(0, 0);
  };

  const zuSpaet = x => {
    gehe({ schritt: 'tag', von: null, svc: x.svc || leistung, tag: null }, true);
    setZeit(null);
    setHalten(null);
    setWunsch(null);
    setUm(x);
    setKnapp(true);
    setSeite('schnell');
    laden();
    zuWann();
  };

  // Reserviert die Zeit und öffnet das Formular. nochmal: Der Eintrag im Verlauf ist schon da, nach Neuladen oder „Vor“.
  async function waehle(x, nochmal) {
    if (wartet.current) return;
    wartet.current = true;
    const nr = lauf.current,
      neu = { svc: x.svc || leistung, tag: x.d },
      z = { d: x.d, s: x.s };
    try {
      const h = await api('/hold', { ...z, svc: neu.svc, hid: hid.current, ...(PROBE ? { probe: true } : {}) });
      hid.current = h.hid;
      if (nr !== lauf.current) {
        if (h.hid) api('/unhold', { hid: h.hid }).catch(() => {});
        return;
      } // inzwischen woanders
      if (!nochmal) gehe(neu, true);
      gehe({ schritt: 'form', zeit: z, hid: h.hid }, nochmal);
      setSchritt(lage().schritt);
      setHalten(h);
      setZeit(z);
      setKnapp(false);
      scrollTo(0, 0);
    } catch (e) {
      if (nr !== lauf.current) return;
      if (e.daten?.taken) return zuSpaet(x);
      if (nochmal) gehe({ schritt: lage().schritt, von: null }, true);
      toast.error(fehlerText(e));
    } finally {
      wartet.current = false;
    }
  }

  // Zurück, vor oder ein persönlicher Link: zeigen, was zu diesem Eintrag gehört
  verlauf.current = () => {
    const x = history.state || {},
      ziel = tokenAus(),
      l = linkAus(),
      amFormular = !!zeit;
    lauf.current++;
    frei();
    setToken(ziel);
    setLink(l);
    setGesendet(null);
    setProbe(null);
    setKnapp(false);
    if (ziel || l) return scrollTo(0, 0);
    setze(lage());
    if (x.schritt === 'form') return waehle({ ...x.zeit, svc: x.svc }, true);
    if (amFormular && !handy) zuWann();
    else scrollTo(0, 0);
  };

  folge.current = x => {
    if (!st.web) return;
    if (!da.some(s => s.id === x.svc)) {
      if (x.art === 'angebot') toast.error(t('fehler.leistung'));
      return;
    }
    gehe({ schritt: 'tag', von: null, svc: x.svc, tag: null }, true);
    if (x.art === 'angebot') {
      if (!handy) zuWann();
    } else if (x.art === 'buchen') waehle(x);
    else {
      setUm({ d: x.d, s: x.s });
      setWunsch(null);
      setSeite('schnell');
      zuWann();
    }
  };

  const loslassen = () => history.back(); // gibt die Zeit frei, siehe verlauf
  const nimm = id => {
    setUm(null);
    setKnapp(false);
    setWunsch(null);
    gehe({ svc: id }, true);
    gehe({ schritt: 'tag', tag: null });
  };
  const nimmTag = d => {
    if (!handy) return setTag(d);
    gehe({ tag: d }, true);
    gehe({ schritt: 'uhrzeit' });
  };
  const wiederBuchen = b => {
    heim();
    gehe({ schritt: 'tag', von: null, svc: T.svc(b.svc) ? b.svc : svc, tag: null }, true);
    const r = T.svc(b.svc)?.rhythmus;
    setUm({ d: r ? T.wiederAm(b.d, r) : T.add(b.d, 35), s: b.s });
    setWunsch(null);
    setSeite('schnell');
    zuWann();
  };
  const gebucht = (r, b) => {
    setForm(f => ({ ...LEER, name: f.name, phone: f.phone, email: f.email, adr: f.adr, via: f.via }));
    setZeit(null);
    setHalten(null);
    if (r.probe) {
      setProbe(r.probe);
      history.replaceState({ schritt: 'gesendet' }, '', '/');
      if (r.st === 'verify') setGesendet(b);
    } else if (r.token) {
      history.replaceState(null, '', '/#t=' + r.token);
      setToken(r.token);
    } else {
      history.replaceState({ schritt: 'gesendet' }, '', '/');
      setGesendet(b);
    }
    scrollTo(0, 0);
  };

  return {
    now,
    da,
    leistung,
    stufe,
    handy,
    probe,
    token,
    link,
    svc,
    setSvc,
    tag,
    wunsch,
    setWunsch,
    um,
    setUm,
    knapp,
    setKnapp,
    seite,
    setSeite,
    zeit,
    halten,
    form,
    setForm,
    gesendet,
    setGesendet,
    daheim: !token && !link?.aus && !gesendet && !probe && !zeit,
    gehe,
    zurueck,
    heim,
    zuSpaet,
    waehle,
    loslassen,
    nimm,
    nimmTag,
    wiederBuchen,
    gebucht,
  };
}
