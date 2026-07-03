# Backend Setup Guide

This backend needs PostgreSQL/TimescaleDB, Redis, RabbitMQ, and a valid `.env` file before it can start.

Your error:

```text
Config validation error: "JWT_SECRET" is required...
```

means the backend started without environment variables. Fix it by creating `backend/.env`.

## 1. Quick Setup With Docker

From `Z:\ISP\backend`:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set strong secrets:

```env
JWT_SECRET=replace-with-at-least-24-characters
AGENT_SHARED_SECRET=replace-with-16-plus-character-agent-secret
OLT_CREDENTIAL_ENCRYPTION_KEY=replace-with-at-least-32-characters-for-olt-creds
INITIAL_ORG_NAME=My ISP
INITIAL_ORG_SLUG=myisp
INITIAL_ADMIN_NAME=Admin
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=change-this-strong-password
```

Start everything:

```powershell
docker compose up --build
```

API:

```text
http://localhost:4000/api/v1
```

Swagger docs:

```text
http://localhost:4000/docs
```

RabbitMQ UI:

```text
http://localhost:15672
```

Default RabbitMQ login from `docker-compose.yml`:

```text
user: isp
password: isp
```

## 2. Required Environment Variables

Minimum working `.env` for Docker Compose:

```env
NODE_ENV=development
PORT=4000
API_PREFIX=api/v1
CORS_ORIGINS=http://localhost:3000

JWT_SECRET=replace-with-at-least-24-characters
JWT_EXPIRES_IN=1h

DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_USER=isp
DATABASE_PASSWORD=isp
DATABASE_NAME=isp_monitoring

REDIS_HOST=redis
REDIS_PORT=6379
RABBITMQ_URL=amqp://isp:isp@rabbitmq:5672

AGENT_SHARED_SECRET=replace-with-16-plus-character-agent-secret
OLT_CREDENTIAL_ENCRYPTION_KEY=replace-with-at-least-32-characters-for-olt-creds

INITIAL_ORG_NAME=My ISP
INITIAL_ORG_SLUG=myisp
INITIAL_ADMIN_NAME=Admin
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=change-this-strong-password
```

If you run the backend directly on your machine, use `localhost` instead:

```env
DATABASE_HOST=localhost
REDIS_HOST=localhost
RABBITMQ_URL=amqp://isp:isp@localhost:5672
```

## 3. Manual Setup Without Docker For Backend

Install/start these services:

- PostgreSQL 16 or TimescaleDB PostgreSQL 16
- Redis
- RabbitMQ
- Node.js

Create the database:

```sql
CREATE USER isp WITH PASSWORD 'isp';
CREATE DATABASE isp_monitoring OWNER isp;
```

Then from `Z:\ISP\backend`:

```powershell
Copy-Item .env.example .env
npm install
npm run migration:run
npm run build
npm run start:dev
```

If `npm` is not in PATH on this machine, use:

```powershell
& "C:\nvm4w\nodejs\npm.cmd" run start:dev
```

## 4. Migrations

Migrations run automatically when the Nest app starts because `migrationsRun: true` is enabled.

You can also run them manually:

```powershell
npm run migration:run
```

Revert the last migration:

```powershell
npm run migration:revert
```

Important:

- Do not use `synchronize: true` in production.
- Keep `OLT_CREDENTIAL_ENCRYPTION_KEY` unchanged after real OLT credentials are saved. Changing it means existing encrypted OLT passwords cannot be decrypted.

## 5. First Login

On first boot, the app creates an organization/admin only if all these are set:

```env
INITIAL_ORG_NAME=My ISP
INITIAL_ORG_SLUG=myisp
INITIAL_ADMIN_NAME=Admin
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=change-this-strong-password
```

Login request:

```http
POST /api/v1/auth/login
Content-Type: application/json
```

```json
{
  "organizationSlug": "myisp",
  "email": "admin@example.com",
  "password": "change-this-strong-password"
}
```

Use the returned access token as:

```http
Authorization: Bearer <accessToken>
```

## 6. Add Multiple OLTs

Create an OLT:

```http
POST /api/v1/olts
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "name": "North POP Huawei",
  "vendor": "huawei",
  "model": "MA5800-X7",
  "managementIp": "172.16.1.10",
  "siteName": "North POP",
  "latitude": "23.0312000",
  "longitude": "72.5701000"
}
```

Valid vendors:

```text
huawei, zte, nokia, vsol, bdcom, syrotech, other
```

Add PON ports to that OLT:

```http
POST /api/v1/olts/{oltId}/pons
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "slot": 1,
  "port": 1,
  "label": "North PON 1"
}
```

List all OLTs:

```http
GET /api/v1/olts
Authorization: Bearer <accessToken>
```

Get all OLT details for the dashboard:

```http
GET /api/v1/olts/details
Authorization: Bearer <accessToken>
```

## 7. Add OLT Credentials

Add a credential set:

```http
POST /api/v1/olts/{oltId}/credentials
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "label": "NOC SSH",
  "protocol": "ssh",
  "port": 22,
  "username": "noc_reader",
  "password": "olt-password",
  "enablePassword": "optional-enable-password"
}
```

Valid protocols:

```text
ssh, telnet, snmp
```

Notes:

- The UI/API does not return stored OLT passwords.
- OLT passwords are encrypted using `OLT_CREDENTIAL_ENCRYPTION_KEY`.
- The local agent can fetch credentials with `x-agent-secret`.

Agent config endpoint:

```http
GET /api/v1/olts/agent/configs/{organizationId}
x-agent-secret: <AGENT_SHARED_SECRET>
```

## 8. Create Customer/CRM Connection

Create one connection with customer, ONU, splitter, and router:

```http
POST /api/v1/crm/connections
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "customer": {
    "accountNo": "C-1001",
    "name": "Rahul Sharma",
    "phone": "+91 98765 41001",
    "address": "Sector 11, Main Road",
    "latitude": "23.0295000",
    "longitude": "72.5714000"
  },
  "onu": {
    "ponId": "<ponId>",
    "serialNumber": "HWTC-A92D10",
    "onuIndex": "0/1/1:12"
  },
  "splitterId": "<splitterId>",
  "router": {
    "label": "Rahul home router",
    "type": "router",
    "brand": "TP-Link",
    "model": "Archer C6",
    "serialNumber": "RTR-1001",
    "managementIp": "10.20.1.11",
    "wifiSsid": "Rahul_Fiber"
  }
}
```

## 9. Backup Database

Docker backup from your host machine:

```powershell
docker compose exec postgres pg_dump -U isp -d isp_monitoring -Fc -f /tmp/isp_monitoring.dump
docker compose cp postgres:/tmp/isp_monitoring.dump .\backups\isp_monitoring.dump
```

Plain SQL backup:

```powershell
docker compose exec postgres pg_dump -U isp -d isp_monitoring -f /tmp/isp_monitoring.sql
docker compose cp postgres:/tmp/isp_monitoring.sql .\backups\isp_monitoring.sql
```

Recommended backup contents:

- PostgreSQL dump
- The exact `.env` file
- Especially `OLT_CREDENTIAL_ENCRYPTION_KEY`

Do not lose `OLT_CREDENTIAL_ENCRYPTION_KEY` if you have saved OLT credentials.

## 10. Restore Database

Copy dump into the container:

```powershell
docker compose cp .\backups\isp_monitoring.dump postgres:/tmp/isp_monitoring.dump
```

Restore:

```powershell
docker compose exec postgres pg_restore -U isp -d isp_monitoring --clean --if-exists /tmp/isp_monitoring.dump
```

Then start/restart the API:

```powershell
docker compose restart api
```

## 11. Common Errors

### Config validation error: required variables missing

Cause: backend did not load `.env`.

Fix:

```powershell
cd Z:\ISP\backend
Copy-Item .env.example .env
```

Then edit `.env`, set all required values, and restart.

### JWT_SECRET is too short

`JWT_SECRET` must be at least 24 characters.

### AGENT_SHARED_SECRET is too short

`AGENT_SHARED_SECRET` must be at least 16 characters.

### OLT_CREDENTIAL_ENCRYPTION_KEY is too short

`OLT_CREDENTIAL_ENCRYPTION_KEY` must be at least 32 characters.

### Docker API cannot connect to database

Inside Docker, use:

```env
DATABASE_HOST=postgres
REDIS_HOST=redis
RABBITMQ_URL=amqp://isp:isp@rabbitmq:5672
```

Running locally without Docker, use:

```env
DATABASE_HOST=localhost
REDIS_HOST=localhost
RABBITMQ_URL=amqp://isp:isp@localhost:5672
```

### TimescaleDB not available

The migrations now work with plain PostgreSQL too. If TimescaleDB is installed, history tables become hypertables. If not installed, they stay normal PostgreSQL tables.

