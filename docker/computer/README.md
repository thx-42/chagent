# Image `chagent-computer`

Le bureau Linux d'un agent : un conteneur Debian minimal dont l'écran X11 est
visible à distance par VNC. L'image ne contient aucun code de chagent.

## Contenu

- Xvfb sur `:1`, 1280×800×24 ;
- openbox avec le thème `chagent`, un menu clic droit et le dock `tint2` :
  Terminal, Fichiers, Navigateur ;
- lxterminal (couleurs de chagent, police Departure Mono), pcmanfm et Chromium
  (`chagent-browser` : sans sandbox, profil dans le home, page d'accueil et
  réglages imposés par `/etc/chromium/policies/managed/chagent.json`) ;
- x11vnc sur le port 5900, sans mot de passe ;
- les polices DejaVu, Liberation et Noto Emoji, plus bash, curl, git, python3,
  procps, less, unzip et tini.
- Node (`npx`) et `uv` (`uvx`) pour les serveurs MCP locaux, et Playwright MCP
  (`chagent-browser-mcp`, sur le Chromium de l'image et l'écran `:1`) ;
- les serveurs de langage TypeScript et Python (pyright), interrogés par
  `chagent-lsp` (`lsp/`) pour l'outil `lsp` de l'agent ;
- l'utilisateur `mcp` (uid 1001), sous lequel le spawner lance les serveurs MCP :
  son dossier (`/home/mcp`, 0700, volume à part) et ses processus sont illisibles
  pour l'agent, qui ne voit donc ni leurs secrets ni le profil du navigateur.

## Habillage (`theme/`)

Fond d'écran, icônes du dock et page d'accueil du navigateur reprennent le chat et
les couleurs de chagent ; les polices IBM Plex Sans et Departure Mono sont
copiées depuis `apps/web/src/theme/fonts`. `wallpaper.png` et les icônes sont des
images dessinées à partir du chat de l'application (`drawCat`) ; pour les
refaire, rendre leur HTML dans un navigateur à 1280×800 (fond) et 32×32 (icônes).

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
`docker build -t chagent-computer docker/computer`.
