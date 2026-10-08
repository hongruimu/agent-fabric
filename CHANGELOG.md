# Changelog

All notable changes to Agent Fabric will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows semantic versioning once a stable release line is published.

## [Unreleased]

## [0.2.1] - 2026-10-08

### Added

- Add declarative workflow capability provisioning with runtime-specific provider selection.
- Add an OpenSpec-to-GSD handoff bridge covering change start, readiness, completion, and archive workflows.
- Add generated requirement initialization workflows and governed planning roadmap updates.
- Add configurable workflow triggers to generated Claude, Codex, and Gemini runtime instructions.

### Changed

- Pin workflow capability providers for deterministic provisioning.
- Require Node.js 24 for package execution and development.
- Document package boundaries between Fabric, Adapters, and Blueprints for the governed requirement-to-feature loop.
- Link the package documentation site from the project documentation.

### Fixed

- Make capability provisioning noninteractive for automated workflows.
- Allow archive handoff to record changes after OpenSpec has moved them into the archive directory.

## [0.2.0] - 2026-08-14

### Added

- Add project materialization metadata to Fabric configs so downstream tools can distinguish workflow-only, adopt-existing, and starter-backed workspaces.
- Add generated project root README scaffolds to make project boundaries easier to review after initialization.
- Add required-read documentation scaffolds for configured project architecture and context documents.

### Fixed

- Honor `AGENT_FABRIC_BIN` in generated verification wrappers so local and package-based workflows can resolve the intended CLI.

## [0.1.0] - 2026-08-11

### Added

- Bootstrap dependency-free Node.js CLI for `init`, `generate`, and `verify` workflows.
- Generate portable `agent-workflow`, `openspec`, `.planning`, and runtime instruction files.
- Support Claude, Codex, and Gemini runtime outputs.
- Add example multi-project configuration and CLI tests.
- Add open-source governance files, including license, contribution guide, security policy, code of conduct, issue templates, pull request template, and CI workflow.
- Add generic OpenSpec change/spec templates, GSD-style phase templates, and agent workflow handoff templates.
- Document the portable Agent Fabric layer model and runtime-generation contract.
- Add `agent-fabric doctor` source validation and inspectable `agent-fabric verify --list` verification suites.
- Add runtime preview generation with `generate --stdout` and Claude single-agent filtering with `--agent`.
- Add config JSON Schema output with `agent-fabric schema` and pre-init config validation through `doctor --config`.
- Add `init-config` presets for `web-api`, `monorepo`, and `multi-project` starter configs.
- Add configurable workflow scope, source-of-truth references, runtime rules, linked `actualPath` metadata, verification suite generation, `generate --check`, and `verify --suite`.
- Add configurable policy and phase-wrapper models so consuming projects can define risk gates, fast path rules, lifecycle phases, fallbacks, and migration rules without changing Agent Fabric source.
- Add `agent-fabric inspect` to recover a portable config draft from initialized workflow sources.
- Add legacy YAML workflow inspection for `agents.yml`, `policies.yml`, and `phase-wrappers.yml`, including a no-warning default runtime drift suite.
- Add `inspect --from auto|fabric-json|legacy-yaml|codex-agents|claude-agents|gemini-agents` importer selection to make migration behavior explicit and extensible.
- Add best-effort Codex `AGENTS.md`, Claude `.claude/agents/*.md`, and Gemini `GEMINI.md` importers for recovering workflow scope, runtime rules, source references, and project boundaries from runtime Markdown.
- Add `inspect --report` to surface review gaps such as missing policies, missing phase wrappers, unknown stacks, review-required placeholders, and default-only verification suites.
- Add a migration guide for new projects, structured workflow recovery, legacy YAML migration, runtime Markdown migration, and gap-report resolution.
- Add a release checklist and `release:check` script for repeatable package validation.
- Add npm package metadata for author, package manager, and public publish configuration.
- Scope the npm package as `@hongruimu/agent-fabric` to satisfy npm package-name similarity protection.

### Changed

- Refactor CLI internals into command, core, runtime, and template modules while preserving behavior.
- Point package binaries at a stable JavaScript wrapper that runs the TypeScript CLI from a temporary runtime directory with Node.js type stripping.
- Split inspect internals into source importers, runtime Markdown importers, shared utilities, and gap reporting modules.
- Document package install usage and add a dry-run pack script for release checks.
