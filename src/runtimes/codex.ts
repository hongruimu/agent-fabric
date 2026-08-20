import type { GeneratedFile, Registry } from '../types.ts';
import { bulletList, indentedBullets, indentedVerificationBullets, sourceList } from './helpers.ts';

export function renderCodexFiles(registry: Registry): GeneratedFile[] {
  return [['AGENTS.md', renderCodexInstructions(registry)]];
}

function renderCodexInstructions(registry: Registry): string {
  return `# AGENTS.md\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime codex\` after changing the registry.\n\n## Scope\n\n${registry.workflow.scope}\n\n## Source Of Truth\n\n${sourceList(registry.workflow.sourceOfTruth)}\n\n## Runtime Rules\n\n${bulletList(registry.workflow.runtimeRules)}\n\n## Local Workflow Capabilities\n\n- Workflow capability contracts live in \`agent-workflow/capabilities.json\`.\n- Use project-local OpenSpec Codex skills under \`.agents/skills/openspec-*\` for OpenSpec proposal, spec, task, and archive work when they are present.\n- Use project-local GSD Codex skills under \`.codex/skills/gsd-*\` for phase planning, execution loops, context capture, and verification handoffs when they are present.\n- Use project-local Superpowers Codex skills under \`.codex/skills/superpowers-*\` for brainstorming, implementation planning, TDD, review, and verification gates when they are present.\n- Provision or refresh workflow skills with the official provider commands recorded in \`agent-workflow/capabilities.json\`; do not vendor or reimplement OpenSpec, GSD, or Superpowers skill content in this file.\n- If a required local capability is missing, stop and report the missing capability and provisioning command instead of silently substituting global skills or hand-written workflow logic.\n\n## Project Boundaries\n\n${projectSections(registry)}\n`;
}

function projectSections(registry: Registry): string {
  return Object.entries(registry.projects).map(([id, project]) => `### ${id}\n\n- Agent: \`${project.agentName}\`\n- Purpose: ${project.purpose}\n- Root: \`${project.root}\`\n${project.actualPath ? `- Actual Path: \`${project.actualPath}\`\n` : ''}- Write Scope:\n${indentedBullets(project.writeScope, true)}- Protected Scope:\n${indentedBullets(project.protectedScope, true)}- Required Reads:\n${indentedBullets(project.readBefore, true)}- Verification Commands:\n${indentedVerificationBullets(project.verifyCommands)}- Constraints:\n${indentedBullets(project.constraints)}`).join('\n\n');
}
