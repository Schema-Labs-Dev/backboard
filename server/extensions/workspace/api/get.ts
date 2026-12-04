// GET /api/v1/workspaces       — list caller's workspaces.
// GET /api/v1/workspaces/:id   — get a single workspace (min role: VIEWER).
import { db } from '../../../common/db';
import { readModules } from '../common/types';
import { authenticate, type AuthenticatedRequest } from '../../auth/middlewares/authentication';
import {
  requireWorkspaceMembership,
  type WorkspaceScopedRequest,
} from '../../../middlewares/permissionManager';

type AuthenticatedUserRequest = AuthenticatedRequest & {
  currentUser: NonNullable<AuthenticatedRequest['currentUser']>;
};
type WorkspaceRow = { id: string; name: string; owner_id: string; created_at: string; plugin_domains?: string | null; type?: string; modules?: unknown };

export async function handleListWorkspaces(req: Request): Promise<Response> {
  const authError = await authenticate(req as AuthenticatedRequest);
  if (authError) return authError;

  const { currentUser } = req as AuthenticatedUserRequest;

  const rows = await db('workspaces')
    .join('memberships', 'workspaces.id', 'memberships.workspace_id')
    .where('memberships.user_id', currentUser.id)
    .select('workspaces.*', 'memberships.role as caller_role');

  // Backboard: counts and a few faces for the workspace cards.
  const ids = rows.map((r: Record<string, unknown>) => r.id as string);
  const memberCounts = ids.length
    ? await db('memberships').whereIn('workspace_id', ids).groupBy('workspace_id').select('workspace_id').count('* as n')
    : [];
  const boardCounts = ids.length
    ? await db('boards').whereIn('workspace_id', ids).whereNot('state', 'ARCHIVED').groupBy('workspace_id').select('workspace_id').count('* as n')
    : [];
  const faces = ids.length
    ? await db('memberships')
        .join('users', 'users.id', 'memberships.user_id')
        .whereIn('memberships.workspace_id', ids)
        .orderByRaw("case memberships.role when 'OWNER' then 0 when 'ADMIN' then 1 else 2 end")
        .select('memberships.workspace_id', 'users.id', 'users.name', 'users.email', 'users.avatar_url')
    : [];
  const countOf = (list: { workspace_id: string; n: string | number }[], id: string) => Number(list.find((x) => x.workspace_id === id)?.n ?? 0);
  const facesOf = (id: string) =>
    faces
      .filter((f: { workspace_id: string }) => f.workspace_id === id)
      .slice(0, 5)
      .map((f: { id: string; name: string | null; email: string; avatar_url: string | null }) => ({ id: f.id, name: f.name, email: f.email, avatarUrl: f.avatar_url }));

  // Map DB snake_case to camelCase expected by frontend
  const data = rows.map((r: Record<string, unknown>) => ({
    memberCount: countOf(memberCounts as never, r.id as string),
    boardCount: countOf(boardCounts as never, r.id as string),
    members: facesOf(r.id as string),
    id: r.id,
    name: r.name,
    ownerId: r.owner_id,
    callerRole: r.caller_role,
    createdAt: r.created_at,
    pluginDomains: r.plugin_domains,
    type: r.type ?? 'company',
    modules: readModules(r.type as string, r.modules),
  }));

  return Response.json({ data });
}

export async function handleGetWorkspace(req: Request, workspaceId: string): Promise<Response> {
  const authError = await authenticate(req as AuthenticatedRequest);
  if (authError) return authError;

  const scopedReq = req as WorkspaceScopedRequest;
  const membershipError = await requireWorkspaceMembership(scopedReq, workspaceId);
  if (membershipError) return membershipError;

  // VIEWER and above may read — requireWorkspaceMembership already confirms membership.
  const workspace = (await db('workspaces')
    .where({ id: workspaceId })
    .first()) as WorkspaceRow | undefined;

  if (!workspace) {
    return Response.json(
      { error: { code: 'workspace-not-found', message: 'Workspace not found' } },
      { status: 404 }
    );
  }

  return Response.json({
    data: {
      id: workspace.id,
      name: workspace.name,
      ownerId: workspace.owner_id,
      createdAt: workspace.created_at,
      pluginDomains: workspace.plugin_domains,
      type: workspace.type ?? 'company',
      modules: readModules(workspace.type, workspace.modules),
    },
  });
}
