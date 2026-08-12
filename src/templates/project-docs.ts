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

