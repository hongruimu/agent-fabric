import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { agentFabricConfigSchema } from '../core/schema.ts';
import { fail } from '../core/errors.ts';
import { parseYaml } from '../core/yaml.ts';
import type { AgentFabricConfig, InspectImporter, ParsedArgs, PhaseWrappersConfig, PoliciesConfig, Registry, VerificationSuiteConfig } from '../types.ts';

export function inspectProject(args: ParsedArgs): void {
  const target = resolve(args.target ?? '.');
  const config = buildConfigDraft(target, args.from ?? 'auto');
  const content = `${JSON.stringify({ $schema: agentFabricConfigSchema.$id, ...config }, null, 2)}\n`;

  if (args.report) {
    process.stderr.write(formatInspectGapReport(collectInspectGaps(config)));
  }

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

function collectInspectGaps(config: AgentFabricConfig): string[] {
  const gaps: string[] = [];
  if (!config.policies) gaps.push('policies not recovered; review quality gates and risk levels.');
  if (!config.phaseWrappers) gaps.push('phaseWrappers not recovered; review lifecycle routing.');

  const commands = config.verification?.commands ?? [];
  if (commands.length === 0) {
    gaps.push('verification.commands is empty; add reproducible local or CI checks.');
  } else if (commands.length === 1 && commands[0].id === 'runtime-drift') {
    gaps.push('verification.commands only contains default runtime-drift; review project verification suite.');
  }

  for (const project of config.projects) {
    collectProjectGaps(project, gaps);
  }

  return gaps;
}

function collectProjectGaps(project: AgentFabricConfig['projects'][number], gaps: string[]): void {
  if (project.stack === 'unknown') gaps.push(`project ${project.id} stack is unknown; review technology stack.`);
  collectReviewRequired(project.id, 'writeScope', project.writeScope, gaps);
  collectReviewRequired(project.id, 'protectedScope', project.protectedScope, gaps);
  collectReviewRequired(project.id, 'readBefore', project.readBefore, gaps);
  collectReviewRequired(project.id, 'verifyCommands', project.verifyCommands, gaps);
}

function collectReviewRequired(projectId: string, field: string, values: string[], gaps: string[]): void {
  if (values.includes('<review-required>')) gaps.push(`project ${projectId} ${field} contains <review-required>; replace with concrete values.`);
}

function formatInspectGapReport(gaps: string[]): string {
  if (gaps.length === 0) return 'Inspect Gap Report\nOK no review gaps detected.\n';
  return `Inspect Gap Report\n${gaps.map((gap) => `WARN ${gap}`).join('\n')}\n`;
}

function buildConfigDraft(target: string, importer: InspectImporter): AgentFabricConfig {
  switch (importer) {
    case 'auto':
      return buildConfigDraftAuto(target);
    case 'fabric-json':
      return buildConfigDraftFromJson(target);
    case 'legacy-yaml':
      return buildConfigDraftFromYaml(target);
    case 'codex-agents':
      return buildConfigDraftFromCodexAgents(target);
    case 'claude-agents':
      return buildConfigDraftFromClaudeAgents(target);
    case 'gemini-agents':
      return buildConfigDraftFromGeminiAgents(target);
  }
}

function buildConfigDraftAuto(target: string): AgentFabricConfig {
  if (existsSync(resolve(target, 'agent-workflow/agents.json'))) return buildConfigDraftFromJson(target);
  if (existsSync(resolve(target, 'agent-workflow/agents.yml'))) return buildConfigDraftFromYaml(target);
  if (existsSync(resolve(target, 'AGENTS.md'))) return buildConfigDraftFromCodexAgents(target);
  if (existsSync(resolve(target, '.claude/agents'))) return buildConfigDraftFromClaudeAgents(target);
  if (existsSync(resolve(target, 'GEMINI.md'))) return buildConfigDraftFromGeminiAgents(target);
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

function buildConfigDraftFromCodexAgents(target: string): AgentFabricConfig {
  return buildConfigDraftFromRootRuntimeMarkdown(target, {
    path: 'AGENTS.md',
    runtimeName: 'Codex',
    projectName: 'codex-agents-workspace',
    description: 'Imported from Codex AGENTS.md runtime instructions.',
    rulesHeading: 'Runtime Rules',
    fallbackScope: 'Imported Codex runtime workspace.',
    fallbackSourceOfTruth: { label: 'Codex Runtime', path: 'AGENTS.md' },
  });
}

function buildConfigDraftFromGeminiAgents(target: string): AgentFabricConfig {
  return buildConfigDraftFromRootRuntimeMarkdown(target, {
    path: 'GEMINI.md',
    runtimeName: 'Gemini',
    projectName: 'gemini-agents-workspace',
    description: 'Imported from Gemini GEMINI.md runtime instructions.',
    rulesHeading: 'Operating Rules',
    fallbackScope: 'Imported Gemini runtime workspace.',
    fallbackSourceOfTruth: { label: 'Gemini Runtime', path: 'GEMINI.md' },
  });
}

function buildConfigDraftFromRootRuntimeMarkdown(target: string, options: {
  path: string;
  runtimeName: string;
  projectName: string;
  description: string;
  rulesHeading: string;
  fallbackScope: string;
  fallbackSourceOfTruth: NonNullable<AgentFabricConfig['workflow']>['sourceOfTruth'][number];
}): AgentFabricConfig {
  const path = resolve(target, options.path);
  if (!existsSync(path)) fail(`${options.path} does not exist`);
  const content = readFileSync(path, 'utf8');
  const scope = sectionContent(content, 'Scope') || options.fallbackScope;
  const sourceOfTruth = parseSourceOfTruth(sectionContent(content, 'Source Of Truth'));
  const runtimeRules = parseBullets(sectionContent(content, options.rulesHeading));
  const projects = parseProjectBoundaries(sectionContent(content, 'Project Boundaries'));

  return {
    project: {
      name: inferSharedProjectPrefix(projects) ?? options.projectName,
      description: options.description,
    },
    workflow: {
      scope,
      sourceOfTruth: sourceOfTruth.length > 0 ? sourceOfTruth : [options.fallbackSourceOfTruth],
      runtimeRules: runtimeRules.length > 0 ? runtimeRules : [`Review imported ${options.runtimeName} runtime instructions before implementation.`],
    },
    projects,
    verification: runtimeDriftVerification(),
  };
}

function buildConfigDraftFromClaudeAgents(target: string): AgentFabricConfig {
  const directory = resolve(target, '.claude/agents');
  if (!existsSync(directory)) fail('.claude/agents does not exist');
  const files = readdirSync(directory).filter((file) => file.endsWith('.md')).sort();
  if (files.length === 0) fail('.claude/agents does not contain agent markdown files');
  const parsed = files.map((file) => parseClaudeAgent(readFileSync(resolve(directory, file), 'utf8'), file));
  const first = parsed[0];

  return {
    project: {
      name: inferSharedProjectPrefix(parsed.map((agent) => agent.project)) ?? 'claude-agents-workspace',
      description: 'Imported from Claude agent runtime instructions.',
    },
    workflow: {
      scope: first.scope ?? 'Imported Claude agents workspace.',
      sourceOfTruth: first.sourceOfTruth.length > 0 ? first.sourceOfTruth : [{ label: 'Claude Agents', path: '.claude/agents/' }],
      runtimeRules: first.runtimeRules.length > 0 ? first.runtimeRules : ['Review imported Claude agent instructions before implementation.'],
    },
    projects: parsed.map((agent) => agent.project),
    verification: runtimeDriftVerification(),
  };
}

function runtimeDriftVerification(): NonNullable<AgentFabricConfig['verification']> {
  return {
    commands: [
      {
        id: 'runtime-drift',
        command: `${currentCliCommand()} generate --runtime all --target . --check`,
        description: 'Ensure generated runtime instructions match Agent Fabric workflow sources.',
      },
    ],
  };
}

function parseClaudeAgent(content: string, filename: string): {
  project: AgentFabricConfig['projects'][number];
  scope?: string;
  sourceOfTruth: NonNullable<AgentFabricConfig['workflow']>['sourceOfTruth'];
  runtimeRules: string[];
} {
  const frontmatter = parseFrontmatter(content);
  const responsibility = /You are responsible for `([^`]+)` \(([^)]+)\)\./.exec(content);
  const root = responsibility?.[1] ?? filename.replace(/\.md$/, '');
  const purpose = responsibility?.[2] ?? 'Imported Claude agent project.';
  const actualPath = /Actual implementation path: `([^`]+)`\./.exec(content)?.[1];
  const id = inferProjectId(root, frontmatter.name ?? filename.replace(/\.md$/, ''));
  const project = removeEmpty({
    id,
    displayName: headingTitle(content) ?? id,
    agentName: frontmatter.name ?? filename.replace(/\.md$/, ''),
    root,
    actualPath,
    purpose,
    stack: parseBullets(sectionContent(content, 'Stack'))[0] ?? 'unknown',
    writeScope: parseSectionBullets(content, 'Write Scope', [`${root}/**`]),
    protectedScope: parseSectionBullets(content, 'Protected Scope', ['<review-required>']),
    readBefore: parseSectionBullets(content, 'Required Reads', ['<review-required>']),
    verifyCommands: parseSectionBullets(content, 'Verification Commands', ['<review-required>']),
    constraints: parseSectionBullets(content, 'Constraints', ['Review imported Claude agent constraints.']),
    completionReport: parseSectionBullets(content, 'Completion Report', ['Changed files', 'Verification evidence']),
  }) as AgentFabricConfig['projects'][number];

  return {
    project,
    scope: sectionContent(content, 'Workflow Scope') || undefined,
    sourceOfTruth: parseSourceOfTruth(sectionContent(content, 'Source Of Truth')),
    runtimeRules: parseBullets(sectionContent(content, 'Runtime Rules')),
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

function parseProjectBoundaries(content: string): AgentFabricConfig['projects'] {
  const chunks = splitSubsections(content);
  if (chunks.length === 0) fail('AGENTS.md Project Boundaries section is required');
  return chunks.map(({ title, body }) => {
    const scalarFields = parseScalarFields(body);
    const project: AgentFabricConfig['projects'][number] = {
      id: title,
      displayName: title,
      agentName: scalarFields.Agent ?? `${title}-agent`,
      purpose: scalarFields.Purpose ?? 'Imported project boundary.',
      root: scalarFields.Root ?? title,
      ...(scalarFields['Actual Path'] ? { actualPath: scalarFields['Actual Path'] } : {}),
      stack: scalarFields.Stack ?? 'unknown',
      writeScope: parseNamedList(body, 'Write Scope', [`${scalarFields.Root ?? title}/**`]),
      protectedScope: parseNamedList(body, 'Protected Scope', ['<review-required>']),
      readBefore: parseNamedList(body, 'Required Reads', ['<review-required>']),
      verifyCommands: parseNamedList(body, 'Verification Commands', ['<review-required>']),
      constraints: parseNamedList(body, 'Constraints', ['Review imported AGENTS.md constraints.']),
      completionReport: parseNamedList(body, 'Completion Report', ['Changed files', 'Verification evidence']),
    };
    return project;
  });
}

function sectionContent(content: string, heading: string): string {
  const pattern = new RegExp(`^## ${escapeRegExp(heading)}\\s*$`, 'm');
  const match = pattern.exec(content);
  if (!match) return '';
  const start = match.index + match[0].length;
  const rest = content.slice(start);
  const next = /^## /m.exec(rest);
  return (next ? rest.slice(0, next.index) : rest).trim();
}

function splitSubsections(content: string): Array<{ title: string; body: string }> {
  const matches = [...content.matchAll(/^### (.+)$/gm)];
  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index ?? content.length : content.length;
    return { title: match[1].trim(), body: content.slice(start, end).trim() };
  });
}

function parseScalarFields(content: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const match of content.matchAll(/^- ([^:\n]+):\s*(.+)$/gm)) {
    fields[match[1].trim()] = stripCode(match[2].trim());
  }
  return fields;
}

function parseSourceOfTruth(content: string): NonNullable<AgentFabricConfig['workflow']>['sourceOfTruth'] {
  return parseBullets(content).map((bullet) => {
    const separator = bullet.indexOf(':');
    if (separator === -1) return { label: bullet };
    const label = bullet.slice(0, separator).trim();
    const value = stripCode(bullet.slice(separator + 1).trim());
    return value ? { label, path: value } : { label };
  });
}

function parseNamedList(content: string, name: string, fallback: string[]): string[] {
  const lines = content.split('\n');
  const start = lines.findIndex((line) => line.trim() === `- ${name}:`);
  if (start === -1) return fallback;
  const values: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^- [^\n]+/.test(line)) break;
    const match = /^\s+-\s+(.+)$/.exec(line);
    if (match) values.push(stripCode(match[1].trim()));
  }
  return values.length > 0 ? values : fallback;
}

function parseSectionBullets(content: string, name: string, fallback: string[]): string[] {
  const values = parseBullets(sectionContent(content, name));
  return values.length > 0 ? values : fallback;
}

function parseBullets(content: string): string[] {
  return [...content.matchAll(/^-\s+(.+)$/gm)].map((match) => stripCode(match[1].trim()));
}

function stripCode(value: string): string {
  return value.replace(/^`(.+)`$/, '$1');
}

function inferProjectNameFromProjects(projects: AgentFabricConfig['projects']): string | undefined {
  return inferSharedProjectPrefix(projects) ?? 'codex-agents-workspace';
}

function inferSharedProjectPrefix(projects: AgentFabricConfig['projects']): string | undefined {
  if (projects.length === 0) return undefined;
  const prefixes = projects.map((project) => project.id.split('-')[0]).filter(Boolean);
  const [first] = prefixes;
  if (first && prefixes.every((prefix) => prefix === first) && projects.some((project) => project.id.includes('-'))) return first;
  return undefined;
}

function inferProjectId(root: string, agentName: string): string {
  const rootLeaf = root.split('/').filter(Boolean).at(-1);
  if (rootLeaf) return rootLeaf;
  return agentName.replace(/-agent$/, '').replace(/-impl$/, '');
}

function parseFrontmatter(content: string): Record<string, string> {
  if (!content.startsWith('---\n')) return {};
  const end = content.indexOf('\n---\n', 4);
  if (end === -1) return {};
  const body = content.slice(4, end);
  const result: Record<string, string> = {};
  for (const line of body.split('\n')) {
    const separator = line.indexOf(':');
    if (separator === -1) continue;
    result[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return result;
}

function headingTitle(content: string): string | undefined {
  return /^#\s+(.+)$/m.exec(content)?.[1].trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
