import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DoctorReport } from '../types.ts';

const agentFabricOpenSpecSchema = 'agent-fabric-governed';

export function collectDoctorReport(target: string): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  checkRegistrySource(target, report);
  checkCapabilitiesSource(target, report);
  checkPolicySource(target, report);
  checkPhaseWrapperSource(target, report);
  checkVerificationSource(target, report);
  checkTemplateFiles(target, report);
  checkOpenSpecLocalSchema(target, report);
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
    for (const field of ['writeScope', 'protectedScope', 'readBefore', 'constraints', 'completionReport']) {
      requireNonEmptyStringArray(value, projectPath, field, report);
    }
    requireStringArray(value, projectPath, 'verifyCommands', report);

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

function checkCapabilitiesSource(target: string, report: DoctorReport): void {
  const path = 'agent-workflow/capabilities.json';
  const before = report.errors.length;
  if (!existsSync(join(target, path))) {
    report.ok.push(`${path} not present; legacy artifact set`);
    return;
  }
  const doc = readJsonForDoctor(target, path, report);
  if (!isRecord(doc)) return;

  if (doc.version !== undefined && (typeof doc.version !== 'number' || !Number.isInteger(doc.version) || doc.version < 1)) {
    report.errors.push('capabilities.version must be a positive integer');
  }
  const capabilities = doc.capabilities;
  if (!Array.isArray(capabilities) || capabilities.length === 0) {
    report.errors.push('capabilities.capabilities must be a non-empty array');
    return;
  }

  for (const [index, capability] of capabilities.entries()) {
    const capabilityPath = `capabilities.capabilities.${index}`;
    if (!isRecord(capability)) {
      report.errors.push(`${capabilityPath} must be an object`);
      continue;
    }
    for (const field of ['id', 'purpose', 'provider'] as const) {
      requireNonEmptyString(capability, capabilityPath, field, report);
    }
    for (const field of ['version', 'sourceRef', 'sourceUrl'] as const) {
      if (capability[field] !== undefined) requireNonEmptyString(capability, capabilityPath, field, report);
    }
    for (const field of ['runtimes', 'skillPaths', 'requiredFor', 'notes'] as const) {
      if (capability[field] !== undefined) requireNonEmptyStringArray(capability, capabilityPath, field, report);
    }
    for (const field of ['installCommand', 'updateCommand'] as const) {
      if (capability[field] !== undefined) requireNonEmptyString(capability, capabilityPath, field, report);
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
  if (doc.tooling !== undefined) requireRecord(doc, 'policies', 'tooling', report);
  if (doc.fastPath !== undefined) requireRecord(doc, 'policies', 'fastPath', report);
  if (doc.runtimeAdaptation !== undefined) requireRecord(doc, 'policies', 'runtimeAdaptation', report);

  const riskLevels = doc.riskLevels;
  if (isRecord(riskLevels) && Object.keys(riskLevels).length === 0) {
    report.errors.push('policies.riskLevels must be a non-empty object');
  }
  if (qualityGates && Object.keys(qualityGates).length === 0) {
    report.errors.push('policies.qualityGates must be a non-empty object');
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
    if (wrapper.goal === undefined && wrapper.role === undefined) {
      report.errors.push(`${wrapperPath}.goal or ${wrapperPath}.role is required`);
    }
    if (wrapper.goal !== undefined) requireNonEmptyString(wrapper, wrapperPath, 'goal', report);
    if (wrapper.role !== undefined) requireNonEmptyString(wrapper, wrapperPath, 'role', report);
    if (wrapper.legacyName !== undefined) requireNonEmptyString(wrapper, wrapperPath, 'legacyName', report);
    if (wrapper.inputs !== undefined) requireNonEmptyStringArray(wrapper, wrapperPath, 'inputs', report);
    if (wrapper.requiredReads !== undefined) requireNonEmptyStringArray(wrapper, wrapperPath, 'requiredReads', report);
    if (wrapper.primaryTools !== undefined) requireNonEmptyStringArray(wrapper, wrapperPath, 'primaryTools', report);
    requireNonEmptyStringArray(wrapper, wrapperPath, 'outputs', report);
    if (wrapper.requiredGates !== undefined) requireStringArray(wrapper, wrapperPath, 'requiredGates', report);
    if (wrapper.fallback !== undefined) requireStringArray(wrapper, wrapperPath, 'fallback', report);
    if (wrapper.blockingRules !== undefined) requireStringArray(wrapper, wrapperPath, 'blockingRules', report);
  }

  if (doc.migrationRules !== undefined) requireRecord(doc, 'phaseWrappers', 'migrationRules', report);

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

function checkOpenSpecLocalSchema(target: string, report: DoctorReport): void {
  const configuredSchema = readOpenSpecConfiguredSchema(target);
  if (configuredSchema !== agentFabricOpenSpecSchema) {
    report.ok.push('openspec local schema not managed by Agent Fabric');
    return;
  }

  const before = report.errors.length;
  for (const path of requiredOpenSpecSchemaFiles()) {
    if (!existsSync(join(target, path))) {
      report.errors.push(`${path} is required`);
    }
  }
  if (report.errors.length !== before) return;

  requireFileIncludes(target, 'openspec/schemas/agent-fabric-governed/schema.yaml', [
    'name: agent-fabric-governed',
    'Agent Fabric governed template',
    'GSD phase artifacts',
  ], report);
  requireFileIncludes(target, 'openspec/schemas/agent-fabric-governed/templates/proposal.md', [
    'Change Classification',
    'Affected Foundations',
    'Capabilities',
    'Minimum Slice Rationale',
    'Drift Expectations',
  ], report);
  requireFileIncludes(target, 'openspec/schemas/agent-fabric-governed/templates/design.md', [
    'Five-Step Loop',
    'Architecture Drift Control',
    'Contracts',
  ], report);
  requireFileIncludes(target, 'openspec/schemas/agent-fabric-governed/templates/tasks.md', [
    'Characterize',
    'Select',
    'Contract',
    'Implementation',
    'Verification',
    'Architecture Drift Check',
  ], report);

  if (report.errors.length === before) report.ok.push('openspec local schema');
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
    '.planning/phases/_template/OPEN_SPEC_HANDOFF.md',
    '.planning/phases/_template/PLAN.md',
    '.planning/phases/_template/SUMMARY.md',
    '.planning/phases/_template/UAT.md',
    '.planning/phases/_template/VERIFICATION.md',
  ];
}

function readOpenSpecConfiguredSchema(target: string): string | undefined {
  const path = join(target, 'openspec/config.yaml');
  if (!existsSync(path)) return undefined;

  const content = readFileSync(path, 'utf8');
  for (const line of content.split('\n')) {
    const match = /^schema:\s*([^#\s]+)\s*(?:#.*)?$/.exec(line.trim());
    if (match) return match[1];
  }
  return undefined;
}

function requiredOpenSpecSchemaFiles(): string[] {
  return [
    'openspec/schemas/agent-fabric-governed/schema.yaml',
    'openspec/schemas/agent-fabric-governed/templates/proposal.md',
    'openspec/schemas/agent-fabric-governed/templates/design.md',
    'openspec/schemas/agent-fabric-governed/templates/tasks.md',
    'openspec/schemas/agent-fabric-governed/templates/spec.md',
  ];
}

function requireFileIncludes(target: string, path: string, requiredText: string[], report: DoctorReport): void {
  const content = readFileSync(join(target, path), 'utf8');
  for (const text of requiredText) {
    if (!content.includes(text)) {
      report.errors.push(`${path} must include "${text}"`);
    }
  }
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
  if (!value.every((item) => typeof item === 'string' && item.length > 0)) {
    report.errors.push(`${path}.${field} must contain only non-empty strings`);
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
