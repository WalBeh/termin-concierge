import { TABELLEN } from './salon/tabellen.js';
// Was eine Sicherung enthält. test/sicherung.test.mjs vergleicht beide Listen mit der Datenbank, damit eine neue Tabelle nicht vergessen wird.
export const KENNZEICHEN = 'termin-concierge-sicherung',
  FORMAT = 1;
const mit = x => Object.keys(TABELLEN).filter(t => !!TABELLEN[t].sicherung === x);
export const DABEI = mit(true),
  OHNE = mit(false); // Anmeldungen und Zähler gegen Missbrauch
// Einträge in der Tabelle werte. Passwort und Schlüssel fremder Dienste hängen am APP_SECRET der alten Installation und werden neu eingetragen.
export const WERTE = ['cfg', 'abo', 'kennung', 'beiseite', 'logo', 'titel', 'portrait'],
  WERTE_OHNE = ['passwort', 'codeBenutzt', 'schluesselProbe', 'gesichert', 'tag', 'sv', 'waOk', 'mailProbe', 'kiStand'],
  WERTE_TEILE = ['sprache:', 'bild:'],
  WERTE_TEILE_OHNE = ['geheim:', 'ki:']; /* Übersetzungen der KI entstehen nach dem Einspielen neu */
