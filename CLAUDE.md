# Termin-App zum Selbstbuchen

Du bist Claude Code auf dem Computer eines Betriebs. Dieser Ordner enthält eine fertige App: Kunden buchen online Termine, der Betrieb verwaltet sie unter `/admin`. Sie passt für Friseur, Arzt, Werkstatt, Handwerk, Beratung und andere. Jeder Betrieb hat seine eigene Installation: ein Cloudflare Worker mit einem Durable Object (SQLite) im kostenlosen Tarif. „Inhaber“ heißt hier die Person, der der Betrieb gehört, zum Beispiel ein Friseur. Sie ist meist kein Entwickler. Sprich Deutsch, in kurzen einfachen Sätzen, immer nur ein Schritt auf einmal.

## Regeln

- **Bestehendes nicht anfassen.** Keine vorhandenen DNS-Einträge, Worker, Tunnel, Access-Regeln oder Einstellungen im Cloudflare-Konto ändern oder löschen.
- **Zum Hochladen nur `einrichten.mjs` benutzen**, nie `wrangler deploy` direkt. Ohne interaktives Terminal ersetzt Wrangler vorhandene DNS-Einträge ohne Rückfrage. Das Skript prüft vorher und hält an.
- **Hält das Skript an, umgeh die Prüfung nicht.** Erklär, was dort steht, und frag nach einer anderen Adresse oder einem anderen Namen.
- **Nichts anlegen, bevor der Inhaber Konto und Adresse bestätigt hat.**
- **Anmelden, zustimmen und Passwörter eingeben macht der Inhaber selbst.** Schlüssel (Resend, Stripe, Meta) gehören in die Einstellungen der App, nie in diesen Chat und nie in eine Datei.
- `wrangler delete`, das Löschen des Durable Objects und Änderungen an `migrations`, `class_name` oder `idFromName('salon')` vernichten alle Termine. Nicht tun.
- `APP_SECRET` nie neu setzen. Damit sind Passwort und Schlüssel verschlüsselt.
- `KUNDEN_SCHLUESSEL` nie selbst setzen, erzeugen oder löschen. Damit sind die Kundendaten verschlüsselt, ohne ihn sind sie verloren. Die Datei `termin-schluessel-….txt` im Benutzerordner nie öffnen, ausgeben, kopieren oder löschen, und nie nach dem Schlüssel fragen. Das macht der Inhaber selbst.

## Erstinstallation

1. **Voraussetzungen.** Node.js 22 oder neuer (`node -v`). Fehlt es, hilf bei der Installation von nodejs.org.
2. In diesem Ordner: `npm ci --omit=dev`
3. **Anmeldung.** `npx wrangler login` öffnet den Browser. Der Inhaber meldet sich bei Cloudflare an und stimmt selbst zu. Hat er noch kein Konto, legt er es selbst auf dash.cloudflare.com an und bestätigt seine E-Mail-Adresse.
4. `node einrichten.mjs pruefen` zeigt die Konten. Frag:
   - Welches Konto ist seines? Auch dann fragen, wenn nur eines da ist.
   - Unter welcher Adresse sollen Kunden buchen? Vorschlag: `termine.` plus seine Domain. Die Domain muss in demselben Konto liegen und aktiv sein. Hat er keine Domain bei Cloudflare, geht vorerst `--domain keine` (kostenlose workers.dev-Adresse). Ein späterer Umzug auf eine andere Adresse ist möglich, siehe unten.
5. **Plan zeigen**, noch ohne etwas anzulegen:
   `node einrichten.mjs installieren --konto <ID> --domain termine.beispiel.at`
   Zeig Konto und Adresse und warte auf ein Ja.
6. **Installieren:** derselbe Befehl mit `--ja` am Ende. Das kann einige Minuten dauern, nimm ein langes Zeitlimit (10 Minuten).
7. Gib dem Inhaber den **Einrichtungslink** aus der Ausgabe. Dort legt er sein Passwort fest und wird durch kurze Schritte geführt: Branche, Betrieb, Angebote und Preise, Zeitplanung, Öffnungszeiten, Aussehen, E-Mail (freiwillig), Online-Buchung einschalten. Der Link gilt genau einmal.
8. **Schlüssel sichern.** Das Skript nennt eine Datei im Benutzerordner. Der Inhaber öffnet sie selbst, speichert den Schlüssel in seinem Passwortmanager und legt eine zweite Kopie woandershin, zum Beispiel ausgedruckt. Danach löscht er die Datei. Frag nach, ob beides erledigt ist.
9. `node einrichten.mjs status` muss „Speicher antwortet“ melden. Nenn zum Schluss beide Adressen: die Kundenseite und `/admin`. Am Handy kann man `/admin` zum Home-Bildschirm hinzufügen.

Die Kundenseite zeigt anfangs, dass Online-Buchung noch aus ist. Das ist richtig so, der Inhaber schaltet sie selbst ein.

### Wenn etwas hakt

| Meldung | Was tun |
|---|---|
| Hochladen bricht ab, weil eine workers.dev-Subdomain fehlt | Der Inhaber öffnet im Cloudflare-Dashboard einmal „Workers & Pages“, dann `aktualisieren` (siehe unten) |
| Worker ist hochgeladen, aber die Adresse wurde abgelehnt | Prüfen, ob die Domain wirklich in diesem Konto liegt. Dann `node einrichten.mjs aktualisieren --konto <ID> --domain <Adresse>` und danach `neuer-zugang` für einen frischen Link |
| Seite antwortet noch nicht | Zertifikat und DNS brauchen manchmal ein paar Minuten, danach `status` |
| `registry.npmjs.org` nicht erreichbar | Internetverbindung oder Firmennetz prüfen |

## Neue Version einspielen

Zuerst den Ordner `public` löschen, darin liegt nur die alte fertige Oberfläche. Dann das neue ZIP in **denselben Ordner** entpacken und Dateien ersetzen (die Datei mit den Angaben zur Installation, `.installation.json`, bleibt dabei erhalten, darin stehen nur Konto, Name und Adresse). Dann:

```
npm ci --omit=dev
node einrichten.mjs aktualisieren
```

Beim ersten Update auf 2.16 oder neuer hält der Befehl einmal an: Er legt den Schlüssel für die Kundendaten in eine Datei im Benutzerordner. Erst wenn der Inhaber sagt, dass er ihn gesichert hat, denselben Befehl mit `--ja` wiederholen. Danach nie wieder eine ältere Version hochladen, sie kann die verschlüsselten Daten nicht lesen.

Termine, Einstellungen, Passwort und Schlüssel bleiben erhalten. In einem neuen Ordner zusätzlich `--konto` und `--domain` angeben.

### Auf eine andere Adresse umziehen

`node einrichten.mjs aktualisieren --domain <neue Adresse>` zeigt den Plan, mit `--ja` am Ende wird umgezogen. Termine und Einstellungen bleiben. Die bisherige Adresse leitet auf die neue weiter, schon verschickte Links gelten also weiter.

## Passwort vergessen

`node einrichten.mjs neuer-zugang` erzeugt einen neuen Einrichtungslink. Termine und Einstellungen bleiben, alle Geräte werden abgemeldet.

## Schlüssel für die Kundendaten fehlt oder passt nicht

Die App hält dann an, verändert aber nichts. `status` und die Verwaltung melden es. Der Inhaber legt den gesicherten Schlüssel in eine Textdatei und nennt nur den Pfad: `node einrichten.mjs schluessel --datei <Pfad>`. Ist der Schlüssel wirklich verloren, hilft er sich nach dem Anmelden unter `/admin` in der „Danger Zone“ selbst: neuer Schlüssel, alte Daten beiseitelegen oder löschen. Nie von dir aus einen neuen Schlüssel anlegen.

## Sicherung und Wiederherstellung

Der Inhaber lädt unter „Einstellungen“, „Sicherung“ regelmäßig eine verschlüsselte Datei herunter, am besten wöchentlich und vor jedem Update. Der Schlüssel allein bringt keine Daten zurück. Ist die Installation verloren: neu `installieren`, möglichst mit derselben Adresse. Der Inhaber legt sein Passwort fest, tippt auf „Ich habe eine Sicherung“ und trägt Datei und **alten** Schlüssel selbst ein. Danach fehlende Termine nachtragen, fremde Schlüssel neu eintragen und erst dann die Online-Buchung einschalten. Einspielen geht nur ohne vorhandene Kundendaten. Nie nach dem Schlüssel fragen, die Sicherungsdatei nicht öffnen und nicht in diesen Ordner legen.

## Was der Inhaber in der App selbst einstellt

Die Einstellungen haben fünf Gruppen: Termine und Zeiten, Angebot und Buchung, Dein Auftritt, Nachrichten und Kalender, Kundendaten und Sicherheit.

- **Zeitplanung:** Slotlänge (zum Beispiel 15 oder 60 Minuten), Sicherheit von −50 bis +100 % und wie viele Termine gleichzeitig gehen. Bei 15 Minuten plant +20 % je Termin 18 Minuten ein, −20 % nur 12.
- **Angebote aus- und einschalten** (im Code `services`, „Leistung“): Schalter neben dem Angebot, auf Wunsch mit einem Tag, ab dem es von selbst wieder buchbar ist. Es zählt der Tag des Termins. Mit einem Zeitraum gibt es das Angebot nur dann, zum Beispiel auf einer Tour, auch Monate voraus buchbar und auf Wunsch mit eigener Adresse. Danach verschwindet es für Kunden. Gebuchte Termine bleiben immer stehen, der Betrieb selbst kann weiter alles eintragen.
- **Angebote anlegen und ändern:** „Angebot dazu“ führt in sechs Schritten durch, gespeichert wird erst am Ende. Beim Ändern auf den Namen tippen und den passenden Teil aufklappen. Der Zeitraum steht unter „Wann buchbar“.
- **Rhythmus und Erinnerung an den nächsten Termin:** Im Angebot unter „Wiederkommen“, zum Beispiel 10 Tage, 5 Wochen oder 6 Monate. Mit dem Schalter dort können Kunden nach dem Buchen ankreuzen, dass sie eine E-Mail bekommen, wenn es wieder Zeit ist. Es kommt genau eine, mit freien Zeiten und Abmeldelink, und nur, wenn noch kein neuer Termin gebucht ist. Vorgeschlagen werden zuerst die üblichen Zeiten des Kunden. E-Mail muss eingerichtet sein.
- **Eigener Link je Angebot:** Auf das Angebot tippen, unten auf „Kopieren“. Der Link öffnet die Kundenseite gleich mit diesem Angebot.
- **Design:** Unter „Aussehen“, vier zur Auswahl mit Vorschau: Klar, Persönlich, Kräftig, Kontrastreich. Bei Persönlich und Kräftig gibt es Titelbild und „Über dich“, bei Persönlich auch ein Porträt. Beide gelten nur für die Kundenseite.
- **Bilder zu Angeboten:** Im Angebot unter „Name und Bild“ auf „Bild wählen“. Die App schneidet auf 3:2 zu und verkleinert selbst, bei Hochformat lässt sich der Ausschnitt verschieben. Hat ein Angebot ein Bild, zeigt die Kundenseite alle als Galerie.
- **Buchungsprofile:** Vorlagen, wie viel online geht, für Vormittag und Nachmittag getrennt: offen, zu oder höchstens X Termine. Ein Standard gilt immer. Im Kalender auf „Online: …“ über dem Tag tippen und für den Tag oder die ganze Woche ein anderes wählen, danach gilt von selbst wieder der Standard. Beim Höchstwert zählen alle Termine, der Betrieb selbst kann immer mehr eintragen. Bearbeiten unter „Online-Buchung“.
- **Anruf annehmen:** „Eintragen“, dann ein paar Buchstaben vom Namen oder Ziffern der Nummer. Die App zeigt letzten Besuch, übliche Zeiten und kommenden Termin und schlägt passende Zeiten vor, daneben „Nächste freie“ und „Im Kalender“. Name oder Nummer reicht, beides ist freiwillig. Sie kennt nur Termine der letzten 30 Tage. Stimmt der Kunde zu, setzt der Betrieb das Häkchen „Zeiten merken“, dann bleiben seine Zeiten und ein eigener Rhythmus je Angebot bis 12 Monate nach dem letzten Besuch bekannt, bei langem Rhythmus bis 3 Monate nach dem passenden Tag. Vorschläge rechnen ab dem letzten Besuch, „In 5 Wochen“ ab heute.
- **Eigene Zeiten:** Im Kalender „Termin eintragen“, „Für mich“. Einzelne Stunden, mehrere Tage oder wiederholt. Kunden sehen nur, dass belegt ist. Ganze Tage stehen unter „Urlaub und freie Tage“.
- **Am Telefon geklärt:** Nach dem Eintragen, Verschieben oder Verlängern. Der Kunde weiß Bescheid, es ist keine Nachricht mehr nötig und nichts mehr zu tun. Mit „Doch schreiben“ im Termin geht es trotzdem noch.
- **Verlängern:** Im Termin auf „Verlängern“, zum Beispiel von 10 auf 30 Minuten. Der Beginn bleibt, der Kunde bekommt eine Nachricht. In belegte Zeit geht es nie, in die Pause oder über den Feierabend nur mit „Trotzdem“.
- **Absagen mit Folgetermin:** Im Termin auf „Absagen“. Die App schlägt drei Zeiten vor, hält die gewählte für den Kunden frei und öffnet WhatsApp mit fertigem Text. Der Kunde sagt über seinen Link zu, wählt eine andere Zeit oder möchte keinen neuen Termin.
  - Ohne Ja des Kunden gibt es keinen Termin. Die neue Zeit ist 48 Stunden reserviert, höchstens bis 3 Stunden vorher. Die Frist zählt ab dem Öffnen von WhatsApp. Danach wird die Zeit frei, der Link gilt aber weiter.
  - Die alte Zeit bleibt gesperrt, bis der Betrieb sie im Kalender freigibt oder den Schalter vor dem Absagen ausmacht.
  - „Am Telefon geklärt“ trägt die neue Zeit sofort fest ein. Bei Festnetznummern und sehr kurzfristigen Terminen ist das der einzige Weg.
  - Eine Anzahlung bleibt bis zur Antwort beim Termin und zieht mit um. Antwortet der Kunde nicht, geht sie zurück.
  - Wer automatisches WhatsApp nutzt, reicht nach dem Update einmal „Nachrichten einreichen“ ein. Bis zur Freigabe stehen nur Absagen und Vorschläge in der Liste zum Selberschicken, alles andere läuft weiter.
- **Zu erledigen:** Zeigt immer nur eine Sache, das Dringendste zuerst. WhatsApp, SMS oder E-Mail antippen, dort senden, zurück in der App auf „Gesendet, weiter“. „Überspringen“ hebt es für später auf. Bei Anfragen bestätigt der Tipp auch den Termin. E-Mail steht nur da, wenn der Kunde mit E-Mail gebucht hat und die App sie nicht selbst verschickt hat.
- **Frist für Anfragen:** Unter „Online-Buchung“, 12 Stunden bis eine Woche, Standard 2 Tage. Danach wird die Zeit frei, und der Betrieb sagt dem Kunden über „Zu erledigen“ Bescheid. An geschlossenen Tagen läuft nichts ab, bestätigt wird nie von selbst.
- **Kontakt aufnehmen:** Im Termin per WhatsApp, SMS oder Anruf, auch bei Anfragen. Ohne WhatsApp geht alles auch per SMS.
- **Kunden sperren:** Im Termin oder unter „Gesperrte Kunden“. Die Nummer kann online nicht mehr buchen oder verschieben.
- **Kundendaten löschen:** Verlangt ein Kunde die Löschung, im Termin ganz unten oder unter „Einstellungen“, „Kundendaten löschen“ nach Name, Nummer oder E-Mail suchen, auch mit Tippfehlern. Kommende Termine fallen dabei ohne Nachricht aus, bei einer Anzahlung zuerst absagen. Rückgängig machen geht nicht.
- **Concierge informieren:** Eine Vertrauensperson bekommt zu Beginn und am Ende eine WhatsApp oder SMS. Gesendet wird von Hand, die App schlägt nicht von selbst Alarm.
- **Diskret:** Unter „Online-Buchung“ die Adresse erst zeigen, wenn der Termin steht. Unter „Apple-Kalender“ neutrale Einträge ohne Namen.
- **Buchen in Schritten:** Am Handy zeigt die Kundenseite nacheinander Angebot, Tag und Uhrzeit, am Computer alles auf einer Seite. Die Zurück-Taste führt einen Schritt zurück und gibt eine reservierte Zeit gleich frei.
- **Kommende Termine auf der Kundenseite:** Kreuzt ein Kunde nach dem Buchen „Meine Termine auf diesem Gerät merken“ an, zeigt die Startseite in diesem Browser seine nächsten Termine (bis zu fünf) mit Status: angefragt, bestätigt, neue Zeit vorgeschlagen, abgesagt. Vergangene verschwinden von selbst.
- **Link, QR-Code und Probebuchung:** Am Ende der Einrichtung und unter „Online-Buchung“. Bei der Probe bucht der Betrieb wie ein Kunde, oben steht „Nur ein Test“. Es entsteht kein Termin und keine Nachricht, auch bei ausgeschalteter Online-Buchung.
- **Freiwilliges nach dem Buchen:** „Früher frei“, Erinnerung und „auf diesem Gerät merken“ stehen erst auf der Seite des Termins, nicht im Formular.
- **Sprachen:** Dabei sind Deutsch (Du und Sie), Englisch, Türkisch, Italienisch, Spanisch, Französisch, Bosnisch/Kroatisch/Serbisch, Rumänisch und Ungarisch. Standardsprache wählen, weitere einschalten, Texte ändern. Neue Sprache: Auftrag kopieren, in eine beliebige KI einfügen, Antwort zurückkopieren. Die App selbst braucht keinen KI-Schlüssel.

- **Übersetzung der Angebote:** Was der Betrieb selbst benennt (Angebote, Fragen, Artikel, Slogan), übersetzt nach dem Speichern eine KI bei Cloudflare (ein zweites Modell liest gegen) in die eingeschalteten Sprachen, einmal je Text. Ansehen und ausbessern im Angebot unter „In anderen Sprachen“, ausschalten unter „Sprachen“. Eigene Texte überschreibt sie nicht. Kunden sehen klein „Teilweise mit KI übersetzt“. Fällt sie aus oder ist das Tageskontingent verbraucht, sehen Kunden das Original, Buchen geht immer.

- **E-Mail:** braucht ein Resend-Konto und eine eigene, bei Resend bestätigte Domain. Resend zeigt dafür DNS-Einträge an, die **zusätzlich** eingetragen werden. Hat die Domain schon E-Mail, bestehende MX- und SPF-Einträge nicht ersetzen, sondern bei Resend eine Unterdomain wie `mail.beispiel.at` nehmen.
  Unter „Kam die E-Mail an?“ meldet Resend die Zustellung zurück. Mit einem Schlüssel „Full access“ richtet die App das selbst ein, mit „Sending access“ trägt der Inhaber die Adresse einmal bei Resend ein. „Zugestellt“ heißt nur, dass der Mailserver des Kunden sie angenommen hat.
  Mit dem Schalter „E-Mails an Kunden schicken“ lässt sich E-Mail jederzeit abschalten, Schlüssel und Absender bleiben gespeichert.
- **WhatsApp:** funktioniert sofort. Die App öffnet WhatsApp mit fertigem Text, man tippt dort nur noch auf Senden. Es ist nichts einzurichten.
- **Anfangs aus:** Anzahlung über Stripe, automatisches WhatsApp über Meta, Schutz vor Robotern. Stripe und Meta sind vorbereitet, aber noch nie mit echten Konten gelaufen. Erst mit Testschlüsseln ausprobieren.
- **Impressum und Datenschutz** entstehen aus „Dein Betrieb“ und sind Entwürfe. Vor dem Start prüfen lassen. Texte in anderen Sprachen als Deutsch sollte jemand mit dieser Muttersprache lesen. Arztpraxen: Schon die Art eines Termins kann ein Gesundheitsdatum sein, das vor dem Start klären lassen.

## Aufbau, falls etwas geändert werden soll

- **Ausrichtung:** kein zentraler Dienst, kein CRM, keine Pflicht zu Kundenkonto, Zahlungs- oder Nachrichtendienst. Neue Funktionen daran messen, siehe `docs-site/src/content/docs/erste-schritte/idee.md`.
- `oberflaeche/` Oberfläche: React, Tailwind, shadcn/ui. `kunde/` ist die Kundenseite, `verwaltung/` der Bereich unter `/admin` (nur Deutsch).
- **Neues Design:** eine Datei `oberflaeche/designs/<id>.css` mit Farben, Schrift und Rundung für hell und dunkel, in `stil.css` einbinden, Eintrag in `designs/index.js`. Danach steht es unter „Aussehen“ zur Auswahl. Jedes Design beginnt mit einem Satz, den ein Inhaber über seine Seite sagen würde, und unterscheidet sich in mehr als der Farbe. Der Weg zur Buchung und die Texte bleiben in allen gleich. Einen eigenen Anfang der Kundenseite gibt es in `kunde/auftakt.jsx`. Die id eines Designs nie ändern. Beim Design „Kontrastreich“ (id `govuk`) nie die Schrift „GDS Transport“, die Krone oder das Logo einbauen, die sind gov.uk vorbehalten.
- **Neue Sprache fest einbauen:** `sprachen/<code>.md` nach dem Vorbild von `de.md`, Eintrag in `src/pakete.js`. Wörter in `{Klammern}` müssen bleiben. Ton: freundlich und unkompliziert wie ein guter Concierge.
- **Neue Branchenvorlage:** Eintrag in `gemeinsam/branchen.js`, Übersetzungen der Leistungen in die Sprachdateien.
- `public/` ist das fertig gebaute Ergebnis. Nicht von Hand ändern. Nach Änderungen an `oberflaeche/` oder `gemeinsam/`: `npm ci`, `npm run bauen`, `npm test`, dann `node einrichten.mjs aktualisieren`.
- **Versionsnummer:** steht nur in `package.json`. Erhöhen mit `npm version <Nummer> --no-git-tag-version`, dazu ein Eintrag in `changelog.mdx`, danach `npm run doku`. Verwaltung, `status` und Dokumentation lesen sie von dort, `npm test` meldet, wenn etwas nicht zusammenpasst.
- **Dokumentation pflegen:** `docs-site/` (Astro, Starlight) liegt in der App unter `/docs/`, verlinkt als „Hilfe“ in der Verwaltung. Ändert sich etwas für Inhaber, Kunden oder den Betrieb der App, im selben Pull Request die passende Seite unter `docs-site/src/content/docs/` anpassen und einen kurzen Eintrag in `changelog.mdx` ergänzen. Danach `npm run doku` und `public/docs/` mit einchecken. Das gilt auch für Änderungen, die über „Seite bearbeiten“ auf GitHub entstanden sind: Sie ändern nur die Quelldatei und sind erst nach dem Bauen und Hochladen online. Keine Namen, Domains oder Daten echter Betriebe hineinschreiben, die Seiten sind ohne Anmeldung lesbar.
- **Öffentliche Seite:** `webseite/` ist die Produktseite. `npm run seite` baut sie zusammen mit der Dokumentation nach `seite-fertig/` und prüft alle Links, vorher einmal `npm ci`. Ansehen mit `npm run seite:ansehen` unter http://localhost:8760. Unter `webseite/demo/` läuft die echte App samt `src/salon.js` im Browser, mit erfundenen Daten und ohne Netz. Was der Server neu von Cloudflare braucht, muss auch in `demo/umgebung.js` stehen. Online stellt sie der Workflow „Öffentliche Seite“ auf GitHub (automatisch nach Änderungen auf `main` oder von Hand über `workflow_dispatch`). Keine Angaben zu echten Betrieben, Bilder nur aus der Vorschau mit Testdaten.
- `src/tresor.js` verschlüsselt Kundendaten. Neue Felder an einem Termin sind von selbst verschlüsselt. Neue Tabellen stehen nur in `src/salon/tabellen.js`, daraus entstehen Anlegen, Sicherung, Einspielen und der Weg nach einem verlorenen Schlüssel. Zum Löschen auf Wunsch gehören sie zusätzlich in `spurenVon()` und `kundeLoeschen()` in `src/salon/loeschen.js`. SQL kann nicht in verschlüsselte Felder schauen. `test/bestand/` enthält eine Datenbank von 2.29.1, die jede neue Version lesen können muss, nie ändern.
- `gemeinsam/zustand.js` nennt alle Zustände eines Termins und ihre Gruppen. Listen wie `['ok', 'req', 'vor']` nicht neu in den Code schreiben.
- `src/uebersetzer.js` enthält Modelle, Auftrag und Prüfung der KI-Übersetzung. Der Anschluss `env.AI` kommt erst beim Hochladen dazu (`einrichten.mjs`), nicht in `wrangler.jsonc`. An die KI gehen nur öffentliche Texte des Betriebs, nie Daten von Kunden, und nichts darf auf sie warten. Unter `ki:<Sprache>` liegt zu jedem Text das Original, aus dem er entstand.
- `src/salon.js` ist nur das Objekt selbst (starten, Anfragen, Wecker, offene Seiten). Die Regeln stehen je Thema in `src/salon/`, welche Datei wofür zuständig ist, steht in `docs-site/src/content/docs/betrieb/architektur.md`. Neue Adresse: eine Zeile in `adressen.js`. Neue Aktion des Betriebs: ein Eintrag in `aktionen/`. Neue Einstellung: Startwert in `vorgaben.js`, Prüfung in `einstellungen.js`. Zwischen dem letzten Prüfen und dem Eintragen nie ein `await`, in die Datenbank nur über `salon.speicher`.
- `src/dienste.js` spricht mit Resend, Meta und Stripe, `gemeinsam/` sind Zeitlogik und Texte für beide Seiten, `gemeinsam/kunden.js` erkennt Anrufer und ihre üblichen Zeiten. Eine Person ist dort immer Nummer und Name zusammen, nie die Nummer allein. Im Zweifel nichts zusammenlegen.
- **Vorschau vor dem Hochladen:** `npm run vorschau -- <PR-Nummer oder Branch>` startet einen Stand von GitHub nur auf diesem Rechner, mit Testdaten. Übersicht, Passwort und Postfach stehen unter http://localhost:8751, beenden mit `npm run vorschau -- stopp`.
- `npm test` startet eine lokale Umgebung mit nachgestellten Diensten. Es geht nichts nach draußen und nichts in die echte App. Dafür braucht es `npm ci` ohne `--omit=dev` und einmal `npx playwright install chromium` oder ein installiertes Google Chrome. Vorab prüft es das Format und mit `test/code.test.mjs` die Regeln aus `oxlint.json`. `test/oberflaeche.test.mjs` klickt die gebaute Oberfläche im Browser durch, also vorher `npm run bauen`. Auf GitHub läuft dasselbe bei jedem Pull Request.
- **Format:** macht `npm run formatieren` (Prettier), nicht von Hand. In React stehen alle Hooks vor dem ersten `return`.
- Daten: höchstens 30 Tage nach dem Termin werden Kundendaten automatisch gelöscht (mit Anzahlung nicht erschienen: 180 Tage). Für die Erinnerung an den nächsten Termin liegt nach dem Termin ein sparsamer Eintrag in der Tabelle `wieder`, ohne Name und Nummer. Er verschwindet nach dem Versand, bei Abmeldung oder zwei Wochen nach dem passenden Tag. In `gewohnt` stehen Wochentag und Uhrzeit der letzten fünf Besuche mit Häkchen, ohne Datum und Adresse. Das bleibt bis zur Abmeldung, sonst höchstens 180 Tage nach dem passenden Tag. In `stamm` stehen Kunden, die „Zeiten merken“ zugestimmt haben, mit Name, Nummer, letztem Besuch, Zeiten und Rhythmus je Angebot, bis zum Widerruf oder zwölf Monate nach dem letzten Besuch, bei langem Rhythmus bis drei Monate nach dem passenden Tag. Die Fristen stehen in `behalten()` in `gemeinsam/kunden.js`. Ohne `v: 2` gilt die alte Zustimmung: kein Rhythmus, höchstens zwölf Monate.
