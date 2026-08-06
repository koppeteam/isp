import { createRequire } from 'module';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { OltConnectionProfile } from './olt-polling.types';
// import { parseOnuState } from '../../../parser/onuParser/parseOnuState'
interface SshExecStream {
  on(event: 'close', listener: (code: number | null) => void): SshExecStream;
  on(event: 'data', listener: (data: Buffer) => void): SshExecStream;
  off(event: 'close', listener: (code: number | null) => void): SshExecStream;
  off(event: 'data', listener: (data: Buffer) => void): SshExecStream;
  write(chunk: string, callback?: () => void): void;
  end(chunk?: string): void;
  stderr?: { on(event: 'data', listener: (data: Buffer) => void): void };
}

interface SshClient {
  on(event: 'ready', listener: () => void): SshClient;
  on(event: 'error', listener: (error: Error) => void): SshClient;
  connect(options: Record<string, unknown>): void;
  exec(command: string, callback: (error: Error | undefined, stream: SshExecStream) => void): void;
  shell(callback: (error: Error | undefined, stream: SshExecStream) => void): void;
  end(): void;
}

type SshClientConstructor = new () => SshClient;
type OnuInfo = {
  onuIndex: string;
  slot: number;
  pon: number;
  onu: number;
  model: string;
  profile: string;
  mode: string;
  serialNumber: string;
};



const DEFAULT_PROMPT_TIMEOUT_MS = 30_000;
const DEFAULT_CONFIG_COMMAND_TIMEOUT_MS = 4_000;
const SSH_RETRY_DELAY_MS = 1_500;
const MAX_SSH_ATTEMPTS = 2;
const CONFIG_COMMAND_BATCH_SIZE = 20;
const CONFIG_COMMAND_FILE = 'ShowCommands.txt';

function normalizeShellOutput(output: string) {
  return output.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '');
}

async function retrySshOperation<T>(operation: () => Promise<T>, attempts = MAX_SSH_ATTEMPTS): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts) break;
      await new Promise((resolve) => setTimeout(resolve, SSH_RETRY_DELAY_MS));
    }
  }
  throw lastError;
}

function parseOpticalInfo(output: string) {
  const result: Record<string, string | number> = {};

  const keyMap: Record<string, string> = {
    "Alarm": "alarm",
    "Piggyback DBA rpt mode": "piggybackDbaRptMode",
    "Rx optical level(ONU)": "rxOpticalLevelOnu",
    "Rx optical level(OLT)": "rxOpticalLevelOlt",
    "Lower rx optical threshold": "lowerRxOpticalThreshold",
    "Upper rx optical threshold": "upperRxOpticalThreshold",
    "Tx optical level": "txOpticalLevel",
    "Lower tx optical threshold": "lowerTxOpticalThreshold",
    "Upper tx optical threshold": "upperTxOpticalThreshold",
    "ONU response time": "onuResponseTime",
    "Power feed voltage": "powerFeedVoltage",
    "Laser bias current": "laserBiasCurrent",
    "Temperature": "temperature",
  };

  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^(.+?)\s*:\s*(.+)$/);
    if (!match) continue;

    const [, key, value] = match;

    const mappedKey = keyMap[key.trim()];
    if (!mappedKey) continue;

    // Extract numeric value if present
    const numeric = value.match(/^-?\d+(\.\d+)?/);

    result[mappedKey] = numeric
      ? Number(numeric[0])
      : value.trim();
  }

  return result;
}

function parseOnuDistance(output: string) {
  const match = output.match(/onu\s+\d+\s+Distance:\s*(\d+)\s*m/i);

  return {
    distance: match ? Number(match[1]) : null,
  };
}

export function loadConfigCommandList(): string[] {
  const candidates = [
    join(process.cwd(), 'src', 'modules', 'olts', 'polling', CONFIG_COMMAND_FILE),
    join(__dirname, CONFIG_COMMAND_FILE),
    join(__dirname, '..', '..', 'src', 'modules', 'olts', 'polling', CONFIG_COMMAND_FILE),
  ];

  const filePath = candidates.find((candidate) => existsSync(candidate));
  if (!filePath) {
    return ['show onu info'];
  }

  const content = readFileSync(filePath, 'utf8');
  const commands = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.startsWith('show'))
    .map((line) => line.replace(/\s+/g, ' '));

  const essentialCommands = ['show onu info', 'show onu state', 'show onu information', 'show interface vlan', 'show running-config', 'show vlan all'];
  return [...new Set([...essentialCommands, ...commands])];
}

export async function runSshCommands(
  profile: OltConnectionProfile,
  commands: string[],
) {
  const require = createRequire(__filename);
  let Client: SshClientConstructor;
  try {
    ({ Client } = require('ssh2') as { Client: SshClientConstructor });
  } catch {
    throw new Error('Missing SSH client dependency. Run npm install in backend so the ssh2 package is available.');
  }

  if (profile.enablePassword) {
    return retrySshOperation(() => runSshCommandsShell(Client, profile, commands));
  }

  return retrySshOperation(async () => {
    const client = await connect(Client, profile);
    const outputs: any = {};

    try {
      for (const command of commands) {
        outputs[command] = await execCommand(client, command);
      }
    } finally {
      client.end();
    }

    return outputs;
  });
}

export async function runSshConfigCommands(profile: OltConnectionProfile) {
  const require = createRequire(__filename);
  let Client: SshClientConstructor;
  try {
    ({ Client } = require('ssh2') as { Client: SshClientConstructor });
  } catch {
    throw new Error('Missing SSH client dependency. Run npm install in backend so the ssh2 package is available.');
  }

  const commands = loadConfigCommandList();
  return retrySshOperation(async () => {
    const client = await connect(Client, profile);
    try {
      const stream = await openShell(client);
      try {
        await waitForPattern(stream, /[#>]\s*$/);
        if (profile.enablePassword) {
          await sendLine(stream, 'enable');
          await waitForPattern(stream, /[Pp]assword:\s*$/);
          await sendLine(stream, profile.enablePassword);
          await waitForPattern(stream, /[#>]\s*$/);
        }
        await sendLine(stream, 'terminal length 0');
        await waitForPattern(stream, /[#>]\s*$/);
        await sendLine(stream, 'configure terminal');
        await waitForPattern(stream, /\(config[^\)]*\)#\s*$|#\s*$/);

        const results: any = {};
        const batches = [] as string[][];
        for (let index = 0; index < commands.length; index += CONFIG_COMMAND_BATCH_SIZE) {
          batches.push(commands.slice(index, index + CONFIG_COMMAND_BATCH_SIZE));
        }

        for (const batch of batches) {
          for (const command of batch) {
            try {
              results[command] = await execShellCommand(stream, command, `__CONFIG_COMMAND_END_${Date.now()}_${Math.random().toString(36).slice(2)}__`, DEFAULT_CONFIG_COMMAND_TIMEOUT_MS);
            } catch (error) {
              results[command] = `ERROR: ${error instanceof Error ? error.message : String(error)}`;
            }
          }
        }

        return { ConfigCommand: results };
      } finally {
        stream.end('end\nexit\n');
      }
    } finally {
      client.end();
    }
  });
}


export async function runSshConfigCommandsONUDetails(profile: OltConnectionProfile, onuInfo: any) {
  const require = createRequire(__filename);
  let Client: SshClientConstructor;
  try {
    ({ Client } = require('ssh2') as { Client: SshClientConstructor });
  } catch {
    throw new Error('Missing SSH client dependency. Run npm install in backend so the ssh2 package is available.');
  }

  return retrySshOperation(async () => {
    const client = await connect(Client, profile);
    try {
      const stream = await openShell(client);
      try {
        await waitForPattern(stream, /[#>]\s*$/);
        if (profile.enablePassword) {
          await sendLine(stream, 'enable');
          await waitForPattern(stream, /[Pp]assword:\s*$/);
          await sendLine(stream, profile.enablePassword);
          await waitForPattern(stream, /[#>]\s*$/);
        }
        await sendLine(stream, 'terminal length 0');
        await waitForPattern(stream, /[#>]\s*$/);
        await sendLine(stream, 'configure terminal');
        await waitForPattern(stream, /\(config[^\)]*\)#\s*$|#\s*$/);

        const grouped = new Map<string, OnuInfo[]>();
        for (const onu of onuInfo) {
          const key = `${onu.slot}/${onu.pon}`;
          if (!grouped.has(key)) {
            grouped.set(key, []);
          }
          grouped.get(key)!.push(onu);
        }

        const results = [];
        for (const [, onus] of grouped) {
          const { slot, pon } = onus[0];

          await sendLine(stream, `interface gpon ${slot}/${pon}`);
          await waitForPattern(stream, /\(config-pon.*\)#\s*$/);

          for (const onu of onus) {
            await sendLine(stream, `show onu ${onu.onu} optical_info`);
            const opticalInfo = await waitForPattern(stream, /\(config-pon.*\)#\s*$/);

            await sendLine(stream, `show onu ${onu.onu} distance`);
            const distance = await waitForPattern(stream, /\(config-pon.*\)#\s*$/);

            results.push({
              onuIndex: onu.onuIndex,
              slot,
              pon,
              onu: onu.onu,
              opticalInfo: parseOpticalInfo(opticalInfo),
              distance: parseOnuDistance(distance),
            });
          }

          await sendLine(stream, 'exit');
          await waitForPattern(stream, /\(config[^\)]*\)#\s*$|#\s*$/);
        }

        return results;
      } finally {
        stream.end('end\nexit\n');
      }
    } finally {
      client.end();
    }
  });
}
async function runSshCommandsShell(Client: SshClientConstructor, profile: OltConnectionProfile, commands: string[]) {
  const client = await connect(Client, profile);
  const outputs: any = {};

  try {
    const stream = await openShell(client);
    try {
      await waitForPattern(stream, /[#>]\s*$/);
      await sendLine(stream, 'enable');
      await waitForPattern(stream, /[Pp]assword:\s*$/);
      await sendLine(stream, profile.enablePassword!);
      await waitForPattern(stream, /[#>]\s*$/);
      await sendLine(stream, 'terminal length 0');
      await waitForPattern(stream, /[#>]\s*$/);

      for (const [index, command] of commands.entries()) {
        const marker = `__COMMAND_END_${Date.now()}_${index}__`;
        outputs[command] = await execShellCommand(stream, command, marker);
      }
    } finally {
      stream.end('exit\n');
    }
  } finally {
    client.end();
  }

  return outputs;
}

function openShell(client: SshClient) {
  return new Promise<SshExecStream>((resolve, reject) => {
    client.shell((error, stream) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(stream);
    });
  });
}

function waitForPattern(stream: SshExecStream, pattern: RegExp, timeout = DEFAULT_PROMPT_TIMEOUT_MS) {
  return new Promise<string>((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      stream.off('data', onData);
      reject(new Error(`SSH shell timed out waiting for pattern ${pattern}`));
    }, timeout);

    const onData = (data: Buffer) => {
      buffer += data.toString('utf8');
      const normalized = normalizeShellOutput(buffer);
      if (pattern.test(normalized)) {
        clearTimeout(timer);
        stream.off('data', onData);
        resolve(buffer);
      }
    };

    stream.on('data', onData);
  });
}

function sendLine(stream: SshExecStream, command: string) {
  return new Promise<void>((resolve) => {
    stream.write(`${command}\n`, () => resolve());
  });
}

function execShellCommand(stream: SshExecStream, command: string, marker: string, timeoutMs = 15_000) {
  return new Promise<string>((resolve, reject) => {
    let buffer = '';
    const markerLine = `echo ${marker}`;
    const timer = setTimeout(() => {
      stream.off('data', onData);
      reject(new Error(`SSH command timed out after ${timeoutMs}ms: ${command}`));
    }, timeoutMs);

    const onData = (data: Buffer) => {
      const chunk = data.toString('utf8');
      buffer += chunk;
      if (buffer.includes(marker)) {
        clearTimeout(timer);
        stream.off('data', onData);
        resolve(buffer.replace(marker, '').replace(/\r/g, '').trim());
      }
    };

    stream.on('data', onData);
    stream.write(`${command}\n${markerLine}\n`);
  });
}

function connect(Client: SshClientConstructor, profile: OltConnectionProfile) {
  return new Promise<SshClient>((resolve, reject) => {
    const client = new Client();
    client
      .on('ready', () => resolve(client))
      .on('error', reject)
      .connect({
        host: profile.host,
        port: profile.port,
        username: profile.username,
        password: profile.password,
        readyTimeout: 15_000,
        keepaliveInterval: 10_000,
        algorithms: {
          serverHostKey: ['ssh-rsa', 'ssh-dss', 'rsa-sha2-512', 'rsa-sha2-256'],
        },
      });
  });
}

function execCommand(client: SshClient, command: string) {
  return new Promise<string>((resolve, reject) => {
    client.exec(command, (error, stream) => {
      if (error) {
        reject(error);
        return;
      }

      const chunks: Buffer[] = [];
      const errors: Buffer[] = [];
      stream
        .on('data', (data) => chunks.push(Buffer.from(data)))
        .on('close', (code) => {
          const output = Buffer.concat(chunks).toString('utf8');
          const stderr = Buffer.concat(errors).toString('utf8');
          if (code && code !== 0 && !output.trim()) {
            reject(new Error(stderr || `OLT command failed with exit code ${code}: ${command}`));
            return;
          }
          resolve([output, stderr].filter(Boolean).join('\n'));
        });
      stream.stderr?.on('data', (data) => errors.push(Buffer.from(data)));
    });
  });
}
