import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const cli = join(root, 'src/cli.ts');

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

function writeConfig(dir: string): string {
  const configPath = join(dir, 'agent-fabric.config.json');
  writeFileSync(configPath, JSON.stringify({
    project: {
      name: 'demo-app',
      description: 'Demo multi-project workspace',
      docsDir: 'docs',
    },
    projects: [
      {
        id: 'web',
        displayName: 'Demo Web',
        agentName: 'demo-web-agent',
        root: 'apps/web',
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

test('init generates portable workflow files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-init-'));
  const configPath = writeConfig(target);

  const output = run(['init', '--config', configPath, '--target', target]);

  assert.match(output, /WROTE agent-workflow\/agents.json/);
  assert.ok(existsSync(join(target, 'agent-workflow/agents.json')));
  assert.ok(existsSync(join(target, 'agent-workflow/policies.json')));
  assert.ok(existsSync(join(target, 'openspec/project.md')));
  assert.ok(existsSync(join(target, '.planning/STATE.md')));
  assert.ok(existsSync(join(target, 'tools/agent-workflow-verify.sh')));
  assert.match(readFileSync(join(target, 'agent-workflow/agents.json'), 'utf8'), /demo-web-agent/);
});

test('init creates generic OpenSpec, GSD, and Superpowers templates', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-templates-'));
  const configPath = writeConfig(target);

  run(['init', '--config', configPath, '--target', target]);

  const expectedFiles = [
    'agent-workflow/templates/implementation-log.md',
    'agent-workflow/templates/phase-handoff.md',
    'openspec/changes/_template/proposal.md',
    'openspec/changes/_template/design.md',
    'openspec/changes/_template/tasks.md',
    'openspec/specs/_template/spec.md',
    '.planning/README.md',
    '.planning/phases/_template/CONTEXT.md',
    '.planning/phases/_template/PLAN.md',
    '.planning/phases/_template/SUMMARY.md',
    '.planning/phases/_template/UAT.md',
    '.planning/phases/_template/VERIFICATION.md',
  ];

  for (const expectedFile of expectedFiles) {
    assert.ok(existsSync(join(target, expectedFile)), `${expectedFile} should exist`);
  }

  const policies = readFileSync(join(target, 'agent-workflow/policies.json'), 'utf8');
  const wrappers = readFileSync(join(target, 'agent-workflow/phase-wrappers.json'), 'utf8');
  const proposal = readFileSync(join(target, 'openspec/changes/_template/proposal.md'), 'utf8');
  const plan = readFileSync(join(target, '.planning/phases/_template/PLAN.md'), 'utf8');

  assert.match(policies, /superpowers/);
  assert.match(wrappers, /openspec.proposal/);
  assert.match(proposal, /Problem/);
  assert.match(plan, /Verification Strategy/);
  assert.doesNotMatch(`${policies}\n${wrappers}\n${proposal}\n${plan}`, /ACGN|acgn/);
});

test('generate creates Claude, Codex, and Gemini runtime files', () => {
  const target = mkdtempSync(join(tmpdir(), 'agent-fabric-generate-'));
  const configPath = writeConfig(target);
  run(['init', '--config', configPath, '--target', target]);

  const output = run(['generate', '--target', target, '--runtime', 'all']);

  assert.match(output, /WROTE \.claude\/agents\/demo-web-agent.md/);
  assert.match(output, /WROTE AGENTS.md/);
  assert.match(output, /WROTE GEMINI.md/);
  assert.match(readFileSync(join(target, 'AGENTS.md'), 'utf8'), /demo-api-agent/);
  assert.match(readFileSync(join(target, 'GEMINI.md'), 'utf8'), /agent-workflow\/policies.json/);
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

test('help documents commands', () => {
  const output = run(['--help']);

  assert.match(output, /agent-fabric init/);
  assert.match(output, /agent-fabric generate/);
  assert.match(output, /agent-fabric verify/);
});
