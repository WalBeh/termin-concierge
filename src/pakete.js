// Mitgelieferte Sprachpakete. Eine neue Datei in sprachen/ hier eintragen, dann ist sie in jeder Installation dabei.
import de from '../sprachen/de.md';
import deSie from '../sprachen/de-sie.md';
import en from '../sprachen/en.md';
import tr from '../sprachen/tr.md';
import it from '../sprachen/it.md';
import es from '../sprachen/es.md';
import fr from '../sprachen/fr.md';
import bs from '../sprachen/bs.md';
import ro from '../sprachen/ro.md';
import hu from '../sprachen/hu.md';
import '../gemeinsam/sprache.js';
import '../gemeinsam/branchen.js';
const S = globalThis.Sprache,
  B = globalThis.Branchen;
export const PLAN = S.gliederung(de);
export const PAKETE = Object.fromEntries(
  [de, deSie, en, tr, it, es, fr, bs, ro, hu].map(md => {
    const p = S.lies(md);
    return [p.meta.code, p];
  }),
);
// Bosnisch, Kroatisch und Serbisch teilen sich ein Paket. Browser melden dafür verschiedene Kürzel, Meta und Stripe kennen Bosnisch nicht.
export const verwandt = l => (['hr', 'sr', 'sh'].includes(l) ? 'bs' : l);
export const fremd = code => {
  const l = code.split('-')[0];
  return l === 'bs' ? 'hr' : l;
};
export const DE = PAKETE.de.texte;
export const vorlage = c => ({ ...DE, ...B.inhalte(c) });
export const plan = c => [...PLAN, ...Object.keys(B.inhalte(c)).map(k => [k, 'Dein Angebot'])];
