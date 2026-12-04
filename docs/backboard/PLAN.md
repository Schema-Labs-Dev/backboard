# Backboard

Evoke's own board and CRM, at backboard.evoke.black. It is a fork of
[Chimedeck](https://github.com/Chimedeck/chimedeck) (AGPL-3.0): we keep its
boards, cards and automations, make it look and read like Evoke, and build in
the CRM the partnerships team works from.

This repo is public (a fork of a public repo), so it holds code only: no
prospect data, no contact details, no secrets.

## Phase 0: hosting (done)

- Railway project `backboard` (Schema Labs workspace): the app service
  (Dockerfile build from `main`), Postgres, and an S3-compatible bucket for
  attachments.
- Migrations run on every start (`entrypoint.sh`); `/health` is the deploy check.
- Sign-up is limited to `@evoke.black` addresses; `@evoke.black` users can
  create accounts for colleagues (there is no email sending yet).

## Phase 1: make it ours

- **Name**: Backboard everywhere a person reads it (title, login, shell,
  emails, empty states, the MCP and API pages).
- **Logo**: the Evoke glyph and line with "backboard" set in Google Sans Flex,
  matching the evoke wordmark; the app icon is the glyph on Evoke blue.
- **Look**: Evoke's web palette and type.
  - Shell `#F6F6F6`, ink `#17153B`, Evoke blue `#2747D8`, pool `#4F68F2`,
    rose `#F45A84`, gold `#F6C76F`, sand `#F2E3C6`.
  - Google Sans Flex for text, Bricolage Grotesque for display.
  - Primary buttons are the site's blue gradient (`#378EFF` to `#0062E1`),
    12px radius; flat surfaces, quiet borders, no heavy shadows.
- Keep Chimedeck's features; turn off what we don't use (billing, the
  GitHub app, the AI pipeline) so menus stay short.

## Phase 2: the CRM

Built as a server extension and a client extension, like the rest of the app,
scoped to a workspace.

**Records**

- **Organisations**: the people we work with or want to: partners, venues,
  event holders, creators (types are editable). Segment, city, region, tier
  (A/B/C), priority, stage, socials with follower counts, website, public
  contact, "what we found", source.
- **Contacts**: people at an organisation: name, role, phone and WhatsApp,
  email, Instagram, notes. One organisation, many contacts.
- **Assignees**: any number of people per organisation, one of them the lead.
- **Activities**: calls, WhatsApps, emails, meetings, visits and notes, each
  with who, when, what happened and the next step with a due date.
- **Pipeline stages**: per workspace, ordered, with a colour and a kind
  (open, won, lost). Defaults: New, Researched, Contacted, In conversation,
  Meeting, Onboarding, Won, Lost.
- **Links to cards**: a card can belong to an organisation, so the work on a
  board and the relationship sit together.

**Screens**

- **Pipeline**: organisations as cards in stage columns, drag to move,
  filters (assignee, type, tier, city, priority) and search.
- **Table**: the same records as a sortable, filterable table, with inline
  edits for stage, tier, priority and assignees.
- **Organisation page**: details, contacts, assignees, the activity timeline
  with a quick "log activity", linked cards.
- **Follow-ups**: my next steps, overdue first, then today and this week.
- **Overview**: counts by stage, by assignee and by type; what moved this week.

**Rules**

- Workspace members can read and edit; only admins can change stages and
  types or delete organisations.
- Every change is recorded (who, what, when) and shown on the record.
- Moving an organisation to a new stage logs an activity on its own.

## Phase 3: features on top

- Follow-up reminders through the existing notifications.
- CRM records in global search.
- Import from spreadsheet (CSV/XLSX) with a preview and column mapping.
- Automations: when an organisation reaches Onboarding, create its
  onboarding card on the team board.

## Phase 4: configure and enter data

Only once the CRM is done and signed off: set up the workspace, stages and
types, then import the hit list and prospects.
