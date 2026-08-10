import { agentFabricConfigSchema } from '../core/schema.ts';

export function printSchema(): void {
  console.log(JSON.stringify(agentFabricConfigSchema, null, 2));
}
