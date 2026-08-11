import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fail } from './errors.ts';
import type { AgentFabricConfig, DoctorReport, Registry, VerificationSuiteConfig, WorkflowConfig } from '../types.ts';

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

  requireOnlyKnownKeys(config, 'config', ['$schema', 'project', 'workflow', 'projects', 'verification'], report);

  if (!isRecord(config.project)) {
    report.errors.push('config.project must be an object');
  } else {
    requireOnlyKnownKeys(config.project, 'config.project', ['name', 'description', 'docsDir'], report);
    if (typeof config.project.name !== 'string' || config.project.name.length === 0) {
      report.errors.push('config.project.name is required');
    }
  }

  if (!Array.isArray(config.projects) || config.projects.length === 0) {
    report.errors.push('config.projects must be a non-empty array');
    return report;
  }

  if (config.workflow !== undefined) {
    collectWorkflowReport(config.workflow, 'config.workflow', report);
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
    for (const field of ['writeScope', 'protectedScope', 'readBefore', 'verifyCommands', 'constraints', 'completionReport'] as const) {
      if (!Array.isArray(project[field]) || project[field].length === 0) {
        report.errors.push(`${projectPath}.${field} must be a non-empty array`);
      } else if (!project[field].every((item) => typeof item === 'string' && item.length > 0)) {
        report.errors.push(`${projectPath}.${field} must contain only non-empty strings`);
      }
    }
  }

  if (config.verification !== undefined) {
    collectVerificationReport(config.verification, 'config.verification', report);
  }

  return report;
}

function collectWorkflowReport(value: unknown, path: string, report: DoctorReport): void {
  if (!isRecord(value)) {
    report.errors.push(`${path} must be an object`);
    return;
  }

  requireOnlyKnownKeys(value, path, ['scope', 'sourceOfTruth', 'runtimeRules'], report);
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
  };
}

export function readRegistry(target: string): Registry {
  return JSON.parse(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8')) as Registry;
}
