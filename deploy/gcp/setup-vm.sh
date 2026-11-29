#!/bin/sh
# Runs ON the VM as root: setup-vm.sh <public-hostname>
# Installs Docker, builds the release image from /opt/sg/src, writes the
# non-secret app settings, generates the database password (never printed),
# and starts the stack. The OpenAI key is added separately by set-openai-key.sh.
set -eu
HOST=${1:?public hostname}
export DEBIAN_FRONTEND=noninteractive
if ! command -v docker >/dev/null 2>&1 || ! docker buildx version >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq docker.io docker-compose-v2 docker-buildx >/dev/null
  systemctl enable --now docker
fi
# Small VM: add swap so the frontend build has headroom.
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
install -d -m 700 /opt/sg/secrets
umask 077
if [ ! -f /opt/sg/secrets/pg.env ]; then
  PW=$(openssl rand -hex 24)
  printf 'POSTGRES_USER=sgapp\nPOSTGRES_DB=sg\nPOSTGRES_PASSWORD=%s\n' "$PW" > /opt/sg/secrets/pg.env
  printf 'DATABASE_URL=postgresql+psycopg://sgapp:%s@pg:5432/sg\n' "$PW" > /opt/sg/secrets/app-secrets.env
  unset PW
fi
umask 022
cat > /opt/sg/app.env <<EOF
APP_ENV=production
STORAGE_ROOT=/data/vault
TRUSTED_ORIGINS=https://$HOST
TRUSTED_PROXY_CIDRS=172.30.0.10/32
AI_PROVIDER=openai
OPENAI_MODEL=gpt-4.1-mini
AI_PROVIDER_MAX_RETRIES=0
AI_ADAPTER_TIMEOUT_SECONDS=30
MAX_AI_CALLS_PER_DAY=150
MAX_AI_CALLS_PER_WORKSPACE=12
MAX_SCREENSHOTS_PER_WORKSPACE=10
MAX_TOTAL_STORAGE_BYTES=2000000000
EXTERNAL_TOOLS_MODE=fake
COMPOSIO_ALLOW_LIVE_WRITES=0
COMPOSIO_PUBLIC_CONNECT=0
EOF
printf '%s {\n\tencode gzip\n\treverse_proxy 172.30.0.20:8000\n}\n' "$HOST" > /opt/sg/Caddyfile
cd /opt/sg/src
DOCKER_BUILDKIT=1 docker build -q -t sg-app:kiroween-2026-v1 . >/dev/null
cp /opt/sg/src/deploy/gcp/compose.yaml /opt/sg/compose.yaml
if grep -q '^OPENAI_API_KEY=' /opt/sg/secrets/app-secrets.env; then
  docker compose -f /opt/sg/compose.yaml up -d
  echo "stack started"
else
  docker compose -f /opt/sg/compose.yaml up -d pg caddy
  echo "waiting for the OpenAI key: run set-openai-key.sh"
fi
