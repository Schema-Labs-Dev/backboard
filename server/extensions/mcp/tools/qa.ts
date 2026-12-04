// QA tools for agents: add a build from its qa-template.md (the template
// format is documented in evoke/apps/qa/qa-template.md), see the board, read a
// build's report (what failed and why, by severity), move a build's status,
// and record results as a tester. Same API and rules as the app.
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { apiCall } from '../apiClient';
import { config } from '../config';

type Json = Record<string, unknown>;
const ok = (data: unknown) => ({ content: [{ type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 1) }] });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: `Error: ${msg}` }], isError: true });

async function call(token: string, method: string, path: string, body?: unknown) {
  const res = await apiCall<{ data?: unknown }>({ method, path: `/api/v1${path}`, body, token });
  if ('error' in res) {
    const d = res.error.data as { error?: { code?: string; message?: string } } | null;
    return fail(d?.error?.message ? `${d.error.message} (${d.error.code ?? res.error.name})` : res.error.name);
  }
  return ok((res.data as { data?: unknown })?.data ?? res.data);
}

const qa = (ws: string, rest: string) => `/workspaces/${encodeURIComponent(ws)}/qa${rest}`;
const ws = z.string().describe('Workspace id (from list_workspaces; QA is on in engineering workspaces)');
const buildKey = z.string().describe('Build id, or its slug like "evoke-host-1.1.0-53"');

export function registerQaTools(server: McpServer, token: string): void {
  const tool = (name: string, description: string, inputSchema: z.ZodRawShape, run: (a: Json) => Promise<ReturnType<typeof ok> | ReturnType<typeof fail>>) =>
    server.registerTool(name, { description, inputSchema }, (args) => run(args as Json));

  tool(
    'qa_add_build',
    'Add a build to QA from its qa-template.md: front matter (app, version, build; optional platform, api, channel, commit, date), a "# Title", info sections, and checklists as "## A · Title" with lines "- A1 | What to do | What should happen". Returns the build id and slug; if the build exists already, says so and changes nothing.',
    { workspaceId: ws, template: z.string().max(200_000).describe('The full qa-template.md text') },
    async (a) => call(token, 'POST', qa(String(a.workspaceId), '/builds'), { template: a.template })
  );

  tool('qa_list_builds', 'The QA board: every build with its status (testing, needs_fixes, passed, released), case count, testers and pass/fail/blocked counts.', { workspaceId: ws }, async (a) =>
    call(token, 'GET', qa(String(a.workspaceId), '/builds'))
  );

  tool('qa_get_build', 'Everything on one build: sections and cases (codes, steps, expected), runs, results, bugs and ideas, attachments.', { workspaceId: ws, build: buildKey }, async (a) =>
    call(token, 'GET', qa(String(a.workspaceId), `/builds/${encodeURIComponent(String(a.build))}`))
  );

  tool(
    'qa_get_report',
    "A build's QA report for fixing: where QA stands (who is still testing), failures grouped by case with the worst severity first and each tester's description and files, blocked cases, passes with comments, bugs and ideas, and what nobody ran. Markdown by default; format json for the raw data.",
    { workspaceId: ws, build: buildKey, format: z.enum(['markdown', 'json']).optional() },
    async (a) => {
      const path = `/api/v1${qa(String(a.workspaceId), `/builds/${encodeURIComponent(String(a.build))}/report`)}${a.format === 'json' ? '?format=json' : ''}`;
      const res = await fetch(`${config.apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
      const text = await res.text();
      if (!res.ok) {
        try {
          return fail((JSON.parse(text) as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}`);
        } catch {
          return fail(`HTTP ${res.status}`);
        }
      }
      return ok(text);
    }
  );

  tool('qa_set_build_status', "Move a build on the board: testing (In QA), needs_fixes, passed (Passed QA) or released.", { workspaceId: ws, buildId: z.string(), status: z.enum(['testing', 'needs_fixes', 'passed', 'released']) }, async (a) =>
    call(token, 'PATCH', qa(String(a.workspaceId), `/builds/${a.buildId}`), { status: a.status })
  );

  tool(
    'qa_start_run',
    'Start (or continue) a QA run on a build. One run per tester name per build: the same name continues it. Defaults to your own name.',
    { workspaceId: ws, buildId: z.string(), tester: z.string().optional(), device: z.string().optional().describe('e.g. "iPhone 13"') },
    async (a) => call(token, 'POST', qa(String(a.workspaceId), `/builds/${a.buildId}/runs`), { tester: a.tester, device: a.device })
  );

  tool(
    'qa_record_result',
    'Record a result on a case in a run: pass, fail, blocked or skip (null clears it). Describe what happened in the note; a severity is kept only on a fail.',
    {
      workspaceId: ws,
      runId: z.string(),
      caseId: z.string().describe('Case id from qa_get_build'),
      status: z.enum(['pass', 'fail', 'blocked', 'skip']).nullable(),
      note: z.string().optional(),
      severity: z.enum(['urgent', 'high', 'medium', 'low']).optional(),
    },
    async (a) => call(token, 'PUT', qa(String(a.workspaceId), `/runs/${a.runId}/results/${a.caseId}`), { status: a.status, note: a.note, severity: a.severity })
  );

  tool(
    'qa_report_issue',
    'Add a bug, an improvement or a note to a run, outside the checklist. Severity applies to bugs and improvements.',
    { workspaceId: ws, runId: z.string(), kind: z.enum(['bug', 'improvement', 'note']), title: z.string(), body: z.string().optional(), severity: z.enum(['urgent', 'high', 'medium', 'low']).optional(), caseCode: z.string().optional() },
    async (a) => call(token, 'POST', qa(String(a.workspaceId), `/runs/${a.runId}/feedback`), { kind: a.kind, title: a.title, body: a.body, severity: a.severity, caseCode: a.caseCode })
  );

  tool('qa_finish_run', "Submit (or reopen) a run, with overall notes.", { workspaceId: ws, runId: z.string(), finished: z.boolean().default(true), notes: z.string().optional() }, async (a) =>
    call(token, 'PATCH', qa(String(a.workspaceId), `/runs/${a.runId}`), { finished: a.finished, ...(a.notes !== undefined ? { notes: a.notes } : {}) })
  );
}
