// Auswahl an Piktogrammen (lucide, ISC-Lizenz). Gespeichert wird nur der Name, unbekannte Namen werden zu einem Kalender.
import * as L from './symbole.js';
import { cn } from '@/lib/utils';
export const GRUPPEN = {
  Körper: [
    'scissors',
    'user-round',
    'smile',
    'baby',
    'sparkles',
    'palette',
    'hand',
    'eye',
    'spray-can',
    'flower-2',
    'bath',
    'droplet',
    'droplets',
  ],
  Gesundheit: [
    'stethoscope',
    'heart-pulse',
    'syringe',
    'pill',
    'activity',
    'brain',
    'bone',
    'clipboard-list',
    'dumbbell',
    'accessibility',
  ],
  Werkstatt: [
    'car',
    'wrench',
    'circle-dot',
    'badge-check',
    'disc',
    'search',
    'bike',
    'truck',
    'fuel',
    'gauge',
    'cloud-rain',
    'snowflake',
  ],
  Handwerk: [
    'plug-zap',
    'zap',
    'plug',
    'hammer',
    'clipboard-check',
    'ruler',
    'lightbulb',
    'house',
    'thermometer',
    'paint-roller',
    'key',
    'trees',
    'cable',
  ],
  Beratung: [
    'messages-square',
    'coffee',
    'presentation',
    'briefcase',
    'scale',
    'calculator',
    'file-text',
    'graduation-cap',
    'handshake',
    'video',
    'phone',
    'laptop',
  ],
  Weitere: [
    'calendar-days',
    'store',
    'camera',
    'music',
    'dog',
    'cat',
    'utensils',
    'gift',
    'package',
    'shirt',
    'book-open',
    'star',
    'users-round',
    'map-pin',
  ],
};
const pascal = n => n.replace(/(^|-)([a-z0-9])/g, (_, a, b) => b.toUpperCase());
export const Piktogramm = ({ name, ...p }) => {
  const I = L[pascal(name || '')] || L.CalendarDays;
  return <I aria-hidden="true" {...p} />;
};
// Logo oder Piktogramm mit dem Namen des Betriebs
export const Marke = ({ look, name, className }) => (
  <span
    data-slot="marke"
    className={cn('flex min-w-0 items-center gap-2.5 text-lg leading-tight font-semibold', className)}
  >
    {look.logo ? (
      <img src={'/api/logo?v=' + look.logo} alt="" className="h-10 max-w-28 shrink-0 rounded-md object-contain" />
    ) : (
      <span
        data-slot="marke-bild"
        className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"
      >
        <Piktogramm name={look.icon} className="size-5.5" />
      </span>
    )}
    <span className="line-clamp-2 text-left">{name}</span>
  </span>
);
export const Flagge = ({ code, className }) => (
  <img src={`/flaggen/${code}.svg`} alt="" className={cn('size-7 rounded-full', className)} />
);
