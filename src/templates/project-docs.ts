import type { ProjectConfig } from '../types.ts';

export function renderRequiredReadPlaceholder(project: ProjectConfig, path: string): string {
  return `# ${project.displayName} Architecture

Project ID: \`${project.id}\`

Purpose: ${project.purpose}

Stack: \`${project.stack}\`

## Role In The Workspace

Document the stable architecture facts an implementation agent must read before changing \`${project.root}\`.

## Boundaries

- Write scope: ${project.writeScope.map((scope) => `\`${scope}\``).join(', ')}
- Protected scope: ${project.protectedScope.map((scope) => `\`${scope}\``).join(', ') || 'none'}

## Change Notes

- Required read path: \`${path}\`
- Keep this document current when architecture, dependencies, APIs, or runtime constraints change.
`;
}

export function renderProjectRootReadme(project: ProjectConfig): string {
  const verification = project.verifyCommands.length === 0
    ? '- Verification commands are not configured yet; bind an existing project or materialize a starter first.'
    : project.verifyCommands.map((command) => `- \`${command}\``).join('\n');

  return `# ${project.displayName}

Project ID: \`${project.id}\`

Project Root: \`${project.root}\`

Purpose: ${project.purpose}

Stack: \`${project.stack}\`

## Agent Boundary

- Agent: \`${project.agentName}\`
- Write scope: ${project.writeScope.map((scope) => `\`${scope}\``).join(', ')}
- Protected scope: ${project.protectedScope.map((scope) => `\`${scope}\``).join(', ') || 'none'}

## Required Reads

${project.readBefore.map((path) => `- \`${path}\``).join('\n')}

## Verification

${verification}
`;
}
