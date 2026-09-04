import type { WorkflowSource, WorkflowTrigger } from '../types.ts';

export function bulletList(values: string[], code = false): string {
  return values.map((value) => code ? `- \`${value}\`` : `- ${value}`).join('\n');
}

export function indentedBullets(values: string[], code = false): string {
  return bulletList(values, code).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
}

export function verificationBullets(values: string[]): string {
  if (values.length === 0) {
    return '- Verification commands are not configured yet; bind an existing project or materialize a starter first.';
  }
  return bulletList(values, true);
}

export function indentedVerificationBullets(values: string[]): string {
  return verificationBullets(values).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
}

export function sourceList(sources: WorkflowSource[]): string {
  return sources.map((source) => {
    const separator = source.path || source.description ? ':' : '';
    const location = source.path ? ` \`${source.path}\`` : '';
    const description = source.description ? ` — ${source.description}` : '';
    return `- ${source.label}${separator}${location}${description}`;
  }).join('\n');
}

export function indentedSourceList(sources: WorkflowSource[]): string {
  return sourceList(sources).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
}

export function renderWorkflowTriggers(triggers: WorkflowTrigger[] = []): string {
  if (triggers.length === 0) return '';
  return triggers.map((trigger) => `## ${trigger.title}\n\n${trigger.when}\n\n${numberedList(trigger.steps)}\n\n`).join('');
}

function numberedList(values: string[]): string {
  return values.map((value, index) => `${index + 1}. ${value}`).join('\n');
}
