// [context] CRM accountability. Follow-ups become tasks with one owner each
// (not a field on an activity), stages get rules (days before an
// organisation goes stale, a next step required), every stage move is kept,
// and organisations get a comment thread with @mentions. Timeline system
// events (assigned, reassigned, task done…) are activities of kind 'system'.
import type { Knex } from 'knex';
import { randomUUID } from 'crypto';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('crm_tasks', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('contact_id').references('id').inTable('crm_contacts').onDelete('SET NULL');
    t.text('title').notNullable();
    t.text('notes');
    t.timestamp('due_at', { useTz: true });
    // Every task has exactly one person responsible for it.
    t.string('assignee_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.enu('priority', ['high', 'normal', 'low']).notNullable().defaultTo('normal');
    t.enu('status', ['open', 'done', 'cancelled']).notNullable().defaultTo('open');
    t.timestamp('completed_at', { useTz: true });
    t.string('completed_by').references('id').inTable('users').onDelete('SET NULL');
    t.text('outcome');
    t.string('source_activity_id').references('id').inTable('crm_activities').onDelete('SET NULL');
    // When the owner was told it's overdue, and when it went up to the lead.
    t.timestamp('overdue_notified_at', { useTz: true });
    t.timestamp('escalated_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['workspace_id', 'status', 'due_at'], 'idx_crm_tasks_workspace_status_due');
    t.index(['assignee_id', 'status'], 'idx_crm_tasks_assignee_status');
    t.index(['organisation_id', 'status'], 'idx_crm_tasks_organisation_status');
  });

  await knex.schema.createTable('crm_comments', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('author_id').references('id').inTable('users').onDelete('SET NULL');
    t.text('body').notNullable();
    t.jsonb('mentions').notNullable().defaultTo('[]');
    t.timestamp('edited_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['organisation_id', 'created_at'], 'idx_crm_comments_organisation');
  });

  await knex.schema.createTable('crm_stage_history', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('from_stage_id').references('id').inTable('crm_stages').onDelete('SET NULL');
    t.string('to_stage_id').references('id').inTable('crm_stages').onDelete('SET NULL');
    t.string('actor_id').references('id').inTable('users').onDelete('SET NULL');
    t.text('reason');
    t.timestamp('at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['organisation_id', 'at'], 'idx_crm_stage_history_organisation');
    t.index(['workspace_id', 'at'], 'idx_crm_stage_history_workspace');
  });

  await knex.schema.alterTable('crm_stages', (t) => {
    // Days without contact before an organisation in this stage is "going stale".
    t.integer('rot_days');
    // Moving here asks for the next step (open stages) or a reason (lost).
    t.boolean('requires_next_step').notNullable().defaultTo(true);
  });
  await knex('crm_stages').where({ kind: 'open' }).update({ rot_days: 14 });
  await knex('crm_stages').whereNot({ kind: 'open' }).update({ requires_next_step: false });

  await knex.schema.alterTable('crm_organisations', (t) => {
    t.text('lost_reason');
  });

  await knex.schema.alterTable('crm_activities', (t) => {
    t.jsonb('meta');
  });
  await knex.raw('ALTER TABLE crm_activities DROP CONSTRAINT IF EXISTS crm_activities_kind_check');
  await knex.raw(
    "ALTER TABLE crm_activities ADD CONSTRAINT crm_activities_kind_check CHECK (kind IN ('call','whatsapp','email','meeting','visit','note','stage_change','created','system'))"
  );

  // Carry open follow-ups over as tasks: the owner, or whoever logged it.
  const open = await knex('crm_activities').whereNotNull('next_step').whereNull('done_at');
  for (const a of open) {
    const assignee = a.owner_id ?? a.actor_id;
    if (!assignee) continue;
    await knex('crm_tasks').insert({
      id: randomUUID(),
      workspace_id: a.workspace_id,
      organisation_id: a.organisation_id,
      contact_id: a.contact_id,
      title: a.next_step,
      due_at: a.due_at,
      assignee_id: assignee,
      created_by: a.actor_id,
      source_activity_id: a.id,
      created_at: a.created_at,
      updated_at: a.created_at,
    });
  }
  // Done follow-ups become done tasks, so on-time history isn't lost.
  const done = await knex('crm_activities').whereNotNull('next_step').whereNotNull('done_at');
  for (const a of done) {
    const assignee = a.owner_id ?? a.actor_id;
    if (!assignee) continue;
    await knex('crm_tasks').insert({
      id: randomUUID(),
      workspace_id: a.workspace_id,
      organisation_id: a.organisation_id,
      contact_id: a.contact_id,
      title: a.next_step,
      due_at: a.due_at,
      assignee_id: assignee,
      created_by: a.actor_id,
      status: 'done',
      completed_at: a.done_at,
      completed_by: assignee,
      source_activity_id: a.id,
      created_at: a.created_at,
      updated_at: a.done_at,
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex('crm_activities').where({ kind: 'system' }).delete();
  await knex.raw('ALTER TABLE crm_activities DROP CONSTRAINT IF EXISTS crm_activities_kind_check');
  await knex.raw(
    "ALTER TABLE crm_activities ADD CONSTRAINT crm_activities_kind_check CHECK (kind IN ('call','whatsapp','email','meeting','visit','note','stage_change','created'))"
  );
  await knex.schema.alterTable('crm_activities', (t) => t.dropColumn('meta'));
  await knex.schema.alterTable('crm_organisations', (t) => t.dropColumn('lost_reason'));
  await knex.schema.alterTable('crm_stages', (t) => {
    t.dropColumn('requires_next_step');
    t.dropColumn('rot_days');
  });
  await knex.schema.dropTableIfExists('crm_stage_history');
  await knex.schema.dropTableIfExists('crm_comments');
  await knex.schema.dropTableIfExists('crm_tasks');
}
