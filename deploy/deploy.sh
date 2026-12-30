#!/usr/bin/env bash
# Nasazení hry Betelná řež na Linux server.
# Použití:  bash deploy/deploy.sh root@<host-nebo-domena>
# Předpoklad: lokálně proběhl `npm run build:all` (vznikne dist/ + dist-server/server.cjs).
#
# Nová verze se nahraje vedle běžící, vyzkouší se na jiném portu a teprve pak se přepne.
# Když po přepnutí neodpoví, vrátí se předchozí. Vlastní přepnutí dělá deploy/activate.sh na serveru.
set -euo pipefail

HOST="${1:?Použití: deploy/deploy.sh root@<host>}"
REMOTE_DIR="${REMOTE_DIR:-/opt/aoe}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/aoe_deploy}"
RELEASE="$(date -u +%Y%m%d-%H%M%S)"
DIR="$REMOTE_DIR/releases/$RELEASE"

remote() { ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$HOST" "$@"; }

[ -f dist/index.html ] || { echo "Chybí dist/, spusť: npm run build:all"; exit 1; }
[ -f dist-server/server.cjs ] || { echo "Chybí dist-server/server.cjs, spusť: npm run build:all"; exit 1; }

echo "==> Nahrávám verzi $RELEASE vedle běžící"
tar czf - dist dist-server -C deploy aoe.service activate.sh | remote "mkdir -p '$DIR' && tar xzf - -C '$DIR'"

echo "==> Zkouším a přepínám"
remote "bash '$DIR/activate.sh' '$REMOTE_DIR' '$RELEASE'"

echo "==> Hotovo, běží verze $RELEASE."
