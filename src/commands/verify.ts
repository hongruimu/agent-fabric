import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readRegistry } from '../core/config.ts';
import { collectDoctorReport } from '../core/doctor.ts';
import { expandRuntime, renderRuntimeFiles } from '../runtimes/index.ts';
import type { ParsedArgs } from '../types.ts';

export function verifyRuntime(args: ParsedArgs): void {
  if (args.list) {
    printVerificationSuite(args);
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
  const target = args.target ?? '.';
  const runtime = args.runtime ?? 'all';
  console.log(`agent-fabric doctor --target ${target}`);
  console.log(`runtime drift check --runtime ${runtime} --target ${target}`);
}
