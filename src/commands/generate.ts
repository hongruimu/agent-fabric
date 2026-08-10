import { resolve } from 'node:path';
import { readRegistry } from '../core/config.ts';
import { fail } from '../core/errors.ts';
import { expandRuntime, renderSelectedRuntimeFiles, writeRuntime } from '../runtimes/index.ts';
import type { ParsedArgs } from '../types.ts';

export function generateRuntime(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
  const registry = readRegistry(target);

  if (args.agent && runtime !== 'claude') {
    fail('--agent is only supported for claude runtime');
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

function writeStdout(content: string): void {
  process.stdout.write(content);
  if (!content.endsWith('\n')) process.stdout.write('\n');
}
