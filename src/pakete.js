// Mitgelieferte Sprachpakete. Eine neue Datei in sprachen/ hier eintragen, dann ist sie in jeder Installation dabei.
import de from '../sprachen/de.md';
import deSie from '../sprachen/de-sie.md';
import en from '../sprachen/en.md';
import tr from '../sprachen/tr.md';
import '../gemeinsam/sprache.js';
import '../gemeinsam/branchen.js';
const S = globalThis.Sprache, B = globalThis.Branchen;
export const PLAN = S.gliederung(de);
export const PAKETE = Object.fromEntries([de, deSie, en, tr].map(md => { const p = S.lies(md); return [p.meta.code, p]; }));
export const DE = PAKETE.de.texte;
export const vorlage = c => ({ ...DE, ...B.inhalte(c) });
export const plan = c => [...PLAN, ...Object.keys(B.inhalte(c)).map(k => [k, 'Dein Angebot'])];
