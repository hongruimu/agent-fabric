export interface AgentFabricConfig {
  project: {
    name: string;
    description?: string;
    docsDir?: string;
  };
  projects: ProjectConfig[];
}

export interface ProjectConfig {
  id: string;
  displayName: string;
  agentName: string;
  root: string;
  purpose: string;
  stack: string;
  writeScope: string[];
  protectedScope: string[];
  readBefore: string[];
  verifyCommands: string[];
  constraints: string[];
  completionReport: string[];
}

export interface Registry {
  version: number;
  metadata: {
    name: string;
    description: string;
    status: string;
  };
  defaults: {
    deviationPolicy: string;
    contextFile: string;
    tddPolicy: string;
    responseContract: string;
  };
  projects: Record<string, ProjectConfig & { runtimeAgentFile: string }>;
}

export type Runtime = 'claude' | 'codex' | 'gemini' | 'all';

export type ParsedArgs = {
  command?: string;
  config?: string;
  output?: string;
  preset?: string;
  target?: string;
  runtime?: Runtime;
  agent?: string;
  list?: boolean;
  stdout?: boolean;
  help?: boolean;
};

export type DoctorReport = {
  errors: string[];
  ok: string[];
};

export type GeneratedFile = [path: string, content: string];
