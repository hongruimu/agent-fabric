import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fail } from './errors.ts';
import type { AgentFabricConfig, DoctorReport, Registry } from '../types.ts';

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

  requireOnlyKnownKeys(config, 'config', ['$schema', 'project', 'projects'], report);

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
    for (const field of ['writeScope', 'protectedScope', 'readBefore', 'verifyCommands', 'constraints', 'completionReport'] as const) {
      if (!Array.isArray(project[field]) || project[field].length === 0) {
        report.errors.push(`${projectPath}.${field} must be a non-empty array`);
      } else if (!project[field].every((item) => typeof item === 'string' && item.length > 0)) {
        report.errors.push(`${projectPath}.${field} must contain only non-empty strings`);
      }
    }
  }

  return report;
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
    defaults: {
      deviationPolicy: `Changes that diverge from specs or plans must be recorded before continuing implementation.`,
      contextFile: `${docsDir}/current/CONTEXT.md`,
      tddPolicy: `Use test-first development when the task or risk profile calls for it.`,
      responseContract: 'Project-specific response contracts must be documented in specs.',
    },
    projects,
  };
}

export function readRegistry(target: string): Registry {
  return JSON.parse(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8')) as Registry;
}
