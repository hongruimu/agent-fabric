import type { AgentFabricConfig } from '../types.ts';

export function renderOpenSpecConfig(config: AgentFabricConfig): string {
  return `schema: spec-driven\n\ncontext: |\n  ${config.project.name} uses Agent Fabric for portable agent workflow tooling.\n`;
}

export function renderOpenSpecProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}\n\n${config.project.description ?? 'Agent Fabric project.'}\n\n## Agent Workflow\n\n- Agent Registry: \`agent-workflow/agents.json\`\n- Quality Gates: \`agent-workflow/policies.json\`\n- Planning State: \`.planning/\`\n`;
}

export function renderOpenSpecProposalTemplate(): string {
  return `# Proposal: <change-id>\n\n## Problem\n\nDescribe the user or system problem. Avoid implementation details until the behavior change is clear.\n\n## Goals\n\n- \n\n## Non-Goals\n\n- \n\n## Proposed Change\n\nSummarize the behavior, contract, or workflow change.\n\n## Affected Projects\n\n- Project:\n- Reason:\n- Boundary impact:\n\n## Success Criteria\n\n- \n\n## Open Questions\n\n- \n`;
}

export function renderOpenSpecDesignTemplate(): string {
  return `# Design: <change-id>\n\n## Overview\n\nExplain the chosen approach and why it fits the proposal.\n\n## Contracts\n\n- API or CLI contract:\n- Data contract:\n- Runtime instruction contract:\n\n## Alternatives Considered\n\n- Option:\n- Trade-off:\n\n## Risks\n\n- Risk:\n- Mitigation:\n\n## Rollout\n\n- Migration:\n- Compatibility:\n- Fallback:\n`;
}

export function renderOpenSpecTasksTemplate(): string {
  return `# Tasks: <change-id>\n\n## Implementation\n\n- [ ] Update facts and contracts.\n- [ ] Update planning artifacts.\n- [ ] Update runtime generation if needed.\n- [ ] Update documentation.\n\n## Verification\n\n- [ ] Run project checks.\n- [ ] Verify generated artifacts have no drift.\n- [ ] Record evidence in planning verification.\n`;
}

export function renderOpenSpecSpecTemplate(): string {
  return `# Spec: <capability>\n\n## Purpose\n\nDescribe the stable behavior this capability provides.\n\n## Requirements\n\n### Requirement: <requirement-name>\n\nThe system SHALL <behavior>.\n\n#### Scenario: <scenario-name>\n\n- GIVEN <context>\n- WHEN <action>\n- THEN <outcome>\n\n## Notes\n\n- Source change:\n- Related projects:\n`;
}
