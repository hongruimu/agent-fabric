export function bulletList(values: string[], code = false): string {
  return values.map((value) => code ? `- \`${value}\`` : `- ${value}`).join('\n');
}

export function indentedBullets(values: string[], code = false): string {
  return bulletList(values, code).split('\n').map((line) => `  ${line}`).join('\n') + '\n';
}
