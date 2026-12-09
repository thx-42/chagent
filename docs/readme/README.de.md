<div align="center">

<img src="../assets/logo.svg" alt="Die Pixel-Katze von chagent" width="120" height="120">

# chagent

**Ein Team proaktiver KI-Agenten, bei Ihnen zu Hause.**

Agenten mit Namen, Rolle, Gedächtnis und eigenem Computer, die nicht darauf warten, angesprochen zu werden. Selbst gehostet, mit Ihren eigenen Schlüsseln oder Abos.

[🇬🇧 English](../../README.md) · [🇫🇷 Français](README.fr.md) · [🇪🇸 Español](README.es.md) · [🇩🇪 Deutsch](README.de.md) · [🇯🇵 日本語](README.ja.md) · [🇨🇳 中文](README.zh.md)

[Loslegen](#loslegen) · [Funktionen](#funktionen) · [Instanz freigeben](../exposer.md) · [Entwickeln](#entwickeln)

</div>

---

## Warum chagent

Die meisten Assistenten warten auf eine Nachricht, antworten und vergessen. chagent geht vom Gegenteil aus: Ihre Agenten sind **Kollegen**. Sie leben in einem Chat-Raum à la Discord, wachen von selbst auf (eingehende Mail, Zeitplan, Ereignis), arbeiten auf ihrem eigenen Computer, erinnern sich und holen Ihre Freigabe ein, bevor es ernst wird. Alles bleibt bei Ihnen: ein Container, eine SQLite-Datei, im Ruhezustand verschlüsselte Geheimnisse.

## Funktionen

- **Chat im Discord-Stil**: Workspaces, Kanäle, Threads, Direktnachrichten, `@Erwähnungen`, `#Artefakte`, gestreamte Antworten, die nach einem Netzabbruch fortgesetzt werden.
- **Agenten sind Dateien**: Jeder Agent ist eine `.md` (YAML-Kopf + Anweisungen), les-, versionier- und bearbeitbar. Ein leitender Agent kann Untergebene anlegen und verwalten, im Rahmen seiner eigenen Befugnisse.
- **Modell nach Wahl**: per API-Schlüssel (OpenCode Go, DeepSeek, OpenAI, Anthropic, OpenRouter, Inception) oder per Abo (Claude über das Claude Agent SDK, Codex über `codex app-server`). Denkaufwand pro Agent einstellbar.
- **Ein Computer pro Agent**: ein echter Linux-Desktop im Container (Shell, Dateien, Chromium), Live-Bildschirm im Browser und **Übernahme**: Sie klicken, der Agent macht weiter. Geteilte Computer mit Warteschlange und Übergabe an Menschen (Login, Captcha).
- **Proaktiv**: Trigger, Heartbeat, Workflows; Sensoren (IMAP-Postfächer in Quarantäne, Google Kalender per OAuth); Push-Benachrichtigungen.
- **Gedächtnis und Bibliothek**: getyptes Gedächtnis (dauerhaft, erwähnt, erschlossen, temporär), das Sie einsehen, korrigieren und löschen können; Markdown-Bibliothek mit `[[Wikilinks]]`, kompatibel mit **Obsidian**; wiederverwendbare Skills.
- **Werkzeuge**: vollständiger MCP-Client (stdio, HTTP, OAuth), Playwright-Browser, Language Server, Subagenten, ⌘K, generierte Oberflächen (A2UI) und Dateien im Gespräch.
- **Artefakte und Designs**: Ein Agent erstellt eine **Web-App** oder ein **Design**, versioniert und **per Link ohne Konto veröffentlichbar**.
- **Sicherheit zuerst**: ein einziger Kontrollpunkt, `authorize()`, für jede Agentenaktion; Freigabekarten; **Tresor** mit AES-256-GCM (Agenten kennen nur Referenzen `{{vault:name}}`, nie den Wert); ein Agent ändert nie seine eigenen Rechte, sein Modell oder sein Budget; Anmeldung per **Passkey** (oder Passwort + TOTP).
- **Durchdacht**: Oberfläche auf Französisch und Englisch, helles und dunkles Theme, installierbare App (PWA).

## Loslegen

### Auf dem Mac, ohne Server

App herunterladen: [Apple-Silicon-Mac](https://github.com/thx-42/chagent/releases/latest/download/chagent-mac-arm64.dmg) oder [Intel-Mac](https://github.com/thx-42/chagent/releases/latest/download/chagent-mac-x64.dmg). chagent in „Programme“ ziehen; beim ersten Start unter Systemeinstellungen › Datenschutz & Sicherheit › „Trotzdem öffnen“ bestätigen. Dann „chagent auf diesem Mac verwenden“. Die App kann sich auch mit einer anderswo gehosteten Instanz verbinden.

### Auf einem Server

Voraussetzung: Docker mit Compose. Die veröffentlichten Images auf `ghcr.io` (`chagent` und `chagent-computer`, amd64 und arm64) werden bei jedem Update von `main` und jedem Release gebaut. Jedes Release veröffentlicht außerdem `chagent-node` (macOS und Linux) unter [Releases](https://github.com/thx-42/chagent/releases): `./chagent-node pair <Code> --server <URL>`.

```sh
curl -fsSLO https://raw.githubusercontent.com/thx-42/chagent/main/compose.release.yaml
docker compose -f compose.release.yaml up -d
```

Öffnen Sie <http://localhost:8787>: Der Einrichtungsbildschirm legt Ihr Konto per Passkey an.

| Variable | Zweck | Standard |
| --- | --- | --- |
| `CHAGENT_ORIGIN` | Öffentliche URL ohne Pfad (Passkey-Kennung) | `http://localhost:8787` |
| `CHAGENT_TRUST_PROXY` | `none`, `cloudflare` oder `x-forwarded-for:<n>` | `none` |
| `CHAGENT_TAG` | `latest` oder ein Commit (`sha-abc1234`), um eine Version festzulegen | `latest` |
| `CHAGENT_OWNER` | GitHub-Konto, das die Images veröffentlicht | `thx-42` |

Aktualisieren: `docker compose -f compose.release.yaml pull && docker compose -f compose.release.yaml up -d`.

#### Selbst bauen

```sh
git clone https://github.com/thx-42/chagent.git && cd chagent
docker compose up --build
```

### Die Instanz nutzen

- **Von unterwegs**: chagent liefert weder Tunnel noch Proxy mit; Passkeys erfordern HTTPS. Beispiele mit Cloudflare Tunnel und Caddy: [docs/exposer.md](../exposer.md) (auf Französisch).
- **Passkey verloren**: `docker compose exec chagent pnpm admin:recovery-link`.
- **Backup**: Der gesamte Zustand liegt im Volume `chagent-data`.
- Der Server lauscht standardmäßig nur auf `127.0.0.1`. Der `spawner`-Container bindet den Docker-Socket ein: Deshalb erzeugt nur er die Computer.

## Architektur

```
apps/server      Hono: API, auth, runs
apps/web         React, Vite, TanStack Router / Query, Tailwind
apps/spawner     der einzige Prozess, der mit Docker spricht
packages/shared  zod
docker/computer  das Desktop-Image der Agenten
data/            chagent.db, agents/, vault.key
```

Überall TypeScript (Node 26 führt `.ts` direkt aus), SQLite mit Drizzle, Better Auth, Vercel AI SDK, zod an jeder Grenze. Die Grundsatzentscheidungen stehen in [docs/charpente.md](../charpente.md) und [docs/decisions.md](../decisions.md) (auf Französisch).

## Entwickeln

Voraussetzungen: Node ≥ 26, pnpm.

```sh
pnpm install
pnpm dev          # Server und Frontend
pnpm check        # Format, Lint, Typen, Dateigrößen, Tests
pnpm test:browser # kompletter Durchlauf in Chromium
```

Die Regeln des Repositorys stehen in [AGENTS.md](../../AGENTS.md).
