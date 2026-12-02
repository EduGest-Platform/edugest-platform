#!/usr/bin/env bash
# Comprobación de humo del compose (evidencia de YO1). Uso, tras `docker compose -f infra/compose.yaml up -d --build --wait`:
#   bash infra/smoke-test.sh
# Variables opcionales: API_URL, WEB_URL, MLFLOW_URL.
# La contraseña de las cuentas sintéticas sale de DEMO_PASSWORD o, si no está, de GISTAR_DEMO_PASSWORD en infra/.env.
# Keep the password and session token out of execution traces even under bash -x.
set +x
set -uo pipefail
PYTHON_BIN="${PYTHON_BIN:-python3}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
API_URL="${API_URL:-http://127.0.0.1:8000}"
WEB_URL="${WEB_URL:-http://127.0.0.1:8443}"
MLFLOW_URL="${MLFLOW_URL:-http://127.0.0.1:5000}"
ENV_FILE="$SCRIPT_DIR/.env"

if [ -z "${DEMO_PASSWORD:-}" ] && [ -f "$ENV_FILE" ]; then
  DEMO_PASSWORD="$(grep '^GISTAR_DEMO_PASSWORD=' "$ENV_FILE" | head -n 1 | cut -d= -f2- | tr -d '\r')"
fi
if [ -z "${DEMO_PASSWORD:-}" ]; then
  echo "Falta la contraseña demo: define DEMO_PASSWORD o GISTAR_DEMO_PASSWORD en infra/.env" >&2
  exit 2
fi
fail=0

check() { # nombre, comando...
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "PASS  $name"; else echo "FAIL  $name"; fail=1; fi
}

echo "# smoke-test $(date -u +%Y-%m-%dT%H:%M:%SZ)"
check "API /health (api + base de datos)" curl -fsS "$API_URL/health"
check "API /docs" curl -fsS "$API_URL/docs"
check "Web sirve index.html" curl -fsS "$WEB_URL/"
check "Web: ruta de la SPA devuelve index.html" curl -fsS "$WEB_URL/candidaturas"
check "MLflow /health" curl -fsS "$MLFLOW_URL/health"
auth_curl() {
  curl --disable --silent --show-error --max-time 10 --proto '=http,https' "$@"
}

login_token() {
  printf '%s' "$DEMO_PASSWORD" |
    "$PYTHON_BIN" "$SCRIPT_DIR/smoke-login-payload.py" |
    auth_curl -f -X POST "$API_URL/api/v1/auth/login" \
      -H 'Content-Type: application/json' --data-binary @- --write-out '\n%{http_code}' |
    "$PYTHON_BIN" -c '
import json, re, sys

body, _, status = sys.stdin.read().rpartition("\n")
if status != "200":
    sys.exit(1)
token = json.loads(body)["access_token"]
if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9._~+/-]+=*", token):
    sys.exit(1)
print(token)
'
}

expect_auth_status() {
  local expected="$1" observed
  shift
  observed=$(auth_curl --output /dev/null --write-out '%{http_code}' "$@") && [[ "$observed" == "$expected" ]]
}

check "Sesión anónima rechazada (401)" expect_auth_status 401 "$API_URL/api/v1/auth/me"
if session_token=$(login_token 2>/dev/null); then
  echo "PASS  Login sintético (admin)"
  session_status() {
    printf 'Authorization: Bearer %s\n' "$session_token" | expect_auth_status "$@" --header @-
  }
  check "Sesión sintética válida (200)" session_status 200 "$API_URL/api/v1/auth/me"
  check "Cierre de sesión sintética (204)" session_status 204 -X POST "$API_URL/api/v1/auth/logout"
  check "Sesión revocada rechazada (401)" session_status 401 "$API_URL/api/v1/auth/me"
  unset session_token
else
  echo "FAIL  Login sintético (admin)"
  echo "NOT_RUN  Sesión autenticada, cierre y revocación"
  fail=1
fi

[ "$fail" -eq 0 ] && echo "RESULTADO: todo en verde" || echo "RESULTADO: hay fallos"
exit "$fail"
