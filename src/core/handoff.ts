import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DoctorReport } from '../types.ts';

type HandoffMode = 'check' | 'write';

export function collectHandoffCompleteReport(target: string, change: string, phase: string): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  const changePath = `openspec/changes/${change}`;
  const phasePath = `.planning/phases/${phase}`;
  const tasksPath = `${changePath}/tasks.md`;
  const contextPath = `${phasePath}/CONTEXT.md`;
  const planPath = `${phasePath}/PLAN.md`;
  const verificationPath = `${phasePath}/VERIFICATION.md`;
  const summaryPath = `${phasePath}/SUMMARY.md`;
  const openSpecHandoffPath = `${phasePath}/OPEN_SPEC_HANDOFF.md`;

  requireFiles(target, report, [
    `${changePath}/proposal.md`,
    `${changePath}/design.md`,
    tasksPath,
    contextPath,
    openSpecHandoffPath,
    planPath,
    verificationPath,
    summaryPath,
  ]);
  if (report.errors.length > 0) return report;

  report.ok.push(`openspec change ${changePath}`);
  report.ok.push(`gsd phase ${phasePath}`);

  checkPhaseReferencesChange(target, report, changePath, contextPath, planPath);
  checkStartBridgeReferencesChange(target, report, changePath, contextPath, openSpecHandoffPath);
  checkOpenSpecTasksComplete(target, report, tasksPath);
  checkVerificationEvidence(target, report, verificationPath);
  checkSummaryEvidence(target, report, summaryPath);

  if (report.errors.length === 0) report.ok.push('handoff complete check');
  return report;
}

export function collectHandoffStartReport(target: string, change: string, phase: string, mode: HandoffMode): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  const changePath = `openspec/changes/${change}`;
  const phasePath = `.planning/phases/${phase}`;
  const tasksPath = `${changePath}/tasks.md`;

  requireFiles(target, report, [
    `${changePath}/proposal.md`,
    `${changePath}/design.md`,
    tasksPath,
  ]);
  if (report.errors.length > 0) return report;

  const files = handoffStartFiles(target, change, phase);
  report.ok.push(`openspec change ${changePath}`);
  for (const file of files) {
    const absolutePath = join(target, file.path);
    if (!existsSync(absolutePath)) {
      if (mode === 'write') {
        mkdirSync(dirname(absolutePath), { recursive: true });
        writeFileSync(absolutePath, file.content);
        report.ok.push(`WROTE ${file.path}`);
      } else {
        report.ok.push(`WOULD_WRITE ${file.path}`);
      }
      continue;
    }

    const existing = readFileSync(absolutePath, 'utf8');
    if (file.shouldReplace?.(existing)) {
      if (mode === 'write') {
        writeFileSync(absolutePath, file.replacementContent?.(existing) ?? file.content);
        report.ok.push(`UPDATED ${file.path}`);
      } else {
        report.ok.push(`WOULD_UPDATE ${file.path}`);
      }
      continue;
    }

    if (!file.requiredReference || existing.includes(changePath)) {
      report.ok.push(file.path);
      continue;
    }

    if (mode === 'write') {
      writeFileSync(absolutePath, `${existing.trimEnd()}\n\n${file.appendContent}`);
      report.ok.push(`UPDATED ${file.path}`);
    } else {
      report.ok.push(`WOULD_UPDATE ${file.path}`);
    }
  }

  if (mode === 'write') {
    updatePlanningState(target, change, phase, report);
    checkStartBridgeReferencesChange(target, report, changePath, `${phasePath}/CONTEXT.md`, `${phasePath}/OPEN_SPEC_HANDOFF.md`);
  } else {
    checkPlanningState(target, change, phase, report);
  }
  if (report.errors.length === 0) report.ok.push(`handoff start ${mode}`);
  return report;
}

export function isSafeHandoffId(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value);
}

function requireFiles(target: string, report: DoctorReport, paths: string[]): void {
  for (const path of paths) {
    if (!existsSync(join(target, path))) {
      report.errors.push(`${path} is required`);
    }
  }
}

function checkPhaseReferencesChange(target: string, report: DoctorReport, changePath: string, contextPath: string, planPath: string): void {
  const context = readFileSync(join(target, contextPath), 'utf8');
  const plan = readFileSync(join(target, planPath), 'utf8');
  const contextReferencesChange = context.includes(changePath);
  const planReferencesChange = plan.includes(changePath);

  if (!contextReferencesChange) report.errors.push(`${contextPath} must reference ${changePath}`);
  if (!planReferencesChange) report.errors.push(`${planPath} must reference ${changePath}`);
  if (contextReferencesChange && planReferencesChange) report.ok.push('gsd phase references OpenSpec change');
}

function checkStartBridgeReferencesChange(target: string, report: DoctorReport, changePath: string, contextPath: string, handoffPath: string): void {
  const context = readFileSync(join(target, contextPath), 'utf8');
  const handoff = readFileSync(join(target, handoffPath), 'utf8');
  const contextReferencesChange = context.includes(changePath);
  const handoffReferencesChange = handoff.includes(changePath);

  if (!contextReferencesChange) report.errors.push(`${contextPath} must reference ${changePath}`);
  if (!handoffReferencesChange) report.errors.push(`${handoffPath} must reference ${changePath}`);
  if (contextReferencesChange && handoffReferencesChange) report.ok.push('handoff bridge references OpenSpec change');
}

function checkOpenSpecTasksComplete(target: string, report: DoctorReport, tasksPath: string): void {
  const tasks = readFileSync(join(target, tasksPath), 'utf8');
  const checkedCount = countMatches(tasks, /^\s*- \[[xX]\] /gm);
  const uncheckedCount = countMatches(tasks, /^\s*- \[ \] /gm);

  if (checkedCount + uncheckedCount === 0) {
    report.errors.push(`${tasksPath} must contain checkbox tasks`);
    return;
  }
  if (uncheckedCount > 0) {
    report.errors.push(`${tasksPath} has ${uncheckedCount} unchecked task${uncheckedCount === 1 ? '' : 's'}`);
    return;
  }
  report.ok.push('openspec tasks complete');
}

function checkVerificationEvidence(target: string, report: DoctorReport, verificationPath: string): void {
  const verification = readFileSync(join(target, verificationPath), 'utf8');
  if (!hasCommandResult(verification)) {
    report.errors.push(`${verificationPath} must record at least one command result`);
    return;
  }
  report.ok.push('verification evidence recorded');
}

function checkSummaryEvidence(target: string, report: DoctorReport, summaryPath: string): void {
  const summary = readFileSync(join(target, summaryPath), 'utf8');
  if (!hasSummaryEntry(summary)) {
    report.errors.push(`${summaryPath} must record completion summary evidence`);
    return;
  }
  report.ok.push('summary evidence recorded');
}

function hasCommandResult(content: string): boolean {
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || /^\|\s*-+\s*\|/.test(trimmed)) continue;
    const cells = trimmed.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 2) continue;
    if (/^command$/i.test(cells[0]) || /^status$/i.test(cells[1])) continue;
    if (cells[0] && cells[1]) return true;
  }
  return false;
}

function hasSummaryEntry(content: string): boolean {
  return content.split('\n').some((line) => {
    const trimmed = line.trim();
    return trimmed.startsWith('- ') && trimmed !== '-' && !trimmed.includes('<');
  });
}

function countMatches(content: string, pattern: RegExp): number {
  return [...content.matchAll(pattern)].length;
}

function handoffStartFiles(
  target: string,
  change: string,
  phase: string,
): Array<{ path: string; content: string; appendContent: string; requiredReference: boolean; shouldReplace?: (content: string) => boolean; replacementContent?: (content: string) => string }> {
  const changePath = `openspec/changes/${change}`;
  const phasePath = `.planning/phases/${phase}`;
  const contextHandoff = renderContextHandoff(changePath);
  const contextContent = renderContextFile(target, contextHandoff, changePath, phasePath);
  const openSpecHandoffContent = renderOpenSpecHandoffFile(target, change, phase, changePath, phasePath);
  return [
    {
      path: `${phasePath}/CONTEXT.md`,
      content: contextContent,
      appendContent: contextHandoff,
      requiredReference: true,
      shouldReplace: (content) => content.includes(changePath)
        && (isThinHandoffContent(content, contextHandoff)
          || !content.includes('## Request')
          || /^- User goal:\s*$/m.test(content)
          || /^- Project:\s*$/m.test(content)
          || /[^\n]\n## /.test(content)),
    },
    {
      path: `${phasePath}/OPEN_SPEC_HANDOFF.md`,
      content: openSpecHandoffContent,
      appendContent: renderOpenSpecHandoff(change, phase, changePath, phasePath),
      requiredReference: true,
      shouldReplace: (content) => !content.includes(changePath)
        || !content.includes('## Source Contract')
        || !content.includes('## Guardrail Source')
        || !content.includes('## Tool Boundary')
        || !content.includes('## Required GSD Action')
        || countMatches(content, /^## Source Contract/gm) > 1
        || countMatches(content, /^## Guardrail Source/gm) > 1
        || countMatches(content, /^## Tool Boundary/gm) > 1
        || countMatches(content, /^## Required GSD Action/gm) > 1
        || countMatches(content, /^## Completion Gate/gm) > 1
        || content.includes('<task type="auto">')
        || /[^\n]\n## /.test(content),
      replacementContent: (content) => hydrateOpenSpecHandoffContent(content, change, phase, changePath, phasePath),
    },
  ];
}

function renderContextFile(target: string, contextHandoff: string, changePath: string, phasePath: string): string {
  const template = renderTemplateOrFallback(target, 'CONTEXT.md', '# Context\n\n## Request\n\n- User goal:\n- Trigger:\n- Date:\n\n## OpenSpec Source\n\n- OpenSpec change:\n- OpenSpec proposal:\n- OpenSpec design:\n- OpenSpec tasks:\n\n## Target Projects\n\n- Project:\n- Write scope:\n- Protected scope:\n\n## Assumptions\n\n-\n\n## Constraints\n\n-\n');
  let content = replaceOrInsertSection(template, 'OpenSpec Source', contextHandoff.trimEnd());
  content = replaceListValue(content, 'User goal', `Start GSD execution phase for ${changePath}.`);
  content = replaceListValue(content, 'Trigger', 'agent-fabric handoff start');
  content = replaceListValue(content, 'OpenSpec change', changePath);
  content = replaceListValue(content, 'Project', 'workflow planning');
  content = replaceListValue(content, 'Write scope', `${phasePath}/**`);
  content = replaceListValue(content, 'Protected scope', 'packages/** business code');
  return content;
}

function renderOpenSpecHandoffFile(target: string, change: string, phase: string, changePath: string, phasePath: string): string {
  const template = renderTemplateOrFallback(target, 'OPEN_SPEC_HANDOFF.md', '# OpenSpec Handoff\n\n## Source Contract\n\n- Change:\n- Proposal:\n- Design:\n- Specs:\n- Tasks:\n- GSD phase:\n- Completion check:\n\n## Guardrail Source\n\n- OpenSpec guardrails: openspec/changes/<change-id>/tasks.md#change-guardrails\n- GSD must execute and verify these guardrails, not redefine them.\n\n## Tool Boundary\n\n- OpenSpec owns durable requirements and acceptance facts.\n- GSD owns execution plan, execution state, verification evidence, and summary.\n- Agent Fabric owns bridge validation and drift checks.\n\n## Required GSD Action\n\nGenerate or update a GSD-native `PLAN.md` from this handoff context.\nDo not copy OpenSpec checkbox tasks as GSD requirements.\nDo not mark OpenSpec tasks complete before matching evidence exists.\n\n## Completion Gate\n\nRun:\n\n```bash\nagent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --check\n```\n');
  return hydrateOpenSpecHandoffContent(template, change, phase, changePath, phasePath);
}

function hydrateOpenSpecHandoffContent(content: string, change: string, phase: string, changePath: string, phasePath: string): string {
  let updated = replaceOrInsertSection(content, 'Source Contract', renderOpenSpecSourceContract(change, phase, changePath, phasePath));
  updated = replaceOrInsertSection(updated, 'Guardrail Source', renderOpenSpecGuardrailSource(changePath));
  updated = replaceOrInsertSection(updated, 'Tool Boundary', renderOpenSpecToolBoundary());
  updated = replaceOrInsertSection(updated, 'Required GSD Action', renderOpenSpecRequiredGsdAction());
  updated = replaceOrInsertSection(updated, 'Completion Gate', renderOpenSpecCompletionGate(change, phase));
  return updated;
}

function renderTemplateOrFallback(target: string, fileName: string, fallback: string): string {
  const path = join(target, '.planning/phases/_template', fileName);
  if (!existsSync(path)) return ensureTrailingNewline(fallback);
  return ensureTrailingNewline(readFileSync(path, 'utf8'));
}

function replaceOrInsertSection(content: string, heading: string, sectionContent: string): string {
  const normalizedSectionContent = stripSectionHeading(sectionContent, heading);
  const section = `## ${heading}\n\n${normalizedSectionContent.trimEnd()}\n`;
  const pattern = new RegExp(`## ${escapeRegExp(heading)}\\n[\\s\\S]*?(?=\\n## |$)`);
  if (pattern.test(content)) return ensureTrailingNewline(content.replace(pattern, `${section.trimEnd()}\n`));
  const titleMatch = /^# .+\n/.exec(content);
  if (!titleMatch) return ensureTrailingNewline(`${section}\n${content.trimEnd()}\n`);
  return ensureTrailingNewline(`${titleMatch[0]}\n${section}\n${content.slice(titleMatch[0].length).trimStart()}`);
}

function replaceListValue(content: string, label: string, value: string): string {
  const pattern = new RegExp(`^- ${escapeRegExp(label)}:[^\\S\\r\\n]*$`, 'm');
  return content.replace(pattern, `- ${label}: ${value}`);
}

function stripSectionHeading(content: string, heading: string): string {
  const trimmed = content.trimStart();
  const prefix = `## ${heading}`;
  if (!trimmed.startsWith(prefix)) return content;
  return trimmed.slice(prefix.length).replace(/^\s*/, '');
}

function updatePlanningState(target: string, change: string, phase: string, report: DoctorReport): void {
  const path = '.planning/STATE.md';
  const absolutePath = join(target, path);
  const existing = existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '# State\n';
  const content = renderPlanningState(existing, change, phase);
  if (content !== existing) {
    writeFileSync(absolutePath, ensureTrailingNewline(content));
    report.ok.push(`UPDATED ${path}`);
  } else {
    report.ok.push(path);
  }
}

function checkPlanningState(target: string, change: string, phase: string, report: DoctorReport): void {
  const path = '.planning/STATE.md';
  const absolutePath = join(target, path);
  const existing = existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '# State\n';
  if (renderPlanningState(existing, change, phase) !== existing) {
    report.ok.push(`WOULD_UPDATE ${path}`);
    return;
  }
  report.ok.push(path);
}

function renderPlanningState(existing: string, change: string, phase: string): string {
  let content = existing;
  content = upsertStateLine(content, 'OpenSpec Change', change);
  content = upsertStateLine(content, 'GSD Phase', phase);
  content = upsertStateLine(content, 'Status', `handoff started for ${change}`);
  return ensureTrailingNewline(content);
}

function upsertStateLine(content: string, label: string, value: string): string {
  const line = `- **${label}:** ${value}`;
  const pattern = new RegExp(`^- \\*\\*${escapeRegExp(label)}:\\*\\*.*$`, 'm');
  if (pattern.test(content)) return content.replace(pattern, line);
  return ensureTrailingNewline(content.trimEnd()) + `${line}\n`;
}

function isThinHandoffContent(content: string, handoff: string): boolean {
  return content.trim() === `# ${handoff.startsWith('## OpenSpec Source') ? 'Context' : 'Plan'}\n\n${handoff.trim()}`.trim();
}

function ensureTrailingNewline(content: string): string {
  return content.endsWith('\n') ? content : `${content}\n`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderContextHandoff(changePath: string): string {
  return `## OpenSpec Source\n\n- OpenSpec change: ${changePath}\n- OpenSpec proposal: ${changePath}/proposal.md\n- OpenSpec design: ${changePath}/design.md\n- OpenSpec tasks: ${changePath}/tasks.md\n`;
}

function renderOpenSpecHandoff(change: string, phase: string, changePath: string, phasePath: string): string {
  return `## Source Contract

${renderOpenSpecSourceContract(change, phase, changePath, phasePath)}

## Guardrail Source

${renderOpenSpecGuardrailSource(changePath)}

## Tool Boundary

${renderOpenSpecToolBoundary()}

## Required GSD Action

${renderOpenSpecRequiredGsdAction()}

## Completion Gate

${renderOpenSpecCompletionGate(change, phase)}
`;
}

function renderOpenSpecSourceContract(change: string, phase: string, changePath: string, phasePath: string): string {
  return `- Change: ${changePath}
- Proposal: ${changePath}/proposal.md
- Design: ${changePath}/design.md
- Specs: ${changePath}/specs/
- Tasks: ${changePath}/tasks.md
- GSD phase: ${phasePath}
- Completion check: agent-fabric handoff complete --target . --change ${change} --phase ${phase} --check`;
}

function renderOpenSpecGuardrailSource(changePath: string): string {
  return `- OpenSpec guardrails: ${changePath}/tasks.md#change-guardrails
- GSD must execute and verify these guardrails, not redefine them.`;
}

function renderOpenSpecToolBoundary(): string {
  return `- OpenSpec owns durable requirements and acceptance facts.
- GSD owns execution plan, execution state, verification evidence, and summary.
- Agent Fabric owns bridge validation and drift checks.`;
}

function renderOpenSpecRequiredGsdAction(): string {
  return `Generate or update a GSD-native \`PLAN.md\` from this handoff context.
Do not copy OpenSpec checkbox tasks as GSD requirements.
Do not mark OpenSpec tasks complete before matching evidence exists.`;
}

function renderOpenSpecCompletionGate(change: string, phase: string): string {
  return `Run:

\`\`\`bash
agent-fabric handoff complete --target . --change ${change} --phase ${phase} --check
\`\`\``;
}
