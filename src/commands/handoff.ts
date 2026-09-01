import { resolve } from 'node:path';
import { fail } from '../core/errors.ts';
import { collectHandoffCompleteReport, collectHandoffStartReport, isSafeHandoffId } from '../core/handoff.ts';
import type { ParsedArgs } from '../types.ts';

export function handoffCommand(args: ParsedArgs): void {
  if (args.subcommand !== 'start' && args.subcommand !== 'complete') {
    fail('handoff requires subcommand: start or complete');
  }
  if (args.subcommand === 'complete' && !args.check) {
    fail('handoff complete currently supports --check only');
  }
  if (args.subcommand === 'complete' && args.write) {
    fail('handoff complete does not support --write');
  }
  if (args.subcommand === 'start' && args.check === args.write) {
    fail('handoff start requires exactly one of --check or --write');
  }

  const change = args.change ?? fail(`--change is required for handoff ${args.subcommand}`);
  const phase = args.phase ?? fail(`--phase is required for handoff ${args.subcommand}`);
  if (!isSafeHandoffId(change)) fail('--change must be a safe change id');
  if (!isSafeHandoffId(phase)) fail('--phase must be a safe phase id');

  const target = resolve(args.target ?? '.');
  const report = args.subcommand === 'start'
    ? collectHandoffStartReport(target, change, phase, args.write ? 'write' : 'check')
    : collectHandoffCompleteReport(target, change, phase);
  if (report.errors.length > 0) {
    for (const error of report.errors) {
      console.error(`ERROR ${error}`);
    }
    process.exit(1);
  }

  for (const ok of report.ok) {
    console.log(`OK ${ok}`);
  }
}
