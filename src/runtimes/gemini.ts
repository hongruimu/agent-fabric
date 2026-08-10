import type { GeneratedFile, Registry } from '../types.ts';
import { indentedBullets } from './helpers.ts';

export function renderGeminiFiles(registry: Registry): GeneratedFile[] {
  return [['GEMINI.md', renderGeminiInstructions(registry)]];
}

function renderGeminiInstructions(registry: Registry): string {
  return `# GEMINI.md\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime gemini\` after changing the registry.\n\nUse \`agent-workflow/agents.json\` as the source of truth for project boundaries. Use \`agent-workflow/policies.json\` for quality gates and \`agent-workflow/phase-wrappers.json\` for phase routing.\n\n## Operating Rules\n\n- Read required context before implementation.\n- Respect write scopes and protected scopes.\n- Split cross-project work before implementation.\n- Preserve OpenSpec as the facts layer and \`.planning/\` as execution state.\n- Run verification commands before claiming completion.\n\n## Project Boundaries\n\n${projectSections(registry)}\n`;
}

function projectSections(registry: Registry): string {
  return Object.entries(registry.projects).map(([id, project]) => `### ${id}\n\n- Agent: \`${project.agentName}\`\n- Purpose: ${project.purpose}\n- Root: \`${project.root}\`\n- Write Scope:\n${indentedBullets(project.writeScope, true)}- Protected Scope:\n${indentedBullets(project.protectedScope, true)}- Required Reads:\n${indentedBullets(project.readBefore, true)}- Verification Commands:\n${indentedBullets(project.verifyCommands, true)}- Constraints:\n${indentedBullets(project.constraints)}`).join('\n\n');
}
