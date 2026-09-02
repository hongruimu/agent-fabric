import { resolve } from 'node:path';
import { fail } from '../core/errors.ts';
import { collectHandoffArchiveReport, collectHandoffCompleteReport, collectHandoffReadyReport, collectHandoffStartReport, isSafeArchivePath, isSafeHandoffId } from '../core/handoff.ts';
import type { ParsedArgs } from '../types.ts';

export function handoffCommand(args: ParsedArgs): void {
  if (args.subcommand !== 'start' && args.subcommand !== 'ready' && args.subcommand !== 'complete' && args.subcommand !== 'archive') {
    fail('handoff requires subcommand: start, ready, complete, or archive');
  }
  if (args.subcommand === 'ready' && !args.check) {
    fail('handoff ready requires --check');
  }
  if (args.subcommand === 'ready' && args.write) {
    fail('handoff ready does not support --write');
  }
  if (args.subcommand === 'complete' && args.check === args.write) {
    fail('handoff complete requires exactly one of --check or --write');
  }
  if (args.subcommand === 'archive' && args.check === args.write) {
    fail('handoff archive requires exactly one of --check or --write');
  }
  if (args.subcommand === 'start' && args.check === args.write) {
    fail('handoff start requires exactly one of --check or --write');
  }

  const change = args.change ?? fail(`--change is required for handoff ${args.subcommand}`);
  const phase = args.phase ?? fail(`--phase is required for handoff ${args.subcommand}`);
  if (!isSafeHandoffId(change)) fail('--change must be a safe change id');
  if (!isSafeHandoffId(phase)) fail('--phase must be a safe phase id');
  if (args.subcommand === 'archive' && !args.archive) fail('--archive is required for handoff archive');
  if (args.archive && !isSafeArchivePath(args.archive)) fail('--archive must be a safe archive path like archive/<change-id>');

  const target = resolve(args.target ?? '.');
  const report = args.subcommand === 'start'
    ? collectHandoffStartReport(target, change, phase, args.write ? 'write' : 'check')
    : args.subcommand === 'ready'
      ? collectHandoffReadyReport(target, change, phase)
      : args.subcommand === 'complete'
        ? collectHandoffCompleteReport(target, change, phase, args.write ? 'write' : 'check')
        : collectHandoffArchiveReport(target, change, phase, args.archive!, args.write ? 'write' : 'check');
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
