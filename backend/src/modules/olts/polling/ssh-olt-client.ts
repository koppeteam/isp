import { createRequire } from 'module';
import { OltConnectionProfile } from './olt-polling.types';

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

export async function runSshCommands(profile: OltConnectionProfile, commands: string[]) {
  const require = createRequire(__filename);
  let Client: SshClientConstructor;
  try {
    ({ Client } = require('ssh2') as { Client: SshClientConstructor });
  } catch {
    throw new Error('Missing SSH client dependency. Run npm install in backend so the ssh2 package is available.');
  }

  if (profile.enablePassword) {
    return runSshCommandsShell(Client, profile, commands);
  }

  const client = await connect(Client, profile);
  const outputs: Record<string, string> = {};
  try {
    for (const command of commands) {
      outputs[command] = await execCommand(client, command);
    }
  } finally {
    client.end();
  }
  return outputs;
}

async function runSshCommandsShell(Client: SshClientConstructor, profile: OltConnectionProfile, commands: string[]) {
  const client = await connect(Client, profile);
  const outputs: Record<string, string> = {};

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

function waitForPattern(stream: SshExecStream, pattern: RegExp, timeout = 15000) {
  return new Promise<string>((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      stream.off('data', onData);
      reject(new Error(`SSH shell timed out waiting for pattern ${pattern}`));
    }, timeout);

    const onData = (data: Buffer) => {
      buffer += data.toString('utf8');
      if (pattern.test(buffer)) {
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

function execShellCommand(stream: SshExecStream, command: string, marker: string) {
  return new Promise<string>((resolve, reject) => {
    let buffer = '';
    const markerLine = `echo ${marker}`;

    const onData = (data: Buffer) => {
      const chunk = data.toString('utf8');
      buffer += chunk;
      if (buffer.includes(marker)) {
        stream.off('data', onData);
        resolve(buffer.replace(marker, '').replace(/\r/g, ''));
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
