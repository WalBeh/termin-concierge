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
const app = await installation();

let tag = T.wien(Date.now()).d;
do tag = T.add(tag, 1);
while (!T.hours(tag));
const trageEin = (name, s) =>
  app.gut(app.op('add', { d: tag, s, svc: 'herren', name, phone: '0664 12345' + String(s).padStart(4, '0') }));

async function seite(pfad, { angemeldet, vorher, viewport = { width: 1280, height: 900 } } = {}) {
  const kontext = await browser.newContext({ viewport, locale: 'de-AT' });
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
  // Ersteinrichtung: Schritt 1 wählt die Branche und wechselt sauber zu Schritt 2
  {
    const p = await seite('/admin', { angemeldet: true });
    await p.getByRole('heading', { name: 'Was machst du?' }).waitFor();
    await p.getByRole('radio', { name: /Friseur/ }).click();
    await p.getByRole('button', { name: 'Weiter' }).click();
    await p.getByRole('heading', { name: 'Dein Betrieb' }).waitFor();
    a.deepEqual(p.fehler, []);
    await p.context().close();
  }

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

  // Schnelleingabe am Telefon: Satz mit Name, Tag und Uhrzeit legt den Termin direkt an
  {
    const p = await seite('/admin#kalender', { angemeldet: true, viewport: { width: 1400, height: 900 } }),
      feld = p.getByLabel('Name oder Nummer, auch mit Angebot und Zeit');
    await feld.fill(`Klara ${T.dateText(tag)} 11:00`);
    await p.locator('[data-slot="zeit"]').first().click();
    await p.getByText(/Klara:/).waitFor();
    a(
      (await app.verwaltung()).rows.some(b => b.name === 'Klara' && b.d === tag && b.s === 660 && b.st === 'ok'),
      'Termin aus Freitext eingetragen',
    );
    a.deepEqual(p.fehler, []);
    await p.context().close();
  }

  // Artikel zum Mitnehmen: zweimal hintereinander speichern behält dieselbe Server-ID (kein verwaistes Duplikat)
  {
    const p = await seite('/admin#einstellungen/produkte', { angemeldet: true });
    await p.getByRole('button', { name: 'Artikel dazu' }).click();
    await p.getByLabel('Artikel').last().fill('Haarwachs');
    await p.getByLabel('Preis Haarwachs').fill('16,50');
    await p.getByRole('button', { name: 'Speichern' }).click();
    await p.getByText('Gespeichert.').waitFor();
    const liste1 = (await app.verwaltung()).cfg.produkte.liste,
      wachs1 = liste1.find(x => x.name === 'Haarwachs');
    a(wachs1?.id, 'Server hat ID vergeben');
    await p.getByLabel('Preis Haarwachs').fill('17,00');
    await p.getByRole('button', { name: 'Speichern' }).click();
    await p.getByText('Gespeichert.').waitFor();
    const liste2 = (await app.verwaltung()).cfg.produkte.liste,
      wachs2 = liste2.filter(x => x.name === 'Haarwachs');
    a.equal(wachs2.length, 1);
    a.equal(wachs2[0].id, wachs1.id, 'ID bleibt beim zweiten Speichern erhalten');
    a.equal(wachs2[0].price, 17);
    await p.getByRole('button', { name: 'Kalender', exact: true }).click();
    await p.waitForURL(/#kalender/);
    a.equal(await p.getByRole('alertdialog').count(), 0, 'kein falscher Ungespeichert-Dialog nach 17,00');
    a.deepEqual(p.fehler, []);
    await p.context().close();
  }

  // Handy-Buchung in 3 Schritten (Angebot → Tag → Uhrzeit → Formular) + Browser-Zurück gibt die reservierte Zeit wieder frei
  {
    const p = await seite('/', { viewport: { width: 390, height: 844 } });
    await p.locator('[data-angebot="bart"]').click();
    await p.locator('[data-tag][data-art="frei"]').first().click();
    await p.locator('[data-zeit]').first().waitFor();
    const vorHold = (await app.req('/api/state')).j.busy.length;
    await p.locator('[data-zeit]').first().click();
    await p.locator('input[autocomplete="name"]').waitFor();
    a.equal((await app.req('/api/state')).j.busy.length, vorHold + 1, 'Zeit ist kurz reserviert');
    await p.goBack();
    await p.locator('[data-zeit]').first().waitFor();
    for (let i = 0; i < 20; i++) {
      if ((await app.req('/api/state')).j.busy.length === vorHold) break;
      await new Promise(r => setTimeout(r, 100));
    }
    a.equal((await app.req('/api/state')).j.busy.length, vorHold, 'Zurück gibt die Reservierung frei');
    await p.goBack();
    await p.locator('#h-wann').waitFor();
    await p.goBack();
    await p.locator('[data-angebot="bart"]').waitFor();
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
