#!/bin/sh
# Runs ON the VM as root, interactively: prompts for the deployment OpenAI key
# without echo, stores it in /opt/sg/secrets/app-secrets.env (mode 600) and
# (re)starts the app. The key is never printed or passed on a command line.
set -eu
umask 077
printf 'Deployment OpenAI API key (input hidden): '
stty -echo; IFS= read -r KEY; stty echo; printf '\n'
[ -n "$KEY" ] || { echo "empty key; nothing changed" >&2; exit 2; }
F=/opt/sg/secrets/app-secrets.env
grep -v '^OPENAI_API_KEY=' "$F" > "$F.new" || true
printf 'OPENAI_API_KEY=%s\n' "$KEY" >> "$F.new"
unset KEY
mv "$F.new" "$F"; chmod 600 "$F"
docker compose -f /opt/sg/compose.yaml up -d
echo "key stored; app (re)started"
