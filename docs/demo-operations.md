# Public demo operations (judging period)

Keeps <https://35-209-110-134.sslip.io/?view=world> available and bounded.

## What runs
- **Host:** Google Compute Engine VM `sg-demo` (e2-small, us-central1-a), project
  `screenshot-graveyard`, billed to the free-trial credit. Its static IP is
  `35.209.110.134`.
- **Containers** (`/opt/sg/compose.yaml`, restart policy `unless-stopped`):
  `sg-app-1` (release image), `sg-pg-1` (PostgreSQL 16) and `sg-caddy-1` (HTTPS).
- **Settings:** `APP_ENV=production`, real OpenAI (`gpt-4.1-mini`), Fake external
  tools, live writes off, public connections off.

## Quotas and cost
- **AI request quotas:** `MAX_AI_CALLS_PER_DAY=150` (global) and
  `MAX_AI_CALLS_PER_WORKSPACE=12`. When a quota is reached, visitors see a
  "budget reached" message and nothing is sent.
- **These quotas count requests, not money.** The deployment OpenAI key should
  belong to a project with a hard spend limit.
- **Infrastructure:** roughly $15–17 per month of free-trial credit. The trial
  doesn't charge unless the account is upgraded.

## Routine checks
```sh
G="gcloud --project=screenshot-graveyard compute ssh sg-demo --zone=us-central1-a --command"
curl -s -o /dev/null -w '%{http_code}\n' https://35-209-110-134.sslip.io/api/health   # expect 200
$G 'sudo docker ps --format "{{.Names}} {{.Status}}"'
$G 'sudo docker exec sg-pg-1 psql -U sgapp -d sg -Atc "select name, value from global_counter"'
```

## Common actions
- **Restart the app:**
  `$G 'sudo docker compose -f /opt/sg/compose.yaml restart app'`. Data persists
  in the `vault` and `pgdata` volumes.
- **Rotate the OpenAI key:** run
  `gcloud compute ssh sg-demo --zone us-central1-a --project screenshot-graveyard -- -t sudo sh /opt/sg/src/deploy/gcp/set-openai-key.sh`.
- **Raise a quota:** edit `/opt/sg/app.env`, then run
  `docker compose -f /opt/sg/compose.yaml up -d app`.
- **Certificates:** Caddy renews them automatically. Ports 80 and 443 must stay
  open.
- **After judging:** stop or delete the VM and the static IP so they stop using
  credit.
