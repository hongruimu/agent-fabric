import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const cli = join(root, 'src/cli.ts');
const bin = join(root, 'bin/agent-fabric.js');

function run(args: string[], cwd = root): string {
  return execFileSync(process.execPath, ['--experimental-strip-types', cli, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
  });
}

function runFailure(args: string[], cwd = root): { status: number | null; stderr: string } {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', cli, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
  });
  return { status: result.status, stderr: result.stderr };
}

function runWithOutput(args: string[], cwd = root): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', cli, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function writeConfig(dir: string): string {
  const configPath = join(dir, 'agent-fabric.config.json');
  writeFileSync(configPath, JSON.stringify({
    project: {
      name: 'demo-app',
      description: 'Demo multi-project workspace',
      docsDir: 'docs',
    },
    workflow: {
      scope: 'Demo controller workspace with linked implementation projects',
      sourceOfTruth: [
        { label: 'Agent Registry', path: 'agent-workflow/agents.json' },
        { label: 'Quality Gates', path: 'agent-workflow/policies.json' },
        { label: 'Architecture Docs', path: 'docs/architecture/' },
        { label: 'Planning State', path: '.planning/' },
      ],
      runtimeRules: [
        'Confirm the selected project before editing implementation files.',
        'Ask the controller to split cross-project work before changing protected scopes.',
      ],
      triggers: [
        {
          title: 'Issue Analysis Workflow Trigger',
          when: 'When the user asks for `问题分析`, treat it as a request to apply the project issue-analysis protocol before proposing fixes.',
          steps: [
            'Read the project issue-analysis governance document before acting.',
            'Classify the issue and identify affected gates before proposing fixes.',
          ],
        },
      ],
    },
    projects: [
      {
        id: 'web',
        displayName: 'Demo Web',
        agentName: 'demo-web-agent',
        root: 'apps/web',
        actualPath: '/workspace/demo/apps/web',
        purpose: 'Web frontend',
        stack: 'react-vite-typescript',
        writeScope: ['apps/web/**'],
        protectedScope: ['apps/api/**'],
        readBefore: ['docs/architecture/web.md'],
        verifyCommands: ['npm run lint --workspace apps/web'],
        constraints: ['Keep UI changes inside apps/web.'],
        completionReport: ['Changed files', 'Verification evidence'],
      },
      {
        id: 'api',
        displayName: 'Demo API',
        agentName: 'demo-api-agent',
        root: 'apps/api',
        actualPath: '/workspace/demo/apps/api',
        purpose: 'Backend API',
        stack: 'node-fastify-typescript',
        writeScope: ['apps/api/**'],
        protectedScope: ['apps/web/**'],
        readBefore: ['docs/architecture/api.md'],
        verifyCommands: ['npm test --workspace apps/api'],
        constraints: ['Keep API changes inside apps/api.'],
        completionReport: ['Changed files', 'API contract changes'],
      },
    ],
  }, null, 2));
  return configPath;
}

function writeConfigWithVerification(dir: string): string {
  const configPath = writeConfig(dir);
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.verification = {
    commands: [
      {
        id: 'custom-node-check',
        command: `${process.execPath} -e "console.log('custom verification ok')"`,
        description: 'Demo custom verification command',
      },
    ],
  };
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  return configPath;
}

function writeCompletedChangeAndPhase(
  dir: string,
  change: string,
  phase: string,
  overrides: { tasks?: string; verification?: string } = {},
): void {
  const changeDir = join(dir, 'openspec/changes', change);
  const phaseDir = join(dir, '.planning/phases', phase);
  mkdirSync(changeDir, { recursive: true });
  mkdirSync(phaseDir, { recursive: true });

  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n\n## Problem\n\nAdd navigation.\n');
  writeFileSync(join(changeDir, 'design.md'), '# Design\n\n## Overview\n\nGenerate navigation.\n');
  writeFileSync(join(changeDir, 'tasks.md'), overrides.tasks ?? '# Tasks\n\n- [x] Characterize behavior.\n- [x] Verify completion.\n');

  writeFileSync(join(phaseDir, 'CONTEXT.md'), `# Context\n\n## OpenSpec Source\n\n- OpenSpec change: openspec/changes/${change}\n- OpenSpec proposal: openspec/changes/${change}/proposal.md\n- OpenSpec design: openspec/changes/${change}/design.md\n- OpenSpec tasks: openspec/changes/${change}/tasks.md\n`);
  writeFileSync(join(phaseDir, 'OPEN_SPEC_HANDOFF.md'), `# OpenSpec Handoff\n\n## Source Contract\n\n- Change: openspec/changes/${change}\n- Proposal: openspec/changes/${change}/proposal.md\n- Design: openspec/changes/${change}/design.md\n- Specs: openspec/changes/${change}/specs/\n- Tasks: openspec/changes/${change}/tasks.md\n- GSD phase: .planning/phases/${phase}\n`);
  writeFileSync(join(phaseDir, 'PLAN.md'), `---\nphase: ${phase}\nplan: 01\ntype: execute\nwave: 1\ngenerated_by: gsd-plan-phase\nsource_change: openspec/changes/${change}\nhandoff: .planning/phases/${phase}/OPEN_SPEC_HANDOFF.md\nrisk_class: planning-only\nreview_status: not-required\ndepends_on: []\nfiles_modified: []\nautonomous: true\nrequirements:\n  - add-navigation\nuser_setup: []\nmust_haves:\n  truths: []\n  artifacts: []\n  key_links: []\n---\n\n# Plan\n\n## OpenSpec Coverage\n\n- Goals: add navigation.\n- Non-Goals: no unrelated changes.\n- Success Criteria: navigation evidence is recorded.\n- Guardrails: complete OpenSpec tasks before handoff completion.\n- Boundary: openspec/changes/${change}.\n\n## Source OpenSpec Contract\n\n- Change: openspec/changes/${change}\n- Tasks: openspec/changes/${change}/tasks.md\n\n## Execution Decomposition\n\n- [x] Implement navigation.\n`);
  writeFileSync(join(phaseDir, 'VERIFICATION.md'), overrides.verification ?? '# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n| npm test | passed | 2 tests passed |\n');
  writeFileSync(join(phaseDir, 'SUMMARY.md'), '# Summary\n\n## Completed\n\n- Navigation implemented.\n\n## Changed Files\n\n- src/navigation.ts\n');
}

function writeOpenSpecChange(dir: string, change: string): void {
  const changeDir = join(dir, 'openspec/changes', change);
  mkdirSync(changeDir, { recursive: true });
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n\n## Problem\n\nAdd navigation.\n');
  writeFileSync(join(changeDir, 'design.md'), '# Design\n\n## Overview\n\nGenerate navigation.\n');
  writeFileSync(join(changeDir, 'tasks.md'), '# Tasks\n\n- [ ] Characterize behavior.\n- [ ] Verify completion.\n');
}

function writeConfigWithCustomGovernance(dir: string): string {
  const configPath = writeConfig(dir);
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.policies = {
    principles: [
      'Specs store facts, planning stores execution state, quality gates store evidence.',
      'Fast path can compress planning but cannot skip verification.',
    ],
    riskLevels: {
      low: {
        description: 'Documentation or low-risk metadata updates.',
        requiredGates: ['verification_before_completion'],
      },
      high: {
        description: 'Authentication, data model, or cross-project contract changes.',
        requiredGates: ['brainstorming', 'implementation_plan', 'requesting_code_review', 'verification_before_completion'],
      },
    },
    qualityGates: {
      brainstorming: {
        skill: 'superpowers:brainstorming',
        appliesWhen: ['New features or behavior changes.'],
        evidence: ['Record goals, non-goals, success criteria, and trade-offs.'],
        phaseHooks: ['phase1', 'phase2'],
      },
      verification_before_completion: {
        skill: 'superpowers:verification-before-completion',
        appliesWhen: ['Before claiming completion.'],
        evidence: ['Fresh command output or documented reason for skipped checks.'],
        blockingRules: ['No fresh evidence means no completion claim.'],
        phaseHooks: ['phase4', 'phase5'],
      },
    },
    fastPath: {
      allowedWhen: ['Documentation-only updates.'],
      minimumGates: ['verification_before_completion'],
      notAllowedWhen: ['Cross-project contract changes.'],
    },
    runtimeAdaptation: {
      codex: {
        source: 'installed quality-gate skills',
        note: 'Use native skills when available; otherwise run the equivalent documented flow.',
      },
    },
  };
  config.phaseWrappers = {
    sourceLayers: {
      facts: 'openspec',
      executionState: '.planning',
      qualityGates: 'agent-workflow/policies.json',
    },
    wrappers: [
      {
        id: 'phase0',
        legacyName: 'Project preparation',
        role: 'Resume context and select active change.',
        primaryTools: ['gsd_resume', 'openspec_context'],
        requiredReads: ['openspec/project.md', '.planning/STATE.md'],
        outputs: ['Active change or next-step recommendation.'],
        fallback: ['docs/status.md'],
      },
      {
        id: 'phase4',
        legacyName: 'Implementation',
        role: 'Execute plan with quality discipline.',
        primaryTools: ['gsd_execute_phase', 'superpowers_verification_before_completion'],
        requiredReads: ['openspec/changes/{change-id}/tasks.md', '.planning/phases/{phase}/PLAN.md'],
        outputs: ['Code changes', '.planning/phases/{phase}/SUMMARY.md'],
        requiredGates: ['verification_before_completion'],
      },
    ],
    migrationRules: {
      activeChangeResolution: ['Use the requested change when specified.'],
      archivePolicy: ['Archive accepted changes through the specs layer first.'],
    },
  };
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  return configPath;
}

function writeLegacyYamlWorkflow(dir: string): void {
  const workflowDir = join(dir, 'agent-workflow');
  mkdirSync(workflowDir, { recursive: true });
  writeFileSync(join(workflowDir, 'agents.yml'), `version: 1
metadata:
  name: legacy-demo-agent-workflow
  description: Legacy YAML workflow
defaults:
  context_file: docs/current/CONTEXT.md
projects:
  web:
    display_name: Legacy Web
    agent_name: legacy-web-agent
    runtime_agent_file: .claude/agents/legacy-web-agent.md
    root: apps/web
    actual_path: /workspace/legacy/apps/web
    stack: react-vite-typescript
    purpose: Web frontend
    write_scope:
      - apps/web/**
    protected_scope:
      - apps/api/**
    read_before:
      - docs/architecture/web.md
    verify_commands:
      - npm run lint --workspace apps/web
    constraints:
      - Keep UI changes inside apps/web.
    completion_report:
      - Changed files
`);
  writeFileSync(join(workflowDir, 'policies.yml'), `version: 1
principles:
  - Evidence before completion.
risk_levels:
  low:
    description: Low risk updates.
    required_gates:
      - verification_before_completion
quality_gates:
  verification_before_completion:
    superpowers_skill: superpowers:verification-before-completion
    applies_when:
      - Before claiming completion.
    evidence:
      - Fresh command output.
    phase_hooks:
      - phase4
fast_path:
  allowed_when:
    - Documentation-only updates.
  minimum_gates:
    - verification_before_completion
  not_allowed_when:
    - Contract changes.
runtime_adaptation:
  codex:
    source: installed skills
    note: Use equivalent flow when missing.
`);
  writeFileSync(join(workflowDir, 'phase-wrappers.yml'), `version: 1
principles:
  - Legacy phases are thin wrappers.
wrappers:
  phase4:
    legacy_name: Implementation
    new_role: Execute plan with verification.
    primary_tools:
      - gsd_execute_phase
    required_reads:
      - .planning/phases/{phase}/PLAN.md
    outputs:
      - Code changes
    blocking_rules:
      - Critical review findings block archive.
migration_rules:
  archive_policy:
    - Archive accepted changes through specs first.
`);
}

test('init generates portable workflow files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-init-'));
  const configPath = writeConfig(target);

  const output = run(['init', '--config', configPath, '--target', target]);

  assert.match(output, /WROTE agent-workflow\/agents.json/);
  assert.ok(existsSync(join(target, 'agent-workflow/agents.json')));
  assert.ok(existsSync(join(target, 'agent-workflow/capabilities.json')));
  assert.ok(existsSync(join(target, 'agent-workflow/policies.json')));
  assert.ok(existsSync(join(target, 'agent-workflow/verification.json')));
  assert.ok(existsSync(join(target, 'openspec/project.md')));
  assert.ok(existsSync(join(target, 'docs/architecture/web.md')));
  assert.ok(existsSync(join(target, 'docs/architecture/api.md')));
  assert.ok(existsSync(join(target, 'apps/web/README.md')));
  assert.ok(existsSync(join(target, 'apps/api/README.md')));
  assert.ok(existsSync(join(target, '.planning/STATE.md')));
  assert.ok(existsSync(join(target, 'tools/agent-workflow-verify.sh')));
  assert.equal(readFileSync(join(target, '.nvmrc'), 'utf8'), '24\n');
  assert.match(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8'), /demo-web-agent/);
  assert.match(readFileSync(join(target, 'agent-workflow/capabilities.json'), 'utf8'), /openspec-codex-skills/);
  assert.match(readFileSync(join(target, 'agent-workflow/capabilities.json'), 'utf8'), /npx --yes @fission-ai\/openspec@1\.10\.0 init \. --tools codex/);
  assert.match(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8'), /Demo controller workspace/);
  assert.match(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8'), /\/workspace\/demo\/apps\/web/);
  assert.match(readFileSync(join(target, 'docs/architecture/web.md'), 'utf8'), /# Demo Web Architecture/);
  assert.match(readFileSync(join(target, 'docs/architecture/web.md'), 'utf8'), /Project ID: `web`/);
  assert.match(readFileSync(join(target, 'docs/architecture/api.md'), 'utf8'), /Project ID: `api`/);
  assert.match(readFileSync(join(target, 'apps/web/README.md'), 'utf8'), /Project Root: `apps\/web`/);
  assert.match(readFileSync(join(target, 'apps/api/README.md'), 'utf8'), /Project ID: `api`/);
  assert.match(readFileSync(join(target, 'tools/agent-workflow-verify.sh'), 'utf8'), /--list/);
  assert.match(readFileSync(join(target, 'tools/agent-workflow-verify.sh'), 'utf8'), /--suite/);
  assert.match(readFileSync(join(target, 'tools/agent-workflow-verify.sh'), 'utf8'), /AGENT_FABRIC_BIN/);
});

test('generated verify wrapper honors AGENT_FABRIC_BIN', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-verify-wrapper-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  const fakeFabric = join(target, 'fake-agent-fabric.js');
  const logPath = join(target, 'verify-wrapper.log');
  writeFileSync(fakeFabric, `#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(logPath)}, process.argv.slice(2).join(' ') + '\\n');\n`);
  chmodSync(fakeFabric, 0o755);

  execFileSync(join(target, 'tools/agent-workflow-verify.sh'), [target], {
    cwd: target,
    env: { ...process.env, AGENT_FABRIC_BIN: fakeFabric },
  });

  assert.match(readFileSync(logPath, 'utf8'), new RegExp(`verify --target ${target}`));
});

test('schema prints the Agent Fabric config JSON schema', () => {
  const output = run(['schema']);
  const schema = JSON.parse(output);
  const schemaFile = JSON.parse(readFileSync(join(root, 'schemas/agent-fabric.schema.json'), 'utf8'));

  assert.equal(schema.title, 'Agent Fabric Config');
  assert.deepEqual(schema.required, ['project', 'projects']);
  assert.equal(schema.properties.projects.items.required.includes('agentName'), true);
  assert.deepEqual(schema, schemaFile);
  assert.match(readFileSync(join(root, 'schemas/agent-fabric.schema.json'), 'utf8'), /Agent Fabric Config/);
});

test('doctor validates config files before init', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-config-doctor-'));
  const configPath = writeConfig(target);

  const output = run(['doctor', '--config', configPath]);

  assert.match(output, /OK agent-fabric config/);
});

test('doctor accepts workflow-only projects without configured verification commands', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-config-doctor-workflow-only-'));
  const configPath = writeConfig(target);
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.project.materialization = 'workflow-only';
  config.projects[0].verifyCommands = [];
  writeFileSync(configPath, JSON.stringify(config, null, 2));

  const output = run(['doctor', '--config', configPath]);

  assert.match(output, /OK agent-fabric config/);
});

test('doctor rejects invalid config files before init', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-config-doctor-invalid-'));
  const configPath = writeConfig(target);
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.projects[0].verifyCommands = [''];
  writeFileSync(configPath, JSON.stringify(config, null, 2));

  const result = runFailure(['doctor', '--config', configPath]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /projects.web.verifyCommands must contain only non-empty strings/);
});

test('init-config writes a preset config that passes doctor', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-init-config-'));
  const outputPath = join(target, 'agent-fabric.config.json');

  const output = run(['init-config', '--preset', 'web-api', '--output', outputPath]);
  const config = JSON.parse(readFileSync(outputPath, 'utf8'));
  const doctorOutput = run(['doctor', '--config', outputPath]);

  assert.match(output, /WROTE/);
  assert.equal(config.project.name, 'web-api-workspace');
  assert.deepEqual(config.projects.map((project) => project.id), ['web', 'api']);
  assert.match(doctorOutput, /OK agent-fabric config/);
});

test('init-config can print a preset config to stdout', () => {
  const output = run(['init-config', '--preset', 'multi-project', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.project.name, 'multi-project-workspace');
  assert.deepEqual(config.projects.map((project) => project.id), ['web', 'api', 'admin']);
});

test('init-config rejects unknown presets', () => {
  const result = runFailure(['init-config', '--preset', 'unknown', '--stdout']);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown preset: unknown/);
});

test('inspect can print a config draft from initialized workflow sources', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-'));
  const configPath = writeConfigWithCustomGovernance(target);
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['inspect', '--target', target, '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.project.name, 'demo-app');
  assert.equal(config.workflow.scope, 'Demo controller workspace with linked implementation projects');
  assert.deepEqual(config.projects.map((project) => project.id), ['web', 'api']);
  assert.equal(config.projects[0].actualPath, '/workspace/demo/apps/web');
  assert.equal(config.capabilities.capabilities[0].id, 'openspec-codex-skills');
  assert.match(config.policies.principles[0], /Specs store facts/);
  assert.equal(config.phaseWrappers.wrappers[0].id, 'phase0');
  assert.equal(config.verification.commands.length, 0);
});

test('inspect can write a config draft to disk', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-write-'));
  const configPath = writeConfig(target);
  const outputPath = join(target, 'inspected.config.json');
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['inspect', '--target', target, '--output', outputPath]);
  const config = JSON.parse(readFileSync(outputPath, 'utf8'));

  assert.match(output, /WROTE/);
  assert.equal(config.project.name, 'demo-app');
  assert.equal(config.projects[1].agentName, 'demo-api-agent');
});

test('inspect rejects targets without initialized workflow sources', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-missing-'));

  const result = runFailure(['inspect', '--target', target, '--stdout']);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /agent-workflow\/agents.json does not exist/);
});

test('inspect can migrate legacy YAML workflow sources', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-yaml-'));
  writeLegacyYamlWorkflow(target);

  const output = run(['inspect', '--target', target, '--from', 'legacy-yaml', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.project.name, 'legacy-demo');
  assert.equal(config.project.docsDir, 'docs');
  assert.equal(config.projects[0].agentName, 'legacy-web-agent');
  assert.equal(config.projects[0].actualPath, '/workspace/legacy/apps/web');
  assert.match(config.policies.principles[0], /Evidence/);
  assert.equal(config.phaseWrappers.wrappers[0].id, 'phase4');
  assert.equal(config.phaseWrappers.wrappers[0].role, 'Execute plan with verification.');
  assert.match(config.verification.commands[0].command, /--no-warnings/);
});

test('inspect auto detects legacy YAML workflow sources', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-auto-yaml-'));
  writeLegacyYamlWorkflow(target);

  const output = run(['inspect', '--target', target, '--from', 'auto', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.projects[0].id, 'web');
  assert.equal(config.policies.riskLevels.low.requiredGates[0], 'verification_before_completion');
});

test('inspect respects explicit importer selection', () => {
  const jsonTarget = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-json-only-'));
  const yamlTarget = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-yaml-only-'));
  const configPath = writeConfig(jsonTarget);
  run(['init', '--config', configPath, '--target', jsonTarget]);
  writeLegacyYamlWorkflow(yamlTarget);

  const jsonResult = runFailure(['inspect', '--target', jsonTarget, '--from', 'legacy-yaml', '--stdout']);
  const yamlResult = runFailure(['inspect', '--target', yamlTarget, '--from', 'fabric-json', '--stdout']);

  assert.equal(jsonResult.status, 1);
  assert.match(jsonResult.stderr, /agent-workflow\/agents.yml does not exist/);
  assert.equal(yamlResult.status, 1);
  assert.match(yamlResult.stderr, /agent-workflow\/agents.json does not exist/);
});

test('inspect can migrate Codex AGENTS.md runtime instructions', () => {
  const source = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-codex-source-'));
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-codex-runtime-'));
  const configPath = writeConfig(source);
  run(['init', '--config', configPath, '--target', source]);
  run(['generate', '--target', source, '--runtime', 'codex']);
  writeFileSync(join(target, 'AGENTS.md'), readFileSync(join(source, 'AGENTS.md'), 'utf8'));

  const output = run(['inspect', '--target', target, '--from', 'codex-agents', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.project.name, 'codex-agents-workspace');
  assert.match(config.workflow.scope, /Demo controller workspace/);
  assert.deepEqual(config.projects.map((project) => project.id), ['web', 'api']);
  assert.equal(config.projects[0].agentName, 'demo-web-agent');
  assert.equal(config.projects[0].root, 'apps/web');
  assert.equal(config.projects[0].actualPath, '/workspace/demo/apps/web');
  assert.deepEqual(config.projects[0].writeScope, ['apps/web/**']);
  assert.equal(config.projects[0].stack, 'unknown');
  assert.match(config.verification.commands[0].command, /--no-warnings/);
});

test('inspect auto detects Codex AGENTS.md when structured sources are absent', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-auto-codex-'));
  writeFileSync(join(target, 'AGENTS.md'), `# AGENTS.md

## Scope

Minimal runtime workspace.

## Source Of Truth

- Runtime Instructions: \`AGENTS.md\`

## Runtime Rules

- Confirm target boundaries.

## Project Boundaries

### app

- Agent: \`app-agent\`
- Purpose: App implementation
- Root: \`apps/app\`
- Write Scope:
  - \`apps/app/**\`
- Protected Scope:
  - \`packages/core/**\`
- Required Reads:
  - \`docs/app.md\`
- Verification Commands:
  - \`npm test\`
- Constraints:
  - Keep app changes isolated.
`);

  const output = run(['inspect', '--target', target, '--from', 'auto', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.projects[0].id, 'app');
  assert.equal(config.projects[0].agentName, 'app-agent');
  assert.equal(config.projects[0].verifyCommands[0], 'npm test');
});

test('inspect report highlights review gaps without corrupting stdout JSON', () => {
  const source = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-report-source-'));
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-report-runtime-'));
  const configPath = writeConfig(source);
  run(['init', '--config', configPath, '--target', source]);
  run(['generate', '--target', source, '--runtime', 'codex']);
  writeFileSync(join(target, 'AGENTS.md'), readFileSync(join(source, 'AGENTS.md'), 'utf8'));

  const result = runWithOutput(['inspect', '--target', target, '--from', 'codex-agents', '--stdout', '--report']);
  const config = JSON.parse(result.stdout);

  assert.equal(result.status, 0);
  assert.equal(config.projects[0].id, 'web');
  assert.match(result.stderr, /Inspect Gap Report/);
  assert.match(result.stderr, /WARN policies not recovered/);
  assert.match(result.stderr, /WARN phaseWrappers not recovered/);
  assert.match(result.stderr, /WARN project web stack is unknown/);
  assert.match(result.stderr, /WARN verification\.commands only contains default runtime-drift/);
});

test('inspect can migrate Gemini runtime instructions', () => {
  const source = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-gemini-source-'));
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-gemini-runtime-'));
  const configPath = writeConfig(source);
  run(['init', '--config', configPath, '--target', source]);
  run(['generate', '--target', source, '--runtime', 'gemini']);
  writeFileSync(join(target, 'GEMINI.md'), readFileSync(join(source, 'GEMINI.md'), 'utf8'));

  const output = run(['inspect', '--target', target, '--from', 'gemini-agents', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.project.name, 'gemini-agents-workspace');
  assert.match(config.workflow.scope, /Demo controller workspace/);
  assert.deepEqual(config.workflow.runtimeRules, [
    'Confirm the selected project before editing implementation files.',
    'Ask the controller to split cross-project work before changing protected scopes.',
  ]);
  assert.deepEqual(config.projects.map((project) => project.id), ['web', 'api']);
  assert.equal(config.projects[0].agentName, 'demo-web-agent');
  assert.equal(config.projects[0].root, 'apps/web');
  assert.equal(config.projects[0].actualPath, '/workspace/demo/apps/web');
  assert.deepEqual(config.projects[0].writeScope, ['apps/web/**']);
  assert.equal(config.projects[0].stack, 'unknown');
  assert.match(config.verification.commands[0].command, /--no-warnings/);
});

test('inspect auto detects Gemini runtime instructions when structured and other runtime sources are absent', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-auto-gemini-'));
  writeFileSync(join(target, 'GEMINI.md'), `# GEMINI.md

## Scope

Minimal Gemini runtime workspace.

## Source Of Truth

- Runtime Instructions: \`GEMINI.md\`

## Operating Rules

- Confirm target boundaries.

## Project Boundaries

### app

- Agent: \`app-agent\`
- Purpose: App implementation
- Root: \`apps/app\`
- Write Scope:
  - \`apps/app/**\`
- Protected Scope:
  - \`packages/core/**\`
- Required Reads:
  - \`docs/app.md\`
- Verification Commands:
  - \`npm test\`
- Constraints:
  - Keep app changes isolated.
`);

  const output = run(['inspect', '--target', target, '--from', 'auto', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.projects[0].id, 'app');
  assert.equal(config.projects[0].agentName, 'app-agent');
  assert.equal(config.projects[0].verifyCommands[0], 'npm test');
  assert.deepEqual(config.workflow.runtimeRules, ['Confirm target boundaries.']);
});

test('inspect can migrate Claude agent runtime instructions', () => {
  const source = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-claude-source-'));
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-claude-runtime-'));
  const configPath = writeConfig(source);
  run(['init', '--config', configPath, '--target', source]);
  run(['generate', '--target', source, '--runtime', 'claude']);
  mkdirSync(join(target, '.claude/agents'), { recursive: true });
  writeFileSync(
    join(target, '.claude/agents/demo-web-agent.md'),
    readFileSync(join(source, '.claude/agents/demo-web-agent.md'), 'utf8'),
  );
  writeFileSync(
    join(target, '.claude/agents/demo-api-agent.md'),
    readFileSync(join(source, '.claude/agents/demo-api-agent.md'), 'utf8'),
  );

  const output = run(['inspect', '--target', target, '--from', 'claude-agents', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.project.name, 'claude-agents-workspace');
  assert.deepEqual(config.projects.map((project) => project.agentName), ['demo-api-agent', 'demo-web-agent']);
  assert.equal(config.projects[1].id, 'web');
  assert.equal(config.projects[1].root, 'apps/web');
  assert.equal(config.projects[1].actualPath, '/workspace/demo/apps/web');
  assert.deepEqual(config.projects[1].verifyCommands, ['npm run lint --workspace apps/web']);
  assert.match(config.workflow.scope, /Demo controller workspace/);
  assert.match(config.verification.commands[0].command, /--no-warnings/);
});

test('inspect auto detects Claude agents when structured and Codex sources are absent', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-auto-claude-'));
  mkdirSync(join(target, '.claude/agents'), { recursive: true });
  writeFileSync(join(target, '.claude/agents/app-agent.md'), `---
name: app-agent
description: App agent.
---

# App Agent

You are responsible for \`apps/app\` (App implementation).

## Required Reads

- \`docs/app.md\`

## Write Scope

- \`apps/app/**\`

## Protected Scope

- \`packages/core/**\`

## Stack

- \`node-typescript\`

## Constraints

- Keep app changes isolated.

## Verification Commands

- \`npm test\`
`);

  const output = run(['inspect', '--target', target, '--from', 'auto', '--stdout']);
  const config = JSON.parse(output);

  assert.equal(config.projects[0].agentName, 'app-agent');
  assert.equal(config.projects[0].root, 'apps/app');
  assert.equal(config.projects[0].stack, 'node-typescript');
});

test('inspect rejects unsupported importers', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-inspect-invalid-from-'));

  const result = runFailure(['inspect', '--target', target, '--from', 'unknown', '--stdout']);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsupported inspect importer: unknown/);
});

test('init creates generic OpenSpec, GSD, and Superpowers templates', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-templates-'));
  const configPath = writeConfig(target);

  run(['init', '--config', configPath, '--target', target]);

  const expectedFiles = [
    'agent-workflow/templates/implementation-log.md',
    'agent-workflow/templates/phase-handoff.md',
    'openspec/schemas/agent-fabric-governed/schema.yaml',
    'openspec/schemas/agent-fabric-governed/templates/proposal.md',
    'openspec/schemas/agent-fabric-governed/templates/design.md',
    'openspec/schemas/agent-fabric-governed/templates/tasks.md',
    'openspec/schemas/agent-fabric-governed/templates/spec.md',
    'openspec/changes/_template/proposal.md',
    'openspec/changes/_template/design.md',
    'openspec/changes/_template/tasks.md',
    'openspec/specs/_template/spec.md',
    '.planning/README.md',
    '.planning/phases/_template/CONTEXT.md',
    '.planning/phases/_template/OPEN_SPEC_HANDOFF.md',
    '.planning/phases/_template/PLAN.md',
    '.planning/phases/_template/SUMMARY.md',
    '.planning/phases/_template/UAT.md',
    '.planning/phases/_template/VERIFICATION.md',
  ];

  for (const expectedFile of expectedFiles) {
    assert.ok(existsSync(join(target, expectedFile)), `${expectedFile} should exist`);
  }

  const capabilities = readFileSync(join(target, 'agent-workflow/capabilities.json'), 'utf8');
  const policies = readFileSync(join(target, 'agent-workflow/policies.json'), 'utf8');
  const wrappers = readFileSync(join(target, 'agent-workflow/phase-wrappers.json'), 'utf8');
  const proposal = readFileSync(join(target, 'openspec/changes/_template/proposal.md'), 'utf8');
  const changeTasks = readFileSync(join(target, 'openspec/changes/_template/tasks.md'), 'utf8');
  const openSpecConfig = readFileSync(join(target, 'openspec/config.yaml'), 'utf8');
  const schema = readFileSync(join(target, 'openspec/schemas/agent-fabric-governed/schema.yaml'), 'utf8');
  const schemaProposal = readFileSync(join(target, 'openspec/schemas/agent-fabric-governed/templates/proposal.md'), 'utf8');
  const schemaDesign = readFileSync(join(target, 'openspec/schemas/agent-fabric-governed/templates/design.md'), 'utf8');
  const schemaTasks = readFileSync(join(target, 'openspec/schemas/agent-fabric-governed/templates/tasks.md'), 'utf8');
  const planningReadme = readFileSync(join(target, '.planning/README.md'), 'utf8');
  const context = readFileSync(join(target, '.planning/phases/_template/CONTEXT.md'), 'utf8');
  const openSpecHandoff = readFileSync(join(target, '.planning/phases/_template/OPEN_SPEC_HANDOFF.md'), 'utf8');
  const plan = readFileSync(join(target, '.planning/phases/_template/PLAN.md'), 'utf8');
  const verification = readFileSync(join(target, '.planning/phases/_template/VERIFICATION.md'), 'utf8');
  const handoff = readFileSync(join(target, 'agent-workflow/templates/phase-handoff.md'), 'utf8');

  assert.match(capabilities, /official-openspec-cli/);
  assert.match(capabilities, /official-gsd-core-cli/);
  assert.match(capabilities, /official-superpowers-repo/);
  assert.match(capabilities, /npx --yes @fission-ai\/openspec@1\.10\.0/);
  assert.match(capabilities, /npx --yes @opengsd\/gsd-core@1\.11\.0/);
  assert.match(capabilities, /b36e0829c6d0140e93cfef2ca599b1b07d4a7797/);
  assert.doesNotMatch(capabilities, /@latest/);
  assert.match(capabilities, /\.agents\/skills\/openspec-\*\/SKILL\.md/);
  assert.match(capabilities, /\.codex\/skills\/gsd-\*\/SKILL\.md/);
  assert.match(capabilities, /\.codex\/skills\/superpowers-\*\/SKILL\.md/);
  assert.match(policies, /superpowers/);
  assert.match(policies, /OpenSpec captures durable facts and behavior/);
  assert.match(policies, /GSD-style planning captures execution state and handoff context/);
  assert.match(policies, /openspec_gsd_handoff/);
  assert.match(policies, /"low": \[\s*"verification\.before_completion"\s*\]/);
  assert.match(wrappers, /openspec.proposal/);
  assert.match(wrappers, /\.planning\/phases\/<phase>\/CONTEXT\.md/);
  assert.match(proposal, /Problem/);
  assert.match(proposal, /Capabilities/);
  assert.match(openSpecConfig, /schema: agent-fabric-governed/);
  assert.match(schema, /name: agent-fabric-governed/);
  assert.match(schema, /Agent Fabric governed template/);
  assert.match(schema, /Change Guardrails/);
  assert.match(schemaProposal, /Change Classification/);
  assert.match(schemaProposal, /Affected Foundations/);
  assert.match(schemaProposal, /Minimum Slice Rationale/);
  assert.match(schemaProposal, /Drift Expectations/);
  assert.match(schemaDesign, /Five-Step Loop/);
  assert.match(schemaDesign, /Architecture Drift Control/);
  assert.match(changeTasks, /Change Guardrails/);
  assert.match(schemaTasks, /Change Guardrails/);
  assert.match(schemaTasks, /Source-of-truth ownership is unchanged or explicitly updated/);
  assert.match(schemaTasks, /Architecture Drift Check/);
  assert.match(planningReadme, /OpenSpec-to-GSD Handoff/);
  assert.match(planningReadme, /File Ownership/);
  assert.match(planningReadme, /`PROJECT\.md`/);
  assert.match(planningReadme, /`ROADMAP\.md`/);
  assert.match(planningReadme, /`STATE\.md`/);
  assert.match(planningReadme, /`phases\/<phase>\/UAT\.md`/);
  assert.match(planningReadme, /Advance Workflow Touchpoints/);
  assert.match(planningReadme, /Archive Workflow Touchpoints/);
  assert.match(planningReadme, /ROADMAP is not the architecture source of truth/);
  assert.match(context, /OpenSpec proposal/);
  assert.match(openSpecHandoff, /Guardrail Source/);
  assert.match(openSpecHandoff, /OpenSpec guardrails: openspec\/changes\/<change-id>\/tasks\.md#change-guardrails/);
  assert.match(openSpecHandoff, /Change Loop Source/);
  assert.match(openSpecHandoff, /Change Guardrails, Characterize, Select, Contract, Implementation, Verification, and Architecture Drift Check/);
  assert.match(openSpecHandoff, /Archive Trigger/);
  assert.match(openSpecHandoff, /ready-to-archive/);
  assert.match(openSpecHandoff, /handoff archive --target \. --change <change-id> --phase <phase-id> --archive <archive-path> --write/);
  assert.match(openSpecHandoff, /OpenSpec owns durable requirements and acceptance facts/);
  assert.match(plan, /Agent Fabric does not translate OpenSpec tasks into GSD tasks/);
  assert.match(verification, /OpenSpec Change/);
  assert.match(handoff, /GSD phase/);
  assert.doesNotMatch(`${policies}\n${wrappers}\n${proposal}\n${plan}`, /ACGN|acgn/);
});

test('init can render custom policies and phase wrappers from config', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-custom-governance-'));
  const configPath = writeConfigWithCustomGovernance(target);

  run(['doctor', '--config', configPath]);
  run(['init', '--config', configPath, '--target', target]);
  const doctorOutput = run(['doctor', '--target', target]);

  const policies = readFileSync(join(target, 'agent-workflow/policies.json'), 'utf8');
  const wrappers = readFileSync(join(target, 'agent-workflow/phase-wrappers.json'), 'utf8');

  assert.match(doctorOutput, /OK agent-workflow\/policies.json/);
  assert.match(doctorOutput, /OK agent-workflow\/phase-wrappers.json/);
  assert.match(policies, /Fast path can compress planning/);
  assert.match(policies, /verification_before_completion/);
  assert.match(policies, /installed quality-gate skills/);
  assert.match(wrappers, /Project preparation/);
  assert.match(wrappers, /activeChangeResolution/);
});

test('generate creates Claude, Codex, and Gemini runtime files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-generate-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['generate', '--target', target, '--runtime', 'all']);

  assert.match(output, /WROTE \.claude\/agents\/demo-web-agent.md/);
  assert.match(output, /WROTE AGENTS.md/);
  assert.match(output, /WROTE GEMINI.md/);
  assert.match(readFileSync(join(target, '.claude/agents/demo-web-agent.md'), 'utf8'), /Architecture Docs/);
  assert.match(readFileSync(join(target, '.claude/agents/demo-web-agent.md'), 'utf8'), /Actual implementation path/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /demo-api-agent/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Demo controller workspace/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Local Workflow Capabilities/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Issue Analysis Workflow Trigger/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /问题分析/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Classify the issue and identify affected gates/);
  assert.match(readFileSync(join(target, 'GEMINI.md'), 'utf8'), /Issue Analysis Workflow Trigger/);
  assert.match(readFileSync(join(target, 'GEMINI.md'), 'utf8'), /问题分析/);
  assert.match(readFileSync(join(target, '.claude/agents/demo-web-agent.md'), 'utf8'), /Issue Analysis Workflow Trigger/);
  assert.match(readFileSync(join(target, '.claude/agents/demo-web-agent.md'), 'utf8'), /问题分析/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Requirement Initialization Workflow Trigger/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /初始化需求/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /project-local OpenSpec explore capability/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /project-local OpenSpec propose capability/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /requirements-initialized/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /ready-for-planning/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /agent-fabric handoff start --target \. --change <change-id> --phase <phase-id> --write/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Check whether `\.planning\/ROADMAP\.md` contains a phase entry for `<phase-id>`/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /agent-fabric generate --target \. --runtime all --check/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /non-Codex runtime files stale/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Do not invoke `\$gsd-plan-phase`/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Advance Workflow Trigger/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Advance this Agent Fabric project to the next safe delivery point/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /and `\.planning\/ROADMAP\.md` before acting/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /ROADMAP drift/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Archive Workflow Trigger/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /归档 <change-id>/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Do not archive from `Advance`/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Preserve GSD phase artifacts under `\.planning\/phases\/<phase-id>`/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Invoke the project-local OpenSpec archive capability/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /If the project-local OpenSpec archive capability is missing, stop/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /agent-fabric handoff archive --target \. --change <change-id> --phase <phase-id> --archive <archive-path> --write/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Ensure `\.planning\/ROADMAP\.md` records `<phase-id>` as completed or archived/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /openspec validate --all --strict/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /archive cannot finish with generated runtime drift/);
  assert.doesNotMatch(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Then run `openspec validate --strict`/);
  assert.doesNotMatch(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /equivalent OpenSpec archive command/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Change Loop Contract/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Characterize → Select → Contract → Compile → Prove/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Compile maps to Implementation/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Prove maps to Verification plus Architecture Drift Check/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /gsd-plan-phase/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /\$gsd-plan-phase/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /gsd-execute-phase/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /\$gsd-execute-phase/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /gsd-tools\.cjs query init\.execute-phase <phase-id>/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /runnable_count/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /agent-fabric handoff complete/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /\.codex\/skills\/gsd-\*/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /\.codex\/skills\/superpowers-\*/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /official provider commands/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /Actual Path: `\/workspace\/demo\/apps\/web`/);
  assert.match(readFileSync(join(target, 'GEMINI.md'), 'utf8'), /agent-workflow\/policies.json/);
  assert.match(readFileSync(join(target, 'GEMINI.md'), 'utf8'), /Ask the controller to split cross-project work/);
});

test('generate check mode detects runtime drift without writing files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-generate-check-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  run(['generate', '--target', target, '--runtime', 'all']);

  const okOutput = run(['generate', '--target', target, '--runtime', 'all', '--check']);
  writeFileSync(join(target, 'AGENTS.md'), 'manual drift\n');
  const result = runFailure(['generate', '--target', target, '--runtime', 'all', '--check']);

  assert.match(okOutput, /OK AGENTS.md/);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DRIFT AGENTS.md/);
  assert.equal(readFileSync(join(target, 'AGENTS.md'), 'utf8'), 'manual drift\n');
});

test('generate can preview Codex runtime to stdout without writing files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-stdout-codex-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['generate', '--target', target, '--runtime', 'codex', '--stdout']);

  assert.match(output, /# AGENTS.md/);
  assert.match(output, /demo-web-agent/);
  assert.equal(existsSync(join(target, 'AGENTS.md')), false);
});

test('generate can preview a single Claude agent by project or agent name', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-stdout-agent-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const byProject = run(['generate', '--target', target, '--runtime', 'claude', '--agent', 'web', '--stdout']);
  const byAgent = run(['generate', '--target', target, '--runtime', 'claude', '--agent', 'demo-api-agent', '--stdout']);

  assert.match(byProject, /name: demo-web-agent/);
  assert.doesNotMatch(byProject, /name: demo-api-agent/);
  assert.match(byAgent, /name: demo-api-agent/);
  assert.doesNotMatch(byAgent, /name: demo-web-agent/);
  assert.equal(existsSync(join(target, '.claude/agents/demo-web-agent.md')), false);
});

test('generate can write a single Claude agent by project', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-write-agent-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['generate', '--target', target, '--runtime', 'claude', '--agent', 'web']);

  assert.match(output, /WROTE \.claude\/agents\/demo-web-agent.md/);
  assert.ok(existsSync(join(target, '.claude/agents/demo-web-agent.md')));
  assert.equal(existsSync(join(target, '.claude/agents/demo-api-agent.md')), false);
});

test('generate rejects agent filtering for root runtimes', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-stdout-invalid-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const result = runFailure(['generate', '--target', target, '--runtime', 'codex', '--agent', 'web', '--stdout']);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /--agent is only supported for claude runtime/);
});

test('verify detects generated runtime drift', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-verify-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  run(['generate', '--target', target, '--runtime', 'all']);
  writeFileSync(join(target, 'AGENTS.md'), 'manual drift\n');

  const result = runFailure(['verify', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /DRIFT AGENTS.md/);
});

test('doctor validates workflow sources after init', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['doctor', '--target', target]);

  assert.match(output, /OK agent-workflow\/agents.json/);
  assert.match(output, /OK agent-workflow\/capabilities.json/);
  assert.match(output, /OK agent-workflow\/policies.json/);
  assert.match(output, /OK agent-workflow\/phase-wrappers.json/);
  assert.match(output, /OK agent-workflow\/verification.json/);
  assert.match(output, /OK agent-workflow templates/);
  assert.match(output, /OK openspec local schema/);
});

test('doctor rejects missing governed OpenSpec schema files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-missing-openspec-schema-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  rmSync(join(target, 'openspec/schemas/agent-fabric-governed/templates/proposal.md'));

  const result = runFailure(['doctor', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /openspec\/schemas\/agent-fabric-governed\/templates\/proposal\.md is required/);
});

test('doctor rejects governed OpenSpec templates without required headings', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-invalid-openspec-schema-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeFileSync(join(target, 'openspec/schemas/agent-fabric-governed/templates/design.md'), '# Design\n');

  const result = runFailure(['doctor', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /openspec\/schemas\/agent-fabric-governed\/templates\/design\.md must include "Five-Step Loop"/);
});

test('doctor accepts projects that use non-Fabric OpenSpec schema', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-external-openspec-schema-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeFileSync(join(target, 'openspec/config.yaml'), 'schema: spec-driven\n');
  rmSync(join(target, 'openspec/schemas/agent-fabric-governed'), { recursive: true, force: true });

  const output = run(['doctor', '--target', target]);

  assert.match(output, /OK openspec local schema not managed by Agent Fabric/);
});

test('handoff complete check validates OpenSpec and GSD completion bridge', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-ok-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');

  const output = run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.match(output, /OK openspec change openspec\/changes\/add-navigation/);
  assert.match(output, /OK gsd phase \.planning\/phases\/phase-add-navigation/);
  assert.match(output, /OK gsd phase references OpenSpec change/);
  assert.match(output, /OK gsd pre-execute plan gate/);
  assert.match(output, /OK verification evidence recorded/);
  assert.match(output, /OK openspec tasks complete/);
  assert.match(output, /OK handoff complete check/);
});

test('handoff complete check accepts escaped pipes in verification commands', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-escaped-pipe-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation', {
    verification: '# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n| `rg -n "foo\\|bar" src` | passed | pattern matched |\n',
  });

  const output = run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.match(output, /OK verification evidence recorded/);
  assert.match(output, /OK handoff complete check/);
});

test('handoff ready check validates GSD plan understanding before execution', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-ready-ok-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');

  const output = run([
    'handoff', 'ready',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.match(output, /OK gsd pre-execute plan gate/);
  assert.match(output, /OK handoff ready check/);
  assert.doesNotMatch(output, /verification evidence recorded/);
});

test('handoff ready check rejects fallback implementation plans without review', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-ready-review-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');
  const planPath = join(target, '.planning/phases/phase-add-navigation/PLAN.md');
  const plan = readFileSync(planPath, 'utf8')
    .replace('generated_by: gsd-plan-phase', 'generated_by: codex-fallback')
    .replace('risk_class: planning-only', 'risk_class: implementation')
    .replace('review_status: not-required', 'review_status: not-required');
  writeFileSync(planPath, plan);

  const result = runFailure([
    'handoff', 'ready',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /fallback implementation plans require review_status: reviewed/);
});

test('handoff complete write updates planning state after successful checks', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-write-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');

  const output = run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);
  const state = readFileSync(join(target, '.planning/STATE.md'), 'utf8');

  assert.match(output, /OK UPDATED \.planning\/STATE\.md|OK \.planning\/STATE\.md/);
  assert.match(output, /OK handoff complete write/);
  assert.match(state, /Status:\*\* handoff completed for add-navigation/);
});

test('handoff archive write records archived state without active change', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-archive-write-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');
  run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);

  const output = run([
    'handoff', 'archive',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--archive', 'archive/2026-09-02-add-navigation',
    '--write',
  ]);
  const state = readFileSync(join(target, '.planning/STATE.md'), 'utf8');

  assert.match(output, /OK handoff archive write/);
  assert.match(state, /OpenSpec Change:\*\* none/);
  assert.match(state, /Last Archived Change:\*\* archive\/2026-09-02-add-navigation/);
  assert.match(state, /Status:\*\* archived add-navigation/);
  assert.match(state, /GSD Phase:\*\* phase-add-navigation/);
});

test('handoff archive write accepts an already archived OpenSpec change', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-archive-after-openspec-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');
  run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);
  mkdirSync(join(target, 'openspec/changes/archive'), { recursive: true });
  renameSync(
    join(target, 'openspec/changes/add-navigation'),
    join(target, 'openspec/changes/archive/2026-09-02-add-navigation')
  );

  const output = run([
    'handoff', 'archive',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--archive', 'archive/2026-09-02-add-navigation',
    '--write',
  ]);
  const state = readFileSync(join(target, '.planning/STATE.md'), 'utf8');

  assert.match(output, /OK archived openspec change openspec\/changes\/archive\/2026-09-02-add-navigation/);
  assert.match(output, /OK handoff complete archived check/);
  assert.match(output, /OK handoff archive write/);
  assert.match(state, /OpenSpec Change:\*\* none/);
  assert.match(state, /Last Archived Change:\*\* archive\/2026-09-02-add-navigation/);
});

test('handoff start write does not downgrade completed planning state', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-completed-state-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');
  run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);

  const output = run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);
  const state = readFileSync(join(target, '.planning/STATE.md'), 'utf8');

  assert.match(output, /OK \.planning\/STATE\.md/);
  assert.match(state, /Status:\*\* handoff completed for add-navigation/);
  assert.doesNotMatch(state, /handoff started for add-navigation/);
});

test('handoff start check previews GSD phase files without writing', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-check-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeOpenSpecChange(target, 'add-navigation');

  const output = run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.match(output, /OK openspec change openspec\/changes\/add-navigation/);
  assert.match(output, /WOULD_WRITE \.planning\/phases\/phase-add-navigation\/CONTEXT\.md/);
  assert.match(output, /WOULD_WRITE \.planning\/phases\/phase-add-navigation\/OPEN_SPEC_HANDOFF\.md/);
  assert.doesNotMatch(output, /PLAN\.md/);
  assert.doesNotMatch(output, /VERIFICATION\.md/);
  assert.doesNotMatch(output, /UAT\.md/);
  assert.doesNotMatch(output, /SUMMARY\.md/);
  assert.match(output, /OK handoff start check/);
  assert.equal(existsSync(join(target, '.planning/phases/phase-add-navigation/CONTEXT.md')), false);
});

test('handoff start check reports existing linked phase without duplicate OK prefix', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-existing-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');

  const output = run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.match(output, /WOULD_UPDATE \.planning\/phases\/phase-add-navigation\/CONTEXT\.md/);
  assert.doesNotMatch(output, /OK OK/);
});

test('handoff start write creates GSD phase linked to OpenSpec change', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-write-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeOpenSpecChange(target, 'add-navigation');

  const output = run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);

  const context = readFileSync(join(target, '.planning/phases/phase-add-navigation/CONTEXT.md'), 'utf8');
  const handoff = readFileSync(join(target, '.planning/phases/phase-add-navigation/OPEN_SPEC_HANDOFF.md'), 'utf8');
  const state = readFileSync(join(target, '.planning/STATE.md'), 'utf8');
  const tasks = readFileSync(join(target, 'openspec/changes/add-navigation/tasks.md'), 'utf8');
  const planPath = join(target, '.planning/phases/phase-add-navigation/PLAN.md');
  const verificationPath = join(target, '.planning/phases/phase-add-navigation/VERIFICATION.md');
  const uatPath = join(target, '.planning/phases/phase-add-navigation/UAT.md');
  const summaryPath = join(target, '.planning/phases/phase-add-navigation/SUMMARY.md');

  assert.match(output, /WROTE \.planning\/phases\/phase-add-navigation\/CONTEXT\.md/);
  assert.match(output, /WROTE \.planning\/phases\/phase-add-navigation\/OPEN_SPEC_HANDOFF\.md/);
  assert.match(output, /OK handoff start write/);
  assert.match(context, /OpenSpec change: openspec\/changes\/add-navigation/);
  assert.match(context, /<domain>/);
  assert.match(context, /<decisions>/);
  assert.match(context, /<specifics>/);
  assert.match(context, /## Decision Context/);
  assert.match(context, /D-GOV-01/);
  assert.match(context, /Decision status: not-applicable/);
  assert.match(context, /<canonical_refs>/);
  assert.match(context, /## Request/);
  assert.match(context, /User goal: Start GSD execution phase for openspec\/changes\/add-navigation\./);
  assert.match(context, /## Phase Boundary/);
  assert.match(context, /Target project: workflow planning/);
  assert.match(context, /Write scope: \.planning\/phases\/phase-add-navigation\/\*\*/);
  assert.match(context, /## Constraints/);
  assert.match(handoff, /## Source Contract/);
  assert.match(handoff, /Change: openspec\/changes\/add-navigation/);
  assert.match(handoff, /OpenSpec guardrails: openspec\/changes\/add-navigation\/tasks\.md#change-guardrails/);
  assert.match(handoff, /OpenSpec loop source: openspec\/changes\/add-navigation\/tasks\.md/);
  assert.match(handoff, /Decision Context is carried by `CONTEXT\.md` `<decisions>`/);
  assert.match(handoff, /GSD plan coverage gates can verify decision and capability coverage/);
  assert.match(handoff, /agent-fabric handoff ready --target \. --change add-navigation --phase phase-add-navigation --check/);
  assert.doesNotMatch(handoff, /<change-id>|<phase-id>/);
  assert.match(handoff, /## Archive Trigger/);
  assert.match(handoff, /ready-to-archive/);
  assert.match(handoff, /归档 add-navigation/);
  assert.match(handoff, /handoff archive --target \. --change add-navigation --phase phase-add-navigation --archive <archive-path> --write/);
  assert.match(handoff, /\.planning\/phases\/phase-add-navigation/);
  assert.match(handoff, /GSD must map execution and evidence to the loop source, not redefine it/);
  assert.match(handoff, /OpenSpec owns durable requirements and acceptance facts/);
  assert.match(handoff, /GSD owns execution plan, execution state, verification evidence, and summary/);
  assert.match(handoff, /Generate or update a GSD-native `PLAN\.md` from this handoff context/);
  assert.equal(handoff.match(/## Tool Boundary/g)?.length, 1);
  assert.equal(handoff.match(/## Guardrail Source/g)?.length, 1);
  assert.equal(handoff.match(/## Change Loop Source/g)?.length, 1);
  assert.equal(handoff.match(/## Archive Trigger/g)?.length, 1);
  assert.doesNotMatch(handoff, /- \[ \] Characterize behavior\./);
  assert.doesNotMatch(handoff, /- \[ \] Verify completion\./);
  assert.match(state, /OpenSpec Change:\*\* add-navigation/);
  assert.match(state, /GSD Phase:\*\* phase-add-navigation/);
  assert.match(tasks, /- \[ \] Characterize behavior/);
  assert.equal(existsSync(planPath), false);
  assert.equal(existsSync(verificationPath), false);
  assert.equal(existsSync(uatPath), false);
  assert.equal(existsSync(summaryPath), false);
});

test('handoff start write appends bridge to existing unlinked phase', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-append-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeOpenSpecChange(target, 'add-navigation');
  const phaseDir = join(target, '.planning/phases/phase-add-navigation');
  mkdirSync(phaseDir, { recursive: true });
  writeFileSync(join(phaseDir, 'CONTEXT.md'), '# Context\n\nExisting context.\n');
  writeFileSync(join(phaseDir, 'PLAN.md'), '# Plan\n\nExisting plan.\n');

  const output = run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);

  const context = readFileSync(join(phaseDir, 'CONTEXT.md'), 'utf8');
  const plan = readFileSync(join(phaseDir, 'PLAN.md'), 'utf8');
  const handoff = readFileSync(join(phaseDir, 'OPEN_SPEC_HANDOFF.md'), 'utf8');

  assert.match(output, /UPDATED \.planning\/phases\/phase-add-navigation\/CONTEXT\.md/);
  assert.match(output, /WROTE \.planning\/phases\/phase-add-navigation\/OPEN_SPEC_HANDOFF\.md/);
  assert.match(context, /Existing context/);
  assert.match(context, /OpenSpec change: openspec\/changes\/add-navigation/);
  assert.match(context, /## Decision Context/);
  assert.match(context, /<specifics>/);
  assert.match(plan, /Existing plan/);
  assert.doesNotMatch(plan, /Tasks: openspec\/changes\/add-navigation\/tasks\.md/);
  assert.match(handoff, /Change: openspec\/changes\/add-navigation/);
  assert.match(handoff, /OpenSpec guardrails: openspec\/changes\/add-navigation\/tasks\.md#change-guardrails/);
  assert.match(handoff, /OpenSpec loop source: openspec\/changes\/add-navigation\/tasks\.md/);
  assert.match(handoff, /Decision Context is carried by `CONTEXT\.md` `<decisions>`/);
});

test('handoff start write hydrates OpenSpec handoff from project template', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-template-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeOpenSpecChange(target, 'add-navigation');
  writeFileSync(join(target, '.planning/phases/_template/OPEN_SPEC_HANDOFF.md'), `# OpenSpec Handoff\n\n## Custom Note\n\nKeep this project-specific guidance.\n\n## Source Contract\n\n- Change:\n- Proposal:\n- Design:\n- Specs:\n- Tasks:\n- GSD phase:\n- Completion check:\n`);

  run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);

  const handoff = readFileSync(join(target, '.planning/phases/phase-add-navigation/OPEN_SPEC_HANDOFF.md'), 'utf8');

  assert.match(handoff, /Keep this project-specific guidance/);
  assert.match(handoff, /Change: openspec\/changes\/add-navigation/);
  assert.match(handoff, /OpenSpec guardrails: openspec\/changes\/add-navigation\/tasks\.md#change-guardrails/);
  assert.match(handoff, /OpenSpec loop source: openspec\/changes\/add-navigation\/tasks\.md/);
  assert.match(handoff, /Completion check: agent-fabric handoff complete --target \. --change add-navigation --phase phase-add-navigation --check/);
  assert.match(handoff, /## Tool Boundary/);
});

test('handoff start write hydrates existing unlinked OpenSpec handoff without duplicate sections', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-start-existing-handoff-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeOpenSpecChange(target, 'add-navigation');
  const phaseDir = join(target, '.planning/phases/phase-add-navigation');
  mkdirSync(phaseDir, { recursive: true });
  writeFileSync(join(phaseDir, 'OPEN_SPEC_HANDOFF.md'), `# OpenSpec Handoff\n\n## Custom Note\n\nKeep this phase-local guidance.\n\n## Source Contract\n\n- Change:\n- Proposal:\n- Design:\n- Specs:\n- Tasks:\n- GSD phase:\n- Completion check:\n`);

  const output = run([
    'handoff', 'start',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--write',
  ]);

  const handoff = readFileSync(join(phaseDir, 'OPEN_SPEC_HANDOFF.md'), 'utf8');

  assert.match(output, /UPDATED \.planning\/phases\/phase-add-navigation\/OPEN_SPEC_HANDOFF\.md/);
  assert.match(handoff, /Keep this phase-local guidance/);
  assert.match(handoff, /Change: openspec\/changes\/add-navigation/);
  assert.equal(handoff.match(/## Source Contract/g)?.length, 1);
  assert.equal(handoff.match(/## Guardrail Source/g)?.length, 1);
  assert.equal(handoff.match(/## Change Loop Source/g)?.length, 1);
  assert.equal(handoff.match(/## Tool Boundary/g)?.length, 1);
  assert.equal(handoff.match(/## Required GSD Action/g)?.length, 1);
  assert.equal(handoff.match(/## Completion Gate/g)?.length, 1);
});

test('handoff complete check rejects missing execution evidence', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-missing-evidence-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation', { verification: '# Verification\n' });

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-add-navigation\/VERIFICATION\.md must record at least one command result/);
});

test('handoff complete check rejects failed verification command status', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-failed-evidence-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation', {
    verification: '# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n| npm test | failed | 1 test failed |\n',
  });

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-add-navigation\/VERIFICATION\.md command result statuses must be passed, ok, or success/);
});

test('handoff complete check rejects missing OpenSpec handoff bridge', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-missing-bridge-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation');
  rmSync(join(target, '.planning/phases/phase-add-navigation/OPEN_SPEC_HANDOFF.md'));

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-add-navigation\/OPEN_SPEC_HANDOFF\.md is required/);
});

test('handoff complete check rejects unchecked OpenSpec tasks', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-unchecked-tasks-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'add-navigation', 'phase-add-navigation', {
    tasks: '# Tasks\n\n- [x] Characterize behavior.\n- [ ] Verify completion.\n',
  });

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'add-navigation',
    '--phase', 'phase-add-navigation',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR openspec\/changes\/add-navigation\/tasks\.md has 1 unchecked task/);
});

test('handoff complete check rejects output-affecting generator changes without visual diff evidence', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-visual-diff-missing-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'improve-generator', 'phase-improve-generator', {
    tasks: '# Tasks\n\n- [x] Modify `packages/project-generator/**` rendering.\n- [x] Visual Diff Hard Gate required.\n',
  });
  writeFileSync(join(target, 'openspec/changes/improve-generator/proposal.md'), '# Proposal\n\n## Problem\n\nModify `packages/project-generator/**` rendering.\n\n## Visual Diff Hard Gate\n\n- Required: yes\n');

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'improve-generator',
    '--phase', 'phase-improve-generator',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-improve-generator\/VERIFICATION\.md must include ## Visual Diff Hard Gate/);
});

test('handoff complete check rejects output-affecting generator changes even when gate is marked not applicable', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-visual-diff-bypass-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'improve-generator', 'phase-improve-generator', {
    tasks: '# Tasks\n\n- [x] Modify `packages/project-generator/**` rendering.\n- [x] Visual Diff Hard Gate marked not-applicable.\n',
  });
  writeFileSync(join(target, 'openspec/changes/improve-generator/proposal.md'), '# Proposal\n\n## Problem\n\nModify `packages/project-generator/**` rendering.\n\n## Visual Diff Hard Gate\n\n- Required: no\n- Reason: claimed not applicable.\n');

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'improve-generator',
    '--phase', 'phase-improve-generator',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-improve-generator\/VERIFICATION\.md must include ## Visual Diff Hard Gate/);
});

test('handoff complete check accepts governance-only generator capability references marked not applicable', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-governance-generator-reference-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'governance-protocol', 'phase-governance-protocol', {
    tasks: '# Tasks\n\n- [x] Document generator capability governance protocol.\n- [x] Verify non-output scope.\n',
  });
  writeFileSync(join(target, 'openspec/changes/governance-protocol/proposal.md'), '# Proposal\n\n## Problem\n\nDocument how agents should analyze generator capability governance issues without changing generated page output.\n\n## Visual Diff Hard Gate\n\n- Required: no\n- Reason: workflow governance only; no packages/project-generator implementation files change.\n');

  const output = run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'governance-protocol',
    '--phase', 'phase-governance-protocol',
    '--check',
  ]);

  assert.match(output, /OK visual diff hard gate not required/);
  assert.match(output, /OK handoff complete check/);
});

test('handoff complete check detects output-affecting generator files from the GSD plan', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-visual-diff-plan-files-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'improve-generator', 'phase-improve-generator', {
    tasks: '# Tasks\n\n- [x] Implement internal change.\n- [x] Verify completion.\n',
  });
  const planPath = join(target, '.planning/phases/phase-improve-generator/PLAN.md');
  const plan = readFileSync(planPath, 'utf8').replace('files_modified: []', 'files_modified:\n  - packages/project-generator/src/index.ts');
  writeFileSync(planPath, plan);

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'improve-generator',
    '--phase', 'phase-improve-generator',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-improve-generator\/VERIFICATION\.md must include ## Visual Diff Hard Gate/);
});

test('handoff complete check rejects failed visual diff results', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-visual-diff-failed-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'improve-generator', 'phase-improve-generator', {
    tasks: '# Tasks\n\n- [x] Modify `packages/project-generator/**` rendering.\n- [x] Visual Diff Hard Gate recorded.\n',
    verification: '# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n| npm test | passed | 2 tests passed |\n\n## Visual Diff Hard Gate\n\n- Required: yes\n- Reason: output-affecting generator change.\n- Generation evidence: artifacts/generated-project\n- Browser render evidence: passed render smoke\n- Target screenshot: artifacts/target.png\n- Generated screenshot: artifacts/generated.png\n- Visual diff or mismatch report: artifacts/diff.json\n- Threshold: 0.01\n- Viewport: 1440x900\n- Command: npm run workflow:experiment-01:reuse-source\n- Timestamp: 2026-09-03T00:00:00.000Z\n- Result: failed\n- Blocking status: pass\n',
  });
  writeFileSync(join(target, 'openspec/changes/improve-generator/proposal.md'), '# Proposal\n\n## Problem\n\nModify `packages/project-generator/**` rendering.\n\n## Visual Diff Hard Gate\n\n- Required: yes\n');

  const result = runFailure([
    'handoff', 'complete',
    '--target', target,
    '--change', 'improve-generator',
    '--phase', 'phase-improve-generator',
    '--check',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-improve-generator has blocked, pending, skipped, unavailable, deferred, or follow-up visual diff evidence/);
});

test('handoff archive check rejects changes that have not passed completion gates', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-archive-visual-diff-bypass-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'improve-generator', 'phase-improve-generator', {
    tasks: '# Tasks\n\n- [x] Modify `packages/project-generator/**` rendering.\n- [x] Visual Diff Hard Gate required.\n',
  });
  writeFileSync(join(target, 'openspec/changes/improve-generator/proposal.md'), '# Proposal\n\n## Problem\n\nModify `packages/project-generator/**` rendering.\n\n## Visual Diff Hard Gate\n\n- Required: yes\n');

  const result = runFailure([
    'handoff', 'archive',
    '--target', target,
    '--change', 'improve-generator',
    '--phase', 'phase-improve-generator',
    '--archive', 'archive/2026-09-03-improve-generator',
    '--write',
  ]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERROR \.planning\/phases\/phase-improve-generator\/VERIFICATION\.md must include ## Visual Diff Hard Gate/);
});

test('handoff complete check accepts output-affecting generator changes with visual diff evidence', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-handoff-complete-visual-diff-present-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeCompletedChangeAndPhase(target, 'improve-generator', 'phase-improve-generator', {
    tasks: '# Tasks\n\n- [x] Modify `packages/project-generator/**` rendering.\n- [x] Visual Diff Hard Gate passed.\n',
    verification: '# Verification\n\n## Commands\n\n| Command | Status | Evidence |\n| --- | --- | --- |\n| npm test | passed | 2 tests passed |\n\n## Visual Diff Hard Gate\n\n- Required: yes\n- Reason: output-affecting generator change.\n- Generation evidence: artifacts/generated-project\n- Browser render evidence: browser-render-ok\n- Target screenshot: artifacts/target.png\n- Generated screenshot: artifacts/generated.png\n- Visual diff or mismatch report: artifacts/diff.json\n- Threshold: 0.01\n- Viewport: 1440x900\n- Command: npm run workflow:experiment-01:reuse-source\n- Timestamp: 2026-09-03T00:00:00.000Z\n- Result: passed\n- Blocking status: pass\n',
  });
  writeFileSync(join(target, '.planning/phases/phase-improve-generator/SUMMARY.md'), '# Summary\n\n## Completed\n\n- Visual diff passed.\n\n## Follow-Up\n\n- None.\n');
  writeFileSync(join(target, 'openspec/changes/improve-generator/proposal.md'), '# Proposal\n\n## Problem\n\nModify `packages/project-generator/**` rendering.\n\n## Visual Diff Hard Gate\n\n- Required: yes\n');

  const output = run([
    'handoff', 'complete',
    '--target', target,
    '--change', 'improve-generator',
    '--phase', 'phase-improve-generator',
    '--check',
  ]);

  assert.match(output, /OK visual diff hard gate satisfied/);
  assert.match(output, /OK handoff complete check/);
});

test('doctor accepts legacy workflow sources without capabilities', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-legacy-capabilities-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  rmSync(join(target, 'agent-workflow/capabilities.json'));

  const output = run(['doctor', '--target', target]);

  assert.match(output, /OK agent-workflow\/capabilities\.json not present; legacy artifact set/);
});

test('doctor rejects invalid capabilities source shape', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-invalid-capabilities-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeFileSync(join(target, 'agent-workflow/capabilities.json'), JSON.stringify({ capabilities: [{ id: '' }] }, null, 2));

  const result = runFailure(['doctor', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /capabilities\.capabilities\.0\.id must be a non-empty string/);
});

test('capabilities provision lists and runs configured provider commands', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-capabilities-provision-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  const installCommand = `${process.execPath} -e "require('node:fs').mkdirSync('.agents/skills/openspec-demo',{recursive:true});require('node:fs').writeFileSync('.agents/skills/openspec-demo/SKILL.md','ok')"`;
  writeFileSync(join(target, 'agent-workflow/capabilities.json'), JSON.stringify({
    version: 1,
    capabilities: [
      {
        id: 'fake-openspec-skills',
        purpose: 'Test capability provisioning.',
        provider: 'fake-provider',
        runtimes: ['codex'],
        installCommand,
        skillPaths: ['.agents/skills/openspec-*/SKILL.md'],
      },
    ],
  }, null, 2));

  const listOutput = run(['capabilities', 'provision', '--target', target, '--runtime', 'codex', '--list']);
  const runOutput = run(['capabilities', 'provision', '--target', target, '--runtime', 'codex']);

  assert.match(listOutput, /fake-openspec-skills:/);
  assert.match(runOutput, /OK \.agents\/skills\/openspec-\*\/SKILL\.md/);
  assert.ok(existsSync(join(target, '.agents/skills/openspec-demo/SKILL.md')));
});

test('doctor rejects invalid verification source shape', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-invalid-verification-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  writeFileSync(join(target, 'agent-workflow/verification.json'), JSON.stringify({ commands: [{ id: '' }] }, null, 2));

  const result = runFailure(['doctor', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /verification.commands.0.id must be a non-empty string/);
  assert.match(result.stderr, /verification.commands.0.command must be a non-empty string/);
});

test('doctor rejects invalid project source shape', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-invalid-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  const registryPath = join(target, 'agent-workflow/agents.json');
  const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
  delete registry.projects.web.writeScope;
  writeFileSync(registryPath, JSON.stringify(registry, null, 2));

  const result = runFailure(['doctor', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /projects.web.writeScope must be a non-empty array/);
});

test('doctor detects generated Claude agent name drift when runtime files exist', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-doctor-frontmatter-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);
  run(['generate', '--target', target, '--runtime', 'claude']);
  const agentPath = join(target, '.claude/agents/demo-web-agent.md');
  const content = readFileSync(agentPath, 'utf8').replace('name: demo-web-agent', 'name: drifted-agent');
  writeFileSync(agentPath, content);

  const result = runFailure(['doctor', '--target', target]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /projects.web.runtimeAgentFile name must be demo-web-agent/);
});

test('verify can list its verification suite', () => {
  const output = run(['verify', '--list']);

  assert.match(output, /agent-fabric doctor --target/);
  assert.match(output, /runtime drift check/);
});

test('verify can list and run configured verification suite commands', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-suite-'));
  const configPath = writeConfigWithVerification(target);
  run(['init', '--config', configPath, '--target', target]);

  const listOutput = run(['verify', '--target', target, '--list']);
  const runOutput = run(['verify', '--target', target, '--suite']);

  assert.match(readFileSync(join(target, 'agent-workflow/verification.json'), 'utf8'), /custom-node-check/);
  assert.match(listOutput, /custom-node-check/);
  assert.match(listOutput, /custom verification ok/);
  assert.match(runOutput, /==> custom-node-check/);
  assert.match(runOutput, /custom verification ok/);
});

test('help documents commands', () => {
  const output = run(['--help']);

  assert.match(output, /agent-fabric init/);
  assert.match(output, /agent-fabric init-config/);
  assert.match(output, /agent-fabric inspect/);
  assert.match(output, /agent-fabric schema/);
  assert.match(output, /agent-fabric generate/);
  assert.match(output, /agent-fabric doctor/);
  assert.match(output, /agent-fabric verify/);
  assert.match(output, /agent-fabric handoff start/);
  assert.match(output, /agent-fabric handoff complete/);
});

test('package bin wrapper runs the CLI', () => {
  const output = execFileSync(process.execPath, [bin, '--help'], {
    cwd: root,
    encoding: 'utf8',
  });

  assert.match(output, /Agent Fabric/);
  assert.match(output, /agent-fabric inspect/);
});

test('package bin wrapper runs when installed under node_modules', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-node-modules-'));
  const packageDir = join(target, 'node_modules/agent-fabric');
  mkdirSync(packageDir, { recursive: true });
  cpSync(join(root, 'bin'), join(packageDir, 'bin'), { recursive: true });
  cpSync(join(root, 'src'), join(packageDir, 'src'), { recursive: true });
  writeFileSync(join(packageDir, 'package.json'), JSON.stringify({ type: 'module' }));

  const output = execFileSync(process.execPath, [join(packageDir, 'bin/agent-fabric.js'), '--help'], {
    cwd: target,
    encoding: 'utf8',
  });

  assert.match(output, /Agent Fabric/);
  assert.match(output, /agent-fabric inspect/);
});
