# Agent Fabric

Portable agent workflow toolkit for OpenSpec, GSD-style planning, Superpowers quality gates, and multi-runtime agent instructions.

Agent Fabric turns a small project configuration into a reusable agent workflow baseline:

- Agent Registry for multi-project boundaries.
- Quality-gate policy inspired by Superpowers discipline.
- Phase wrapper metadata for OpenSpec + GSD-style planning.
- Runtime instructions for Claude, Codex, and Gemini.
- Local verification entrypoint for generated runtime drift.

## Status

Early preview. The first CLI is dependency-free and runs on Node.js 22+ with experimental type stripping.

## Requirements

- Node.js `>=22.6.0`
- No runtime npm dependencies for the current preview CLI

## Quick Start

```bash
node --experimental-strip-types src/cli.ts init --config examples/agent-fabric.config.json --target /tmp/demo-agent-fabric
node --experimental-strip-types src/cli.ts generate --runtime all --target /tmp/demo-agent-fabric
node --experimental-strip-types src/cli.ts verify --target /tmp/demo-agent-fabric
```

Once installed as a package, the intended UX is:

```bash
agent-fabric init --config agent-fabric.config.json --target .
agent-fabric generate --runtime all --target .
agent-fabric verify --target .
```

## Commands

### `init`

Generates portable workflow files:

- `agent-workflow/agents.json`
- `agent-workflow/policies.json`
- `agent-workflow/phase-wrappers.json`
- `openspec/config.yaml`
- `openspec/project.md`
- `.planning/PROJECT.md`
- `.planning/STATE.md`
- `.planning/ROADMAP.md`
- `tools/agent-workflow-verify.sh`

### `generate`

Generates runtime instructions from `agent-workflow/agents.json`:

```bash
agent-fabric generate --runtime claude --target .
agent-fabric generate --runtime codex --target .
agent-fabric generate --runtime gemini --target .
agent-fabric generate --runtime all --target .
```

Outputs:

- Claude: `.claude/agents/*.md`
- Codex: `AGENTS.md`
- Gemini: `GEMINI.md`

### `verify`

Checks generated runtime files for drift:

```bash
agent-fabric verify --target .
```

## Example Config

See `examples/agent-fabric.config.json` for the current config shape.

## Development

```bash
npm test
npm run verify
```

## Project Governance

- Releases are tracked in `CHANGELOG.md`.
- Contributions should follow `CONTRIBUTING.md` and pass `npm run verify`.
- Security issues should be reported through the private disclosure process in `SECURITY.md`.
- Community participation is covered by `CODE_OF_CONDUCT.md`.

## Contributing

Issues and pull requests are welcome. Please run `npm run verify` before opening a pull request.

## License

MIT
