# Fabric Model

Agent Fabric is a portability layer for agent-driven software work. It does not install or replace OpenSpec, GSD, Superpowers, Claude, Codex, or Gemini. Instead, it creates a small set of project-local contracts that those tools and runtimes can share.

## Layers

### Agent Workflow

`agent-workflow/` stores the operational contract for agents:

- `agents.json`: project boundaries, write scopes, protected scopes, required reads, and verification commands.
- `policies.json`: risk levels, quality gates, and evidence expectations inspired by Superpowers discipline.
- `phase-wrappers.json`: lifecycle routing across facts, planning state, and generated runtime instructions.
- `templates/`: implementation log and phase handoff templates.

### OpenSpec

`openspec/` stores the facts layer:

- `project.md`: project-level context and conventions.
- `changes/<change>/proposal.md`: problem, goals, non-goals, success criteria, and impacted projects.
- `changes/<change>/design.md`: contracts, alternatives, risks, rollout, and compatibility.
- `changes/<change>/tasks.md`: implementation and verification checklist.
- `specs/<capability>/spec.md`: stable behavior requirements and scenarios.

### GSD-Style Planning

`.planning/` stores execution state:

- `STATE.md`: current active change and status.
- `ROADMAP.md`: coarse backlog and milestone state.
- `phases/<phase>/CONTEXT.md`: request, source artifacts, target projects, assumptions, and constraints.
- `phases/<phase>/PLAN.md`: ordered implementation plan and verification strategy.
- `phases/<phase>/VERIFICATION.md`: command output, drift checks, skipped checks, and residual risk.
- `phases/<phase>/SUMMARY.md`: completed work, changed files, decisions, and follow-up.
- `phases/<phase>/UAT.md`: acceptance scenarios and manual validation.

### Runtime Instructions

Runtime files are generated artifacts:

- Claude: `.claude/agents/*.md`
- Codex: `AGENTS.md`
- Gemini: `GEMINI.md`

Do not treat generated runtime instructions as source of truth. Update `agent-workflow/agents.json`, then run `agent-fabric generate` and `agent-fabric verify`.

Runtime generation supports two modes: write generated files to disk, or preview them with `agent-fabric generate --stdout`. Claude project agents can also be filtered with `--agent <project|agent>` so teams can inspect or refresh one handoff file without touching every runtime output.

## Validation

Agent Fabric separates source validation from generated artifact drift checks:

- `agent-fabric init-config --preset <name>` creates a starter config for common workspace shapes before initialization.
- `agent-fabric schema` prints the JSON Schema for `agent-fabric.config.json`; the same schema is stored in `schemas/agent-fabric.schema.json` for editor integration.
- `agent-fabric doctor --config agent-fabric.config.json` validates a config before initialization.
- `agent-fabric doctor --target .` validates the Agent Registry, quality policies, phase wrappers, required templates, and runtime frontmatter when generated files already exist.
- `agent-fabric verify --target .` runs `doctor` first, then compares generated runtime outputs with the files on disk.
- `agent-fabric verify --list --target .` prints the verification suite without running it.

This mirrors the ACGN workflow lesson that source contracts and runtime artifacts need separate checks: source files should be valid before generation, and generated runtime files should be reproducible after generation.

## Lifecycle

1. Create a starter config with `agent-fabric init-config --preset <name>` or write one manually.
2. Validate the config with `agent-fabric doctor --config agent-fabric.config.json`.
3. Initialize the fabric with `agent-fabric init`.
4. Capture or update facts in `openspec/`.
5. Create phase state in `.planning/phases/<phase>/`.
6. Apply quality gates from `agent-workflow/policies.json` based on risk.
7. Implement inside declared project boundaries.
8. Record verification evidence before claiming completion.
9. Regenerate runtime instructions when project boundaries or rules change.

## Portability Rules

- Keep business-specific constraints in the consuming project config, not in Agent Fabric source.
- Keep generated runtime files reproducible from `agent-workflow/`.
- Keep OpenSpec focused on facts and behavior, not transient execution notes.
- Keep `.planning/` focused on execution state and handoff context.
- Keep quality gates evidence-based: no completion claim without recorded checks or a documented reason.

## Implementation Layout

The CLI is organized around the Fabric model:

- `src/commands/`: command handlers for init-config, init, generate, doctor, schema, and verify.
- `src/core/`: config loading, registry construction, policy defaults, source validation, file writing, and shared errors.
- `src/runtimes/`: runtime adapters for Claude, Codex, and Gemini plus shared rendering helpers.
- `src/templates/`: workflow, OpenSpec, and planning template packs.
- `src/types.ts`: shared public data shapes used across modules.
