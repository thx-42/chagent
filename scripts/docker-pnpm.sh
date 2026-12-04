#!/bin/sh
# Stands in for pnpm in the image, which only needs its admin commands: shipping
# the real one would add more than 50 MB.
case "$1" in
  admin:recovery-link) exec node /app/apps/server/src/admin/recovery-link.ts ;;
  *)
    echo "Seule la commande « pnpm admin:recovery-link » existe dans l'image." >&2
    exit 1
    ;;
esac
