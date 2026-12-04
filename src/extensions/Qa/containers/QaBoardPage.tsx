// The QA board (qa.evoke.black's home): every build under test, by status.
// Click a build to start testing it, or to see who tested it and what failed.
import { Link, useParams } from 'react-router-dom';
import { useState } from 'react';
import { ArrowRightIcon, CheckIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import { Avatar } from '~/common/components/ui';
import { useBuildsQuery } from '../qa.api';
import type { BuildCard, BuildStatus } from '../lib/types';
import { BUILD_STATUS, formatWhen, ProgressBar, qaPath, QA_COLORS } from '../components/ui';

const COLUMNS: BuildStatus[] = ['testing', 'needs_fixes', 'passed', 'released'];

export default function QaBoardPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const { data: builds = [], isLoading } = useBuildsQuery(workspaceId);

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-base">QA</h1>
          <p className="mt-1 text-sm text-subtle">Every build under test. Click a build to start testing it, or to see who tested it and what failed.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link to={qaPath(workspaceId, '/new')} className="text-[13px] font-medium text-subtle hover:text-base">
            Import manually
          </Link>
          <CopyAddBuildPrompt workspaceId={workspaceId} />
        </div>
      </div>

      {!isLoading && builds.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-12 text-center">
          <p className="text-base font-semibold text-base">No builds yet</p>
          <p className="mt-1 text-sm text-subtle">Import a build's qa-template.md to start a QA round.</p>
          <Link to={qaPath(workspaceId, '/new')} className="mt-4 inline-flex h-9 items-center rounded-[12px] bg-primary px-4 text-sm font-semibold text-white">
            New build
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((status) => {
            const cards = builds.filter((b) => b.status === status);
            return (
              <section key={status} className="rounded-2xl bg-bg-sunken/70 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${BUILD_STATUS[status].dot}`} />
                    <h2 className="text-sm font-semibold text-base">{BUILD_STATUS[status].column}</h2>
                  </div>
                  <span className="rounded-full bg-bg-surface px-2 py-0.5 text-xs font-semibold text-muted">{cards.length}</span>
                </div>
                <div className="space-y-3">
                  {isLoading ? <div className="h-40 animate-pulse rounded-xl bg-bg-surface" /> : null}
                  {cards.map((b) => (
                    <BuildCardView key={b.id} build={b} workspaceId={workspaceId} />
                  ))}
                  {!isLoading && cards.length === 0 ? <p className="px-1 py-4 text-center text-xs text-subtle">Nothing here</p> : null}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BuildCardView({ build, workspaceId }: { build: BuildCard; workspaceId: string }) {
  const done = build.pass + build.fail + build.blocked;
  const total = build.case_count * Math.max(build.run_count, 1);
  return (
    <Link to={qaPath(workspaceId, `/b/${build.slug}`)} className="group block rounded-xl border border-border bg-bg-surface p-4 transition-colors hover:border-primary/50">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">{build.app}</span>
        <span className="text-[11px] text-subtle">{formatWhen(build.created_at)}</span>
      </div>
      <p className="mt-2 text-[15px] font-semibold text-base">
        {build.version} <span className="font-medium text-subtle">({build.build_number})</span>
      </p>
      {build.platform ? <p className="text-xs text-subtle">{build.platform}</p> : null}
      <div className="mt-3">
        <ProgressBar pass={build.pass} fail={build.fail} blocked={build.blocked} total={total} />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-subtle">
          <span>
            <b style={{ color: QA_COLORS.pass }}>{build.pass}</b> passed
          </span>
          <span>
            <b style={{ color: QA_COLORS.fail }}>{build.fail}</b> failed
          </span>
          {build.blocked ? (
            <span>
              <b style={{ color: QA_COLORS.blocked }}>{build.blocked}</b> blocked
            </span>
          ) : null}
          <span>{build.case_count} cases</span>
          {build.feedback_count ? <span>{build.feedback_count} {build.feedback_count === 1 ? 'note' : 'notes'}</span> : null}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <div className="flex -space-x-2">
          {build.testers.slice(0, 5).map((t) => (
            <Avatar key={t} name={t} size={26} className="outline outline-2 outline-[var(--bg-surface)]" />
          ))}
          {build.testers.length === 0 ? <span className="text-xs text-subtle">No testers yet</span> : null}
        </div>
        {done > 0 ? <span className="text-xs font-semibold text-base">{Math.round((done / Math.max(total, 1)) * 100)}% run</span> : null}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-lg bg-bg-overlay px-3 py-2 text-sm font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-white">
        <span>{build.run_count ? 'Open QA' : 'Start testing'}</span>
        <ArrowRightIcon className="h-4 w-4" />
      </div>
    </Link>
  );
}

/**
 * The way builds get here: an agent that knows the build (its commits, what
 * changed) writes the qa-template.md and adds it through Backboard's MCP.
 */
function addBuildPrompt(workspaceId: string): string {
  const origin = window.location.origin;
  return `Add the new build to QA on Backboard.

1. Use the Backboard MCP server (tool names start with qa_). If it isn't connected, get a token at ${origin}/settings/api-tokens and connect it first.
2. Work out what is in this build: the app, version and build number, and what changed since the last build (commits, merged PRs).
3. Write its qa-template.md:
   - Front matter: app, version, build; optional platform, api, channel, commit, date.
   - A "# Title", then short info sections: what changed, how to install, test accounts.
   - Checklists as "## A · Section title" with one line per case: "- A1 | What to do | What should happen". Cover each change, plus a short smoke test of sign-in, browsing, checkout and tickets.
4. Call qa_add_build with workspaceId "${workspaceId}" and the template.
5. Reply with the build's link: ${origin}/workspaces/${workspaceId}/qa/b/<slug from the result>.

Later, to fix what testers find: qa_get_report on the build (failures worst first, with notes and files), fix them, then qa_set_build_status.`;
}

function CopyAddBuildPrompt({ workspaceId }: { workspaceId: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(addBuildPrompt(workspaceId));
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch {
          /* clipboard blocked */
        }
      }}
      title="Copies a prompt for your agent: it writes this build's qa-template.md and adds it here through MCP"
      data-tour="qa-add-build"
      className="inline-flex h-9 items-center gap-1.5 rounded-[12px] bg-gradient-to-b from-[#378EFF] to-[#0062E1] px-3.5 text-[13px] font-semibold text-white hover:brightness-105"
    >
      {copied ? <CheckIcon className="h-4 w-4" /> : <ClipboardDocumentIcon className="h-4 w-4" />}
      {copied ? 'Copied: paste it to your agent' : 'Copy prompt to add a build'}
    </button>
  );
}
