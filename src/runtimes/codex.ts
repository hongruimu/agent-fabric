import type { GeneratedFile, Registry } from '../types.ts';
import { bulletList, indentedBullets, indentedVerificationBullets, renderWorkflowTriggers, sourceList } from './helpers.ts';

export function renderCodexFiles(registry: Registry): GeneratedFile[] {
  return [['AGENTS.md', renderCodexInstructions(registry)]];
}

function renderCodexInstructions(registry: Registry): string {
  return `# AGENTS.md\n\n> Generated from \`agent-workflow/agents.json\`. Do not edit by hand; run \`agent-fabric generate --runtime codex\` after changing the registry.\n\n## Scope\n\n${registry.workflow.scope}\n\n## Source Of Truth\n\n${sourceList(registry.workflow.sourceOfTruth)}\n\n## Runtime Rules\n\n${bulletList(registry.workflow.runtimeRules)}\n\n## Local Workflow Capabilities\n\n- Workflow capability contracts live in \`agent-workflow/capabilities.json\`.\n- Use project-local OpenSpec Codex skills under \`.agents/skills/openspec-*\` for OpenSpec proposal, spec, task, and archive work when they are present.\n- Use project-local GSD Codex skills under \`.codex/skills/gsd-*\` for phase planning, execution loops, context capture, and verification handoffs when they are present.\n- Use project-local Superpowers Codex skills under \`.codex/skills/superpowers-*\` for brainstorming, implementation planning, TDD, review, and verification gates when they are present.\n- Provision or refresh workflow skills with the official provider commands recorded in \`agent-workflow/capabilities.json\`; do not vendor or reimplement OpenSpec, GSD, or Superpowers skill content in this file.\n- If a required local capability is missing, stop and report the missing capability and provisioning command instead of silently substituting global skills or hand-written workflow logic.\n\n${renderChangeLoopContract()}${renderWorkflowTriggers(registry.workflow.triggers)}${renderRequirementInitializationWorkflowInstructions()}${renderAdvanceWorkflowInstructions()}${renderArchiveWorkflowInstructions()}## Project Boundaries\n\n${projectSections(registry)}\n`;
}

function renderChangeLoopContract(): string {
  return `## Change Loop Contract

- Every advanced change must preserve this loop: Characterize → Select → Contract → Compile → Prove.
- Compile maps to Implementation in OpenSpec task sections.
- Prove maps to Verification plus Architecture Drift Check in OpenSpec task sections.
- Visual Diff Hard Gate is part of Prove for output-affecting \`project-generator\` changes and any generator capability, visual-fidelity, or mismatch-improvement claim.
- Unit tests, OpenSpec validation, Agent Fabric doctor, generated-runtime checks, or follow-up notes cannot replace required visual diff evidence.
- OpenSpec \`tasks.md\` owns the durable loop and guardrail checklist.
- GSD \`PLAN.md\`, \`VERIFICATION.md\`, and \`SUMMARY.md\` execute the loop and record evidence; they must not redefine OpenSpec facts.
- Agent Fabric validates bridge state and drift; it does not replace OpenSpec, generate GSD plans, or execute GSD work.

`;
}

function renderRequirementInitializationWorkflowInstructions(): string {
  return `## Requirement Initialization Workflow Trigger

When the user asks to initialize a new requirement or change, including phrases like \`初始化需求\`, \`开始一个新需求\`, \`新建 change\`, \`create a new change\`, or \`turn this idea into requirements\`, treat it as a planning-only request to route intent into OpenSpec before later advancement.

1. Read \`agent-workflow/capabilities.json\`, \`agent-workflow/policies.json\`, \`openspec/config.yaml\`, OpenSpec templates, \`.planning/STATE.md\`, and \`.planning/ROADMAP.md\` before acting.
2. If another active OpenSpec change is recorded in \`.planning/STATE.md\`, ask one concrete question before creating or switching to a new active change.
3. If the request is exploratory, direction-setting, or materially ambiguous, invoke the project-local OpenSpec explore capability and stop at \`requirements-clarified\`; do not create a change yet.
4. If the request is concrete enough to propose a change, invoke the project-local OpenSpec propose capability for \`<change-id>\`; if the project-local OpenSpec propose capability is missing, stop and report the provisioning command from \`agent-workflow/capabilities.json\` instead of hand-writing OpenSpec artifacts.
5. If the change id is ambiguous, derive a kebab-case candidate and ask for confirmation only when the choice materially affects scope, traceability, or future archive naming.
6. After proposal creation, run \`openspec validate <change-id> --strict\` and \`openspec status --change <change-id>\`.
7. Run \`agent-fabric handoff start --target . --change <change-id> --phase <phase-id> --write\`, using \`<phase-id>\` equal to \`<change-id>\` unless the user explicitly names a phase.
8. Check whether \`.planning/ROADMAP.md\` contains a phase entry for \`<phase-id>\`; if it is missing, route to the project-local GSD phase capability when present, or report the exact ROADMAP entry needed instead of silently editing it.
9. Run \`agent-fabric doctor --target .\` and \`agent-fabric generate --target . --runtime all --check\` so registry changes cannot leave non-Codex runtime files stale.
10. Report the safe delivery point as \`requirements-initialized\` / \`ready-for-planning\`.
11. Do not invoke \`$gsd-plan-phase\`, \`$gsd-execute-phase\`, or edit business code from this workflow; planning and execution are handled by the Advance workflow.

`;
}

function renderAdvanceWorkflowInstructions(): string {
  return `## Advance Workflow Trigger

When the user asks to advance this Agent Fabric project to the next safe delivery point, including phrases like \`Advance this Agent Fabric project to the next safe delivery point.\`, \`继续推进\`, or \`推进到下一个安全交付点\`, treat it as a request to route to the next safe workflow action.

1. Read \`agent-workflow/capabilities.json\`, \`agent-workflow/policies.json\`, active OpenSpec change files, \`.planning/STATE.md\`, and \`.planning/ROADMAP.md\` before acting.
2. If the active change or project boundary is ambiguous, ask one concrete question instead of guessing.
3. If a required local capability is missing, stop and report the provisioning command from \`agent-workflow/capabilities.json\`.
4. If \`.planning/ROADMAP.md\` lacks \`<phase-id>\` or contradicts \`.planning/STATE.md\`, report ROADMAP drift and route to the project-local GSD phase capability or ask for one concrete roadmap decision before execution.
5. If an OpenSpec change exists but the GSD bridge is missing, run \`agent-fabric handoff start --target . --change <change-id> --phase <phase-id> --write\`.
6. If \`CONTEXT.md\` and \`OPEN_SPEC_HANDOFF.md\` exist but \`PLAN.md\` is missing, invoke \`$gsd-plan-phase\` to create the GSD plan from the handoff context.
7. If \`PLAN.md\` exists, run \`agent-fabric handoff ready --target . --change <change-id> --phase <phase-id> --check\` before execution. If it fails, route back to \`$gsd-plan-phase\` or plan review instead of executing.
8. After the ready gate passes, run \`.codex/gsd-core/bin/gsd-tools.cjs query init.execute-phase <phase-id>\` and inspect \`runnable_count\`; when \`runnable_count\` is greater than zero, invoke \`$gsd-execute-phase\` to execute the phase and record evidence.
9. For output-affecting \`project-generator\` changes, verify \`VERIFICATION.md\` contains generated project artifacts, browser render evidence, target and generated screenshots, visual diff or mismatch report, threshold, viewport, command, timestamp, and passing result before handoff completion.
10. If required visual diff evidence is missing, skipped, pending, blocked, unavailable, or deferred, report the next safe delivery point as \`effect-evidence-required\`; do not run \`handoff complete --write\` and do not report \`ready-to-archive\`.
11. If execution evidence exists, OpenSpec tasks are complete, and any required Visual Diff Hard Gate is satisfied, run \`agent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --check\`; after it passes, run \`agent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --write\` to sync \`.planning/STATE.md\`.
12. If handoff completion is verified and the user did not explicitly ask to archive, report the next safe delivery point as \`ready-to-archive\` and ask whether to archive; do not run OpenSpec archive automatically from \`Advance\` or \`handoff complete\`.
13. If provider credentials, tokens, network access, or user-only commands are required, stop and give the exact command for the user to run.

`;
}

function renderArchiveWorkflowInstructions(): string {
  return `## Archive Workflow Trigger

When the user explicitly asks to archive a completed OpenSpec change using phrases like \`归档 <change-id>\`, \`正式归档 <change-id>\`, or \`archive <change-id>\`, treat it as a request to run the OpenSpec archive flow for that change.

1. Do not archive from \`Advance\`, \`继续推进\`, or \`handoff complete\`; those may only report \`ready-to-archive\` after handoff completion is verified.
2. Before archiving, run \`openspec validate <change-id> --strict\` and inspect OpenSpec status for the change.
3. Run \`agent-fabric handoff ready --target . --change <change-id> --phase <phase-id> --check\` and \`agent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --check\`; output-affecting \`project-generator\` changes must pass the Visual Diff Hard Gate before archive.
4. If completion is verified, run \`agent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --write\` to sync bridge state.
5. Invoke the project-local OpenSpec archive capability for \`<change-id>\`. If the project-local OpenSpec archive capability is missing, stop and report the provisioning command instead of running a raw archive fallback.
6. After archive, run \`agent-fabric handoff archive --target . --change <change-id> --phase <phase-id> --archive <archive-path> --write\` using the relative archive path reported by OpenSpec, such as \`archive/YYYY-MM-DD-<change-id>\`.
7. Ensure \`.planning/ROADMAP.md\` records \`<phase-id>\` as completed or archived through the project-local GSD phase capability; if it does not, report ROADMAP drift before finalizing archive status.
8. Then run \`openspec validate --all --strict\`, \`agent-fabric doctor --target .\`, and \`agent-fabric generate --target . --runtime all --check\` so archive cannot finish with generated runtime drift.
9. Preserve GSD phase artifacts under \`.planning/phases/<phase-id>\` as execution history unless a separate GSD archive policy exists.

`;
}

function projectSections(registry: Registry): string {
  return Object.entries(registry.projects).map(([id, project]) => `### ${id}\n\n- Agent: \`${project.agentName}\`\n- Purpose: ${project.purpose}\n- Root: \`${project.root}\`\n${project.actualPath ? `- Actual Path: \`${project.actualPath}\`\n` : ''}- Write Scope:\n${indentedBullets(project.writeScope, true)}- Protected Scope:\n${indentedBullets(project.protectedScope, true)}- Required Reads:\n${indentedBullets(project.readBefore, true)}- Verification Commands:\n${indentedVerificationBullets(project.verifyCommands)}- Constraints:\n${indentedBullets(project.constraints)}`).join('\n\n');
}
