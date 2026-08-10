#!/usr/bin/env -S node --experimental-strip-types
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

interface AgentFabricConfig {
  project: {
    name: string;
    description?: string;
    docsDir?: string;
  };
  projects: ProjectConfig[];
}

interface ProjectConfig {
  id: string;
  displayName: string;
  agentName: string;
  root: string;
  purpose: string;
  stack: string;
  writeScope: string[];
  protectedScope: string[];
  readBefore: string[];
  verifyCommands: string[];
  constraints: string[];
  completionReport: string[];
}

interface Registry {
  version: number;
  metadata: {
    name: string;
    description: string;
    status: string;
  };
  defaults: {
    deviationPolicy: string;
    contextFile: string;
    tddPolicy: string;
    responseContract: string;
  };
  projects: Record<string, ProjectConfig & { runtimeAgentFile: string }>;
}

type Runtime = 'claude' | 'codex' | 'gemini' | 'all';

type ParsedArgs = {
  command?: string;
  config?: string;
  target?: string;
  runtime?: Runtime;
  help?: boolean;
};

const supportedRuntimes: Runtime[] = ['claude', 'codex', 'gemini', 'all'];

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
    case 'generate':
      generateRuntime(args);
      return;
    case 'verify':
      verifyRuntime(args);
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
      case '--target':
        parsed.target = requireValue(flag, rest.shift());
        break;
      case '--runtime': {
        const runtime = requireValue(flag, rest.shift()) as Runtime;
        if (!supportedRuntimes.includes(runtime)) {
          fail(`Unsupported runtime: ${runtime}`);
        }
        parsed.runtime = runtime;
        break;
      }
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

function initProject(args: ParsedArgs): void {
  const configPath = args.config ? resolve(args.config) : fail('--config is required for init');
  const target = resolve(args.target ?? '.');
  const config = readConfig(configPath);
  const registry = buildRegistry(config);

  writeJson(target, 'agent-workflow/agents.json', registry);
  writeJson(target, 'agent-workflow/policies.json', defaultPolicies());
  writeJson(target, 'agent-workflow/phase-wrappers.json', defaultPhaseWrappers());
  writeText(target, 'agent-workflow/README.md', renderAgentWorkflowReadme(config));
  writeText(target, 'openspec/config.yaml', renderOpenSpecConfig(config));
  writeText(target, 'openspec/project.md', renderOpenSpecProject(config));
  writeText(target, '.planning/PROJECT.md', renderPlanningProject(config));
  writeText(target, '.planning/STATE.md', renderPlanningState(config));
  writeText(target, '.planning/ROADMAP.md', renderPlanningRoadmap());
  writeText(target, 'tools/agent-workflow-verify.sh', renderVerifyScript());
  chmodSync(join(target, 'tools/agent-workflow-verify.sh'), 0o755);
}

function generateRuntime(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
  const registry = readRegistry(target);

  for (const selectedRuntime of expandRuntime(runtime)) {
    writeRuntime(target, registry, selectedRuntime);
  }
}

function verifyRuntime(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const runtime = args.runtime ?? 'all';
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

  for (const selectedRuntime of expandRuntime(runtime)) {
    for (const [path] of renderRuntimeFiles(registry, selectedRuntime)) {
      console.log(`OK ${path}`);
    }
  }
}

function expandRuntime(runtime: Runtime): Exclude<Runtime, 'all'>[] {
  if (runtime === 'all') return ['claude', 'codex', 'gemini'];
  return [runtime];
}

function writeRuntime(target: string, registry: Registry, runtime: Exclude<Runtime, 'all'>): void {
  for (const [path, content] of renderRuntimeFiles(registry, runtime)) {
    writeText(target, path, content);
  }
}

function renderRuntimeFiles(registry: Registry, runtime: Exclude<Runtime, 'all'>): Array<[string, string]> {
  switch (runtime) {
    case 'claude':
      return Object.entries(registry.projects).map(([_id, project]) => [
        project.runtimeAgentFile,
        renderClaudeAgent(project),
      ]);
    case 'codex':
      return [['AGENTS.md', renderCodexInstructions(registry)]];
    case 'gemini':
      return [['GEMINI.md', renderGeminiInstructions(registry)]];
  }
}

function readConfig(path: string): AgentFabricConfig {
  const config = JSON.parse(readFileSync(path, 'utf8')) as AgentFabricConfig;
  validateConfig(config);
  return config;
}

function validateConfig(config: AgentFabricConfig): void {
  if (!config.project?.name) fail('config.project.name is required');
  if (!Array.isArray(config.projects) || config.projects.length === 0) fail('config.projects must be a non-empty array');
  for (const project of config.projects) {
    for (const field of ['id', 'displayName', 'agentName', 'root', 'purpose', 'stack'] as const) {
      if (!project[field]) fail(`projects.${project.id ?? '<unknown>'}.${field} is required`);
    }
    for (const field of ['writeScope', 'protectedScope', 'readBefore', 'verifyCommands', 'constraints', 'completionReport'] as const) {
      if (!Array.isArray(project[field]) || project[field].length === 0) {
        fail(`projects.${project.id}.${field} must be a non-empty array`);
      }
    }
  }
}

function buildRegistry(config: AgentFabricConfig): Registry {
  const docsDir = config.project.docsDir ?? 'docs';
  const projects: Registry['projects'] = {};
  for (const project of config.projects) {
    projects[project.id] = {
      ...project,
      runtimeAgentFile: `.claude/agents/${project.agentName}.md`,
    };
  }

  return {
    version: 1,
    metadata: {
      name: `${config.project.name}-agent-workflow`,
      description: config.project.description ?? `${config.project.name} agent workflow`,
      status: 'generated',
    },
    defaults: {
      deviationPolicy: `Changes that diverge from specs or plans must be recorded before continuing implementation.`,
      contextFile: `${docsDir}/current/CONTEXT.md`,
      tddPolicy: `Use test-first development when the task or risk profile calls for it.`,
      responseContract: 'Project-specific response contracts must be documented in specs.',
    },
    projects,
  };
}

function readRegistry(target: string): Registry {
  return JSON.parse(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8')) as Registry;
}

function writeJson(target: string, path: string, value: unknown): void {
  writeText(target, path, `${JSON.stringify(value, null, 2)}\n`);
}

function writeText(target: string, path: string, content: string): void {
  const absolutePath = join(target, path);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content);
  console.log(`WROTE ${path}`);
}

function renderClaudeAgent(project: Registry['projects'][string]): string {
  return `---\nname: ${project.agentName}\ndescription: ${project.displayName} implementation agent for ${project.root}.\ntools: Read, Edit, Write, Glob, Grep, Bash\nmodel: sonnet\n---\n\n# ${project.displayName} Agent\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime claude\` after changing the registry.\n\nYou are responsible for \`${project.root}\` (${project.purpose}).\n\n## Required Reads\n\n${bulletList(project.readBefore, true)}\n\n## Write Scope\n\n${bulletList(project.writeScope, true)}\n\n## Protected Scope\n\n${bulletList(project.protectedScope, true)}\n\n## Stack\n\n- \`${project.stack}\`\n\n## Constraints\n\n${bulletList(project.constraints)}\n\n## Verification Commands\n\n${bulletList(project.verifyCommands, true)}\n\n## Completion Report\n\n${bulletList(project.completionReport)}\n`;
}

function renderCodexInstructions(registry: Registry): string {
  return `# AGENTS.md\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime codex\` after changing the registry.\n\n## Source Of Truth\n\n- Agent Registry: \`agent-workflow/agents.json\`\n- Quality Gates: \`agent-workflow/policies.json\`\n- Phase Wrappers: \`agent-workflow/phase-wrappers.json\`\n- OpenSpec Specs: \`openspec/specs/\`\n- GSD State: \`.planning/\`\n\n## Runtime Rules\n\n- Confirm the target project entry before editing implementation files.\n- Keep changes inside the selected project's write scope unless a controller splits cross-project work.\n- Do not edit protected scopes directly from a subproject task.\n- Run verification commands before claiming completion.\n\n## Project Boundaries\n\n${projectSections(registry)}\n`;
}

function renderGeminiInstructions(registry: Registry): string {
  return `# GEMINI.md\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime gemini\` after changing the registry.\n\nUse \`agent-workflow/agents.json\` as the source of truth for project boundaries. Use \`agent-workflow/policies.json\` for quality gates and \`agent-workflow/phase-wrappers.json\` for phase routing.\n\n## Operating Rules\n\n- Read required context before implementation.\n- Respect write scopes and protected scopes.\n- Split cross-project work before implementation.\n- Preserve OpenSpec as the facts layer and \`.planning/\` as execution state.\n- Run verification commands before claiming completion.\n\n## Project Boundaries\n\n${projectSections(registry)}\n`;
}

function projectSections(registry: Registry): string {
  return Object.entries(registry.projects).map(([id, project]) => `### ${id}\n\n- Agent: \`${project.agentName}\`\n- Purpose: ${project.purpose}\n- Root: \`${project.root}\`\n- Write Scope:\n${indentedBullets(project.writeScope, true)}- Protected Scope:\n${indentedBullets(project.protectedScope, true)}- Required Reads:\n${indentedBullets(project.readBefore, true)}- Verification Commands:\n${indentedBullets(project.verifyCommands, true)}- Constraints:\n${indentedBullets(project.constraints)}`).join('\n\n');
}

function defaultPolicies(): object {
  return {
    version: 1,
    principles: [
      'OpenSpec stores facts and change intent.',
      'Planning state is stored in .planning/.',
      'Quality gates must produce verification evidence.',
    ],
    riskLevels: {
      low: ['verification_before_completion'],
      standard: ['brainstorming', 'implementation_plan', 'verification_before_completion'],
      high: ['brainstorming', 'implementation_plan', 'requesting_code_review', 'verification_before_completion'],
    },
    qualityGates: {
      brainstorming: 'Clarify goal, scope, non-goals, and success criteria.',
      implementation_plan: 'Create an actionable implementation plan.',
      verification_before_completion: 'Run verification before claiming completion.',
      requesting_code_review: 'Review high-risk work before acceptance.',
    },
  };
}

function defaultPhaseWrappers(): object {
  return {
    version: 1,
    sourceLayers: {
      facts: 'openspec',
      executionState: '.planning',
      agentBoundaries: 'agent-workflow/agents.json',
      qualityGates: 'agent-workflow/policies.json',
    },
    wrappers: {
      phase0: 'resume context and select active change',
      phase1: 'brainstorm and create OpenSpec proposal',
      phase2: 'write specs and design',
      phase3: 'create tasks and plan',
      phase4: 'execute implementation with quality gates',
      phase5: 'verify and archive',
    },
  };
}

function renderAgentWorkflowReadme(config: AgentFabricConfig): string {
  return `# Agent Workflow\n\nGenerated by Agent Fabric for ${config.project.name}.\n\n## Files\n\n- \`agents.json\`: project boundaries and runtime agent metadata.\n- \`policies.json\`: quality gates and risk levels.\n- \`phase-wrappers.json\`: phase routing over OpenSpec and planning state.\n\n## Commands\n\n\`\`\`bash\nagent-fabric generate --runtime all --target .\nagent-fabric verify --target .\n\`\`\`\n`;
}

function renderOpenSpecConfig(config: AgentFabricConfig): string {
  return `schema: spec-driven\n\ncontext: |\n  ${config.project.name} uses Agent Fabric for portable agent workflow tooling.\n`;
}

function renderOpenSpecProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}\n\n${config.project.description ?? 'Agent Fabric project.'}\n\n## Agent Workflow\n\n- Agent Registry: \`agent-workflow/agents.json\`\n- Quality Gates: \`agent-workflow/policies.json\`\n- Planning State: \`.planning/\`\n`;
}

function renderPlanningProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}\n\n${config.project.description ?? 'Agent Fabric project.'}\n`;
}

function renderPlanningState(config: AgentFabricConfig): string {
  return `# State\n\n- **Project:** ${config.project.name}\n- **OpenSpec Change:** none active\n- **Status:** Agent Fabric bootstrap initialized\n`;
}

function renderPlanningRoadmap(): string {
  return `# Roadmap\n\n## Bootstrap\n\n- [x] Initialize Agent Fabric workflow files.\n- [ ] Create first OpenSpec change.\n`;
}

function renderVerifyScript(): string {
  return `#!/usr/bin/env bash\nset -euo pipefail\n\nagent-fabric verify --target \"\${1:-.}\"\n`;
}

function bulletList(values: string[], code = false): string {
  return values.map((value) => code ? `- \`${value}\`` : `- ${value}`).join('\n');
}

function indentedBullets(values: string[], code = false): string {
  return bulletList(values, code).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
}

function printHelp(): void {
  console.log(`Agent Fabric\n\nUsage:\n  agent-fabric init --config <file> --target <dir>\n  agent-fabric generate --target <dir> --runtime claude|codex|gemini|all\n  agent-fabric verify --target <dir> [--runtime claude|codex|gemini|all]\n`);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

main();
