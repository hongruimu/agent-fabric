import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { agentFabricConfigSchema } from '../core/schema.ts';
import { fail } from '../core/errors.ts';
import { parseYaml } from '../core/yaml.ts';
import type { AgentFabricConfig, InspectImporter, ParsedArgs, PhaseWrappersConfig, PoliciesConfig, Registry, VerificationSuiteConfig } from '../types.ts';

export function inspectProject(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const config = buildConfigDraft(target, args.from ?? 'auto');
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

function buildConfigDraft(target: string, importer: InspectImporter): AgentFabricConfig {
  switch (importer) {
    case 'auto':
      return buildConfigDraftAuto(target);
    case 'fabric-json':
      return buildConfigDraftFromJson(target);
    case 'legacy-yaml':
      return buildConfigDraftFromYaml(target);
  }
}

function buildConfigDraftAuto(target: string): AgentFabricConfig {
  if (existsSync(resolve(target, 'agent-workflow/agents.json'))) return buildConfigDraftFromJson(target);
  if (existsSync(resolve(target, 'agent-workflow/agents.yml'))) return buildConfigDraftFromYaml(target);
  fail('agent-workflow/agents.json does not exist');
}

function buildConfigDraftFromJson(target: string): AgentFabricConfig {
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

function buildConfigDraftFromYaml(target: string): AgentFabricConfig {
  const agents = readRequiredYaml<Record<string, unknown>>(target, 'agent-workflow/agents.yml');
  const policies = readOptionalYaml<Record<string, unknown>>(target, 'agent-workflow/policies.yml');
  const phaseWrappers = readOptionalYaml<Record<string, unknown>>(target, 'agent-workflow/phase-wrappers.yml');
  const metadata = asRecord(agents.metadata);
  const defaults = asRecord(agents.defaults);
  const rawProjects = asRecord(agents.projects);
  const name = stringValue(metadata.name, 'metadata.name').replace(/-agent-workflow$/, '');
  const contextFile = optionalString(defaults.context_file);

  return {
    project: {
      name,
      ...(optionalString(metadata.description) ? { description: optionalString(metadata.description) } : {}),
      ...(contextFile ? { docsDir: inferDocsDir(contextFile) } : {}),
    },
    workflow: {
      scope: `${name} controller workspace and linked implementation projects`,
      sourceOfTruth: [
        { label: 'Agent Registry', path: 'agent-workflow/agents.json' },
        { label: 'Quality Gates', path: 'agent-workflow/policies.json' },
        { label: 'Phase Wrappers', path: 'agent-workflow/phase-wrappers.json' },
        { label: 'Verification Suite', path: 'agent-workflow/verification.json' },
        { label: 'OpenSpec Specs', path: 'openspec/specs/' },
        { label: 'GSD State', path: '.planning/' },
        ...(contextFile ? [{ label: 'Context', path: contextFile }] : []),
      ],
      runtimeRules: [
        'Confirm the target project entry before editing implementation files.',
        "Keep changes inside the selected project's write scope unless the controller splits cross-project work.",
        'Do not edit protected scopes directly from a subproject task.',
        'Run verification commands before claiming completion, or record why they could not run.',
      ],
    },
    ...(policies ? { policies: migratePolicies(policies) } : {}),
    ...(phaseWrappers ? { phaseWrappers: migratePhaseWrappers(phaseWrappers) } : {}),
    projects: Object.entries(rawProjects).map(([id, value]) => migrateProject(id, asRecord(value))),
    verification: {
      commands: [
        {
          id: 'runtime-drift',
          command: `${currentCliCommand()} generate --runtime all --target . --check`,
          description: 'Ensure generated runtime instructions match Agent Fabric workflow sources.',
        },
      ],
    },
  };
}

function migrateProject(id: string, project: Record<string, unknown>): AgentFabricConfig['projects'][number] {
  return removeEmpty({
    id,
    displayName: stringValue(project.display_name, `${id}.display_name`),
    agentName: stringValue(project.agent_name, `${id}.agent_name`),
    root: stringValue(project.root, `${id}.root`),
    actualPath: optionalString(project.actual_path),
    purpose: stringValue(project.purpose, `${id}.purpose`),
    stack: stringValue(project.stack, `${id}.stack`),
    writeScope: stringArray(project.write_scope),
    protectedScope: stringArray(project.protected_scope),
    readBefore: stringArray(project.read_before),
    verifyCommands: stringArray(project.verify_commands),
    constraints: stringArray(project.constraints),
    completionReport: stringArray(project.completion_report),
  }) as AgentFabricConfig['projects'][number];
}

function migratePolicies(policies: Record<string, unknown>): PoliciesConfig {
  const riskLevels = asRecord(policies.risk_levels);
  const qualityGates = asRecord(policies.quality_gates);
  return removeEmpty({
    principles: stringArray(policies.principles),
    riskLevels: mapRecord(riskLevels, (value) => {
      const level = asRecord(value);
      return removeEmpty({
        description: optionalString(level.description),
        requiredGates: stringArray(level.required_gates),
      });
    }),
    qualityGates: mapRecord(qualityGates, (value) => {
      const gate = asRecord(value);
      return removeEmpty({
        superpowersSkill: optionalString(gate.superpowers_skill),
        appliesWhen: stringArray(gate.applies_when),
        evidence: stringArray(gate.evidence),
        phaseHooks: stringArray(gate.phase_hooks),
        blockingRules: stringArray(gate.blocking_rules),
      });
    }),
    fastPath: migrateFastPath(asRecord(policies.fast_path)),
    runtimeAdaptation: mapRecord(asRecord(policies.runtime_adaptation), (value) => {
      const adaptation = asRecord(value);
      return removeEmpty({ source: optionalString(adaptation.source), note: optionalString(adaptation.note) });
    }),
  }) as PoliciesConfig;
}

function migrateFastPath(fastPath: Record<string, unknown>): object | undefined {
  return removeEmpty({
    allowedWhen: stringArray(fastPath.allowed_when),
    minimumGates: stringArray(fastPath.minimum_gates),
    notAllowedWhen: stringArray(fastPath.not_allowed_when),
  });
}

function migratePhaseWrappers(phaseWrappers: Record<string, unknown>): PhaseWrappersConfig {
  return removeEmpty({
    sourceLayers: {
      facts: 'openspec',
      executionState: '.planning',
      agentBoundaries: 'agent-workflow/agents.json',
      qualityGates: 'agent-workflow/policies.json',
    },
    wrappers: Object.entries(asRecord(phaseWrappers.wrappers)).map(([id, value]) => {
      const wrapper = asRecord(value);
      return removeEmpty({
        id,
        legacyName: optionalString(wrapper.legacy_name),
        role: optionalString(wrapper.new_role),
        primaryTools: stringArray(wrapper.primary_tools),
        requiredReads: stringArray(wrapper.required_reads),
        outputs: stringArray(wrapper.outputs),
        fallback: stringArray(wrapper.fallback),
        blockingRules: stringArray(wrapper.blocking_rules),
      });
    }),
    migrationRules: mapRecord(asRecord(phaseWrappers.migration_rules), (value) => stringArray(value)),
  }) as PhaseWrappersConfig;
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

function readRequiredYaml<T>(target: string, path: string): T {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) fail(`${path} does not exist`);
  return parseYaml(readFileSync(absolutePath, 'utf8')) as T;
}

function readOptionalYaml<T>(target: string, path: string): T | undefined {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) return undefined;
  return parseYaml(readFileSync(absolutePath, 'utf8')) as T;
}

function currentCliCommand(): string {
  const entry = process.argv[1];
  if (entry.endsWith('.ts')) return `node --no-warnings --experimental-strip-types ${entry}`;
  return 'agent-fabric';
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown, path: string): string {
  const result = optionalString(value);
  if (!result) fail(`${path} must be a non-empty string`);
  return result;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
}

function mapRecord<T>(value: Record<string, unknown>, mapper: (value: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapper(item)]));
}

function removeEmpty<T>(value: T): T | undefined {
  if (Array.isArray(value)) {
    const items = value.map((item) => removeEmpty(item)).filter((item) => item !== undefined);
    return items.length > 0 ? items as T : undefined;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).flatMap(([key, item]) => {
      const cleaned = removeEmpty(item);
      return cleaned === undefined ? [] : [[key, cleaned]];
    });
    return entries.length > 0 ? Object.fromEntries(entries) as T : undefined;
  }
  return value === undefined ? undefined : value;
}
