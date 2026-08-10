import { agentFabricConfigSchema } from './schema.ts';
import { fail } from './errors.ts';
import type { AgentFabricConfig } from '../types.ts';

export type PresetName = 'web-api' | 'monorepo' | 'multi-project';

export const presetNames: PresetName[] = ['web-api', 'monorepo', 'multi-project'];

export function buildPresetConfig(preset: string): AgentFabricConfig & { $schema: string } {
  switch (preset) {
    case 'web-api':
      return withSchema({
        project: {
          name: 'web-api-workspace',
          description: 'Web and API workspace managed by Agent Fabric.',
          docsDir: 'docs',
        },
        projects: [
          {
            id: 'web',
            displayName: 'Web App',
            agentName: 'web-agent',
            root: 'apps/web',
            purpose: 'Web frontend',
            stack: 'frontend-typescript',
            writeScope: ['apps/web/**'],
            protectedScope: ['apps/api/**'],
            readBefore: ['docs/architecture/web.md'],
            verifyCommands: ['npm run lint --workspace apps/web', 'npm run build --workspace apps/web'],
            constraints: ['Keep frontend changes inside apps/web unless a cross-project task is split.'],
            completionReport: ['Changed files', 'Verification evidence', 'User-visible behavior changes'],
          },
          {
            id: 'api',
            displayName: 'API Service',
            agentName: 'api-agent',
            root: 'apps/api',
            purpose: 'Backend API',
            stack: 'backend-typescript',
            writeScope: ['apps/api/**'],
            protectedScope: ['apps/web/**'],
            readBefore: ['docs/architecture/api.md'],
            verifyCommands: ['npm test --workspace apps/api'],
            constraints: ['Document API contract changes before implementation.'],
            completionReport: ['Changed files', 'API contract changes', 'Verification evidence'],
          },
        ],
      });
    case 'monorepo':
      return withSchema({
        project: {
          name: 'monorepo-workspace',
          description: 'Application and shared package workspace managed by Agent Fabric.',
          docsDir: 'docs',
        },
        projects: [
          {
            id: 'app',
            displayName: 'Application',
            agentName: 'app-agent',
            root: 'apps/app',
            purpose: 'Primary application',
            stack: 'application-typescript',
            writeScope: ['apps/app/**'],
            protectedScope: ['packages/core/**'],
            readBefore: ['docs/architecture/app.md'],
            verifyCommands: ['npm run lint --workspace apps/app', 'npm test --workspace apps/app'],
            constraints: ['Do not change shared package APIs without updating package contracts.'],
            completionReport: ['Changed files', 'Verification evidence', 'Shared package impact'],
          },
          {
            id: 'core',
            displayName: 'Core Package',
            agentName: 'core-agent',
            root: 'packages/core',
            purpose: 'Shared library package',
            stack: 'library-typescript',
            writeScope: ['packages/core/**'],
            protectedScope: ['apps/app/**'],
            readBefore: ['docs/architecture/core.md'],
            verifyCommands: ['npm test --workspace packages/core'],
            constraints: ['Preserve backwards-compatible public exports unless a spec changes them.'],
            completionReport: ['Changed files', 'Public API changes', 'Verification evidence'],
          },
        ],
      });
    case 'multi-project':
      return withSchema({
        project: {
          name: 'multi-project-workspace',
          description: 'Web, API, and admin workspace managed by Agent Fabric.',
          docsDir: 'docs',
        },
        projects: [
          {
            id: 'web',
            displayName: 'Web App',
            agentName: 'web-agent',
            root: 'apps/web',
            purpose: 'Customer-facing web frontend',
            stack: 'frontend-typescript',
            writeScope: ['apps/web/**'],
            protectedScope: ['apps/api/**', 'apps/admin/**'],
            readBefore: ['docs/architecture/web.md'],
            verifyCommands: ['npm run lint --workspace apps/web', 'npm run build --workspace apps/web'],
            constraints: ['Keep web UI changes isolated unless a cross-project task is split.'],
            completionReport: ['Changed files', 'Verification evidence', 'User-facing changes'],
          },
          {
            id: 'api',
            displayName: 'API Service',
            agentName: 'api-agent',
            root: 'apps/api',
            purpose: 'Backend API service',
            stack: 'backend-typescript',
            writeScope: ['apps/api/**'],
            protectedScope: ['apps/web/**', 'apps/admin/**'],
            readBefore: ['docs/architecture/api.md'],
            verifyCommands: ['npm test --workspace apps/api'],
            constraints: ['API contract changes must be reflected in OpenSpec before implementation.'],
            completionReport: ['Changed files', 'API contract changes', 'Verification evidence'],
          },
          {
            id: 'admin',
            displayName: 'Admin App',
            agentName: 'admin-agent',
            root: 'apps/admin',
            purpose: 'Internal administration frontend',
            stack: 'admin-frontend-typescript',
            writeScope: ['apps/admin/**'],
            protectedScope: ['apps/web/**', 'apps/api/**'],
            readBefore: ['docs/architecture/admin.md'],
            verifyCommands: ['npm run lint --workspace apps/admin', 'npm run build --workspace apps/admin'],
            constraints: ['Coordinate required API changes through the controller workflow.'],
            completionReport: ['Changed files', 'Admin/API dependencies', 'Verification evidence'],
          },
        ],
      });
    default:
      fail(`Unknown preset: ${preset}. Supported presets: ${presetNames.join(', ')}`);
  }
}

function withSchema(config: AgentFabricConfig): AgentFabricConfig & { $schema: string } {
  return {
    $schema: agentFabricConfigSchema.$id,
    ...config,
  };
}
