import { chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildRegistry, buildVerificationSuite, buildWorkflowCapabilities, readConfig } from '../core/config.ts';
import { fail } from '../core/errors.ts';
import { writeJson, writeText } from '../core/files.ts';
import { buildPhaseWrappers, buildPolicies } from '../core/policies.ts';
import type { ParsedArgs } from '../types.ts';
import {
  renderAgentWorkflowReadme,
  renderImplementationLogTemplate,
  renderOpenSpecConfig,
  renderOpenSpecDesignTemplate,
  renderOpenSpecProject,
  renderOpenSpecProposalTemplate,
  renderOpenSpecSchema,
  renderOpenSpecSpecTemplate,
  renderOpenSpecTasksTemplate,
  renderPhaseHandoffTemplate,
  renderPlanningContextTemplate,
  renderPlanningOpenSpecHandoffTemplate,
  renderPlanningPlanTemplate,
  renderPlanningProject,
  renderPlanningReadme,
  renderPlanningRoadmap,
  renderPlanningState,
  renderPlanningSummaryTemplate,
  renderPlanningUatTemplate,
  renderPlanningVerificationTemplate,
  renderProjectRootReadme,
  renderRequiredReadPlaceholder,
  renderVerifyScript,
} from '../templates/index.ts';

export function initProject(args: ParsedArgs): void {
  const configPath = args.config ? resolve(args.config) : fail('--config is required for init');
  const target = resolve(args.target ?? '.');
  const config = readConfig(configPath);
  const registry = buildRegistry(config);

  writeJson(target, 'agent-workflow/agents.json', registry);
  writeJson(target, 'agent-workflow/capabilities.json', buildWorkflowCapabilities(config));
  writeJson(target, 'agent-workflow/policies.json', buildPolicies(config));
  writeJson(target, 'agent-workflow/phase-wrappers.json', buildPhaseWrappers(config));
  writeJson(target, 'agent-workflow/verification.json', buildVerificationSuite(config));
  writeText(target, '.nvmrc', '24\n');
  writeText(target, 'agent-workflow/README.md', renderAgentWorkflowReadme(config));
  writeText(target, 'agent-workflow/templates/implementation-log.md', renderImplementationLogTemplate());
  writeText(target, 'agent-workflow/templates/phase-handoff.md', renderPhaseHandoffTemplate());
  writeText(target, 'openspec/config.yaml', renderOpenSpecConfig(config));
  writeText(target, 'openspec/project.md', renderOpenSpecProject(config));
  writeText(target, 'openspec/schemas/agent-fabric-governed/schema.yaml', renderOpenSpecSchema());
  writeText(target, 'openspec/schemas/agent-fabric-governed/templates/proposal.md', renderOpenSpecProposalTemplate());
  writeText(target, 'openspec/schemas/agent-fabric-governed/templates/design.md', renderOpenSpecDesignTemplate());
  writeText(target, 'openspec/schemas/agent-fabric-governed/templates/tasks.md', renderOpenSpecTasksTemplate());
  writeText(target, 'openspec/schemas/agent-fabric-governed/templates/spec.md', renderOpenSpecSpecTemplate());
  writeText(target, 'openspec/changes/_template/proposal.md', renderOpenSpecProposalTemplate());
  writeText(target, 'openspec/changes/_template/design.md', renderOpenSpecDesignTemplate());
  writeText(target, 'openspec/changes/_template/tasks.md', renderOpenSpecTasksTemplate());
  writeText(target, 'openspec/specs/_template/spec.md', renderOpenSpecSpecTemplate());
  writeText(target, '.planning/README.md', renderPlanningReadme());
  writeText(target, '.planning/PROJECT.md', renderPlanningProject(config));
  writeText(target, '.planning/STATE.md', renderPlanningState(config));
  writeText(target, '.planning/ROADMAP.md', renderPlanningRoadmap());
  writeText(target, '.planning/phases/_template/CONTEXT.md', renderPlanningContextTemplate());
  writeText(target, '.planning/phases/_template/OPEN_SPEC_HANDOFF.md', renderPlanningOpenSpecHandoffTemplate());
  writeText(target, '.planning/phases/_template/PLAN.md', renderPlanningPlanTemplate());
  writeText(target, '.planning/phases/_template/SUMMARY.md', renderPlanningSummaryTemplate());
  writeText(target, '.planning/phases/_template/UAT.md', renderPlanningUatTemplate());
  writeText(target, '.planning/phases/_template/VERIFICATION.md', renderPlanningVerificationTemplate());
  for (const project of config.projects) {
    writeText(target, `${project.root}/README.md`, renderProjectRootReadme(project));
    for (const requiredRead of project.readBefore) {
      if (requiredRead.endsWith('.md')) {
        writeText(target, requiredRead, renderRequiredReadPlaceholder(project, requiredRead));
      }
    }
  }
  writeText(target, 'tools/agent-workflow-verify.sh', renderVerifyScript());
  chmodSync(join(target, 'tools/agent-workflow-verify.sh'), 0o755);
}
