// Alles, was der Betrieb in der Verwaltung tun kann. Der Name einer Aktion ist das Feld op in der Anfrage an /api/admin/op.
// Eine Aktion bekommt den Salon, die Anfrage und den Vorgang (siehe vorgang.js). Sie gibt zurück, was die Oberfläche zusätzlich wissen soll,
// zum Beispiel { undo } für „Rückgängig“. Gibt sie eine fertige Antwort zurück, hat sich nichts geändert, und niemand wird benachrichtigt.
// Prüfen und Speichern gehören ohne await dazwischen zusammen. Musste eine Aktion warten, liest sie danach neu.
import { json, must } from '../hilfen.js';
import { aktionen as betrieb } from './betrieb.js';
import { aktionen as kunden } from './kunden.js';
import { aktionen as sprachen } from './sprachen.js';
import { aktionen as termine } from './termine.js';
import { aktionen as test } from './test.js';
import { aktionen as verbindungen } from './verbindungen.js';
import { vorgang } from './vorgang.js';
import { aktionen as zeiten } from './zeiten.js';

const ALLE = { ...termine, ...zeiten, ...kunden, ...betrieb, ...sprachen, ...verbindungen },
  LOKAL = { ...ALLE, ...test };

export async function fuehreAus(salon, x, session) {
  const l = salon.env.LOKAL === '1' ? LOKAL : ALLE;
  must(Object.hasOwn(l, x.op), 'Das kennt die App nicht.');
  const r = await l[x.op](salon, x, vorgang(salon, x, session));
  if (r instanceof Response) return r;
  await salon.changed();
  return json({ ok: true, undo: null, ...r });
}
