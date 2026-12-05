#!/usr/bin/env bash
# Khởi động toàn bộ stack dev "Băng Sóng Bạc": PostgreSQL (Docker) + API .NET + Vite.
# Dùng: ./run.sh [--client-only] [--stop] [--help] [tham số cho Vite…]
set -euo pipefail

cd "$(dirname "$0")"

if [ -t 1 ]; then
  C_RED=$'\033[31m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_CYAN=$'\033[36m'; C_OFF=$'\033[0m'
else
  C_RED=''; C_GREEN=''; C_YELLOW=''; C_CYAN=''; C_OFF=''
fi

info() { printf '%s==>%s %s\n' "$C_CYAN" "$C_OFF" "$*"; }
ok()   { printf '%s✔%s %s\n' "$C_GREEN" "$C_OFF" "$*"; }
warn() { printf '%sCảnh báo:%s %s\n' "$C_YELLOW" "$C_OFF" "$*" >&2; }
die()  { printf '%sLỗi:%s %s\n' "$C_RED" "$C_OFF" "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Cách dùng: ./run.sh [--client-only] [--stop] [--help] [tham số cho Vite…]

  (không tham số)  Bật CSDL PostgreSQL (Docker), chờ sẵn sàng, rồi chạy API .NET + Vite
                   (tương đương `npm run dev`). Ctrl+C tắt API và Vite.
  --client-only    Chỉ chạy Vite (bỏ qua Docker và API). Xem game chế độ giả ở
                   http://localhost:5173/?mock=1
  --stop           Dừng container CSDL (docker compose stop), giữ nguyên dữ liệu.
  --help, -h       In hướng dẫn này.

Mọi tham số khác được chuyển cho Vite.
Yêu cầu: Node ^22.12 || ^24 || >=26, .NET SDK 10.x, Docker (có docker compose).
EOF
}

CLIENT_ONLY=0
STOP=0
VITE_ARGS=()
for a in "$@"; do
  case "$a" in
    --help|-h) usage; exit 0 ;;
    --stop) STOP=1 ;;
    --client-only) CLIENT_ONLY=1 ;;
    *) VITE_ARGS+=("$a") ;;
  esac
done

COMPOSE=()
pick_compose() {
  command -v docker >/dev/null 2>&1 || die "Không tìm thấy 'docker'. Cài Docker Desktop (https://www.docker.com/products/docker-desktop) rồi chạy lại."
  if docker compose version >/dev/null 2>&1; then
    COMPOSE=(docker compose)
  elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE=(docker-compose)
  else
    die "Không tìm thấy 'docker compose' (hay 'docker-compose'). Cài Docker Desktop hoặc plugin Compose rồi chạy lại."
  fi
}

require_daemon() {
  docker info >/dev/null 2>&1 || die "Docker daemon chưa chạy. Hãy mở Docker Desktop (hoặc khởi động dịch vụ docker) rồi chạy lại."
}

# --stop: chỉ dừng container CSDL, giữ dữ liệu.
if [ "$STOP" -eq 1 ]; then
  pick_compose
  require_daemon
  info "Dừng container CSDL (dữ liệu được giữ nguyên)…"
  "${COMPOSE[@]}" stop
  ok "Đã dừng CSDL."
  exit 0
fi

# Kiểm công cụ.
command -v node >/dev/null 2>&1 || die "Không tìm thấy 'node'. Cài Node.js 22.12+ (https://nodejs.org) rồi chạy lại."
command -v npm >/dev/null 2>&1 || die "Không tìm thấy 'npm'. Cài lại Node.js (kèm npm) từ https://nodejs.org rồi chạy lại."

NODE_VER="$(node -v 2>/dev/null || true)"
NODE_VER="${NODE_VER#v}"
NODE_MAJOR="${NODE_VER%%.*}"
NODE_REST="${NODE_VER#*.}"
NODE_MINOR="${NODE_REST%%.*}"
case "$NODE_MAJOR" in ''|*[!0-9]*) NODE_MAJOR=0 ;; esac
case "$NODE_MINOR" in ''|*[!0-9]*) NODE_MINOR=0 ;; esac
NODE_OK=0
if [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -ge 12 ]; then NODE_OK=1; fi
if [ "$NODE_MAJOR" -eq 24 ] || [ "$NODE_MAJOR" -ge 26 ]; then NODE_OK=1; fi
if [ "$NODE_OK" -eq 0 ]; then
  warn "Node ${NODE_VER:-không rõ} nằm ngoài khoảng được hỗ trợ (^22.12 || ^24 || >=26). Vẫn tiếp tục, nhưng có thể lỗi."
fi

# Vite 8 không cho chạy hai phiên dev cùng một dự án: báo sớm thay vì để cả stack khởi động rồi mới sập.
# (Bỏ qua khi người dùng chủ động truyền --bypass-lock cho Vite.)
BYPASS_LOCK=0
for a in ${VITE_ARGS[@]+"${VITE_ARGS[@]}"}; do
  if [ "$a" = "--bypass-lock" ]; then BYPASS_LOCK=1; fi
done
VITE_LOCK="$(node scripts/vite-lock-check.mjs 2>/dev/null)" && VITE_LOCK_RC=0 || VITE_LOCK_RC=$?
if [ "$BYPASS_LOCK" -eq 0 ] && [ "$VITE_LOCK_RC" -eq 3 ]; then
  die "Dự án này đang có một phiên Vite dev chạy sẵn ở ${VITE_LOCK}. Hãy tắt phiên đó (Ctrl+C ở terminal đang chạy nó) rồi chạy lại."
fi

if [ "$CLIENT_ONLY" -eq 0 ]; then
  pick_compose
  require_daemon
  command -v dotnet >/dev/null 2>&1 || die "Không tìm thấy 'dotnet'. Cài .NET SDK 10 (https://dotnet.microsoft.com/download/dotnet/10.0) rồi chạy lại."
  if ! dotnet --list-sdks 2>/dev/null | grep -q '^10\.'; then
    die "Chưa có .NET SDK 10.x (dự án dùng net10.0). Cài từ https://dotnet.microsoft.com/download/dotnet/10.0 rồi chạy lại."
  fi

  # Cổng 5080 phải trống.
  if (exec 3<>/dev/tcp/localhost/5080) 2>/dev/null; then
    printf '%sLỗi:%s Cổng 5080 đang có tiến trình lắng nghe. Có thể là phiên dev cũ đang chạy mã cũ, hãy tắt nó rồi chạy lại.\n' "$C_RED" "$C_OFF" >&2
    if command -v lsof >/dev/null 2>&1; then
      printf 'Tiến trình đang giữ cổng 5080:\n' >&2
      lsof -nP -iTCP:5080 -sTCP:LISTEN >&2 || true
    fi
    exit 1
  fi

  info "Bật CSDL PostgreSQL (docker compose up -d)…"
  "${COMPOSE[@]}" up -d

  info "Chờ CSDL sẵn sàng (tối đa 60 giây)…"
  CID="$("${COMPOSE[@]}" ps -q db 2>/dev/null || true)"
  [ -n "$CID" ] || die "Không tìm thấy container 'db'. Xem: docker compose ps"
  STATUS=""
  i=0
  while [ "$i" -lt 60 ]; do
    STATUS="$(docker inspect -f '{{.State.Health.Status}}' "$CID" 2>/dev/null || true)"
    [ "$STATUS" = "healthy" ] && break
    sleep 1
    i=$((i + 1))
  done
  if [ "$STATUS" != "healthy" ]; then
    die "CSDL chưa healthy sau 60 giây (trạng thái: ${STATUS:-không rõ}). Xem log: docker compose logs db"
  fi
  ok "CSDL đã sẵn sàng."
fi

# npm install khi cần.
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  info "Cài phụ thuộc (npm install)…"
  npm install
else
  info "Bỏ qua npm install (node_modules đã cập nhật)."
fi

echo
if [ "$CLIENT_ONLY" -eq 1 ]; then
  ok "Chạy chế độ chỉ client."
  echo "  Game (chế độ giả): http://localhost:5173/?mock=1"
else
  ok "Sẵn sàng khởi động."
  echo "  Game:  http://localhost:5173  (nếu Vite chọn cổng khác, xem dòng [client] trong log)"
  echo "  API:   http://localhost:5080/api/health"
  echo "  Ctrl+C tắt API + Vite; CSDL vẫn chạy nền, dừng bằng: ./run.sh --stop"
fi
echo

NODE_ARGS=()
if [ "$CLIENT_ONLY" -eq 1 ]; then NODE_ARGS+=(--client-only); fi
exec node scripts/dev.mjs ${NODE_ARGS[@]+"${NODE_ARGS[@]}"} ${VITE_ARGS[@]+"${VITE_ARGS[@]}"}
