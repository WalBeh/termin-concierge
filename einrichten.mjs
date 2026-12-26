#!/usr/bin/env node
// Bringt die Termin-App in ein Cloudflare-Konto. Legt nur an, was zu dieser App gehört, und ändert nie fremde DNS-Einträge oder Worker.
// Aufruf: node einrichten.mjs pruefen | installieren | aktualisieren | neuer-zugang | schluessel | status   (Einzelheiten in CLAUDE.md)
import { spawnSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { Resolver, resolveNs, resolve4 } from 'node:dns/promises';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP } from './src/kennung.js';

const HIER = dirname(fileURLToPath(import.meta.url)),
  STAND = join(HIER, '.installation.json'),
  CONFIG = join(HIER, 'wrangler.installation.json');
const [befehl = 'hilfe', ...rest] = process.argv.slice(2),
  arg = {};
for (let i = 0; i < rest.length; i++)
  if (rest[i].startsWith('--')) arg[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true;
const WRANGLER = process.env.TERMIN_WRANGLER || join(HIER, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
// Angaben zur Installation. Ältere Versionen haben sie unter einem anderen Namen abgelegt, deshalb zählt sonst der Inhalt.
const lies = f => {
  try {
    const j = JSON.parse(readFileSync(f, 'utf8'));
    return j?.konto && j.name && j.host ? j : null;
  } catch {
    return null;
  }
};
function gemerkt() {
  if (existsSync(STAND)) return JSON.parse(readFileSync(STAND, 'utf8'));
  const l = readdirSync(HIER)
    .filter(f => /^\.[a-z]+\.json$/.test(f))
    .map(f => lies(join(HIER, f)))
    .filter(Boolean);
  if (l.length > 1)
    stopp(
      'In diesem Ordner liegen Angaben zu mehreren Installationen. Bitte klären, welche gilt, und die andere Datei woandershin legen.',
    );
  return l[0] || null;
}
class Stopp extends Error {}
const stopp = t => {
    throw new Stopp(t);
  },
  warte = ms => new Promise(r => setTimeout(r, ms)),
  sag = (...t) => console.log(...t);

function wrangler(args, { konto, input, ok } = {}) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], {
    cwd: HIER,
    input: input ?? '',
    encoding: 'utf8',
    maxBuffer: 2e7,
    env: {
      ...process.env,
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
      ...(konto ? { CLOUDFLARE_ACCOUNT_ID: konto } : {}),
    },
  });
  const text = (r.stdout || '') + (r.stderr || '');
  if (r.status !== 0 && !ok)
    stopp(`Wrangler meldet einen Fehler bei „${args.slice(0, 2).join(' ')}“:\n${text.trim().slice(-2500)}`);
  return { ok: r.status === 0, aus: r.stdout || '', text };
}
const jsonAus = s => {
  const i = s.search(/^\s*[[{]/m);
  try {
    return JSON.parse(s.slice(i));
  } catch {
    return null;
  }
};
function grundlage() {
  if (+process.versions.node.split('.')[0] < 22)
    stopp(`Node.js ${process.versions.node} ist zu alt. Gebraucht wird Version 22 oder neuer (nodejs.org).`);
  if (!existsSync(WRANGLER)) stopp('Wrangler fehlt noch. Bitte zuerst in diesem Ordner ausführen: npm ci --omit=dev');
  if (!existsSync(join(HIER, 'public', 'index.html')))
    stopp('Der Ordner „public“ fehlt. Bitte das ZIP noch einmal vollständig entpacken.');
  if (!existsSync(join(HIER, 'public', 'docs', 'index.html')))
    sag(
      'Hinweis: Die Dokumentation fehlt, der Link „Hilfe“ in der Verwaltung geht dann ins Leere. Bitte das ZIP vollständig entpacken oder vorher „npm run doku“ ausführen.\n',
    );
}
function konten() {
  const r = wrangler(['whoami', '--json'], { ok: true }),
    j = jsonAus(r.aus);
  if (!r.ok || !j?.accounts?.length)
    stopp(
      'Noch nicht bei Cloudflare angemeldet. Bitte ausführen: npx wrangler login\nDas öffnet den Browser. Anmelden und zustimmen muss der Inhaber selbst.',
    );
  return j.accounts;
}
function ziel() {
  const alt = gemerkt() || {},
    z = {
      konto: arg.konto || alt.konto,
      name: arg.name || alt.name || 'selfservice',
      domain: arg.domain === 'keine' ? null : arg.domain || alt.domain || null,
      test: arg.test === true || (!!alt.test && !arg.name),
      beta: arg.beta === true || (!!alt.beta && !arg.name),
      kennung: (!arg.name && alt.kennung) || null,
      bisher: (!arg.name && alt.host) || null,
    };
  // Zieht die App um, bleibt die bisherige Adresse als Weiterleitung bestehen
  z.umzug = !!(z.domain && alt.domain && alt.domain !== z.domain && !arg.name) && alt.domain;
  z.frueher = [...new Set([...(arg.name ? [] : alt.frueher || []), ...(z.umzug ? [z.umzug] : [])])].filter(
    d => d !== z.domain,
  );
  const l = konten(),
    k = l.find(x => x.id === z.konto);
  if (!z.konto)
    stopp(
      `Bitte klären, welches Konto es sein soll, und mit --konto angeben:\n${l.map(x => `  ${x.id}  ${x.name}`).join('\n')}`,
    );
  if (!k)
    stopp(
      `Das Konto ${z.konto} gehört nicht zu dieser Anmeldung. Verfügbar:\n${l.map(x => `  ${x.id}  ${x.name}`).join('\n')}`,
    );
  if (!/^[a-z][a-z0-9-]{2,50}$/.test(z.name))
    stopp('Der Name darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten.');
  if (z.domain && !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(z.domain))
    stopp('Die Adresse sieht nicht richtig aus. Beispiel: --domain termine.meine-seite.at (ohne https://)');
  return { ...z, kontoName: k.name };
}

/* ---------- Schutz vor dem Überschreiben ----------
   Ohne Rückfrage-Fenster, also auch unter Claude Code, ersetzt Wrangler vorhandene DNS-Einträge ungefragt.
   Deshalb wird vorher direkt beim zuständigen Nameserver nachgesehen. Direkt, weil sich sonst Router und
   Netzanbieter das „gibt es nicht“ merken und die neue Seite danach eine halbe Stunde nicht finden. */
async function nameserver(domain) {
  const teile = domain.split('.');
  for (let i = teile.length > 2 ? 1 : 0; i < teile.length - 1; i++) {
    const zone = teile.slice(i).join('.'),
      ns = await resolveNs(zone).catch(() => null);
    if (!ns?.length) continue;
    if (!ns.every(n => /\.ns\.cloudflare\.com$/i.test(n)))
      stopp(
        `Die Domain ${zone} liegt noch nicht bei Cloudflare (Nameserver: ${ns.join(', ')}). Sie muss zuerst im selben Cloudflare-Konto eingerichtet und dort „Active“ sein.`,
      );
    const ip = (await Promise.all(ns.map(n => resolve4(n).catch(() => [])))).flat(),
      r = new Resolver({ timeout: 4000, tries: 2 });
    if (!ip.length) break;
    r.setServers(ip.slice(0, 4));
    return r;
  }
  stopp(
    `Zur Adresse ${domain} ist kein Nameserver zu finden. Stimmt die Schreibweise, und ist die Domain bei Cloudflare?`,
  );
}
async function eintraege(r, host) {
  const l = [];
  for (const typ of ['A', 'AAAA', 'CNAME', 'TXT', 'MX']) {
    try {
      l.push(...(await r.resolve(host, typ)).map(x => `${typ} ${typeof x === 'string' ? x : JSON.stringify(x)}`));
    } catch (e) {
      if (!['ENODATA', 'ENOTFOUND'].includes(e.code))
        stopp(
          `Die vorhandenen DNS-Einträge für ${host} lassen sich gerade nicht prüfen (${e.code}). Aus Vorsicht wird nichts angelegt. Bitte in einem anderen Netz noch einmal versuchen.`,
        );
    }
  }
  return l;
}
const version = async domain => {
  try {
    const j = await (
      await fetch(`https://${domain}/api/version`, { signal: AbortSignal.timeout(10000), redirect: 'error' })
    ).json();
    return j.app === APP || /* ältere Versionen */ /^[a-z]+-termine$/.test(j.app) ? j : null;
  } catch {
    return null;
  }
};
const geheimnisse = z => {
  const r = wrangler(['secret', 'list', '--name', z.name, '--format', 'json'], { konto: z.konto, ok: true });
  if (r.ok) return (jsonAus(r.aus) || []).map(x => x.name);
  if (/10007|does not exist|not found/i.test(r.text)) return null;
  stopp('Ob es den Worker schon gibt, ließ sich nicht prüfen:\n' + r.text.trim().slice(-1200));
};
async function lage(z) {
  const g = geheimnisse(z),
    unser = !!g?.includes('APP_SECRET') && g.includes('SETUP_CODE');
  if (g && !unser)
    stopp(
      `Im Konto gibt es schon einen anderen Worker namens „${z.name}“. Er bleibt unangetastet. Bitte mit --name einen anderen Namen wählen.`,
    );
  let r = null,
    da = [];
  if (z.domain) {
    r = await nameserver(z.domain);
    da = await eintraege(r, z.domain);
    if (da.length) {
      const v = await version(z.domain);
      if (!(unser && v?.name === z.name))
        stopp(
          `Unter ${z.domain} gibt es schon etwas:\n  ${da.join('\n  ')}\nDas bleibt unangetastet. Bitte eine andere, noch freie Adresse wählen, zum Beispiel termine.${z.domain.split('.').slice(-2).join('.')}.`,
        );
    }
  }
  // Frühere Adressen nur mitnehmen, wenn dort wirklich diese App antwortet
  for (const d of z.frueher)
    if ((await version(d))?.name !== z.name)
      stopp(
        `Unter der bisherigen Adresse ${d} antwortet diese App gerade nicht. Aus Vorsicht wird nichts geändert. Bitte später noch einmal versuchen.`,
      );
  return { gibtEs: unser, schluessel: !!g?.includes('KUNDEN_SCHLUESSEL'), r, frei: !da.length };
}

/* ---------- Schlüssel für Kundendaten ----------
   Er entsteht hier und steht danach nur an zwei Stellen: als Secret bei Cloudflare und in einer Datei im Benutzerordner,
   aus der ihn der Inhaber in seinen Passwortmanager übernimmt. Er wird nie ausgegeben, sonst stünde er im Chat mit Claude Code. */
const schluesselDatei = z => join(homedir(), `termin-schluessel-${z.name}-${z.konto.slice(0, 6)}.txt`);
function liesSchluessel(f) {
  if (!existsSync(f)) stopp(`Die Datei ${f} gibt es nicht.`);
  const l = [...new Set(readFileSync(f, 'utf8').match(/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g) || [])];
  return l.length === 1
    ? l[0]
    : stopp(`In ${f} steht kein vollständiger Schlüssel. Er hat genau 43 Zeichen und steht allein in einer Zeile.`);
}
function neueSchluesselDatei(z) {
  const f = schluesselDatei(z);
  writeFileSync(
    f,
    `Schlüssel für die Kundendaten der Termin-App „${z.name}“\n\n${randomBytes(32).toString('base64url')}\n\nSpeichere die Zeile oben in deinem Passwortmanager und heb eine zweite Kopie woanders auf, zum Beispiel ausgedruckt.\nOhne diesen Schlüssel sind die Kundendaten verloren, niemand kann sie wiederherstellen. Schick ihn niemandem, auch nicht in einen Chat.\nLösch diese Datei, sobald die App läuft und der Schlüssel gesichert ist.\n`,
    { flag: 'wx', mode: 0o600 },
  );
  chmodSync(f, 0o600);
  return f;
}
const sichern = f =>
  `\nWICHTIG: Der Schlüssel für die Kundendaten steht in dieser Datei:\n  ${f}\nDer Inhaber öffnet sie selbst und speichert den Schlüssel in seinem Passwortmanager, dazu eine zweite Kopie an einem anderen Ort.\nOhne Schlüssel sind die Kundendaten verloren. Er gehört in keinen Chat. Ist er gesichert und läuft die App, die Datei löschen.`;
const KUNDENDATEN = {
  neu: 'Für die Kundendaten gibt es noch keinen Schlüssel. Bitte ausführen: node einrichten.mjs aktualisieren',
  fehlt:
    'Der Schlüssel für die Kundendaten fehlt. Es ist nichts verloren. Den gesicherten Schlüssel in eine Textdatei legen und ausführen: node einrichten.mjs schluessel --datei <Pfad>\nIst er wirklich verloren, hilft die Verwaltung unter /admin weiter.',
  ungueltig:
    'Der Schlüssel bei Cloudflare ist nicht vollständig. Es ist nichts verloren. Den gesicherten Schlüssel in eine Textdatei legen und ausführen: node einrichten.mjs schluessel --datei <Pfad>\nIst er wirklich verloren, hilft die Verwaltung unter /admin weiter.',
  falsch:
    'Der Schlüssel für die Kundendaten passt nicht. Es ist nichts verloren oder verändert. Den gesicherten Schlüssel in eine Textdatei legen und ausführen: node einrichten.mjs schluessel --datei <Pfad>\nIst er wirklich verloren, hilft die Verwaltung unter /admin weiter.',
  umstellung:
    'Die Kundendaten ließen sich nicht verschlüsseln. Es ist alles wie vorher gespeichert, die App ist aber angehalten. Bitte Hilfe holen und nichts löschen.',
};
function schreibeConfig(z) {
  const c = JSON.parse(readFileSync(join(HIER, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  c.ai = { binding: 'AI' }; // Übersetzung der Angebote. Steht nicht in wrangler.jsonc, weil es dafür auf dem eigenen Rechner nichts Nachgestelltes gibt.
  Object.assign(c, {
    name: z.name,
    account_id: z.konto,
    workers_dev: !z.domain,
    vars: {
      NAME: z.name,
      ...(z.kennung && z.kennung !== APP ? { KENNUNG: z.kennung } : {}),
      ...(z.domain ? { HOST: z.domain } : {}),
      ...(z.frueher.length ? { FRUEHER: z.frueher.join() } : {}),
      ...(z.test ? { TEST: '1' } : {}),
      ...(z.beta ? { BETA: '1' } : {}),
    },
    ...(z.domain ? { routes: [z.domain, ...z.frueher].map(pattern => ({ pattern, custom_domain: true })) } : {}),
  });
  if (z.test || z.beta || z.frueher.length) c.assets.run_worker_first = true; // Testversion: auch Seiten und Schriften nur mit Passwort. Umzug: auch Seiten weiterleiten.
  writeFileSync(CONFIG, JSON.stringify(c, null, 2) + '\n');
}
function hochladen(z, geheim) {
  schreibeConfig(z);
  const tmp = mkdtempSync(join(tmpdir(), 'termine-'));
  try {
    const args = ['deploy', '--config', CONFIG];
    if (geheim) {
      const f = join(tmp, 'geheim.json');
      writeFileSync(f, JSON.stringify(geheim), { mode: 0o600 });
      args.push('--secrets-file', f);
    }
    const r = wrangler(args, { konto: z.konto });
    return (
      z.domain ||
      r.text.match(/https:\/\/([a-z0-9.-]+\.workers\.dev)/)?.[1] ||
      stopp('Hochgeladen, aber die Adresse war nicht zu erkennen:\n' + r.text.slice(-1500))
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
async function pruefeOnline(host, z, r) {
  sag('Warte, bis die Seite antwortet. Das kann beim ersten Mal ein paar Minuten dauern.');
  if (r) for (let i = 0; i < 30 && !(await eintraege(r, host)).length; i++) await warte(4000); // erst danach normal aufrufen, sonst merkt sich der Router „gibt es nicht“
  for (let i = 0; i < 60; i++) {
    const v = await version(host);
    if (v?.speicher && v.kundendaten === 'ok' && v.name === z.name) return v;
    if (KUNDENDATEN[v?.kundendaten] && i > 5) stopp(KUNDENDATEN[v.kundendaten]);
    if (v && !v.speicher && i > 10)
      stopp(
        'Die Seite ist online, aber der Speicher für die Termine antwortet nicht. Bitte „npx wrangler tail ' +
          z.name +
          '“ ansehen.',
      );
    await warte(5000);
  }
  stopp(
    `Hochgeladen, aber https://${host} antwortet noch nicht. In ein paar Minuten noch einmal prüfen mit: node einrichten.mjs status`,
  );
}
const merke = (z, host) =>
  writeFileSync(
    STAND,
    JSON.stringify(
      {
        konto: z.konto,
        name: z.name,
        domain: z.domain,
        frueher: z.frueher,
        host,
        kennung: z.kennung || APP,
        test: z.test,
        beta: z.beta,
      },
      null,
      2,
    ) + '\n',
  );
const neuerCode = () => randomBytes(24).toString('base64url');
const WORTE =
  'apfel birne kamm kirsche ofen feder spiegel seife wolke berg see wiese ampel boot katze hase igel lampe tisch stuhl fenster garten brille mantel tasse gabel teller honig zimt anker'.split(
    ' ',
  );
const startLink = (host, code) =>
  `\nEinrichtungslink für den Betrieb, gilt genau einmal:\n  https://${host}/admin#start=${code}\n`;

const befehle = {
  async pruefen() {
    grundlage();
    const l = konten();
    sag('Node.js und Wrangler sind bereit. Angemeldet bei Cloudflare mit Zugriff auf:');
    l.forEach(k => sag(`  ${k.id}  ${k.name}`));
    sag(
      '\nNächster Schritt: fragen, welches Konto und welche Adresse es sein sollen. Dann ohne --ja ausführen, das zeigt nur den Plan:\n  node einrichten.mjs installieren --konto <ID> --domain termine.<seine-domain>',
    );
  },
  async installieren() {
    grundlage();
    const z = ziel(),
      l = await lage(z);
    if (l.gibtEs)
      stopp(
        `Die App ist in diesem Konto schon installiert („${z.name}“). Zum Erneuern: node einrichten.mjs aktualisieren`,
      );
    sag(
      `Plan\n  Konto:   ${z.kontoName} (${z.konto})\n  Worker:  ${z.name} (neu)\n  Adresse: ${z.domain ? `https://${z.domain} (neu, dort gibt es noch nichts)` : 'kostenlose workers.dev-Adresse'}\n  Speicher: ein Durable Object in der EU, Kundendaten verschlüsselt\n  ${z.test ? 'Testversion: die ganze Seite liegt hinter einem Passwort.\n  ' : ''}Vorhandene Worker und DNS-Einträge bleiben, wie sie sind.`,
    );
    if (!arg.ja)
      return sag(
        '\nNoch ist nichts angelegt. Wenn Konto und Adresse bestätigt sind, denselben Befehl mit --ja wiederholen.',
      );
    const datei = existsSync(schluesselDatei(z)) ? schluesselDatei(z) : neueSchluesselDatei(z),
      schluessel = liesSchluessel(datei);
    const code = neuerCode(),
      pw = z.test
        ? Array.from({ length: 4 }, () => WORTE[randomInt(WORTE.length)]).join('-') + '-' + randomInt(10, 100)
        : null;
    const host = hochladen(z, {
      APP_SECRET: randomBytes(48).toString('base64url'),
      SETUP_CODE: code,
      KUNDEN_SCHLUESSEL: schluessel,
      ...(pw ? { TEST_PASSWORT: pw } : {}),
    });
    merke(z, host);
    if (pw) sag(`\nPasswort der Testversion (steht vor der ganzen Seite):\n  ${pw}`);
    sag(startLink(host, code));
    sag(sichern(datei) + '\n');
    await pruefeOnline(host, z, l.r);
    sag(`Fertig. Die App läuft, der Speicher antwortet: https://${host}`);
  },
  async aktualisieren() {
    grundlage();
    const z = ziel(),
      l = await lage(z);
    if (!l.gibtEs)
      stopp(
        `In diesem Konto ist noch keine App namens „${z.name}“ installiert. Zuerst: node einrichten.mjs installieren`,
      );
    if (!arg.name && !gemerkt() && !z.domain)
      stopp('Bitte die bisherige Adresse mit --domain angeben, bei einer workers.dev-Adresse --domain keine.');
    const online = z.domain && (await version(z.umzug || z.domain));
    if (online) {
      z.test = online.test && !z.beta;
      z.frueher = [...new Set([...z.frueher, ...(online.frueher || [])])].filter(d => d !== z.domain);
    }
    if (!z.kennung) {
      // die bisherige Kennung der Kalendereinträge übernehmen
      const v = online || (z.bisher && (await version(z.bisher)));
      if (!v && (z.domain || z.bisher))
        stopp(
          'Die laufende App antwortet gerade nicht. Ohne ihre Kennung stünden Termine in abonnierten Kalendern doppelt. Bitte später noch einmal versuchen.',
        );
      z.kennung = v ? v.kennung || v.app : null;
    }
    if (z.umzug) {
      sag(
        `Umzug\n  Konto:        ${z.kontoName} (${z.konto})\n  Worker:       ${z.name} (bleibt, samt allen Terminen)\n  Neue Adresse: https://${z.domain}${l.frei ? ' (dort gibt es noch nichts)' : ''}\n  Leitet dorthin weiter: ${z.frueher.join(', ')}${z.beta ? '\n  Beta: für alle offen, ohne Passwort vor der Seite, nicht in Suchmaschinen. /admin behält seinen Login.' : ''}`,
      );
    }
    let geheim = null,
      datei = null;
    if (!l.schluessel) {
      // Fehlt das Secret, muss klar sein, ob schon etwas verschlüsselt ist. Ein neuer Schlüssel würde dann nicht passen.
      const v = online || (z.bisher && (await version(z.bisher)));
      if (!v)
        stopp(
          'Die laufende App antwortet gerade nicht. Deshalb ist nicht klar, ob ihre Kundendaten schon verschlüsselt sind. Bitte später noch einmal versuchen.',
        );
      if (v.kundendaten && v.kundendaten !== 'neu') stopp(KUNDENDATEN.fehlt);
      const da = existsSync((datei = schluesselDatei(z)));
      if (!da) neueSchluesselDatei(z);
      sag(
        `Neu: Die App verschlüsselt ab jetzt die Kundendaten, auch die schon gespeicherten. Danach gibt es kein Zurück auf eine ältere Version.\n${sichern(datei)}`,
      );
      if (!arg.ja || !da)
        return sag(
          '\nNoch ist nichts hochgeladen. Ist der Schlüssel gesichert, denselben Befehl mit --ja wiederholen. Die Datei bis dahin liegen lassen.',
        );
      geheim = { KUNDEN_SCHLUESSEL: liesSchluessel(datei) };
    }
    if (z.umzug && !arg.ja)
      return sag('\nNoch ist nichts geändert. Zum Umziehen denselben Befehl mit --ja wiederholen.');
    const host = hochladen(z, geheim);
    merke(z, host);
    const v = await pruefeOnline(host, z, l.r);
    sag(`Aktualisiert auf Version ${v.version}. Termine, Passwort und Schlüssel sind unverändert: https://${host}`);
    if (datei)
      sag(
        `Die Kundendaten sind jetzt verschlüsselt. Ist der Schlüssel gesichert, kann der Inhaber die Datei löschen: ${datei}`,
      );
  },
  async 'neuer-zugang'() {
    grundlage();
    const z = ziel(),
      l = await lage(z);
    if (!l.gibtEs) stopp('Die App ist hier noch nicht installiert.');
    const host = z.domain || gemerkt()?.host || stopp('Bitte die Adresse mit --domain angeben.'),
      code = neuerCode();
    wrangler(['secret', 'put', 'SETUP_CODE', '--name', z.name], { konto: z.konto, input: code });
    sag(
      'Termine und Einstellungen bleiben erhalten. Beim Festlegen des neuen Passworts werden alle Geräte abgemeldet.' +
        startLink(host, code),
    );
  },
  // Gesicherten Schlüssel wieder einspielen, wenn das Secret bei Cloudflare fehlt oder nicht passt
  async schluessel() {
    grundlage();
    const z = ziel(),
      l = await lage(z);
    if (!l.gibtEs) stopp('Die App ist hier noch nicht installiert.');
    const host = z.domain || gemerkt()?.host || stopp('Bitte die Adresse mit --domain angeben.'),
      v = await version(host);
    if (!v) stopp(`https://${host} antwortet nicht. Bitte später noch einmal versuchen.`);
    if (v.kundendaten === 'ok') return sag('Der Schlüssel passt schon. Es ist nichts zu tun.');
    if (!['fehlt', 'falsch', 'ungueltig'].includes(v.kundendaten))
      stopp(
        KUNDENDATEN[v.kundendaten] ||
          'Diese Version der App verschlüsselt noch keine Kundendaten. Bitte zuerst: node einrichten.mjs aktualisieren',
      );
    const f = typeof arg.datei === 'string' ? resolve(arg.datei) : schluesselDatei(z);
    wrangler(['secret', 'put', 'KUNDEN_SCHLUESSEL', '--name', z.name], { konto: z.konto, input: liesSchluessel(f) });
    sag('Eingespielt. Prüfe, ob er passt.');
    for (let i = 0; i < 12; i++) {
      await warte(5000);
      if ((await version(host))?.kundendaten === 'ok')
        return sag(`Der Schlüssel passt, die App läuft wieder. Die Datei jetzt löschen: ${f}`);
    }
    stopp('Dieser Schlüssel passt auch nicht. Es ist nichts verändert. Bitte die andere Sicherungskopie versuchen.');
  },
  async status() {
    const s = gemerkt(),
      host = arg.domain || s?.host;
    if (!host) stopp('Hier ist noch nichts installiert.');
    const v = await version(host);
    if (!v) stopp(`https://${host} antwortet nicht.`);
    sag(
      `https://${host}: Version ${v.version}, Speicher ${v.speicher ? 'antwortet' : 'antwortet NICHT'}${v.test ? ', Testversion mit Passwort' : ''}.`,
    );
    if (v.kundendaten === 'ok') sag('Kundendaten sind verschlüsselt, der Schlüssel passt.');
    else if (KUNDENDATEN[v.kundendaten]) sag(KUNDENDATEN[v.kundendaten]);
    if (!v.speicher) process.exitCode = 1;
  },
  async hilfe() {
    sag('Befehle: pruefen, installieren, aktualisieren, neuer-zugang, schluessel, status. Ablauf in CLAUDE.md.');
  },
};
try {
  await (befehle[befehl] || befehle.hilfe)();
} catch (e) {
  if (!(e instanceof Stopp)) throw e;
  console.error('\nAngehalten: ' + e.message);
  process.exitCode = 1;
}
