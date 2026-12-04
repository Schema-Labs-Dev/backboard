// Ported unchanged from evoke/apps/qa/src/lib/report.ts (qa.evoke.black).
/**
 * A build's QA results as markdown, for people and agents: what failed and
 * why (by severity), what's blocked, bugs and improvements, and what nobody
 * has run yet. Pure, so it's tested under plain Node.
 */
import type { Attachment, Build, Case, Feedback, Result, Run, Section, Severity } from './types';

export function buildSlug(b: Pick<Build, 'app' | 'version' | 'build_number'>) {
  return `${b.app}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + `-${b.version}-${b.build_number}`;
}

const SEVERITY_ORDER: (Severity | null)[] = ['urgent', 'high', 'medium', 'low', null];

export interface ReportInput {
  build: Build;
  sections: Section[];
  cases: Case[];
  runs: Run[];
  results: Result[];
  feedback: Feedback[];
  attachments: Attachment[];
  url: string;
}

export function reportMarkdown({ build, sections, cases, runs, results, feedback, attachments, url }: ReportInput) {
  const runById = new Map(runs.map((r) => [r.id, r]));
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const count = (s: string) => results.filter((r) => r.status === s).length;
  const files = (pred: (a: Attachment) => boolean) => attachments.filter(pred).map((a) => a.url);
  const out: string[] = [];

  out.push(`# QA report: ${build.app} ${build.version} (${build.build_number})`);
  out.push('');
  out.push(`- Dashboard: ${url}`);
  out.push(`- Status: ${build.status.replace('_', ' ')}`);
  const meta = [build.platform, build.api && `API ${build.api}`, build.channel && `channel ${build.channel}`, build.commit_sha && `commit ${build.commit_sha}`].filter(Boolean);
  if (meta.length) out.push(`- Build: ${meta.join(' · ')}`);
  out.push(`- ${cases.length} test cases · ${runs.length} tester${runs.length === 1 ? '' : 's'} · ${count('pass')} passed · ${count('fail')} failed · ${count('blocked')} blocked · ${count('skip')} skipped`);
  const waiting = runs.filter((r) => !r.finished_at);
  out.push(
    `- QA status: ${
      runs.length === 0
        ? 'nobody has tested this build yet'
        : waiting.length === 0
          ? `complete, all ${runs.length} tester${runs.length === 1 ? ' has' : 's have'} finished`
          : `IN PROGRESS, still testing: ${waiting.map((r) => `${r.tester} (${results.filter((x) => x.run_id === r.id).length}/${cases.length})`).join(', ')}. Results may still change.`
    }`,
  );
  out.push('');

  out.push('## Testers');
  if (runs.length === 0) out.push('Nobody has tested this build yet.');
  for (const run of runs) {
    const mine = results.filter((r) => r.run_id === run.id);
    const by = (s: string) => mine.filter((r) => r.status === s).length;
    out.push(
      `- **${run.tester}**${run.device ? ` (${run.device})` : ''}: ${mine.length}/${cases.length} done, ${by('pass')} passed, ${by('fail')} failed, ${by('blocked')} blocked${run.finished_at ? ', finished' : ', in progress'}`,
    );
    if (run.notes.trim()) out.push(`  - Overall notes: ${run.notes.trim().replace(/\n+/g, ' ')}`);
  }
  out.push('');

  // Failures grouped by case, worst severity any tester gave first.
  const failing = cases
    .map((c) => ({ c, rows: results.filter((r) => r.case_id === c.id && r.status === 'fail') }))
    .filter((x) => x.rows.length > 0)
    .map((x) => ({ ...x, worst: SEVERITY_ORDER.findIndex((s) => x.rows.some((r) => r.severity === s)) }))
    .sort((a, b) => a.worst - b.worst || a.c.position - b.c.position);

  out.push('## Needs fixing: failed cases');
  if (failing.length === 0) out.push('No failures reported.');
  for (const { c, rows, worst } of failing) {
    const sev = SEVERITY_ORDER[worst] ?? 'no severity';
    const section = sectionById.get(c.section_id);
    out.push(`### ${c.code} [${sev}] ${section ? `${section.title}: ` : ''}${c.steps}`);
    out.push(`- Expected: ${c.expected}`);
    out.push(`- Failed for ${rows.length} of ${runs.length} tester${runs.length === 1 ? '' : 's'}`);
    for (const r of rows) {
      const run = runById.get(r.run_id);
      out.push(`- ${run?.tester ?? 'Tester'}${run?.device ? ` (${run.device})` : ''}${r.severity ? ` [${r.severity}]` : ''}: ${r.note.trim() || '(no description)'}`);
      for (const f of files((a) => a.run_id === r.run_id && a.case_id === c.id)) out.push(`  - Attachment: ${f}`);
    }
    out.push('');
  }

  const blocked = results.filter((r) => r.status === 'blocked');
  if (blocked.length) {
    out.push('## Blocked (could not be tested)');
    for (const r of blocked) {
      const c = cases.find((x) => x.id === r.case_id);
      out.push(`- ${c?.code} ${c?.steps} — ${runById.get(r.run_id)?.tester}: ${r.note.trim() || '(no reason given)'}`);
    }
    out.push('');
  }

  // Passed, but a tester wrote something: a comment can hide a real problem.
  const passedWithNotes = cases
    .map((c) => ({ c, rows: results.filter((r) => r.case_id === c.id && r.status === 'pass' && r.note.trim()) }))
    .filter((x) => x.rows.length > 0);
  if (passedWithNotes.length) {
    out.push('## Passed, but with comments (check these)');
    for (const { c, rows } of passedWithNotes) {
      out.push(`- **${c.code}** ${c.steps}`);
      for (const r of rows) {
        const run = runById.get(r.run_id);
        out.push(`  - ${run?.tester ?? 'Tester'}${run?.device ? ` (${run.device})` : ''}: ${r.note.trim().replace(/\n+/g, ' ')}`);
        for (const f of files((a) => a.run_id === r.run_id && a.case_id === c.id)) out.push(`    - Attachment: ${f}`);
      }
    }
    out.push('');
  }

  for (const [kind, title] of [['bug', 'Bugs found outside the checklist'], ['improvement', 'Improvements suggested'], ['note', 'Notes']] as const) {
    const items = feedback
      .filter((f) => f.kind === kind)
      .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
    if (!items.length) continue;
    out.push(`## ${title}`);
    for (const f of items) {
      const run = runById.get(f.run_id);
      out.push(`- **${f.title}**${f.severity ? ` [${f.severity}]` : ''}${f.case_code ? ` (related to ${f.case_code})` : ''} — ${run?.tester ?? f.tester ?? 'Tester'}`);
      if (f.body.trim()) out.push(`  - ${f.body.trim().replace(/\n+/g, ' ')}`);
      for (const u of files((a) => a.feedback_id === f.id)) out.push(`  - Attachment: ${u}`);
    }
    out.push('');
  }

  const untested = cases.filter((c) => !results.some((r) => r.case_id === c.id));
  out.push('## Not run by anyone');
  out.push(untested.length ? untested.map((c) => c.code).join(', ') : 'Every case has at least one result.');
  out.push('');
  return out.join('\n');
}

/**
 * The prompt behind "Copy agent prompt": what a developer pastes to an agent
 * to turn a build's QA results into apps/qa/issues.md (and fix prompts). It
 * says where QA stands, so the agent doesn't treat half a round as final.
 */
export function agentPrompt({
  build,
  origin,
  reportUrl,
  cases,
  runs,
  results,
  feedback,
}: {
  build: Pick<Build, 'app' | 'version' | 'build_number'>;
  origin: string;
  /** Backboard: where the report lives (needs the person's token). Defaults to qa.evoke.black's path. */
  reportUrl?: string;
  cases: Pick<Case, 'id'>[];
  runs: Pick<Run, 'id' | 'tester' | 'finished_at'>[];
  results: Pick<Result, 'run_id' | 'status' | 'note'>[];
  feedback: Pick<Feedback, 'id'>[];
}) {
  const slug = buildSlug(build);
  const label = `${build.app} ${build.version} (${build.build_number})`;
  const count = (st: string) => results.filter((r) => r.status === st).length;
  const withComments = results.filter((r) => r.status === 'pass' && r.note.trim()).length;
  const waiting = runs.filter((r) => !r.finished_at);

  const status = runs.length === 0
    ? 'Nobody has tested this build yet, so there is nothing to log. Tell me that and stop.'
    : waiting.length === 0
      ? `QA is complete: all ${runs.length} tester${runs.length === 1 ? ' has' : 's have'} finished (${runs.map((r) => r.tester).join(', ')}).`
      : `QA is NOT finished: ${waiting.map((r) => `${r.tester} (${results.filter((x) => x.run_id === r.id).length} of ${cases.length} answered)`).join(', ')} ${waiting.length === 1 ? 'is' : 'are'} still testing. First tell me who is still testing and ask whether to wait. If I say go ahead, log what is there, mark the build "QA in progress" in issues.md, and note which testers are missing, so it can be updated when they finish.`;

  return [
    `Read apps/qa/qa-template.md, then look at the QA results for ${label} (${reportUrl ?? `${origin}/api/report/${slug}`}${reportUrl ? ', send the header "Authorization: Bearer <your Backboard token>"' : ''}) and add them to apps/qa/issues.md.`,
    '',
    `Where QA stands: ${status}`,
    `So far: ${count('pass')} passed (${withComments} of them with comments), ${count('fail')} failed, ${count('blocked')} blocked, ${feedback.length} bug or improvement report${feedback.length === 1 ? '' : 's'} outside the checklist.`,
    '',
    'For issues.md:',
    '- One structured entry per issue, with a real description of what happened, written from what the tester said and showed (keep their words where they help), the test case, and the tester, with their device.',
    '- Cover every failed and blocked case, and every bug or improvement a tester reported outside the checklist.',
    '- Also check every case that PASSED but has a tester comment. A comment on a pass can hide a real problem or an improvement. List these in a separate section, "Passed, with issues or improvements", with what the tester noticed and whether it needs action.',
    '- Find the likely cause in the code for each issue, and say whether it still happens on the current dev branch.',
    '- Augment the test: for each issue, the extra checks and edge cases around it, and exactly how to re-test it.',
    '- Write a ready-to-use prompt for each issue that I can hand to an agent to fix it.',
    '- If issues.md already has this build, update that section instead of adding another.',
  ].join('\n');
}
