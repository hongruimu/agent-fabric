#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runtimeRoot = mkdtempSync(join(tmpdir(), 'agent-fabric-runtime-'));
const runtimeSrc = resolve(runtimeRoot, 'src');
const invokedName = basename(process.argv[1] ?? '').replace(/\.js$/, '');
const cliCommand = invokedName === 'agentfabric' ? 'agentfabric' : 'agent-fabric';

try {
  cpSync(resolve(packageRoot, 'src'), runtimeSrc, { recursive: true });
  const result = spawnSync(process.execPath, ['--no-warnings', '--experimental-strip-types', resolve(runtimeSrc, 'cli.ts'), ...process.argv.slice(2)], {
    env: { ...process.env, AGENT_FABRIC_CLI_COMMAND: cliCommand },
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
} finally {
  rmSync(runtimeRoot, { recursive: true, force: true });
}
