import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...x) => twMerge(clsx(x));
export const vorname = n => n.trim().split(/\s+/)[0];
export const waehrung = land => (land === 'CH' ? 'CHF' : 'EUR');
const NF = {};
export function geld(n, land = 'AT', lang = 'de-AT') {
  const ganz = Number.isInteger(n) ? 0 : 2,
    k = [land, lang, ganz].join();
  return (NF[k] ||= new Intl.NumberFormat(lang, {
    style: 'currency',
    currencyDisplay: 'narrowSymbol',
    currency: waehrung(land),
    minimumFractionDigits: ganz,
  })).format(n);
}
