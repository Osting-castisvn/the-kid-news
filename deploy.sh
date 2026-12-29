#!/usr/bin/env bash
# =============================================================================
# THE KID NEWS — 배포 스크립트 (Mac mini Antigravity / macOS · Linux 공통)
#
# 대상 서버: root@192.168.0.115:/home/the-kid-news   (vnrun.vn 과 같은 서버)
# 웹 주소  : https://kidnews.l-lab.io  (Nginx → 127.0.0.1:3090 프록시)
#
# 사용법:
#   ./deploy.sh            # 코드 업로드 + npm install + 앱 재시작
#   ./deploy.sh nginx      # Nginx vhost(kidnews.l-lab.io.conf) 설치 + reload
#   ./deploy.sh all        # 앱 배포 + Nginx vhost 설치
#
# 환경변수로 덮어쓰기:
#   SERVER_USER (기본 root)      SERVER_HOST (기본 192.168.0.115)
#   SERVER_DIR  (기본 /home/the-kid-news)   APP_PORT (기본 3090)
#   SSH_KEY     (예: ~/.ssh/id_rsa)          SSHPASS (sshpass 비밀번호 자동 입력)
#
# 주의:
#   - 서버의 data/issues.json · uploads/(PDF·썸네일) · .env 는 배포 때 덮어쓰지 않습니다.
#     (서버에 처음 배포할 때만 시드 데이터·PDF를 올려 줍니다.)
#   - 비밀번호는 스크립트에 적지 않습니다. 서버 .env 의 ADMIN_PASSWORD 를 사용합니다.
#     서버에 .env 가 없으면 강한 비밀번호를 자동 생성해 .env 에 저장합니다.
# =============================================================================

set -euo pipefail

MODE="${1:-app}"
case "$MODE" in
  app|nginx|all) ;;
  -h|--help|help)
    sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *) echo "알 수 없는 명령: $MODE (app | nginx | all)" >&2; exit 1 ;;
esac

SERVER_USER="${SERVER_USER:-root}"
SERVER_HOST="${SERVER_HOST:-192.168.0.115}"
SERVER_DIR="${SERVER_DIR:-/home/the-kid-news}"
APP_PORT="${APP_PORT:-3090}"
SSH_KEY="${SSH_KEY:-}"
REMOTE="${SERVER_USER}@${SERVER_HOST}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -t 1 ]]; then
  C_CYAN='\033[0;36m'; C_GREEN='\033[0;32m'; C_YELLOW='\033[0;33m'; C_RED='\033[0;31m'; C_RESET='\033[0m'
else
  C_CYAN=''; C_GREEN=''; C_YELLOW=''; C_RED=''; C_RESET=''
fi
log()  { printf "\n${C_CYAN}==> %s${C_RESET}\n" "$1"; }
ok()   { printf "  ${C_GREEN}OK: %s${C_RESET}\n" "$1"; }
warn() { printf "  ${C_YELLOW}! %s${C_RESET}\n" "$1"; }
fail() { printf "\n${C_RED}[ERROR] %s${C_RESET}\n" "$1" >&2; exit 1; }

SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new)
if [[ -n "$SSH_KEY" ]]; then
  [[ -f "$SSH_KEY" ]] || fail "SSH 키를 찾을 수 없습니다: $SSH_KEY"
  SSH_OPTS+=(-i "$SSH_KEY" -o IdentitiesOnly=yes)
fi

USE_SSHPASS=0
if [[ -n "${SSHPASS:-}" ]] && command -v sshpass >/dev/null 2>&1; then
  USE_SSHPASS=1
  export SSHPASS
fi

run_ssh() {
  if [[ "$USE_SSHPASS" -eq 1 ]]; then
    sshpass -e ssh "${SSH_OPTS[@]}" "$REMOTE" "$1"
  else
    ssh "${SSH_OPTS[@]}" "$REMOTE" "$1"
  fi
}
run_scp() {
  if [[ "$USE_SSHPASS" -eq 1 ]]; then
    sshpass -e scp "${SSH_OPTS[@]}" "$1" "$REMOTE:$2"
  else
    scp "${SSH_OPTS[@]}" "$1" "$REMOTE:$2"
  fi
}

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/kidnews_deploy.XXXXXX")"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

# ---------------------------------------------------------------------------
# 원격 스크립트 (서버에서 실행)
# ---------------------------------------------------------------------------
write_remote_app_script() {
  cat > "$TMP_DIR/remote-app.sh" <<'REMOTE_EOF'
#!/usr/bin/env bash
set -uo pipefail
DIR="$1"; PORT="$2"
cd "$DIR" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "NO_NODE"
  exit 10
fi
echo "NODE_VERSION $(node -v)"
echo "NPM_VERSION $(npm -v 2>/dev/null || echo '?')"

echo "--- npm install --omit=dev ---"
npm install --omit=dev --no-audit --no-fund --loglevel=error || exit 11

if [ ! -f .env ]; then
  PASS="$(openssl rand -base64 24 2>/dev/null | tr -dc 'A-Za-z0-9' | cut -c1-20)"
  [ -n "$PASS" ] || PASS="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c1-20)"
  printf 'PORT=%s\nADMIN_PASSWORD=%s\nSITE_URL=https://kidnews.l-lab.io\n' "$PORT" "$PASS" > .env
  chmod 600 .env
  echo "ENV_CREATED"
fi

# 기존 프로세스 종료 (pid 파일 + 경로 패턴)
if [ -f app.pid ]; then
  OLD="$(cat app.pid 2>/dev/null || true)"
  if [ -n "${OLD:-}" ] && kill -0 "$OLD" 2>/dev/null; then
    kill "$OLD" 2>/dev/null || true
    sleep 1
  fi
fi
pkill -f "$DIR/server.js" 2>/dev/null || true
sleep 1

( nohup node "$DIR/server.js" >> "$DIR/app.log" 2>&1 & echo $! > "$DIR/app.pid" )
sleep 2

PID="$(cat app.pid 2>/dev/null || true)"
if [ -n "${PID:-}" ] && kill -0 "$PID" 2>/dev/null; then
  echo "STARTED PID=$PID"
else
  echo "START_FAILED"
  tail -n 40 app.log 2>/dev/null || true
  exit 1
fi

if command -v curl >/dev/null 2>&1; then
  HEALTH=""
  i=1
  while [ "$i" -le 8 ]; do
    if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then HEALTH="OK"; break; fi
    sleep 1
    i=$((i + 1))
  done
  if [ "$HEALTH" = "OK" ]; then
    echo "HEALTH_OK"
  else
    echo "HEALTH_FAIL"
    tail -n 40 app.log 2>/dev/null || true
    exit 1
  fi
fi
REMOTE_EOF
}

write_remote_nginx_script() {
  cat > "$TMP_DIR/remote-nginx.sh" <<'REMOTE_EOF'
#!/usr/bin/env bash
set -uo pipefail
SRC="$1"
DST="/etc/nginx/conf.d/kidnews.l-lab.io.conf"

if ! command -v nginx >/dev/null 2>&1; then
  echo "NO_NGINX"
  exit 12
fi
cp "$SRC" "$DST" || exit 1
if nginx -t; then
  if command -v systemctl >/dev/null 2>&1; then
    systemctl reload nginx || systemctl restart nginx || exit 1
  else
    nginx -s reload || exit 1
  fi
  echo "NGINX_RELOADED"
else
  echo "NGINX_TEST_FAILED"
  exit 1
fi
REMOTE_EOF
}

# ---------------------------------------------------------------------------
# 1) 앱 배포
# ---------------------------------------------------------------------------
deploy_app() {
  log "1/4 서버 디렉터리 준비 ($REMOTE:$SERVER_DIR)"
  run_ssh "mkdir -p '$SERVER_DIR'" || fail "서버 접속 실패 — ssh $REMOTE 확인 (SSH_KEY / SSHPASS)"
  ok "서버 디렉터리 확인"

  log "2/4 코드 업로드 (node_modules · .env · 서버 데이터 제외)"
  COPYFILE_DISABLE=1 tar -czf "$TMP_DIR/code.tar.gz" -C "$SCRIPT_DIR" \
    --exclude='./node_modules' \
    --exclude='./.git' \
    --exclude='./.env' \
    --exclude='./scripts/.crop_cache' \
    --exclude='./data/issues.json' \
    --exclude='./uploads' \
    --exclude='*.log' \
    --exclude='*.pid' \
    --exclude='.DS_Store' \
    . || fail "코드 압축 실패"
  run_scp "$TMP_DIR/code.tar.gz" "$SERVER_DIR/code.tar.gz" || fail "코드 업로드 실패"
  run_ssh "cd '$SERVER_DIR' && tar -xzf code.tar.gz && rm -f code.tar.gz" || fail "코드 압축 해제 실패"
  ok "코드 업로드 완료"

  # 시드 데이터·PDF 는 서버에 아직 없을 때만 올린다 (서버에서 운영 중인 내용 보존)
  if ! run_ssh "[ -f '$SERVER_DIR/data/issues.json' ]"; then
    run_ssh "mkdir -p '$SERVER_DIR/data'"
    run_scp "$SCRIPT_DIR/data/issues.json" "$SERVER_DIR/data/issues.json" || fail "초기 data/issues.json 업로드 실패"
    ok "초기 데이터 data/issues.json 업로드 (서버에 없었음)"
  else
    ok "서버 data/issues.json 유지"
  fi

  if ! run_ssh "[ -d '$SERVER_DIR/uploads/pdfs' ] && [ -n \"\$(ls -A '$SERVER_DIR/uploads/pdfs' 2>/dev/null)\" ]"; then
    COPYFILE_DISABLE=1 tar -czf "$TMP_DIR/uploads.tar.gz" -C "$SCRIPT_DIR" uploads || fail "uploads 압축 실패"
    run_scp "$TMP_DIR/uploads.tar.gz" "$SERVER_DIR/uploads.tar.gz" || fail "uploads 업로드 실패"
    run_ssh "cd '$SERVER_DIR' && tar -xzf uploads.tar.gz && rm -f uploads.tar.gz" || fail "uploads 해제 실패"
    ok "초기 업로드 PDF·이미지 업로드 (서버에 없었음)"
  else
    ok "서버 uploads/(PDF·썸네일) 유지"
  fi

  log "3/4 서버에서 의존성 설치 · 앱 재시작 (포트 $APP_PORT)"
  write_remote_app_script
  run_scp "$TMP_DIR/remote-app.sh" "$SERVER_DIR/remote-app.sh" || fail "원격 스크립트 업로드 실패"
  set +e
  OUT="$(run_ssh "bash '$SERVER_DIR/remote-app.sh' '$SERVER_DIR' '$APP_PORT' 2>&1")"
  RC=$?
  set -e
  printf '%s\n' "$OUT" | sed 's/^/  /'

  if [[ "$RC" -eq 10 ]] || printf '%s' "$OUT" | grep -q 'NO_NODE'; then
    printf "\n${C_RED}서버에 Node.js 가 없습니다.${C_RESET} 먼저 서버에서 Node 20 을 설치하세요:\n"
    printf "  ssh %s\n" "$REMOTE"
    printf "  sudo dnf module reset -y nodejs && sudo dnf module enable -y nodejs:20 && sudo dnf install -y nodejs\n"
    printf "  node -v   # v20.x 확인 후 ./deploy.sh 다시 실행\n"
    exit 1
  fi
  if [[ "$RC" -ne 0 ]]; then
    fail "서버 앱 재시작 실패 (위 로그 확인: $SERVER_DIR/app.log)"
  fi
  if printf '%s' "$OUT" | grep -q 'ENV_CREATED'; then
    warn "서버에 .env 가 없어 새로 만들었습니다 (임의 비밀번호 자동 생성)."
    warn "관리자 비밀번호 확인: ssh $REMOTE \"grep ADMIN_PASSWORD '$SERVER_DIR/.env'\""
  fi
  ok "앱 재시작 완료"

  log "4/4 로컬에서 확인"
  printf "  앱 상태  : ssh %s 'curl -s http://127.0.0.1:%s/api/health'\n" "$REMOTE" "$APP_PORT"
  printf "  앱 로그  : ssh %s 'tail -f %s/app.log'\n" "$REMOTE" "$SERVER_DIR"
}

# ---------------------------------------------------------------------------
# 2) Nginx vhost 설치
# ---------------------------------------------------------------------------
deploy_nginx() {
  log "Nginx vhost 설치 준비"
  [[ -f "$SCRIPT_DIR/deploy/nginx-kidnews.l-lab.io.conf" ]] || fail "deploy/nginx-kidnews.l-lab.io.conf 가 없습니다."
  run_scp "$SCRIPT_DIR/deploy/nginx-kidnews.l-lab.io.conf" "$SERVER_DIR/nginx-kidnews.l-lab.io.conf" \
    || fail "nginx 설정 업로드 실패"

  log "Nginx vhost(kidnews.l-lab.io) 설치 · 설정 테스트 · reload"
  write_remote_nginx_script
  run_scp "$TMP_DIR/remote-nginx.sh" "$SERVER_DIR/remote-nginx.sh" || fail "원격 스크립트 업로드 실패"
  set +e
  OUT="$(run_ssh "bash '$SERVER_DIR/remote-nginx.sh' '$SERVER_DIR/nginx-kidnews.l-lab.io.conf' 2>&1")"
  RC=$?
  set -e
  printf '%s\n' "$OUT" | sed 's/^/  /'

  if [[ "$RC" -eq 12 ]] || printf '%s' "$OUT" | grep -q 'NO_NGINX'; then
    fail "서버에 nginx 가 없습니다. (sudo dnf install -y nginx 후 재실행)"
  fi
  if [[ "$RC" -ne 0 ]]; then
    fail "Nginx 설정 적용 실패 — 'nginx -t' 출력 확인"
  fi
  ok "Nginx vhost 적용 완료: /etc/nginx/conf.d/kidnews.l-lab.io.conf"
  printf "  다음 단계: DNS(kidnews.l-lab.io → 서버 공인 IP) 확인 후 HTTPS 발급\n"
  printf "    ssh %s 'sudo certbot --nginx -d kidnews.l-lab.io'\n" "$REMOTE"
}

# ---------------------------------------------------------------------------
# 실행
# ---------------------------------------------------------------------------
case "$MODE" in
  app)   deploy_app ;;
  nginx) deploy_nginx ;;
  all)   deploy_app; deploy_nginx ;;
esac

echo ""
printf "${C_GREEN}=== 완료: THE KID NEWS ($MODE) ===${C_RESET}\n"
printf "  웹 주소 : https://kidnews.l-lab.io\n"
printf "  관리자  : https://kidnews.l-lab.io/admin\n"
