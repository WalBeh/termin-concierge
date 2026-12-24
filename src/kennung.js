// Woran das Einrichtungsskript die App erkennt
export const APP = 'termin-concierge';
// Steht in jedem Kalendereintrag. Ältere Installationen behalten ihre bisherige, die trägt das Einrichtungsskript als KENNUNG ein.
export const kennung = env => env.KENNUNG || APP;
