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

## Question ouverte (à Teo) : où tournent ces CLI ?

1. **Dans le serveur, outils coupés** (comme Codex et Claude, recommandé) : seuls entrent les CLI
   dont la coupure est prouvée sur le vrai binaire. Certains resteront dehors.
2. **Dans l'ordinateur de l'agent, outils gardés** (le plus proche d'OpenBot) : tous marchent,
   mais l'agent peut lire la connexion de son fournisseur, et `authorize()` ne voit que les
   demandes de permission du CLI. Contredit D-036 et les règles 3 et 4 d'`AGENTS.md`.

## Parcours à tester (clés API)

⚙ › Fournisseurs › « + Ajouter » › Clé API : OpenAI, Anthropic, OpenRouter ou Inception, coller la
clé ; puis choisir ce fournisseur et un modèle sur la fiche d'un agent.

Limite : la liste d'OpenAI contient aussi des modèles qui ne discutent pas (images, embeddings).

## État

Branche `tranche-3bis`, créée depuis `tranche-3` (non fusionnée dans `main`). Une autre session
ajoute encore des choses à `tranche-3` (D-061 à D-063) : à fusionner ici une fois commitées.

- [x] Choix des fournisseurs par Teo ; lecture d'OpenBot.
- [x] Clés API : OpenAI, Anthropic, OpenRouter, Inception (D-064). `pnpm check` passe ; pas essayé
  avec de vraies clés, `pnpm test:browser` pas relancé.

**Prochaine action** : **attente de Teo** sur la question ci-dessus ; ensuite vérifier chaque CLI,
puis proposition et maquette des abonnements.
