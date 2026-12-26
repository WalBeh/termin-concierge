// Stammdaten des Betriebs für Kundenseite, Impressum und Datenschutz.
import { useState } from 'react';
import { Feld } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const LAENDER = [
  ['AT', 'Österreich'],
  ['DE', 'Deutschland'],
  ['CH', 'Schweiz'],
];

export function Betrieb({ knopf, danach, kurz }) {
  const { cfg, tu } = useApp(),
    [s, set] = useState(cfg.salon),
    [land, setLand] = useState(cfg.land),
    f = (k, label, x) => (
      <Feld
        key={k}
        label={label}
        value={s[k]}
        onChange={v => set({ ...s, [k]: v })}
        fehler={!kurz && ['owner', 'street', 'city', 'phone', 'email'].includes(k) && !s[k]?.trim() && 'Fehlt noch'}
        {...x}
      />
    );
  const gesichert = useOffen([s, land], !kurz);
  return (
    <Form
      onSubmit={async () => {
        if (await tu('cfg', { set: { salon: s, land } }, { ok: 'Gespeichert.' })) {
          gesichert();
          danach?.();
        }
      }}
    >
      {f('name', 'Name des Betriebs')}
      {!kurz && f('slogan', 'Satz darunter', { zusatz: 'freiwillig', hint: 'Steht oben auf der Seite für Kunden.' })}
      {f('owner', 'Dein voller Name', { autoComplete: 'name', hint: 'Muss im Impressum stehen.' })}
      {f('street', 'Straße und Hausnummer', { autoComplete: 'street-address' })}
      {f('city', 'PLZ und Ort')}
      <Feld
        label="Land"
        liste={LAENDER}
        value={land}
        onChange={setLand}
        hint="Bestimmt Feiertage, Währung und Vorwahl."
      />
      {f('phone', 'Telefonnummer für Kunden', { type: 'tel', autoComplete: 'tel' })}
      {f('whatsapp', 'WhatsApp-Nummer für Kunden', {
        type: 'tel',
        zusatz: 'freiwillig',
        hint: 'Damit können dir Kunden schreiben, die keinen Termin finden. Leer lassen, wenn es die Handynummer oben ist.',
      })}
      {f('email', 'Deine E-Mail-Adresse', {
        type: 'email',
        autoComplete: 'email',
        hint: 'Steht im Impressum. Antworten von Kunden landen hier.',
      })}
      {!kurz && (
        <>
          {f('taetigkeit', 'Tätigkeit', { hint: 'So steht sie im Impressum.' })}
          {f('kammer', 'Kammer oder Verband', { zusatz: 'freiwillig' })}
          {f('uid', 'UID-Nummer', { zusatz: 'freiwillig' })}
        </>
      )}
      <Speichern text={knopf} />
    </Form>
  );
}
