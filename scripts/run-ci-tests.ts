import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const TSX_BIN = path.resolve(
  ROOT_DIR,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsx.cmd' : 'tsx'
);

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('Unable to allocate an ephemeral localhost port')));
        return;
      }
      const { port } = address;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

async function waitForServerReady(baseUrl: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1000) });
      await resp.body?.cancel().catch(() => {});
      if (resp.status >= 200 && resp.status < 500) {
        return;
      }
    } catch {
      // Server still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for temporary test server at ${baseUrl}`);
}

function stopChildProcess(child: ChildProcess | null): Promise<void> {
  if (!child || child.exitCode !== null || child.killed) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const forceTimer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore kill race
      }
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(forceTimer);
      resolve();
    });
    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(forceTimer);
      resolve();
    }
  });
}

async function main(): Promise<void> {
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const hasDistBuild = fs.existsSync(path.resolve(ROOT_DIR, 'dist', 'index.html'));

  let serverProc: ChildProcess | null = null;
  let shuttingDown = false;

  const cleanup = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await stopChildProcess(serverProc);
  };

  process.on('SIGINT', () => {
    void cleanup().finally(() => process.exit(130));
  });
  process.on('SIGTERM', () => {
    void cleanup().finally(() => process.exit(143));
  });

  try {
    serverProc = spawn(TSX_BIN, ['server.ts'], {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        PORT: String(port),
        NODE_ENV: hasDistBuild ? 'production' : 'development',
        DISABLE_HMR: 'true',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let serverStderr = '';
    serverProc.stderr?.on('data', (chunk: Buffer) => {
      serverStderr += chunk.toString('utf8');
      if (serverStderr.length > 4000) {
        serverStderr = serverStderr.slice(-4000);
      }
    });

    const earlyExit = new Promise<never>((_, reject) => {
      serverProc?.once('exit', (code) => {
        reject(new Error(`Temporary server exited early (code=${code ?? 'null'}): ${serverStderr.trim()}`));
      });
    });

    await Promise.race([waitForServerReady(baseUrl, 15_000), earlyExit]);

    const testFiles = fs
      .readdirSync(path.resolve(ROOT_DIR, 'tests'))
      .filter((name) => name.endsWith('.test.ts'))
      .sort()
      .map((name) => path.join('tests', name));

    const exitCode = await new Promise<number>((resolve, reject) => {
      const testProc = spawn(TSX_BIN, ['--test', ...testFiles], {
        cwd: ROOT_DIR,
        env: {
          ...process.env,
          TEST_SERVER_URL: baseUrl,
        },
        stdio: 'inherit',
      });
      testProc.on('error', reject);
      testProc.on('exit', (code) => resolve(code ?? 1));
    });

    await cleanup();
    process.exit(exitCode);
  } catch (err) {
    await cleanup();
    console.error('[test:ci] Failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

void main();
