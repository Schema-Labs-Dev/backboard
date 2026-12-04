// Import a build: paste or upload its qa-template.md and see, before
// creating it, what the round will contain. (qa.evoke.black's /builds/new.)
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useImportBuildMutation } from '../qa.api';
import { caseCount, parseTemplate, TemplateError } from '../lib/template';
import { qaPath } from '../components/ui';

const EXAMPLE = `---
app: Evoke Host
version: 1.1.0
build: 53
platform: iOS TestFlight
api: dev-api.evoke.black
---
# Evoke Host 1.1.0 (53)

## Before you start
- Dev uses **live Lenco**: never request a payout.

## A · Create an event
Tags: EVOKE-105
- A1 | Create a ticketed event and publish it | It appears under Coming up
- A2 | Tap Publish three times fast | One event, not three
`;

export default function QaImportPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const [create, { isLoading }] = useImportBuildMutation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    try {
      return { ok: parseTemplate(text) } as const;
    } catch (e) {
      return { error: e instanceof TemplateError ? e.message : 'Could not read that template.' } as const;
    }
  }, [text]);

  const submit = async () => {
    setError(null);
    if (text.length > 200_000) return setError('That file is too big for a template (200 KB max).');
    try {
      const res = await create({ workspaceId, template: text }).unwrap();
      if (res.exists) return setError('That build is already on the board.');
      navigate(qaPath(workspaceId, `/b/${res.slug}`));
    } catch (e) {
      setError((e as { data?: { error?: { message?: string } } }).data?.error?.message ?? 'Could not create the build.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8">
      <Link to={qaPath(workspaceId)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-subtle hover:text-base">
        <ArrowLeftIcon className="h-4 w-4" /> QA board
      </Link>
      <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-base">New build</h1>
      <p className="mt-1 text-sm text-subtle">Paste the build's qa-template.md or choose the file. The preview shows what will be created.</p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="rounded-2xl border border-border bg-bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold text-base" htmlFor="template">
              qa-template.md
            </label>
            <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-base hover:border-primary hover:text-primary">
              Choose file…
              <input
                type="file"
                accept=".md,text/markdown,text/plain"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setText(await file.text());
                }}
              />
            </label>
          </div>
          <textarea
            id="template"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE}
            spellCheck={false}
            className="mt-3 h-[520px] w-full resize-y rounded-xl border border-border bg-bg-overlay/40 p-3 font-mono text-[12.5px] leading-relaxed text-base outline-none placeholder:text-subtle focus:border-primary"
          />
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-bg-surface p-4">
            <p className="text-sm font-semibold text-base">Preview</p>
            {!preview ? (
              <p className="mt-2 text-sm text-subtle">Paste a template or choose the file to see what will be created.</p>
            ) : 'error' in preview ? (
              <p className="mt-2 rounded-lg bg-danger/10 p-3 text-sm text-danger">{preview.error}</p>
            ) : (
              <div className="mt-2 space-y-3">
                <div>
                  <p className="text-base font-semibold text-base">
                    {preview.ok.app} {preview.ok.version} ({preview.ok.build})
                  </p>
                  <p className="text-xs text-subtle">{[preview.ok.platform, preview.ok.api, preview.ok.channel].filter(Boolean).join(' · ')}</p>
                </div>
                <p className="text-sm text-base">
                  <b>{caseCount(preview.ok)}</b> test cases in <b>{preview.ok.sections.length}</b> checklists
                </p>
                <ul className="space-y-1.5">
                  {preview.ok.sections.map((s) => (
                    <li key={s.code} className="flex items-center justify-between rounded-lg bg-bg-overlay px-3 py-2 text-sm">
                      <span>
                        <b className="text-primary">{s.code}</b> · {s.title}
                      </span>
                      <span className="text-xs text-subtle">{s.cases.length}</span>
                    </li>
                  ))}
                </ul>
                {preview.ok.info.length ? <p className="text-xs text-subtle">Info: {preview.ok.info.map((i) => i.title).join(', ')}</p> : null}
              </div>
            )}
          </div>
          {error ? <p className="rounded-lg bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}
          <button
            type="button"
            onClick={() => void submit()}
            disabled={isLoading || !preview || 'error' in preview}
            className="w-full rounded-[12px] bg-gradient-to-b from-[#378EFF] to-[#0062E1] py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            {isLoading ? 'Creating…' : 'Create build'}
          </button>
        </div>
      </div>
    </div>
  );
}
