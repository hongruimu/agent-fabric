export interface AgentFabricConfig {
  $schema?: string;
  project: {
    name: string;
    description?: string;
    docsDir?: string;
    materialization?: 'workflow-only' | 'adopt-existing' | 'starter-backed';
  };
  workflow?: WorkflowConfig;
  capabilities?: WorkflowCapabilitiesConfig;
  policies?: PoliciesConfig;
  phaseWrappers?: PhaseWrappersConfig;
  projects: ProjectConfig[];
  verification?: VerificationSuiteConfig;
}

export interface WorkflowConfig {
  scope?: string;
  sourceOfTruth?: WorkflowSource[];
  runtimeRules?: string[];
  triggers?: WorkflowTrigger[];
}

export interface WorkflowTrigger {
  title: string;
  when: string;
  steps: string[];
}

export interface WorkflowSource {
  label: string;
  path?: string;
  description?: string;
}

export interface WorkflowCapabilitiesConfig {
  version?: number;
  capabilities: WorkflowCapabilityConfig[];
}

export interface WorkflowCapabilityConfig {
  id: string;
  purpose: string;
  provider: string;
  version?: string;
  sourceRef?: string;
  sourceUrl?: string;
  runtimes?: Runtime[];
  installCommand?: string;
  updateCommand?: string;
  skillPaths?: string[];
  requiredFor?: string[];
  notes?: string[];
}

export interface PoliciesConfig {
  principles?: string[];
  tooling?: Record<string, unknown>;
  riskLevels?: Record<string, RiskLevelConfig | string[]>;
  qualityGates?: Record<string, QualityGateConfig>;
  fastPath?: FastPathConfig;
  runtimeAdaptation?: Record<string, RuntimeAdaptationConfig>;
}

export interface RiskLevelConfig {
  description?: string;
  requiredGates: string[];
}

export interface QualityGateConfig {
  purpose?: string;
  skill?: string;
  superpowersSkill?: string;
  appliesWhen?: string[];
  evidence?: string | string[];
  phaseHooks?: string[];
  blockingRules?: string[];
}

export interface FastPathConfig {
  allowedWhen?: string[];
  minimumGates?: string[];
  notAllowedWhen?: string[];
}

export interface RuntimeAdaptationConfig {
  source?: string;
  note?: string;
}

export interface PhaseWrappersConfig {
  sourceLayers?: Record<string, string>;
  wrappers: PhaseWrapperConfig[];
  migrationRules?: Record<string, string[]>;
}

export interface PhaseWrapperConfig {
  id: string;
  legacyName?: string;
  role?: string;
  goal?: string;
  primaryTools?: string[];
  requiredReads?: string[];
  inputs?: string[];
  outputs: string[];
  fallback?: string[];
  requiredGates?: string[];
  blockingRules?: string[];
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
    triggers: WorkflowTrigger[];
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

export type InspectImporter = 'auto' | 'fabric-json' | 'legacy-yaml' | 'codex-agents' | 'claude-agents' | 'gemini-agents';

export type ParsedArgs = {
  command?: string;
  subcommand?: string;
  config?: string;
  output?: string;
  preset?: string;
  target?: string;
  change?: string;
  phase?: string;
  archive?: string;
  from?: InspectImporter;
  runtime?: Runtime;
  agent?: string;
  check?: boolean;
  list?: boolean;
  report?: boolean;
  suite?: boolean;
  stdout?: boolean;
  write?: boolean;
  help?: boolean;
};

export type DoctorReport = {
  errors: string[];
  ok: string[];
};

export type GeneratedFile = [path: string, content: string];
