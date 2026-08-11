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
          verifyCommands: stringArray('Commands used as completion evidence for this project.'),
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
