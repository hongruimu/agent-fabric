import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fail } from './errors.ts';
import type { AgentFabricConfig, DoctorReport, PhaseWrappersConfig, PoliciesConfig, Registry, VerificationSuiteConfig, WorkflowCapabilitiesConfig, WorkflowConfig } from '../types.ts';

export function readConfig(path: string): AgentFabricConfig {
  const config = JSON.parse(readFileSync(path, 'utf8')) as AgentFabricConfig;
  validateConfig(config);
  return config;
}

export function validateConfig(config: AgentFabricConfig): void {
  const report = collectConfigReportFromValue(config);
  if (report.errors.length > 0) fail(report.errors[0]);
}

export function collectConfigReport(path: string): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  if (!existsSync(path)) {
    report.errors.push(`${path} does not exist`);
    return report;
  }

  try {
    const config = JSON.parse(readFileSync(path, 'utf8')) as AgentFabricConfig;
    const valueReport = collectConfigReportFromValue(config);
    report.errors.push(...valueReport.errors);
  } catch (error) {
    report.errors.push(`${path} is invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (report.errors.length === 0) report.ok.push('agent-fabric config');
  return report;
}

function collectConfigReportFromValue(config: AgentFabricConfig): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };

  if (!isRecord(config)) {
    report.errors.push('config must be an object');
    return report;
  }

  requireOnlyKnownKeys(config, 'config', ['$schema', 'project', 'workflow', 'capabilities', 'policies', 'phaseWrappers', 'projects', 'verification'], report);

  if (!isRecord(config.project)) {
    report.errors.push('config.project must be an object');
  } else {
    requireOnlyKnownKeys(config.project, 'config.project', ['name', 'description', 'docsDir', 'materialization'], report);
    if (typeof config.project.name !== 'string' || config.project.name.length === 0) {
      report.errors.push('config.project.name is required');
    }
    if (config.project.materialization !== undefined && !['workflow-only', 'adopt-existing', 'starter-backed'].includes(config.project.materialization)) {
      report.errors.push('config.project.materialization must be workflow-only, adopt-existing, or starter-backed');
    }
  }

  if (!Array.isArray(config.projects) || config.projects.length === 0) {
    report.errors.push('config.projects must be a non-empty array');
    return report;
  }

  if (config.workflow !== undefined) {
    collectWorkflowReport(config.workflow, 'config.workflow', report);
  }

  if (config.capabilities !== undefined) {
    collectWorkflowCapabilitiesReport(config.capabilities, 'config.capabilities', report);
  }

  if (config.policies !== undefined) {
    collectPoliciesReport(config.policies, 'config.policies', report);
  }

  if (config.phaseWrappers !== undefined) {
    collectPhaseWrappersReport(config.phaseWrappers, 'config.phaseWrappers', report);
  }

  for (const [index, rawProject] of config.projects.entries()) {
    if (!isRecord(rawProject)) {
      report.errors.push(`projects.${index} must be an object`);
      continue;
    }
    const project = rawProject as unknown as AgentFabricConfig['projects'][number];
    const projectPath = `projects.${project?.id ?? index}`;
    requireOnlyKnownKeys(project as unknown as Record<string, unknown>, projectPath, [
      'id',
      'displayName',
      'agentName',
      'root',
      'actualPath',
      'purpose',
      'stack',
      'writeScope',
      'protectedScope',
      'readBefore',
      'verifyCommands',
      'constraints',
      'completionReport',
    ], report);
    for (const field of ['id', 'displayName', 'agentName', 'root', 'purpose', 'stack'] as const) {
      if (!project[field]) report.errors.push(`${projectPath}.${field} is required`);
    }
    if (project.actualPath !== undefined && (typeof project.actualPath !== 'string' || project.actualPath.length === 0)) {
      report.errors.push(`${projectPath}.actualPath must be a non-empty string`);
    }
    for (const field of ['writeScope', 'protectedScope', 'readBefore', 'constraints', 'completionReport'] as const) {
      if (!Array.isArray(project[field]) || project[field].length === 0) {
        report.errors.push(`${projectPath}.${field} must be a non-empty array`);
      } else if (!project[field].every((item) => typeof item === 'string' && item.length > 0)) {
        report.errors.push(`${projectPath}.${field} must contain only non-empty strings`);
      }
    }
    if (!Array.isArray(project.verifyCommands)) {
      report.errors.push(`${projectPath}.verifyCommands must be an array`);
    } else if (!project.verifyCommands.every((item) => typeof item === 'string' && item.length > 0)) {
      report.errors.push(`${projectPath}.verifyCommands must contain only non-empty strings`);
    }
  }

  if (config.verification !== undefined) {
    collectVerificationReport(config.verification, 'config.verification', report);
  }

  return report;
}

function collectPoliciesReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }

  requireOnlyKnownKeys(value, path, ['principles', 'tooling', 'riskLevels', 'qualityGates', 'fastPath', 'runtimeAdaptation'], report);
  const policies = value as unknown as PoliciesConfig;
  if (policies.principles !== undefined) {
    requireOptionalStringArray(policies.principles, `${path}.principles`, report);
  }
  if (policies.tooling !== undefined && !isRecord(policies.tooling)) {
    report.errors.push(`${path}.tooling must be an object`);
  }
  if (policies.riskLevels !== undefined) {
    collectRiskLevelsReport(policies.riskLevels, `${path}.riskLevels`, report);
  }
  if (policies.qualityGates !== undefined) {
    collectQualityGatesReport(policies.qualityGates, `${path}.qualityGates`, report);
  }
  if (policies.fastPath !== undefined) {
    collectFastPathReport(policies.fastPath, `${path}.fastPath`, report);
  }
  if (policies.runtimeAdaptation !== undefined) {
    collectRuntimeAdaptationReport(policies.runtimeAdaptation, `${path}.runtimeAdaptation`, report);
  }
}

function collectWorkflowCapabilitiesReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }

  requireOnlyKnownKeys(value, path, ['version', 'capabilities'], report);
  if (value.version !== undefined && (typeof value.version !== 'number' || !Number.isInteger(value.version) || value.version < 1)) {
    report.errors.push(`${path}.version must be a positive integer`);
  }
  if (!Array.isArray(value.capabilities) || value.capabilities.length === 0) {
    report.errors.push(`${path}.capabilities must be a non-empty array`);
    return;
  }

  for (const [index, rawCapability] of value.capabilities.entries()) {
    const capabilityPath = `${path}.capabilities.${index}`;
    if (!isRecord(rawCapability)) {
      report.errors.push(`${capabilityPath} must be an object`);
      continue;
    }
    requireOnlyKnownKeys(rawCapability, capabilityPath, ['id', 'purpose', 'provider', 'version', 'sourceRef', 'sourceUrl', 'runtimes', 'installCommand', 'updateCommand', 'skillPaths', 'requiredFor', 'notes'], report);
    for (const field of ['id', 'purpose', 'provider'] as const) {
      if (typeof rawCapability[field] !== 'string' || rawCapability[field].length === 0) {
        report.errors.push(`${capabilityPath}.${field} must be a non-empty string`);
      }
    }
    for (const field of ['version', 'sourceRef', 'sourceUrl'] as const) {
      if (rawCapability[field] !== undefined && (typeof rawCapability[field] !== 'string' || rawCapability[field].length === 0)) {
        report.errors.push(`${capabilityPath}.${field} must be a non-empty string`);
      }
    }
    for (const field of ['runtimes', 'skillPaths', 'requiredFor', 'notes'] as const) {
      if (rawCapability[field] !== undefined) requireOptionalStringArray(rawCapability[field], `${capabilityPath}.${field}`, report);
    }
    for (const field of ['installCommand', 'updateCommand'] as const) {
      if (rawCapability[field] !== undefined && (typeof rawCapability[field] !== 'string' || rawCapability[field].length === 0)) {
        report.errors.push(`${capabilityPath}.${field} must be a non-empty string`);
      }
    }
  }
}

function collectRiskLevelsReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value) || Object.keys(value).length === 0) {
    report.errors.push(`${path} must be a non-empty object`);
    return;
  }
  for (const [id, level] of Object.entries(value)) {
    const levelPath = `${path}.${id}`;
    if (Array.isArray(level)) {
      requireOptionalStringArray(level, levelPath, report);
      continue;
    }
    if (!isRecord(level)) {
      report.errors.push(`${levelPath} must be an object or string array`);
      continue;
    }
    requireOnlyKnownKeys(level, levelPath, ['description', 'requiredGates'], report);
    if (level.description !== undefined && (typeof level.description !== 'string' || level.description.length === 0)) {
      report.errors.push(`${levelPath}.description must be a non-empty string`);
    }
    requireOptionalStringArray(level.requiredGates, `${levelPath}.requiredGates`, report);
  }
}

function collectQualityGatesReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value) || Object.keys(value).length === 0) {
    report.errors.push(`${path} must be a non-empty object`);
    return;
  }
  for (const [id, gate] of Object.entries(value)) {
    const gatePath = `${path}.${id}`;
    if (!isRecord(gate)) {
      report.errors.push(`${gatePath} must be an object`);
      continue;
    }
    requireOnlyKnownKeys(gate, gatePath, ['purpose', 'skill', 'superpowersSkill', 'appliesWhen', 'evidence', 'phaseHooks', 'blockingRules'], report);
    for (const field of ['purpose', 'skill', 'superpowersSkill'] as const) {
      if (gate[field] !== undefined && (typeof gate[field] !== 'string' || gate[field].length === 0)) {
        report.errors.push(`${gatePath}.${field} must be a non-empty string`);
      }
    }
    for (const field of ['appliesWhen', 'phaseHooks', 'blockingRules'] as const) {
      if (gate[field] !== undefined) requireOptionalStringArray(gate[field], `${gatePath}.${field}`, report);
    }
    if (gate.evidence !== undefined && typeof gate.evidence !== 'string') {
      requireOptionalStringArray(gate.evidence, `${gatePath}.evidence`, report);
    }
  }
}

function collectFastPathReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }
  requireOnlyKnownKeys(value, path, ['allowedWhen', 'minimumGates', 'notAllowedWhen'], report);
  for (const field of ['allowedWhen', 'minimumGates', 'notAllowedWhen'] as const) {
    if (value[field] !== undefined) requireOptionalStringArray(value[field], `${path}.${field}`, report);
  }
}

function collectRuntimeAdaptationReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }
  for (const [runtime, adaptation] of Object.entries(value)) {
    const adaptationPath = `${path}.${runtime}`;
    if (!isRecord(adaptation)) {
      report.errors.push(`${adaptationPath} must be an object`);
      continue;
    }
    requireOnlyKnownKeys(adaptation, adaptationPath, ['source', 'note'], report);
    for (const field of ['source', 'note'] as const) {
      if (adaptation[field] !== undefined && (typeof adaptation[field] !== 'string' || adaptation[field].length === 0)) {
        report.errors.push(`${adaptationPath}.${field} must be a non-empty string`);
      }
    }
  }
}

function collectPhaseWrappersReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }

  requireOnlyKnownKeys(value, path, ['sourceLayers', 'wrappers', 'migrationRules'], report);
  const phaseWrappers = value as unknown as PhaseWrappersConfig;
  if (phaseWrappers.sourceLayers !== undefined) {
    collectStringRecordReport(phaseWrappers.sourceLayers, `${path}.sourceLayers`, report);
  }
  if (!Array.isArray(phaseWrappers.wrappers) || phaseWrappers.wrappers.length === 0) {
    report.errors.push(`${path}.wrappers must be a non-empty array`);
  } else {
    for (const [index, wrapper] of phaseWrappers.wrappers.entries()) {
      collectPhaseWrapperReport(wrapper, `${path}.wrappers.${index}`, report);
    }
  }
  if (phaseWrappers.migrationRules !== undefined) {
    collectStringArrayRecordReport(phaseWrappers.migrationRules, `${path}.migrationRules`, report);
  }
}

function collectPhaseWrapperReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }
  requireOnlyKnownKeys(value, path, ['id', 'legacyName', 'role', 'goal', 'primaryTools', 'requiredReads', 'inputs', 'outputs', 'fallback', 'requiredGates', 'blockingRules'], report);
  if (typeof value.id !== 'string' || value.id.length === 0) {
    report.errors.push(`${path}.id is required`);
  }
  if (value.role === undefined && value.goal === undefined) {
    report.errors.push(`${path}.role or ${path}.goal is required`);
  }
  for (const field of ['legacyName', 'role', 'goal'] as const) {
    if (value[field] !== undefined && (typeof value[field] !== 'string' || value[field].length === 0)) {
      report.errors.push(`${path}.${field} must be a non-empty string`);
    }
  }
  requireOptionalStringArray(value.outputs, `${path}.outputs`, report);
  for (const field of ['primaryTools', 'requiredReads', 'inputs', 'fallback', 'requiredGates', 'blockingRules'] as const) {
    if (value[field] !== undefined) requireOptionalStringArray(value[field], `${path}.${field}`, report);
  }
}

function collectStringRecordReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value) || Object.keys(value).length === 0) {
    report.errors.push(`${path} must be a non-empty object`);
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== 'string' || item.length === 0) {
      report.errors.push(`${path}.${key} must be a non-empty string`);
    }
  }
}

function collectStringArrayRecordReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value) || Object.keys(value).length === 0) {
    report.errors.push(`${path} must be a non-empty object`);
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    requireOptionalStringArray(item, `${path}.${key}`, report);
  }
}

function collectWorkflowReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }

  requireOnlyKnownKeys(value, path, ['scope', 'sourceOfTruth', 'runtimeRules', 'triggers'], report);
  const workflow = value as unknown as WorkflowConfig;
  if (workflow.scope !== undefined && (typeof workflow.scope !== 'string' || workflow.scope.length === 0)) {
    report.errors.push(`${path}.scope must be a non-empty string`);
  }
  if (workflow.runtimeRules !== undefined) {
    requireOptionalStringArray(workflow.runtimeRules, `${path}.runtimeRules`, report);
  }
  if (workflow.sourceOfTruth !== undefined) {
    if (!Array.isArray(workflow.sourceOfTruth) || workflow.sourceOfTruth.length === 0) {
      report.errors.push(`${path}.sourceOfTruth must be a non-empty array`);
    } else {
      for (const [index, source] of workflow.sourceOfTruth.entries()) {
        const sourcePath = `${path}.sourceOfTruth.${index}`;
        if (!isRecord(source)) {
          report.errors.push(`${sourcePath} must be an object`);
          continue;
        }
        requireOnlyKnownKeys(source, sourcePath, ['label', 'path', 'description'], report);
        if (typeof source.label !== 'string' || source.label.length === 0) {
          report.errors.push(`${sourcePath}.label is required`);
        }
        if (source.path !== undefined && (typeof source.path !== 'string' || source.path.length === 0)) {
          report.errors.push(`${sourcePath}.path must be a non-empty string`);
        }
        if (source.description !== undefined && (typeof source.description !== 'string' || source.description.length === 0)) {
          report.errors.push(`${sourcePath}.description must be a non-empty string`);
        }
      }
    }
  }
  if (workflow.triggers !== undefined) {
    if (!Array.isArray(workflow.triggers)) {
      report.errors.push(`${path}.triggers must be an array`);
    } else {
      for (const [index, trigger] of workflow.triggers.entries()) {
        const triggerPath = `${path}.triggers.${index}`;
        if (!isRecord(trigger)) {
          report.errors.push(`${triggerPath} must be an object`);
          continue;
        }
        requireOnlyKnownKeys(trigger, triggerPath, ['title', 'when', 'steps'], report);
        if (typeof trigger.title !== 'string' || trigger.title.length === 0) {
          report.errors.push(`${triggerPath}.title must be a non-empty string`);
        }
        if (typeof trigger.when !== 'string' || trigger.when.length === 0) {
          report.errors.push(`${triggerPath}.when must be a non-empty string`);
        }
        requireOptionalStringArray(trigger.steps, `${triggerPath}.steps`, report);
      }
    }
  }
}

function requireOptionalStringArray(value: unknown, path: string, report: DoctorReport): void {
  if (!Array.isArray(value) || value.length === 0) {
    report.errors.push(`${path} must be a non-empty array`);
    return;
  }
  if (!value.every((item) => typeof item === 'string' && item.length > 0)) {
    report.errors.push(`${path} must contain only non-empty strings`);
  }
}

function collectVerificationReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }

  requireOnlyKnownKeys(value, path, ['commands'], report);
  const suite = value as unknown as VerificationSuiteConfig;
  if (!Array.isArray(suite.commands) || suite.commands.length === 0) {
    report.errors.push(`${path}.commands must be a non-empty array`);
    return;
  }

  for (const [index, command] of suite.commands.entries()) {
    const commandPath = `${path}.commands.${index}`;
    if (!isRecord(command)) {
      report.errors.push(`${commandPath} must be an object`);
      continue;
    }
    requireOnlyKnownKeys(command, commandPath, ['id', 'command', 'description'], report);
    if (typeof command.id !== 'string' || command.id.length === 0) {
      report.errors.push(`${commandPath}.id is required`);
    }
    if (typeof command.command !== 'string' || command.command.length === 0) {
      report.errors.push(`${commandPath}.command is required`);
    }
    if (command.description !== undefined && typeof command.description !== 'string') {
      report.errors.push(`${commandPath}.description must be a string`);
    }
  }
}

export function buildVerificationSuite(config: AgentFabricConfig): VerificationSuiteConfig {
  return config.verification ?? { commands: [] };
}

export function buildWorkflowCapabilities(config: AgentFabricConfig): WorkflowCapabilitiesConfig {
  return config.capabilities ?? defaultWorkflowCapabilities();
}

const OPENSPEC_CODEX_VERSION = '1.10.0';
const GSD_CORE_CODEX_VERSION = '1.11.0';
const SUPERPOWERS_CODEX_REF = 'b36e0829c6d0140e93cfef2ca599b1b07d4a7797';
const SUPERPOWERS_CODEX_SOURCE_URL = 'https://github.com/obra/superpowers.git';
const SUPERPOWERS_CODEX_SYNC_COMMAND = `mkdir -p .codex/vendor .codex/skills && if [ ! -d .codex/vendor/superpowers/.git ]; then git clone ${SUPERPOWERS_CODEX_SOURCE_URL} .codex/vendor/superpowers; fi && git -C .codex/vendor/superpowers fetch --tags origin && git -C .codex/vendor/superpowers checkout --force ${SUPERPOWERS_CODEX_REF} && find .codex/skills -maxdepth 1 -type l -name "superpowers-*" -delete && for skill in .codex/vendor/superpowers/skills/*; do name=$(basename "$skill"); ln -sfn "../vendor/superpowers/skills/$name" ".codex/skills/superpowers-$name"; done`;

export function defaultWorkflowCapabilities(): WorkflowCapabilitiesConfig {
  return {
    version: 1,
    capabilities: [
      {
        id: 'openspec-codex-skills',
        purpose: 'Use official OpenSpec Codex skills for durable facts, changes, specs, and archive workflows instead of reimplementing OpenSpec flows in AGENTS.md.',
        provider: 'official-openspec-cli',
        version: OPENSPEC_CODEX_VERSION,
        runtimes: ['codex'],
        installCommand: `npx --yes @fission-ai/openspec@${OPENSPEC_CODEX_VERSION} init . --tools codex`,
        updateCommand: `npx --yes @fission-ai/openspec@${OPENSPEC_CODEX_VERSION} update`,
        skillPaths: ['.agents/skills/openspec-*/SKILL.md'],
        requiredFor: ['OpenSpec change proposal, spec, task, and archive work'],
        notes: [
          'Run the install command from the workspace root after agent-fabric init or blueprint create.',
          'Keep the skill content maintained by the official OpenSpec CLI; Agent Fabric records and verifies the capability contract only.',
        ],
      },
      {
        id: 'gsd-codex-skills',
        purpose: 'Use official GSD Core Codex skills for execution planning, phase loops, context capture, and verification handoffs instead of reimplementing GSD flows in AGENTS.md.',
        provider: 'official-gsd-core-cli',
        version: GSD_CORE_CODEX_VERSION,
        runtimes: ['codex'],
        installCommand: `npx --yes @opengsd/gsd-core@${GSD_CORE_CODEX_VERSION} --codex --local --profile=core`,
        skillPaths: ['.codex/skills/gsd-*/SKILL.md', '.codex/gsd-core/VERSION'],
        requiredFor: ['GSD phase planning, execution loops, state capture, and verification handoff work'],
        notes: [
          'Run the install command from the workspace root after agent-fabric init or blueprint create when Codex should use project-local GSD skills.',
          'Keep GSD skill and runtime assets maintained by the official @opengsd/gsd-core installer; Agent Fabric records and verifies the capability contract only.',
        ],
      },
      {
        id: 'superpowers-codex-skills',
        purpose: 'Use official Superpowers skill content for brainstorming, planning, TDD, review, and verification gates without depending on hand-written AGENTS.md workflow loops.',
        provider: 'official-superpowers-repo',
        sourceUrl: SUPERPOWERS_CODEX_SOURCE_URL,
        sourceRef: SUPERPOWERS_CODEX_REF,
        runtimes: ['codex'],
        installCommand: SUPERPOWERS_CODEX_SYNC_COMMAND,
        skillPaths: ['.codex/skills/superpowers-*/SKILL.md'],
        requiredFor: ['Superpowers brainstorming, planning, TDD, code review, and verification quality gates'],
        notes: [
          'Codex also exposes Superpowers through the official plugin marketplace; this project-local mirror keeps the capability visible and refreshable from the workspace root.',
          'Keep the skill content maintained by the official Superpowers repository; Agent Fabric records and verifies the capability contract only.',
        ],
      },
    ],
  };
}

function requireOnlyKnownKeys(value: Record<string, unknown>, path: string, allowedKeys: string[], report: DoctorReport): void {
  for (const key of Object.keys(value)) {
    if (!allowedKeys.includes(key)) {
      report.errors.push(`${path}.${key} is not supported`);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function buildRegistry(config: AgentFabricConfig): Registry {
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
    workflow: buildWorkflow(config),
    defaults: {
      deviationPolicy: `Changes that diverge from specs or plans must be recorded before continuing implementation.`,
      contextFile: `${docsDir}/current/CONTEXT.md`,
      tddPolicy: `Use test-first development when the task or risk profile calls for it.`,
      responseContract: 'Project-specific response contracts must be documented in specs.',
    },
    projects,
  };
}

function buildWorkflow(config: AgentFabricConfig): Registry['workflow'] {
  return {
    scope: config.workflow?.scope ?? `${config.project.name} workspace and linked implementation projects`,
    sourceOfTruth: config.workflow?.sourceOfTruth ?? [
      { label: 'Agent Registry', path: 'agent-workflow/agents.json' },
      { label: 'Workflow Capabilities', path: 'agent-workflow/capabilities.json' },
      { label: 'Quality Gates', path: 'agent-workflow/policies.json' },
      { label: 'Phase Wrappers', path: 'agent-workflow/phase-wrappers.json' },
      { label: 'Verification Suite', path: 'agent-workflow/verification.json' },
      { label: 'OpenSpec Specs', path: 'openspec/specs/' },
      { label: 'GSD State', path: '.planning/' },
    ],
    runtimeRules: config.workflow?.runtimeRules ?? [
      'Confirm the target project entry before editing implementation files.',
      "Keep changes inside the selected project's write scope unless a controller splits cross-project work.",
      'Do not edit protected scopes directly from a subproject task.',
      'Run verification commands before claiming completion.',
      'If generated runtime files drift, run agent-fabric generate and agent-fabric generate --check.',
    ],
    triggers: config.workflow?.triggers ?? [],
  };
}

export function readRegistry(target: string): Registry {
  return JSON.parse(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8')) as Registry;
}
