Agent

This lightweight agent polls the backend for OLT configs and attempts an SSH connection to each OLT, posting credential auth events back to the API.

Required environment variables:

- `API_BASE` (optional, default `http://localhost:4000/api/v1`)
- `AGENT_SHARED_SECRET` (must match backend `AGENT_SHARED_SECRET`)
- `AGENT_ORG_ID` (organization UUID to fetch configs for)
- `AGENT_POLL_INTERVAL_MS` (optional, poll interval)

Run locally:

```
cd tools/agent
npm ci
AGENT_SHARED_SECRET=MyAgentSecret12345 AGENT_ORG_ID=8aa3097b-0f08-42cd-988a-11787dfc42dd node index.js
```

Run in Docker (example):

```
docker run --rm -e API_BASE=http://your-backend:4000/api/v1 -e AGENT_SHARED_SECRET=MyAgentSecret12345 -e AGENT_ORG_ID=... --network host node:22-alpine sh -c "apk add --no-cache openssh-client nodejs npm && npm i node-fetch@3 && node /agent/index.js"
```

Notes
- This agent is intentionally minimal: it only checks SSH connectivity and posts credential auth events. Implementing vendor-specific parsing (ONU, PON discovery) is a follow-up step.
- Run the agent on a host that can reach your OLT(s) (same LAN or VPN). Do not run it on a network that can't reach the OLT.
