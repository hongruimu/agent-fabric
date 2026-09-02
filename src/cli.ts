#!/usr/bin/env -S node --experimental-strip-types
import { capabilitiesCommand } from './commands/capabilities.ts';
import { doctorProject } from './commands/doctor.ts';
import { generateRuntime } from './commands/generate.ts';
import { handoffCommand } from './commands/handoff.ts';
import { initConfig } from './commands/init-config.ts';
import { initProject } from './commands/init.ts';
import { inspectProject } from './commands/inspect.ts';
import { printSchema } from './commands/schema.ts';
import { verifyRuntime } from './commands/verify.ts';
import { fail } from './core/errors.ts';
import type { InspectImporter, ParsedArgs, Runtime } from './types.ts';

const supportedRuntimes: Runtime[] = ['claude', 'codex', 'gemini', 'all'];
const supportedInspectImporters: InspectImporter[] = ['auto', 'fabric-json', 'legacy-yaml', 'codex-agents', 'claude-agents', 'gemini-agents'];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.command) {
    printHelp();
    return;
  }

  switch (args.command) {
    case 'init':
      initProject(args);
      return;
    case 'init-config':
      initConfig(args);
      return;
    case 'inspect':
      inspectProject(args);
      return;
    case 'generate':
      generateRuntime(args);
      return;
    case 'doctor':
      doctorProject(args);
      return;
    case 'schema':
      printSchema();
      return;
    case 'verify':
      verifyRuntime(args);
      return;
    case 'capabilities':
      capabilitiesCommand(args);
      return;
    case 'handoff':
      handoffCommand(args);
      return;
    default:
      fail(`Unknown command: ${args.command}`);
  }
}

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {};
  const rest = [...argv];
  if (rest[0] === '--help' || rest[0] === '-h') {
    return { help: true };
  }

  parsed.command = rest.shift();
  if ((parsed.command === 'capabilities' || parsed.command === 'handoff') && rest[0] && !rest[0].startsWith('--')) {
    parsed.subcommand = rest.shift();
  }

  while (rest.length > 0) {
    const flag = rest.shift();
    switch (flag) {
      case '--help':
      case '-h':
        parsed.help = true;
        break;
      case '--config':
        parsed.config = requireValue(flag, rest.shift());
        break;
      case '--output':
        parsed.output = requireValue(flag, rest.shift());
        break;
      case '--preset':
        parsed.preset = requireValue(flag, rest.shift());
        break;
      case '--from': {
        const importer = requireValue(flag, rest.shift()) as InspectImporter;
        if (!supportedInspectImporters.includes(importer)) {
          fail(`Unsupported inspect importer: ${importer}`);
        }
        parsed.from = importer;
        break;
      }
      case '--target':
        parsed.target = requireValue(flag, rest.shift());
        break;
      case '--change':
        parsed.change = requireValue(flag, rest.shift());
        break;
      case '--phase':
        parsed.phase = requireValue(flag, rest.shift());
        break;
      case '--archive':
        parsed.archive = requireValue(flag, rest.shift());
        break;
      case '--agent':
        parsed.agent = requireValue(flag, rest.shift());
        break;
      case '--runtime': {
        const runtime = requireValue(flag, rest.shift()) as Runtime;
        if (!supportedRuntimes.includes(runtime)) {
          fail(`Unsupported runtime: ${runtime}`);
        }
        parsed.runtime = runtime;
        break;
      }
      case '--check':
        parsed.check = true;
        break;
      case '--write':
        parsed.write = true;
        break;
      case '--list':
        parsed.list = true;
        break;
      case '--report':
        parsed.report = true;
        break;
      case '--suite':
        parsed.suite = true;
        break;
      case '--stdout':
        parsed.stdout = true;
        break;
      default:
        fail(`Unknown option: ${flag}`);
    }
  }

  return parsed;
}

function requireValue(flag: string, value: string | undefined): string {
  if (!value || value.startsWith('--')) {
    fail(`Missing value for ${flag}`);
  }
  return value;
}

function printHelp(): void {
  console.log(`Agent Fabric\n\nUsage:\n  agent-fabric init-config --preset web-api|monorepo|multi-project [--output <file>|--stdout]\n  agent-fabric init --config <file> --target <dir>\n  agent-fabric inspect --target <dir> [--from auto|fabric-json|legacy-yaml|codex-agents|claude-agents|gemini-agents] [--output <file>|--stdout] [--report]\n  agent-fabric schema\n  agent-fabric generate --target <dir> --runtime claude|codex|gemini|all [--stdout] [--check] [--agent <project|agent>]\n  agent-fabric doctor --target <dir>\n  agent-fabric doctor --config <file>\n  agent-fabric verify --target <dir> [--runtime claude|codex|gemini|all] [--suite]\n  agent-fabric verify --list [--target <dir>] [--runtime claude|codex|gemini|all]\n  agent-fabric handoff start --target <dir> --change <change-id> --phase <phase-id> --check|--write\n  agent-fabric handoff ready --target <dir> --change <change-id> --phase <phase-id> --check\n  agent-fabric handoff complete --target <dir> --change <change-id> --phase <phase-id> --check|--write\n  agent-fabric handoff archive --target <dir> --change <change-id> --phase <phase-id> --archive <archive-path> --check|--write\n  agent-fabric capabilities provision --target <dir> [--runtime claude|codex|gemini|all] [--list]\n`);
}

main();
