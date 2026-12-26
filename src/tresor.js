// Tresor für Kundendaten: ver- und entschlüsselt mit KUNDEN_SCHLUESSEL, getrennt von APP_SECRET.
// Alles hier läuft ohne Wartezeit (node:crypto statt crypto.subtle), damit im Salon zwischen Prüfen und Eintragen keine Pause entsteht.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

const V = 'k1.'; // Kennzeichen für verschlüsselte Werte, zugleich die Version des Verfahrens
export const istZu = x => typeof x === 'string' && x.startsWith(V);
export const gueltig = s => /^[A-Za-z0-9_-]{43}$/.test(s || ''); // 32 zufällige Bytes

export function tresor(schluessel) {
  // Für jeden Zweck ein eigener abgeleiteter Schlüssel
  const teil = zweck =>
      createHmac('sha256', Buffer.from(schluessel, 'base64url'))
        .update('termin-concierge:' + zweck)
        .digest(),
    aes = teil('daten'),
    mac = teil('kennung');
  return {
    // ort bindet den Wert an seine Stelle: In eine andere Zeile kopiert, lässt er sich nicht öffnen
    zu(ort, x) {
      const iv = randomBytes(12),
        c = createCipheriv('aes-256-gcm', aes, iv);
      c.setAAD(Buffer.from(ort));
      return V + Buffer.concat([iv, c.update(JSON.stringify(x), 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
    },
    auf(ort, s) {
      const b = Buffer.from(s.slice(V.length), 'base64'),
        d = createDecipheriv('aes-256-gcm', aes, b.subarray(0, 12), { authTagLength: 16 });
      d.setAAD(Buffer.from(ort));
      d.setAuthTag(b.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8'));
    },
    // Gleicher Text ergibt die gleiche Kennung. Damit lässt sich nach etwas suchen, das nicht lesbar gespeichert ist.
    kennung: (zweck, text) =>
      V +
      createHmac('sha256', mac)
        .update(zweck + ':' + text)
        .digest('base64url'),
  };
}
