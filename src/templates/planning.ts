import type { AgentFabricConfig } from '../types.ts';

export function renderPlanningReadme(): string {
  return `# Planning\n\nThis directory stores GSD-style execution state generated or organized by Agent Fabric.\n\n## Recommended Flow\n\n1. Copy \`.planning/phases/_template/\` to a named phase directory.\n2. Fill \`CONTEXT.md\` before implementation.\n3. Keep \`PLAN.md\` updated while work is active.\n4. Record check output in \`VERIFICATION.md\` before completion.\n5. Write \`SUMMARY.md\` and \`UAT.md\` when handing off or validating behavior.\n\n## Source Of Truth\n\n- Facts and accepted behavior live in \`openspec/\`.\n- Boundaries and runtime agents live in \`agent-workflow/agents.json\`.\n- Quality gates live in \`agent-workflow/policies.json\`.\n`;
}

export function renderPlanningProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}\n\n${config.project.description ?? 'Agent Fabric project.'}\n`;
}

export function renderPlanningState(config: AgentFabricConfig): string {
  return `# State\n\n- **Project:** ${config.project.name}\n- **OpenSpec Change:** none active\n- **Status:** Agent Fabric bootstrap initialized\n`;
}

export function renderPlanningRoadmap(): string {
  return `# Roadmap\n\n## Bootstrap\n\n- [x] Initialize Agent Fabric workflow files.\n- [ ] Create first OpenSpec change.\n`;
}

export function renderPlanningContextTemplate(): string {
  return `# Context\n\n## Request\n\n- User goal:\n- Trigger:\n- Date:\n\n## Source Artifacts\n\n- OpenSpec change:\n- Project docs:\n- Agent registry entry:\n\n## Target Projects\n\n- Project:\n- Write scope:\n- Protected scope:\n\n## Assumptions\n\n- \n\n## Constraints\n\n- \n`;
}

export function renderPlanningPlanTemplate(): string {
  return `# Plan\n\n## Outcome\n\nDescribe the target outcome in one or two sentences.\n\n## Steps\n\n- [ ] Step:\n- [ ] Step:\n- [ ] Step:\n\n## Verification Strategy\n\n- Command:\n- Expected evidence:\n- Risk if skipped:\n\n## Change Control\n\n- OpenSpec update needed:\n- Runtime regeneration needed:\n- Cross-project split needed:\n`;
}

export function renderPlanningSummaryTemplate(): string {
  return `# Summary\n\n## Completed\n\n- \n\n## Changed Files\n\n- \n\n## Decisions\n\n- \n\n## Follow-Up\n\n- \n`;
}

export function renderPlanningUatTemplate(): string {
  return `# UAT\n\n## Acceptance Scenarios\n\n### Scenario: <name>\n\n- Given:\n- When:\n- Then:\n\n## Manual Checks\n\n- [ ] Check:\n\n## Result\n\n- Status:\n- Notes:\n`;
}

export function renderPlanningVerificationTemplate(): string {
  return `# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n|  |  |  |\n\n## Generated Artifact Drift\n\n- Runtime:\n- Result:\n\n## Completion Evidence\n\n- Tests:\n- Build:\n- Lint:\n- Manual validation:\n\n## Unable To Run\n\nRecord any skipped check with the reason and risk.\n`;
}
