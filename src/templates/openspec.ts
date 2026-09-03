import type { AgentFabricConfig } from '../types.ts';

export function renderOpenSpecConfig(config: AgentFabricConfig): string {
  return `schema: agent-fabric-governed

context: |
  ${config.project.name} uses Agent Fabric for portable agent workflow tooling.
`;
}

export function renderOpenSpecProject(config: AgentFabricConfig): string {
  return `# ${config.project.name}

${config.project.description ?? 'Agent Fabric project.'}

## Agent Workflow

- Agent Registry: \`agent-workflow/agents.json\`
- Quality Gates: \`agent-workflow/policies.json\`
- Planning State: \`.planning/\`

## Change Governance

This repository uses Agent Fabric's explicit project-local \`agent-fabric-governed\` schema in \`openspec/schemas/agent-fabric-governed/\`. It does not replace OpenSpec's package schemas; projects can switch schemas when they intentionally opt out of Fabric governance.

OpenSpec captures durable facts, behavior contracts, and outcome-level change tasks. GSD captures execution planning, command evidence, verification handoff, and pause/resume state. Superpowers-style gates provide execution-time discipline before implementation, review, and completion claims.
`;
}

export function renderOpenSpecSchema(): string {
  return `name: agent-fabric-governed
version: 1
description: Agent Fabric governed workflow - proposal → specs → design → tasks with OpenSpec-to-GSD handoff
artifacts:
  - id: proposal
    generates: proposal.md
    description: Governed proposal document outlining the change, capability impact, minimum slice, and drift expectations
    template: proposal.md
    instruction: |
      Create the proposal document using the Agent Fabric governed template.

      The proposal must establish WHY this change is needed and must include:
      - **Problem**: the user or system problem without premature implementation details.
      - **Change Classification**: risk level, change type, and five-step loop applicability.
      - **Affected Foundations**: impact on layered problem space plus unknowns, authoritative contracts, implementation seam, and evidence/regression acceptance.
      - **Goals / Non-Goals**: clear scope boundaries.
      - **Proposed Change**: behavior, contract, or workflow change.
      - **Capabilities**: OpenSpec capability declarations for new or modified specs.
      - **Minimum Slice Rationale**: why this is the smallest safe slice, why broader work is deferred, and stop/split/re-scope conditions.
      - **Affected Projects**: project boundary, reason, and boundary impact.
      - **Success Criteria**: observable criteria for completion.
      - **Drift Expectations**: expected architecture, spec, agent-read, evidence, or baseline changes.
      - **Open Questions**: unresolved questions, or \`None\` when no blocking questions remain.

      Keep OpenSpec tasks outcome-level. Execution sequencing, command output,
      skipped-check rationale, and handoff state belong in GSD phase artifacts
      under .planning/phases/<phase>/.

      IMPORTANT: The Capabilities section is required by OpenSpec. Each new or
      modified capability listed there needs a matching delta spec under
      \`specs/<capability-path>/spec.md\`, unless the change explicitly sets
      \`skip_specs: true\` because it has no spec-level behavior change.
    requires: []

  - id: specs
    generates: "specs/**/*.md"
    description: Detailed specifications for the change
    template: spec.md
    instruction: |
      Create specification files that define WHAT the system must do.

      A spec is a behavior contract, not an implementation plan. Include
      observable behavior, inputs, outputs, error conditions, compatibility, and
      scenarios that can be tested or explicitly validated.

      Create one spec file per capability listed in proposal.md. Use the exact
      capability path from the proposal at \`specs/<capability-path>/spec.md\`.

      Delta operations must use these \`##\` headers:
      - **ADDED Requirements** for new behavior.
      - **MODIFIED Requirements** for changed behavior, including the full updated requirement block.
      - **REMOVED Requirements** for deprecated behavior, including **Reason** and **Migration**.
      - **RENAMED Requirements** for name changes only, using FROM:/TO: format.

      Format requirements:
      - New capabilities must start with \`## Purpose\` containing at least 50 characters.
      - Each requirement uses \`### Requirement: <name>\`.
      - Requirement text uses SHALL/MUST for normative behavior.
      - Each scenario uses exactly \`#### Scenario: <name>\` with WHEN/THEN bullets.
      - Every requirement must have at least one scenario.
    requires:
      - proposal

  - id: design
    generates: design.md
    description: Governed design document with five-step loop, contracts, and architecture drift control
    template: design.md
    instruction: |
      Create the design document using the Agent Fabric governed template.

      The design must explain HOW the change will be delivered and must include:
      - **Overview**: chosen approach and why it fits the proposal.
      - **Five-Step Loop**: Characterize, Select, Contract, Compile, and Prove. Use \`N/A + reason\` for any step that does not apply; do not leave a step blank.
      - **Contracts**: API/CLI, data, and runtime instruction contracts.
      - **Architecture Drift Control**: reviewed docs, docs requiring updates, OpenSpec specs, agent required reads, evidence/baseline policy, and accepted drift with follow-up.
      - **Alternatives Considered**: options rejected and trade-offs.
      - **Risks**: risk and mitigation pairs.
      - **Rollout**: migration, compatibility, and fallback.

      Open questions are allowed only when they can safely be answered later
      without changing the specs, approach, or task breakdown. Resolve blocking
      questions before writing tasks.
    requires:
      - proposal

  - id: tasks
    generates: tasks.md
    description: Governed outcome-level checklist with minimum loop and drift gates
    template: tasks.md
    instruction: |
      Create the task list using the Agent Fabric governed template.

      The apply phase parses checkbox format, so every task must use \`- [ ]\`.
      Keep the seven required sections:
      - Change Guardrails
      - Characterize
      - Select
      - Contract
      - Implementation
      - Verification
      - Architecture Drift Check

      OpenSpec tasks describe durable outcomes and acceptance gates. Do not turn
      tasks.md into a run log. Detailed execution steps, command outputs,
      skipped-check rationale, and handoff state belong in the GSD phase under
      .planning/phases/<phase>/.
    requires:
      - specs
      - design

apply:
  requires: [ tasks ]
  tracks: tasks.md
  instruction: |
    Read context files, work through pending outcome tasks, and keep execution
    state in the linked GSD phase artifacts. Preserve the five-step loop and
    architecture drift checks. Pause if you hit blockers or need clarification.
`;
}

export function renderOpenSpecProposalTemplate(): string {
  return `# Proposal: <change-id>

## Problem

Describe the user or system problem. Avoid implementation details until the behavior change is clear.

## Change Classification

- Risk level: low | medium | high
- Change type: documentation | contract | implementation | verification | workflow | mixed
- Minimum loop applicability: describe how the five-step loop applies, or write \`N/A\` with a reason for any step that does not apply.

## Affected Foundations

- Layered problem space plus unknowns:
- Authoritative contract:
- Deterministic implementation seam:
- Evidence and regression acceptance:

## Goals

- <goal>

## Non-Goals

- <non-goal>

## Proposed Change

Summarize the behavior, contract, or workflow change.

## Capabilities

### New Capabilities
<!-- Capabilities being introduced. Use kebab-case for path segments you introduce.
     Each creates specs/<capability-path>/spec.md. Leave empty if none. -->
- \`<capability-path>\`: <brief description of what this capability covers>

### Modified Capabilities
<!-- Existing capabilities whose REQUIREMENTS are changing. Use the exact existing
     path under openspec/specs/. Leave empty if none. If there are no new or
     modified capabilities, set skip_specs: true in .openspec.yaml instead of
     inventing a spec delta. -->
- \`<existing-capability-path>\`: <what requirement is changing>

## Minimum Slice Rationale

- Why this is the smallest safe change:
- Why broader work is deferred:
- What would make this change stop, split, or be re-scoped:

## Affected Projects

- Project:
- Reason:
- Boundary impact:

## Success Criteria

- <criterion>

## Visual Diff Hard Gate

- Required: yes | no
- Reason: required for output-affecting \`packages/project-generator/**\` changes or any generator capability, visual-fidelity, or mismatch-improvement claim; \`no\` is allowed only when generated page output cannot change.
- Required evidence when \`yes\`: generated project artifacts, browser render evidence, target and generated screenshots, visual diff or mismatch report, threshold, viewport, command, timestamp, and artifact paths.
- Blocking rule: skipped, pending, blocked, unavailable, deferred, or follow-up visual diff evidence blocks handoff completion, ready-to-archive, capability completion, promotion, and mismatch-improvement claims.

## Drift Expectations

- Architecture docs expected to change:
- OpenSpec specs expected to change:
- Agent required reads expected to change:
- Evidence or baseline expected to change:

## Open Questions

- <question>
`;
}

export function renderOpenSpecDesignTemplate(): string {
  return `# Design: <change-id>

## Overview

Explain the chosen approach and why it fits the proposal.

## Five-Step Loop

Use \`N/A + reason\` for steps that do not apply. Do not leave a step blank.

### 1. Characterize

- Current behavior, evidence, or baseline:
- Problem boundary:
- Known unknowns:

### 2. Select

- Selected smallest safe slice:
- Alternatives rejected:
- Selection evidence:

### 3. Contract

- API, CLI, schema, artifact, or documentation contract changes:
- Compatibility and migration expectations:
- Unsupported, degraded, or legacy behavior:

### 4. Compile

- Implementation seam or documentation landing point:
- Fallback or rollback path:
- Module boundaries and ownership:

### 5. Prove

- Verification commands or skipped-check rationale:
- Evidence to capture:
- Visual diff hard gate: required | not-applicable; if required, list generation, browser render, target screenshot, generated screenshot, visual diff/mismatch report, threshold, viewport, command, timestamp, and artifact paths. Skipped or follow-up visual diff evidence blocks completion.
- Regression, holdout, or hard-guard expectations:

## Contracts

- API or CLI contract:
- Data contract:
- Runtime instruction contract:

## Architecture Drift Control

- Relevant architecture docs reviewed:
- Architecture docs requiring updates:
- OpenSpec specs requiring updates:
- Agent registry or required reads requiring updates:
- Evidence, baseline, or artifact policy requiring updates:
- Effect drift status: for output-affecting generator changes, verify capability and mismatch claims match fresh browser screenshot and visual diff evidence.
- Accepted drift, if any, with reason and follow-up:

## Alternatives Considered

- Option:
- Trade-off:

## Risks

- Risk:
- Mitigation:

## Rollout

- Migration:
- Compatibility:
- Fallback:
`;
}

export function renderOpenSpecTasksTemplate(): string {
  return `# Tasks: <change-id>

## Change Guardrails

- [ ] Source-of-truth ownership is unchanged or explicitly updated.
- [ ] This change does not create a second interpretation of the same fact.
- [ ] Forbidden behavior has a test, or an explicit N/A reason is recorded.
- [ ] Affected templates, policies, docs, and current project replay were checked when relevant.
- [ ] Completion claims are backed by fresh verification evidence.
- [ ] Visual diff hard gate is classified as required or not-applicable; if required, skipped or follow-up visual diff evidence blocks completion.

## Characterize

- [ ] Record current behavior, baseline, or evidence and verify concrete source paths or skipped-evidence reasons are listed.
- [ ] Identify impacted project boundaries and required reads and verify protected scopes are not silently crossed.
- [ ] Record unknowns or explain why none apply and verify high-impact unknowns have blocking rules.

## Select

- [ ] Confirm this is the smallest safe slice and verify broader work is explicitly deferred.
- [ ] Record alternatives rejected and why and verify selection evidence is cited.
- [ ] Confirm stop, split, or re-scope conditions and verify they are actionable.

## Contract

- [ ] Update facts and contracts and verify changed APIs, schemas, artifacts, or documentation contracts are explicit.
- [ ] Record compatibility, migration, unsupported, degraded, or legacy behavior and verify fallback expectations are documented.
- [ ] Update OpenSpec specs when behavior changes and verify \`openspec validate <change-id> --strict\` passes or the limitation is recorded.

## Implementation

- [ ] Confirm medium or high risk implementation is covered by a linked GSD phase, or verify an explicit N/A reason is recorded for lower-risk or non-implementation changes.
- [ ] Update runtime behavior only when authorized by this change and verify scope stays within the selected project boundary.
- [ ] Update documentation and verify docs match implemented behavior or accepted drift is recorded.

## Verification

- [ ] Run project checks and verify command output is captured in the linked GSD \`VERIFICATION.md\` or skipped with a reason.
- [ ] For output-affecting \`packages/project-generator/**\` changes, record generated project artifacts, browser render evidence, target and generated screenshots, and visual diff or mismatch report with threshold, viewport, command, timestamp, and artifact paths.
- [ ] Verify unit tests, OpenSpec validation, Agent Fabric doctor, and generated-runtime drift checks are not used as substitutes for required visual diff evidence.
- [ ] Verify generated artifacts have no drift and record the exact comparison or generation command used.
- [ ] Record completion evidence and verify it is sufficient to support completion claims.

## Architecture Drift Check

- [ ] Confirm implementation still matches relevant architecture docs, or update the docs.
- [ ] Confirm \`AGENTS.md\` required reads still match \`agent-workflow/agents.json\`, or regenerate them.
- [ ] Confirm specs, docs, code, evidence, and baselines are synchronized, or record accepted drift with follow-up.
- [ ] Confirm effect drift is absent: output-affecting generator claims are backed by fresh visual diff evidence, or the change is explicitly non-output with a reason.
- [ ] Confirm skipped checks include a reason.
`;
}

export function renderOpenSpecSpecTemplate(): string {
  return `## Purpose
<!-- New capabilities only: one or two sentences (50+ characters) on what this capability is for. Delete this section for an existing capability. -->

## ADDED Requirements

### Requirement: <requirement-name>
The system SHALL <behavior>.

#### Scenario: <scenario-name>
- **WHEN** <condition>
- **THEN** <expected outcome>
`;
}
