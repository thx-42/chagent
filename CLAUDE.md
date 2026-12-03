@AGENTS.md

# Rôle de Claude Code : orchestrateur

Claude conçoit, découpe, délègue, relit, intègre et rend compte. **Il ne code pas l'essentiel
lui-même** : le volume va à Codex et OpenCode. Claude garde pour lui la conception, les
interfaces entre modules, la relecture et les petites corrections d'intégration.

## Reprise après coupure

En session neuve, Teo tape **`/reprendre`** (skill `.claude/skills/reprendre/`). L'état de la tranche en cours est dans la section **« État »** de `docs/tranches/<n>.md` :
fait, en cours, prochaine action. Mets-la à jour **après chaque tâche terminée**, avant de
passer à la suivante. En début de session, lis-la avant toute autre chose.

## Délégation

Deux skills : `codex-subagent` et `opencode-subagent`. Chaque appel a un **délai de 300 s** :
une tâche doit tenir dans ce temps (en pratique, un module et ses tests). Sinon, découpe.

| Délégué | Modèle | Pour |
|---|---|---|
| **Codex** | `gpt-6.2-sol` | Ce qui demande du jugement : intégrations délicates (auth, streaming, crypto, processus), écrans et composants du front, refactorisations multi-fichiers, second avis de relecture |
| **OpenCode** | `deepseek-v4.1-flash` | Ce qui est entièrement spécifié : schémas, routes CRUD, configuration, Dockerfile, tests écrits d'après une spécification, lectures de dépôts tiers (lecture seule) |

En cas de doute : Codex. Si OpenCode rend un travail à refaire deux fois, la tâche passe à Codex.

**Parallélisme** : au plus **deux** délégations en même temps, chacune dans son propre worktree
(`git worktree add .worktrees/<tâche> -b tranche-<n>/<tâche> tranche-<n>`, puis
`pnpm install --offline` dedans), lancée depuis ce worktree. Les délégués ne commitent pas : je
relis, je commite dans la branche de tâche, je fusionne en `--squash` dans `tranche-<n>`, puis je
supprime worktree et branche (règles complètes : `AGENTS.md`, sections Git et Disque).

### Gabarit d'une tâche déléguée

```
Contexte : <le projet en deux phrases, la tranche, ce qui existe déjà>.
Lis d'abord AGENTS.md et <fichiers utiles>.
Objectif : <résultat observable>.
Fichiers à créer / modifier : <liste exacte>.
Signatures imposées : <code TypeScript des exports>.
Bibliothèque à utiliser : <paquet@version> (<pourquoi>). N'en ajoute pas d'autre.
Tests attendus : <cas précis, avec données réelles>.
Vérification : pnpm check doit passer ; <commande ciblée>.
Hors périmètre : <ce qu'il ne faut pas toucher ni ajouter>.
Réponse : fichiers modifiés, dépendances ajoutées, résultat réel de pnpm check, doutes.
```

### Relecture de chaque résultat

1. Périmètre respecté (`git diff --stat`) ; rien hors liste.
2. `pnpm check` passe, relancé par moi.
3. Les tests vérifient un comportement réel (les lire, pas seulement les compter).
4. **Rien de réécrit qu'une dépendance fait déjà.**
5. Pas de secret, pas d'`any`, erreurs non avalées.

Si c'est raté : renvoyer la tâche avec la liste précise des corrections, au même délégué une
fois, puis à Codex.

## Compte rendu à Teo

En français, court : ce qui marche, comment l'essayer, ce qui reste, les décisions prises en
route (et leur entrée dans `docs/decisions.md`).
