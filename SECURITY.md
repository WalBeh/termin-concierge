# Sicherheit / Security Policy

## Sicherheitslücke melden

Bitte melde Sicherheitslücken **nicht** als öffentliches GitHub-Issue, sondern vertraulich über einen dieser Wege:

1. **GitHub Private Vulnerability Reporting:** im Tab **Security → Report a vulnerability** dieses Repositories.
2. **Per E-Mail:** an [concierge.wrist278@passmail.net](mailto:concierge.wrist278@passmail.net).

Bitte schick keine echten Kundendaten, keine Sicherungsdateien (`termin-sicherung-…`) und keine Schlüssel (`KUNDEN_SCHLUESSEL`, `APP_SECRET`, API-Schlüssel) mit. Eine kurze Beschreibung, wie sich das Problem mit Testdaten nachstellen lässt, genügt.

Wir bestätigen den Eingang so rasch wie möglich und veröffentlichen nach der Behebung einen Hinweis im Changelog.

## Was besonders zählt

Jeder Betrieb betreibt seine eigene Installation in seinem eigenen Cloudflare-Konto (Worker + Durable Object mit SQLite). Besonders wichtig sind:

- **Verschlüsselung und Schlüsselprüfung** der Kundendaten (`src/tresor.js`, `src/krypto.js`, `src/salon/schluessel.js`, `src/salon/sicherung.js`)
- **Zugang zur Verwaltung** (`/api/admin/*`, Passwort- und Sitzungsprüfung in `src/salon/zugang.js`, Ratelimits in `src/tor.js`)
- **Trennung zwischen Kunden- und Verwaltungsansicht** (keine internen Notizen, fremden Termine oder unverschlüsselten Personendaten auf öffentlichen Endpunkten)
- **Schutz vor Pfad-Ausbruch und Skript-Einschleusung** (`src/worker.js`, CSP-Header in `public/_headers`)

Unterstützt wird jeweils die aktuelle Version auf `main`.

---

## Reporting a Vulnerability (English)

Please **do not** open a public GitHub issue for security vulnerabilities. Report them privately via **GitHub Private Vulnerability Reporting** (*Security → Report a vulnerability*) or by email to [concierge.wrist278@passmail.net](mailto:concierge.wrist278@passmail.net). Never include real customer data, backup files, or secret keys in a report. Only the latest version on `main` is supported.
