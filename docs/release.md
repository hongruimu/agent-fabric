# Release Checklist

Use this checklist before publishing Agent Fabric to npm or creating a GitHub release.

## 1. Pre-Release State

Confirm the repository is on the intended branch and has no unexpected changes:

```bash
git status --short
git log --oneline -5
```

Review user-facing changes:

```bash
git diff -- README.md CHANGELOG.md docs package.json
```

## 2. Version And Changelog

Before publishing a stable release:

1. Move relevant entries from `## [Unreleased]` to a versioned heading.
2. Confirm `package.json` has the intended version.
3. Confirm `README.md` examples match the current CLI.
4. Confirm `docs/migration.md` still matches supported importers.

For a preview release, keep the changelog in `Unreleased` until the release version is finalized.

## 3. Automated Checks

Run the release check script:

```bash
npm run release:check
```

This runs:

- `npm run verify`
- `npm run pack:dry-run`

If local npm cache permissions are broken, use a temporary cache without changing global npm state:

```bash
npm_config_cache=/private/tmp/agent-fabric-npm-cache npm run release:check
```

## 4. Package Contents

Review `npm pack --dry-run` output and confirm the tarball includes only expected files:

- `bin/agent-fabric.js`
- `src/`
- `schemas/`
- `docs/`
- `examples/`
- `README.md`
- `CHANGELOG.md`
- `LICENSE`
- `package.json`

The package should not include test files, local demo workspaces, GitHub workflow metadata, or generated tarballs.

## 5. Local Tarball Install Test

Create a tarball:

```bash
npm pack
```

Install it into a temporary project:

```bash
mkdir -p /private/tmp/agent-fabric-install-test
cd /private/tmp/agent-fabric-install-test
npm init -y
npm install /Users/ligen120/code/acgn/agent-fabric/hongruimu-agent-fabric-0.1.0.tgz
npx --no-install agent-fabric --help
npx --no-install agentfabric --help
```

Run a minimal workflow from the installed package:

```bash
npx --no-install agent-fabric init-config --preset web-api --output agent-fabric.config.json
npx --no-install agent-fabric doctor --config agent-fabric.config.json
npx --no-install agent-fabric init --config agent-fabric.config.json --target .
npx --no-install agent-fabric generate --target . --runtime all
npx --no-install agent-fabric verify --target .
```

Clean up local generated artifacts before committing:

```bash
cd /Users/ligen120/code/acgn/agent-fabric
rm -f agent-fabric-*.tgz
```

## 6. Git Tag And GitHub Release

After the release commit is merged:

```bash
git tag v0.1.0
git push origin main --tags
```

Create a GitHub release from the tag and include highlights from `CHANGELOG.md`.

## 7. npm Publish

Dry-run publish metadata first:

```bash
npm publish --dry-run --access public
```

Publish when ready:

```bash
npm publish --access public
```

For scoped packages, add `--access public` or configure `publishConfig.access` in `package.json`.

## 8. Post-Release Smoke Test

After npm publish completes, verify public install behavior from a clean directory:

```bash
mkdir -p /private/tmp/agent-fabric-npm-smoke
cd /private/tmp/agent-fabric-npm-smoke
npm init -y
npm install @hongruimu/agent-fabric
npx --no-install agent-fabric --help
```

Then update any project templates or docs that reference the released version.
