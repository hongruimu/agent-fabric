import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DoctorReport } from '../types.ts';

type HandoffMode = 'check' | 'write';

export function collectHandoffCompleteReport(target: string, change: string, phase: string, mode: HandoffMode = 'check'): DoctorReport {
  const report = collectHandoffReadyReport(target, change, phase);
  if (report.errors.length > 0) return report;

  const changePath = `openspec/changes/${change}`;
  const phasePath = `.planning/phases/${phase}`;
  const tasksPath = `${changePath}/tasks.md`;
  const verificationPath = `${phasePath}/VERIFICATION.md`;
  const summaryPath = `${phasePath}/SUMMARY.md`;

  requireFiles(target, report, [verificationPath, summaryPath]);
  if (report.errors.length > 0) return report;

  checkOpenSpecTasksComplete(target, report, tasksPath);
  checkVerificationEvidence(target, report, verificationPath);
  checkVisualDiffHardGate(target, report, changePath, phasePath, tasksPath, verificationPath);
  checkSummaryEvidence(target, report, summaryPath);

  if (report.errors.length === 0) {
    if (mode === 'write') updatePlanningState(target, change, phase, report, `handoff completed for ${change}`);
    report.ok.push(`handoff complete ${mode}`);
  }
  return report;
}

export function collectHandoffReadyReport(target: string, change: string, phase: string): DoctorReport {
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
  ]);
  if (report.errors.length > 0) return report;

  report.ok.push(`openspec change ${changePath}`);
  report.ok.push(`gsd phase ${phasePath}`);

  checkPhaseReferencesChange(target, report, changePath, contextPath, planPath);
  checkStartBridgeReferencesChange(target, report, changePath, contextPath, openSpecHandoffPath);
  checkPlanReadiness(target, report, changePath, phasePath, planPath);

  if (report.errors.length === 0) report.ok.push('handoff ready check');
  return report;
}

export function collectHandoffArchiveReport(target: string, change: string, phase: string, archivePath: string, mode: HandoffMode): DoctorReport {
  const activeChangePath = `openspec/changes/${change}`;
  const archivedChangePath = `openspec/changes/${archivePath}`;
  const report = existsSync(join(target, activeChangePath))
    ? collectHandoffCompleteReport(target, change, phase, 'check')
    : collectArchivedHandoffCompleteReport(target, change, phase, archivedChangePath);
  if (report.errors.length > 0) return report;

  const phasePath = `.planning/phases/${phase}`;

  requireFiles(target, report, [phasePath]);
  if (report.errors.length > 0) return report;

  report.ok.push(`gsd phase ${phasePath}`);
  if (mode === 'write') {
    updatePlanningStateArchived(target, change, phase, archivePath, report);
  } else {
    checkPlanningStateArchived(target, change, phase, archivePath, report);
  }

  if (report.errors.length === 0) report.ok.push(`handoff archive ${mode}`);
  return report;
}

function collectArchivedHandoffCompleteReport(target: string, change: string, phase: string, archivedChangePath: string): DoctorReport {
  const report: DoctorReport = { errors: [], ok: [] };
  const activeChangePath = `openspec/changes/${change}`;
  const phasePath = `.planning/phases/${phase}`;
  const tasksPath = `${archivedChangePath}/tasks.md`;
  const contextPath = `${phasePath}/CONTEXT.md`;
  const planPath = `${phasePath}/PLAN.md`;
  const verificationPath = `${phasePath}/VERIFICATION.md`;
  const summaryPath = `${phasePath}/SUMMARY.md`;
  const openSpecHandoffPath = `${phasePath}/OPEN_SPEC_HANDOFF.md`;

  requireFiles(target, report, [
    `${archivedChangePath}/proposal.md`,
    `${archivedChangePath}/design.md`,
    tasksPath,
    contextPath,
    openSpecHandoffPath,
    planPath,
    verificationPath,
    summaryPath,
  ]);
  if (report.errors.length > 0) return report;

  report.ok.push(`archived openspec change ${archivedChangePath}`);
  report.ok.push(`gsd phase ${phasePath}`);

  checkPhaseReferencesChange(target, report, activeChangePath, contextPath, planPath);
  checkStartBridgeReferencesChange(target, report, activeChangePath, contextPath, openSpecHandoffPath);
  checkPlanReadiness(target, report, activeChangePath, phasePath, planPath);
  checkOpenSpecTasksComplete(target, report, tasksPath);
  checkVerificationEvidence(target, report, verificationPath);
  checkVisualDiffHardGate(target, report, archivedChangePath, phasePath, tasksPath, verificationPath);
  checkSummaryEvidence(target, report, summaryPath);

  if (report.errors.length === 0) report.ok.push('handoff complete archived check');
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
    updatePlanningStateStarted(target, change, phase, report);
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

export function isSafeArchivePath(value: string): boolean {
  return /^archive\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value);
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

function checkPlanReadiness(target: string, report: DoctorReport, changePath: string, phasePath: string, planPath: string): void {
  const plan = readFileSync(join(target, planPath), 'utf8');
  const frontmatter = extractYamlFrontmatter(plan);
  const generatedBy = extractFrontmatterValue(frontmatter, 'generated_by');
  const sourceChange = extractFrontmatterValue(frontmatter, 'source_change');
  const handoff = extractFrontmatterValue(frontmatter, 'handoff');
  const reviewStatus = extractFrontmatterValue(frontmatter, 'review_status');
  const riskClass = extractFrontmatterValue(frontmatter, 'risk_class');
  const requirements = extractFrontmatterBlock(frontmatter, 'requirements');
  const coverage = extractMarkdownSection(plan, 'OpenSpec Coverage');

  if (!frontmatter) report.errors.push(`${planPath} must include YAML frontmatter for the pre-execute plan gate`);
  if (!generatedBy) report.errors.push(`${planPath} frontmatter must include generated_by`);
  if (sourceChange !== changePath) report.errors.push(`${planPath} frontmatter source_change must be ${changePath}`);
  if (handoff !== `${phasePath}/OPEN_SPEC_HANDOFF.md`) report.errors.push(`${planPath} frontmatter handoff must be ${phasePath}/OPEN_SPEC_HANDOFF.md`);
  if (!reviewStatus) report.errors.push(`${planPath} frontmatter must include review_status`);
  if (!riskClass) report.errors.push(`${planPath} frontmatter must include risk_class`);
  if (!requirements || /^\[\]\s*$/.test(requirements.trim())) report.errors.push(`${planPath} frontmatter requirements must identify OpenSpec requirements or an explicit N/A reason`);
  if (!coverage) {
    report.errors.push(`${planPath} must include ## OpenSpec Coverage before execution`);
  } else {
    for (const required of ['Goals', 'Non-Goals', 'Success Criteria', 'Guardrails', 'Boundary']) {
      if (!coverage.toLowerCase().includes(required.toLowerCase())) {
        report.errors.push(`${planPath} OpenSpec Coverage must cover ${required}`);
      }
    }
  }

  const fallbackPlan = /fallback/i.test(generatedBy ?? '');
  const implementationRisk = /implementation|packages|cross-project|high-risk/i.test(riskClass ?? '');
  if (fallbackPlan && implementationRisk && reviewStatus !== 'reviewed') {
    report.errors.push(`${planPath} fallback implementation plans require review_status: reviewed before execution`);
  }

  if (report.errors.length === 0) report.ok.push('gsd pre-execute plan gate');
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
  const commandStatuses = commandResultStatuses(verification);
  if (commandStatuses.length === 0) {
    report.errors.push(`${verificationPath} must record at least one command result`);
    return;
  }
  const invalidStatuses = commandStatuses.filter((status) => !isPassingCommandStatus(status));
  if (invalidStatuses.length > 0) {
    report.errors.push(`${verificationPath} command result statuses must be passed, ok, or success; found ${invalidStatuses.join(', ')}`);
    return;
  }
  report.ok.push('verification evidence recorded');
}

function checkVisualDiffHardGate(
  target: string,
  report: DoctorReport,
  changePath: string,
  phasePath: string,
  tasksPath: string,
  verificationPath: string,
): void {
  const proposal = readOptionalFile(target, `${changePath}/proposal.md`);
  const design = readOptionalFile(target, `${changePath}/design.md`);
  const tasks = readFileSync(join(target, tasksPath), 'utf8');
  const plan = readOptionalFile(target, `${phasePath}/PLAN.md`);
  const verification = readFileSync(join(target, verificationPath), 'utf8');
  const combinedChange = `${proposal}\n${design}\n${tasks}\n${plan}`;
  const gateRequired = visualDiffHardGateRequired(combinedChange);

  if (!gateRequired) {
    report.ok.push('visual diff hard gate not required');
    return;
  }

  const gateSection = extractMarkdownSection(verification, 'Visual Diff Hard Gate');
  if (!gateSection) {
    report.errors.push(`${verificationPath} must include ## Visual Diff Hard Gate for output-affecting project-generator changes`);
    return;
  }

  const missingEvidence = requiredVisualDiffEvidenceFields().filter((field) => !hasVisualDiffEvidenceField(gateSection, field));
  if (missingEvidence.length > 0) {
    report.errors.push(`${verificationPath} Visual Diff Hard Gate is missing evidence for ${missingEvidence.join(', ')}`);
    return;
  }

  if (hasBlockingVisualDiffStatus(gateSection)) {
    report.errors.push(`${phasePath} has blocked, pending, skipped, unavailable, deferred, or follow-up visual diff evidence; report effect-evidence-required instead of handoff complete`);
    return;
  }

  const result = extractListValue(gateSection, 'Result');
  if (!result || !isPassingCommandStatus(result)) {
    report.errors.push(`${verificationPath} Visual Diff Hard Gate must record a passing result`);
    return;
  }

  const blockingStatus = extractListValue(gateSection, 'Blocking status');
  if (!blockingStatus || !isPassingVisualDiffBlockingStatus(blockingStatus)) {
    report.errors.push(`${verificationPath} Visual Diff Hard Gate must record Blocking status: pass`);
    return;
  }

  report.ok.push('visual diff hard gate satisfied');
}

function checkSummaryEvidence(target: string, report: DoctorReport, summaryPath: string): void {
  const summary = readFileSync(join(target, summaryPath), 'utf8');
  if (!hasSummaryEntry(summary)) {
    report.errors.push(`${summaryPath} must record completion summary evidence`);
    return;
  }
  report.ok.push('summary evidence recorded');
}

function commandResultStatuses(content: string): string[] {
  const statuses: string[] = [];
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || /^\|\s*-+\s*\|/.test(trimmed)) continue;
    const cells = splitMarkdownTableRow(trimmed).map((cell) => cell.trim());
    if (cells.length < 2) continue;
    if (/^command$/i.test(cells[0]) || /^status$/i.test(cells[1])) continue;
    if (cells[0] && cells[1]) statuses.push(cells[1]);
  }
  return statuses;
}

function visualDiffHardGateRequired(content: string): boolean {
  const lower = content.toLowerCase();
  if (/visual diff hard gate[\s\S]{0,500}required:\s*yes\b/i.test(content)) return true;
  if (outputAffectingProjectGeneratorPath(content)) return true;
  if (/visual diff hard gate[\s\S]{0,500}required:\s*(no|not-applicable|n\/a)\b/i.test(content)) return false;
  const projectGeneratorScoped = lower.includes('packages/project-generator/**')
    || lower.includes('packages/project-generator/');
  const outputAffectingSignal = lower.includes('output-affecting')
    || lower.includes('generated page output')
    || lower.includes('rendering')
    || lower.includes('html')
    || lower.includes('css')
    || lower.includes('assets')
    || lower.includes('layout')
    || lower.includes('typography')
    || lower.includes('components');
  if (projectGeneratorScoped && outputAffectingSignal) return true;
  if (lower.includes('generator capability')
    || lower.includes('visual-fidelity')
    || lower.includes('visual fidelity')
    || lower.includes('mismatch improvement')
    || lower.includes('mismatch-improvement')) return true;
  return false;
}

function outputAffectingProjectGeneratorPath(content: string): boolean {
  if (content.toLowerCase().includes('packages/project-generator/src/')) return true;
  return /(?:^|\b)(?:modify|modifies|modified|change|changes|changed|touch|touches|touched|update|updates|updated|implement|implements|implemented|files_modified:)\b[\s\S]{0,160}`?packages\/project-generator\//i.test(content)
    && !/(?:does not|do not|no)\s+(?:modify|change|touch)\s+`?packages\/project-generator\//i.test(content);
}

function requiredVisualDiffEvidenceFields(): string[] {
  return [
    'Generation evidence',
    'Browser render evidence',
    'Target screenshot',
    'Generated screenshot',
    'Visual diff or mismatch report',
    'Threshold',
    'Viewport',
    'Command',
    'Timestamp',
    'Result',
    'Blocking status',
  ];
}

function hasVisualDiffEvidenceField(section: string, field: string): boolean {
  const pattern = new RegExp(`^-\\s*${escapeRegExp(field)}:\\s*(.+)$`, 'im');
  const match = pattern.exec(section);
  if (!match) return false;
  const value = match[1].trim();
  return Boolean(value) && !isMissingVisualDiffValue(value);
}

function hasBlockingVisualDiffStatus(content: string): boolean {
  return requiredVisualDiffEvidenceFields()
    .map((field) => extractListValue(content, field))
    .filter((value): value is string => Boolean(value))
    .some((value) => isBlockingVisualDiffValue(value));
}

function isPassingVisualDiffBlockingStatus(status: string): boolean {
  return /^pass(?:ed)?$/i.test(status.trim());
}

function isBlockingVisualDiffValue(value: string): boolean {
  return /^(pending|blocked|skipped|unavailable|deferred|follow-up|follow up|todo|tbd|n\/a|not-applicable|none|fail|failed|failure|error)$/i.test(value.trim());
}

function isMissingVisualDiffValue(value: string): boolean {
  return /^(todo|tbd|n\/a|not-applicable|none)$/i.test(value.trim());
}

function readOptionalFile(target: string, path: string): string {
  const absolutePath = join(target, path);
  return existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '';
}

function splitMarkdownTableRow(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '|' && !isEscaped(line, index)) {
      cells.push(cell);
      cell = '';
      continue;
    }
    cell += char;
  }
  cells.push(cell);
  if (cells[0] === '') cells.shift();
  if (cells[cells.length - 1] === '') cells.pop();
  return cells;
}

function isEscaped(value: string, index: number): boolean {
  let slashCount = 0;
  for (let cursor = index - 1; cursor >= 0 && value[cursor] === '\\'; cursor -= 1) {
    slashCount += 1;
  }
  return slashCount % 2 === 1;
}

function isPassingCommandStatus(status: string): boolean {
  return /^(pass|passed|ok|success)$/i.test(status.trim());
}

function hasSummaryEntry(content: string): boolean {
  return content.split('\n').some((line) => {
    const trimmed = line.trim();
    return trimmed.startsWith('- ') && trimmed !== '-' && !trimmed.includes('<');
  });
}

function extractYamlFrontmatter(content: string): string {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(content);
  return match?.[1]?.trimEnd() ?? '';
}

function extractFrontmatterValue(frontmatter: string, label: string): string | null {
  const pattern = new RegExp(`^${escapeRegExp(label)}:\\s*(.*)$`, 'm');
  const value = pattern.exec(frontmatter)?.[1]?.trim();
  return value ? value.replace(/^['"]|['"]$/g, '') : null;
}

function extractFrontmatterBlock(frontmatter: string, label: string): string | null {
  const pattern = new RegExp(`^${escapeRegExp(label)}:\\s*(.*(?:\\n(?:  |    |-) .*|\\n\\s*- .*)*)`, 'm');
  const value = pattern.exec(frontmatter)?.[1]?.trim();
  return value ? value : null;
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
  const contextAppendContent = renderContextAppend(target, contextHandoff, changePath, phasePath);
  const contextContent = renderContextFile(target, contextHandoff, changePath, phasePath);
  const openSpecHandoffContent = renderOpenSpecHandoffFile(target, change, phase, changePath, phasePath);
  return [
    {
      path: `${phasePath}/CONTEXT.md`,
      content: contextContent,
      appendContent: contextAppendContent,
      requiredReference: true,
      shouldReplace: (content) => content.includes(changePath)
        && (isThinHandoffContent(content, contextHandoff)
          || !content.includes('## Request')
          || !content.includes('<decisions>')
          || !content.includes('## Decision Context')
          || !content.includes('<specifics>')
          || countMatches(content, /<domain>/g) > 1
          || countMatches(content, /<decisions>/g) > 1
          || countMatches(content, /<specifics>/g) > 1
          || countMatches(content, /<canonical_refs>/g) > 1
          || (hasLegacyContextShape(content) && !content.includes('## Legacy Context Notes'))
          || (content.includes('## Legacy Context Notes') && !extractLegacyContextNotes(content))
          || /^- User goal:\s*$/m.test(content)
          || /^- Project:\s*$/m.test(content)
          || /[^\n]\n## /.test(content)),
      replacementContent: (content) => hydrateContextContent(content, target, contextHandoff, changePath, phasePath),
    },
    {
      path: `${phasePath}/OPEN_SPEC_HANDOFF.md`,
      content: openSpecHandoffContent,
      appendContent: renderOpenSpecHandoff(change, phase, changePath, phasePath),
      requiredReference: true,
      shouldReplace: (content) => !content.includes(changePath)
        || !content.includes('## Source Contract')
        || !content.includes('## Guardrail Source')
        || !content.includes('## Change Loop Source')
        || !content.includes('## Decision Governance Source')
        || !content.includes('## Tool Boundary')
        || !content.includes('## Required GSD Action')
        || !content.includes('## Archive Trigger')
        || !content.includes('handoff ready')
        || !content.includes('handoff archive')
        || !content.includes('relative archive path')
        || !content.includes('--write')
        || content.includes('<change-id>')
        || content.includes('<phase-id>')
        || countMatches(content, /^## Source Contract/gm) > 1
        || countMatches(content, /^## Guardrail Source/gm) > 1
        || countMatches(content, /^## Change Loop Source/gm) > 1
        || countMatches(content, /^## Decision Governance Source/gm) > 1
        || countMatches(content, /^## Tool Boundary/gm) > 1
        || countMatches(content, /^## Required GSD Action/gm) > 1
        || countMatches(content, /^## Completion Gate/gm) > 1
        || countMatches(content, /^## Archive Trigger/gm) > 1
        || sectionAppearsBefore(content, 'Archive Trigger', 'Completion Gate')
        || content.includes('<task type="auto">')
        || /[^\n]\n## /.test(content),
      replacementContent: (content) => hydrateOpenSpecHandoffContent(content, change, phase, changePath, phasePath),
    },
  ];
}

function renderContextFile(target: string, contextHandoff: string, changePath: string, phasePath: string): string {
  const template = renderTemplateOrFallback(target, 'CONTEXT.md', renderContextFallbackTemplate());
  return hydrateContextContent(template, target, contextHandoff, changePath, phasePath);
}

function hydrateContextContent(content: string, target: string, contextHandoff: string, changePath: string, phasePath: string): string {
  if (!hasNativeContextBlocks(content)
    || hasLegacyContextShape(content)
    || (content.includes('## Legacy Context Notes') && !extractLegacyContextNotes(content))) {
    content = renderContextWithLegacyNotes(content);
  }
  let updated = replaceOrInsertSection(content, 'OpenSpec Source', contextHandoff.trimEnd());
  updated = replaceOrInsertTaggedBlock(updated, 'domain', renderContextDomain(changePath, phasePath));
  updated = replaceOrInsertTaggedBlock(updated, 'decisions', renderContextDecisions(target, changePath));
  updated = replaceOrInsertTaggedBlock(updated, 'specifics', renderContextSpecifics(contextHandoff));
  updated = replaceOrInsertTaggedBlock(updated, 'canonical_refs', renderContextCanonicalRefs(changePath));
  updated = replaceListValue(updated, 'User goal', `Start GSD execution phase for ${changePath}.`);
  updated = replaceListValue(updated, 'Trigger', 'agent-fabric handoff start');
  updated = replaceListValue(updated, 'OpenSpec change', changePath);
  updated = replaceListValue(updated, 'Target project', 'workflow planning');
  updated = replaceListValue(updated, 'Project', 'workflow planning');
  updated = replaceListValue(updated, 'Write scope', `${phasePath}/**`);
  updated = replaceListValue(updated, 'Protected scope', 'packages/** business code');
  return ensureTrailingNewline(updated);
}

function renderContextAppend(target: string, contextHandoff: string, changePath: string, phasePath: string): string {
  const content = hydrateContextContent('# Context\n', target, contextHandoff, changePath, phasePath);
  return content.replace(/^# Context\n+/, '').trimEnd();
}

function renderContextFallbackTemplate(): string {
  return '# Context\n\n## Request\n\n- User goal:\n- Trigger:\n- Date:\n\n<domain>\n\n## Phase Boundary\n\n- OpenSpec change:\n- Target project:\n- Write scope:\n- Protected scope:\n\n</domain>\n\n<decisions>\n\n## Decision Context\n\n- **D-GOV-01:** Applies to generator capability governance:\n- **D-GOV-02:** Source decision change:\n- **D-GOV-03:** Decision status:\n- **D-GOV-04:** Candidate capability:\n- **D-GOV-05:** Problem-space category:\n- **D-GOV-06:** Open `unclassified` findings:\n- **D-GOV-07:** Allowed implementation claim:\n- **D-GOV-08:** Forbidden implementation claim:\n- **D-GOV-09:** Promotion evidence required:\n\n</decisions>\n\n<specifics>\n\n## OpenSpec Source\n\n- OpenSpec change:\n- OpenSpec proposal:\n- OpenSpec design:\n- OpenSpec specs:\n- OpenSpec tasks:\n\n## Source Artifacts\n\n- Project docs:\n- Agent registry entry:\n- Evidence or baseline inputs:\n\n</specifics>\n\n<canonical_refs>\n\n## Canonical References\n\n- OpenSpec proposal:\n- OpenSpec design:\n- OpenSpec tasks:\n- Relevant architecture docs:\n\n</canonical_refs>\n\n## Assumptions\n\n-\n\n## Constraints\n\n-\n';
}

function hasNativeContextBlocks(content: string): boolean {
  return ['domain', 'decisions', 'specifics', 'canonical_refs'].every((tag) => content.includes(`<${tag}>`) && content.includes(`</${tag}>`));
}

function hasLegacyContextShape(content: string): boolean {
  return content.includes('## Target Projects');
}

function renderContextWithLegacyNotes(content: string): string {
  const legacyContent = extractLegacyContextNotes(content);
  if (!legacyContent) return renderContextFallbackTemplate();
  return `${renderContextFallbackTemplate().trimEnd()}\n\n## Legacy Context Notes\n\n${legacyContent}\n`;
}

function extractLegacyContextNotes(content: string): string {
  let notes = content.replace(/^# .+\n+/, '');
  for (const tag of ['domain', 'decisions', 'specifics', 'canonical_refs']) {
    notes = notes.replace(new RegExp(`<${escapeRegExp(tag)}>[\\s\\S]*?</${escapeRegExp(tag)}>`, 'gm'), '');
  }
  for (const heading of ['Request', 'OpenSpec Source', 'Source Artifacts', 'Target Projects', 'Assumptions', 'Constraints']) {
    notes = notes.replace(new RegExp(`^## ${escapeRegExp(heading)}\\n[\\s\\S]*?(?=\\n## |$)`, 'gm'), '');
  }
  notes = notes.replace(/^## Legacy Context Notes\s*$/gm, '');
  for (const label of [
    'User goal',
    'Trigger',
    'Date',
    'OpenSpec change',
    'OpenSpec proposal',
    'OpenSpec design',
    'OpenSpec specs',
    'OpenSpec tasks',
    'Project docs',
    'Agent registry entry',
    'Evidence or baseline inputs',
    'Project',
    'Target project',
    'Write scope',
    'Protected scope',
  ]) {
    notes = notes.replace(new RegExp(`^- ${escapeRegExp(label)}:.*$`, 'gm'), '');
  }
  notes = notes.replace(/^-\s*$/gm, '');
  notes = notes.replace(/\n{3,}/g, '\n\n').trim();
  return notes;
}

function renderOpenSpecHandoffFile(target: string, change: string, phase: string, changePath: string, phasePath: string): string {
  const template = renderTemplateOrFallback(target, 'OPEN_SPEC_HANDOFF.md', '# OpenSpec Handoff\n\n## Source Contract\n\n- Change:\n- Proposal:\n- Design:\n- Specs:\n- Tasks:\n- GSD phase:\n- Completion check:\n\n## Guardrail Source\n\n- OpenSpec guardrails: openspec/changes/<change-id>/tasks.md#change-guardrails\n- GSD must execute and verify these guardrails, not redefine them.\n\n## Change Loop Source\n\n- OpenSpec loop source: openspec/changes/<change-id>/tasks.md\n- Required loop sections: Change Guardrails, Characterize, Select, Contract, Implementation, Verification, and Architecture Drift Check.\n- GSD must map execution and evidence to the loop source, not redefine it.\n\n## Decision Governance Source\n\n- Decision Context is carried by `CONTEXT.md` `<decisions>` so GSD plan coverage gates can verify decision and capability coverage.\n- If this change modifies `packages/project-generator/**` or claims generator capability, visual-fidelity, or mismatch improvement, GSD must read `CONTEXT.md` `<decisions>` before planning implementation work.\n- GSD must preserve the recorded decision status: `selected`, `provisional`, `no-selection`, or `not-applicable`.\n- GSD must not convert `provisional` implementation success into capability promotion.\n- GSD must verify open `unclassified` findings are preserved, explicitly scoped out, or resolved with evidence.\n- GSD must not hard-code any prior decision change as a universal prerequisite; concrete decision changes are consumed only when the current change declares them.\n\n## Tool Boundary\n\n- OpenSpec owns durable requirements and acceptance facts.\n- GSD owns execution plan, execution state, verification evidence, and summary.\n- Agent Fabric owns bridge validation and drift checks.\n\n## Required GSD Action\n\nGenerate or update a GSD-native `PLAN.md` from this handoff context.\nDo not copy OpenSpec checkbox tasks as GSD requirements.\nDo not mark OpenSpec tasks complete before matching evidence exists.\n\n## Completion Gate\n\nRun:\n\n```bash\nagent-fabric handoff complete --target . --change <change-id> --phase <phase-id> --check\n```\n');
  return hydrateOpenSpecHandoffContent(template, change, phase, changePath, phasePath);
}

function hydrateOpenSpecHandoffContent(content: string, change: string, phase: string, changePath: string, phasePath: string): string {
  let updated = replaceOrInsertSection(content, 'Source Contract', renderOpenSpecSourceContract(change, phase, changePath, phasePath));
  updated = replaceOrInsertSection(updated, 'Guardrail Source', renderOpenSpecGuardrailSource(changePath));
  updated = replaceOrInsertSection(updated, 'Change Loop Source', renderOpenSpecChangeLoopSource(changePath));
  updated = replaceOrInsertSection(updated, 'Decision Governance Source', renderOpenSpecDecisionGovernanceSource());
  updated = replaceOrInsertSection(updated, 'Tool Boundary', renderOpenSpecToolBoundary());
  updated = replaceOrInsertSection(updated, 'Required GSD Action', renderOpenSpecRequiredGsdAction(change, phase));
  updated = replaceOrInsertSection(updated, 'Completion Gate', renderOpenSpecCompletionGate(change, phase));
  updated = replaceOrInsertSectionAfter(updated, 'Archive Trigger', 'Completion Gate', renderOpenSpecArchiveTrigger(change, phase));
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

function replaceOrInsertSectionAfter(content: string, heading: string, afterHeading: string, sectionContent: string): string {
  const withoutExisting = removeSection(content, heading);
  const normalizedSectionContent = stripSectionHeading(sectionContent, heading);
  const section = `## ${heading}\n\n${normalizedSectionContent.trimEnd()}\n`;
  const afterRange = findSectionRange(withoutExisting, afterHeading);
  if (!afterRange) return replaceOrInsertSection(withoutExisting, heading, sectionContent);
  return ensureTrailingNewline(`${withoutExisting.slice(0, afterRange.end).trimEnd()}\n\n${section.trimEnd()}\n${withoutExisting.slice(afterRange.end).trimEnd()}`);
}

function removeSection(content: string, heading: string): string {
  const range = findSectionRange(content, heading);
  if (!range) return ensureTrailingNewline(content);
  return ensureTrailingNewline(`${content.slice(0, range.start)}${content.slice(range.end)}`.replace(/\n{3,}/g, '\n\n'));
}

function sectionAppearsBefore(content: string, firstHeading: string, secondHeading: string): boolean {
  const firstIndex = content.indexOf(`## ${firstHeading}`);
  const secondIndex = content.indexOf(`## ${secondHeading}`);
  return firstIndex >= 0 && secondIndex >= 0 && firstIndex < secondIndex;
}

function findSectionRange(content: string, heading: string): { start: number; end: number } | null {
  const headingNeedle = `## ${heading}`;
  const headingIndex = content.indexOf(headingNeedle);
  if (headingIndex < 0) return null;
  const start = headingIndex > 0 && content[headingIndex - 1] === '\n' ? headingIndex - 1 : headingIndex;
  const nextHeadingIndex = content.indexOf('\n## ', headingIndex + headingNeedle.length);
  return { start, end: nextHeadingIndex < 0 ? content.length : nextHeadingIndex };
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

function updatePlanningStateStarted(target: string, change: string, phase: string, report: DoctorReport): void {
  const path = '.planning/STATE.md';
  const absolutePath = join(target, path);
  const existing = existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '# State\n';
  const currentStatus = extractStateLine(existing, 'Status');
  if (currentStatus === `handoff completed for ${change}`) {
    report.ok.push(path);
    return;
  }
  updatePlanningState(target, change, phase, report, `handoff started for ${change}`);
}

function updatePlanningState(target: string, change: string, phase: string, report: DoctorReport, status: string): void {
  const path = '.planning/STATE.md';
  const absolutePath = join(target, path);
  const existing = existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '# State\n';
  const content = renderPlanningState(existing, change, phase, status);
  if (content !== existing) {
    writeFileSync(absolutePath, ensureTrailingNewline(content));
    report.ok.push(`UPDATED ${path}`);
  } else {
    report.ok.push(path);
  }
}

function updatePlanningStateArchived(target: string, change: string, phase: string, archivePath: string, report: DoctorReport): void {
  const path = '.planning/STATE.md';
  const absolutePath = join(target, path);
  const existing = existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '# State\n';
  const content = renderArchivedPlanningState(existing, change, phase, archivePath);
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
  if (renderPlanningState(existing, change, phase, `handoff started for ${change}`) !== existing) {
    report.ok.push(`WOULD_UPDATE ${path}`);
    return;
  }
  report.ok.push(path);
}

function checkPlanningStateArchived(target: string, change: string, phase: string, archivePath: string, report: DoctorReport): void {
  const path = '.planning/STATE.md';
  const absolutePath = join(target, path);
  const existing = existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : '# State\n';
  if (renderArchivedPlanningState(existing, change, phase, archivePath) !== existing) {
    report.ok.push(`WOULD_UPDATE ${path}`);
    return;
  }
  report.ok.push(path);
}

function renderPlanningState(existing: string, change: string, phase: string, status: string): string {
  let content = existing;
  content = upsertStateLine(content, 'OpenSpec Change', change);
  content = upsertStateLine(content, 'GSD Phase', phase);
  content = upsertStateLine(content, 'Status', status);
  return ensureTrailingNewline(content);
}

function renderArchivedPlanningState(existing: string, change: string, phase: string, archivePath: string): string {
  let content = existing;
  content = upsertStateLine(content, 'OpenSpec Change', 'none');
  content = upsertStateLine(content, 'Last Archived Change', archivePath);
  content = upsertStateLine(content, 'Status', `archived ${change}`);
  content = upsertStateLine(content, 'GSD Phase', phase);
  return ensureTrailingNewline(content);
}

function extractStateLine(content: string, label: string): string | null {
  const pattern = new RegExp(`^- \\*\\*${escapeRegExp(label)}:\\*\\*\\s*(.*)$`, 'm');
  const value = pattern.exec(content)?.[1]?.trim();
  return value ? value : null;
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
  return `## OpenSpec Source\n\n- OpenSpec change: ${changePath}\n- OpenSpec proposal: ${changePath}/proposal.md\n- OpenSpec design: ${changePath}/design.md\n- OpenSpec specs: ${changePath}/specs/\n- OpenSpec tasks: ${changePath}/tasks.md\n`;
}

function renderOpenSpecHandoff(change: string, phase: string, changePath: string, phasePath: string): string {
  return `## Source Contract

${renderOpenSpecSourceContract(change, phase, changePath, phasePath)}

## Guardrail Source

${renderOpenSpecGuardrailSource(changePath)}

## Change Loop Source

${renderOpenSpecChangeLoopSource(changePath)}

## Decision Governance Source

${renderOpenSpecDecisionGovernanceSource()}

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

function renderOpenSpecChangeLoopSource(changePath: string): string {
  return `- OpenSpec loop source: ${changePath}/tasks.md
- Required loop sections: Change Guardrails, Characterize, Select, Contract, Implementation, Verification, and Architecture Drift Check.
- GSD must map execution and evidence to the loop source, not redefine it.`;
}

function renderOpenSpecDecisionGovernanceSource(): string {
  return `- Decision Context is carried by \`CONTEXT.md\` \`<decisions>\` so GSD plan coverage gates can verify decision and capability coverage.
- If this change modifies \`packages/project-generator/**\` or claims generator capability, visual-fidelity, or mismatch improvement, GSD must read \`CONTEXT.md\` \`<decisions>\` before planning implementation work.
- GSD must preserve the recorded decision status: \`selected\`, \`provisional\`, \`no-selection\`, or \`not-applicable\`.
- GSD must not convert \`provisional\` implementation success into capability promotion.
- GSD must verify open \`unclassified\` findings are preserved, explicitly scoped out, or resolved with evidence.
- GSD must not hard-code any prior decision change as a universal prerequisite; concrete decision changes are consumed only when the current change declares them.`;
}

function renderOpenSpecToolBoundary(): string {
  return `- OpenSpec owns durable requirements and acceptance facts.
- GSD owns execution plan, execution state, verification evidence, and summary.
- Agent Fabric owns bridge validation and drift checks.`;
}

function renderOpenSpecRequiredGsdAction(change: string, phase: string): string {
  return `Generate or update a GSD-native \`PLAN.md\` from this handoff context.
Do not copy OpenSpec checkbox tasks as GSD requirements.
Do not mark OpenSpec tasks complete before matching evidence exists.
Run \`agent-fabric handoff ready --target . --change ${change} --phase ${phase} --check\` before executing the plan; route back to GSD planning or review if it fails.`;
}

function renderOpenSpecCompletionGate(change: string, phase: string): string {
  return `Run:

\`\`\`bash
agent-fabric handoff complete --target . --change ${change} --phase ${phase} --check
agent-fabric handoff complete --target . --change ${change} --phase ${phase} --write
\`\`\``;
}

function renderOpenSpecArchiveTrigger(change: string, phase: string): string {
  return `- Archive requires explicit user intent such as \`归档 ${change}\`, \`正式归档 ${change}\`, or \`archive ${change}\`.
- \`Advance\` and \`handoff complete\` must not automatically archive; after completion they may only report \`ready-to-archive\` and ask for confirmation.
- After OpenSpec archive completes, run \`agent-fabric handoff archive --target . --change ${change} --phase ${phase} --archive <archive-path> --write\` with the relative archive path to clear the active change and record the archive location.
- OpenSpec archive moves accepted change facts into spec history; GSD phase artifacts remain under \`.planning/phases/${phase}\` as execution history unless a separate GSD archive policy exists.`;
}

function renderContextDomain(changePath: string, phasePath: string): string {
  return `## Phase Boundary

- OpenSpec change: ${changePath}
- Target project: workflow planning
- Write scope: ${phasePath}/**
- Protected scope: packages/** business code`;
}

function renderContextDecisions(target: string, changePath: string): string {
  const proposalPath = join(target, `${changePath}/proposal.md`);
  const proposal = existsSync(proposalPath) ? readFileSync(proposalPath, 'utf8') : '';
  const decisionContext = extractMarkdownSection(proposal, 'Decision Context');

  const applies = extractListValue(decisionContext, 'Applies to generator capability governance') ?? 'no';
  const sourceDecision = extractListValue(decisionContext, 'Source decision change') ?? 'not-applicable';
  const status = extractListValue(decisionContext, 'Decision status') ?? 'not-applicable';
  const candidate = extractListValue(decisionContext, 'Candidate capability') ?? 'not-applicable';
  const category = extractListValue(decisionContext, 'Problem-space category') ?? 'not-applicable';
  const unclassified = extractListValue(decisionContext, 'Open `unclassified` findings') ?? 'not-applicable';
  const allowedClaim = extractListValue(decisionContext, 'Allowed implementation claim') ?? 'not-applicable';
  const forbiddenClaim = extractListValue(decisionContext, 'Forbidden implementation claim') ?? 'not-applicable';
  const promotionEvidence = extractListValue(decisionContext, 'Promotion evidence required') ?? 'not-applicable';

  const proposalDecisionContext = decisionContext.trim()
    ? `\n\n### Proposal Decision Context\n\n${decisionContext.trimEnd()}`
    : '\n\n### Proposal Decision Context\n\n- Decision status: not-applicable\n- Reason: no `proposal.md#decision-context` section was present when handoff was created.';

  return `## Decision Context

- **D-GOV-01:** Applies to generator capability governance: ${applies}
- **D-GOV-02:** Source decision change: ${sourceDecision}
- **D-GOV-03:** Decision status: ${status}
- **D-GOV-04:** Candidate capability: ${candidate}
- **D-GOV-05:** Problem-space category: ${category}
- **D-GOV-06:** Open \`unclassified\` findings: ${unclassified}
- **D-GOV-07:** Allowed implementation claim: ${allowedClaim}
- **D-GOV-08:** Forbidden implementation claim: ${forbiddenClaim}
- **D-GOV-09:** Promotion evidence required: ${promotionEvidence}${proposalDecisionContext}`;
}

function renderContextSpecifics(contextHandoff: string): string {
  return `${contextHandoff.trimEnd()}

## Source Artifacts

- Project docs:
- Agent registry entry:
- Evidence or baseline inputs:`;
}

function renderContextCanonicalRefs(changePath: string): string {
  return `## Canonical References

- OpenSpec proposal: ${changePath}/proposal.md
- OpenSpec design: ${changePath}/design.md
- OpenSpec tasks: ${changePath}/tasks.md
- Relevant architecture docs:`;
}

function replaceOrInsertTaggedBlock(content: string, tag: string, blockContent: string): string {
  const block = `<${tag}>\n\n${blockContent.trimEnd()}\n\n</${tag}>`;
  const pattern = new RegExp(`<${escapeRegExp(tag)}>[\\s\\S]*?</${escapeRegExp(tag)}>`, 'm');
  if (pattern.test(content)) return ensureTrailingNewline(content.replace(pattern, block));
  const titleMatch = /^# .+\n/.exec(content);
  if (!titleMatch) return ensureTrailingNewline(`${block}\n\n${content.trimEnd()}\n`);
  return ensureTrailingNewline(`${titleMatch[0]}\n${block}\n\n${content.slice(titleMatch[0].length).trimStart()}`);
}

function extractMarkdownSection(content: string, heading: string): string {
  const pattern = new RegExp(`(?:^|\\n)## ${escapeRegExp(heading)}\\s*\\n([\\s\\S]*?)(?=\\n## |$)`);
  return pattern.exec(content)?.[1]?.trim() ?? '';
}

function extractListValue(content: string, label: string): string | null {
  const pattern = new RegExp(`^- ${escapeRegExp(label)}:\\s*(.*)$`, 'm');
  const value = pattern.exec(content)?.[1]?.trim();
  return value ? value : null;
}
