// CRM API router. Every route lives under /api/v1/workspaces/:id/crm, so the
// workspace middlewares (rate limit, feature gate) apply as for boards.
import {
  createOrganisation,
  deleteOrganisation,
  getOrganisation,
  listOrganisations,
  setAssignees,
  updateOrganisation,
} from './organisations';
import {
  createActivity,
  createContact,
  createStage,
  deleteActivity,
  deleteContact,
  deleteStage,
  linkCard,
  listFollowUps,
  listMembers,
  listStages,
  reorderStages,
  summary,
  unlinkCard,
  updateActivity,
  updateContact,
  updateStage,
} from './records';
import { createTask, deleteTask, listTasks, updateTask } from './tasks';
import { createComment, deleteComment, listComments, updateComment } from './comments';
import { team } from './health';

const BASE = /^\/api\/v1\/workspaces\/([^/]+)\/crm(\/.*)?$/;

export async function crmRouter(req: Request, pathname: string): Promise<Response | null> {
  const m = pathname.match(BASE);
  if (!m) return null;
  const ws = m[1] as string;
  const rest = (m[2] ?? '/').replace(/\/$/, '') || '/';
  const parts = rest.split('/').filter(Boolean);
  const method = req.method;

  // /organisations[...]
  if (parts[0] === 'organisations') {
    if (parts.length === 1) {
      if (method === 'GET') return listOrganisations(req, ws);
      if (method === 'POST') return createOrganisation(req, ws);
    }
    const orgId = parts[1];
    if (orgId && parts.length === 2) {
      if (method === 'GET') return getOrganisation(req, ws, orgId);
      if (method === 'PATCH') return updateOrganisation(req, ws, orgId);
      if (method === 'DELETE') return deleteOrganisation(req, ws, orgId);
    }
    if (orgId && parts[2] === 'assignees' && parts.length === 3 && method === 'PUT') return setAssignees(req, ws, orgId);
    if (orgId && parts[2] === 'contacts' && parts.length === 3 && method === 'POST') return createContact(req, ws, orgId);
    if (orgId && parts[2] === 'activities' && parts.length === 3 && method === 'POST') return createActivity(req, ws, orgId);
    if (orgId && parts[2] === 'tasks' && parts.length === 3 && method === 'POST') return createTask(req, ws, orgId);
    if (orgId && parts[2] === 'comments' && parts.length === 3) {
      if (method === 'GET') return listComments(req, ws, orgId);
      if (method === 'POST') return createComment(req, ws, orgId);
    }
    if (orgId && parts[2] === 'cards') {
      if (parts.length === 3 && method === 'POST') return linkCard(req, ws, orgId);
      if (parts.length === 4 && method === 'DELETE') return unlinkCard(req, ws, orgId, parts[3] as string);
    }
  }

  if (parts[0] === 'contacts' && parts[1] && parts.length === 2) {
    if (method === 'PATCH') return updateContact(req, ws, parts[1]);
    if (method === 'DELETE') return deleteContact(req, ws, parts[1]);
  }

  if (parts[0] === 'tasks') {
    if (parts.length === 1 && method === 'GET') return listTasks(req, ws);
    if (parts[1] && parts.length === 2) {
      if (method === 'PATCH') return updateTask(req, ws, parts[1]);
      if (method === 'DELETE') return deleteTask(req, ws, parts[1]);
    }
  }
  if (parts[0] === 'comments' && parts[1] && parts.length === 2) {
    if (method === 'PATCH') return updateComment(req, ws, parts[1]);
    if (method === 'DELETE') return deleteComment(req, ws, parts[1]);
  }
  if (parts[0] === 'team' && parts.length === 1 && method === 'GET') return team(req, ws);

  if (parts[0] === 'activities' && parts[1] && parts.length === 2) {
    if (method === 'PATCH') return updateActivity(req, ws, parts[1]);
    if (method === 'DELETE') return deleteActivity(req, ws, parts[1]);
  }

  if (parts[0] === 'stages') {
    if (parts.length === 1) {
      if (method === 'GET') return listStages(req, ws);
      if (method === 'POST') return createStage(req, ws);
    }
    if (parts[1] === 'order' && parts.length === 2 && method === 'PUT') return reorderStages(req, ws);
    if (parts[1] && parts.length === 2) {
      if (method === 'PATCH') return updateStage(req, ws, parts[1]);
      if (method === 'DELETE') return deleteStage(req, ws, parts[1]);
    }
  }

  if (parts[0] === 'follow-ups' && parts.length === 1 && method === 'GET') return listFollowUps(req, ws);
  if (parts[0] === 'summary' && parts.length === 1 && method === 'GET') return summary(req, ws);
  if (parts[0] === 'members' && parts.length === 1 && method === 'GET') return listMembers(req, ws);

  return Response.json({ error: { code: 'not-found', message: 'No such CRM route' } }, { status: 404 });
}
