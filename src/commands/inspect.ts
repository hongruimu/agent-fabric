import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { agentFabricConfigSchema } from '../core/schema.ts';
import { fail } from '../core/errors.ts';
import type { AgentFabricConfig, ParsedArgs, PhaseWrappersConfig, PoliciesConfig, Registry, VerificationSuiteConfig } from '../types.ts';

export function inspectProject(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const config = buildConfigDraft(target);
  const content = `${JSON.stringify({ $schema: agentFabricConfigSchema.$id, ...config }, null, 2)}\n`;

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

function buildConfigDraft(target: string): AgentFabricConfig {
  const registry = readRequiredJson<Registry>(target, 'agent-workflow/agents.json');
  const policies = readOptionalJson<PoliciesConfig>(target, 'agent-workflow/policies.json');
  const phaseWrappers = readOptionalJson<PhaseWrappersConfig>(target, 'agent-workflow/phase-wrappers.json');
  const verification = readOptionalJson<VerificationSuiteConfig>(target, 'agent-workflow/verification.json');

  const projectName = registry.metadata.name.endsWith('-agent-workflow')
    ? registry.metadata.name.slice(0, -'-agent-workflow'.length)
    : registry.metadata.name;

  return {
    project: {
      name: projectName,
      description: registry.metadata.description,
      docsDir: inferDocsDir(registry.defaults.contextFile),
    },
    workflow: registry.workflow,
    ...(policies ? { policies } : {}),
    ...(phaseWrappers ? { phaseWrappers } : {}),
    projects: Object.values(registry.projects).map((project) => ({
      id: project.id,
      displayName: project.displayName,
      agentName: project.agentName,
      root: project.root,
      ...(project.actualPath ? { actualPath: project.actualPath } : {}),
      purpose: project.purpose,
      stack: project.stack,
      writeScope: project.writeScope,
      protectedScope: project.protectedScope,
      readBefore: project.readBefore,
      verifyCommands: project.verifyCommands,
      constraints: project.constraints,
      completionReport: project.completionReport,
    })),
    ...(verification ? { verification } : {}),
  };
}

function inferDocsDir(contextFile: string): string | undefined {
  const marker = '/current/CONTEXT.md';
  if (contextFile.endsWith(marker)) return contextFile.slice(0, -marker.length);
  return undefined;
}

function readRequiredJson<T>(target: string, path: string): T {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) fail(`${path} does not exist`);
  return JSON.parse(readFileSync(absolutePath, 'utf8')) as T;
}

function readOptionalJson<T>(target: string, path: string): T | undefined {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) return undefined;
  return JSON.parse(readFileSync(absolutePath, 'utf8')) as T;
}
