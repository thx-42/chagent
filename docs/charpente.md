# Charpente

Les décisions qui coûteraient cher à changer plus tard. Tout le reste se décide quand sa tranche
arrive. Les raisons détaillées sont dans `decisions.md`.

## 1. Pile

- **TypeScript partout, Node 26 LTS**, monorepo **pnpm**. Node exécute le TypeScript directement
  (suppression des types) : pas d'étape de compilation pour le serveur, `tsc` ne sert qu'à vérifier.
- **Serveur** : Hono. **Base** : SQLite (un fichier) par Drizzle. **Comptes** : Better Auth.
  **Modèles** : Vercel AI SDK. **Validation** : zod. **Tests** : Vitest. **Lint/format** : Biome.
- **Front** : React, Vite, TanStack Router et Query, Tailwind, shadcn/ui restylé par nos tokens.
- **Contrat client-serveur** : le client RPC typé de Hono (`hc`) et des schémas zod partagés.
  Pas de génération de code, pas de protocole maison.
- **Temps réel vers le navigateur** : un flux SSE par client, repris avec `Last-Event-ID`.
  Les machines (plus tard) parlent au serveur en WebSocket.

```
apps/server     Hono : API, auth, runs, sert aussi le front compilé
apps/web        React (navigateur, plus tard app Mac et mini-apps iPhone)
packages/shared schémas zod et types partagés
data/           volume : chagent.db, agents/, vault.key   (jamais commité)
```

En tranche 1, **un seul conteneur** : le serveur sert le front. Le `spawner` et les computers
arrivent avec leur tranche.

## 2. Tout appartient à un workspace ; les agents sont des membres

- Chaque donnée (salon, fil, message, run, secret, fournisseur) porte un `workspace_id`.
- Un **membre** relie une identité à un workspace. Une identité est un **humain** (`user`) ou un
  **agent**. Les messages ont pour auteur un membre, jamais « l'utilisateur » ou « l'assistant ».
- Les `@handle` forment **un seul espace de noms** pour humains et agents (table `handle`), unique
  sur l'instance, comme sur Discord. Pseudo, avatar et handle d'un humain sont modifiables par lui (D-043) ;
  celui d'un agent ne change que sur un clic humain (le fichier est alors renommé).
- Identifiants : UUID v7 (triables par date), en texte.

## 3. Les agents sont des fichiers `.md`

`data/workspaces/<ws>/agents/<handle>.md` : un en-tête YAML (validé par zod) et un corps Markdown
(rôle, personnalité, consignes). Le fichier est la source de vérité ; la base n'en garde qu'un index.

- **Zone de pouvoir** : les champs de l'en-tête qui donnent du pouvoir ou coûtent de l'argent
  (handle, propriétaire, modèle, fournisseur et effort de réflexion, permissions, computer, MCP, sous-agents, `reports_to`,
  heartbeat, budget). Seul un humain les modifie, par l'interface.
- **Zone de texte** : nom, description, corps. L'agent pourra la modifier (outil `edit_self`, plus tard).
- Garantie : toute écriture d'un agent passe par `authorize()`, qui compare l'en-tête avant et
  après et refuse tout changement de la zone de pouvoir.
- **Agent chef** : un humain peut accorder à un agent la capacité de **gérer ses subordonnés**
  (ceux dont la chaîne `reports_to` mène à lui) : en créer, les modifier (zone de pouvoir
  comprise), les supprimer. Bornes : leur pouvoir reste **inclus dans le sien** (comme les
  workers), il ne touche jamais à sa propre zone de pouvoir ni à celle de son chef, et chaque
  changement passe par `authorize()` (demande d'approbation par défaut, réglable), laisse une
  trace et peut être annulé. Le fichier n'est **jamais monté en
  écriture** dans un computer.

## 3 bis. Mémoire et bibliothèque

- **Mémoire** : courte, **injectée dans le prompt système**, avec un budget de tokens. Une mémoire
  globale du workspace (lue par tous les agents) et une par agent. Chaque souvenir a un type
  (permanent, mentionné, déduit avec un niveau de confiance, temporaire avec expiration), une
  source (message d'origine), un auteur et une date. L'humain voit, corrige et efface tout.
- **Bibliothèque** : le second cerveau, longue et structurée, **jamais injectée en bloc** : les
  agents la consultent par outils (recherche plein texte, lecture, écriture). Des fichiers
  Markdown avec `[[wikiliens]]` dans `data/workspaces/<ws>/library/`, au format d'un coffre
  Obsidian (on peut l'ouvrir dans Obsidian), indexés par SQLite FTS5.

## 4. Un seul point de contrôle des permissions

`authorize(actor, action, resource) → allow | deny | ask`. Toute action d'un agent y passe :
outils internes, et plus tard les demandes de permission des CLI (Claude Agent SDK `canUseTool`,
approbations de `codex app-server`, `requestPermission` d'ACP). `ask` produit une carte
d'approbation dans la conversation. **Les règles de l'utilisateur décident de tout**, y compris
« tout accepter ».

Tranche 1 : un agent peut seulement proposer des choix à cocher et son propre profil.
Tranche 2 : avec un computer, terminal et écriture de fichiers sont permis en **accès complet**
(défaut) ou passent par `ask` si l'agent est réglé sur « Demander » ; la lecture est libre. Tout
le reste est refusé.

## 5. Un run diffuse des événements, et son état survit

- Un **run** = un tour de travail d'un agent dans un fil. Il écrit des **événements** numérotés
  dans un journal SQLite en ajout seul (`event`) : début, texte (regroupé toutes les ~100 ms),
  outil, fin, erreur. Le navigateur s'y abonne en SSE et reprend où il en était après un
  rechargement ou une coupure réseau.
- Tranche 1 : le run s'exécute dans le processus serveur. Si le serveur redémarre, les runs
  `running` passent en `interrupted`, avec « Relancer un tour ».
- Les CLI d'abonnement tourneront aussi **dans le serveur** (D-036) : un redémarrage interrompt
  leurs runs comme les autres.

## 6. Secrets : des références au coffre

- Les secrets sont chiffrés (AES-256-GCM, `node:crypto`) dans la table `vault_secret`, avec une
  clé maîtresse dans `data/vault.key` (créée au premier démarrage) ou `CHAGENT_VAULT_KEY`.
- Partout ailleurs (config, en-tête d'agent, base) on ne stocke que `{{vault:nom}}`. La valeur
  n'est résolue qu'au moment de l'appel réseau, et **ne passe jamais** par le contexte d'un modèle.
- Le logger (pino) masque les champs sensibles et toute valeur du coffre chargée en mémoire.

## 7. Machines et computers (à partir de la tranche 2)

- Les computers et Docker sont des **processus séparés**. **Seul le `spawner` parle à Docker.**
- **Toute machine se connecte au serveur en sortant** (WebSocket), y compris la machine locale :
  le local n'est pas un cas particulier, et une machine distante s'enrôle sans ouvrir de port.
- **Le computer est un outil, pas l'agent** (D-036) : la boucle de l'agent, les appels au
  fournisseur et les identifiants (clés et connexions des CLI) restent dans le serveur ; l'agent
  n'y a jamais accès. Les outils intégrés des CLI (shell, fichiers) sont coupés et remplacés par
  les nôtres, qui agissent dans le computer.

## 8. Thème

Les tokens vivent dans `apps/web/src/theme/tokens.css` (variables CSS) et alimentent Tailwind
(`@theme`) et shadcn/ui. Aucun composant n'utilise de couleur, rayon ou ombre en dur.

**Direction** : papier chaud et encre, accent **roux** (le chat), touches pixel. Le dithering
(trame de Bayer 4×4) sert de matière : fonds vides, bandeaux, barres de progression, avatars.
Pas d'ombre sous les boutons ni les cartes, **un seul rayon** (3 px) partout : un aspect imprimé, net, pas « SaaS ».

| Token | Clair | Sombre | Usage |
|---|---|---|---|
| `--bg` | `#F3EFE6` | `#12110F` | fond de page |
| `--surface` | `#FBF9F4` | `#1B1A17` | panneaux, cartes |
| `--sunken` | `#E9E4D8` | `#0C0B0A` | rails, champs |
| `--ink` | `#1C1A16` | `#EEE8DC` | texte |
| `--muted` | `#615B50` | `#A39C8E` | texte secondaire (contraste AA) |
| `--line` | `#D9D2C3` | `#2E2B26` | bordures |
| `--accent` | `#C4501A` | `#FF7A33` | roux : actions, agents, focus |
| `--accent-ink` | `#FFFFFF` | `#1C0E05` | texte sur accent |
| `--human` | `#2F6E73` | `#6CC3C8` | sarcelle : marque des humains |
| `--ok` / `--warn` / `--danger` | `#2E7D4A` / `#A86200` / `#B3261E` | `#6ACB8C` / `#F0B04A` / `#FF7B6E` | états |

| Token | Valeur |
|---|---|
| Polices | `IBM Plex Sans` (variable) pour presque tout (texte, noms, titres, méta), choisie par Teo. `Departure Mono` (pixel) **avec parcimonie** : logo, badges (`AGENT`), indicateur d'étape, chiffres de run, code. Les deux en licence OFL, embarquées, sans CDN |
| Tailles | 12 / 14 / 16 (base) / 18 / 22 / 28 px |
| Espacements | pas de 4 px : 4, 8, 12, 16, 24, 32, 48 |
| Rayons | `--r-sm` 3 px pour toutes les boîtes et commandes, `--r-full` (avatars, pastilles) |
| Ombres | aucune sur les boutons et les cartes ; `--shadow-soft` pour les menus et fenêtres flottantes |
| Trames | `--dither-12`, `--dither-25`, `--dither-50` : SVG 4×4 en `data:` URL, teinte `currentColor`, `image-rendering: pixelated` |
| Tactile | cibles de 44 px minimum ; zones sûres iOS (`env(safe-area-inset-*)`) |
| Mouvement | 120 ms / 200 ms, `prefers-reduced-motion` respecté |

**Têtes de chat** : icônes et avatars par défaut en pixel art, **aplats sans contour sur une grille
16×16** (accessoires en demi-pixels), silhouette **fine et anguleuse** (grandes oreilles pointues,
joues en pointe, menton qui s’affine), lisibles en petit : plus de détails les rend moins beaux.
Apparence choisie au studio (couleur, pelage, motif, yeux, expression, accessoires), sinon
déterministe à partir du handle. **Animées** : clignement des yeux et frémissement d'oreille au
repos (décalés pour ne jamais être synchrones), regard qui bouge quand l'agent écrit. Animations CSS
sur des groupes SVG, coupées par `prefers-reduced-motion`. Les agents ont une teinte **libre**, même
irréelle ; l'identité « agent » est portée par le badge `AGENT`, pas par la couleur. Un humain peut
remplacer sa tête de chat par une **photo**.

**Icône** : un chat noir aux yeux `^^` qui dépasse du bas, sur un fondu tramé roux. Les fichiers
sont dans `apps/web/public/` : `favicon.svg` suit le thème du système (sombre par défaut), les PNG
(favicon, écran d’accueil) sont en sombre. Sur un pelage noir, les avatars ont des yeux colorés.

**Thème** : suit le système par défaut (`prefers-color-scheme`), avec un choix explicite
clair / sombre / système dans les paramètres. Les deux thèmes sont livrés dès la tranche 1.
