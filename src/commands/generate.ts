import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readRegistry } from '../core/config.ts';
import { fail } from '../core/errors.ts';
import { expandRuntime, renderSelectedRuntimeFiles, writeRuntime } from '../runtimes/index.ts';
import type { ParsedArgs, Registry, Runtime } from '../types.ts';

export function generateRuntime(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
  const registry = readRegistry(target);

  if (args.agent && runtime !== 'claude') {
    fail('--agent is only supported for claude runtime');
  }

  if (args.stdout && args.check) {
    fail('--stdout and --check cannot be used together');
  }

  if (args.check) {
    checkRuntimeDrift(target, registry, runtime, args.agent);
    return;
  }

  if (args.stdout) {
    const files = renderSelectedRuntimeFiles(registry, runtime, args.agent);
    for (const [_path, content] of files) {
      writeStdout(content);
    }
    return;
  }

  for (const selectedRuntime of expandRuntime(runtime)) {
    writeRuntime(target, registry, selectedRuntime, args.agent);
  }
}

function checkRuntimeDrift(target: string, registry: Registry, runtime: Runtime, agent?: string): void {
  const drift: string[] = [];
  const files = renderSelectedRuntimeFiles(registry, runtime ?? 'all', agent);
  for (const [path, expected] of files) {
    const absolutePath = join(target, path);
    if (!existsSync(absolutePath) || readFileSync(absolutePath, 'utf8') !== expected) {
      drift.push(path);
      continue;
    }
    console.log(`OK ${path}`);
  }

  if (drift.length > 0) {
    for (const path of drift) {
      console.error(`DRIFT ${path}`);
    }
    process.exit(1);
  }
}

function writeStdout(content: string): void {
  process.stdout.write(content);
  if (!content.endsWith('\n')) process.stdout.write('\n');
}
