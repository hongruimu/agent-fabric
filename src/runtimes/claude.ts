import { fail } from '../core/errors.ts';
import type { GeneratedFile, Registry } from '../types.ts';
import { bulletList, renderWorkflowTriggers, sourceList, verificationBullets } from './helpers.ts';

export function renderClaudeFiles(registry: Registry, agent?: string): GeneratedFile[] {
  return selectProjects(registry, agent).map(([_id, project]) => [
    project.runtimeAgentFile,
    renderClaudeAgent(registry, project),
  ]);
}

function renderClaudeAgent(registry: Registry, project: Registry['projects'][string]): string {
  return `---\nname: ${project.agentName}\ndescription: ${project.displayName} implementation agent for ${project.root}.\ntools: Read, Edit, Write, Glob, Grep, Bash\nmodel: sonnet\n---\n\n# ${project.displayName} Agent\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime claude\` after changing the registry.\n\nYou are responsible for \`${project.root}\` (${project.purpose}).\n${project.actualPath ? `\nActual implementation path: \`${project.actualPath}\`.\n` : ''}\n## Workflow Scope\n\n${registry.workflow.scope}\n\n## Source Of Truth\n\n${sourceList(registry.workflow.sourceOfTruth)}\n\n## Runtime Rules\n\n${bulletList(registry.workflow.runtimeRules)}\n\n${renderWorkflowTriggers(registry.workflow.triggers)}## Required Reads\n\n${bulletList(project.readBefore, true)}\n\n## Write Scope\n\n${bulletList(project.writeScope, true)}\n\n## Protected Scope\n\n${bulletList(project.protectedScope, true)}\n\n## Stack\n\n- \`${project.stack}\`\n\n## Constraints\n\n${bulletList(project.constraints)}\n\n## Verification Commands\n\n${verificationBullets(project.verifyCommands)}\n\n## Completion Report\n\n${bulletList(project.completionReport)}\n`;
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
