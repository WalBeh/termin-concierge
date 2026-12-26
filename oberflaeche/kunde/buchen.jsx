// Zweiter Schritt: Name und Nummer, eigene Fragen des Betriebs, dann buchen.
import {
  CalendarDays,
  Clock,
  CreditCard,
  House,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Ticket,
  Video,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { Feld, Haken } from '@/components/feld';
import { Piktogramm } from '@/components/piktogramm';
import { bildUrl } from '@/lib/bild';
import { api, jetzt, useTakt } from '@/lib/server';
import { T, dauer, kiHinweis, letzter, name, preis, tagText } from './sprache.js';
import { Gewaehlt } from './zeiten.jsx';

// Öffnet die Karten-App des Geräts, geladen wird erst beim Antippen
const karte = ziel =>
  (/iPhone|iPad|Macintosh/.test(navigator.userAgent)
    ? 'https://maps.apple.com/?q='
    : 'https://www.google.com/maps/search/?api=1&query=') + encodeURIComponent(ziel);

// weg: Die Adresse führt zur Karten-App
export function Zettel({ b, c, zeilen, weg }) {
  const s = T.svc(b.svc),
    ort = b.ort || s?.ort || 'hier',
    O = { kunde: House, online: Video, hier: MapPin }[ort],
    a = c.st.salon,
    hier = b.adr || [a.name, a.street, a.city].filter(Boolean).join(', ');
  return (
    <Card data-slot="zettel" className="gap-0 overflow-hidden p-0 sm:p-0">
      {s?.bild && <img src={bildUrl(s)} alt="" className="aspect-3/2 w-full object-cover" />}
      <div className="flex items-center gap-4 bg-primary p-5 text-primary-foreground">
        <Piktogramm name={s?.icon || c.st.look.icon} className="size-9 shrink-0" />
        <span className="grid">
          <b className="text-xl leading-tight">{name(c, b)}</b>
          <span>{dauer(c, b.dur)}</span>
        </span>
      </div>
      <dl className="grid gap-3 p-5">
        <div className="flex items-center gap-3">
          <dt>
            <CalendarDays className="size-5 text-muted-foreground" />
          </dt>
          <dd className="text-lg font-semibold">{tagText(b, c.now, c.lang)}</dd>
        </div>
        <div className="flex items-center gap-3">
          <dt>
            <Clock className="size-5 text-muted-foreground" />
          </dt>
          <dd className="text-4xl leading-none font-bold tabular-nums">{T.hm(b.s)}</dd>
        </div>
        <div className="flex items-center gap-3">
          <dt>
            <O className="size-5 text-muted-foreground" />
          </dt>
          <dd>
            {ort === 'hier' ? (
              weg && (b.adr || a.street) ? (
                <a className="text" href={karte(hier)} target="_blank" rel="noopener noreferrer">
                  {hier}
                </a>
              ) : (
                b.adr || (
                  <>
                    {hier}
                    {c.st.adrSpaet && ['req', 'verify', 'pay', undefined].includes(b.st) && (
                      <span className="block text-sm text-muted-foreground">{c.t('ort.spaeter')}</span>
                    )}
                  </>
                )
              )
            ) : ort === 'online' ? (
              c.t('ort.online')
            ) : (
              b.adr || c.t('ort.kunde')
            )}
          </dd>
        </div>
        <div className="grid gap-1 border-t pt-3 empty:hidden">
          {b.prod?.map(p => (
            <div key={p.id} className="flex justify-between gap-3">
              <dt>
                {p.n} × {c.t('inhalt.produkt.' + p.id) || p.name}
              </dt>
              <dd className="tabular-nums">{c.geld(p.n * p.price)}</dd>
            </div>
          ))}
          {zeilen.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt>{k}</dt>
              <dd className="text-right font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </div>
        {kiHinweis(c) && (
          <p data-slot="ki" className="text-xs text-muted-foreground">
            {kiHinweis(c)}
          </p>
        )}
      </dl>
    </Card>
  );
}
// Zeilen unter dem Termin: Preis, Anzahlung, Rest
export function rechnung(c, b, dep, anzahlText) {
  const { t } = c,
    prod = (b.prod || []).reduce((n, p) => n + p.n * p.price, 0),
    fest = b.price != null && !b.ab,
    p = preis(c, b),
    r = p ? [[t('buchung.preis'), p]] : [];
  if (prod && fest) r.push([t('buchung.summe'), c.geld(b.price + prod)]);
  if (dep) {
    r.push([anzahlText, c.geld(dep)]);
    if (fest) r.push([t('buchung.rest'), c.geld(Math.max(0, b.price + prod - dep))]);
  }
  return r;
}
export function Countdown({ bis, onEnde }) {
  useTakt(1000);
  const n = Math.max(0, Math.ceil((bis - jetzt()) / 1000)),
    fertig = useRef(false);
  useEffect(() => {
    if (n === 0 && !fertig.current) {
      fertig.current = true;
      onEnde?.();
    }
  });
  return (
    <b className="tabular-nums">
      {Math.floor(n / 60)}:{String(n % 60).padStart(2, '0')}
    </b>
  );
}
function Roboterschutz({ site, lang, onToken, runde }) {
  const ref = useRef(null);
  useEffect(() => {
    let id,
      weg = false;
    const los = () => {
      if (!weg && ref.current)
        id = window.turnstile.render(ref.current, {
          sitekey: site,
          language: lang.split('-')[0],
          callback: onToken,
          'expired-callback': () => onToken(''),
        });
    };
    if (window.turnstile) los();
    else {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.onload = los;
      document.head.append(s);
    }
    return () => {
      weg = true;
      if (id != null) window.turnstile?.remove(id);
    };
  }, [site, lang, runde]);
  return <div ref={ref} />;
}

export function Buchen({ c, probe, zeit, svc, halten, form, setForm, onZurueck, onWeg, onFertig, onAbgelaufen }) {
  const { t, st } = c,
    s = T.svc(svc),
    dep = st.dep,
    [fehler, setFehler] = useState({}),
    [laeuft, setLaeuft] = useState(false),
    [runde, setRunde] = useState(0),
    box = useRef(null),
    frei = t('buchung.freiwillig');
  const set = (k, v) => {
      setForm(f => ({ ...f, [k]: v }));
      setFehler({});
    },
    setF = (id, v) => set('felder', { ...form.felder, [id]: v });
  const via = st.mail ? form.via : 'wa',
    adr = s.ort === 'kunde' ? form.adr : s.wo,
    gutschein = dep > 0 && form.pay === 'voucher',
    prod = st.produkte.map(p => ({ ...p, n: form.prod[p.id] || 0 })).filter(p => p.n);
  useEffect(() => {
    if (Object.keys(fehler).length) box.current?.querySelector('[aria-invalid=true]')?.focus();
  }, [fehler]);
  async function los(e) {
    e.preventDefault();
    if (laeuft) return;
    const nein = (k, m) => setFehler({ [k]: t(m) });
    if (form.name.trim().length < 2) return nein('name', 'fehler.name');
    if (!T.phoneOk(form.phone)) return nein('phone', 'fehler.telefon');
    if (via === 'mail' && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return nein('email', 'fehler.email');
    if (s.ort === 'kunde' && form.adr.trim().length < 5) return nein('adr', 'fehler.adresse');
    for (const f of st.felder) {
      const v = form.felder[f.id];
      if (f.pflicht && (v == null || v === false || (typeof v === 'string' && !v.trim())))
        return nein('f_' + f.id, 'fehler.feld');
    }
    if (via === 'wa' && !form.okwa) return nein('okwa', st.mail ? 'fehler.whatsapp.mail' : 'fehler.whatsapp');
    if (dep && !(form.ok1 && form.ok2)) return nein(form.ok1 ? 'ok2' : 'ok1', 'fehler.hinweise');
    setLaeuft(true);
    try {
      const r = await api('/book', {
        d: zeit.d,
        s: zeit.s,
        svc,
        hid: halten?.hid,
        name: form.name,
        phone: form.phone,
        email: via === 'mail' ? form.email : '',
        adr: form.adr,
        felder: form.felder,
        prod: form.prod,
        via,
        lang: c.lang,
        pay: form.pay,
        code: form.code,
        ok1: form.ok1,
        ok2: form.ok2,
        bot: form.bot,
        ...(probe ? { probe } : {}),
      });
      if (r.probe) return onFertig(r, { ...zeit, ...s, svc, prod, adr, via });
      if (letzter()) await api('/last', { d: zeit.d, s: zeit.s, svc, t: r.token }).catch(() => {});
      if (r.url) {
        history.replaceState(null, '', '/#t=' + r.token);
        location.href = r.url;
        return;
      } // „Zurück“ von der Zahlung führt zum Termin
      onFertig(r, { ...zeit, ...s, svc, prod, adr, via });
    } catch (err) {
      setLaeuft(false);
      setForm(f => ({ ...f, bot: '' }));
      setRunde(n => n + 1);
      if (err.daten.taken) return onWeg(zeit);
      const k = err.daten.field;
      setFehler({
        [['name', 'phone', 'email', 'code', 'ok1', 'adr'].includes(k) || k?.startsWith('f_') ? k : 'alles']:
          c.fehler(err),
      });
    }
  }
  const hinweis = k =>
    fehler[k] && (
      <p role="alert" className="font-medium text-destructive">
        {fehler[k]}
      </p>
    );
  return (
    <div className="mx-auto grid w-full max-w-xl gap-5">
      <h1 className="text-3xl font-bold">{t('buchung.titel')}</h1>
      <div className="grid gap-3">
        <Gewaehlt c={c} s={s} zeit={zeit} onAendern={onZurueck} />
        {halten?.until && (
          <p className="text-sm text-muted-foreground">
            {t('buchung.reserviert')} <Countdown bis={halten.until} onEnde={onAbgelaufen} />
          </p>
        )}
        {st.adrSpaet && (s.ort || 'hier') === 'hier' && (
          <p data-slot="ort-spaeter" className="flex gap-2 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0" />
            {t('ort.spaeter')}
          </p>
        )}
        {kiHinweis(c) && (
          <p data-slot="ki" className="text-xs text-muted-foreground">
            {kiHinweis(c)}
          </p>
        )}
      </div>
      <form ref={box} onSubmit={los} noValidate className="grid min-w-0 grid-cols-1 gap-5">
        <Feld
          label={t('buchung.name')}
          autoComplete="name"
          value={form.name}
          onChange={v => set('name', v)}
          fehler={fehler.name}
        />
        <Feld
          label={t('buchung.telefon')}
          hint={t('buchung.telefon.hinweis', { vorwahl: st.land === 'AT' ? '+49' : '+43' })}
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={v => set('phone', v)}
          fehler={fehler.phone}
        />
        {s.ort === 'kunde' && (
          <Feld
            label={t('buchung.adresse')}
            hint={t('buchung.adresse.hinweis')}
            autoComplete="street-address"
            value={form.adr}
            onChange={v => set('adr', v)}
            fehler={fehler.adr}
          />
        )}
        {st.felder.map(f => {
          const k = 'inhalt.feld.' + f.id,
            v = form.felder[f.id],
            p = { key: f.id, fehler: fehler['f_' + f.id], onChange: x => setF(f.id, x) },
            label = t(k),
            zusatz = f.pflicht ? undefined : frei;
          if (f.typ === 'janein')
            return (
              <div key={f.id} className="grid gap-1.5">
                <Haken checked={v === true} onChange={x => setF(f.id, x)} fehler={!!fehler['f_' + f.id]}>
                  {label}
                </Haken>
                {hinweis('f_' + f.id)}
              </div>
            );
          if (f.typ === 'auswahl' && f.optionen.length <= 3)
            return (
              <div key={f.id} className="grid gap-2">
                <span className="font-medium" id={'f' + f.id}>
                  {label}
                  {zusatz && <span className="font-normal text-muted-foreground"> ({zusatz})</span>}
                </span>
                <RadioGroup
                  aria-labelledby={'f' + f.id}
                  aria-invalid={!!fehler['f_' + f.id] || undefined}
                  className="grid-cols-1 min-[380px]:grid-cols-2"
                  value={v == null ? '' : String(v)}
                  onValueChange={x => setF(f.id, +x)}
                >
                  {f.optionen.map((_, i) => (
                    <RadioCard key={i} value={String(i)}>
                      {t(`${k}.${i + 1}`)}
                    </RadioCard>
                  ))}
                </RadioGroup>
                {hinweis('f_' + f.id)}
              </div>
            );
          const { key, ...rest } = p;
          return (
            <Feld
              key={key}
              label={label}
              zusatz={zusatz}
              value={v ?? ''}
              {...rest}
              {...(f.typ === 'auswahl'
                ? { liste: f.optionen.map((_, i) => [i, t(`${k}.${i + 1}`)]), placeholder: t('buchung.waehlen') }
                : { lang: f.typ === 'lang', maxLength: f.typ === 'lang' ? 500 : 80 })}
            />
          );
        })}
        {st.produkte.length > 0 && (
          <div className="grid gap-2">
            <div>
              <b className="font-medium">{t('buchung.produkte')}</b>
              <p className="text-sm text-muted-foreground">{t('buchung.produkte.hinweis')}</p>
            </div>
            <ItemGroup>
              {st.produkte.map(p => {
                const n = form.prod[p.id] || 0,
                  zahl = x => set('prod', { ...form.prod, [p.id]: Math.max(0, Math.min(9, x)) }),
                  label = t('inhalt.produkt.' + p.id);
                return (
                  <Item key={p.id}>
                    <ItemMedia>
                      <Piktogramm name={p.icon} />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{label}</ItemTitle>
                      <ItemDescription>{c.geld(p.price)}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {n > 0 && (
                        <>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`${label}: ${t('buchung.weniger')}`}
                            onClick={() => zahl(n - 1)}
                          >
                            <Minus />
                          </Button>
                          <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">
                            {n}
                          </span>
                        </>
                      )}
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`${label}: ${t('buchung.mehr')}`}
                        onClick={() => zahl(n + 1)}
                      >
                        <Plus />
                      </Button>
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          </div>
        )}
        {st.mail && (
          <div className="grid gap-2">
            <span className="font-medium" id="h-via">
              {t('buchung.via')}
            </span>
            <RadioGroup aria-labelledby="h-via" className="grid-cols-2" value={via} onValueChange={v => set('via', v)}>
              <RadioCard value="wa" punkt={false}>
                <MessageCircle className="size-5" />
                WhatsApp
              </RadioCard>
              <RadioCard value="mail" punkt={false}>
                <Mail className="size-5" />
                {t('buchung.email')}
              </RadioCard>
            </RadioGroup>
          </div>
        )}
        {via === 'mail' && (
          <Feld
            label={t('buchung.email')}
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={v => set('email', v)}
            fehler={fehler.email}
          />
        )}
        {dep > 0 && (
          <>
            <div className="grid gap-2">
              <span className="font-medium" id="h-pay">
                {t('buchung.anzahlung')} {c.geld(dep)}
              </span>
              <RadioGroup
                aria-labelledby="h-pay"
                className="grid-cols-2"
                value={form.pay}
                onValueChange={v => set('pay', v)}
              >
                <RadioCard value="card" punkt={false}>
                  <CreditCard className="size-5" />
                  {t('buchung.karte')}
                </RadioCard>
                <RadioCard value="voucher" punkt={false}>
                  <Ticket className="size-5" />
                  {t('buchung.gutschein')}
                </RadioCard>
              </RadioGroup>
            </div>
            {gutschein && (
              <Feld
                label={t('buchung.code')}
                autoCapitalize="characters"
                autoComplete="off"
                value={form.code}
                onChange={v => set('code', v)}
                fehler={fehler.code}
              />
            )}
            <Alert>
              <AlertDescription>
                {t('buchung.regeln', { stunden: T.cfg.cancel, betrieb: st.salon.name })}
              </AlertDescription>
            </Alert>
          </>
        )}
        <div className="grid gap-4">
          {via === 'wa' && (
            <Haken checked={form.okwa} onChange={v => set('okwa', v)} fehler={!!fehler.okwa}>
              {t('buchung.whatsapp', { betrieb: st.salon.name })}
            </Haken>
          )}
          {hinweis('okwa')}
          {dep > 0 && (
            <>
              <Haken checked={form.ok1} onChange={v => set('ok1', v)} fehler={!!fehler.ok1}>
                {t('buchung.ok.regeln')}
              </Haken>
              <Haken checked={form.ok2} onChange={v => set('ok2', v)} fehler={!!fehler.ok2}>
                {t('buchung.ok.frist')}
              </Haken>
            </>
          )}
          {hinweis('ok1')}
          {hinweis('ok2')}
        </div>
        {st.bot && (
          <Roboterschutz site={st.bot} lang={c.lang} onToken={v => setForm(f => ({ ...f, bot: v }))} runde={runde} />
        )}
        {fehler.alles && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{fehler.alles}</AlertDescription>
          </Alert>
        )}
        {(dep > 0 || prod.length > 0) && (
          <dl data-slot="rechnung" className="grid gap-1 border-t pt-4">
            {prod.map(p => (
              <div key={p.id} className="flex justify-between gap-3">
                <dt>
                  {p.n} × {t('inhalt.produkt.' + p.id) || p.name}
                </dt>
                <dd className="tabular-nums">{c.geld(p.n * p.price)}</dd>
              </div>
            ))}
            {rechnung(c, { ...s, prod }, dep, t('buchung.anzahlen')).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt>{k}</dt>
                <dd className="text-right font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <Button type="submit" size="lg" disabled={laeuft}>
          {laeuft
            ? t('app.moment')
            : gutschein
              ? t('buchung.einloesen')
              : dep
                ? t('buchung.zahlen', { preis: c.geld(dep) })
                : t(via === 'wa' && !st.wa ? 'buchung.anfragen' : 'buchung.buchen')}
        </Button>
        <p className="text-sm text-muted-foreground">
          {t('buchung.daten')}{' '}
          <a className="text" href="/datenschutz">
            {t('app.datenschutz')}
          </a>
        </p>
      </form>
    </div>
  );
}
