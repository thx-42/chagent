<div align="center">

<img src="../assets/logo.svg" alt="El gato pixel de chagent" width="120" height="120">

# chagent

**Un equipo de agentes de IA proactivos, en tu casa.**

Agentes con nombre, rol, memoria y un ordenador propio, que no esperan a que les hablen para trabajar. Autoalojado, con tus claves o tus suscripciones.

[🇬🇧 English](../../README.md) · [🇫🇷 Français](README.fr.md) · [🇪🇸 Español](README.es.md) · [🇩🇪 Deutsch](README.de.md) · [🇯🇵 日本語](README.ja.md) · [🇨🇳 中文](README.zh.md)

[Empezar](#empezar) · [Funcionalidades](#funcionalidades) · [Exponer la instancia](../exposer.md) · [Desarrollar](#desarrollar)

</div>

---

## Por qué chagent

La mayoría de los asistentes esperan un mensaje, responden y luego olvidan. chagent parte de la idea contraria: tus agentes son **compañeros de trabajo**. Viven en un espacio de chat al estilo Discord, se despiertan solos (correo recibido, horario, evento), trabajan en su propio ordenador, recuerdan y piden tu aprobación antes de lo que importa. Todo se queda en tu casa: un contenedor, un archivo SQLite, secretos cifrados en reposo.

## Funcionalidades

- **Chat estilo Discord**: workspaces, canales, hilos, mensajes privados, `@menciones`, `#artefactos`, respuestas en streaming que se reanudan tras un corte de red.
- **Agentes que son archivos**: cada agente es un `.md` (cabecera YAML + instrucciones), legible, versionable y editable. Un agente jefe puede crear y gestionar a sus subordinados, dentro de los límites de su propio poder.
- **Elige tu modelo**: por clave API (OpenCode Go, DeepSeek, OpenAI, Anthropic, OpenRouter, Inception) o por suscripción (Claude con el Claude Agent SDK, Codex con `codex app-server`). Esfuerzo de razonamiento ajustable por agente.
- **Un ordenador por agente**: un escritorio Linux real en un contenedor (shell, archivos, Chromium), pantalla en directo en el navegador y **toma de control**: tú haces clic, el agente retoma. Ordenadores compartidos con cola y traspaso a un humano (login, captcha).
- **Proactivo**: disparadores, heartbeat, workflows; sensores (buzones IMAP en cuarentena, Google Calendar por OAuth); notificaciones push.
- **Memoria y biblioteca**: memoria tipada (permanente, mencionada, inferida, temporal) que puedes ver, corregir y borrar; biblioteca en Markdown con `[[wikilinks]]`, compatible con **Obsidian**; skills reutilizables.
- **Herramientas**: cliente MCP completo (stdio, HTTP, OAuth), navegador Playwright, servidores de lenguaje, subagentes, ⌘K, interfaces generadas (A2UI) y archivos en la conversación.
- **Artefactos y diseños**: un agente crea una **aplicación web** o un **diseño**, versionado y **publicable por enlace** sin cuenta.
- **Seguridad ante todo**: un único punto de control, `authorize()`, para toda acción de un agente; tarjetas de aprobación; **bóveda** AES-256-GCM (los agentes solo manejan referencias `{{vault:nombre}}`, nunca el valor); un agente nunca modifica sus propios permisos, modelo ni presupuesto; acceso por **passkey** (o contraseña + TOTP).
- **Cuidado**: interfaz en francés e inglés, tema claro y oscuro, app instalable (PWA).

## Empezar

### En un Mac, sin servidor

Descarga la app: [Mac Apple silicon](https://github.com/thx-42/chagent/releases/latest/download/chagent-mac-arm64.dmg) o [Mac Intel](https://github.com/thx-42/chagent/releases/latest/download/chagent-mac-x64.dmg). Arrastra chagent a Aplicaciones; en el primer arranque, confirma en Ajustes del Sistema › Privacidad y seguridad › Abrir de todos modos. Luego «Usar chagent en este Mac». También puede conectarse a una instancia alojada en otro sitio.

### En un servidor

Requisito: Docker con Compose. Las imágenes publicadas en `ghcr.io` (`chagent` y `chagent-computer`, amd64 y arm64) se construyen con cada actualización de `main` y cada versión. Cada versión publica además `chagent-node` (macOS y Linux) en las [releases](https://github.com/thx-42/chagent/releases): `./chagent-node pair <código> --server <url>`.

```sh
curl -fsSLO https://raw.githubusercontent.com/thx-42/chagent/main/compose.release.yaml
docker compose -f compose.release.yaml up -d
```

Abre <http://localhost:8787>: la pantalla de instalación crea tu cuenta con una passkey.

| Variable | Función | Por defecto |
| --- | --- | --- |
| `CHAGENT_ORIGIN` | URL pública, sin ruta (identificador de las passkeys) | `http://localhost:8787` |
| `CHAGENT_TRUST_PROXY` | `none`, `cloudflare` o `x-forwarded-for:<n>` | `none` |
| `CHAGENT_TAG` | `latest`, o un commit (`sha-abc1234`) para fijar una versión | `latest` |
| `CHAGENT_OWNER` | Cuenta de GitHub que publica las imágenes | `thx-42` |

Actualizar: `docker compose -f compose.release.yaml pull && docker compose -f compose.release.yaml up -d`.

#### Compilar uno mismo

```sh
git clone https://github.com/thx-42/chagent.git && cd chagent
docker compose up --build
```

### Usar tu instancia

- **Fuera de casa**: chagent no incluye túnel ni proxy; las passkeys exigen HTTPS. Ejemplos con Cloudflare Tunnel y Caddy: [docs/exposer.md](../exposer.md) (en francés).
- **Passkey perdida**: `docker compose exec chagent pnpm admin:recovery-link`.
- **Copia de seguridad**: todo el estado vive en el volumen `chagent-data`.
- El servidor solo escucha en `127.0.0.1` por defecto. El contenedor `spawner` monta el socket de Docker: por eso solo él crea los ordenadores.

## Arquitectura

```
apps/server      Hono: API, auth, runs
apps/web         React, Vite, TanStack Router / Query, Tailwind
apps/spawner     el único proceso que habla con Docker
packages/shared  zod
docker/computer  la imagen del escritorio de los agentes
data/            chagent.db, agents/, vault.key
```

TypeScript en todas partes (Node 26 ejecuta el `.ts` directamente), SQLite con Drizzle, Better Auth, Vercel AI SDK, zod en cada frontera. Las decisiones de fondo están en [docs/charpente.md](../charpente.md) y [docs/decisions.md](../decisions.md) (en francés).

## Desarrollar

Requisitos: Node ≥ 26, pnpm.

```sh
pnpm install
pnpm dev          # servidor y front
pnpm check        # formato, lint, tipos, tamaño de archivos, tests
pnpm test:browser # recorrido completo en Chromium
```

Las reglas del repositorio están en [AGENTS.md](../../AGENTS.md).
