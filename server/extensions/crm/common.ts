// Shared pieces for the CRM API: the access guard, JSON helpers, the default
// pipeline, and the shapes the client receives (camelCase).
import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { db } from '../../common/db';
import { readModules } from '../workspace/common/types';
import { authenticate, type AuthenticatedRequest } from '../auth/middlewares/authentication';
import {
  requireWorkspaceMembership,
  requireRole,
  type WorkspaceScopedRequest,
} from '../../middlewares/permissionManager';

export type Access = { userId: string; role: string };
type MinRole = 'VIEWER' | 'MEMBER' | 'ADMIN';

export function apiError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * Signed in, a member of the workspace, and at least `minRole`.
 * Reads need VIEWER, edits MEMBER, pipeline settings and deletes ADMIN.
 * Guests (board-only access) never see the CRM.
 */
export async function guard(req: Request, workspaceId: string, minRole: MinRole): Promise<Access | Response> {
  const authError = await authenticate(req as AuthenticatedRequest);
  if (authError) return authError;
  const scoped = req as WorkspaceScopedRequest;
  const membershipError = await requireWorkspaceMembership(scoped, workspaceId);
  if (membershipError) return membershipError;
  if (scoped.callerRole === 'GUEST') return apiError(403, 'crm-guest-forbidden', 'Guests do not have access to the CRM');
  const roleError = requireRole(scoped, minRole);
  if (roleError) return roleError;
  const ws = await db('workspaces').where({ id: workspaceId }).first('type', 'modules');
  if (ws && !readModules(ws.type, ws.modules).crm) {
    return apiError(403, 'crm-module-off', 'The CRM is switched off for this workspace');
  }
  return { userId: (req as AuthenticatedRequest).currentUser!.id, role: scoped.callerRole ?? 'VIEWER' };
}

export async function readJson<T>(req: Request): Promise<T | Response> {
  try {
    return (await req.json()) as T;
  } catch {
    return apiError(400, 'bad-request', 'Invalid JSON body');
  }
}

/** A trimmed string, null for empty, or undefined when the key wasn't sent. */
export function text(value: unknown, max = 2000): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const v = value.trim().slice(0, max);
  return v === '' ? null : v;
}

export function isoOrNull(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export const newId = () => randomUUID();

/** The pipeline a workspace starts with; admins can rename, recolour and reorder it. */
const DEFAULT_STAGES: { name: string; color: string; kind: 'open' | 'won' | 'lost' }[] = [
  { name: 'New', color: '#7b799a', kind: 'open' },
  { name: 'Researched', color: '#4f68f2', kind: 'open' },
  { name: 'Contacted', color: '#2747d8', kind: 'open' },
  { name: 'In conversation', color: '#8b5cf6', kind: 'open' },
  { name: 'Meeting', color: '#f59e0b', kind: 'open' },
  { name: 'Onboarding', color: '#0ea5a4', kind: 'open' },
  { name: 'Won', color: '#17ba50', kind: 'won' },
  { name: 'Lost', color: '#e5484d', kind: 'lost' },
];

export type StageRow = { id: string; workspace_id: string; name: string; color: string; kind: string; position: number; rot_days?: number | null; requires_next_step?: boolean };

/** The workspace's stages in order, creating the defaults the first time. */
export async function ensureStages(workspaceId: string, trx: Knex | Knex.Transaction = db): Promise<StageRow[]> {
  const existing = await trx<StageRow>('crm_stages').where({ workspace_id: workspaceId }).orderBy('position');
  if (existing.length) return existing;
  const rows = DEFAULT_STAGES.map((s, i) => ({
    id: newId(),
    workspace_id: workspaceId,
    ...s,
    position: i,
    rot_days: s.kind === 'open' ? 14 : null,
    requires_next_step: s.kind === 'open',
  }));
  await trx('crm_stages').insert(rows).onConflict('id').ignore();
  return trx<StageRow>('crm_stages').where({ workspace_id: workspaceId }).orderBy('position');
}

export const stageOut = (s: StageRow) => ({
  id: s.id,
  name: s.name,
  color: s.color,
  kind: s.kind,
  position: s.position,
  rotDays: s.rot_days ?? null,
  requiresNextStep: s.requires_next_step ?? s.kind === 'open',
});

export type OrgRow = {
  id: string;
  workspace_id: string;
  name: string;
  type: string;
  segment: string | null;
  city: string | null;
  region: string | null;
  tier: string | null;
  priority: string;
  stage_id: string | null;
  website: string | null;
  instagram: string | null;
  instagram_followers: string | null;
  tiktok: string | null;
  tiktok_followers: string | null;
  x: string | null;
  facebook: string | null;
  phone: string | null;
  email: string | null;
  public_contact: string | null;
  what_we_found: string | null;
  notes: string | null;
  source: string | null;
  created_by: string | null;
  stage_changed_at: string | null;
  lost_reason?: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export const orgOut = (o: OrgRow) => ({
  id: o.id,
  workspaceId: o.workspace_id,
  name: o.name,
  type: o.type,
  segment: o.segment,
  city: o.city,
  region: o.region,
  tier: o.tier,
  priority: o.priority,
  stageId: o.stage_id,
  website: o.website,
  instagram: o.instagram,
  instagramFollowers: o.instagram_followers,
  tiktok: o.tiktok,
  tiktokFollowers: o.tiktok_followers,
  x: o.x,
  facebook: o.facebook,
  phone: o.phone,
  email: o.email,
  publicContact: o.public_contact,
  whatWeFound: o.what_we_found,
  notes: o.notes,
  source: o.source,
  createdBy: o.created_by,
  stageChangedAt: o.stage_changed_at,
  lostReason: o.lost_reason ?? null,
  archivedAt: o.archived_at,
  createdAt: o.created_at,
  updatedAt: o.updated_at,
});

/** Editable organisation fields: client key → column, with the size cap for each. */
export const ORG_FIELDS: Record<string, [string, number]> = {
  name: ['name', 200],
  type: ['type', 60],
  segment: ['segment', 120],
  city: ['city', 120],
  region: ['region', 120],
  tier: ['tier', 8],
  website: ['website', 500],
  instagram: ['instagram', 200],
  instagramFollowers: ['instagram_followers', 60],
  tiktok: ['tiktok', 200],
  tiktokFollowers: ['tiktok_followers', 60],
  x: ['x', 200],
  facebook: ['facebook', 500],
  phone: ['phone', 80],
  email: ['email', 200],
  publicContact: ['public_contact', 2000],
  whatWeFound: ['what_we_found', 5000],
  notes: ['notes', 10000],
  source: ['source', 200],
};

export const PRIORITIES = ['high', 'medium', 'low'];

export async function orgInWorkspace(workspaceId: string, orgId: string): Promise<OrgRow | undefined> {
  return db<OrgRow>('crm_organisations').where({ id: orgId, workspace_id: workspaceId }).first();
}

/** Workspace members, for checking assignees and naming people in the timeline. */
export async function workspaceUserIds(workspaceId: string): Promise<Set<string>> {
  const rows = await db('memberships').where({ workspace_id: workspaceId }).select('user_id');
  return new Set(rows.map((r: { user_id: string }) => r.user_id));
}

export type Person = { id: string; name: string | null; email: string; avatarUrl: string | null };

export async function people(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = await db('users').whereIn('id', unique).select('id', 'name', 'email', 'avatar_url');
  return new Map(
    rows.map((u: { id: string; name: string | null; email: string; avatar_url: string | null }) => [
      u.id,
      { id: u.id, name: u.name, email: u.email, avatarUrl: u.avatar_url },
    ])
  );
}
