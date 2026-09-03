import type { AgentFabricConfig } from '../types.ts';

export function renderPlanningReadme(): string {
  return `# Planning

This directory stores GSD-style execution state generated or organized by Agent Fabric.

## OpenSpec-to-GSD Handoff

OpenSpec owns durable change contracts: proposal, design, delta specs, and outcome-level tasks. GSD owns execution state: context, execution plan, command evidence, summary, UAT, and handoff notes.

Before implementing a medium or high risk OpenSpec change, create or update a named phase under \`.planning/phases/<phase>/\` and link it to the OpenSpec change. Use \`CONTEXT.md\` and its GSD-native \`<decisions>\` block to carry decision context, and use \`OPEN_SPEC_HANDOFF.md\` to bind source artifacts and boundaries. Let GSD generate or update \`PLAN.md\` from that context, then use \`VERIFICATION.md\` and \`SUMMARY.md\` as execution evidence. Agent Fabric validates the bridge; it does not translate OpenSpec tasks into GSD plans.

## File Ownership

- \`PROJECT.md\`: GSD project brief and working context. It summarizes the project for execution, but it is not the architecture source of truth.
- \`ROADMAP.md\`: GSD phase backlog and execution queue. ROADMAP is not the architecture source of truth; accepted requirements live in OpenSpec and long-term architecture direction lives in \`docs/architecture/\`.
- \`STATE.md\`: Agent Fabric bridge state. Update it through \`agent-fabric handoff start\`, \`agent-fabric handoff complete\`, and \`agent-fabric handoff archive\` with \`--write\`.
- \`phases/<phase>/CONTEXT.md\`: GSD phase context hydrated from the OpenSpec handoff and user request.
- \`phases/<phase>/OPEN_SPEC_HANDOFF.md\`: Agent Fabric bridge between one OpenSpec change and one GSD phase.
- \`phases/<phase>/PLAN.md\`: GSD-owned execution plan created from \`CONTEXT.md\` and \`OPEN_SPEC_HANDOFF.md\`.
- \`phases/<phase>/VERIFICATION.md\`: GSD-owned command evidence and proof records.
- \`phases/<phase>/SUMMARY.md\`: GSD-owned execution summary and handoff notes.
- \`phases/<phase>/UAT.md\`: Optional user acceptance notes, required only when the OpenSpec change or GSD plan asks for UAT evidence.

## Advance Workflow Touchpoints

- Before planning or execution, confirm \`ROADMAP.md\` contains the active phase and that \`STATE.md\` points at the same OpenSpec change and GSD phase.
- If \`ROADMAP.md\` is missing the active phase or contradicts \`STATE.md\`, route to the project-local GSD phase workflow or report ROADMAP drift before execution.
- During execution, update \`PLAN.md\`, \`VERIFICATION.md\`, and \`SUMMARY.md\` through GSD workflows; do not rewrite OpenSpec facts inside GSD files.

## Archive Workflow Touchpoints

- Before archive, verify \`ROADMAP.md\`, \`STATE.md\`, \`OPEN_SPEC_HANDOFF.md\`, and OpenSpec status agree on the change and phase being archived.
- After archive, record the archived OpenSpec path through \`agent-fabric handoff archive --write\` and mark the ROADMAP phase completed or archived through the GSD phase workflow.
- Preserve \`phases/<phase>/\` as execution history unless an explicit GSD archive policy says otherwise.

## Recommended Flow

1. Create or update \`.planning/phases/<phase>/\` with \`agent-fabric handoff start\`.
2. Let GSD create or update \`PLAN.md\` from \`CONTEXT.md\`, especially \`<decisions>\`, and \`OPEN_SPEC_HANDOFF.md\`.
3. Keep \`PLAN.md\` updated while work is active.
4. Record check output in \`VERIFICATION.md\` before completion.
5. Write \`SUMMARY.md\` after execution completion, then run the completion bridge check.

## Source Of Truth

- Facts and accepted behavior live in \`openspec/\`.
- Execution state and verification handoff live in \`.planning/\`.
- Boundaries and runtime agents live in \`agent-workflow/agents.json\`.
- Quality gates live in \`agent-workflow/policies.json\`.
`;
}

export function renderPlanningProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}

${config.project.description ?? 'Agent Fabric project.'}
`;
}

export function renderPlanningState(config: AgentFabricConfig): string {
  return `# State

- **Project:** ${config.project.name}
- **OpenSpec Change:** none active
- **GSD Phase:** none active
- **Status:** Agent Fabric bootstrap initialized
`;
}

export function renderPlanningRoadmap(): string {
  return `# Roadmap

This file is the GSD phase backlog and execution queue. ROADMAP is not the architecture source of truth; use OpenSpec for accepted requirement contracts and \`docs/architecture/\` for durable system direction.

## Bootstrap

- [x] Initialize Agent Fabric workflow files.
- [ ] Create first OpenSpec change.
- [ ] Create first GSD phase for an active OpenSpec change.

## Phase Backlog

- [ ] Add active phases here when a requirement is initialized.
`;
}

export function renderPlanningContextTemplate(): string {
  return `# Context

## Request

- User goal:
- Trigger:
- Date:

<domain>

## Phase Boundary

- OpenSpec change:
- Target project:
- Write scope:
- Protected scope:

</domain>

<decisions>

## Decision Context

- **D-GOV-01:** Applies to generator capability governance:
- **D-GOV-02:** Source decision change:
- **D-GOV-03:** Decision status:
- **D-GOV-04:** Candidate capability:
- **D-GOV-05:** Problem-space category:
- **D-GOV-06:** Open \`unclassified\` findings:
- **D-GOV-07:** Allowed implementation claim:
- **D-GOV-08:** Forbidden implementation claim:
- **D-GOV-09:** Promotion evidence required:

</decisions>

<specifics>

## OpenSpec Source

- OpenSpec change:
- OpenSpec proposal:
- OpenSpec design:
- OpenSpec specs:
- OpenSpec tasks:

## Source Artifacts

- Project docs:
- Agent registry entry:
- Evidence or baseline inputs:

</specifics>

<canonical_refs>

## Canonical References

- OpenSpec proposal:
- OpenSpec design:
- OpenSpec tasks:
- Relevant architecture docs:

</canonical_refs>

## Assumptions

-

## Constraints

-
`;
}

export function renderPlanningPlanTemplate(): string {
  return `---
phase:
plan:
type: execute
wave:
generated_by:
source_change:
handoff:
risk_class:
review_status:
depends_on: []
files_modified: []
autonomous: true
requirements: []
user_setup: []
must_haves:
  truths: []
  artifacts: []
  key_links: []
---

# Plan

## Execution Context

Reference \`CONTEXT.md\` and \`OPEN_SPEC_HANDOFF.md\`. GSD should fill this plan from those files; Agent Fabric does not translate OpenSpec tasks into GSD tasks.

## Required Inputs

- \`CONTEXT.md\`
- \`OPEN_SPEC_HANDOFF.md\`
- OpenSpec proposal, design, specs, and tasks referenced from the phase context

## GSD Coverage Requirements

- Generated plan objectives must cover trackable decisions from \`CONTEXT.md\` \`<decisions>\`.
- Generated plan frontmatter \`requirements\` must include related requirement IDs when available, or record an explicit N/A reason.
- Generated plan must preserve decision status semantics: \`selected\`, \`provisional\`, \`no-selection\`, or \`not-applicable\`.

## Pre-Execute Gate

- \`generated_by\` records whether the plan came from \`gsd-plan-phase\`, \`codex-fallback\`, or another explicit planner.
- \`source_change\` must equal the OpenSpec change path.
- \`handoff\` must point to this phase's \`OPEN_SPEC_HANDOFF.md\`.
- \`review_status\` must be \`reviewed\` before executing fallback implementation, cross-project, or high-risk plans.

## OpenSpec Coverage

- Goals:
- Non-Goals:
- Success Criteria:
- Guardrails:
- Boundary:

## Outcome

Describe the target outcome in one or two sentences.

## Execution Decomposition

GSD should replace this section with concrete \`<tasks>\` and \`<task>\` entries during planning. This template intentionally contains no executable placeholder task.

## Verification Strategy

- Command:
- Expected evidence:
- Risk if skipped:

## Drift Handling

- Architecture docs update needed:
- OpenSpec update needed:
- Agent runtime regeneration needed:
- Evidence or baseline update needed:
- Cross-project split needed:
`;
}

export function renderPlanningOpenSpecHandoffTemplate(): string {
  return `# OpenSpec Handoff

## Source Contract

- Change:
- Proposal:
- Design:
- Specs:
- Tasks:
- GSD phase:
- Completion check:

## Guardrail Source

- OpenSpec guardrails: openspec/changes/<change-id>/tasks.md#change-guardrails
- GSD must execute and verify these guardrails, not redefine them.

## Change Loop Source

- OpenSpec loop source: openspec/changes/<change-id>/tasks.md
- Required loop sections: Change Guardrails, Characterize, Select, Contract, Implementation, Verification, and Architecture Drift Check.
- GSD must map execution and evidence to the loop source, not redefine it.
- Visual Diff Hard Gate is part of Prove for output-affecting \`packages/project-generator/**\` changes and for any generator capability, visual-fidelity, or mismatch-improvement claim.
- Skipped, pending, blocked, unavailable, deferred, or follow-up visual diff evidence blocks handoff completion, ready-to-archive, capability completion, promotion, and mismatch-improvement claims when the gate is required.

## Decision Governance Source

- Decision Context is carried by \`CONTEXT.md\` \`<decisions>\` so GSD plan coverage gates can verify decision and capability coverage.
- If this change modifies \`packages/project-generator/**\` or claims generator capability, visual-fidelity, or mismatch improvement, GSD must read \`CONTEXT.md\` \`<decisions>\` before planning implementation work.
- GSD must preserve the recorded decision status: \`selected\`, \`provisional\`, \`no-selection\`, or \`not-applicable\`.
- GSD must not convert \`provisional\` implementation success into capability promotion.
- GSD must verify open \`unclassified\` findings are preserved, explicitly scoped out, or resolved with evidence.
- GSD must not hard-code any prior decision change as a universal prerequisite; concrete decision changes are consumed only when the current change declares them.

## Tool Boundary

- OpenSpec owns durable requirements and acceptance facts.
- GSD owns execution plan, execution state, verification evidence, and summary.
- Agent Fabric owns bridge validation and drift checks.

## Required GSD Action

Generate or update a GSD-native \`PLAN.md\` from this handoff context.
Do not copy OpenSpec checkbox tasks as GSD requirements.
Do not mark OpenSpec tasks complete before matching evidence exists.
Run \`agent-fabric handoff ready --target . --change <change-id> --phase <phase-id> --check\` before executing the plan; route back to GSD planning or review if it fails.

## Completion Gate

Before running completion, confirm required visual diff evidence exists or the gate is explicitly not-applicable because generated page output cannot change.

Run:

\`\`\`bash
agent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --check
agent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --write
\`\`\`

## Archive Trigger

- Archive requires explicit user intent such as \`归档 <change-id>\`, \`正式归档 <change-id>\`, or \`archive <change-id>\`.
- \`Advance\` and \`handoff complete\` must not automatically archive; after completion they may only report \`ready-to-archive\` and ask for confirmation.
- After OpenSpec archive completes, run \`agent-fabric handoff archive --target . --change <change-id> --phase <phase-id> --archive <archive-path> --write\` with the relative archive path to clear the active change and record the archive location.
- OpenSpec archive moves accepted change facts into spec history; GSD phase artifacts remain under \`.planning/phases/<phase-id>\` as execution history unless a separate GSD archive policy exists.
`;
}

export function renderPlanningSummaryTemplate(): string {
  return `# Summary

## OpenSpec Change

- Change:
- Phase:

## Completed

-

## Changed Files

-

## Decisions

-

## Verification

-

## Follow-Up

-
`;
}

export function renderPlanningUatTemplate(): string {
  return `# UAT

## OpenSpec Change

- Change:
- Phase:

## Acceptance Scenarios

### Scenario: <name>

- Given:
- When:
- Then:

## Manual Checks

- [ ] Check:

## Result

- Status:
- Notes:
`;
}

export function renderPlanningVerificationTemplate(): string {
  return `# Verification

## OpenSpec Change

- Change:
- Phase:

## Commands

| Command | Status | Evidence |
| --- | --- | --- |
|  |  |  |

## Generated Artifact Drift

- Runtime:
- Result:

## Visual Diff Hard Gate

- Required: yes | no
- Reason:
- Generation evidence:
- Browser render evidence:
- Target screenshot:
- Generated screenshot:
- Visual diff or mismatch report:
- Threshold:
- Viewport:
- Command:
- Timestamp:
- Result:
- Blocking status: pass | blocked | not-applicable

## Completion Evidence

- Tests:
- Build:
- Lint:
- Manual validation:

## Unable To Run

Record any skipped check with the reason and risk.
`;
}
