# ISP Monitoring Backend - Quick Start Guide

## Prerequisites

- Docker Desktop (for infrastructure services: PostgreSQL, Redis, RabbitMQ)
- Node.js v22+
- npm

## Starting Everything

### Step 1: Start Docker Infrastructure Services

```powershell
cd Z:\ISP\backend
docker compose up -d postgres redis rabbitmq
```

Wait for all services to be healthy (~10-15 seconds):
```powershell
docker ps --format "table {{.Names}}\t{{.Status}}"
```

Expected output:
```
NAME                      STATUS
backend-postgres-1        Up X seconds (healthy)
backend-redis-1           Up X seconds (healthy)
backend-rabbitmq-1        Up X seconds (healthy)
```

### Step 2: Start Backend Server

In a **new terminal**, navigate to backend and start:

```powershell
Push-Location Z:\ISP\backend
npm start
```

Or run node directly:
```powershell
node Z:\ISP\backend\dist\main.js
```

The backend will start on **port 4000**.

Wait for initialization logs to complete (you should see):
```
[Nest] XXXX - ... Nest application successfully started +XXXms
```

### Step 3: Verify Everything is Running

Test the health endpoint:
```powershell
curl.exe -sS http://127.0.0.1:4000/api/v1/health
```

Expected response:
```json
{"status":"ok","service":"isp-monitoring-backend","timestamp":"2026-07-17T19:32:44.521Z"}
```

## Available Endpoints

### Bootstrap (Dev-Only, No Auth Required)

**Health Check:**
```
GET http://127.0.0.1:4000/api/v1/health
```

**Bootstrap OLT Details:**
```
GET http://127.0.0.1:4000/api/v1/olts/bootstrap/details
```

**Bootstrap OLT Sync:**
```
GET http://127.0.0.1:4000/api/v1/olts/bootstrap/sync
```
- Returns HTTP 200 with OLT details
- Attempts to connect to OLT at `INITIAL_OLT_MANAGEMENT_IP` (default: `172.18.34.207:22`)
- Gracefully handles SSH connection failures

### Full Response Examples

**Bootstrap Sync Response (HTTP 200):**
```json
[{
  "olt": {
    "id": "d354deb1-77dd-48eb-b483-9a642852d766",
    "name": "VSOL Local OLT",
    "vendor": "vsol",
    "model": "VSOL",
    "managementIp": "172.18.34.207",
    "isActive": true,
    "metadata": { ... }
  },
  "credentials": [ ... ],
  "pons": [ ... ],
  "onusConnection": [ ... ]
}]
```

## Configuration

Backend configuration is loaded from `.env` file:

**Key Variables:**
- `PORT=4000` - Backend server port
- `DATABASE_HOST=127.0.0.1` - PostgreSQL host
- `DATABASE_PORT=5432` - PostgreSQL port
- `REDIS_HOST=127.0.0.1` - Redis host
- `INITIAL_OLT_MANAGEMENT_IP=172.18.34.207` - OLT management IP
- `INITIAL_OLT_PORT=22` - OLT SSH port
- `INITIAL_OLT_USERNAME=admin` - OLT SSH username
- `INITIAL_OLT_PASSWORD=Nexus@help24` - OLT SSH password

## Troubleshooting

### Port 4000 Already in Use

Kill the process holding port 4000:
```powershell
Get-NetTCPConnection -LocalPort 4000 -ErrorAction SilentlyContinue | 
  Select-Object -ExpandProperty OwningProcess -Unique | 
  ForEach-Object { Stop-Process -Id $_ -Force }
```

Then restart backend.

### Docker Services Not Running

Ensure Docker Desktop is running, then:
```powershell
docker compose down
docker compose up -d postgres redis rabbitmq
```

### Database Connection Issues

Check if PostgreSQL is ready:
```powershell
docker logs backend-postgres-1
```

Wait for "database system is ready to accept connections" message.

### OLT Not Reachable

The bootstrap/sync endpoint gracefully handles OLT connection failures. If you see:
- `HTTP 200` → Bootstrap successful (OLT reachable or not, endpoint still returns OLT details)
- Metadata may show last successful sync data or empty if first run

The OLT at `172.18.34.207:22` must be reachable for live sync to work. Verify:
```powershell
Test-NetConnection 172.18.34.207 -Port 22
```

## Stopping Services

### Stop Backend
Press `Ctrl+C` in the terminal where backend is running.

### Stop Docker Services
```powershell
cd Z:\ISP\backend
docker compose down
```

## Quick Start Script

Save as `start-all.ps1`:
```powershell
# Start Docker services
Write-Host "Starting Docker services..." -ForegroundColor Green
cd Z:\ISP\backend
docker compose up -d postgres redis rabbitmq
Start-Sleep -Seconds 10

# Start backend
Write-Host "Starting backend..." -ForegroundColor Green
Push-Location Z:\ISP\backend
npm start
```

Run with:
```powershell
& .\start-all.ps1
```

## System Status Checks

**Check all containers:**
```powershell
docker ps
```

**Check backend logs:**
```powershell
# Already displayed if running in current terminal
# Or check Docker container:
docker logs -f backend-api-1 2>/dev/null || echo "Backend not in Docker"
```

**Check services are responding:**
```powershell
# PostgreSQL
docker exec backend-postgres-1 pg_isready -U isp

# Redis
docker exec backend-redis-1 redis-cli ping

# RabbitMQ
docker exec backend-rabbitmq-1 rabbitmq-diagnostics ping
```

## Next Steps

1. ✅ Backend running on `http://127.0.0.1:4000`
2. ✅ Bootstrap endpoints available without authentication
3. ✅ OLT automatically provisioned from environment variables
4. 🔄 Frontend development server (in `frontend/` directory)
5. 🔄 Connect OLT for live polling (if reachable at `172.18.34.207:22`)
