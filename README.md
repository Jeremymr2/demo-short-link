# URL shortener

A small system to practice GitHub Actions and Azure (ACR, Container Apps, Functions, later AKS).

```text
client -> api -> PostgreSQL
           |
           +-> Service Bus queue "clicks" -> worker -> PostgreSQL

functions (timer, 03:00 UTC) -> PostgreSQL
```

| Path | Role | Azure target |
| --- | --- | --- |
| `apps/api` | Create links and redirect | Container Apps |
| `apps/worker` | Store click events | Container Apps (KEDA) |
| `apps/functions` | Expire links, summarize daily clicks | Azure Functions |
| `packages/shared` | Event contract and database schema | - |

## Requirements

- Node.js 24
- Docker (on Apple Silicon, SQL Server runs under x86 emulation)
- pnpm, through Corepack: `corepack enable`

## Tests

```bash
pnpm install
pnpm test        # no Docker needed: uses in-process PostgreSQL
pnpm typecheck
```

## Run locally

1. Copy the environment file, read the license terms linked in it, and set `ACCEPT_EULA=Y`.

   ```bash
   cp .env.example .env
   ```

2. Start everything:

   ```bash
   docker compose up --build -d
   ```

3. Create a link and follow it. The emulator takes a while to start the first time.

   ```bash
   curl -s -X POST http://localhost:3000/links \
     -H 'content-type: application/json' \
     -d '{"url":"https://example.com"}'

   curl -i http://localhost:3000/<code>
   ```

4. Check the stored click:

   ```bash
   docker compose exec postgres psql -U app -d shortener -c 'select * from clicks'
   ```

## Run the function

With Docker Compose running:

```bash
cp apps/functions/local.settings.json.example apps/functions/local.settings.json
pnpm --filter @url-shortener/functions start
```

The timer fires at 03:00 UTC. To trigger it now, from another terminal:

```bash
curl -i -X POST http://localhost:7071/admin/functions/nightlyMaintenance \
  -H 'content-type: application/json' -d '{}'
```

The summary covers the previous UTC day, so clicks made today show up tomorrow.

Core Tools collects anonymous telemetry. To opt out, set `FUNCTIONS_CORE_TOOLS_TELEMETRY_OPTOUT=1`.

## API

| Request | Responses |
| --- | --- |
| `POST /links` `{ "url", "expiresAt"? }` | `201` link, `400` invalid URL or past expiry |
| `GET /:code` | `302` redirect, `404` unknown, `410` expired or inactive |
| `GET /health` | `200` |

## Database changes

Edit `packages/shared/src/db/schema.ts`, then run `pnpm db:generate`.
