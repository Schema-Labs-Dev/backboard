// The QA board (qa.evoke.black's home): every build under test, by status.
// Click a build to start testing it, or to see who tested it and what failed.
import { Link, useParams } from 'react-router-dom';
import { ArrowRightIcon, PlusIcon } from '@heroicons/react/24/outline';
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
        <Link
          to={qaPath(workspaceId, '/new')}
          className="inline-flex h-9 items-center gap-1.5 rounded-[12px] bg-gradient-to-b from-[#378EFF] to-[#0062E1] px-3.5 text-[13px] font-semibold text-white hover:brightness-105"
        >
          <PlusIcon className="h-4 w-4" /> Import a qa-template.md
        </Link>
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
          {build.feedback_count ? <span>{build.feedback_count} notes</span> : null}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <div className="flex -space-x-2">
          {build.testers.slice(0, 5).map((t) => (
            <Avatar key={t} name={t} size={26} className="ring-2 ring-bg-surface" />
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
