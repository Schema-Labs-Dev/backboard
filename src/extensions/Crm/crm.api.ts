// The CRM's data: RTK Query, so pages open on what's cached and refresh
// quietly, and a stage move shows at once (rolled back if the server says no).
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export type StageKind = 'open' | 'won' | 'lost';
export interface Stage {
  id: string;
  name: string;
  color: string;
  kind: StageKind;
  position: number;
}

export interface Person {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}

export interface Assignee {
  userId: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  isLead: boolean;
}

export interface Member {
  userId: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  role: string;
}

export type Priority = 'high' | 'medium' | 'low';

export interface OrganisationFields {
  name: string;
  type: string;
  segment: string | null;
  city: string | null;
  region: string | null;
  tier: string | null;
  priority: Priority;
  stageId: string | null;
  website: string | null;
  instagram: string | null;
  instagramFollowers: string | null;
  tiktok: string | null;
  tiktokFollowers: string | null;
  x: string | null;
  facebook: string | null;
  phone: string | null;
  email: string | null;
  publicContact: string | null;
  whatWeFound: string | null;
  notes: string | null;
  source: string | null;
}

export interface Organisation extends OrganisationFields {
  id: string;
  workspaceId: string;
  createdBy: string | null;
  stageChangedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  assignees: Assignee[];
  contactCount: number;
  lastActivityAt: string | null;
  nextFollowUpAt: string | null;
}

export interface Contact {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  notes: string | null;
  isPrimary: boolean;
}

export type ActivityKind = 'call' | 'whatsapp' | 'email' | 'meeting' | 'visit' | 'note' | 'stage_change' | 'created';
export interface Activity {
  id: string;
  kind: ActivityKind;
  body: string | null;
  occurredAt: string;
  nextStep: string | null;
  dueAt: string | null;
  doneAt: string | null;
  contactId: string | null;
  actor: Person | null;
  owner: Person | null;
}

export interface LinkedCard {
  id: string;
  shortId: string | null;
  title: string;
  dueDate: string | null;
  dueComplete: boolean | null;
  archived: boolean;
  listTitle: string;
  boardId: string;
  boardShortId: string | null;
  boardTitle: string;
}

export interface OrganisationDetail extends Omit<Organisation, 'contactCount' | 'lastActivityAt' | 'nextFollowUpAt'> {
  contacts: Contact[];
  activities: Activity[];
  cards: LinkedCard[];
}

export interface FollowUp {
  id: string;
  nextStep: string | null;
  dueAt: string | null;
  kind: ActivityKind;
  loggedAt: string;
  owner: Person | null;
  organisation: { id: string; name: string; stageId: string | null };
}

export interface CrmSummary {
  stages: (Stage & { count: number })[];
  types: { type: string; count: number }[];
  assignees: { person: Person | null; count: number }[];
  movedThisWeek: number;
  loggedThisWeek: number;
  overdueFollowUps: number;
  myOpenFollowUps: number;
}

export interface OrganisationFilters {
  q?: string;
  stageId?: string;
  assignee?: string;
  type?: string;
  tier?: string;
  priority?: string;
  city?: string;
  archived?: boolean;
}

type WithWs<T = object> = T & { workspaceId: string };

function query(filters: OrganisationFilters) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === '' || v === false) continue;
    p.set(k, v === true ? '1' : String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export const crmApi = createApi({
  reducerPath: 'crmApi',
  baseQuery: fetchBaseQuery({
    baseUrl: '/api/v1',
    credentials: 'include',
    prepareHeaders(headers, { getState }) {
      const token = (getState() as { auth: { accessToken: string | null } }).auth?.accessToken ?? null;
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return headers;
    },
  }),
  tagTypes: ['Organisations', 'Organisation', 'Stages', 'FollowUps', 'Summary', 'Members'],
  // Cached lists stay for five minutes after the last page using them goes.
  keepUnusedDataFor: 300,
  endpoints: (b) => ({
    stages: b.query<Stage[], string>({
      query: (ws) => `/workspaces/${ws}/crm/stages`,
      transformResponse: (r: { data: Stage[] }) => r.data,
      providesTags: ['Stages'],
    }),
    members: b.query<Member[], string>({
      query: (ws) => `/workspaces/${ws}/crm/members`,
      transformResponse: (r: { data: Member[] }) => r.data,
      providesTags: ['Members'],
    }),
    organisations: b.query<Organisation[], WithWs<{ filters?: OrganisationFilters }>>({
      query: ({ workspaceId, filters = {} }) => `/workspaces/${workspaceId}/crm/organisations${query(filters)}`,
      transformResponse: (r: { data: Organisation[] }) => r.data,
      providesTags: ['Organisations'],
    }),
    organisation: b.query<OrganisationDetail, WithWs<{ id: string }>>({
      query: ({ workspaceId, id }) => `/workspaces/${workspaceId}/crm/organisations/${id}`,
      transformResponse: (r: { data: OrganisationDetail }) => r.data,
      providesTags: (_r, _e, a) => [{ type: 'Organisation', id: a.id }],
    }),
    createOrganisation: b.mutation<OrganisationDetail, WithWs<{ body: Partial<OrganisationFields> & { assigneeIds?: string[] } }>>({
      query: ({ workspaceId, body }) => ({ url: `/workspaces/${workspaceId}/crm/organisations`, method: 'POST', body }),
      transformResponse: (r: { data: OrganisationDetail }) => r.data,
      invalidatesTags: ['Organisations', 'Summary'],
    }),
    updateOrganisation: b.mutation<OrganisationDetail, WithWs<{ id: string; body: Partial<OrganisationFields> & { archived?: boolean } }>>({
      query: ({ workspaceId, id, body }) => ({ url: `/workspaces/${workspaceId}/crm/organisations/${id}`, method: 'PATCH', body }),
      transformResponse: (r: { data: OrganisationDetail }) => r.data,
      // A stage move shows on every cached list at once; undone if it fails.
      async onQueryStarted({ id, body }, { dispatch, queryFulfilled, getState }) {
        const patches = crmApi.util
          .selectInvalidatedBy(getState(), ['Organisations'])
          .filter((e) => e.endpointName === 'organisations')
          .map((e) =>
            dispatch(
              crmApi.util.updateQueryData('organisations', e.originalArgs as WithWs<{ filters?: OrganisationFilters }>, (draft) => {
                const o = draft.find((x) => x.id === id);
                if (o) Object.assign(o, body);
              })
            )
          );
        try {
          const { data } = await queryFulfilled;
          dispatch(crmApi.util.upsertQueryData('organisation', { workspaceId: data.workspaceId, id }, data));
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
      invalidatesTags: ['Organisations', 'Summary', 'FollowUps'],
    }),
    deleteOrganisation: b.mutation<void, WithWs<{ id: string }>>({
      query: ({ workspaceId, id }) => ({ url: `/workspaces/${workspaceId}/crm/organisations/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Organisations', 'Summary', 'FollowUps'],
    }),
    setAssignees: b.mutation<Assignee[], WithWs<{ id: string; userIds: string[]; leadId?: string }>>({
      query: ({ workspaceId, id, userIds, leadId }) => ({
        url: `/workspaces/${workspaceId}/crm/organisations/${id}/assignees`,
        method: 'PUT',
        body: { userIds, leadId },
      }),
      transformResponse: (r: { data: Assignee[] }) => r.data,
      invalidatesTags: (_r, _e, a) => ['Organisations', 'Summary', { type: 'Organisation', id: a.id }],
    }),
    createContact: b.mutation<{ id: string }, WithWs<{ orgId: string; body: Partial<Contact> }>>({
      query: ({ workspaceId, orgId, body }) => ({ url: `/workspaces/${workspaceId}/crm/organisations/${orgId}/contacts`, method: 'POST', body }),
      invalidatesTags: (_r, _e, a) => ['Organisations', { type: 'Organisation', id: a.orgId }],
    }),
    updateContact: b.mutation<{ id: string }, WithWs<{ orgId: string; id: string; body: Partial<Contact> }>>({
      query: ({ workspaceId, id, body }) => ({ url: `/workspaces/${workspaceId}/crm/contacts/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, a) => [{ type: 'Organisation', id: a.orgId }],
    }),
    deleteContact: b.mutation<void, WithWs<{ orgId: string; id: string }>>({
      query: ({ workspaceId, id }) => ({ url: `/workspaces/${workspaceId}/crm/contacts/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, a) => ['Organisations', { type: 'Organisation', id: a.orgId }],
    }),
    logActivity: b.mutation<
      { id: string },
      WithWs<{ orgId: string; body: { kind: string; body?: string; nextStep?: string; dueAt?: string | null; ownerId?: string; contactId?: string } }>
    >({
      query: ({ workspaceId, orgId, body }) => ({ url: `/workspaces/${workspaceId}/crm/organisations/${orgId}/activities`, method: 'POST', body }),
      invalidatesTags: (_r, _e, a) => ['Organisations', 'FollowUps', 'Summary', { type: 'Organisation', id: a.orgId }],
    }),
    updateActivity: b.mutation<{ id: string }, WithWs<{ orgId: string; id: string; body: { done?: boolean; dueAt?: string | null; nextStep?: string } }>>({
      query: ({ workspaceId, id, body }) => ({ url: `/workspaces/${workspaceId}/crm/activities/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, a) => ['Organisations', 'FollowUps', 'Summary', { type: 'Organisation', id: a.orgId }],
    }),
    deleteActivity: b.mutation<void, WithWs<{ orgId: string; id: string }>>({
      query: ({ workspaceId, id }) => ({ url: `/workspaces/${workspaceId}/crm/activities/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, a) => ['FollowUps', { type: 'Organisation', id: a.orgId }],
    }),
    followUps: b.query<FollowUp[], WithWs<{ owner: 'me' | 'all' }>>({
      query: ({ workspaceId, owner }) => `/workspaces/${workspaceId}/crm/follow-ups?owner=${owner}`,
      transformResponse: (r: { data: FollowUp[] }) => r.data,
      providesTags: ['FollowUps'],
    }),
    summary: b.query<CrmSummary, string>({
      query: (ws) => `/workspaces/${ws}/crm/summary`,
      transformResponse: (r: { data: CrmSummary }) => r.data,
      providesTags: ['Summary'],
    }),
    createStage: b.mutation<{ id: string }, WithWs<{ name: string; color?: string; kind?: StageKind }>>({
      query: ({ workspaceId, ...body }) => ({ url: `/workspaces/${workspaceId}/crm/stages`, method: 'POST', body }),
      invalidatesTags: ['Stages', 'Summary'],
    }),
    updateStage: b.mutation<{ id: string }, WithWs<{ id: string; name?: string; color?: string; kind?: StageKind }>>({
      query: ({ workspaceId, id, ...body }) => ({ url: `/workspaces/${workspaceId}/crm/stages/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Stages', 'Summary'],
    }),
    reorderStages: b.mutation<string[], WithWs<{ stageIds: string[] }>>({
      query: ({ workspaceId, stageIds }) => ({ url: `/workspaces/${workspaceId}/crm/stages/order`, method: 'PUT', body: { stageIds } }),
      invalidatesTags: ['Stages', 'Summary'],
    }),
    deleteStage: b.mutation<void, WithWs<{ id: string; moveTo: string }>>({
      query: ({ workspaceId, id, moveTo }) => ({ url: `/workspaces/${workspaceId}/crm/stages/${id}?moveTo=${moveTo}`, method: 'DELETE' }),
      invalidatesTags: ['Stages', 'Summary', 'Organisations'],
    }),
    linkCard: b.mutation<unknown, WithWs<{ orgId: string; cardId: string }>>({
      query: ({ workspaceId, orgId, cardId }) => ({ url: `/workspaces/${workspaceId}/crm/organisations/${orgId}/cards`, method: 'POST', body: { cardId } }),
      invalidatesTags: (_r, _e, a) => [{ type: 'Organisation', id: a.orgId }],
    }),
    unlinkCard: b.mutation<void, WithWs<{ orgId: string; cardId: string }>>({
      query: ({ workspaceId, orgId, cardId }) => ({ url: `/workspaces/${workspaceId}/crm/organisations/${orgId}/cards/${cardId}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, a) => [{ type: 'Organisation', id: a.orgId }],
    }),
  }),
});

export const {
  useStagesQuery,
  useMembersQuery,
  useOrganisationsQuery,
  useOrganisationQuery,
  useCreateOrganisationMutation,
  useUpdateOrganisationMutation,
  useDeleteOrganisationMutation,
  useSetAssigneesMutation,
  useCreateContactMutation,
  useUpdateContactMutation,
  useDeleteContactMutation,
  useLogActivityMutation,
  useUpdateActivityMutation,
  useDeleteActivityMutation,
  useFollowUpsQuery,
  useSummaryQuery,
  useCreateStageMutation,
  useUpdateStageMutation,
  useReorderStagesMutation,
  useDeleteStageMutation,
  useLinkCardMutation,
  useUnlinkCardMutation,
} = crmApi;
