# Image `chagent-computer`

Le bureau Linux d'un agent : un conteneur Debian minimal dont l'écran X11 est
visible à distance par VNC. L'image ne contient aucun code de chagent.

## Contenu

- Xvfb sur `:1`, 1280×800×24, fond uni `#1c1a16` (hsetroot) ;
- openbox, avec un menu clic droit : Terminal, Fichiers, Chromium ;
- lxterminal, pcmanfm et Chromium (sans sandbox, profil dans le home) ;
- x11vnc sur le port 5900, sans mot de passe ;
- les polices DejaVu, Liberation et Noto Emoji, plus bash, curl, git, python3,
  procps, less, unzip et tini.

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
