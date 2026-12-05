# Tranche 4 ter · Skills écrites par les agents

## But

Un agent qui a réussi une tâche en fait une skill du workspace, avec ses scripts mis au propre ;
les autres agents la chargent et l’exécutent. Demandée par Teo le 2026-12-05, menée à côté de la
tranche 5. Choix techniques : D-083.

## Parcours à tester

1. Donner un computer à deux agents. Au premier : « écris un script qui résume la place disque,
   puis fais-en une skill ». La ligne « Publie la skill … » apparaît dans le fil.
2. Paramètres › Skills : la skill, son Markdown qui décrit chaque fichier, et sous « Fichiers »
   le contenu de chacun.
3. Au second agent : « $<nom> » : il charge la skill et lance le script dans son ordinateur.
4. Avec un agent réglé sur « demander » : la publication attend ton accord.

## État

Branche `tranche-4ter`, créée depuis `main` (worktree `.worktrees/skills`).

- [x] `publish_skill`, fichiers annexes, copie à l’usage, affichage des fichiers, tests.

**Prochaine action** : essai de Teo, puis accord pour fusionner dans `main`.
