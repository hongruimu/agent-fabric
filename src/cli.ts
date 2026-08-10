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
  agent?: string;
  list?: boolean;
  stdout?: boolean;
  help?: boolean;
};

type DoctorReport = {
  errors: string[];
  ok: string[];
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
    case 'doctor':
      doctorProject(args);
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
      case '--list':
        parsed.list = true;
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

function initProject(args: ParsedArgs): void {
  const configPath = args.config ? resolve(args.config) : fail('--config is required for init');
  const target = resolve(args.target ?? '.');
  const config = readConfig(configPath);
  const registry = buildRegistry(config);

  writeJson(target, 'agent-workflow/agents.json', registry);
  writeJson(target, 'agent-workflow/policies.json', defaultPolicies());
  writeJson(target, 'agent-workflow/phase-wrappers.json', defaultPhaseWrappers());
  writeText(target, 'agent-workflow/README.md', renderAgentWorkflowReadme(config));
  writeText(target, 'agent-workflow/templates/implementation-log.md', renderImplementationLogTemplate());
  writeText(target, 'agent-workflow/templates/phase-handoff.md', renderPhaseHandoffTemplate());
  writeText(target, 'openspec/config.yaml', renderOpenSpecConfig(config));
  writeText(target, 'openspec/project.md', renderOpenSpecProject(config));
  writeText(target, 'openspec/changes/_template/proposal.md', renderOpenSpecProposalTemplate());
  writeText(target, 'openspec/changes/_template/design.md', renderOpenSpecDesignTemplate());
  writeText(target, 'openspec/changes/_template/tasks.md', renderOpenSpecTasksTemplate());
  writeText(target, 'openspec/specs/_template/spec.md', renderOpenSpecSpecTemplate());
  writeText(target, '.planning/README.md', renderPlanningReadme());
  writeText(target, '.planning/PROJECT.md', renderPlanningProject(config));
  writeText(target, '.planning/STATE.md', renderPlanningState(config));
  writeText(target, '.planning/ROADMAP.md', renderPlanningRoadmap());
  writeText(target, '.planning/phases/_template/CONTEXT.md', renderPlanningContextTemplate());
  writeText(target, '.planning/phases/_template/PLAN.md', renderPlanningPlanTemplate());
  writeText(target, '.planning/phases/_template/SUMMARY.md', renderPlanningSummaryTemplate());
  writeText(target, '.planning/phases/_template/UAT.md', renderPlanningUatTemplate());
  writeText(target, '.planning/phases/_template/VERIFICATION.md', renderPlanningVerificationTemplate());
  writeText(target, 'tools/agent-workflow-verify.sh', renderVerifyScript());
  chmodSync(join(target, 'tools/agent-workflow-verify.sh'), 0o755);
}

function generateRuntime(args: ParsedArgs): void {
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

function doctorProject(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const report = collectDoctorReport(target);

  if (report.errors.length > 0) {
    for (const error of report.errors) {
      console.error(`ERROR ${error}`);
    }
    process.exit(1);
  }

  for (const path of report.ok) {
    console.log(`OK ${path}`);
  }
}

function verifyRuntime(args: ParsedArgs): void {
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

function expandRuntime(runtime: Runtime): Exclude<Runtime, 'all'>[] {
  if (runtime === 'all') return ['claude', 'codex', 'gemini'];
  return [runtime];
}

function writeRuntime(target: string, registry: Registry, runtime: Exclude<Runtime, 'all'>, agent?: string): void {
  for (const [path, content] of renderRuntimeFiles(registry, runtime, agent)) {
    writeText(target, path, content);
  }
}

function renderSelectedRuntimeFiles(registry: Registry, runtime: Runtime, agent?: string): Array<[string, string]> {
  return expandRuntime(runtime).flatMap((selectedRuntime) => renderRuntimeFiles(registry, selectedRuntime, agent));
}

function renderRuntimeFiles(registry: Registry, runtime: Exclude<Runtime, 'all'>, agent?: string): Array<[string, string]> {
  switch (runtime) {
    case 'claude':
      return selectProjects(registry, agent).map(([_id, project]) => [
        project.runtimeAgentFile,
        renderClaudeAgent(project),
      ]);
    case 'codex':
      return [['AGENTS.md', renderCodexInstructions(registry)]];
    case 'gemini':
      return [['GEMINI.md', renderGeminiInstructions(registry)]];
  }
}

function selectProjects(registry: Registry, agent?: string): Array<[string, Registry['projects'][string]]> {
  const projects = Object.entries(registry.projects);
  if (!agent) return projects;

  const selected = projects.filter(([id, project]) => id === agent || project.agentName === agent);
  if (selected.length === 0) {
    fail(`Unknown agent or project: ${agent}`);
  }
  return selected;
}

function writeStdout(content: string): void {
  process.stdout.write(content);
  if (!content.endsWith('\n')) process.stdout.write('\n');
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

function collectDoctorReport(target: string): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  checkRegistrySource(target, report);
  checkPolicySource(target, report);
  checkPhaseWrapperSource(target, report);
  checkTemplateFiles(target, report);
  return report;
}

function checkRegistrySource(target: string, report: DoctorReport): void {
  const path = 'agent-workflow/agents.json';
  const before = report.errors.length;
  const doc = readJsonForDoctor(target, path, report);
  if (!isRecord(doc)) return;

  requireRecord(doc, 'registry', 'metadata', report);
  requireRecord(doc, 'registry', 'defaults', report);
  const projects = requireRecord(doc, 'registry', 'projects', report);
  if (!projects) return;

  for (const [projectId, value] of Object.entries(projects)) {
    const projectPath = `projects.${projectId}`;
    if (!isRecord(value)) {
      report.errors.push(`${projectPath} must be an object`);
      continue;
    }

    for (const field of ['id', 'displayName', 'agentName', 'root', 'purpose', 'stack', 'runtimeAgentFile']) {
      requireNonEmptyString(value, projectPath, field, report);
    }
    for (const field of ['writeScope', 'protectedScope', 'readBefore', 'verifyCommands', 'constraints', 'completionReport']) {
      requireNonEmptyStringArray(value, projectPath, field, report);
    }

    if (typeof value.id === 'string' && value.id !== projectId) {
      report.errors.push(`${projectPath}.id must match project key`);
    }

    if (typeof value.root === 'string' && Array.isArray(value.writeScope)) {
      const expectedScope = `${value.root}/**`;
      if (!value.writeScope.includes(expectedScope)) {
        report.errors.push(`${projectPath}.writeScope must include ${expectedScope}`);
      }
    }

    if (typeof value.runtimeAgentFile === 'string') {
      checkRuntimeAgentFrontmatter(target, projectPath, value.runtimeAgentFile, value.agentName, report);
    }
  }

  if (report.errors.length === before) report.ok.push(path);
}

function checkPolicySource(target: string, report: DoctorReport): void {
  const path = 'agent-workflow/policies.json';
  const before = report.errors.length;
  const doc = readJsonForDoctor(target, path, report);
  if (!isRecord(doc)) return;

  requireNonEmptyStringArray(doc, 'policies', 'principles', report);
  requireRecord(doc, 'policies', 'riskLevels', report);
  const qualityGates = requireRecord(doc, 'policies', 'qualityGates', report);
  requireRecord(doc, 'policies', 'tooling', report);

  if (qualityGates) {
    for (const gate of [
      'discovery.brainstorming',
      'planning.implementation_plan',
      'implementation.test_first',
      'review.request_code_review',
      'verification.before_completion',
    ]) {
      if (!Object.hasOwn(qualityGates, gate)) {
        report.errors.push(`qualityGates.${gate} is required`);
      }
    }
  }

  if (report.errors.length === before) report.ok.push(path);
}

function checkPhaseWrapperSource(target: string, report: DoctorReport): void {
  const path = 'agent-workflow/phase-wrappers.json';
  const before = report.errors.length;
  const doc = readJsonForDoctor(target, path, report);
  if (!isRecord(doc)) return;

  requireRecord(doc, 'phaseWrappers', 'sourceLayers', report);
  const wrappers = doc.wrappers;
  if (!Array.isArray(wrappers) || wrappers.length === 0) {
    report.errors.push('phaseWrappers.wrappers must be a non-empty array');
    return;
  }

  for (const [index, wrapper] of wrappers.entries()) {
    const wrapperPath = `phaseWrappers.wrappers.${index}`;
    if (!isRecord(wrapper)) {
      report.errors.push(`${wrapperPath} must be an object`);
      continue;
    }
    requireNonEmptyString(wrapper, wrapperPath, 'id', report);
    requireNonEmptyString(wrapper, wrapperPath, 'goal', report);
    requireNonEmptyStringArray(wrapper, wrapperPath, 'inputs', report);
    requireNonEmptyStringArray(wrapper, wrapperPath, 'outputs', report);
    requireStringArray(wrapper, wrapperPath, 'requiredGates', report);
  }

  if (report.errors.length === before) report.ok.push(path);
}

function checkTemplateFiles(target: string, report: DoctorReport): void {
  const before = report.errors.length;
  for (const path of requiredTemplateFiles()) {
    if (!existsSync(join(target, path))) {
      report.errors.push(`${path} is required`);
    }
  }
  if (report.errors.length === before) report.ok.push('agent-workflow templates');
}

function requiredTemplateFiles(): string[] {
  return [
    'agent-workflow/templates/implementation-log.md',
    'agent-workflow/templates/phase-handoff.md',
    'openspec/changes/_template/proposal.md',
    'openspec/changes/_template/design.md',
    'openspec/changes/_template/tasks.md',
    'openspec/specs/_template/spec.md',
    '.planning/README.md',
    '.planning/phases/_template/CONTEXT.md',
    '.planning/phases/_template/PLAN.md',
    '.planning/phases/_template/SUMMARY.md',
    '.planning/phases/_template/UAT.md',
    '.planning/phases/_template/VERIFICATION.md',
  ];
}

function readJsonForDoctor(target: string, path: string, report: DoctorReport): unknown {
  const absolutePath = join(target, path);
  if (!existsSync(absolutePath)) {
    report.errors.push(`${path} does not exist`);
    return undefined;
  }

  try {
    return JSON.parse(readFileSync(absolutePath, 'utf8'));
  } catch (error) {
    report.errors.push(`${path} is invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

function checkRuntimeAgentFrontmatter(
  target: string,
  projectPath: string,
  runtimeAgentFile: string,
  agentName: unknown,
  report: DoctorReport,
): void {
  const absolutePath = join(target, runtimeAgentFile);
  if (!existsSync(absolutePath)) return;

  const frontmatterName = readFrontmatterName(readFileSync(absolutePath, 'utf8'));
  if (frontmatterName && frontmatterName !== agentName) {
    report.errors.push(`${projectPath}.runtimeAgentFile name must be ${agentName}`);
  }
}

function readFrontmatterName(content: string): string | undefined {
  if (!content.startsWith('---\n')) return undefined;
  const end = content.indexOf('\n---\n', 4);
  if (end === -1) return undefined;
  const frontmatter = content.slice(4, end);
  const nameLine = frontmatter.split('\n').find((line) => line.startsWith('name: '));
  return nameLine?.slice('name: '.length).trim();
}

function requireRecord(
  parent: Record<string, unknown>,
  path: string,
  field: string,
  report: DoctorReport,
): Record<string, unknown> | undefined {
  const value = parent[field];
  if (!isRecord(value)) {
    report.errors.push(`${path}.${field} must be an object`);
    return undefined;
  }
  return value;
}

function requireNonEmptyString(
  parent: Record<string, unknown>,
  path: string,
  field: string,
  report: DoctorReport,
): string | undefined {
  const value = parent[field];
  if (typeof value !== 'string' || value.length === 0) {
    report.errors.push(`${path}.${field} must be a non-empty string`);
    return undefined;
  }
  return value;
}

function requireNonEmptyStringArray(
  parent: Record<string, unknown>,
  path: string,
  field: string,
  report: DoctorReport,
): string[] | undefined {
  const value = parent[field];
  if (!Array.isArray(value) || value.length === 0) {
    report.errors.push(`${path}.${field} must be a non-empty array`);
    return undefined;
  }
  if (!value.every((item) => typeof item === 'string')) {
    report.errors.push(`${path}.${field} must contain only strings`);
    return undefined;
  }
  return value;
}

function requireStringArray(
  parent: Record<string, unknown>,
  path: string,
  field: string,
  report: DoctorReport,
): string[] | undefined {
  const value = parent[field];
  if (!Array.isArray(value)) {
    report.errors.push(`${path}.${field} must be an array`);
    return undefined;
  }
  if (!value.every((item) => typeof item === 'string')) {
    report.errors.push(`${path}.${field} must contain only strings`);
    return undefined;
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
      'GSD-style planning state is stored in .planning/.',
      'Superpowers-style quality gates must produce verification evidence.',
      'Runtime instructions are generated artifacts, not the source of truth.',
    ],
    tooling: {
      openspec: {
        role: 'facts and change intent layer',
        requiredArtifacts: ['proposal', 'design', 'tasks', 'spec_delta'],
      },
      gsd: {
        role: 'execution planning and handoff state layer',
        requiredArtifacts: ['context', 'plan', 'summary', 'uat', 'verification'],
      },
      superpowers: {
        role: 'quality-gate discipline layer',
        requiredEvidence: ['decision_trace', 'test_or_check_output', 'completion_summary'],
      },
    },
    riskLevels: {
      low: ['verification.before_completion'],
      standard: ['discovery.brainstorming', 'planning.implementation_plan', 'verification.before_completion'],
      high: ['discovery.brainstorming', 'planning.implementation_plan', 'review.request_code_review', 'verification.before_completion'],
    },
    qualityGates: {
      'discovery.brainstorming': {
        purpose: 'Clarify goal, scope, non-goals, assumptions, and success criteria before implementation.',
        evidence: 'Record decisions in the active planning context or OpenSpec proposal.',
      },
      'planning.implementation_plan': {
        purpose: 'Create an actionable, ordered implementation plan with verification strategy.',
        evidence: 'Store the plan in .planning/phases/<phase>/PLAN.md or equivalent task artifact.',
      },
      'implementation.test_first': {
        purpose: 'Prefer test-first changes when behavior is new, risky, or regression-prone.',
        evidence: 'Capture failing-then-passing test or an explicit reason test-first is not practical.',
      },
      'review.request_code_review': {
        purpose: 'Review high-risk or cross-boundary work before acceptance.',
        evidence: 'Record review findings and follow-up decisions.',
      },
      'verification.before_completion': {
        purpose: 'Run configured checks before claiming completion.',
        evidence: 'Record command output or a clear reason verification could not run.',
      },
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
    wrappers: [
      {
        id: 'phase0.resume-context',
        goal: 'Resume context, select active change, and identify target project boundaries.',
        inputs: ['agent-workflow/agents.json', '.planning/STATE.md', 'openspec/project.md'],
        outputs: ['.planning/phases/<phase>/CONTEXT.md'],
        requiredGates: [],
      },
      {
        id: 'phase1.shape-change',
        goal: 'Clarify intent and create OpenSpec proposal before committing to implementation.',
        inputs: ['user_request', 'openspec/project.md', 'agent-workflow/policies.json'],
        outputs: ['openspec.proposal', 'openspec/changes/<change>/proposal.md'],
        requiredGates: ['discovery.brainstorming'],
      },
      {
        id: 'phase2.spec-and-design',
        goal: 'Describe behavior, contracts, risks, and implementation design.',
        inputs: ['openspec/changes/<change>/proposal.md'],
        outputs: ['openspec.design', 'openspec.spec_delta'],
        requiredGates: ['planning.implementation_plan'],
      },
      {
        id: 'phase3.plan-work',
        goal: 'Break the accepted change into ordered tasks and verification checkpoints.',
        inputs: ['openspec.design', 'openspec.spec_delta'],
        outputs: ['openspec.tasks', '.planning/phases/<phase>/PLAN.md'],
        requiredGates: ['planning.implementation_plan'],
      },
      {
        id: 'phase4.implement',
        goal: 'Implement inside declared write scopes while preserving boundary and deviation logs.',
        inputs: ['agent-workflow/agents.json', 'openspec.tasks', '.planning/phases/<phase>/PLAN.md'],
        outputs: ['code_changes', 'agent-workflow/templates/implementation-log.md'],
        requiredGates: ['implementation.test_first'],
      },
      {
        id: 'phase5.verify-and-handoff',
        goal: 'Run checks, record evidence, summarize changes, and prepare handoff or archive.',
        inputs: ['code_changes', 'agent-workflow/policies.json'],
        outputs: ['.planning/phases/<phase>/VERIFICATION.md', '.planning/phases/<phase>/SUMMARY.md'],
        requiredGates: ['verification.before_completion'],
      },
    ],
  };
}

function renderAgentWorkflowReadme(config: AgentFabricConfig): string {
  return `# Agent Workflow\n\nGenerated by Agent Fabric for ${config.project.name}.\n\n## Source Layers\n\n- OpenSpec: facts, change intent, specs, and design notes.\n- GSD-style planning: execution state, plans, verification evidence, and handoffs.\n- Superpowers-style gates: quality discipline that determines when to brainstorm, plan, test, review, and verify.\n- Runtime instructions: generated files for Claude, Codex, Gemini, or other agent runtimes.\n\n## Files\n\n- \`agents.json\`: project boundaries and runtime agent metadata.\n- \`policies.json\`: quality gates, risk levels, and evidence expectations.\n- \`phase-wrappers.json\`: phase routing over OpenSpec and planning state.\n- \`templates/\`: reusable implementation log and handoff templates.\n\n## Commands\n\n\`\`\`bash\nagent-fabric doctor --target .\nagent-fabric generate --runtime all --target .\nagent-fabric verify --target .\nagent-fabric verify --list --target .\n\`\`\`\n`;
}

function renderOpenSpecConfig(config: AgentFabricConfig): string {
  return `schema: spec-driven\n\ncontext: |\n  ${config.project.name} uses Agent Fabric for portable agent workflow tooling.\n`;
}

function renderOpenSpecProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}\n\n${config.project.description ?? 'Agent Fabric project.'}\n\n## Agent Workflow\n\n- Agent Registry: \`agent-workflow/agents.json\`\n- Quality Gates: \`agent-workflow/policies.json\`\n- Planning State: \`.planning/\`\n`;
}

function renderImplementationLogTemplate(): string {
  return `# Implementation Log\n\nUse this file when implementation diverges from an accepted spec, plan, or runtime instruction. Record the deviation before continuing.\n\n## Context\n\n- Change:\n- Target project:\n- Agent/runtime:\n- Date:\n\n## Deviation\n\n- Expected direction:\n- Actual constraint or finding:\n- Decision made:\n\n## Impact\n\n- Scope affected:\n- User-visible impact:\n- Follow-up needed:\n\n## Verification\n\n- Commands run:\n- Evidence:\n- Remaining risk:\n`;
}

function renderPhaseHandoffTemplate(): string {
  return `# Phase Handoff\n\nUse this when pausing, switching runtime, or passing work to another implementation agent.\n\n## Current State\n\n- Active change:\n- Active phase:\n- Target project:\n- Status:\n\n## Decisions\n\n- Decision:\n- Reason:\n- Source artifact:\n\n## Next Actions\n\n- [ ] Action:\n- [ ] Verification:\n- [ ] Documentation update:\n\n## Risks\n\n- Risk:\n- Mitigation:\n`;
}

function renderOpenSpecProposalTemplate(): string {
  return `# Proposal: <change-id>\n\n## Problem\n\nDescribe the user or system problem. Avoid implementation details until the behavior change is clear.\n\n## Goals\n\n- \n\n## Non-Goals\n\n- \n\n## Proposed Change\n\nSummarize the behavior, contract, or workflow change.\n\n## Affected Projects\n\n- Project:\n- Reason:\n- Boundary impact:\n\n## Success Criteria\n\n- \n\n## Open Questions\n\n- \n`;
}

function renderOpenSpecDesignTemplate(): string {
  return `# Design: <change-id>\n\n## Overview\n\nExplain the chosen approach and why it fits the proposal.\n\n## Contracts\n\n- API or CLI contract:\n- Data contract:\n- Runtime instruction contract:\n\n## Alternatives Considered\n\n- Option:\n- Trade-off:\n\n## Risks\n\n- Risk:\n- Mitigation:\n\n## Rollout\n\n- Migration:\n- Compatibility:\n- Fallback:\n`;
}

function renderOpenSpecTasksTemplate(): string {
  return `# Tasks: <change-id>\n\n## Implementation\n\n- [ ] Update facts and contracts.\n- [ ] Update planning artifacts.\n- [ ] Update runtime generation if needed.\n- [ ] Update documentation.\n\n## Verification\n\n- [ ] Run project checks.\n- [ ] Verify generated artifacts have no drift.\n- [ ] Record evidence in planning verification.\n`;
}

function renderOpenSpecSpecTemplate(): string {
  return `# Spec: <capability>\n\n## Purpose\n\nDescribe the stable behavior this capability provides.\n\n## Requirements\n\n### Requirement: <requirement-name>\n\nThe system SHALL <behavior>.\n\n#### Scenario: <scenario-name>\n\n- GIVEN <context>\n- WHEN <action>\n- THEN <outcome>\n\n## Notes\n\n- Source change:\n- Related projects:\n`;
}

function renderPlanningReadme(): string {
  return `# Planning\n\nThis directory stores GSD-style execution state generated or organized by Agent Fabric.\n\n## Recommended Flow\n\n1. Copy \`.planning/phases/_template/\` to a named phase directory.\n2. Fill \`CONTEXT.md\` before implementation.\n3. Keep \`PLAN.md\` updated while work is active.\n4. Record check output in \`VERIFICATION.md\` before completion.\n5. Write \`SUMMARY.md\` and \`UAT.md\` when handing off or validating behavior.\n\n## Source Of Truth\n\n- Facts and accepted behavior live in \`openspec/\`.\n- Boundaries and runtime agents live in \`agent-workflow/agents.json\`.\n- Quality gates live in \`agent-workflow/policies.json\`.\n`;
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

function renderPlanningContextTemplate(): string {
  return `# Context\n\n## Request\n\n- User goal:\n- Trigger:\n- Date:\n\n## Source Artifacts\n\n- OpenSpec change:\n- Project docs:\n- Agent registry entry:\n\n## Target Projects\n\n- Project:\n- Write scope:\n- Protected scope:\n\n## Assumptions\n\n- \n\n## Constraints\n\n- \n`;
}

function renderPlanningPlanTemplate(): string {
  return `# Plan\n\n## Outcome\n\nDescribe the target outcome in one or two sentences.\n\n## Steps\n\n- [ ] Step:\n- [ ] Step:\n- [ ] Step:\n\n## Verification Strategy\n\n- Command:\n- Expected evidence:\n- Risk if skipped:\n\n## Change Control\n\n- OpenSpec update needed:\n- Runtime regeneration needed:\n- Cross-project split needed:\n`;
}

function renderPlanningSummaryTemplate(): string {
  return `# Summary\n\n## Completed\n\n- \n\n## Changed Files\n\n- \n\n## Decisions\n\n- \n\n## Follow-Up\n\n- \n`;
}

function renderPlanningUatTemplate(): string {
  return `# UAT\n\n## Acceptance Scenarios\n\n### Scenario: <name>\n\n- Given:\n- When:\n- Then:\n\n## Manual Checks\n\n- [ ] Check:\n\n## Result\n\n- Status:\n- Notes:\n`;
}

function renderPlanningVerificationTemplate(): string {
  return `# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n|  |  |  |\n\n## Generated Artifact Drift\n\n- Runtime:\n- Result:\n\n## Completion Evidence\n\n- Tests:\n- Build:\n- Lint:\n- Manual validation:\n\n## Unable To Run\n\nRecord any skipped check with the reason and risk.\n`;
}

function renderVerifyScript(): string {
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    'case "${1:-}" in',
    '  --list)',
    '    agent-fabric verify --list --target "${2:-.}"',
    '    ;;',
    '  -h|--help)',
    "    cat <<'EOF'",
    'Usage: tools/agent-workflow-verify.sh [--list] [target]',
    '',
    'Runs Agent Fabric source validation and generated runtime drift checks.',
    'EOF',
    '    ;;',
    '  *)',
    '    agent-fabric verify --target "${1:-.}"',
    '    ;;',
    'esac',
    '',
  ].join('\n');
}

function bulletList(values: string[], code = false): string {
  return values.map((value) => code ? `- \`${value}\`` : `- ${value}`).join('\n');
}

function indentedBullets(values: string[], code = false): string {
  return bulletList(values, code).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
}

function printHelp(): void {
  console.log(`Agent Fabric\n\nUsage:\n  agent-fabric init --config <file> --target <dir>\n  agent-fabric generate --target <dir> --runtime claude|codex|gemini|all [--stdout] [--agent <project|agent>]\n  agent-fabric doctor --target <dir>\n  agent-fabric verify --target <dir> [--runtime claude|codex|gemini|all]\n  agent-fabric verify --list [--target <dir>] [--runtime claude|codex|gemini|all]\n`);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

main();
