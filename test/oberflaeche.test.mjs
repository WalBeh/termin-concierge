// Prüft die gebaute Oberfläche in einem echten Browser gegen einen lokalen Server. Vorher bauen: npm run bauen
// Gebraucht wird Chromium (einmal: npx playwright install chromium) oder ein installiertes Google Chrome.
import a from 'node:assert/strict';
import { chromium } from 'playwright';
import { T, installation } from './umgebung.mjs';

const browser = await chromium
  .launch()
  .catch(() => chromium.launch({ channel: 'chrome' }))
  .catch(() => {
    console.error('Kein Browser für den Test gefunden. Bitte einmal ausführen: npx playwright install chromium');
    process.exit(1);
  });
const app = await installation(8799);

let tag = T.wien(Date.now()).d;
do tag = T.add(tag, 1);
while (!T.hours(tag));
const trageEin = (name, s) =>
  app.gut(app.op('add', { d: tag, s, svc: 'herren', name, phone: '0664 12345' + String(s).padStart(4, '0') }));

async function seite(pfad, { angemeldet, vorher } = {}) {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-AT' });
  if (angemeldet) {
    const r = await app.req('/api/login', { password: 'geheim-geheim' });
    const [name, value] = r.h.get('set-cookie').split(';')[0].split('=');
    await kontext.addCookies([{ name, value, url: app.U }]);
  }
  const p = await kontext.newPage();
  p.fehler = [];
  p.on('pageerror', e => p.fehler.push(e.message));
  p.setDefaultTimeout(8000);
  await vorher?.(p);
  await p.goto(app.U + pfad);
  return p;
}

try {
  await app.gut(app.op('branche', { branche: 'friseur' }));
  await app.gut(app.op('cfg', { set: { setup: 9, web: true, salon: { name: 'Salon Test' } } }));

  // Ein offener Termin verschwindet, weil ihn jemand an einem zweiten Gerät rückgängig macht: Das Blatt geht zu, die Seite bleibt
  {
    const { undo } = await trageEin('Zweites Gerät', 600),
      p = await seite('/admin#kalender', { angemeldet: true });
    await p
      .getByRole('button', { name: /Zweites Gerät/ })
      .first()
      .click();
    await p.getByRole('dialog', { name: 'Zweites Gerät' }).waitFor();
    await app.gut(app.op('undo', { undo }));
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    a(await p.getByRole('navigation').first().isVisible(), 'Verwaltung ist noch da');
    a.deepEqual(p.fehler, []);
    await p.context().close();
  }

  // Dasselbe am selben Gerät: Kundendaten aus dem offenen Termin heraus löschen
  {
    await trageEin('Bitte Löschen', 660);
    const p = await seite('/admin#kalender', { angemeldet: true });
    await p
      .getByRole('button', { name: /Bitte Löschen/ })
      .first()
      .click();
    await p.getByRole('button', { name: 'Kundendaten löschen' }).click();
    await p
      .getByRole('dialog', { name: 'Daten von Bitte Löschen löschen' })
      .getByRole('button', { name: /löschen/i })
      .last()
      .click();
    await p
      .getByRole('alertdialog')
      .getByRole('button', { name: /löschen/i })
      .click();
    await p.getByText('Die Kundendaten sind gelöscht.').waitFor();
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    a(await p.getByRole('navigation').first().isVisible(), 'Verwaltung ist noch da');
    a.deepEqual(p.fehler, []);
    await p.context().close();
  }

  // Ein Kunde bucht: Angebot, vorgeschlagene Zeit, Formular
  {
    const p = await seite('/');
    await p
      .getByRole('radio', { name: /Herren/ })
      .first()
      .click();
    await p.locator('[data-zeit]').first().click();
    await p.locator('input[autocomplete="name"]').fill('Test Kundin');
    await p.locator('input[type="tel"]').fill('0664 7654321');
    await p.getByRole('checkbox', { name: /Salon Test darf mir/ }).click();
    await p.locator('form button[type="submit"]').click();
    await p.waitForURL(/#t=/);
    a(
      (await app.verwaltung()).rows.some(b => b.name === 'Test Kundin' && b.st === 'req'),
      'Anfrage ist da',
    );
    a.deepEqual(p.fehler, []);
    await p.context().close();
  }

  // Unerwartete Daten: Statt einer leeren Seite kommt ein Hinweis mit Knopf
  for (const [pfad, api, text] of [
    ['/admin', '**/api/admin', 'Da ist etwas schiefgegangen.'],
    ['/', '**/api/state', 'Something went wrong.'],
  ]) {
    const kaputt = p => p.route(api, r => r.fulfill({ json: { ts: Date.now() } }));
    const p = await seite(pfad, { angemeldet: true, vorher: kaputt });
    await p.getByText(text).waitFor();
    await p.unroute(api);
    await p.getByRole('button', { name: /Neu laden/ }).click();
    await p.locator('[data-slot="kopf"]').waitFor();
    await p.context().close();
  }
  console.log('Oberfläche ok');
} finally {
  await browser.close();
  await app.weg();
}
