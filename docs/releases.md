# Versions et notes de version

## Numérotation

[SemVer](https://semver.org/lang/fr/) : `vMAJEUR.MINEUR.CORRECTIF`.
- **MAJEUR** : rupture (migration manuelle, format de données incompatible).
- **MINEUR** : nouvelles fonctionnalités (en général une tranche ou un groupe de PR `feat`).
- **CORRECTIF** : corrections et ajustements seulement.

## Ce qui entre dans les notes

Les notes sont **générées depuis les commits de `main`** par `scripts/release-notes.ts`
(aucune dépendance). Elles sont donc aussi bonnes que les titres de PR, d'où la règle du titre
(`AGENTS.md`, section Git).

| Section | Types de commit |
|---|---|
| Changements incompatibles | tout commit avec `!` |
| Nouveautés | `feat` |
| Modifications | `refactor`, `perf` |
| Corrections | `fix` |
| Ajustements | `style` |

`docs`, `test`, `chore`, `build` et `ci` n'apparaissent pas : ils ne changent rien pour
l'utilisateur. Une entrée porte sa portée en gras (`**web** : …`).

## Publier une version

1. Depuis `main` à jour et verte : `node scripts/release-notes.ts` (depuis le dernier tag) et
   relire le résultat. Un titre de PR mal formulé se corrige en éditant les notes de la release
   après coup, pas en réécrivant l'historique.
2. Choisir le numéro selon les règles ci-dessus ; **Teo valide la version**.
3. `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`.
4. `release.yml` construit les archives et l'app Mac, puis crée la release GitHub avec les
   notes générées ; `docker.yml` publie les images du même tag.
5. Vérifier la release sur GitHub (notes, fichiers joints), puis le dire à Teo.

Pas de `CHANGELOG.md` à la main : la liste des releases GitHub fait foi.
