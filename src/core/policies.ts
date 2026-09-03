import type { AgentFabricConfig, PhaseWrappersConfig, PoliciesConfig } from '../types.ts';

export function buildPolicies(config: AgentFabricConfig): PoliciesConfig | object {
  return config.policies ?? defaultPolicies();
}

export function buildPhaseWrappers(config: AgentFabricConfig): PhaseWrappersConfig | object {
  return config.phaseWrappers ?? defaultPhaseWrappers();
}

export function defaultPolicies(): object {
  return {
    version: 1,
    principles: [
      'OpenSpec captures durable facts and behavior.',
      'GSD-style planning captures execution state and handoff context.',
      'Superpowers-style quality gates define evidence before completion claims.',
      'OpenSpec tasks are outcome-level contracts, not execution logs.',
      'Medium and high risk changes must create or update a GSD phase before implementation, or record an explicit N/A reason.',
      'Runtime instructions are generated artifacts, not the source of truth.',
      'Output-affecting project-generator changes require fresh visual diff evidence before handoff completion, ready-to-archive, or mismatch-improvement claims.',
    ],
    tooling: {
      openspec: {
        role: 'durable facts, behavior contract, and outcome-level task layer',
        owns: ['proposal', 'design', 'spec_delta', 'outcome_tasks', 'archive'],
        mustNotOwn: ['command_logs', 'phase_checkpoints', 'pause_resume_state'],
      },
      gsd: {
        role: 'execution planning, command evidence, and handoff state layer',
        owns: ['context', 'plan', 'verification', 'summary', 'uat', 'handoff'],
        linkedFrom: ['openspec/changes/<change>/tasks.md'],
      },
      superpowers: {
        role: 'quality-gate discipline layer',
        requiredEvidence: ['decision_trace', 'test_or_check_output', 'completion_summary'],
      },
    },
    riskLevels: {
      low: ['verification.before_completion'],
      standard: ['discovery.brainstorming', 'openspec_gsd_handoff', 'planning.implementation_plan', 'verification.before_completion'],
      high: ['discovery.brainstorming', 'openspec_gsd_handoff', 'planning.implementation_plan', 'review.request_code_review', 'verification.before_completion'],
    },
    qualityGates: {
      openspec_gsd_handoff: {
        purpose: 'Bind a durable OpenSpec change to a GSD phase before medium or high risk implementation work starts.',
        evidence: 'Record the OpenSpec change path in .planning/phases/<phase>/CONTEXT.md and .planning/phases/<phase>/OPEN_SPEC_HANDOFF.md, or record an explicit N/A reason.',
      },
      'discovery.brainstorming': {
        purpose: 'Clarify goal, scope, non-goals, assumptions, and success criteria before implementation.',
        evidence: 'Record decisions in the active planning context or OpenSpec proposal.',
      },
      'planning.implementation_plan': {
        purpose: 'Create an actionable, ordered implementation plan with verification strategy.',
        evidence: 'Store the plan in .planning/phases/<phase>/PLAN.md or equivalent task artifact.',
      },
      'implementation.test_first': {
        purpose: 'Prefer test-first changes when behavior is new, risky, or regression-prone.',
        evidence: 'Capture failing-then-passing test or an explicit reason test-first is not practical.',
      },
      'review.request_code_review': {
        purpose: 'Review high-risk or cross-boundary work before acceptance.',
        evidence: 'Record review findings and follow-up decisions.',
      },
      'verification.before_completion': {
        purpose: 'Run configured checks before claiming completion.',
        evidence: 'Record command output or a clear reason verification could not run.',
      },
      'verification.visual_diff_hard_gate': {
        purpose: 'Block completion for output-affecting project-generator changes until visual diff evidence proves the rendered effect.',
        evidence: 'Record generated project artifacts, browser render evidence, target and generated screenshots, visual diff or mismatch report, threshold, viewport, command, timestamp, and result.',
        blockingRules: [
          'Unit tests, OpenSpec validation, Agent Fabric doctor, and generated-runtime checks cannot substitute for visual diff evidence.',
          'Skipped, pending, blocked, unavailable, deferred, or follow-up visual diff evidence blocks handoff completion, ready-to-archive, capability completion, promotion, and mismatch-improvement claims.',
          'The gate may be not-applicable only when generated page output cannot change and the reason is recorded.',
        ],
      },
    },
  };
}

export function defaultPhaseWrappers(): object {
  return {
    version: 1,
    sourceLayers: {
      facts: 'openspec',
      executionState: '.planning/phases',
      agentBoundaries: 'agent-workflow/agents.json',
      qualityGates: 'agent-workflow/policies.json',
    },
    wrappers: [
      {
        id: 'phase0.resume-context',
        goal: 'Resume context, select active OpenSpec change, bind or create a GSD phase when required, and identify target project boundaries.',
        inputs: ['agent-workflow/agents.json', '.planning/STATE.md', 'openspec/project.md'],
        outputs: ['.planning/phases/<phase>/CONTEXT.md', '.planning/STATE.md'],
        requiredGates: [],
      },
      {
        id: 'phase1.shape-change',
        goal: 'Clarify intent and create OpenSpec proposal before committing to implementation.',
        inputs: ['user_request', 'openspec/project.md', 'agent-workflow/policies.json'],
        outputs: ['openspec.proposal', 'openspec/changes/<change>/proposal.md'],
        requiredGates: ['discovery.brainstorming'],
      },
      {
        id: 'phase2.spec-and-design',
        goal: 'Describe behavior, contracts, risks, and implementation design.',
        inputs: ['openspec/changes/<change>/proposal.md'],
        outputs: ['openspec.design', 'openspec.spec_delta'],
        requiredGates: [],
      },
      {
        id: 'phase3.plan-work',
        goal: 'Bind accepted OpenSpec outcome tasks and decision context to GSD-native phase context, then let GSD produce ordered steps and verification checkpoints.',
        inputs: ['openspec.design', 'openspec.spec_delta'],
        outputs: ['openspec.tasks', '.planning/phases/<phase>/CONTEXT.md', '.planning/phases/<phase>/OPEN_SPEC_HANDOFF.md', '.planning/phases/<phase>/PLAN.md'],
        requiredGates: ['openspec_gsd_handoff', 'planning.implementation_plan'],
        blockingRules: ['Medium and high risk changes must not enter implementation without a linked GSD phase or explicit N/A reason.'],
      },
      {
        id: 'phase4.implement',
        goal: 'Implement inside declared write scopes while preserving boundary and deviation logs.',
        inputs: ['agent-workflow/agents.json', 'openspec.tasks', '.planning/phases/<phase>/CONTEXT.md', '.planning/phases/<phase>/PLAN.md'],
        outputs: ['code_changes', 'agent-workflow/templates/implementation-log.md'],
        requiredGates: ['implementation.test_first'],
      },
      {
        id: 'phase5.verify-and-handoff',
        goal: 'Run checks, record evidence, summarize changes, and prepare handoff or archive.',
        inputs: ['code_changes', 'agent-workflow/policies.json'],
        outputs: ['.planning/phases/<phase>/VERIFICATION.md', '.planning/phases/<phase>/SUMMARY.md', 'agent-workflow/templates/phase-handoff.md'],
        requiredGates: ['verification.before_completion'],
      },
    ],
  };
}
