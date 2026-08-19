import type { AgentFabricConfig, PhaseWrappersConfig, PoliciesConfig, Registry, VerificationSuiteConfig, WorkflowCapabilitiesConfig } from '../types.ts';
import { asRecord, currentCliCommand, mapRecord, optionalString, readOptionalJson, readOptionalYaml, readRequiredJson, readRequiredYaml, removeEmpty, stringArray, stringValue } from './utils.ts';

export function buildConfigDraftFromJson(target: string): AgentFabricConfig {
  const registry = readRequiredJson<Registry>(target, 'agent-workflow/agents.json');
  const capabilities = readOptionalJson<WorkflowCapabilitiesConfig>(target, 'agent-workflow/capabilities.json');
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
    ...(capabilities ? { capabilities } : {}),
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

export function buildConfigDraftFromYaml(target: string): AgentFabricConfig {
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
