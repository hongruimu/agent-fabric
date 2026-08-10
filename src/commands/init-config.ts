import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fail } from '../core/errors.ts';
import { buildPresetConfig, presetNames } from '../core/presets.ts';
import type { ParsedArgs } from '../types.ts';

export function initConfig(args: ParsedArgs): void {
  const preset = args.preset ?? fail(`--preset is required. Supported presets: ${presetNames.join(', ')}`);
  const config = buildPresetConfig(preset);
  const content = `${JSON.stringify(config, null, 2)}\n`;

  if (args.stdout) {
    process.stdout.write(content);
    return;
  }

  const output = args.output ?? 'agent-fabric.config.json';
  const outputPath = resolve(output);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, content);
  console.log(`WROTE ${output}`);
}
