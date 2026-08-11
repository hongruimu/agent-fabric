import type { AgentFabricConfig } from '../types.ts';

export function collectInspectGaps(config: AgentFabricConfig): string[] {
  const gaps: string[] = [];
  if (!config.policies) gaps.push('policies not recovered; review quality gates and risk levels.');
  if (!config.phaseWrappers) gaps.push('phaseWrappers not recovered; review lifecycle routing.');

  const commands = config.verification?.commands ?? [];
  if (commands.length === 0) {
    gaps.push('verification.commands is empty; add reproducible local or CI checks.');
  } else if (commands.length === 1 && commands[0].id === 'runtime-drift') {
    gaps.push('verification.commands only contains default runtime-drift; review project verification suite.');
  }

  for (const project of config.projects) {
    collectProjectGaps(project, gaps);
  }

  return gaps;
}

export function formatInspectGapReport(gaps: string[]): string {
  if (gaps.length === 0) return 'Inspect Gap Report\nOK no review gaps detected.\n';
  return `Inspect Gap Report\n${gaps.map((gap) => `WARN ${gap}`).join('\n')}\n`;
}

function collectProjectGaps(project: AgentFabricConfig['projects'][number], gaps: string[]): void {
  if (project.stack === 'unknown') gaps.push(`project ${project.id} stack is unknown; review technology stack.`);
  collectReviewRequired(project.id, 'writeScope', project.writeScope, gaps);
  collectReviewRequired(project.id, 'protectedScope', project.protectedScope, gaps);
  collectReviewRequired(project.id, 'readBefore', project.readBefore, gaps);
  collectReviewRequired(project.id, 'verifyCommands', project.verifyCommands, gaps);
}

function collectReviewRequired(projectId: string, field: string, values: string[], gaps: string[]): void {
  if (values.includes('<review-required>')) gaps.push(`project ${projectId} ${field} contains <review-required>; replace with concrete values.`);
}
