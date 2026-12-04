# Tranche 1 bis · Naissance et apparence

**Proposition, à valider par Teo avant tout code.** Maquette : `docs/maquettes/tranche-1bis.html`.
Demandée par Teo le 2026-12-04, à faire après la fusion de la tranche 1 et avant le computer.

## But

Le premier agent (et les suivants) naît en discutant avec lui, et chacun habille son chat et ceux
de ses agents.

## Parcours à tester

1. Après le fournisseur et le modèle, un chat s'ouvre avec un agent sans nom.
2. Il pose ses questions et **propose dans la conversation les choses à cocher** (missions, ton,
   façon de parler, apparence) ; on peut toujours répondre avec ses mots.
3. Sur ordinateur, la conversation occupe la largeur et l'agent prend forme à côté (apparence et
   réponses) ; sur téléphone, il se résume en haut.
4. Il demande son nom, puis affiche une carte : pseudo, `@handle` (disponibilité), modifiables.
   **« Appliquer »** enregistre ; sans ce clic, rien ne change.
5. Plus tard, dans un fil, on peut lui demander de changer de nom, de handle, de ton ou
   d'apparence : même carte, même clic.
6. Studio : couleur et teinte, couleur des yeux, motif, expression, accessoires (tête : chapeau, haut-de-forme,
   couronne, bandeau, fleur ; yeux : lunettes, soleil, monocle ; cou : nœud, collier), couleur
   des accessoires, « Au hasard ». Pour ses agents et pour soi (la photo reste possible).

Le formulaire en six questions de la tranche 1 est remplacé par ce chat.

## Dessin du chat

Retours de Teo : la grille 12×12 est trop grossière, la 48×48 trop détaillée. Dessin
(`docs/maquettes/chat-hd.js`) : formes décrites géométriquement puis tramées, **accessoires sur une
grille deux fois plus fine que le chat**, yeux avec iris, pupille et reflet, sans moustaches ni
ombres. Deux finesses à choisir dans la maquette : A (24×24) ou B (32×32). La charpente (§ 8) sera mise à jour
à la validation. Les animations actuelles (clignement, oreille, regard) sont à conserver à
l'implémentation ; la maquette ne les montre pas. Sous 32 px, les détails des expressions et des
accessoires se lisent mal.

## Décisions de Teo

- L'agent **propose**, l'humain confirme (D-029). La zone de pouvoir ne change pas.

## Ce que cela demande

- Un premier outil d'agent, limité à deux actions : proposer des choix à cocher, proposer son
  profil. Il passe par `authorize()` (première version : ces deux actions seulement), ce qui avance
  une petite partie de la tranche 2.
- Le renommage d'un handle (fichier, table `handle`, mentions affichées), aujourd'hui impossible :
  la charpente (§ 2, « le handle est stable ») sera mise à jour.
- Un modèle capable d'appeler des outils ; sinon un message clair le dit à l'étape du modèle.
- L'apparence étendue (ton, expression, accessoires) dans le fichier d'agent et sur le compte
  humain.

## Hors périmètre

Accessoires dessinés par l'utilisateur, animations propres aux accessoires, boutique, modèles
gratuits d'OpenCode (tranche 3).

## État

- **Fait** : maquette et proposition.
- **Attente de Teo** : retours et validation de la maquette ; validation et fusion de la tranche 1.
- **Prochaine action** : après les deux accords, détailler les tâches et créer la branche.
