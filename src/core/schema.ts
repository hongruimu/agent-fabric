export const agentFabricConfigSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://raw.githubusercontent.com/hongruimu/agent-fabric/main/schemas/agent-fabric.schema.json',
  title: 'Agent Fabric Config',
  description: 'Configuration file for bootstrapping portable Agent Fabric workflow files.',
  type: 'object',
  additionalProperties: false,
  required: ['project', 'projects'],
  properties: {
    $schema: {
      type: 'string',
      description: 'Optional JSON Schema reference for editor autocomplete.',
    },
    project: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          minLength: 1,
          description: 'Project or workspace name used in generated workflow metadata.',
        },
        description: {
          type: 'string',
          description: 'Optional project description shown in generated documentation.',
        },
        docsDir: {
          type: 'string',
          minLength: 1,
          default: 'docs',
          description: 'Project documentation directory used for default context references.',
        },
        materialization: {
          type: 'string',
          enum: ['workflow-only', 'adopt-existing', 'starter-backed'],
          description: 'How concrete implementation files are bound to this workflow.',
        },
      },
    },
    projects: {
      type: 'array',
      minItems: 1,
      description: 'First-class implementation projects controlled by Agent Fabric.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'id',
          'displayName',
          'agentName',
          'root',
          'purpose',
          'stack',
          'writeScope',
          'protectedScope',
          'readBefore',
          'verifyCommands',
          'constraints',
          'completionReport',
        ],
        properties: {
          id: { type: 'string', minLength: 1 },
          displayName: { type: 'string', minLength: 1 },
          agentName: { type: 'string', minLength: 1 },
          root: { type: 'string', minLength: 1 },
          actualPath: {
            type: 'string',
            minLength: 1,
            description: 'Optional concrete filesystem path when the implementation project is linked outside the controller workspace.',
          },
          purpose: { type: 'string', minLength: 1 },
          stack: { type: 'string', minLength: 1 },
          writeScope: stringArray('Paths this project agent may edit.'),
          protectedScope: stringArray('Paths this project agent must not edit directly.'),
          readBefore: stringArray('Required context files to read before implementation.'),
          verifyCommands: optionalStringArray('Commands used as completion evidence for this project. Empty means no real project verification command has been bound yet.'),
          constraints: stringArray('Project-specific implementation constraints.'),
          completionReport: stringArray('Items expected in completion summaries.'),
        },
      },
    },
    workflow: {
      type: 'object',
      additionalProperties: false,
      description: 'Optional workflow-level instructions rendered into runtime files.',
      properties: {
        scope: {
          type: 'string',
          minLength: 1,
          description: 'Human-readable scope for the controller workspace and linked projects.',
        },
        sourceOfTruth: {
          type: 'array',
          minItems: 1,
          description: 'Ordered source artifacts that agents should treat as authoritative.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['label'],
            properties: {
              label: { type: 'string', minLength: 1 },
              path: { type: 'string', minLength: 1 },
              description: { type: 'string', minLength: 1 },
            },
          },
        },
        runtimeRules: stringArray('Runtime-level operating rules shared by all generated agent instructions.'),
        triggers: {
          type: 'array',
          description: 'Optional workflow trigger sections rendered into runtime instructions.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['title', 'when', 'steps'],
            properties: {
              title: { type: 'string', minLength: 1 },
              when: { type: 'string', minLength: 1 },
              steps: stringArray('Ordered actions agents must follow when the trigger matches.'),
            },
          },
        },
      },
    },
    capabilities: {
      type: 'object',
      additionalProperties: false,
      required: ['capabilities'],
      description: 'Optional local workflow capability contracts rendered to agent-workflow/capabilities.json. External tools such as OpenSpec own the skill content; Agent Fabric records provisioning and routing metadata.',
      properties: {
        version: { type: 'integer', minimum: 1 },
        capabilities: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'purpose', 'provider'],
            properties: {
              id: { type: 'string', minLength: 1 },
              purpose: { type: 'string', minLength: 1 },
              provider: { type: 'string', minLength: 1 },
              version: { type: 'string', minLength: 1, description: 'Pinned provider package or tool version used by provisioning commands.' },
              sourceRef: { type: 'string', minLength: 1, description: 'Pinned source control ref, tag, or commit for providers backed by a repository.' },
              sourceUrl: { type: 'string', minLength: 1, description: 'Provider source URL used for provenance or repository-backed provisioning.' },
              runtimes: stringArray('Agent runtimes that should use this capability.'),
              installCommand: { type: 'string', minLength: 1 },
              updateCommand: { type: 'string', minLength: 1 },
              skillPaths: stringArray('Project-local skill paths or globs produced by the external provider.'),
              requiredFor: stringArray('Workflows that require this capability.'),
              notes: stringArray('Operational notes for provisioning or maintaining the capability.'),
            },
          },
        },
      },
    },
    policies: {
      type: 'object',
      additionalProperties: false,
      description: 'Optional quality policy model rendered to agent-workflow/policies.json.',
      properties: {
        principles: stringArray('High-level agent workflow principles.'),
        tooling: freeformObject('Tool-layer metadata such as OpenSpec, GSD, or quality-gate tool roles.'),
        riskLevels: {
          type: 'object',
          minProperties: 1,
          description: 'Risk level definitions mapped to required gate IDs.',
          additionalProperties: {
            oneOf: [
              stringArray('Required gate IDs.'),
              {
                type: 'object',
                additionalProperties: false,
                required: ['requiredGates'],
                properties: {
                  description: { type: 'string', minLength: 1 },
                  requiredGates: stringArray('Required gate IDs.'),
                },
              },
            ],
          },
        },
        qualityGates: {
          type: 'object',
          minProperties: 1,
          description: 'Quality gates keyed by portable gate ID.',
          additionalProperties: {
            type: 'object',
            additionalProperties: false,
            properties: {
              purpose: { type: 'string', minLength: 1 },
              skill: { type: 'string', minLength: 1 },
              superpowersSkill: { type: 'string', minLength: 1 },
              appliesWhen: stringArray('Conditions that require this gate.'),
              evidence: {
                oneOf: [
                  { type: 'string', minLength: 1 },
                  stringArray('Evidence expected from this gate.'),
                ],
              },
              phaseHooks: stringArray('Lifecycle phase IDs where this gate applies.'),
              blockingRules: stringArray('Rules that block completion or promotion.'),
            },
          },
        },
        fastPath: {
          type: 'object',
          additionalProperties: false,
          description: 'Conditions for compressed lightweight workflow paths.',
          properties: {
            allowedWhen: stringArray('Conditions where fast path is allowed.'),
            minimumGates: stringArray('Gate IDs that still apply on fast path.'),
            notAllowedWhen: stringArray('Conditions where fast path is forbidden.'),
          },
        },
        runtimeAdaptation: {
          type: 'object',
          description: 'Runtime-specific notes for mapping generic gates to runtime capabilities.',
          additionalProperties: {
            type: 'object',
            additionalProperties: false,
            properties: {
              source: { type: 'string', minLength: 1 },
              note: { type: 'string', minLength: 1 },
            },
          },
        },
      },
    },
    phaseWrappers: {
      type: 'object',
      additionalProperties: false,
      required: ['wrappers'],
      description: 'Optional lifecycle wrapper model rendered to agent-workflow/phase-wrappers.json.',
      properties: {
        sourceLayers: stringRecord('Named source layers used by lifecycle phases.'),
        wrappers: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'outputs'],
            anyOf: [
              { required: ['goal'] },
              { required: ['role'] },
            ],
            properties: {
              id: { type: 'string', minLength: 1 },
              legacyName: { type: 'string', minLength: 1 },
              role: { type: 'string', minLength: 1 },
              goal: { type: 'string', minLength: 1 },
              primaryTools: stringArray('Tools or skills used by this phase.'),
              requiredReads: stringArray('Artifacts that must be read before this phase.'),
              inputs: stringArray('Inputs consumed by this phase.'),
              outputs: stringArray('Outputs produced by this phase.'),
              fallback: stringArray('Fallback artifacts for migration or compatibility.'),
              requiredGates: stringArray('Gate IDs required by this phase.'),
              blockingRules: stringArray('Rules that block phase promotion.'),
            },
          },
        },
        migrationRules: stringArrayRecord('Migration rule groups keyed by portable rule ID.'),
      },
    },
    verification: {
      type: 'object',
      additionalProperties: false,
      required: ['commands'],
      description: 'Optional configured verification suite commands.',
      properties: {
        commands: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'command'],
            properties: {
              id: { type: 'string', minLength: 1 },
              command: { type: 'string', minLength: 1 },
              description: { type: 'string' },
            },
          },
        },
      },
    },
  },
} as const;

function stringArray(description: string): object {
  return {
    type: 'array',
    minItems: 1,
    description,
    items: { type: 'string', minLength: 1 },
  };
}

function optionalStringArray(description: string): object {
  return {
    type: 'array',
    description,
    items: { type: 'string', minLength: 1 },
  };
}

function stringRecord(description: string): object {
  return {
    type: 'object',
    minProperties: 1,
    description,
    additionalProperties: { type: 'string', minLength: 1 },
  };
}

function stringArrayRecord(description: string): object {
  return {
    type: 'object',
    minProperties: 1,
    description,
    additionalProperties: stringArray('Rule statements.'),
  };
}

function freeformObject(description: string): object {
  return {
    type: 'object',
    description,
    additionalProperties: true,
  };
}
