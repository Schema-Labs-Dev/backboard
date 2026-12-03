// [context] Backboard's CRM: the organisations Evoke works with or wants to
// (partners, venues, event holders, creators), the people at them, who on the
// team looks after each one, what happened when, and the pipeline they move
// through. Scoped to a workspace, like boards.
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Pipeline stages, per workspace and ordered. `kind` says whether a stage is
  // still in play, a win or a loss, so counts and reports don't depend on names.
  await knex.schema.createTable('crm_stages', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('name').notNullable();
    t.string('color').notNullable().defaultTo('#7b799a');
    t.enu('kind', ['open', 'won', 'lost']).notNullable().defaultTo('open');
    t.integer('position').notNullable().defaultTo(0);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['workspace_id', 'position'], 'idx_crm_stages_workspace_position');
  });

  await knex.schema.createTable('crm_organisations', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('name').notNullable();
    // Free text, so the team can add types without a migration
    // (partner, venue, event_holder, creator, …).
    t.string('type').notNullable().defaultTo('partner');
    t.string('segment');
    t.string('city');
    t.string('region');
    t.string('tier'); // A, B or C
    t.enu('priority', ['high', 'medium', 'low']).notNullable().defaultTo('medium');
    t.string('stage_id').references('id').inTable('crm_stages').onDelete('SET NULL');
    t.string('website');
    t.string('instagram');
    t.string('instagram_followers');
    t.string('tiktok');
    t.string('tiktok_followers');
    t.string('x');
    t.string('facebook');
    t.string('phone');
    t.string('email');
    t.text('public_contact');
    t.text('what_we_found');
    t.text('notes');
    t.string('source');
    t.string('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('stage_changed_at', { useTz: true });
    t.timestamp('archived_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['workspace_id', 'stage_id'], 'idx_crm_organisations_workspace_stage');
    t.index(['workspace_id', 'name'], 'idx_crm_organisations_workspace_name');
  });

  // People at an organisation.
  await knex.schema.createTable('crm_contacts', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('name').notNullable();
    t.string('role');
    t.string('phone');
    t.string('whatsapp');
    t.string('email');
    t.string('instagram');
    t.text('notes');
    t.boolean('is_primary').notNullable().defaultTo(false);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['organisation_id'], 'idx_crm_contacts_organisation');
  });

  // Who looks after an organisation: any number of people, one of them the lead.
  await knex.schema.createTable('crm_assignees', (t) => {
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.boolean('is_lead').notNullable().defaultTo(false);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.primary(['organisation_id', 'user_id']);
    t.index(['user_id'], 'idx_crm_assignees_user');
  });

  // What happened: calls, messages, meetings, visits, notes and stage moves,
  // each with an optional next step and when it's due.
  await knex.schema.createTable('crm_activities', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('contact_id').references('id').inTable('crm_contacts').onDelete('SET NULL');
    t.string('actor_id').references('id').inTable('users').onDelete('SET NULL');
    t.enu('kind', ['call', 'whatsapp', 'email', 'meeting', 'visit', 'note', 'stage_change', 'created']).notNullable();
    t.text('body');
    t.timestamp('occurred_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.text('next_step');
    t.timestamp('due_at', { useTz: true });
    t.string('owner_id').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('done_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['organisation_id', 'occurred_at'], 'idx_crm_activities_organisation_occurred');
    t.index(['workspace_id', 'due_at'], 'idx_crm_activities_workspace_due');
  });

  // A card can belong to an organisation: the work and the relationship together.
  await knex.schema.createTable('crm_card_links', (t) => {
    t.string('card_id').notNullable().references('id').inTable('cards').onDelete('CASCADE');
    t.string('organisation_id').notNullable().references('id').inTable('crm_organisations').onDelete('CASCADE');
    t.string('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.primary(['card_id', 'organisation_id']);
    t.index(['organisation_id'], 'idx_crm_card_links_organisation');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('crm_card_links');
  await knex.schema.dropTableIfExists('crm_activities');
  await knex.schema.dropTableIfExists('crm_assignees');
  await knex.schema.dropTableIfExists('crm_contacts');
  await knex.schema.dropTableIfExists('crm_organisations');
  await knex.schema.dropTableIfExists('crm_stages');
}
