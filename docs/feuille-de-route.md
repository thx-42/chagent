# Feuille de route

Une ligne par tranche. Seule la tranche en cours est détaillée (`tranches/<n>.md`).
États : ⬜ à venir · 🟨 en cours (« à valider » : terminée, en attente de Teo) · ✅ validée par Teo.

| # | Tranche | État |
|---|---|---|
| 0 | **Cadrage** : recherche, normes, charpente, maquette de la tranche 1 | ✅ |
| 1 | **Parler à un agent** : `docker compose up`, compte par passkey, un workspace, un agent `.md` né dans un chat et habillé au studio, un salon, chat en streaming avec une clé API (OpenCode Go ou DeepSeek), plusieurs fils | ✅ |
| 2 | **Un computer** : spawner, conteneur avec bash et fichiers, écran en direct (noVNC), prise de main ; outils de l'agent, `authorize()` avec cartes d'approbation, `ask_user` | ✅ |
| 3 | **Mes abonnements** : Claude (Claude Agent SDK) et Codex (`codex app-server`) lancés par le serveur, outils intégrés coupés, nos outils agissant dans le computer (D-036, D-037), connexion par leur propre login, quotas (D-040, D-041) ; interfaces générées (A2UI, HTML isolé), fichiers, skills, commandes `/` et mentions `@ # $` (D-047 à D-050) ; comptes par mot de passe et TOTP, interface traduite | ✅ |
| 3 bis | **Autres fournisseurs** : OpenAI, Anthropic, OpenRouter et Inception par clé API ; moteur ACP remis à plus tard faute d'abonnement à brancher (D-067) | ✅ |
| 4 | **MCP et navigateur** : client MCP (stdio, HTTP, OAuth), Playwright MCP dans le computer ; outils de code, sous-agents, onglets et ⌘K | ✅ |
| 5 | **Proactivité** : déclencheurs, heartbeat, mails IMAP en quarantaine, **scénario TDAC de bout en bout** | 🟨 à valider |
| 6 | **Mémoire et bibliothèque** : souvenirs typés, globaux ou par agent, second cerveau façon Obsidian | 🟨 à valider |
| 7 | **Coffre-fort** : identifiants des sites, garde des connexions | 🟨 à valider |
| 8 | **Ordinateurs partagés, skills et restes** : file d'attente des ordinateurs, Bibliothèque › Skills, passation à l'humain, Google Agenda par OAuth | 🟨 à valider |
| 9 | **Retours d'essai** : navigation à la Discord, agents personnels, calendrier, onglets, organigramme, statuts, bibliothèque, ordinateur | 🟨 à valider |
| 11 | **Organigramme à groupes** : groupes à la Discord (nom, couleur, chef), échanges par la hiérarchie, `@groupe`, aussi dans « Mon espace » | 🟦 maquette |
| 10 | **Artefacts et designs** : applications web et designs créés par les agents, versionnés, ouverts à côté du chat, publiables par lien (comme les artefacts de Claude et Claude Design) | 🟨 à valider |
| 11+ | Dans l'ordre choisi par Teo : plusieurs humains et @mentions · goals, tâches · skills, auto-amélioration · voix · app Mac, mini-apps iPhone | ⬜ |

La maquette `docs/maquettes/vision.html` (publiée : https://claude.ai/artifact/6nrGRb1T6eA6Mou2AYNhJm) esquisse les écrans des tranches suivantes (tâches,
agenda, bibliothèque, workflows, organigramme, paramètres, computer) pour fixer la navigation ;
chaque écran sera retravaillé quand sa tranche arrivera. Toutes les maquettes sont décrites dans
`docs/maquettes/README.md`.

**Changement par rapport au prompt de départ** : le computer passe avant les abonnements
(décision D-010). Claude Code et Codex sont des agents qui agissent sur un shell et des fichiers :
leurs commandes doivent s'exécuter dans un computer isolé ; leur boucle et leurs identifiants restent
dans le serveur (D-036). Les permissions et `ask_user`
arrivent avec le computer, car c'est là que l'agent reçoit ses premiers outils.
