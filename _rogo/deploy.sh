#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
settings="${1:-../../_prod/.env}"
action="${2:-deploy}"
test -f "$settings"
mode=$(stat -c %a "$settings" 2>/dev/null || stat -f %Lp "$settings")
if [[ "$mode" != 600 ]]; then
  echo 'Use mode 600 for the environment file.' >&2
  exit 1
fi
record="$(dirname "$settings")/release-tags"
current=$(sed -n 's/^current=//p' "$record" 2>/dev/null || true)
previous=$(sed -n 's/^previous=//p' "$record" 2>/dev/null || true)
compose=(docker compose --env-file "$settings" -f docker-compose.prod.yml)
case "$action" in
  deploy)
    tag=$(sed -n 's/^RELEASE_TAG=//p' "$settings" | tail -n1)
    test -n "$tag"
    "${compose[@]}" up -d --build --wait
    if [[ "$tag" != "$current" ]]; then
      printf 'current=%s\nprevious=%s\n' "$tag" "$current" > "$record"
    fi
    ;;
  rollback)
    if [[ -z "$previous" ]]; then
      echo 'No previous release tag recorded.' >&2
      exit 1
    fi
    RELEASE_TAG="$previous" "${compose[@]}" up -d --no-build --wait
    printf 'current=%s\nprevious=%s\n' "$previous" "$current" > "$record"
    ;;
  *)
    echo "usage: $0 <settings> [deploy|rollback]" >&2
    exit 2
    ;;
esac
