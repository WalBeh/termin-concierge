// Fertige Links, die den Termin ausgefüllt im Kalender des Kunden öffnen (Google Calendar und Outlook). Salonzeit ist Wien.
import { hm } from './zeit.js';

export function calendarLinks(b, title, details) {
  const at = m => b.d + 'T' + hm(m) + ':00',
    end = b.s + b.dur,
    enc = o =>
      Object.entries(o)
        .map(([k, v]) => k + '=' + encodeURIComponent(v))
        .join('&');
  const noon = new Date(b.d + 'T12:00:00Z'),
    off =
      +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', hourCycle: 'h23' }).format(noon) -
      12,
    z = '+0' + off + ':00';
  const raw = m => at(m).replace(/[-:]/g, '');
  return {
    google:
      'https://calendar.google.com/calendar/render?' +
      enc({ action: 'TEMPLATE', text: title, dates: raw(b.s) + '/' + raw(end), ctz: 'Europe/Vienna', details }),
    outlook:
      'https://outlook.live.com/calendar/0/deeplink/compose?' +
      enc({
        path: '/calendar/action/compose',
        rru: 'addevent',
        subject: title,
        startdt: at(b.s) + z,
        enddt: at(end) + z,
        body: details,
      }),
  };
}
