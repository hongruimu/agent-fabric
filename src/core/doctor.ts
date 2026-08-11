import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DoctorReport } from '../types.ts';

export function collectDoctorReport(target: string): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  checkRegistrySource(target, report);
  checkPolicySource(target, report);
  checkPhaseWrapperSource(target, report);
  checkVerificationSource(target, report);
  checkTemplateFiles(target, report);
  return report;
}

function checkRegistrySource(target: string, report: DoctorReport): void {
  const path = 'agent-workflow/agents.json';
  const before = report.errors.length;
  const doc = readJsonForDoctor(target, path, report);
  if (!isRecord(doc)) return;

  requireRecord(doc, 'registry', 'metadata', report);
  const workflow = requireRecord(doc, 'registry', 'workflow', report);
  requireRecord(doc, 'registry', 'defaults', report);
  const projects = requireRecord(doc, 'registry', 'projects', report);
  if (workflow) {
    requireNonEmptyString(workflow, 'registry.workflow', 'scope', report);
    requireWorkflowSources(workflow, 'registry.workflow', 'sourceOfTruth', report);
    requireNonEmptyStringArray(workflow, 'registry.workflow', 'runtimeRules', report);
  }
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
    if (value.actualPath !== undefined) {
      requireNonEmptyString(value, projectPath, 'actualPath', report);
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

function checkVerificationSource(target: string, report: DoctorReport): void {
  const path = 'agent-workflow/verification.json';
  const before = report.errors.length;
  const doc = readJsonForDoctor(target, path, report);
  if (!isRecord(doc)) return;

  const commands = doc.commands;
  if (!Array.isArray(commands)) {
    report.errors.push('verification.commands must be an array');
    return;
  }

  for (const [index, command] of commands.entries()) {
    const commandPath = `verification.commands.${index}`;
    if (!isRecord(command)) {
      report.errors.push(`${commandPath} must be an object`);
      continue;
    }
    requireNonEmptyString(command, commandPath, 'id', report);
    requireNonEmptyString(command, commandPath, 'command', report);
    if (command.description !== undefined) {
      requireNonEmptyString(command, commandPath, 'description', report);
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

function requireWorkflowSources(
  parent: Record<string, unknown>,
  path: string,
  field: string,
  report: DoctorReport,
): void {
  const value = parent[field];
  if (!Array.isArray(value) || value.length === 0) {
    report.errors.push(`${path}.${field} must be a non-empty array`);
    return;
  }

  for (const [index, source] of value.entries()) {
    const sourcePath = `${path}.${field}.${index}`;
    if (!isRecord(source)) {
      report.errors.push(`${sourcePath} must be an object`);
      continue;
    }
    requireNonEmptyString(source, sourcePath, 'label', report);
    if (source.path !== undefined) {
      requireNonEmptyString(source, sourcePath, 'path', report);
    }
    if (source.description !== undefined) {
      requireNonEmptyString(source, sourcePath, 'description', report);
    }
  }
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
