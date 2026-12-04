// [context] Backboard workspace types (company, engineering, product, sales,
// operations, marketing) and module switches (crm, sprints, roadmap, content,
// events), so each workspace shows what's relevant. Existing workspaces become
// "company" with the CRM, sprints and roadmap on, which is what they had.
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('workspaces', (t) => {
    t.string('type').notNullable().defaultTo('company');
    t.jsonb('modules').notNullable().defaultTo(JSON.stringify({ crm: true, sprints: true, roadmap: true, content: false, events: false }));
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('workspaces', (t) => {
    t.dropColumn('modules');
    t.dropColumn('type');
  });
}
