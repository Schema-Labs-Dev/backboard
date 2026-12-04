// One build (qa.evoke.black's /builds/:id): who's testing, what failed and
// why, what passed with comments, bugs and ideas, every result, and the plan.
// Start or continue testing, change the build's status, copy the agent
// prompt, delete a run or the build.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeftIcon, ArrowRightIcon, ClipboardDocumentIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Avatar } from '~/common/components/ui';
import { SelectMenu } from '~/common/components/ui/menus';
import { cn } from '~/common/utils/cn';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import Spinner from '~/common/components/Spinner';
import { useBuildQuery, useDeleteBuildMutation, useDeleteRunMutation, useSetBuildStatusMutation, useStartRunMutation } from '../qa.api';
import type { BuildData, BuildStatus, Result } from '../lib/types';
import { agentPrompt } from '../lib/report';
import { AttachmentThumbs, BUILD_STATUS, formatWhen, GROUP_COLORS, Inline, KindTag, Markdown, ProgressBar, qaPath, QA_COLORS, RESULT_STYLE, SeverityTag } from '../components/ui';

type Tab = 'overview' | 'results' | 'plan';

export const DEVICE_KEY = 'backboard-qa-device';
export const runKey = (buildId: string) => `backboard-qa-run:${buildId}`;
const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};

export default function QaBuildPage() {
  const { workspaceId = '', key = '' } = useParams<{ workspaceId: string; key: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data, isLoading, isError } = useBuildQuery({ workspaceId, key });
  const [setStatus] = useSetBuildStatusMutation();
  const [deleteBuild, { isLoading: deleting }] = useDeleteBuildMutation();
  const tabParam = params.get('tab');
  const tab: Tab = tabParam === 'results' || tabParam === 'plan' ? tabParam : 'overview';

  if (isLoading && !data)
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="md" className="text-primary" />
      </div>
    );
  if (isError || !data)
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-sm font-semibold text-base">This build isn't on the board</p>
        <Link to={qaPath(workspaceId)} className="mt-2 inline-block text-sm text-primary hover:underline">
          Back to QA
        </Link>
      </div>
    );

  const { build, cases, runs, results, feedback } = data;
  const count = (status: string, runId?: string) => results.filter((r) => r.status === status && (!runId || r.run_id === runId)).length;
  const doneFor = (runId: string) => results.filter((r) => r.run_id === runId).length;
  const meta = [build.platform, build.api && `API ${build.api}`, build.channel && `channel ${build.channel}`, build.commit_sha && `commit ${build.commit_sha}`].filter(Boolean);
  const origin = window.location.origin;
  const prompt = agentPrompt({ build, origin, reportUrl: `${origin}/api/v1/workspaces/${workspaceId}/qa/builds/${build.slug}/report`, cases, runs, results, feedback });
  const tabHref = (t: Tab) => (t === 'overview' ? qaPath(workspaceId, `/b/${build.slug}`) : qaPath(workspaceId, `/b/${build.slug}?tab=${t}`));

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-6 py-8">
      <Link to={qaPath(workspaceId)} className="inline-flex items-center gap-1.5 text-sm font-medium text-subtle hover:text-base">
        <ArrowLeftIcon className="h-4 w-4" /> All builds
      </Link>

      <section className="rounded-2xl border border-border bg-bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">{build.app}</span>
            <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.02em] text-base">
              {build.version} <span className="font-medium text-subtle">({build.build_number})</span>
            </h1>
            {meta.length ? <p className="mt-1 text-sm text-subtle">{meta.join(' · ')}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyAgentPrompt prompt={prompt} />
            <div className="w-44">
              <SelectMenu
                ariaLabel="Build status"
                value={build.status}
                onChange={(v) => void setStatus({ workspaceId, id: build.id, status: v as BuildStatus })}
                options={(Object.keys(BUILD_STATUS) as BuildStatus[]).map((s) => ({ value: s, label: BUILD_STATUS[s].label, leading: <span className={cn('h-2 w-2 rounded-full', BUILD_STATUS[s].dot)} /> }))}
              />
            </div>
            <button
              type="button"
              disabled={deleting}
              onClick={async () => {
                if (!window.confirm(`Delete ${build.app} ${build.version} (${build.build_number}) from the board? All its QA runs, results, notes and files go too.`)) return;
                await deleteBuild({ workspaceId, id: build.id }).unwrap().catch(() => undefined);
                navigate(qaPath(workspaceId));
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold text-danger hover:bg-danger/10 disabled:opacity-40"
            >
              <TrashIcon className="h-4 w-4" />
              {deleting ? 'Deleting…' : 'Delete build'}
            </button>
          </div>
        </div>
        <div className="mt-5">
          <StartTesting workspaceId={workspaceId} buildId={build.id} caseCount={cases.length} runs={runs.map((r) => ({ id: r.id, tester: r.tester, done: doneFor(r.id), userId: r.user_id ?? null }))} />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Test cases" value={cases.length} />
          <Stat label="Testers" value={runs.length} />
          <Stat label="Passed" value={count('pass')} color={QA_COLORS.pass} />
          <Stat label="Failed" value={count('fail')} color={QA_COLORS.fail} />
          <Stat label="Bugs & ideas" value={feedback.length} />
        </div>
      </section>

      <nav className="flex gap-1 border-b border-border">
        {(
          [
            ['overview', 'Overview'],
            ['results', 'All results'],
            ['plan', `Test plan (${cases.length})`],
          ] as const
        ).map(([t, label]) => (
          <Link key={t} to={tabHref(t)} className={cn('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold', tab === t ? 'border-primary text-primary' : 'border-transparent text-subtle hover:text-base')}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === 'overview' ? <Overview data={data} workspaceId={workspaceId} count={count} /> : null}
      {tab === 'results' ? <ResultsGrid data={data} workspaceId={workspaceId} /> : null}
      {tab === 'plan' ? <Plan data={data} /> : null}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="rounded-xl bg-bg-overlay/70 p-4">
      <p className="text-xs font-medium text-subtle">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-base" style={color ? { color } : undefined}>
        {value}
      </p>
    </div>
  );
}

/** Copies the build's agent prompt: what a dev pastes to an agent to log the QA results in issues.md. */
function CopyAgentPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(prompt);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch {
          /* clipboard blocked */
        }
      }}
      title="Copies a prompt for your coding agent: log this build's QA results in issues.md, with fix prompts"
      className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-bg-surface px-3 text-xs font-semibold text-base hover:border-primary hover:text-primary"
    >
      <ClipboardDocumentIcon className="h-4 w-4" />
      {copied ? 'Copied: paste it to your agent' : 'Copy agent prompt'}
    </button>
  );
}

/**
 * The one way in: "Start testing" (as you, with your phone remembered), or,
 * when you already have a run on this build, "Continue testing".
 */
function StartTesting({ workspaceId, buildId, runs, caseCount }: { workspaceId: string; buildId: string; runs: { id: string; tester: string; done: number; userId: string | null }[]; caseCount: number }) {
  const me = useAppSelector(selectAuthUser);
  const navigate = useNavigate();
  const [start, { isLoading }] = useStartRunMutation();
  const [open, setOpen] = useState(false);
  const [tester, setTester] = useState('');
  const [device, setDevice] = useState('');
  useEffect(() => {
    setTester(me?.name ?? '');
    setDevice(read(DEVICE_KEY));
  }, [me?.name]);
  // Mine: the run this browser last used, or one I started on any device.
  const mine = runs.find((r) => r.id === read(runKey(buildId))) ?? runs.find((r) => r.userId && r.userId === me?.id) ?? null;

  if (mine && !open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Link to={qaPath(workspaceId, `/r/${mine.id}`)} className="inline-flex h-12 items-center rounded-[12px] bg-gradient-to-b from-[#378EFF] to-[#0062E1] px-6 text-[15px] font-semibold text-white hover:brightness-105">
          Continue testing · {mine.done} of {caseCount} done
        </Link>
        <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-subtle underline-offset-2 hover:text-base hover:underline">
          Not {mine.tester}? Start as someone else
        </button>
      </div>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-12 items-center rounded-[12px] bg-gradient-to-b from-[#378EFF] to-[#0062E1] px-6 text-[15px] font-semibold text-white hover:brightness-105">
        Start testing this build
      </button>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!tester.trim()) return;
        try {
          localStorage.setItem(DEVICE_KEY, device);
        } catch {
          /* private mode */
        }
        const run = await start({ workspaceId, buildId, tester: tester.trim(), device: device.trim() }).unwrap();
        navigate(qaPath(workspaceId, `/r/${run.id}`));
      }}
      className="w-full max-w-xl rounded-2xl border border-primary/30 bg-primary/[0.04] p-4"
    >
      <p className="text-sm font-semibold text-base">Who's testing?</p>
      <p className="text-xs text-subtle">Your name shows next to your results. Your progress saves as you go, so you can stop and come back any time.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input required autoFocus value={tester} onChange={(e) => setTester(e.target.value)} placeholder="Your name" className="h-11 rounded-[10px] border border-border bg-bg-surface px-3 text-sm text-base outline-none focus:border-primary" />
        <input value={device} onChange={(e) => setDevice(e.target.value)} placeholder="Phone (optional), e.g. iPhone 13" className="h-11 rounded-[10px] border border-border bg-bg-surface px-3 text-sm text-base outline-none focus:border-primary" />
        <button disabled={isLoading || !tester.trim()} className="h-11 rounded-[10px] bg-primary px-5 text-sm font-semibold text-white disabled:opacity-50">
          {isLoading ? 'Starting…' : 'Begin'}
        </button>
      </div>
      <button type="button" onClick={() => setOpen(false)} className="mt-2 text-xs text-subtle hover:text-base">
        Cancel
      </button>
    </form>
  );
}

function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-bg-surface p-5">
      <h2 className="text-[15px] font-semibold text-base">{title}</h2>
      {hint ? <p className="text-xs text-subtle">{hint}</p> : null}
      {children}
    </section>
  );
}

function Overview({ data, workspaceId, count }: { data: BuildData; workspaceId: string; count: (s: string, runId?: string) => number }) {
  const { build, cases, runs, results, feedback, attachments } = data;
  const [deleteRun] = useDeleteRunMutation();
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const runById = new Map(runs.map((r) => [r.id, r]));
  const failures = results.filter((r) => r.status === 'fail' || r.status === 'blocked').sort((a, b) => (caseById.get(a.case_id)?.position ?? 0) - (caseById.get(b.case_id)?.position ?? 0));
  const passedWithNotes = cases.map((c) => ({ c, rows: results.filter((r) => r.case_id === c.id && r.status === 'pass' && r.note.trim()) })).filter((x) => x.rows.length > 0);

  return (
    <div className="space-y-5">
      <Panel title="Testers">
        {runs.length === 0 ? (
          <p className="mt-2 text-sm text-subtle">
            Nobody has started yet. Tap <b>Start testing this build</b> above.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-border">
            {runs.map((run) => {
              const pass = count('pass', run.id);
              const fail = count('fail', run.id);
              const blocked = count('blocked', run.id);
              const skip = count('skip', run.id);
              const done = pass + fail + blocked + skip;
              return (
                <div key={run.id} className="flex flex-wrap items-center gap-4 py-3 sm:flex-nowrap">
                  <Avatar name={run.tester} size={36} />
                  <div className="min-w-[160px] flex-1">
                    <p className="text-sm font-semibold text-base">{run.tester}</p>
                    <p className="text-xs text-subtle">
                      {run.device || 'Phone not given'} · started {formatWhen(run.created_at)}
                    </p>
                  </div>
                  <div className="w-full sm:w-64">
                    <ProgressBar pass={pass} fail={fail} blocked={blocked} skip={skip} total={cases.length} />
                    <p className="mt-1 text-xs text-subtle">
                      {done} of {cases.length} · <span style={{ color: QA_COLORS.pass }}>{pass} passed</span> · <span style={{ color: QA_COLORS.fail }}>{fail} failed</span>
                    </p>
                  </div>
                  <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', run.finished_at ? 'bg-success/10 text-success' : 'bg-primary/10 text-primary')}>{run.finished_at ? 'Finished' : 'In progress'}</span>
                  <Link to={qaPath(workspaceId, `/r/${run.id}`)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-base hover:border-primary hover:text-primary">
                    {run.finished_at ? 'View' : 'Continue'} <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${run.tester}'s QA`}
                    title={`Delete ${run.tester}'s QA`}
                    onClick={() => {
                      if (!window.confirm(`Delete ${run.tester}'s QA? Every answer, note and file in it goes too.`)) return;
                      void deleteRun({ workspaceId, id: run.id });
                      try {
                        if (localStorage.getItem(runKey(build.id)) === run.id) localStorage.removeItem(runKey(build.id));
                      } catch {
                        /* private mode */
                      }
                    }}
                    className="grid h-8 w-8 place-items-center rounded-lg text-subtle hover:bg-danger/10 hover:text-danger"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title="What failed, and why">
        {failures.length === 0 ? (
          <p className="mt-2 text-sm text-subtle">Nothing has failed so far.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {failures.map((r) => {
              const c = caseById.get(r.case_id);
              const run = runById.get(r.run_id);
              return (
                <div key={`${r.run_id}:${r.case_id}`} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', RESULT_STYLE[r.status].bg, RESULT_STYLE[r.status].text)}>{RESULT_STYLE[r.status].label}</span>
                    <b className="text-sm text-primary">{c?.code}</b>
                    <span className="text-sm text-base">
                      <Inline text={c?.steps ?? ''} />
                    </span>
                    <SeverityTag severity={r.severity} />
                  </div>
                  <p className="mt-1.5 text-sm text-muted">{r.note || <i className="text-subtle">No description given.</i>}</p>
                  <p className="mt-1 text-xs text-subtle">
                    {run?.tester}
                    {run?.device ? ` · ${run.device}` : ''} · {formatWhen(r.updated_at)}
                  </p>
                  <AttachmentThumbs files={attachments.filter((a) => a.run_id === r.run_id && a.case_id === r.case_id)} />
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {passedWithNotes.length ? (
        <Panel title="Passed, but with comments" hint="These passed, but a tester wrote something. Worth reading: a comment can hide a real problem or a good improvement.">
          <div className="mt-3 space-y-3">
            {passedWithNotes.map(({ c, rows }) => (
              <div key={c.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md px-2 py-0.5 text-xs font-semibold text-white" style={{ background: QA_COLORS.pass }}>
                    Passed
                  </span>
                  <b className="text-sm text-primary">{c.code}</b>
                  <span className="text-sm text-base">
                    <Inline text={c.steps} />
                  </span>
                </div>
                {rows.map((r) => (
                  <div key={r.run_id} className="mt-1.5">
                    <p className="text-sm text-muted">{r.note}</p>
                    <p className="text-xs text-subtle">
                      {runById.get(r.run_id)?.tester}
                      {runById.get(r.run_id)?.device ? ` · ${runById.get(r.run_id)?.device}` : ''}
                    </p>
                    <AttachmentThumbs files={attachments.filter((a) => a.run_id === r.run_id && a.case_id === c.id)} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {feedback.length ? (
        <Panel title="Bugs, ideas & notes">
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {feedback.map((f) => (
              <div key={f.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <KindTag kind={f.kind} />
                  <SeverityTag severity={f.severity} />
                  {f.case_code ? <span className="text-xs font-semibold text-primary">{f.case_code}</span> : null}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-base">{f.title}</p>
                {f.body ? <p className="mt-1 whitespace-pre-line text-sm text-muted">{f.body}</p> : null}
                <p className="mt-1 text-xs text-subtle">
                  {f.tester} · {formatWhen(f.created_at)}
                </p>
                <AttachmentThumbs files={attachments.filter((a) => a.feedback_id === f.id)} />
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

function ResultsGrid({ data, workspaceId }: { data: BuildData; workspaceId: string }) {
  const { sections, cases, runs, results } = data;
  const byRunCase = new Map<string, Result>();
  for (const r of results) byRunCase.set(`${r.run_id}:${r.case_id}`, r);
  if (runs.length === 0) return <p className="rounded-2xl border border-border bg-bg-surface p-5 text-sm text-subtle">No results yet. They appear here as testers work through the plan.</p>;
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
      <p className="px-5 pt-4 text-xs text-subtle">Each column is a tester. Hover a cell to read their note; click a name to open their QA.</p>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-y border-border bg-bg-overlay/50 text-left text-xs text-subtle">
              <th className="w-14 px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Test</th>
              {runs.map((run) => (
                <th key={run.id} className="w-28 px-2 py-2 text-center font-medium">
                  <Link to={qaPath(workspaceId, `/r/${run.id}`)} className="inline-flex flex-col items-center gap-1 hover:text-base">
                    <Avatar name={run.tester} size={22} />
                    <span className="max-w-[96px] truncate">{run.tester}</span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          {sections.map((s, i) => (
            <tbody key={s.id}>
              <tr>
                <td colSpan={2 + runs.length} className="px-3 pb-1.5 pt-4 text-sm font-semibold" style={{ color: GROUP_COLORS[i % GROUP_COLORS.length] }}>
                  {s.code} · {s.title}
                </td>
              </tr>
              {cases
                .filter((c) => c.section_id === s.id)
                .map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="border-l-4 px-3 py-2 text-xs font-semibold text-primary" style={{ borderLeftColor: GROUP_COLORS[i % GROUP_COLORS.length] }}>
                      {c.code}
                    </td>
                    <td className="px-3 py-2 text-base">
                      <Inline text={c.steps} />
                    </td>
                    {runs.map((run) => {
                      const r = byRunCase.get(`${run.id}:${c.id}`);
                      const style = RESULT_STYLE[r?.status ?? 'none'];
                      return (
                        <td key={run.id} className="px-1 py-1" title={r?.note || style.label}>
                          <div className={cn('grid h-8 place-items-center rounded-md text-xs font-semibold', style.bg, style.text)}>{style.label}</div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

function Plan({ data }: { data: BuildData }) {
  const { build, sections, cases } = data;
  return (
    <div className="space-y-4">
      {build.intro || build.info.length ? (
        <section className="rounded-2xl border border-border bg-bg-surface p-5">
          {build.intro ? <Markdown text={build.intro} /> : null}
          <div className="mt-3 space-y-2">
            {build.info.map((info) => (
              <details key={info.title} className="rounded-xl bg-bg-overlay/60 p-3" open={info.title.toLowerCase().includes('before')}>
                <summary className="cursor-pointer text-sm font-semibold text-base">{info.title}</summary>
                <div className="mt-2">
                  <Markdown text={info.body} />
                </div>
              </details>
            ))}
          </div>
        </section>
      ) : null}
      {sections.map((s, i) => (
        <section key={s.id} className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
          <div className="border-l-4 px-5 py-3" style={{ borderLeftColor: GROUP_COLORS[i % GROUP_COLORS.length] }}>
            <h2 className="text-[15px] font-semibold text-base">
              {s.code} · {s.title}
            </h2>
            {s.tags.length ? <p className="text-xs text-subtle">{s.tags.join(' · ')}</p> : null}
          </div>
          <ol className="divide-y divide-border">
            {cases
              .filter((c) => c.section_id === s.id)
              .map((c) => (
                <li key={c.id} className="grid gap-1 px-5 py-3 md:grid-cols-[48px_1fr_1fr] md:gap-4">
                  <span className="text-xs font-bold text-primary">{c.code}</span>
                  <p className="text-sm text-base">
                    <span className="mr-1 text-[11px] font-semibold uppercase text-subtle md:hidden">Do:</span>
                    <Inline text={c.steps} />
                  </p>
                  <p className="text-sm text-muted">
                    <span className="mr-1 text-[11px] font-semibold uppercase md:hidden">Expect:</span>
                    <Inline text={c.expected} />
                  </p>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
