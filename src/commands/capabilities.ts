import { existsSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fail } from '../core/errors.ts';
import type { ParsedArgs, Runtime, WorkflowCapabilitiesConfig, WorkflowCapabilityConfig } from '../types.ts';
import { readJson } from '../core/files.ts';

export function capabilitiesCommand(args: ParsedArgs): void {
  if (args.subcommand !== 'provision') {
    fail('Usage: agent-fabric capabilities provision --target <dir> [--runtime claude|codex|gemini|all] [--list]');
  }
  provisionCapabilities(args);
}

function provisionCapabilities(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
  const capabilitiesPath = join(target, 'agent-workflow/capabilities.json');
  if (!existsSync(capabilitiesPath)) {
    fail('agent-workflow/capabilities.json does not exist; run agent-fabric init first');
  }
  const config = readJson<WorkflowCapabilitiesConfig>(capabilitiesPath);
  const capabilities = selectCapabilities(config.capabilities, runtime);

  if (capabilities.length === 0) {
    console.log(`No capabilities matched runtime ${runtime}`);
    return;
  }

  for (const capability of capabilities) {
    const commands = capabilityCommands(capability);
    if (commands.length === 0) {
      fail(`${capability.id} has no installCommand or updateCommand`);
    }

    if (args.list) {
      console.log(`${capability.id}: ${commands.join(' && ')}`);
      continue;
    }

    console.log(`==> ${capability.id}`);
    for (const command of commands) {
      console.log(`$ ${command}`);
      const result = spawnSync(command, {
        cwd: target,
        encoding: 'utf8',
        shell: true,
        stdio: 'inherit',
      });
      if (result.error) throw result.error;
      if (result.status !== 0) {
        fail(`${capability.id} command failed with exit code ${result.status}: ${command}`);
      }
    }

    for (const skillPath of capability.skillPaths ?? []) {
      if (!pathPatternExists(target, skillPath)) {
        fail(`${capability.id} did not produce expected path: ${skillPath}`);
      }
      console.log(`OK ${skillPath}`);
    }
  }
}

function selectCapabilities(capabilities: WorkflowCapabilityConfig[], runtime: Runtime): WorkflowCapabilityConfig[] {
  if (runtime === 'all') return capabilities;
  return capabilities.filter((capability) => !capability.runtimes || capability.runtimes.includes(runtime));
}

function capabilityCommands(capability: WorkflowCapabilityConfig): string[] {
  return [capability.installCommand, capability.updateCommand].filter((command): command is string => Boolean(command));
}

function pathPatternExists(target: string, pattern: string): boolean {
  if (!pattern.includes('*')) return existsSync(join(target, pattern));
  return matchParts(target, pattern.split('/'), 0);
}

function matchParts(base: string, parts: string[], index: number): boolean {
  if (index >= parts.length) return existsSync(base);
  const part = parts[index];
  if (!part.includes('*')) return matchParts(join(base, part), parts, index + 1);
  if (!existsSync(base) || !statSync(base).isDirectory()) return false;
  const expression = new RegExp(`^${part.split('*').map(escapeRegExp).join('.*')}$`);
  return readdirSync(base).some((entry) => expression.test(entry) && matchParts(join(base, entry), parts, index + 1));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
