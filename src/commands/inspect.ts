import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { agentFabricConfigSchema } from '../core/schema.ts';
import { fail } from '../core/errors.ts';
import { collectInspectGaps, formatInspectGapReport } from '../inspect/gaps.ts';
import { buildConfigDraftFromClaudeAgents, buildConfigDraftFromCodexAgents, buildConfigDraftFromGeminiAgents } from '../inspect/markdown.ts';
import { buildConfigDraftFromJson, buildConfigDraftFromYaml } from '../inspect/source.ts';
import type { AgentFabricConfig, InspectImporter, ParsedArgs } from '../types.ts';

export function inspectProject(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const config = buildConfigDraft(target, args.from ?? 'auto');
  const content = `${JSON.stringify({ $schema: agentFabricConfigSchema.$id, ...config }, null, 2)}\n`;

  if (args.report) {
    process.stderr.write(formatInspectGapReport(collectInspectGaps(config)));
  }

  if (args.stdout) {
    process.stdout.write(content);
    return;
  }

  const output = args.output ?? 'agent-fabric.config.json';
  const outputPath = resolve(output);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, content);
  console.log(`WROTE ${output}`);
}

function buildConfigDraft(target: string, importer: InspectImporter): AgentFabricConfig {
  switch (importer) {
    case 'auto':
      return buildConfigDraftAuto(target);
    case 'fabric-json':
      return buildConfigDraftFromJson(target);
    case 'legacy-yaml':
      return buildConfigDraftFromYaml(target);
    case 'codex-agents':
      return buildConfigDraftFromCodexAgents(target);
    case 'claude-agents':
      return buildConfigDraftFromClaudeAgents(target);
    case 'gemini-agents':
      return buildConfigDraftFromGeminiAgents(target);
  }
}

function buildConfigDraftAuto(target: string): AgentFabricConfig {
  if (existsSync(resolve(target, 'agent-workflow/agents.json'))) return buildConfigDraftFromJson(target);
  if (existsSync(resolve(target, 'agent-workflow/agents.yml'))) return buildConfigDraftFromYaml(target);
  if (existsSync(resolve(target, 'AGENTS.md'))) return buildConfigDraftFromCodexAgents(target);
  if (existsSync(resolve(target, '.claude/agents'))) return buildConfigDraftFromClaudeAgents(target);
  if (existsSync(resolve(target, 'GEMINI.md'))) return buildConfigDraftFromGeminiAgents(target);
  fail('agent-workflow/agents.json does not exist');
}
