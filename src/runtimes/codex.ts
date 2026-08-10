import type { GeneratedFile, Registry } from '../types.ts';
import { indentedBullets } from './helpers.ts';

export function renderCodexFiles(registry: Registry): GeneratedFile[] {
  return [['AGENTS.md', renderCodexInstructions(registry)]];
}

function renderCodexInstructions(registry: Registry): string {
  return `# AGENTS.md\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime codex\` after changing the registry.\n\n## Source Of Truth\n\n- Agent Registry: \`agent-workflow/agents.json\`\n- Quality Gates: \`agent-workflow/policies.json\`\n- Phase Wrappers: \`agent-workflow/phase-wrappers.json\`\n- OpenSpec Specs: \`openspec/specs/\`\n- GSD State: \`.planning/\`\n\n## Runtime Rules\n\n- Confirm the target project entry before editing implementation files.\n- Keep changes inside the selected project's write scope unless a controller splits cross-project work.\n- Do not edit protected scopes directly from a subproject task.\n- Run verification commands before claiming completion.\n\n## Project Boundaries\n\n${projectSections(registry)}\n`;
}

function projectSections(registry: Registry): string {
  return Object.entries(registry.projects).map(([id, project]) => `### ${id}\n\n- Agent: \`${project.agentName}\`\n- Purpose: ${project.purpose}\n- Root: \`${project.root}\`\n- Write Scope:\n${indentedBullets(project.writeScope, true)}- Protected Scope:\n${indentedBullets(project.protectedScope, true)}- Required Reads:\n${indentedBullets(project.readBefore, true)}- Verification Commands:\n${indentedBullets(project.verifyCommands, true)}- Constraints:\n${indentedBullets(project.constraints)}`).join('\n\n');
}
