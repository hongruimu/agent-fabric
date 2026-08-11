import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fail } from '../core/errors.ts';
import type { AgentFabricConfig } from '../types.ts';
import { currentCliCommand, optionalString, removeEmpty } from './utils.ts';

export function buildConfigDraftFromCodexAgents(target: string): AgentFabricConfig {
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

export function buildConfigDraftFromGeminiAgents(target: string): AgentFabricConfig {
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

export function buildConfigDraftFromClaudeAgents(target: string): AgentFabricConfig {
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
