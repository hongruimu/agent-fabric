import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function writeJson(target: string, path: string, value: unknown): void {
  writeText(target, path, `${JSON.stringify(value, null, 2)}\n`);
}

export function writeText(target: string, path: string, content: string): void {
  const absolutePath = join(target, path);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content);
  console.log(`WROTE ${path}`);
}
