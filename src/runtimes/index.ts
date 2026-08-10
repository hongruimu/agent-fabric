import { writeText } from '../core/files.ts';
import type { GeneratedFile, Registry, Runtime } from '../types.ts';
import { renderClaudeFiles } from './claude.ts';
import { renderCodexFiles } from './codex.ts';
import { renderGeminiFiles } from './gemini.ts';

export function expandRuntime(runtime: Runtime): Exclude<Runtime, 'all'>[] {
  if (runtime === 'all') return ['claude', 'codex', 'gemini'];
  return [runtime];
}

export function writeRuntime(target: string, registry: Registry, runtime: Exclude<Runtime, 'all'>, agent?: string): void {
  for (const [path, content] of renderRuntimeFiles(registry, runtime, agent)) {
    writeText(target, path, content);
  }
}

export function renderSelectedRuntimeFiles(registry: Registry, runtime: Runtime, agent?: string): GeneratedFile[] {
  return expandRuntime(runtime).flatMap((selectedRuntime) => renderRuntimeFiles(registry, selectedRuntime, agent));
}

export function renderRuntimeFiles(registry: Registry, runtime: Exclude<Runtime, 'all'>, agent?: string): GeneratedFile[] {
  switch (runtime) {
    case 'claude':
      return renderClaudeFiles(registry, agent);
    case 'codex':
      return renderCodexFiles(registry);
    case 'gemini':
      return renderGeminiFiles(registry);
  }
}
