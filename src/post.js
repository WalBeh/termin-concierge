// Aussehen der E-Mails. Tabellen und Farben direkt am Element, weil Outlook und Gmail kaum mehr verstehen.
// Dunkel gibt es dort, wo das Mailprogramm es unterstützt (zum Beispiel Apple Mail), überall sonst gilt hell.
import '../gemeinsam/logic.js';
import '../gemeinsam/sprache.js';
import '../gemeinsam/farbe.js';
const T = globalThis.Termin, S = globalThis.Sprache, F = globalThis.Farbe;
export const html = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

const HELL = { grund: '#f4f4f5', karte: '#ffffff', text: '#18181b', leise: '#52525b', box: '#f7f7f8', linie: '#e4e4e7' };
const DUNKEL = { grund: '#0a0a0a', karte: '#171717', text: '#fafafa', leise: '#b4b4bb', box: '#232326', linie: '#3a3a40' };
const zelle = (klasse, stil, inhalt) => `<tr><td class="${klasse}" style="${stil}">${inhalt}</td></tr>`;
const tabelle = (klasse, stil, inhalt) => `<table role="presentation" class="${klasse}" width="100%" cellpadding="0" cellspacing="0" border="0" style="${stil}">${inhalt}</table>`;

// Tag groß, darunter Uhrzeit, Dauer, Leistung und Ort. Ein abgesagter Termin ist durchgestrichen.
export function terminBox(b, { tx, salon, farbe, aus }) {
  const uhr = s => S.fuelle(tx['zeit.uhr'], { zeit: T.hm(s) }), tag = x => `${T.dayName(x.d, { d: '2000-01-01' }, b.lang)}, ${T.dateText(x.d, b.lang)}`;
  const n = b.dur, dauer = !n ? '' : n < 60 || (n % 60 && n < 120) ? S.fuelle(tx['zeit.minuten'], { n }) : S.fuelle(tx['zeit.stunden'], { n: (n / 60).toLocaleString(T.LOC(b.lang)) });
  const ort = b.ort === 'online' ? tx['ort.online'] : b.ort === 'kunde' ? [tx['ort.kunde'], b.adr].filter(Boolean).join(': ') : [salon.street, salon.city].filter(Boolean).join(', ');
  const strich = aus ? 'text-decoration:line-through;' : '', leise = `font-size:15px;line-height:22px;color:${HELL.leise};`;
  return tabelle(aus ? 'box' : 'box rand', `background:${HELL.box};border-left:4px solid ${aus ? '#a1a1aa' : farbe};border-radius:10px;margin:0 0 24px`, zelle('', 'padding:18px 20px', [
    b.st === 'vor' && b.alt ? `<div class="leise" style="${leise}text-decoration:line-through">${html(tag(b.alt))}, ${html(uhr(b.alt.s))}</div>` : '',
    `<div class="text" style="${strich}font-size:20px;line-height:28px;font-weight:bold;color:${HELL.text}">${html(tag(b))}</div>`,
    `<div class="text" style="${strich}font-size:28px;line-height:36px;font-weight:bold;color:${HELL.text}">${html(uhr(b.s))}${dauer && !aus ? `<span class="leise" style="font-size:15px;font-weight:normal;color:${HELL.leise}">&nbsp;&nbsp;${html(dauer)}</span>` : ''}</div>`,
    `<div class="text" style="font-size:16px;line-height:24px;padding-top:6px;color:${HELL.text}">${html(tx['inhalt.leistung.' + b.svc] || b.sname)}</div>`,
    ort && !aus ? `<div class="leise" style="${leise}">${html(ort)}</div>` : '',
  ].join('')));
}

// Wie in einem Brief: die Anrede steht in einer eigenen Zeile
const absaetze = text => { const m = text.match(/^([^,.!?]{2,60}[,!])\s+(.+)$/s); return m ? [m[1], m[2]] : [text]; };
// links: [[Text, Adresse], …], extra: Zusatz unter der Termin-Box, etwa ein Gutscheincode
export function brief({ lang, titel, text, extra = '', gruss = '', box = '', knopf, url, links = [], salon, look, base }) {
  const f = F.toene(look.farbe, { dunkel: DUNKEL.karte }), h = f.hell, d = f.dunkel, tel = salon.phone && salon.phone.replace(/[^\d+]/g, '');
  const absatz = t => `<p class="text" style="margin:0 0 14px;font-size:16px;line-height:25px;color:${HELL.text}">${html(t)}</p>`;
  const kopf = look.logo && base
    ? `<img src="${html(`${base}/api/logo?v=${look.logo}`)}" alt="${html(salon.name)}" height="48" class="logo" style="display:block;height:48px;width:auto;max-width:220px;border:0;border-radius:6px;font-size:20px;font-weight:bold;color:${HELL.text}">`
    : `<span class="text" style="font-size:18px;line-height:24px;font-weight:bold;color:${HELL.text}">${html(salon.name)}</span>`;
  const fuss = [`<b>${html(salon.name)}</b>`, ...[salon.street, salon.city].filter(Boolean).map(html), tel && `<a class="leise" href="tel:${tel}" style="color:${HELL.leise}">${html(salon.phone)}</a>`, salon.email && `<a class="leise" href="mailto:${html(salon.email)}" style="color:${HELL.leise}">${html(salon.email)}</a>`].filter(Boolean).join('<br>');
  return `<!DOCTYPE html><html lang="${html(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${html(titel)}</title><style>
:root{color-scheme:light dark}
@media (prefers-color-scheme:dark){
.grund{background:${DUNKEL.grund}!important}.karte{background:${DUNKEL.karte}!important}.box{background:${DUNKEL.box}!important}
.text{color:${DUNKEL.text}!important}.leise{color:${DUNKEL.leise}!important}.linie{border-color:${DUNKEL.linie}!important}
.rand{border-color:${d.farbe}!important}.band{background:${d.farbe}!important}.knopf{background:${d.farbe}!important;color:${d.schrift}!important}.verweis{color:${d.farbe}!important}
.logo{background:#ffffff!important;padding:6px!important}
}</style></head><body class="grund" style="margin:0;padding:0;background:${HELL.grund}">
<div style="display:none;max-height:0;overflow:hidden">${html(text)}</div>
${tabelle('grund', `background:${HELL.grund}`, `<tr><td align="center" style="padding:24px 12px;font-family:Helvetica,Arial,sans-serif">
${tabelle('karte', `max-width:560px;background:${HELL.karte};border-radius:14px;overflow:hidden`, [
    zelle('band', `height:6px;line-height:6px;font-size:0;background:${h.farbe}`, '&nbsp;'),
    zelle('', 'padding:24px 28px 0', kopf),
    zelle('', 'padding:20px 28px 0', `<h1 class="text" style="margin:0 0 12px;font-size:24px;line-height:31px;color:${HELL.text}">${html(titel)}</h1>${absaetze(text).map(absatz).join('')}<div style="height:8px;line-height:8px;font-size:0">&nbsp;</div>${box}${extra ? absatz(extra) : ''}`),
    zelle('', 'padding:0 28px 26px', `<a class="knopf" href="${html(url)}" style="display:inline-block;background:${h.farbe};color:${h.schrift};text-decoration:none;font-size:16px;line-height:20px;font-weight:bold;padding:15px 22px;border-radius:10px">${html(knopf)}</a>${links.length ? `<p class="leise" style="margin:20px 0 0;font-size:15px;line-height:24px;color:${HELL.leise}">${links.map(([t, u]) => `<a class="verweis" href="${html(u)}" style="color:${h.farbe}">${html(t)}</a>`).join(' &nbsp;·&nbsp; ')}</p>` : ''}${gruss ? `<p class="text" style="margin:22px 0 0;font-size:16px;line-height:25px;color:${HELL.text}">${html(gruss)}<br>${html(salon.name)}</p>` : ''}`),
    zelle('leise linie', `padding:18px 28px 24px;border-top:1px solid ${HELL.linie};font-size:14px;line-height:21px;color:${HELL.leise}`, fuss),
  ].join('\n'))}
</td></tr>`)}</body></html>`;
}
