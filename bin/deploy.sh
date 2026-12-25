#!/usr/bin/env bash
set -euo pipefail

DRY_RUN=false
ALLOW_DIRTY=false

for arg in "$@"; do
  case "$arg" in
    --dry-run)
      DRY_RUN=true
      ;;
    --allow-dirty)
      ALLOW_DIRTY=true
      ;;
    -h|--help)
      echo "Uso: ./bin/deploy.sh [--dry-run] [--allow-dirty]"
      exit 0
      ;;
    *)
      echo "Argumento no reconocido: $arg" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

if [[ -f ".env.deploy" ]]; then
  set -a
  # shellcheck disable=SC1091
  source ".env.deploy"
  set +a
fi

DEPLOY_HOST="${DEPLOY_HOST:-}"
DEPLOY_USER="${DEPLOY_USER:-}"
DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
DEPLOY_SSH_KEY="${DEPLOY_SSH_KEY:-}"
DEPLOY_PATH="${DEPLOY_PATH:-}"
DEPLOY_SERVICE="${DEPLOY_SERVICE:-radar-salut-cat}"
DEPLOY_PORT="${DEPLOY_PORT:-4190}"
DEPLOY_FETCH_TIMEOUT_MS="${DEPLOY_FETCH_TIMEOUT_MS:-25000}"
DEPLOY_PUBLIC_URL="${DEPLOY_PUBLIC_URL:-}"

for var_name in DEPLOY_HOST DEPLOY_USER DEPLOY_PATH DEPLOY_PUBLIC_URL; do
  if [[ -z "${!var_name}" ]]; then
    echo "Error: falta la variable obligatoria $var_name (defínela en .env.deploy o en el entorno)." >&2
    exit 1
  fi
done

if [[ "$DRY_RUN" != "true" ]]; then
  if [[ "$DEPLOY_HOST" == *"example.com"* || "$DEPLOY_PUBLIC_URL" == *"example.com"* ]]; then
    echo "Error: reemplaza los valores de ejemplo (*.example.com) en .env.deploy antes de desplegar." >&2
    exit 1
  fi
fi

if [[ "$ALLOW_DIRTY" != "true" ]]; then
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "Error: hay cambios sin commitear. Haz commit o usa --allow-dirty solo para pruebas." >&2
    exit 1
  fi
fi

echo "==> [1/4] Pre-flight local (typecheck, cobertura, build y auditoría)..."
npm run typecheck
npm run test:coverage
npm run build
npm run audit:deps

PUBLIC_BASE="${DEPLOY_PUBLIC_URL%/}"
SSH_TARGET="${DEPLOY_USER}@${DEPLOY_HOST}"
SSH_OPTS=(-p "$DEPLOY_SSH_PORT" -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new)
RSYNC_RSH="ssh -p ${DEPLOY_SSH_PORT} -o BatchMode=yes -o StrictHostKeyChecking=accept-new"

if [[ -n "$DEPLOY_SSH_KEY" ]]; then
  SSH_KEY_EXPANDED="${DEPLOY_SSH_KEY/#\~/$HOME}"
  SSH_OPTS+=(-i "$SSH_KEY_EXPANDED")
  RSYNC_RSH="${RSYNC_RSH} -i ${SSH_KEY_EXPANDED}"
fi

if [[ "$DRY_RUN" == "true" ]]; then
  echo "==> [DRY-RUN] Plan de despliegue hacia ${SSH_TARGET}:${DEPLOY_PATH} (puerto interno ${DEPLOY_PORT})"
  echo "  - ssh ${SSH_TARGET} mkdir -p '${DEPLOY_PATH}/{dist,public,storage/.cache,storage/logs}'"
  echo "  - rsync -az --delete dist/ ${SSH_TARGET}:${DEPLOY_PATH}/dist/"
  echo "  - rsync -az --delete public/ ${SSH_TARGET}:${DEPLOY_PATH}/public/"
  echo "  - rsync -az package.json package-lock.json .env.example ${SSH_TARGET}:${DEPLOY_PATH}/"
  echo "  - ssh remote: npm ci --omit=dev && (.env chmod 600, TRUST_PROXY=true, FETCH_TIMEOUT_MS=${DEPLOY_FETCH_TIMEOUT_MS}) && restart '${DEPLOY_SERVICE}' && local health check"
  echo "  - check HTTP 200: ${PUBLIC_BASE}/api/health, ${PUBLIC_BASE}/ y ${PUBLIC_BASE}/llms.txt"
  echo "==> [DRY-RUN] Completado sin modificar ningún servidor."
  exit 0
fi

echo "==> [2/4] Sincronizando artefactos hacia ${SSH_TARGET}:${DEPLOY_PATH}..."
ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "mkdir -p '${DEPLOY_PATH}/dist' '${DEPLOY_PATH}/public' '${DEPLOY_PATH}/storage/.cache' '${DEPLOY_PATH}/storage/logs'"

rsync -az --delete -e "$RSYNC_RSH" dist/ "${SSH_TARGET}:${DEPLOY_PATH}/dist/"
rsync -az --delete -e "$RSYNC_RSH" public/ "${SSH_TARGET}:${DEPLOY_PATH}/public/"
rsync -az -e "$RSYNC_RSH" package.json package-lock.json .env.example "${SSH_TARGET}:${DEPLOY_PATH}/"

echo "==> [3/4] Instalando dependencias de producción y reiniciando ${DEPLOY_SERVICE}..."
ssh "${SSH_OPTS[@]}" "$SSH_TARGET" "bash -euo pipefail -c '
  cd \"${DEPLOY_PATH}\"
  npm ci --omit=dev --no-audit --no-fund
  if [[ ! -f .env ]]; then
    printf \"PORT=${DEPLOY_PORT}\\nHOST=127.0.0.1\\nNODE_ENV=production\\nTRUST_PROXY=true\\nFETCH_TIMEOUT_MS=${DEPLOY_FETCH_TIMEOUT_MS}\\nCACHE_DIR=./storage/.cache\\nLOG_DIR=./storage/logs\\n\" > .env
  fi
  chmod 600 .env
  if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files \"${DEPLOY_SERVICE}.service\" 2>/dev/null | grep -q \"${DEPLOY_SERVICE}.service\"; then
    sudo systemctl restart \"${DEPLOY_SERVICE}\"
  elif command -v pm2 >/dev/null 2>&1; then
    if pm2 describe \"${DEPLOY_SERVICE}\" >/dev/null 2>&1; then
      PORT=\"${DEPLOY_PORT}\" HOST=127.0.0.1 NODE_ENV=production TRUST_PROXY=true FETCH_TIMEOUT_MS=\"${DEPLOY_FETCH_TIMEOUT_MS}\" pm2 restart \"${DEPLOY_SERVICE}\" --update-env
    else
      PORT=\"${DEPLOY_PORT}\" HOST=127.0.0.1 NODE_ENV=production TRUST_PROXY=true FETCH_TIMEOUT_MS=\"${DEPLOY_FETCH_TIMEOUT_MS}\" pm2 start dist/interfaces/http/index.js --name \"${DEPLOY_SERVICE}\" --cwd \"${DEPLOY_PATH}\"
    fi
    pm2 save
  else
    echo \"Error: no se encontró systemd ni pm2 para reiniciar ${DEPLOY_SERVICE}.\" >&2
    exit 1
  fi
  sleep 2
  curl -fsS --max-time 10 \"http://127.0.0.1:${DEPLOY_PORT}/api/health\" >/dev/null
'"

echo "==> [4/4] Verificación post-deploy HTTP 200..."
curl -fsS --max-time 10 "${PUBLIC_BASE}/api/health" >/dev/null
echo "  ✓ ${PUBLIC_BASE}/api/health -> HTTP 200"
curl -fsS --max-time 10 "${PUBLIC_BASE}/" >/dev/null
echo "  ✓ ${PUBLIC_BASE}/ -> HTTP 200"
curl -fsS --max-time 10 "${PUBLIC_BASE}/llms.txt" >/dev/null
echo "  ✓ ${PUBLIC_BASE}/llms.txt -> HTTP 200"

echo "==> Despliegue completado y verificado."
