// Wer nichts Passendes findet, schreibt dem Betrieb direkt. Die Nachricht geht über WhatsApp oder das eigene Mailprogramm, hier wird nichts gespeichert.
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Feld } from '@/components/feld';
import { T, name } from './sprache.js';

const MOBIL = /^\+(436|491[567]|417[4-9])/;
export function Kontakt({ c, svc, vorname = '' }) {
  const { t, st } = c,
    a = st.salon,
    [auf, setAuf] = useState(false),
    [f, setF] = useState({ name: vorname, text: '' }),
    [fehlt, setFehlt] = useState(null),
    box = useRef(null);
  const nummer = T.phoneOk(a.whatsapp || '')
    ? T.phoneKey(a.whatsapp)
    : MOBIL.test(T.phoneKey(a.phone || ''))
      ? T.phoneKey(a.phone)
      : null;
  if (!nummer && !a.email && !a.phone) return null;
  const s = svc && T.svc(svc),
    text = [
      t('kontakt.gruss', { betrieb: a.name, name: f.name.trim() }),
      s && t('kontakt.leistung', { leistung: name(c, s) }),
      f.text.trim(),
    ]
      .filter(Boolean)
      .join('\n\n');
  const set = x => {
    setF(o => ({ ...o, ...x }));
    setFehlt(null);
  };
  const pruefe = e => {
    const k = f.name.trim().length < 2 ? 'name' : f.text.trim().length < 3 ? 'text' : null;
    if (!k) return;
    e.preventDefault();
    setFehlt(k);
    box.current?.querySelector(k === 'name' ? 'input' : 'textarea')?.focus();
  };
  const wege = [
    nummer && [
      MessageCircle,
      'WhatsApp',
      `https://wa.me/${nummer.slice(1)}?text=${encodeURIComponent(text)}`,
      { target: '_blank', rel: 'noopener' },
    ],
    a.email && [
      Mail,
      t('buchung.email'),
      `mailto:${encodeURIComponent(a.email).replace('%40', '@')}?subject=${encodeURIComponent(t('kontakt.betreff', { name: f.name.trim() }))}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`,
      {},
    ],
  ].filter(Boolean);
  return (
    <>
      <p data-slot="kontakt" className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
        {t('kontakt.frage')}
        <Button variant="link" className="px-0" onClick={() => setAuf(true)}>
          {t('kontakt.knopf')}
        </Button>
      </p>
      <Sheet open={auf} onOpenChange={setAuf}>
        <SheetContent
          title={t('kontakt.titel')}
          description={wege.length ? t('kontakt.hinweis') : undefined}
          zu={t('app.schliessen')}
        >
          {wege.length > 0 && (
            <div ref={box} className="grid gap-4">
              <Feld
                label={t('buchung.name')}
                autoComplete="name"
                maxLength={60}
                value={f.name}
                onChange={v => set({ name: v })}
                fehler={fehlt === 'name' && t('fehler.name')}
              />
              <Feld
                label={t('kontakt.anliegen')}
                lang
                maxLength={500}
                placeholder={t('kontakt.beispiel')}
                value={f.text}
                onChange={v => set({ text: v })}
                fehler={fehlt === 'text' && t('fehler.anliegen')}
              />
              <div className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
                {wege.map(([I, l, href, x], i) => (
                  <Button key={l} asChild size="lg" variant={i ? 'outline' : 'default'}>
                    <a href={href} {...x} onClick={pruefe}>
                      <I />
                      {l}
                    </a>
                  </Button>
                ))}
              </div>
            </div>
          )}
          {a.phone && (
            <p className="text-muted-foreground">
              {t('kontakt.anrufen')}{' '}
              <a
                className="text inline-flex items-center gap-1 whitespace-nowrap"
                href={'tel:' + a.phone.replace(/\s/g, '')}
              >
                <Phone className="size-4" />
                {a.phone}
              </a>
            </p>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
