#!/usr/bin/env bash

PRODUCT_IMAGE_NAME=rogo-product
PRODUCT_REQUIRED_KEYS="ROGO_PROJECT PRODUCT_HOST PRODUCT_CUSTOMER CORE_API_URL SITE_CREDENTIALS PRODUCT_TS_AUTHKEY CLOUDFLARE_TUNNEL_TOKEN"

product_key() {
  local v=""
  [ -f "${ENV_FILE:-}" ] && v="$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n1)"
  printf '%s' "${v:-${2:-}}"
}

product_tag() { printf '%s' "${DEPLOY_SHA:0:12}"; }

product_compose() {
  RELEASE_TAG="$(product_tag)" docker compose \
    --env-file "$ENV_FILE" \
    --project-directory "$BUILD_DIR" \
    -f "$BUILD_DIR/docker-compose.prod.yml" "$@"
}

product_container() { product_compose ps -q product 2>/dev/null | head -n1; }

product_edge_code() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 15 "https://$(product_key PRODUCT_HOST)/" || true
}

preflight() {
  local key missing="" mode
  mode="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || stat -f '%Lp' "$ENV_FILE")"
  [ "$mode" = 600 ] || refuse "$ENV_FILE is mode $mode — the environment's secrets need mode 600"
  for key in $PRODUCT_REQUIRED_KEYS; do
    [ -n "$(product_key "$key")" ] || missing="$missing $key"
  done
  [ -z "$missing" ] || refuse "$ENV_FILE sets no$missing"
  [ "$(product_key ROGO_PROJECT)" = "rogo-product-$DEPLOY_ENV" ] \
    || refuse "ROGO_PROJECT is $(product_key ROGO_PROJECT), expected rogo-product-$DEPLOY_ENV"
  [ -d "$(product_key SITE_CREDENTIALS)" ] || refuse "SITE_CREDENTIALS $(product_key SITE_CREDENTIALS) is not a folder"
  docker info >/dev/null 2>&1 || refuse "docker does not answer on this box"
  say "product=$(product_key PRODUCT_CUSTOMER) host=$(product_key PRODUCT_HOST) image=$PRODUCT_IMAGE_NAME:$(product_tag)"
}

build() {
  local image
  image="$PRODUCT_IMAGE_NAME:$(product_tag)"
  if [ -n "${PRODUCT_IMAGE_REF:-}" ]; then
    say "image from the admin: $PRODUCT_IMAGE_REF"
    docker image inspect "$PRODUCT_IMAGE_REF" >/dev/null 2>&1 || docker pull "$PRODUCT_IMAGE_REF"
    docker tag "$PRODUCT_IMAGE_REF" "$image"
    return 0
  fi
  if [ "${REBUILD:-0}" != 1 ] && docker image inspect "$image" >/dev/null 2>&1; then
    say "$image already on this box"
    return 0
  fi
  product_compose build product
}

migrate() {
  say "Product keeps no database"
}

up() {
  product_compose up -d --no-build --wait --wait-timeout 180
}

verify() {
  local id health code
  id="$(product_container)"
  [ -n "$id" ] || { say "verify: no product container"; return 1; }
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")"
  say "verify: product $health"
  [ "$health" = healthy ] || return 1
  if ! docker exec "$id" node -e '
    const u = new URL(process.env.CORE_API_URL);
    const s = require("net").connect(Number(u.port || 443), u.hostname, () => { s.end(); process.exit(0); });
    s.setTimeout(10000, () => process.exit(1));
    s.on("error", () => process.exit(1));'; then
    say "verify: Core $(product_key CORE_API_URL) not reachable from the product container"
    return 1
  fi
  say "verify: Core reachable"
  code="$(product_edge_code)"
  say "verify: https://$(product_key PRODUCT_HOST)/ answered $code"
  [ "$code" = 302 ] || [ "$code" = 403 ] || return 1
}

prune() {
  local keep_current keep_previous ref
  keep_current="$(product_tag)"
  keep_previous="${DEPLOY_PREVIOUS_SHA:0:12}"
  docker image ls "$PRODUCT_IMAGE_NAME" --format '{{.Tag}}' | while read -r ref; do
    [ -n "$ref" ] || continue
    [ "$ref" = "$keep_current" ] && continue
    [ "$ref" = "$keep_previous" ] && continue
    docker image rm "$PRODUCT_IMAGE_NAME:$ref" >/dev/null 2>&1 && say "prune: removed $PRODUCT_IMAGE_NAME:$ref" || true
  done
}

status() {
  product_compose ps --format 'table {{.Service}}\t{{.Status}}'
}

logs() {
  product_compose logs --tail "${LOG_LINES:-100}" "$@"
}

smoke() {
  local local_code code port
  port="$(product_key PORT 19640)"
  local_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port/" || true)"
  code="$(product_edge_code)"
  say "smoke: loopback :$port answered $local_code (403 without an Access assertion)"
  say "smoke: https://$(product_key PRODUCT_HOST)/ answered $code (302 to Access)"
  [ "$local_code" = 403 ] && [ "$code" = 302 ]
}
