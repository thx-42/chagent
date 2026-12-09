# Image `felis-computer`

Le bureau Linux d'un agent : un conteneur Debian minimal dont l'écran X11 est
visible à distance par VNC. L'image ne contient aucun code de felis.

## Contenu

- Xvfb sur `:1`, 1280×800×24 ;
- openbox avec le thème `felis`, un menu clic droit et le dock `tint2` :
  Terminal, Fichiers, Navigateur ;
- lxterminal (couleurs de felis, police Geist Mono), pcmanfm et Chromium
  (`felis-browser` : sans sandbox, profil dans le home, page d'accueil et
  réglages imposés par `/etc/chromium/policies/managed/felis.json`) ;
- x11vnc sur le port 5900, sans mot de passe ;
- les polices DejaVu, Liberation et Noto Emoji, plus bash, curl, git, python3,
  procps, less, unzip et tini.
- Node (`npx`) et `uv` (`uvx`) pour les serveurs MCP locaux, et Playwright MCP
  (`felis-browser-mcp`, sur le Chromium de l'image et l'écran `:1`) ;
- les serveurs de langage TypeScript et Python (pyright), interrogés par
  `felis-lsp` (`lsp/`) pour l'outil `lsp` de l'agent ;
- l'utilisateur `mcp` (uid 1001), sous lequel le spawner lance les serveurs MCP :
  son dossier (`/home/mcp`, 0700, volume à part) et ses processus sont illisibles
  pour l'agent, qui ne voit donc ni leurs secrets ni le profil du navigateur.

## Habillage (`theme/`)

Fond d'écran, icônes du dock et page d'accueil du navigateur reprennent le chat et
les couleurs du thème sombre de felis (gris quasi noir, accent bleu, dégradé en
dithering) ; les polices Geist et Geist Mono sont copiées depuis `@fontsource-variable`.
`wallpaper.png` et les icônes sont rendus par Chromium (1280×800 pour le fond, 32×32 pour
les icônes) à partir du chat de l'application (`drawCat`, teinte 245) et des masques
`apps/web/src/theme/dither` ; pour les refaire, rendre un HTML équivalent dans Chromium.

## Ports

- `5900/tcp` : VNC. Il n'y a **aucune authentification** : ne publier ce port
  que sur le réseau Docker interne, jamais sur l'hôte.

## Utilisateur

- `agent`, uid et gid 1000, home `/home/agent` (volume persistant), shell bash.
- Pas de sudo ni de privilèges particuliers.
- `DISPLAY=:1` est défini dans l'image ; le point d'entrée est
  `tini -- /usr/local/bin/start-desktop.sh`.

## Construction

Le contexte de build est ce dossier :
`docker build -t felis-computer docker/computer`.
