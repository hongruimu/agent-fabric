import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fail } from '../core/errors.ts';
import { parseYaml } from '../core/yaml.ts';

export function currentCliCommand(): string {
  if (process.env.AGENT_FABRIC_CLI_COMMAND) return process.env.AGENT_FABRIC_CLI_COMMAND;
  const entry = process.argv[1];
  if (entry.endsWith('.ts')) return `node --no-warnings --experimental-strip-types ${entry}`;
  return 'agent-fabric';
}

export function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function stringValue(value: unknown, path: string): string {
  const result = optionalString(value);
  if (!result) fail(`${path} must be a non-empty string`);
  return result;
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
}

export function mapRecord<T>(value: Record<string, unknown>, mapper: (value: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapper(item)]));
}

export function removeEmpty<T>(value: T): T | undefined {
  if (Array.isArray(value)) {
    const items = value.map((item) => removeEmpty(item)).filter((item) => item !== undefined);
    return items.length > 0 ? items as T : undefined;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).flatMap(([key, item]) => {
      const cleaned = removeEmpty(item);
      return cleaned === undefined ? [] : [[key, cleaned]];
    });
    return entries.length > 0 ? Object.fromEntries(entries) as T : undefined;
  }
  return value === undefined ? undefined : value;
}

export function readRequiredJson<T>(target: string, path: string): T {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) fail(`${path} does not exist`);
  return JSON.parse(readFileSync(absolutePath, 'utf8')) as T;
}

export function readOptionalJson<T>(target: string, path: string): T | undefined {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) return undefined;
  return JSON.parse(readFileSync(absolutePath, 'utf8')) as T;
}

export function readRequiredYaml<T>(target: string, path: string): T {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) fail(`${path} does not exist`);
  return parseYaml(readFileSync(absolutePath, 'utf8')) as T;
}

export function readOptionalYaml<T>(target: string, path: string): T | undefined {
  const absolutePath = resolve(target, path);
  if (!existsSync(absolutePath)) return undefined;
  return parseYaml(readFileSync(absolutePath, 'utf8')) as T;
}
