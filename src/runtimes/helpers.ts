import type { WorkflowSource } from '../types.ts';

export function bulletList(values: string[], code = false): string {
  return values.map((value) => code ? `- \`${value}\`` : `- ${value}`).join('\n');
}

export function indentedBullets(values: string[], code = false): string {
  return bulletList(values, code).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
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
