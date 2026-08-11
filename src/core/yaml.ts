export function parseYaml(content: string): unknown {
  const lines = content.split(/\r?\n/)
    .map((raw) => ({ indent: raw.match(/^ */)?.[0].length ?? 0, text: raw.trim() }))
    .filter((line) => line.text.length > 0 && !line.text.startsWith('#'));
  let index = 0;

  function parseBlock(indent: number): unknown {
    const current = lines[index];
    if (!current || current.indent < indent) return undefined;
    if (current.text.startsWith('- ')) return parseArray(indent);
    return parseMap(indent);
  }

  function parseArray(indent: number): unknown[] {
    const items: unknown[] = [];
    while (index < lines.length) {
      const line = lines[index];
      if (line.indent !== indent || !line.text.startsWith('- ')) break;
      const value = line.text.slice(2).trim();
      index += 1;
      if (value.length === 0) {
        items.push(parseBlock(indent + 2));
      } else if (isInlineMap(value)) {
        items.push(parseInlineMap(value));
      } else {
        items.push(parseScalar(value));
      }
    }
    return items;
  }

  function parseMap(indent: number): Record<string, unknown> {
    const record: Record<string, unknown> = {};
    while (index < lines.length) {
      const line = lines[index];
      if (line.indent < indent) break;
      if (line.indent > indent) break;
      if (line.text.startsWith('- ')) break;

      const separator = line.text.indexOf(':');
      if (separator === -1) throw new Error(`Invalid YAML line: ${line.text}`);
      const key = line.text.slice(0, separator).trim();
      const value = line.text.slice(separator + 1).trim();
      index += 1;
      record[key] = value.length > 0 ? parseScalar(value) : parseBlock(indent + 2) ?? {};
    }
    return record;
  }

  return parseBlock(0);
}

function isInlineMap(value: string): boolean {
  return /^[^:]+:\s+/.test(value);
}

function parseInlineMap(value: string): Record<string, unknown> {
  const separator = value.indexOf(':');
  return { [value.slice(0, separator).trim()]: parseScalar(value.slice(separator + 1).trim()) };
}

function parseScalar(value: string): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  return value;
}
