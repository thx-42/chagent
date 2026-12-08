# Exposer chagent

chagent écoute en HTTP sur `127.0.0.1:8787` et ne fournit ni tunnel ni proxy : c'est à vous de
le rendre accessible de l'extérieur. Trois variables suffisent.

| Variable | Rôle |
|---|---|
| `CHAGENT_ORIGIN` | URL publique, sans chemin : identifiant des passkeys, contrôle d'origine, liens générés. Par défaut `http://localhost:8787`. |
| `CHAGENT_LISTEN` | Adresse d'écoute, `127.0.0.1:8787` par défaut. L'image Docker utilise `0.0.0.0:8787` pour être joignable depuis le proxy. |
| `CHAGENT_TRUST_PROXY` | `none` (défaut), `cloudflare` (lit `CF-Connecting-IP`) ou `x-forwarded-for:<n>` (nombre de proxys de confiance) : d'où vient l'IP réelle. |

Les passkeys exigent **HTTPS**, sauf sur `localhost`. Sans tunnel ni proxy, l'iPhone ne peut pas
se connecter. L'écran d'installation affiche une alerte si l'adresse publique est en HTTP.

## Cloudflare Tunnel (exemple)

```sh
cloudflared tunnel --url http://localhost:8787
```

Avec un tunnel nommé, dans `~/.cloudflared/config.yml` :

```yaml
tunnel: chagent
credentials-file: /home/moi/.cloudflared/chagent.json
ingress:
  - hostname: chagent.exemple.fr
    service: http://localhost:8787
  - service: http_status:404
```

Définissez alors `CHAGENT_ORIGIN=https://chagent.exemple.fr` et
`CHAGENT_TRUST_PROXY=cloudflare`. Pour une seconde barrière avant l'instance, activez
**Cloudflare Access** sur ce nom d'hôte.

## Caddy (exemple)

```caddyfile
chagent.exemple.fr {
    reverse_proxy 127.0.0.1:8787
}
```

Caddy obtient et renouvelle le certificat tout seul. Définissez
`CHAGENT_ORIGIN=https://chagent.exemple.fr` et `CHAGENT_TRUST_PROXY=x-forwarded-for:1`.

## Aperçu des projets (mode code)

Le navigateur d'un projet affiche la page servie par son serveur de développement sur une
**autre adresse** que chagent (`p-<étiquette>.<domaine>`), pour que le code du projet ne puisse
jamais agir avec votre session (D-170).

- **En local** (`CHAGENT_ORIGIN` sur `localhost` ou `127.0.0.1`) : rien à régler, le navigateur
  résout tout seul `*.localhost`.
- **Derrière un domaine** : déclarez un domaine joker qui mène à la même instance, avec son
  certificat, puis `CHAGENT_PREVIEW_DOMAIN=apercu.exemple.fr`. Avec Caddy (le certificat joker
  demande un fournisseur DNS, voir la documentation de Caddy) :

  ```caddyfile
  *.apercu.exemple.fr {
      tls { dns <votre-fournisseur> }
      reverse_proxy 127.0.0.1:8787
  }
  ```

  Avec Cloudflare Tunnel, ajoutez une règle `hostname: "*.apercu.exemple.fr"` vers le même
  service et un enregistrement DNS joker vers le tunnel.

Sans ce réglage, l'aperçu reste indisponible hors de la machine locale et l'interface le dit.
`CHAGENT_PREVIEW_PORT` ne sert qu'en développement, quand chagent est servi par Vite.

## Récupération et sauvegarde

Passkey perdue : `docker compose exec chagent pnpm admin:recovery-link` imprime un lien à usage
unique pour en enregistrer une nouvelle. Aucune autre voie de récupération n'existe.

Tout l'état (base SQLite et clés) vit dans le volume `chagent-data`. Pour le sauvegarder, arrêtez
le conteneur (`docker compose stop`), puis :

```sh
docker run --rm -v chagent_chagent-data:/data -v "$PWD":/backup \
  alpine tar czf /backup/chagent-data.tgz -C /data .
```

Adaptez le nom du volume (`docker volume ls`). Pour restaurer, décompressez dans un volume vide
avant de redémarrer : `docker compose up -d`.
