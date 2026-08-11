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
      'OpenSpec stores facts and change intent.',
      'GSD-style planning state is stored in .planning/.',
      'Superpowers-style quality gates must produce verification evidence.',
      'Runtime instructions are generated artifacts, not the source of truth.',
    ],
    tooling: {
      openspec: {
        role: 'facts and change intent layer',
        requiredArtifacts: ['proposal', 'design', 'tasks', 'spec_delta'],
      },
      gsd: {
        role: 'execution planning and handoff state layer',
        requiredArtifacts: ['context', 'plan', 'summary', 'uat', 'verification'],
      },
      superpowers: {
        role: 'quality-gate discipline layer',
        requiredEvidence: ['decision_trace', 'test_or_check_output', 'completion_summary'],
      },
    },
    riskLevels: {
      low: ['verification.before_completion'],
      standard: ['discovery.brainstorming', 'planning.implementation_plan', 'verification.before_completion'],
      high: ['discovery.brainstorming', 'planning.implementation_plan', 'review.request_code_review', 'verification.before_completion'],
    },
    qualityGates: {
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
    },
  };
}

export function defaultPhaseWrappers(): object {
  return {
    version: 1,
    sourceLayers: {
      facts: 'openspec',
      executionState: '.planning',
      agentBoundaries: 'agent-workflow/agents.json',
      qualityGates: 'agent-workflow/policies.json',
    },
    wrappers: [
      {
        id: 'phase0.resume-context',
        goal: 'Resume context, select active change, and identify target project boundaries.',
        inputs: ['agent-workflow/agents.json', '.planning/STATE.md', 'openspec/project.md'],
        outputs: ['.planning/phases/<phase>/CONTEXT.md'],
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
        requiredGates: ['planning.implementation_plan'],
      },
      {
        id: 'phase3.plan-work',
        goal: 'Break the accepted change into ordered tasks and verification checkpoints.',
        inputs: ['openspec.design', 'openspec.spec_delta'],
        outputs: ['openspec.tasks', '.planning/phases/<phase>/PLAN.md'],
        requiredGates: ['planning.implementation_plan'],
      },
      {
        id: 'phase4.implement',
        goal: 'Implement inside declared write scopes while preserving boundary and deviation logs.',
        inputs: ['agent-workflow/agents.json', 'openspec.tasks', '.planning/phases/<phase>/PLAN.md'],
        outputs: ['code_changes', 'agent-workflow/templates/implementation-log.md'],
        requiredGates: ['implementation.test_first'],
      },
      {
        id: 'phase5.verify-and-handoff',
        goal: 'Run checks, record evidence, summarize changes, and prepare handoff or archive.',
        inputs: ['code_changes', 'agent-workflow/policies.json'],
        outputs: ['.planning/phases/<phase>/VERIFICATION.md', '.planning/phases/<phase>/SUMMARY.md'],
        requiredGates: ['verification.before_completion'],
      },
    ],
  };
}
