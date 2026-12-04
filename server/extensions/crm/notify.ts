// CRM notifications: into the same bell as boards, pushed live. Each carries
// its own line of text and the page to open (notifications.title / .link).
import { db } from '../../common/db';
import { publishToUser } from '../realtime/userChannel';
import { newId } from './common';

export type CrmNotice =
  | 'crm_task_assigned'
  | 'crm_task_overdue'
  | 'crm_task_escalated'
  | 'crm_mention'
  | 'crm_org_assigned'
  | 'crm_task_reassigned_away';

/**
 * Tell someone. `key` makes it once-only (an overdue reminder per task);
 * leave it out for events that can happen again (being assigned twice).
 * Never notifies people about their own actions.
 */
export async function notify(args: {
  userId: string;
  actorId: string;
  type: CrmNotice;
  title: string;
  link: string;
  key?: string;
}): Promise<void> {
  if (args.userId === args.actorId && args.type !== 'crm_task_overdue') return;
  const sourceId = args.key ?? `${newId()}`;
  try {
    const [row] = (await db('notifications')
      .insert(
        {
          id: newId(),
          user_id: args.userId,
          type: args.type,
          source_type: 'crm',
          source_id: sourceId,
          actor_id: args.actorId,
          title: args.title,
          link: args.link,
          read: false,
          created_at: new Date().toISOString(),
        },
        ['*']
      )
      .onConflict(['user_id', 'type', 'source_type', 'source_id'])
      .ignore()) as Record<string, unknown>[];
    if (!row) return;
    const actor = await db('users').where({ id: args.actorId }).first('id', 'name', 'email', 'nickname', 'avatar_url');
    await publishToUser(args.userId, {
      type: 'notification_created',
      payload: {
        notification: {
          ...row,
          card_title: null,
          board_title: null,
          list_title: null,
          comment_content: null,
          actor: actor ? { id: actor.id, name: actor.name ?? actor.email, nickname: actor.nickname ?? null, avatar_url: actor.avatar_url ?? null } : null,
        },
      },
    });
  } catch (err) {
    // A notification failing must never fail the action that caused it.
    console.error('[crm] notify failed', err);
  }
}

export const orgLink = (workspaceId: string, orgId: string) => `/workspaces/${workspaceId}/crm/o/${orgId}`;
