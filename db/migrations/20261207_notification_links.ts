// [context] Notifications that aren't about a card (CRM tasks, mentions on
// organisations) carry their own line of text and where to open, and the
// type check allows the CRM's kinds.
import type { Knex } from 'knex';

const CARD_TYPES = [
  'mention',
  'card_created',
  'card_moved',
  'card_commented',
  'comment_reaction',
  'card_member_assigned',
  'card_member_unassigned',
  'checklist_item_assigned',
  'checklist_item_unassigned',
  'checklist_item_due_date_updated',
  'card_updated',
  'card_deleted',
  'card_archived',
];
const CRM_TYPES = ['crm_task_assigned', 'crm_task_overdue', 'crm_task_escalated', 'crm_mention', 'crm_org_assigned', 'crm_task_reassigned_away'];

const check = (types: string[]) => `CHECK (type IN (${types.map((t) => `'${t}'`).join(', ')}))`;

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('notifications', (t) => {
    t.text('title');
    t.text('link');
  });
  await knex.raw('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check');
  await knex.raw(`ALTER TABLE notifications ADD CONSTRAINT notifications_type_check ${check([...CARD_TYPES, ...CRM_TYPES])}`);
}

export async function down(knex: Knex): Promise<void> {
  await knex('notifications').whereIn('type', CRM_TYPES).delete();
  await knex.raw('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check');
  await knex.raw(`ALTER TABLE notifications ADD CONSTRAINT notifications_type_check ${check(CARD_TYPES)}`);
  await knex.schema.alterTable('notifications', (t) => {
    t.dropColumn('link');
    t.dropColumn('title');
  });
}
