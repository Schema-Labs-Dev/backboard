// QA data: RTK Query, so the board and build pages open on what's cached and
// refresh quietly. The tester flow keeps its own state and saves through these.
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { BuildCard, BuildData, BuildStatus, FeedbackKind, ResultStatus, RunData, Severity, Attachment } from './lib/types';

type WithWs<T = object> = T & { workspaceId: string };

export const qaApi = createApi({
  reducerPath: 'qaApi',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api/v1',
    credentials: 'include',
    prepareHeaders(headers, { getState }) {
      const token = (getState() as { auth: { accessToken: string | null } }).auth?.accessToken ?? null;
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return headers;
    },
  }),
  tagTypes: ['Builds', 'Build', 'Run'],
  keepUnusedDataFor: 300,
  endpoints: (b) => ({
    builds: b.query<BuildCard[], string>({
      query: (ws) => `/workspaces/${ws}/qa/builds`,
      transformResponse: (r: { data: BuildCard[] }) => r.data,
      providesTags: ['Builds'],
    }),
    build: b.query<BuildData & { build: BuildData['build'] & { slug: string } }, WithWs<{ key: string }>>({
      query: ({ workspaceId, key }) => `/workspaces/${workspaceId}/qa/builds/${encodeURIComponent(key)}`,
      transformResponse: (r: { data: BuildData & { build: BuildData['build'] & { slug: string } } }) => r.data,
      providesTags: ['Build'],
    }),
    importBuild: b.mutation<{ id: string; slug: string; exists?: boolean; cases?: number; sections?: number }, WithWs<{ template: string }>>({
      query: ({ workspaceId, template }) => ({ url: `/workspaces/${workspaceId}/qa/builds`, method: 'POST', body: { template } }),
      transformResponse: (r: { data: { id: string; slug: string; exists?: boolean } }) => r.data,
      invalidatesTags: ['Builds'],
    }),
    setBuildStatus: b.mutation<unknown, WithWs<{ id: string; status: BuildStatus }>>({
      query: ({ workspaceId, id, status }) => ({ url: `/workspaces/${workspaceId}/qa/builds/${id}`, method: 'PATCH', body: { status } }),
      invalidatesTags: ['Builds', 'Build'],
    }),
    deleteBuild: b.mutation<void, WithWs<{ id: string }>>({
      query: ({ workspaceId, id }) => ({ url: `/workspaces/${workspaceId}/qa/builds/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Builds'],
    }),
    startRun: b.mutation<{ id: string }, WithWs<{ buildId: string; tester: string; device: string }>>({
      query: ({ workspaceId, buildId, tester, device }) => ({ url: `/workspaces/${workspaceId}/qa/builds/${buildId}/runs`, method: 'POST', body: { tester, device } }),
      transformResponse: (r: { data: { id: string } }) => r.data,
      invalidatesTags: ['Builds', 'Build'],
    }),
    run: b.query<RunData & { build: RunData['build'] & { slug: string } }, WithWs<{ id: string }>>({
      query: ({ workspaceId, id }) => `/workspaces/${workspaceId}/qa/runs/${id}`,
      transformResponse: (r: { data: RunData & { build: RunData['build'] & { slug: string } } }) => r.data,
      providesTags: ['Run'],
      keepUnusedDataFor: 0,
    }),
    deleteRun: b.mutation<void, WithWs<{ id: string }>>({
      query: ({ workspaceId, id }) => ({ url: `/workspaces/${workspaceId}/qa/runs/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Builds', 'Build'],
    }),
  }),
});

export const { useBuildsQuery, useBuildQuery, useImportBuildMutation, useSetBuildStatusMutation, useDeleteBuildMutation, useStartRunMutation, useRunQuery, useDeleteRunMutation } = qaApi;

// ── Plain calls for the tester flow (it keeps its own optimistic state) ────

async function call(path: string, method: string, token: string | null, body?: unknown) {
  const res = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(j?.error?.message ?? `Not saved (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

export function qaCalls(ws: string, token: string | null) {
  const base = `/workspaces/${ws}/qa`;
  return {
    setResult: (runId: string, caseId: string, body: { status: ResultStatus | null; note?: string | undefined; severity?: Severity | null | undefined }) =>
      call(`${base}/runs/${runId}/results/${caseId}`, 'PUT', token, body),
    saveRun: (runId: string, body: { notes?: string; device?: string; finished?: boolean }) => call(`${base}/runs/${runId}`, 'PATCH', token, body),
    deleteRun: (runId: string) => call(`${base}/runs/${runId}`, 'DELETE', token),
    addFeedback: async (runId: string, body: { kind: FeedbackKind; title: string; body?: string; severity?: Severity | null; caseCode?: string | null }) =>
      ((await call(`${base}/runs/${runId}/feedback`, 'POST', token, body)) as { data: { id: string } }).data.id,
    deleteFeedback: (id: string) => call(`${base}/feedback/${id}`, 'DELETE', token),
    deleteAttachment: (id: string) => call(`${base}/attachments/${id}`, 'DELETE', token),
    /** Upload straight to the bucket (signed link), then record it on the case or report. */
    upload: async (runId: string, file: File, target: { caseId?: string | null; feedbackId?: string | null }): Promise<Attachment> => {
      const signed = (await call(`${base}/runs/${runId}/uploads`, 'POST', token, { filename: file.name, contentType: file.type, size: file.size })) as { data: { uploadUrl: string; key: string } };
      const put = await fetch(signed.data.uploadUrl, { method: 'PUT', headers: { 'content-type': file.type }, body: file });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      const rec = (await call(`${base}/runs/${runId}/attachments`, 'POST', token, {
        key: signed.data.key,
        filename: file.name,
        contentType: file.type,
        size: file.size,
        caseId: target.caseId ?? null,
        feedbackId: target.feedbackId ?? null,
      })) as { data: Attachment };
      return rec.data;
    },
  };
}
