// [context] QA, rebuilt from qa.evoke.black (evoke/apps/qa) inside Backboard:
// the same tables and rules (one run per tester per build, results per case,
// bugs and ideas, screenshots and videos), scoped to a workspace. Files live
// in Backboard's bucket (s3_key); `url` is kept for runs imported from the
// old app, whose files stay on Vercel Blob.
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('qa_builds', (t) => {
    t.string('id').primary();
    t.string('workspace_id').notNullable().references('id').inTable('workspaces').onDelete('CASCADE');
    t.text('app').notNullable();
    t.text('version').notNullable();
    t.text('build_number').notNullable();
    t.text('platform');
    t.text('api');
    t.text('channel');
    t.text('commit_sha');
    t.date('build_date');
    t.text('title').notNullable();
    t.text('intro').notNullable().defaultTo('');
    t.jsonb('info').notNullable().defaultTo('[]');
    t.text('template').notNullable();
    t.enu('status', ['testing', 'needs_fixes', 'passed', 'released']).notNullable().defaultTo('testing');
    t.string('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.unique(['workspace_id', 'app', 'version', 'build_number']);
    t.index(['workspace_id', 'created_at']);
  });

  await knex.schema.createTable('qa_sections', (t) => {
    t.string('id').primary();
    t.string('build_id').notNullable().references('id').inTable('qa_builds').onDelete('CASCADE');
    t.text('code').notNullable();
    t.text('title').notNullable();
    t.specificType('tags', 'text[]').notNullable().defaultTo('{}');
    t.integer('position').notNullable();
    t.index(['build_id', 'position']);
  });

  await knex.schema.createTable('qa_cases', (t) => {
    t.string('id').primary();
    t.string('build_id').notNullable().references('id').inTable('qa_builds').onDelete('CASCADE');
    t.string('section_id').notNullable().references('id').inTable('qa_sections').onDelete('CASCADE');
    t.text('code').notNullable();
    t.text('steps').notNullable();
    t.text('expected').notNullable();
    t.integer('position').notNullable();
    t.unique(['build_id', 'code']);
    t.index(['section_id', 'position']);
  });

  await knex.schema.createTable('qa_runs', (t) => {
    t.string('id').primary();
    t.string('build_id').notNullable().references('id').inTable('qa_builds').onDelete('CASCADE');
    t.text('tester').notNullable();
    // The Backboard account that started it (QA used to take a typed name only).
    t.string('user_id').references('id').inTable('users').onDelete('SET NULL');
    t.text('device').notNullable().defaultTo('');
    t.text('notes').notNullable().defaultTo('');
    t.timestamp('finished_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['build_id', 'created_at']);
  });
  // One QA run per tester per build: the same name continues that run.
  await knex.raw('CREATE UNIQUE INDEX qa_runs_build_tester ON qa_runs (build_id, lower(tester))');

  await knex.schema.createTable('qa_results', (t) => {
    t.string('run_id').notNullable().references('id').inTable('qa_runs').onDelete('CASCADE');
    t.string('case_id').notNullable().references('id').inTable('qa_cases').onDelete('CASCADE');
    t.enu('status', ['pass', 'fail', 'blocked', 'skip']).notNullable();
    t.text('note').notNullable().defaultTo('');
    t.enu('severity', ['urgent', 'high', 'medium', 'low']);
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.primary(['run_id', 'case_id']);
    t.index(['case_id']);
  });

  await knex.schema.createTable('qa_feedback', (t) => {
    t.string('id').primary();
    t.string('build_id').notNullable().references('id').inTable('qa_builds').onDelete('CASCADE');
    t.string('run_id').notNullable().references('id').inTable('qa_runs').onDelete('CASCADE');
    t.enu('kind', ['bug', 'improvement', 'note']).notNullable();
    t.text('title').notNullable();
    t.text('body').notNullable().defaultTo('');
    t.enu('severity', ['urgent', 'high', 'medium', 'low']);
    t.text('case_code');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['build_id', 'created_at']);
  });

  await knex.schema.createTable('qa_attachments', (t) => {
    t.string('id').primary();
    t.string('build_id').notNullable().references('id').inTable('qa_builds').onDelete('CASCADE');
    t.string('run_id').notNullable().references('id').inTable('qa_runs').onDelete('CASCADE');
    t.string('case_id').references('id').inTable('qa_cases').onDelete('CASCADE');
    t.string('feedback_id').references('id').inTable('qa_feedback').onDelete('CASCADE');
    t.text('s3_key');
    t.text('url');
    t.text('pathname').notNullable();
    t.text('content_type').notNullable().defaultTo('');
    t.bigInteger('size').notNullable().defaultTo(0);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['run_id', 'created_at']);
  });

  // Engineering and product workspaces get QA switched on.
  await knex.raw(`UPDATE workspaces SET modules = modules || '{"qa": true}'::jsonb WHERE type IN ('engineering', 'product', 'company')`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`UPDATE workspaces SET modules = modules - 'qa'`);
  for (const table of ['qa_attachments', 'qa_feedback', 'qa_results', 'qa_runs', 'qa_cases', 'qa_sections', 'qa_builds']) {
    await knex.schema.dropTableIfExists(table);
  }
}
