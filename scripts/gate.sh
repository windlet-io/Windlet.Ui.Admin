#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.."
what="${1:-all}"
case "$what" in
  check|test|build|image|all) ;;
  *) echo "scripts/gate.sh: unknown step '$what'; one of check, test, build, image, all"; echo "GATE RED"; exit 1 ;;
esac

if [ ! -f frontend/package.json ]; then
  echo "=== frontend"
  echo "FAILED: frontend/package.json does not exist; there is no frontend to check, test or build"
  echo "GATE RED"
  exit 1
fi
cd frontend

failed=0
step() {
  local name="$1"; shift
  echo "=== $name"
  "$@"
  local rc=$?
  if [ "$rc" -ne 0 ]; then echo "FAILED: $name"; failed=1; fi
}
wants() { [[ "$what" == all || "$what" == "$1" ]]; }
node_major() {
  local major
  major=$(node -p 'process.versions.node.split(".")[0]') || return 1
  [ "$major" -ge 24 ] || { echo "node $(node --version) is older than 24"; return 1; }
}

if wants check || wants test || wants build; then
  step "node 24 or newer" node_major
  step "install" npm ci
fi
if wants check; then
  step "sync" npx --no-install svelte-kit sync
  step "check" npx --no-install svelte-check --tsconfig ./tsconfig.json --fail-on-warnings
fi
if wants test; then step "test" npx --no-install vitest run; fi
if wants build; then step "build" npx --no-install vite build; fi
if wants image; then step "image" docker build -t windlet-ui-admin:gate .; fi

if [ "$failed" -ne 0 ]; then echo "GATE RED"; exit 1; else echo "GATE GREEN"; fi
