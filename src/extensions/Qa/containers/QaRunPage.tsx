// A tester's QA run (qa.evoke.black's /runs/:id), Typeform-style: one case at
// a time, Pass / Fail / Blocked / Skip on A–D, a note (saved as you type), a
// severity on a fail, screenshots and videos, every question at a glance, bugs
// and ideas outside the checklist, and a finish screen to submit. Ported from
// QaFlow.tsx with the same timings (380 ms auto-advance, 700 ms note save).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CameraIcon,
  ChatBubbleLeftEllipsisIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ForwardIcon,
  LightBulbIcon,
  Squares2X2Icon,
  TrashIcon,
  XCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { CheckCircleIcon as CheckSolid, XCircleIcon as XSolid, ExclamationTriangleIcon as WarnSolid, ForwardIcon as ForwardSolid } from '@heroicons/react/24/solid';
import { Avatar } from '~/common/components/ui';
import { SelectMenu } from '~/common/components/ui/menus';
import Spinner from '~/common/components/Spinner';
import { cn } from '~/common/utils/cn';
import { useAppSelector } from '~/hooks/useAppSelector';
import { qaApi, qaCalls, useRunQuery } from '../qa.api';
import type { Attachment, Build, Case, Feedback, FeedbackKind, Result, ResultStatus, Run, Section, Severity } from '../lib/types';
import { AttachmentThumbs, formatWhen, GROUP_COLORS, Inline, KindTag, ProgressBar, qaPath, QA_COLORS, RESULT_STYLE, SeverityTag } from '../components/ui';
import { runKey } from './QaBuildPage';
import { useAppDispatch } from '~/hooks/useAppDispatch';

const SEVERITIES: Severity[] = ['urgent', 'high', 'medium', 'low'];
const OPTIONS: { status: ResultStatus; key: string; label: string; hint: string; Icon: typeof CheckCircleIcon; Solid: typeof CheckSolid; color: string; tint: string }[] = [
  { status: 'pass', key: 'A', label: 'Pass', hint: 'It did what it should', Icon: CheckCircleIcon, Solid: CheckSolid, color: QA_COLORS.pass, tint: 'bg-[#00c875]/10' },
  { status: 'fail', key: 'B', label: 'Fail', hint: "It didn't, or something was wrong", Icon: XCircleIcon, Solid: XSolid, color: QA_COLORS.fail, tint: 'bg-[#e2445c]/10' },
  { status: 'blocked', key: 'C', label: 'Blocked', hint: "I couldn't test it", Icon: ExclamationTriangleIcon, Solid: WarnSolid, color: '#d98a1c', tint: 'bg-[#fdab3d]/15' },
  { status: 'skip', key: 'D', label: 'Skip', hint: 'Not for this round', Icon: ForwardIcon, Solid: ForwardSolid, color: '#8a8a8a', tint: 'bg-bg-overlay' },
];

type View = 'question' | 'list' | 'done';
type Calls = ReturnType<typeof qaCalls>;

/** Saves in the background and says so: "Saving…", "All changes saved", or an error. */
function useSaver() {
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (work: () => Promise<unknown>) => {
    setPending((n) => n + 1);
    try {
      await work();
      setError(null);
    } catch (e) {
      setError((e as Error).message || 'Not saved');
    } finally {
      setPending((n) => n - 1);
    }
  }, []);
  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);
  return { run, pending, error };
}

export default function QaRunPage() {
  const { workspaceId = '', runId = '' } = useParams<{ workspaceId: string; runId: string }>();
  const { data, isLoading, isError } = useRunQuery({ workspaceId, id: runId });
  if (isLoading || (!data && !isError))
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="md" className="text-primary" />
      </div>
    );
  if (!data)
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-sm font-semibold text-base">This QA run isn't here</p>
        <Link to={qaPath(workspaceId)} className="mt-2 inline-block text-sm text-primary hover:underline">
          Back to QA
        </Link>
      </div>
    );
  return <QaFlow key={data.run.id} workspaceId={workspaceId} {...data} />;
}

function QaFlow({ workspaceId, run, build, sections, cases, results, feedback: initialFeedback, attachments: initialFiles }: { workspaceId: string; run: Run; build: Build & { slug: string }; sections: Section[]; cases: Case[]; results: Result[]; feedback: Feedback[]; attachments: Attachment[] }) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => (s as unknown as { auth: { accessToken: string | null } }).auth.accessToken);
  const calls = useMemo(() => qaCalls(workspaceId, token), [workspaceId, token]);
  const saver = useSaver();
  const [local, setLocal] = useState(() => new Map(results.map((r) => [r.case_id, r])));
  const [files, setFiles] = useState(initialFiles);
  const [feedback, setFeedback] = useState(initialFeedback);
  const firstOpen = useMemo(() => {
    const i = cases.findIndex((c) => !local.has(c.id));
    return i === -1 ? 0 : i;
    // Only on first render: resume where the tester stopped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [index, setIndex] = useState(firstOpen);
  const [dir, setDir] = useState<'up' | 'down'>('down');
  const [view, setView] = useState<View>(() => (results.length >= cases.length && cases.length > 0 ? 'done' : 'question'));
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  // Remember this run on this browser, so the build page offers "Continue".
  useEffect(() => {
    try {
      localStorage.setItem(runKey(build.id), run.id);
    } catch {
      /* private mode */
    }
  }, [build.id, run.id]);
  // The build page and board read fresh counts when you leave.
  useEffect(() => () => void dispatch(qaApi.util.invalidateTags(['Build', 'Builds'])), [dispatch]);

  const sectionIndex = useMemo(() => new Map(sections.map((s, i) => [s.id, i])), [sections]);
  const counts = useMemo(() => {
    const c = { pass: 0, fail: 0, blocked: 0, skip: 0 };
    for (const r of local.values()) c[r.status] += 1;
    return c;
  }, [local]);
  const answered = local.size;

  const go = useCallback(
    (next: number) => {
      if (next >= cases.length) return setView('done');
      if (next < 0) return;
      setDir(next >= index ? 'down' : 'up');
      setIndex(next);
      setView('question');
    },
    [cases.length, index]
  );

  const localRef = useRef(local);
  localRef.current = local;
  const saveResult = useCallback(
    (caseId: string, patch: { status?: ResultStatus | null; note?: string; severity?: Severity | null }) => {
      const prev = localRef.current;
      const cur = prev.get(caseId);
      const next = new Map(prev);
      if (patch.status === null) next.delete(caseId);
      else {
        const status = patch.status ?? cur?.status;
        if (!status) return;
        next.set(caseId, { run_id: run.id, case_id: caseId, status, note: patch.note ?? cur?.note ?? '', severity: patch.severity !== undefined ? patch.severity : (cur?.severity ?? null), updated_at: new Date().toISOString() });
      }
      localRef.current = next;
      setLocal(next);
      const r = next.get(caseId);
      void saver.run(() => calls.setResult(run.id, caseId, { status: patch.status === null ? null : r!.status, note: r?.note, severity: r?.severity ?? null }));
    },
    [run.id, saver, calls]
  );

  const upload = useCallback(
    async (picked: File[], target: { caseId?: string; feedbackId?: string }, onBusy: (s: string | null) => void, onError: (s: string | null) => void) => {
      onError(null);
      for (const [i, file] of picked.entries()) {
        try {
          onBusy(`Uploading ${i + 1} of ${picked.length}…`);
          const att = await calls.upload(run.id, file, target);
          setFiles((f) => [...f, att]);
        } catch (err) {
          onError((err as Error).message || 'Upload failed');
        }
      }
      onBusy(null);
    },
    [calls, run.id]
  );
  const removeFile = useCallback(
    (id: string) => {
      setFiles((f) => f.filter((x) => x.id !== id));
      void saver.run(() => calls.deleteAttachment(id));
    },
    [calls, saver]
  );

  const current = cases[index];
  const currentSection = sections.find((s) => s.id === current?.section_id);
  const color = GROUP_COLORS[((currentSection && sectionIndex.get(currentSection.id)) ?? 0) % GROUP_COLORS.length]!;

  return (
    <div className="flex min-h-full flex-col bg-bg-surface">
      {/* Top bar: progress, save state, tools */}
      <div className="sticky top-0 z-10 border-b border-border bg-bg-surface/95 backdrop-blur">
        <div className="h-1 bg-bg-sunken">
          <div className="h-full bg-primary transition-all duration-500" style={{ width: `${cases.length ? (answered / cases.length) * 100 : 0}%` }} />
        </div>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link to={qaPath(workspaceId, `/b/${build.slug}`)} className="grid h-9 w-9 place-items-center rounded-lg border border-border text-subtle hover:text-base" aria-label="Back to the build">
              <ArrowLeftIcon className="h-4 w-4" />
            </Link>
            <Avatar name={run.tester} size={32} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-base">
                {run.tester} · {build.app} {build.version} ({build.build_number})
              </p>
              <p className="text-xs text-subtle">
                {answered} of {cases.length} answered ·{' '}
                {saver.error ? <span className="font-semibold text-danger">Not saved: {saver.error}</span> : saver.pending ? <span>Saving…</span> : <span className="text-success">All changes saved</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ToolButton onClick={() => setView(view === 'list' ? 'question' : 'list')} active={view === 'list'} Icon={Squares2X2Icon} label="All questions" />
            <ToolButton onClick={() => setFeedbackOpen(true)} Icon={ChatBubbleLeftEllipsisIcon} label="Report a bug or idea" />
            <ToolButton onClick={() => setView('done')} active={view === 'done'} Icon={CheckCircleIcon} label="Finish" />
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col">
        {view === 'question' && current ? (
          <Question
            key={current.id}
            dir={dir}
            c={current}
            section={currentSection}
            color={color}
            number={index + 1}
            total={cases.length}
            result={local.get(current.id) ?? null}
            files={files.filter((a) => a.case_id === current.id)}
            onSave={(patch) => saveResult(current.id, patch)}
            onNext={() => go(index + 1)}
            onPrev={() => go(index - 1)}
            onUpload={(picked, busy, error) => void upload(picked, { caseId: current.id }, busy, error)}
            onRemoveFile={removeFile}
          />
        ) : null}
        {view === 'list' ? <QuestionList sections={sections} cases={cases} results={local} onOpen={(i) => go(i)} /> : null}
        {view === 'done' ? (
          <Finish
            workspaceId={workspaceId}
            run={run}
            build={build}
            cases={cases}
            counts={counts}
            answered={answered}
            results={local}
            onReview={(i) => go(i)}
            feedback={feedback}
            files={files}
            calls={calls}
            saver={saver.run}
            onDeleteFeedback={(id) => {
              setFeedback((f) => f.filter((x) => x.id !== id));
              setFiles((f) => f.filter((x) => x.feedback_id !== id));
              void saver.run(() => calls.deleteFeedback(id));
            }}
            onUpload={(picked, feedbackId, busy, error) => void upload(picked, { feedbackId }, busy, error)}
            onRemoveFile={removeFile}
            onDeleted={() => navigate(qaPath(workspaceId, `/b/${build.slug}`))}
          />
        ) : null}
      </div>

      <FeedbackDialog
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        cases={cases}
        defaultCase={view === 'question' ? current?.code : undefined}
        onAdd={async (input) => {
          const id = await calls.addFeedback(run.id, input);
          setFeedback((f) => [{ id, run_id: run.id, kind: input.kind, title: input.title, body: input.body ?? '', severity: input.kind === 'note' ? null : (input.severity ?? null), case_code: input.caseCode?.toUpperCase() || null, created_at: new Date().toISOString() }, ...f]);
        }}
        saver={saver.run}
      />
    </div>
  );
}

function ToolButton({ onClick, Icon, label, active = false }: { onClick: () => void; Icon: typeof CheckCircleIcon; label: string; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn('inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold', active ? 'bg-[#17153b] text-white dark:bg-white dark:text-[#17153b]' : 'border border-border text-base hover:border-primary hover:text-primary')}>
      <Icon className="h-[18px] w-[18px]" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function FileButton({ onPick, busy }: { onPick: (files: File[]) => void; busy: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => input.current?.click()} disabled={Boolean(busy)} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-bg-surface px-3 text-sm font-semibold text-base hover:border-primary hover:text-primary disabled:opacity-60">
        <CameraIcon className="h-4 w-4" />
        {busy ?? 'Add screenshot or video'}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (picked.length) onPick(picked);
        }}
      />
    </>
  );
}

/** One test case, Typeform-style: the step, what should happen, four lettered answers. */
function Question({
  dir,
  c,
  section,
  color,
  number,
  total,
  result,
  files,
  onSave,
  onNext,
  onPrev,
  onUpload,
  onRemoveFile,
}: {
  dir: 'up' | 'down';
  c: Case;
  section: Section | undefined;
  color: string;
  number: number;
  total: number;
  result: Result | null;
  files: Attachment[];
  onSave: (patch: { status?: ResultStatus | null; note?: string; severity?: Severity | null }) => void;
  onNext: () => void;
  onPrev: () => void;
  onUpload: (files: File[], busy: (s: string | null) => void, error: (s: string | null) => void) => void;
  onRemoveFile: (id: string) => void;
}) {
  const [note, setNote] = useState(result?.note ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const needsWhy = result?.status === 'fail' || result?.status === 'blocked';

  const flushNote = useCallback(() => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = null;
    if (result && note !== result.note) onSave({ note });
  }, [note, onSave, result]);

  const choose = useCallback(
    (status: ResultStatus) => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      onSave({ status, note });
      // A pass or a skip needs nothing more: move on, as Typeform does.
      if (status === 'pass' || status === 'skip') advanceTimer.current = setTimeout(onNext, 380);
    },
    [note, onNext, onSave]
  );
  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    },
    []
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('textarea, input, select, [role="dialog"]');
      if (typing) {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          flushNote();
          onNext();
        }
        return;
      }
      const option = OPTIONS.find((o) => o.key.toLowerCase() === e.key.toLowerCase());
      if (option && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        choose(option.status);
      } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        flushNote();
        onNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        flushNote();
        onPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, flushNote, onNext, onPrev]);

  return (
    <div className="relative flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
      <div className={cn('w-full max-w-2xl', dir === 'down' ? 'qa-rise' : 'qa-fall')}>
        {section ? (
          <p className="text-sm font-semibold" style={{ color }}>
            {section.code} · {section.title}
          </p>
        ) : null}
        <div className="mt-3 flex gap-3">
          <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-base font-semibold text-primary">{c.code} →</span>
          <h1 className="text-2xl font-medium leading-snug text-base sm:text-[28px]">
            <Inline text={c.steps} />
          </h1>
        </div>
        <div className="mt-5 rounded-xl bg-bg-overlay/70 px-4 py-3 sm:ml-12">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-subtle">What should happen</p>
          <p className="mt-1 text-[17px] leading-relaxed text-muted">
            <Inline text={c.expected} />
          </p>
        </div>

        <div className="mt-6 grid max-w-md gap-2 sm:ml-12">
          {OPTIONS.map((o) => {
            const on = result?.status === o.status;
            const Ico = on ? o.Solid : o.Icon;
            return (
              <button
                key={o.status}
                type="button"
                onClick={() => (on ? onSave({ status: null }) : choose(o.status))}
                aria-pressed={on}
                className={cn('flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition', on ? o.tint : 'border-border bg-bg-surface hover:border-border-strong')}
                style={on ? { borderColor: o.color } : undefined}
              >
                <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-md border text-xs font-bold', on ? 'bg-bg-surface' : 'border-border text-subtle')} style={on ? { borderColor: o.color, color: o.color } : undefined}>
                  {o.key}
                </span>
                <Ico className="h-5 w-5" style={{ color: on ? o.color : undefined }} />
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold" style={{ color: on ? o.color : undefined }}>
                    {o.label}
                  </span>
                  <span className="block text-xs text-subtle">{o.hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        {result ? (
          <div className="mt-5 space-y-3 sm:ml-12">
            <div>
              <label className="text-sm font-semibold text-base" htmlFor={`note-${c.id}`}>
                {needsWhy ? (result.status === 'fail' ? 'What went wrong?' : 'Why couldn’t you test it?') : 'Anything to add? (optional)'}
              </label>
              <textarea
                id={`note-${c.id}`}
                value={note}
                autoFocus={needsWhy && !note}
                onChange={(e) => {
                  const value = e.target.value;
                  setNote(value);
                  if (noteTimer.current) clearTimeout(noteTimer.current);
                  noteTimer.current = setTimeout(() => onSave({ note: value }), 700);
                }}
                onBlur={flushNote}
                rows={3}
                placeholder={needsWhy ? 'What you did, what you saw, what you expected.' : 'A detail worth knowing'}
                className={cn('mt-1.5 w-full rounded-xl border-2 bg-bg-surface p-3 text-[15px] text-base outline-none focus:border-primary', needsWhy && !note.trim() ? 'border-danger/50' : 'border-border')}
              />
            </div>
            {result.status === 'fail' ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-subtle">How bad?</span>
                {SEVERITIES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onSave({ severity: result.severity === s ? null : s })}
                    className={cn('rounded-full border px-3 py-1 text-xs font-semibold capitalize', result.severity === s ? 'border-[#17153b] bg-[#17153b] text-white dark:border-white dark:bg-white dark:text-[#17153b]' : 'border-border text-base hover:border-border-strong')}
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <FileButton busy={busy} onPick={(picked) => onUpload(picked, setBusy, setUploadError)} />
              {uploadError ? <span className="text-xs text-danger">{uploadError}</span> : null}
            </div>
            <AttachmentThumbs files={files} onRemove={onRemoveFile} />
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  flushNote();
                  onNext();
                }}
                className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-gradient-to-b from-[#378EFF] to-[#0062E1] px-5 text-[15px] font-semibold text-white hover:brightness-105"
              >
                {number === total ? 'Finish' : 'Next'}
                <ArrowDownIcon className="h-4 w-4" />
              </button>
              <span className="text-xs text-subtle">
                or press <b>Enter</b> (⌘ Enter while typing)
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-subtle sm:ml-12">
            Tap an answer, or press <b>A</b>, <b>B</b>, <b>C</b> or <b>D</b>.
          </p>
        )}
      </div>

      <div className="fixed bottom-5 right-5 flex items-center gap-2">
        <span className="mr-1 hidden rounded-lg bg-bg-surface/90 px-2 py-1 text-xs font-semibold text-subtle sm:block">
          {number} / {total}
        </span>
        <button
          type="button"
          onClick={() => {
            flushNote();
            onPrev();
          }}
          disabled={number === 1}
          aria-label="Previous question"
          className="grid h-10 w-10 place-items-center rounded-lg bg-primary text-white disabled:opacity-30"
        >
          <ArrowUpIcon className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => {
            flushNote();
            onNext();
          }}
          aria-label="Next question"
          className="grid h-10 w-10 place-items-center rounded-lg bg-primary text-white"
        >
          <ArrowDownIcon className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  );
}

function QuestionList({ sections, cases, results, onOpen }: { sections: Section[]; cases: Case[]; results: Map<string, Result>; onOpen: (index: number) => void }) {
  const [filter, setFilter] = useState<'all' | 'todo' | 'fail'>('all');
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-base">All questions</h1>
        <div className="flex gap-1">
          {(
            [
              ['all', 'All'],
              ['todo', 'Not answered'],
              ['fail', 'Failed or blocked'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={cn('rounded-full px-3 py-1.5 text-xs font-semibold', filter === k ? 'bg-[#17153b] text-white dark:bg-white dark:text-[#17153b]' : 'border border-border text-subtle hover:text-base')}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-subtle">Tap any question to answer it or change your answer.</p>
      <div className="mt-4 space-y-4">
        {sections.map((s, si) => {
          const rows = cases.map((c, i) => ({ c, i, r: results.get(c.id) })).filter(({ c, r }) => c.section_id === s.id && (filter === 'all' || (filter === 'todo' ? !r : r?.status === 'fail' || r?.status === 'blocked')));
          if (!rows.length) return null;
          const done = cases.filter((c) => c.section_id === s.id && results.has(c.id)).length;
          const total = cases.filter((c) => c.section_id === s.id).length;
          return (
            <section key={s.id} className="overflow-hidden rounded-2xl border border-border">
              <div className="flex items-center justify-between border-l-4 bg-bg-overlay/40 px-4 py-2.5" style={{ borderLeftColor: GROUP_COLORS[si % GROUP_COLORS.length] }}>
                <p className="text-sm font-semibold text-base">
                  {s.code} · {s.title}
                </p>
                <span className="text-xs font-semibold text-subtle">
                  {done}/{total}
                </span>
              </div>
              {rows.map(({ c, i, r }) => (
                <button key={c.id} type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left hover:bg-bg-overlay/50">
                  <span className="w-8 text-xs font-bold text-primary">{c.code}</span>
                  <span className="flex-1 text-sm text-base">
                    <Inline text={c.steps} />
                  </span>
                  <span className={cn('inline-flex h-7 min-w-[84px] items-center justify-center rounded-md px-2 text-xs font-semibold', RESULT_STYLE[r?.status ?? 'none'].bg, RESULT_STYLE[r?.status ?? 'none'].text)}>{RESULT_STYLE[r?.status ?? 'none'].label}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Finish({
  workspaceId,
  run,
  build,
  cases,
  counts,
  answered,
  results,
  onReview,
  feedback,
  files,
  calls,
  saver,
  onDeleteFeedback,
  onUpload,
  onRemoveFile,
  onDeleted,
}: {
  workspaceId: string;
  run: Run;
  build: Build & { slug: string };
  cases: Case[];
  counts: Record<ResultStatus, number>;
  answered: number;
  results: Map<string, Result>;
  onReview: (index: number) => void;
  feedback: Feedback[];
  files: Attachment[];
  calls: Calls;
  saver: (work: () => Promise<unknown>) => Promise<void>;
  onDeleteFeedback: (id: string) => void;
  onUpload: (files: File[], feedbackId: string, busy: (s: string | null) => void, error: (s: string | null) => void) => void;
  onRemoveFile: (id: string) => void;
  onDeleted: () => void;
}) {
  const [notes, setNotes] = useState(run.notes);
  const [finished, setFinished] = useState(Boolean(run.finished_at));
  const left = cases.length - answered;
  const firstLeft = cases.findIndex((c) => !results.has(c.id));
  const missingWhy = cases.filter((c) => {
    const r = results.get(c.id);
    return (r?.status === 'fail' || r?.status === 'blocked') && !r.note.trim();
  });

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <div className="qa-rise rounded-2xl border border-border bg-bg-surface p-6">
        <p className="text-sm font-semibold text-primary">{left === 0 ? 'All questions answered' : `${left} question${left === 1 ? '' : 's'} left`}</p>
        <h1 className="mt-1 text-2xl font-semibold text-base">{finished ? 'Thanks, your QA is in.' : 'Wrap up your QA'}</h1>
        <div className="mt-4">
          <ProgressBar {...counts} total={cases.length} />
          <p className="mt-2 text-sm text-subtle">
            <span style={{ color: QA_COLORS.pass }}>{counts.pass} passed</span> · <span style={{ color: QA_COLORS.fail }}>{counts.fail} failed</span> · <span style={{ color: '#d98a1c' }}>{counts.blocked} blocked</span> · {counts.skip} skipped
          </p>
        </div>
        {left > 0 ? (
          <button type="button" onClick={() => onReview(firstLeft)} className="mt-4 inline-flex h-10 items-center gap-2 rounded-[10px] border border-border px-4 text-sm font-semibold text-base hover:border-primary hover:text-primary">
            Answer the next unanswered question <ArrowDownIcon className="h-4 w-4" />
          </button>
        ) : null}
        {missingWhy.length ? (
          <div className="mt-4 rounded-xl bg-warning/10 p-3 text-sm text-warning">
            <b>Describe what went wrong</b> on {missingWhy.map((c) => c.code).join(', ')}, so it can be fixed:
            <div className="mt-2 flex flex-wrap gap-1.5">
              {missingWhy.map((c) => (
                <button key={c.id} type="button" onClick={() => onReview(cases.indexOf(c))} className="rounded-md bg-bg-surface px-2 py-1 text-xs font-semibold text-base">
                  {c.code}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-border bg-bg-surface p-6">
        <h2 className="text-[15px] font-semibold text-base">Overall, how did this build feel?</h2>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== run.notes && void saver(() => calls.saveRun(run.id, { notes }))}
          rows={3}
          placeholder="Anything the checklist missed, what felt slow, what you liked"
          className="mt-2 w-full rounded-xl border-2 border-border bg-bg-surface p-3 text-[15px] text-base outline-none focus:border-primary"
        />
      </div>

      <div className="rounded-2xl border border-border bg-bg-surface p-6">
        <div className="flex items-center gap-2">
          <LightBulbIcon className="h-5 w-5 text-[#7e3fbf]" />
          <h2 className="text-[15px] font-semibold text-base">Bugs, ideas & notes you reported</h2>
        </div>
        {feedback.length === 0 ? (
          <p className="mt-2 text-sm text-subtle">
            None yet. Use <b>Report a bug or idea</b> at the top any time.
          </p>
        ) : null}
        <div className="mt-3 space-y-3">
          {feedback.map((f) => (
            <FeedbackCard key={f.id} f={f} files={files.filter((a) => a.feedback_id === f.id)} onDelete={() => onDeleteFeedback(f.id)} onUpload={(picked, busy, error) => onUpload(picked, f.id, busy, error)} onRemoveFile={onRemoveFile} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (!window.confirm(`Delete ${run.tester}'s QA on ${build.app} ${build.version} (${build.build_number})? Every answer, note and file in it goes too.`)) return;
            void saver(async () => {
              await calls.deleteRun(run.id);
              try {
                localStorage.removeItem(runKey(build.id));
              } catch {
                /* private mode */
              }
              onDeleted();
            });
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-danger hover:underline"
        >
          <TrashIcon className="h-4 w-4" /> Delete this QA
        </button>
        <div className="flex gap-2">
          <Link to={qaPath(workspaceId, `/b/${build.slug}`)} className="inline-flex h-11 items-center rounded-[12px] border border-border px-4 text-sm font-semibold text-base">
            Back to the build
          </Link>
          <button
            type="button"
            onClick={() => {
              const next = !finished;
              setFinished(next);
              void saver(() => calls.saveRun(run.id, { finished: next }));
            }}
            className={cn('inline-flex h-11 items-center gap-2 rounded-[12px] px-5 text-sm font-semibold', finished ? 'border border-border text-base' : 'text-white')}
            style={finished ? undefined : { background: QA_COLORS.pass }}
          >
            <CheckCircleIcon className="h-[18px] w-[18px]" />
            {finished ? 'Reopen my QA' : 'Submit my QA'}
          </button>
        </div>
      </div>
    </div>
  );
}

function FeedbackCard({ f, files, onDelete, onUpload, onRemoveFile }: { f: Feedback; files: Attachment[]; onDelete: () => void; onUpload: (files: File[], busy: (s: string | null) => void, error: (s: string | null) => void) => void; onRemoveFile: (id: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <KindTag kind={f.kind} />
          <SeverityTag severity={f.severity} />
          {f.case_code ? <span className="text-xs font-semibold text-primary">{f.case_code}</span> : null}
          <span className="text-xs text-subtle">{formatWhen(f.created_at)}</span>
        </div>
        <button type="button" aria-label="Delete" onClick={onDelete} className="text-subtle hover:text-danger">
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1.5 text-sm font-semibold text-base">{f.title}</p>
      {f.body ? <p className="mt-1 whitespace-pre-line text-sm text-muted">{f.body}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <FileButton busy={busy} onPick={(picked) => onUpload(picked, setBusy, setError)} />
        {error ? <span className="text-xs text-danger">{error}</span> : null}
      </div>
      <AttachmentThumbs files={files} onRemove={onRemoveFile} />
    </div>
  );
}

function FeedbackDialog({
  open,
  onClose,
  cases,
  defaultCase,
  onAdd,
  saver,
}: {
  open: boolean;
  onClose: () => void;
  cases: Case[];
  defaultCase: string | undefined;
  onAdd: (input: { kind: FeedbackKind; title: string; body?: string; severity?: Severity | null; caseCode?: string | null }) => Promise<void>;
  saver: (work: () => Promise<unknown>) => Promise<void>;
}) {
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [severity, setSeverity] = useState<Severity | ''>('');
  const [caseCode, setCaseCode] = useState(defaultCase ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setCaseCode(defaultCase ?? '');
  }, [open, defaultCase]);
  const reset = () => {
    setKind('bug');
    setTitle('');
    setBody('');
    setSeverity('');
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <Dialog.Content className="qa-rise fixed left-1/2 top-[12vh] z-50 w-[min(560px,94vw)] -translate-x-1/2 rounded-2xl border border-border bg-bg-surface p-5 shadow-[0_24px_64px_rgba(0,0,0,0.22)] focus:outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-base font-semibold text-base">Report a bug, an idea or a note</Dialog.Title>
            <Dialog.Close aria-label="Close" className="rounded-lg p-1 text-subtle hover:bg-bg-overlay hover:text-base">
              <XMarkIcon className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title.trim() || busy) return;
              setBusy(true);
              await saver(() => onAdd({ kind, title, body, severity: severity || null, caseCode: caseCode || null }));
              setBusy(false);
              reset();
              onClose();
            }}
          >
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['bug', 'Bug', 'Something broke'],
                  ['improvement', 'Idea', 'Could be better'],
                  ['note', 'Note', 'For the team'],
                ] as const
              ).map(([k, l, h]) => (
                <button key={k} type="button" onClick={() => setKind(k)} className={cn('rounded-xl border-2 px-3 py-2 text-left', kind === k ? 'border-primary bg-primary/[0.04]' : 'border-border hover:border-border-strong')}>
                  <span className="block text-sm font-semibold text-base">{l}</span>
                  <span className="block text-xs text-subtle">{h}</span>
                </button>
              ))}
            </div>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'bug' ? 'What broke, and where' : kind === 'improvement' ? 'What could be better' : 'What the team should know'}
              className="h-11 rounded-xl border-2 border-border bg-bg-surface px-3 text-[15px] text-base outline-none focus:border-primary"
            />
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="Details: the steps, what you expected, what happened" className="rounded-xl border-2 border-border bg-bg-surface p-3 text-[15px] text-base outline-none focus:border-primary" />
            <div className="flex flex-wrap items-center gap-2">
              {kind !== 'note' ? (
                <div className="w-40">
                  <SelectMenu ariaLabel="How bad?" value={severity} onChange={(v) => setSeverity(v as Severity | '')} options={[{ value: '', label: 'How bad?' }, ...SEVERITIES.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))]} />
                </div>
              ) : null}
              <div className="w-56">
                <SelectMenu ariaLabel="Related question" value={caseCode} onChange={setCaseCode} options={[{ value: '', label: 'Related question (optional)' }, ...cases.map((c) => ({ value: c.code, label: c.code }))]} />
              </div>
              <button disabled={busy || !title.trim()} className="ml-auto h-10 rounded-[10px] bg-primary px-5 text-sm font-semibold text-white disabled:opacity-40">
                {busy ? 'Saving…' : 'Add'}
              </button>
            </div>
            <p className="text-xs text-subtle">
              You can add screenshots or videos to it from <b>Finish</b> once it's saved.
            </p>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
