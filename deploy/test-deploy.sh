#!/usr/bin/env bash
# Zkouška nasazení nanečisto: skutečné skripty, ale "server" je dočasná složka a místo ssh, systemd
# a uživatelů jsou náhrady. Potřebuje hotový build (npm run build:all).
set -euo pipefail
cd "$(dirname "$0")/.."

T="$(mktemp -d)"
export FAKE="$T" UNIT_DIR="$T/units" TRIAL_PORT=18091 REMOTE_DIR="$T/aoe"
LIVE_PORT=18090
mkdir -p "$T/bin" "$UNIT_DIR" "$REMOTE_DIR"
trap 'kill "$(cat "$T/pid" 2>/dev/null)" 2>/dev/null || true; rm -rf "$T"' EXIT

stub() { cat >"$T/bin/$1"; chmod +x "$T/bin/$1"; }
stub ssh <<'S'
#!/usr/bin/env bash
while [ "$1" != "root@test" ]; do shift; done
shift
export PATH="$FAKE/server:$PATH"
exec bash -c "$*"
S
# server curl nemá, spolehnout se jde jen na Node.js
mkdir "$T/server"
printf '#!/bin/sh\nexit 127\n' >"$T/server/curl"
chmod +x "$T/server/curl"
stub systemctl <<'S'
#!/usr/bin/env bash
[ "$1" = restart ] || exit 0
kill "$(cat "$FAKE/pid" 2>/dev/null)" 2>/dev/null && sleep 0.3
port="$(sed -n 's/^Environment=PORT=//p' "$UNIT_DIR/aoe.service")"
cd "$REMOTE_DIR/current"
PORT="$port" nohup node dist-server/server.cjs >"$FAKE/live.log" 2>&1 </dev/null &
echo $! >"$FAKE/pid"
S
stub runuser <<'S'
#!/usr/bin/env bash
shift 3
exec "$@"
S
for name in chown useradd journalctl; do printf '#!/bin/sh\nexit 0\n' | stub "$name"; done
export PATH="$T/bin:$PATH"

# pracovní kopie, ať zkouška nesahá na build
mkdir "$T/src"
cp -R dist dist-server deploy "$T/src/"
cd "$T/src"
sed "s/PORT=80$/PORT=$LIVE_PORT/" deploy/aoe.service >u && mv u deploy/aoe.service

mark() { echo "<!-- $1 -->" >>dist/index.html; }
live() { curl -fsS "http://127.0.0.1:$LIVE_PORT/" | tail -n 1; }
expect() { [ "$2" = "$3" ] && echo "  ok  $1" || { echo "CHYBA $1: čekal jsem '$3', je '$2'"; exit 1; }; }
deploy() { bash deploy/deploy.sh root@test >"$T/out" 2>&1; }
must() { deploy || { cat "$T/out"; exit 1; }; sleep 1; } # verze se jmenuje podle sekund
must_fail() { if deploy; then cat "$T/out"; echo "CHYBA nasazení mělo selhat"; exit 1; fi; sleep 1; }

# server ve starém uspořádání: hra přímo ve složce
cp -R dist dist-server "$REMOTE_DIR/"
echo '<!-- stara -->' >>"$REMOTE_DIR/dist/index.html"

cp dist-server/server.cjs dobry.cjs
echo 'if (process.env.PORT === "'$LIVE_PORT'") process.exit(1)' | cat - dobry.cjs >padne-az-naostro.cjs

cp padne-az-naostro.cjs dist-server/server.cjs
mark a
must_fail
expect "první nasazení po selhání vrátí hru ze starého uspořádání" "$(live)" '<!-- stara -->'

cp dobry.cjs dist-server/server.cjs
mark b
must
expect "nová verze běží" "$(live)" '<!-- b -->'

echo 'throw new Error("rozbité")' >dist-server/server.cjs
mark c
PID="$(cat "$T/pid")"
must_fail
expect "verze, která nejde spustit, se k hráčům nedostane" "$(live)" '<!-- b -->'
expect "a běžící hra se ani nerestartuje" "$(cat "$T/pid")" "$PID"

cp padne-az-naostro.cjs dist-server/server.cjs
must_fail
expect "když spadne až po přepnutí, vrátí se předchozí" "$(live)" '<!-- b -->'

cp dobry.cjs dist-server/server.cjs
for v in d e f g; do mark $v; must; done
expect "poslední verze běží" "$(live)" '<!-- g -->'
expect "na disku zůstávají tři verze" "$(ls "$REMOTE_DIR/releases" | wc -l | tr -d ' ')" 3
expect "staré uspořádání je uklizené" "$(ls "$REMOTE_DIR" | tr '\n' ' ')" 'current releases '
echo PASS
