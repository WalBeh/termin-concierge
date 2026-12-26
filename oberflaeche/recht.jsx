// Impressum und Datenschutz, gefüllt aus den Angaben des Betriebs. Entwürfe: vor dem Start prüfen lassen.
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Auffangnetz } from '@/components/auffangnetz';
import { Skeleton } from '@/components/ui/skeleton';
import { ThemaKnopf } from '@/components/thema';
import { useLaden } from '@/lib/server';
import { zeigeLook } from '@/lib/look';
import { Marke } from '@/components/piktogramm';
const T = ({ h, children }) => (
  <section className="grid gap-1.5">
    <h2 className="text-xl font-bold">{h}</h2>
    {children}
  </section>
);
const LAND = { AT: 'Österreich', DE: 'Deutschland', CH: 'Schweiz' };
function Impressum({ s, land }) {
  return (
    <>
      <T h={s.name}>
        <p>
          {s.owner && (
            <>
              {s.owner}
              <br />
            </>
          )}
          {s.street}
          <br />
          {s.city}
          <br />
          {LAND[land]}
        </p>
      </T>
      <T h="Kontakt">
        <p>
          {s.phone && (
            <>
              Telefon: {s.phone}
              <br />
            </>
          )}
          {s.email && <>E-Mail: {s.email}</>}
        </p>
      </T>
      <T h="Unternehmen">
        <p>
          {s.taetigkeit && (
            <>
              Tätigkeit: {s.taetigkeit}
              <br />
            </>
          )}
          {s.uid && (
            <>
              UID-Nummer: {s.uid}
              <br />
            </>
          )}
          {s.kammer && (
            <>
              Kammer oder Verband: {s.kammer}
              <br />
            </>
          )}
          {land === 'AT' && (
            <>
              Österreichische Rechtsvorschriften:{' '}
              <a className="text" href="https://www.ris.bka.gv.at">
                ris.bka.gv.at
              </a>
            </>
          )}
        </p>
      </T>
    </>
  );
}
function Datenschutz({ st }) {
  const s = st.salon,
    erinnern = st.mail && st.services.some(x => x.rhythmus && x.erinnern);
  return (
    <>
      <T h="Wer ist verantwortlich?">
        <p>
          {[s.name, s.owner, s.street, s.city].filter(Boolean).join(', ')}
          {s.email && <>, {s.email}</>}
        </p>
      </T>
      <T h="Was wird gespeichert?">
        <p>
          Für einen Termin: dein Name, deine Handynummer, wenn du sie angibst deine E-Mail-Adresse, dazu Leistung, Tag,
          Uhrzeit und Sprache.{st.services.some(x => x.ort === 'kunde') && ' Bei Terminen bei dir auch deine Adresse.'}
          {st.felder.length > 0 && ` Außerdem deine Antworten auf: ${st.felder.map(f => f.label).join(', ')}.`}
          {st.produkte.length > 0 && ' Und Artikel, die du dazu bestellst.'}{' '}
          {st.concierge &&
            st.services.some(x => x.ort === 'kunde') &&
            ' Zu Beginn und am Ende des Termins kann die Adresse per WhatsApp oder SMS an unsere Ansprechperson gehen.'}{' '}
          Diese Angaben brauchen wir, um den Termin mit dir zu vereinbaren und dich daran zu erinnern (Art. 6 Abs. 1
          lit. b DSGVO). Rufst du bei uns an, sehen wir deine noch gespeicherten Termine und können dir eine ähnliche
          Zeit vorschlagen. Stimmst du im Gespräch zu, dass wir uns deine Zeiten merken, bleiben dafür dein Name, deine
          Handynummer, deine Sprache, dein letzter Besuch je Leistung, Wochentag und Uhrzeit deiner letzten fünf
          Besuche, der mit dir vereinbarte Rhythmus und der Tag deiner Zustimmung länger gespeichert (Art. 6 Abs. 1 lit.
          a DSGVO). Du kannst das jederzeit bei uns widerrufen, dann löschen wir es sofort.
          {erinnern &&
            ' Kreuzt du beim Buchen an, dass wir dich an den nächsten Termin erinnern, merken wir uns dafür deine E-Mail-Adresse, Leistung, Tag und Uhrzeit des letzten Termins, deine Sprache und den Zeitpunkt deiner Zustimmung. Dazu kommt eine verschlüsselte Kennung deiner Handynummer, damit wir dir nicht schreiben, wenn du schon einen Termin hast. Um dir passende Zeiten vorzuschlagen, merken wir uns außerdem Wochentag und Uhrzeit deiner letzten fünf Besuche mit diesem Häkchen, ohne Datum. Das geschieht nur mit deiner Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit widerrufen: über den Link in der E-Mail, auf der Seite deines Termins oder direkt bei uns.'}{' '}
          Ohne deine Zustimmung gibt es keine Kundenkartei. Es gibt keine Werbung und, abgesehen von diesen Vorschlägen,
          keine Auswertung deines Verhaltens.
        </p>
      </T>
      <T h="Wie lange?">
        <p>
          Die Daten zu deinem Termin werden 30 Tage nach dem Termin automatisch gelöscht.
          {st.dep > 0 &&
            ' Bist du mit einer Anzahlung nicht gekommen, bleiben sie 180 Tage. Zahlungsbelege ohne Namen bleiben wegen der gesetzlichen Aufbewahrungspflicht sieben Jahre plus das laufende Jahr.'}{' '}
          {erinnern &&
            'Hast du der Erinnerung an den nächsten Termin zugestimmt, bleiben die Angaben dafür gespeichert, bis die E-Mail verschickt ist oder du dich abmeldest, längstens bis zwei Wochen nach dem passenden Tag. Deine üblichen Zeiten bleiben ohne E-Mail-Adresse länger, damit der nächste Vorschlag passt. Buchst du nicht mehr, löschen wir sie spätestens 180 Tage nach dem passenden Tag. '}
          Hast du zugestimmt, dass wir uns deine Zeiten merken, löschen wir sie zwölf Monate nach deinem letzten Besuch.
          Kommst du in größeren Abständen, bleiben sie bis drei Monate nach dem Tag, an dem der nächste Besuch passen
          würde, also höchstens 27 Monate nach dem letzten. Ein nicht bestätigter Termin verschwindet nach 30 Minuten.
          Sperren wir eine Nummer für Online-Buchungen, bleiben Nummer und Name gespeichert, bis wir die Sperre
          aufheben. Auf Wunsch löschen wir deine Daten früher. Von einer Sperre bleibt dann höchstens die Nummer.
        </p>
      </T>
      <T h="Wer hilft dabei?">
        <p>
          Die Seite und der Kalender laufen bei Cloudflare, die Termine liegen in der EU. Name, Kontakt und die übrigen
          Angaben zu deinem Termin sind dort verschlüsselt gespeichert.{st.mail && ' E-Mails verschickt Resend (USA).'}
          {st.melden &&
            ' Von dort erfahren wir, ob eine E-Mail zugestellt wurde. Ob du sie öffnest oder etwas antippst, erfassen wir nicht.'}
          {st.dep > 0 && ' Zahlungen wickelt Stripe ab, wir sehen deine Kartendaten nie.'}
          {st.bot && ' Cloudflare Turnstile prüft beim Buchen, ob ein Mensch bucht.'} Nachrichten per WhatsApp laufen
          über Meta, dafür gilt deine Einwilligung beim Buchen. Schreibst du uns über „Schreib uns“, öffnet sich dein
          eigenes WhatsApp oder Mailprogramm, die Seite selbst speichert davon nichts. Du kannst sie jederzeit bei uns
          widerrufen.
        </p>
      </T>
      <T h="Was merkt sich dein Browser?">
        <p>
          Sprache und Hell oder Dunkel, wenn du sie umstellst. Deine Termine nur, wenn du das beim Buchen ankreuzt,
          höchstens 60 Tage. Dann zeigt dir die Startseite auf diesem Gerät deine nächsten Termine und ihren Stand. Mit
          „Vergessen“ löschst du das sofort.
        </p>
      </T>
      <T h="Schutz vor Missbrauch">
        <p>
          Damit niemand den Kalender mit falschen Buchungen füllt, zählt der Server Anfragen je Anschluss. Dafür
          speichert er höchstens einen Tag lang eine verschlüsselte Kennung statt der IP-Adresse (berechtigtes
          Interesse, Art. 6 Abs. 1 lit. f DSGVO).
        </p>
      </T>
      <T h="Deine Rechte">
        <p>
          Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und Übertragung deiner Daten verlangen oder
          widersprechen. Schreib oder ruf dafür einfach bei uns an.{' '}
          {st.land === 'AT' ? (
            <>
              Beschweren kannst du dich bei der Österreichischen Datenschutzbehörde,{' '}
              <a className="text" href="https://www.dsb.gv.at">
                dsb.gv.at
              </a>
              .
            </>
          ) : (
            'Beschweren kannst du dich bei der zuständigen Datenschutzbehörde.'
          )}
        </p>
      </T>
    </>
  );
}
function App() {
  const { stand: st } = useLaden('/impressum'),
    imp = location.pathname.startsWith('/impressum');
  useEffect(() => {
    if (st) zeigeLook(st.look, `${imp ? 'Impressum' : 'Datenschutz'}, ${st.salon.name}`);
  }, [st]);
  return (
    <div className="mx-auto max-w-2xl px-4 pb-16">
      <header className="flex items-center justify-between py-3">
        <a href="/" aria-label="Zur Terminbuchung">
          {st && <Marke look={st.look} name={st.salon.name} />}
        </a>
        <ThemaKnopf />
      </header>
      <main className="grid gap-7 pt-4">
        <h1 className="text-4xl font-bold">{imp ? 'Impressum' : 'Datenschutz'}</h1>
        {!st ? (
          <Skeleton className="h-64" />
        ) : imp ? (
          <Impressum s={st.salon} land={st.land} />
        ) : (
          <Datenschutz st={st} />
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById('app')).render(
  <Auffangnetz fuer="kunde">
    <App />
  </Auffangnetz>,
);
