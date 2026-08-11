import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { readRegistry } from '../core/config.ts';
import { collectDoctorReport } from '../core/doctor.ts';
import { expandRuntime, renderRuntimeFiles } from '../runtimes/index.ts';
import type { ParsedArgs, VerificationSuiteConfig } from '../types.ts';

export function verifyRuntime(args: ParsedArgs): void {
  if (args.list) {
    printVerificationSuite(args);
    return;
  }

  if (args.suite) {
    runVerificationSuite(args);
    return;
  }

  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
  const doctorReport = collectDoctorReport(target);
  if (doctorReport.errors.length > 0) {
    for (const error of doctorReport.errors) {
      console.error(`ERROR ${error}`);
    }
    process.exit(1);
  }

  const registry = readRegistry(target);
  const drift: string[] = [];

  for (const selectedRuntime of expandRuntime(runtime)) {
    for (const [path, expected] of renderRuntimeFiles(registry, selectedRuntime)) {
      const absolutePath = join(target, path);
      if (!existsSync(absolutePath) || readFileSync(absolutePath, 'utf8') !== expected) {
        drift.push(path);
      }
    }
  }

  if (drift.length > 0) {
    for (const path of drift) {
      console.error(`DRIFT ${path}`);
    }
    process.exit(1);
  }

  for (const path of doctorReport.ok) {
    console.log(`OK ${path}`);
  }
  for (const selectedRuntime of expandRuntime(runtime)) {
    for (const [path] of renderRuntimeFiles(registry, selectedRuntime)) {
      console.log(`OK ${path}`);
    }
  }
}

function printVerificationSuite(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
  console.log(`agent-fabric doctor --target ${target}`);
  console.log(`runtime drift check --runtime ${runtime} --target ${target}`);
  for (const command of readVerificationSuite(target).commands) {
    const description = command.description ? ` - ${command.description}` : '';
    console.log(`${command.id}: ${command.command}${description}`);
  }
}

function runVerificationSuite(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const suite = readVerificationSuite(target);

  for (const command of suite.commands) {
    console.log(`==> ${command.id}`);
    const result = spawnSync(command.command, {
      cwd: target,
      encoding: 'utf8',
      shell: true,
    });
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.status !== 0) {
      process.exit(result.status ?? 1);
    }
  }
}

function readVerificationSuite(target: string): VerificationSuiteConfig {
  const path = join(target, 'agent-workflow/verification.json');
  if (!existsSync(path)) return { commands: [] };
  return JSON.parse(readFileSync(path, 'utf8')) as VerificationSuiteConfig;
}
