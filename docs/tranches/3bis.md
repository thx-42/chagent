# Tranche 3 bis · Les autres fournisseurs

Demandée par Teo le 2026-12-04 : « reprendre le fonctionnement d'OpenBot sur les autres aussi ».
Choisis : Gemini, OpenCode, Kimi, Copilot ; Grok et Muse ; Cursor, Cline, Devin, Mistral, Hermes
et un agent ACP personnalisé ; des clés API en plus.

## Ce que la vérification a montré (code d'OpenBot du 2026-12-04, `nightly-labs/openbot`)

- La plupart parlent **ACP** (`gemini` par le CLI Antigravity, `opencode acp`, `kimi acp`,
  `copilot --acp`, `cursor-agent acp`, `cline --acp`, `devin acp`, `vibe-acp`, `hermes acp`).
  Grok a son propre client au-dessus d'`agent stdio` ; Muse passe par `@muse-code/sdk`.
- **OpenBot ne coupe pas les outils des CLI** : ils agissent sur la machine, et « Workspace only »
  les enferme par un bac à sable du système. Chez nous, ils agiraient **dans le conteneur du
  serveur**, à côté du coffre et des connexions (D-036).
- Couper les outils dépend de chaque CLI ; ACP n'a rien de standard pour cela. Grok `agent stdio`
  ignore `--disallowed-tools` ; Muse garde des serveurs MCP hérités malgré ses options.
  Les autres **ne sont pas encore vérifiés**.
- Plusieurs CLI ne peuvent pas être redistribués (Antigravity, Cursor, Copilot sauf inchangé) :
  OpenBot les télécharge à la demande, avec empreinte. Ils n'iraient pas dans l'image.

## Décision : dans le serveur, outils coupés (D-066)

### OpenCode : coupure prouvée (2026-12-04, binaire 2.4.3, `opencode acp`)

Méthode, à rejouer pour chaque CLI : dossiers `HOME` et `XDG_*` temporaires, faux modèle
compatible OpenAI sur la boucle locale qui note les outils reçus, faux serveur MCP `chagent`.
Aucun compte ni crédit.

| Règles de permission | Outils reçus par le modèle |
|---|---|
| aucune | `edit`, `glob`, `grep`, `question`, `read`, `shell`, `skill`, `subagent`, `webfetch`, `websearch`, `write`, `execute` |
| `*` refusé | aucun (nos outils MCP disparaissent aussi) |
| `*` refusé, `chagent_*` autorisé | `chagent_bash` seul |

Pour le moteur : `mcpCapabilities.http` et `loadSession`/`resume` sont annoncés ; la
configuration et le dossier de travail doivent être à nous (une config de projet peut ajouter des
règles) ; tuer le groupe de processus (`opencode acp` lance `opencode serve --stdio`). Les règles
ont été données sous les deux clés `permission` et `permissions` : à réduire à celle qui agit, et
à couvrir par un test sur le vrai binaire.

## Parcours à tester (clés API)

⚙ › Fournisseurs › « + Ajouter » › Clé API : OpenAI, Anthropic, OpenRouter ou Inception, coller la
clé ; puis choisir ce fournisseur et un modèle sur la fiche d'un agent.

Limite : la liste d'OpenAI contient aussi des modèles qui ne discutent pas (images, embeddings).

## État

Branche `tranche-3bis`, créée depuis `tranche-3`. La tranche 3 est fusionnée dans `main`, et
`main` dans `tranche-3bis` (2026-12-04) : décisions de la 3 bis renumérotées D-065 et D-066 après
D-064 (traduction), noms des nouveaux fournisseurs mis dans les catalogues.

- [x] Choix des fournisseurs par Teo ; lecture d'OpenBot.
- [x] Clés API : OpenAI, Anthropic, OpenRouter, Inception (D-065). `pnpm check` passe ; pas essayé
  avec de vraies clés, `pnpm test:browser` pas relancé.

- [x] Teo : « fait le mieux » → option 1 (D-066).
- [x] Coupure des outils prouvée pour OpenCode.

- [x] Teo n'a aucun des abonnements visés : tranche close sur les clés API (D-067), moteur ACP
  remis à plus tard. `pnpm check` et `pnpm test:browser` (27/27) passent.

**Prochaine action** : **attente de Teo** : essai des clés API (parcours ci-dessus), puis
validation et accord pour fusionner dans `main`.
