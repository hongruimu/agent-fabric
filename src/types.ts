export interface AgentFabricConfig {
  $schema?: string;
  project: {
    name: string;
    description?: string;
    docsDir?: string;
  };
  workflow?: WorkflowConfig;
  projects: ProjectConfig[];
  verification?: VerificationSuiteConfig;
}

export interface WorkflowConfig {
  scope?: string;
  sourceOfTruth?: WorkflowSource[];
  runtimeRules?: string[];
}

export interface WorkflowSource {
  label: string;
  path?: string;
  description?: string;
}

export interface VerificationSuiteConfig {
  commands: VerificationCommand[];
}

export interface VerificationCommand {
  id: string;
  command: string;
  description?: string;
}

export interface ProjectConfig {
  id: string;
  displayName: string;
  agentName: string;
  root: string;
  actualPath?: string;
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
  workflow: {
    scope: string;
    sourceOfTruth: WorkflowSource[];
    runtimeRules: string[];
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
  check?: boolean;
  list?: boolean;
  suite?: boolean;
  stdout?: boolean;
  help?: boolean;
};

export type DoctorReport = {
  errors: string[];
  ok: string[];
};

export type GeneratedFile = [path: string, content: string];
