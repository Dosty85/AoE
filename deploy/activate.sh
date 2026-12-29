#!/usr/bin/env bash
# Běží na serveru, spouští ho deploy.sh. Vyzkouší nahranou verzi, přepne na ni a ověří odpověď.
# Použití: activate.sh <složka hry> <verze>
set -euo pipefail

ROOT="$1"
RELEASE="$2"
UNIT_DIR="${UNIT_DIR:-/etc/systemd/system}"
TRIAL_PORT="${TRIAL_PORT:-18080}"
KEEP=3 # kolik posledních verzí nechat na disku
NEW="$ROOT/releases/$RELEASE"
PORT="$(sed -n 's/^Environment=PORT=//p' "$NEW/aoe.service")"

command -v node >/dev/null || { echo "!! Chybí Node.js, nainstaluj verzi 18 nebo novější."; exit 1; }
echo "Node: $(node -v)"
id aoe >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin aoe
chown -R aoe:aoe "$NEW"

# Přejmenování odkazu je jeden krok, mezi starou a novou verzí tak nevznikne díra.
point_to() {
  rm -f "$ROOT/current.new"
  ln -s "releases/$1" "$ROOT/current.new"
  node -e 'require("fs").renameSync(process.argv[1], process.argv[2])' "$ROOT/current.new" "$ROOT/current"
}

# Vypíše stránku z portu. Node.js tu být musí, curl na serveru být nemusí.
fetch() { # <port>
  node -e '
    const req = require("http").get({ host: "127.0.0.1", port: process.argv[1], path: "/", timeout: 3000 }, (res) => {
      if (res.statusCode !== 200) process.exit(1)
      res.pipe(process.stdout)
    })
    req.on("timeout", () => req.destroy(new Error("timeout")))
    req.on("error", () => process.exit(1))
  ' "$1"
}

# Do 15 s musí na portu odpovídat přesně index.html dané verze.
answers() { # <port> <verze>
  local got
  for _ in $(seq 30); do
    if got="$(fetch "$1")" && [ "$got" = "$(cat "$ROOT/releases/$2/dist/index.html")" ]; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}

run() { # <verze>: nastaví službu podle verze a restartuje ji
  cp "$ROOT/releases/$1/aoe.service" "$UNIT_DIR/aoe.service"
  point_to "$1"
  systemctl daemon-reload
  systemctl enable aoe
  systemctl restart aoe
}

# Dřív ležela hra přímo ve složce. Zkopírovat ji mezi verze, ať je kam se vrátit.
if [ ! -L "$ROOT/current" ] && [ -f "$ROOT/dist-server/server.cjs" ]; then
  mkdir -p "$ROOT/releases/puvodni"
  cp -R "$ROOT/dist" "$ROOT/dist-server" "$ROOT/releases/puvodni/"
  cp "$NEW/aoe.service" "$ROOT/releases/puvodni/"
  point_to puvodni
fi
OLD=""
[ -L "$ROOT/current" ] && OLD="$(basename "$(readlink "$ROOT/current")")"

echo "==> Zkouška nové verze na portu $TRIAL_PORT"
(cd "$NEW" && exec runuser -u aoe -- env PORT="$TRIAL_PORT" node dist-server/server.cjs) >"$NEW/zkouska.log" 2>&1 &
TRIAL=$!
trap 'kill $TRIAL 2>/dev/null || true' EXIT
if ! answers "$TRIAL_PORT" "$RELEASE"; then
  echo "!! Nová verze nejde spustit, hra dál běží na ${OLD:-ničem}. Výpis:"
  cat "$NEW/zkouska.log"
  kill $TRIAL 2>/dev/null || true
  rm -rf "$NEW"
  exit 1
fi
kill $TRIAL 2>/dev/null || true

echo "==> Přepínám z ${OLD:-ničeho} na $RELEASE"
if ! { run "$RELEASE" && answers "$PORT" "$RELEASE"; }; then
  echo "!! Nová verze po přepnutí neodpovídá."
  journalctl -u aoe -n 30 --no-pager || true
  if [ -z "$OLD" ]; then
    echo "!! Není se kam vrátit."
    exit 1
  fi
  run "$OLD" || true
  if answers "$PORT" "$OLD"; then echo "Vráceno na $OLD."; else echo "!! Ani $OLD neodpovídá, je potřeba ruční zásah."; fi
  rm -rf "$NEW"
  exit 1
fi

# úklid: nechat poslední verze a vždy tu, na kterou se dá vrátit
ls -1t "$ROOT/releases" | tail -n +$((KEEP + 1)) | while read -r old; do
  [ "$old" = "$OLD" ] || rm -rf "${ROOT:?}/releases/$old"
done
rm -rf "${ROOT:?}/dist" "${ROOT:?}/dist-server" # pozůstatek starého uspořádání
