# ISP Monitoring Backend

Production-oriented NestJS backend for a realtime multi-vendor ISP monitoring SaaS.

## Includes

- Multi-tenant organizations and role-aware users
- JWT login with organization slug
- OLT and PON inventory
- Per-OLT credentials for different networks, users, passwords, protocols, and ports
- OLT-side user/status/event timelines reported by the local agent
- ONU/customer inventory with map-ready customer coordinates
- Live ONU status views for online, inactive, power-off, and wire-down states
- TimescaleDB-backed ONU status and RX power history
- Secure local-agent ingestion over `x-agent-secret`
- Alarm creation, acknowledgement, and resolution
- Fiber route, splitter, joint box, and loop mapping APIs
- RADIUS last-session lookup and agent session ingestion
- Socket.IO realtime namespace at `/realtime`
- Docker Compose for API, TimescaleDB, Redis, and RabbitMQ

## Run

### Docker (for general use)

```bash
cp .env.example .env
docker compose up --build
```

### Local host (recommended for private OLT networks)

```powershell
powershell -ExecutionPolicy Bypass -File .\start-local.ps1
```

This runs the backend directly on your host so it can reach private OLT networks such as `172.18.34.207` without Docker networking interference.

Swagger is available at `http://localhost:4000/docs`.

For full database, migration, backup/restore, first admin, OLT credential, and CRM connection setup, read [SETUP.md](./SETUP.md).

## First Admin

Set these in `.env` before first boot to create the initial tenant/admin:

```env
INITIAL_ORG_NAME=Demo ISP
INITIAL_ORG_SLUG=demo
INITIAL_ADMIN_NAME=Admin
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=change-this-strong-password
```

Login payload:

```json
{
  "organizationSlug": "demo",
  "email": "admin@example.com",
  "password": "change-this-strong-password"
}
```

## Built-In OLT Sync

For an OLT reachable from the backend host, save an SSH credential and trigger a live poll:

```http
POST /api/v1/olts/{oltId}/sync
Authorization: Bearer <owner/admin/noc token>
```

The sync logs in to the OLT, runs vendor/profile commands, discovers ONU rows, creates missing PON/ONU records, updates ONU status and RX power, and writes history/event records.

For your VSOL at `172.132.1.207`, create the OLT with vendor `vsol`, add your SSH username/password, then call the sync endpoint. If your model uses different CLI commands, set `pollingProfile.commands` on the OLT to an array of commands that print ONU status/serial/RX details.

The frontend no longer shows demo records unless `VITE_USE_DEMO_DATA=true` is set.

## Agent Ingestion

The local monitoring agent should poll OLTs privately and push samples to:

```http
POST /api/v1/telemetry/agent/onu-samples
x-agent-secret: <AGENT_SHARED_SECRET>
```

```json
{
  "organizationId": "uuid",
  "serialNumber": "ONU123456",
  "status": "wire_down",
  "rxPower": -29.7,
  "sampledAt": "2026-06-30T07:30:00.000Z",
  "raw": {
    "vendor": "huawei",
    "pon": "0/1/2"
  }
}
```

Realtime clients connect to `/realtime` with `auth.token` set to the JWT access token and receive organization-scoped events such as `onu.status.updated` and `alarm.opened`.

## OLT Credentials and Users

Each OLT can have multiple credential sets:

```http
POST /api/v1/olts/{oltId}/credentials
Authorization: Bearer <token>
```

```json
{
  "label": "NOC SSH",
  "protocol": "ssh",
  "port": 22,
  "username": "noc_reader",
  "password": "secret",
  "enablePassword": "optional-enable-secret"
}
```

Dashboard users see credential label, username, protocol, auth status, and last auth time. Passwords are encrypted at rest and are not returned to normal UI APIs.

The local agent gets OLT connection details from:

```http
GET /api/v1/olts/agent/configs/{organizationId}
x-agent-secret: <AGENT_SHARED_SECRET>
```

The agent reports discovered OLT users and event timing to:

```http
POST /api/v1/olts/agent/users
POST /api/v1/olts/agent/events
```
