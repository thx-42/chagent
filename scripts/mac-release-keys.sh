#!/bin/sh
# Creates, once, what the release needs to sign the Mac app (D-194, D-199), and
# stores it in the repository's GitHub secrets:
#   MAC_CERT_P12, MAC_CERT_PASSWORD  the self-signed "chagent" code-signing certificate
#   UPDATE_SIGNING_KEY               the ed25519 key that signs updates
# A copy stays in ~/chagent-release-keys: keep it in your password manager. Lose
# the update key and installed apps will refuse every later update.
# Usage: sh scripts/mac-release-keys.sh [owner/repo]
set -eu
repo="${1:-thx-42/chagent}"
out="$HOME/chagent-release-keys"
if [ -e "$out" ]; then
  echo "$out already exists: the keys were made once already. Remove it only if you mean to start over." >&2
  exit 1
fi
command -v gh >/dev/null || { echo "Install the GitHub CLI (gh) and run gh auth login first." >&2; exit 1; }
mkdir -m 700 "$out"
cd "$out"
openssl req -x509 -newkey rsa:3072 -keyout cert-key.pem -out cert.pem -days 3650 -nodes \
  -subj "/CN=chagent" -addext "keyUsage=critical,digitalSignature" \
  -addext "extendedKeyUsage=critical,codeSigning" -addext "basicConstraints=critical,CA:false" 2>/dev/null
password="$(openssl rand -hex 24)"
printf '%s' "$password" > cert-password.txt
# The legacy algorithms are the ones macOS' keychain imports.
openssl pkcs12 -export -inkey cert-key.pem -in cert.pem -name chagent -out chagent.p12 \
  -passout "pass:$password" -certpbe PBE-SHA1-3DES -keypbe PBE-SHA1-3DES -macalg sha1
node -e 'const { generateKeyPairSync } = require("node:crypto"); process.stdout.write(generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }))' > update-key.pem
chmod 600 ./*
base64 < chagent.p12 | gh secret set MAC_CERT_P12 --repo "$repo"
gh secret set MAC_CERT_PASSWORD --repo "$repo" < cert-password.txt
gh secret set UPDATE_SIGNING_KEY --repo "$repo" < update-key.pem
echo "Done: three secrets set on $repo. Keep a copy of $out in your password manager."
