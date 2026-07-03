# ISP Monitoring Frontend

Modern React dashboard for the realtime ISP monitoring SaaS.

## Screens

- Live ONU status with search and status filters
- Wire down, power off, inactive, and high power-loss summaries
- Customer map with color-coded service status
- Fiber route mapping with joint box, loop, and splitter markers
- RX power history chart for the selected ONU
- RADIUS last-session context
- OLT access panel for per-network credentials, OLT-side users, and event timing
- Field team troubleshooting panel with next-action hints
- Active alarm list

## Run

```bash
cp .env.example .env
npm install
npm run dev
```

The app runs on `http://localhost:3000` and proxies API calls to the backend at `http://localhost:4000`.

If the backend is not running yet, the UI uses realistic demo data so the workflow can still be reviewed.

## Backend Auth

After logging in through the backend, store the JWT in local storage as:

```text
isp_access_token
```

The app will use it for API calls and realtime Socket.IO events.
