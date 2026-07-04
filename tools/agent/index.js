import { exec } from 'child_process';
import fetch from 'node-fetch';
import process from 'process';

const API_BASE = process.env.API_BASE ?? 'http://localhost:4000/api/v1';
const AGENT_SECRET = process.env.AGENT_SHARED_SECRET ?? process.env.AGENT_SECRET;
const ORG_ID = process.env.AGENT_ORG_ID;
const INTERVAL_MS = Number(process.env.AGENT_POLL_INTERVAL_MS ?? 600000);

if (!AGENT_SECRET) {
  console.error('Missing AGENT_SHARED_SECRET env var');
  process.exit(1);
}
if (!ORG_ID) {
  console.error('Missing AGENT_ORG_ID env var');
  process.exit(1);
}

async function fetchConfigs() {
  const url = `${API_BASE}/olts/agent/configs/${ORG_ID}`;
  const res = await fetch(url, { headers: { 'x-agent-secret': AGENT_SECRET } });
  if (!res.ok) throw new Error(`Failed to fetch configs: ${res.status}`);
  return res.json();
}

function runSshCheck(host, port, username, timeout = 10000) {
  return new Promise((resolve) => {
    const cmd = `ssh -o BatchMode=yes -o ConnectTimeout=${Math.ceil(timeout/1000)} -p ${port} ${username}@${host} echo OK`;
    exec(cmd, { timeout: timeout + 2000 }, (err, stdout, stderr) => {
      if (err) return resolve({ ok: false, error: (stderr || err.message).trim() });
      return resolve({ ok: true, output: (stdout || '').trim() });
    });
  });
}

async function postEvent(event) {
  const url = `${API_BASE}/olts/agent/events`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-agent-secret': AGENT_SECRET },
    body: JSON.stringify(event),
  });
  if (!res.ok) console.warn('Failed to post event', await res.text());
}

async function pollOnce() {
  try {
    const configs = await fetchConfigs();
    for (const cfg of configs) {
      const host = cfg.managementIp;
      const port = cfg.port ?? (cfg.protocol === 'telnet' ? 23 : 22);
      const username = cfg.username;
      const orgId = cfg.organizationId;
      const oltId = cfg.oltId;

      console.log(`Checking ${host}:${port} (${username})`);
      const r = await runSshCheck(host, port, username, 10000);
      if (r.ok) {
        console.log(`Auth OK for ${host}`);
        await postEvent({
          organizationId: orgId,
          oltId,
          type: 'credential_auth_ok',
          title: `Agent SSH auth OK`,
          message: `SSH auth OK for ${username}@${host}`,
          happenedAt: new Date().toISOString(),
          context: { username },
        });
      } else {
        console.log(`Auth failed for ${host}: ${r.error}`);
        await postEvent({
          organizationId: orgId,
          oltId,
          type: 'credential_auth_failed',
          title: `Agent SSH auth failed`,
          message: r.error?.toString?.() ?? String(r.error),
          happenedAt: new Date().toISOString(),
          context: { username },
        });
      }
    }
  } catch (err) {
    console.error('Polling error', err);
  }
}

async function main() {
  console.log('Agent starting, polling every', INTERVAL_MS, 'ms');
  await pollOnce();
  setInterval(() => void pollOnce(), INTERVAL_MS);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
