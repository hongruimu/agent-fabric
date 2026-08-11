# Migration Guide

Use this guide to introduce Agent Fabric into a new project, recover a portable config from an existing workflow, or migrate from generated runtime instructions.

## Choose A Starting Point

- New project: start from `init-config` and edit `agent-fabric.config.json` before initialization.
- Existing Agent Fabric project: run `inspect --from fabric-json` to recover a config draft from `agent-workflow/*.json`.
- Legacy workflow project: run `inspect --from legacy-yaml` to migrate `agent-workflow/*.yml`.
- Runtime-only project: run `inspect --from codex-agents`, `inspect --from claude-agents`, or `inspect --from gemini-agents`.

## New Project Bootstrap

Create and validate a starter config:

```bash
agent-fabric init-config --preset web-api --output agent-fabric.config.json
agent-fabric schema > agent-fabric.schema.json
agent-fabric doctor --config agent-fabric.config.json
```

Initialize the workflow files and generated runtime instructions:

```bash
agent-fabric init --config agent-fabric.config.json --target .
agent-fabric generate --target . --runtime all
agent-fabric verify --target .
```

For other workspace shapes, use `--preset monorepo` or `--preset multi-project`, then edit the generated config before running `init`.

## Recover From Fabric JSON Sources

Use this when `agent-workflow/agents.json` already exists:

```bash
agent-fabric inspect --target . --from fabric-json --output agent-fabric.config.json
agent-fabric doctor --config agent-fabric.config.json
```

This path preserves structured workflow fields such as policies, phase wrappers, project boundaries, actual paths, and verification suites when those JSON sources exist.

## Migrate Legacy YAML Workflow Sources

Use this when a project still has `agent-workflow/agents.yml`, `policies.yml`, or `phase-wrappers.yml`:

```bash
agent-fabric inspect --target . --from legacy-yaml --output agent-fabric.config.json --report
agent-fabric doctor --config agent-fabric.config.json
```

Review the generated `agent-fabric.config.json`, then initialize JSON workflow sources:

```bash
agent-fabric init --config agent-fabric.config.json --target .
agent-fabric generate --target . --runtime all
agent-fabric verify --target .
```

## Migrate Runtime Markdown Instructions

Use these importers when the structured source files are missing but generated runtime instructions exist:

```bash
agent-fabric inspect --target . --from codex-agents --stdout --report > agent-fabric.config.json
agent-fabric inspect --target . --from claude-agents --stdout --report > agent-fabric.config.json
agent-fabric inspect --target . --from gemini-agents --stdout --report > agent-fabric.config.json
```

`--report` writes review warnings to stderr while stdout remains valid JSON. This is useful for shell redirection and CI logs.

Runtime Markdown is a lossy source. It can usually recover project boundaries, write scopes, protected scopes, required reads, constraints, and verification commands. It may not recover policies, phase wrappers, exact technology stacks, or custom verification suites.

## Use Auto Detection

For a best-effort migration, let Agent Fabric choose the first available importer:

```bash
agent-fabric inspect --target . --from auto --output agent-fabric.config.json --report
```

Auto detection order is:

1. `agent-workflow/agents.json`
2. `agent-workflow/agents.yml`
3. `AGENTS.md`
4. `.claude/agents/*.md`
5. `GEMINI.md`

Use an explicit `--from` value when you need deterministic behavior or want to test a specific migration path.

## Resolve Inspect Gap Reports

Common warnings and fixes:

- `policies not recovered`: add `policies` to `agent-fabric.config.json` or initialize from a richer JSON/YAML source.
- `phaseWrappers not recovered`: add lifecycle routing under `phaseWrappers` if the project needs phase-level handoffs.
- `stack is unknown`: fill each `projects[].stack` with the implementation stack, such as `react-vite-typescript` or `go-goframe`.
- `<review-required>`: replace placeholder arrays with concrete paths or commands.
- `default runtime-drift`: add project-specific verification commands under `verification.commands` if needed.

After edits, validate again:

```bash
agent-fabric doctor --config agent-fabric.config.json
```

## Regenerate And Verify

After the config is accepted, regenerate all workflow and runtime outputs:

```bash
agent-fabric init --config agent-fabric.config.json --target .
agent-fabric generate --target . --runtime all
agent-fabric verify --target .
agent-fabric verify --target . --suite
```

Use `generate --check` in CI or pre-commit workflows to detect drift:

```bash
agent-fabric generate --target . --runtime all --check
```
