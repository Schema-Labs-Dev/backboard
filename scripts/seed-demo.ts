// Demo data for a dev/test environment: test accounts, workspaces, a CRM with
// realistic (fictional) partners, venues, event holders and creators, boards,
// and QA rounds from real Evoke test plans. Everything after the accounts goes
// through the API as each test person, so the rules, timelines and
// notifications are the real ones.
//
//   BACKBOARD_URL=http://localhost:3000 bun scripts/seed-demo.ts
//   (DATABASE_URL from .env; SEED_PASSWORD to choose the password, otherwise one
//    is generated and printed once.)
//
// Organisations are made up (no real contacts): the real hit list is imported
// separately when the team says so. Safe to re-run: it stops if the demo
// workspace already exists.
import { randomBytes } from 'crypto';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { db } from '../server/common/db';
import { generateId } from '../server/common/uuid';
import { hashPassword } from '../server/extensions/auth/mods/password/hash';

const BASE = process.env.BACKBOARD_URL ?? 'http://localhost:3000';
const PASSWORD = process.env.SEED_PASSWORD ?? randomBytes(9).toString('base64url');
const DEMO = 'Evoke';
const DAY = 864e5;
const ago = (days: number, hour = 10) => new Date(Date.now() - days * DAY + (hour - 12) * 36e5).toISOString();
const dueOn = (days: number) => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(15, 0, 0, 0);
  return d.toISOString();
};
const pick = <T>(list: T[], i: number) => list[i % list.length]!;

// ── People ─────────────────────────────────────────────────────────────────
const PEOPLE = [
  { key: 'admin', name: 'Admin', email: 'admin@evoke.test' },
  { key: 'joshua', name: 'Joshua', email: 'joshua@evoke.test' },
  { key: 'emmanueln', name: 'Emmanuel N.', email: 'emmanueln@evoke.test' },
  { key: 'benji', name: 'Benji', email: 'benji@evoke.test' },
  { key: 'victoria', name: 'Victoria', email: 'victoria@evoke.test' },
  { key: 'emmanuelh', name: 'Emmanuel H.', email: 'emmanuelh@evoke.test' },
  { key: 'andre', name: 'André', email: 'andre@evoke.test' },
  { key: 'tyrique', name: 'Tyrique', email: 'tyrique@evoke.test' },
  { key: 'bernard', name: 'Bernard', email: 'bernard@evoke.test' },
] as const;
type Key = (typeof PEOPLE)[number]['key'];

const tokens = new Map<Key, string>();
const ids = new Map<Key, string>();

async function api<T = any>(who: Key, method: string, path: string, body?: unknown, raw?: string): Promise<T> {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${tokens.get(who)}`, 'content-type': raw ? 'text/markdown' : 'application/json' },
    ...(raw ? { body: raw } : body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
  const json = text ? JSON.parse(text) : null;
  return (json?.data ?? json) as T;
}

async function ensurePeople() {
  const hash = await hashPassword({ password: PASSWORD });
  for (const p of PEOPLE) {
    const existing = await db('users').where({ email: p.email }).first('id');
    const id = existing?.id ?? generateId();
    if (existing) await db('users').where({ id }).update({ name: p.name, password_hash: hash, email_verified: true });
    else await db('users').insert({ id, name: p.name, email: p.email, password_hash: hash, email_verified: true, created_at: new Date() });
    ids.set(p.key, id);
    let t: any;
    for (let attempt = 0; attempt < 8; attempt++) {
      const r = await fetch(`${BASE}/api/v1/auth/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: p.email, password: PASSWORD }) });
      if (r.status !== 429) { t = await r.json(); break; }
      await new Promise((ok) => setTimeout(ok, 5000)); // sign-in is rate limited
    }
    if (!t?.data?.accessToken) throw new Error(`Could not sign in as ${p.email}`);
    tokens.set(p.key, t.data.accessToken);
  }
}

async function addMembers(ws: string, roles: Partial<Record<Key, 'ADMIN' | 'MEMBER' | 'VIEWER'>>) {
  for (const [key, role] of Object.entries(roles)) {
    await db('memberships').insert({ user_id: ids.get(key as Key), workspace_id: ws, role }).onConflict(['user_id', 'workspace_id']).merge();
  }
}

// ── CRM ────────────────────────────────────────────────────────────────────
// Fictional organisations, shaped like the hit list: type, segment, city, tier.
const ORGS: { name: string; type: string; segment: string; city: string; tier: 'A' | 'B' | 'C'; ig?: string; found: string; first: string }[] = [
  { name: 'Lusaka Laugh Factory', type: 'event_holder', segment: 'Comedy', city: 'Lusaka', tier: 'A', ig: '@lusakalaughs', found: 'Monthly stand-up nights at a Kabulonga venue; sells paper tickets at the door.', first: 'Offer door scanning and mobile money for the next show.' },
  { name: 'Copperbelt Sound Collective', type: 'event_holder', segment: 'Music', city: 'Kitwe', tier: 'A', ig: '@cbsound', found: 'Ran 5 ticketed shows since 2025 on another platform; average 600 tickets.', first: 'Pitch lower fees and same-day payouts for their December show.' },
  { name: 'The Garden Terrace', type: 'venue', segment: 'Hospitality', city: 'Lusaka', tier: 'A', found: 'Hosts 3–4 ticketed events a month for different organisers.', first: 'Venue partner pack: Evoke QR scanning offered to every hirer.' },
  { name: 'Ndola Arts Hall', type: 'venue', segment: 'Arts & culture', city: 'Ndola', tier: 'B', found: 'Theatre and gospel concerts; box office only.', first: 'Visit the manager with a demo on a phone.' },
  { name: 'Kafue Riverside Lodge', type: 'venue', segment: 'Hospitality', city: 'Kafue', tier: 'B', found: 'Weekend festivals by the river; 2 big events a year.', first: 'Offer RSVP and early-bird tiers for the Easter festival.' },
  { name: 'Afro Pulse Nights', type: 'event_holder', segment: 'Party/Nightlife', city: 'Lusaka', tier: 'A', ig: '@afropulse', found: 'Friday nights, pre-sale via link in bio, cash at the door.', first: 'This Friday: door scanning plus mobile money at the door.' },
  { name: 'Chalo Creates', type: 'creator', segment: 'Lifestyle', city: 'Lusaka', tier: 'A', ig: '@chalocreates', found: '85K on Instagram, 120K on TikTok; brand work with drinks companies.', first: 'Paid "my weekend in Lusaka" reel ending on an Evoke event page.' },
  { name: 'Mwila the Comedian', type: 'creator', segment: 'Comedy', city: 'Lusaka', tier: 'B', ig: '@mwilacomedy', found: 'Skits about Lusaka life; 40K followers; hosts a monthly show.', first: 'Skit about buying tickets with mobile money + host an Evoke night.' },
  { name: 'Kopala Beats', type: 'creator', segment: 'Music', city: 'Kitwe', tier: 'B', ig: '@kopalabeats', found: 'Copperbelt DJ with public bookings.', first: 'Tour-date posts linking Evoke with a fan giveaway.' },
  { name: 'Zed Brew Co.', type: 'partner', segment: 'Drinks & consumer', city: 'Lusaka', tier: 'A', found: 'Local brewery sponsoring live music; wants measurable activations.', first: 'Evoke + Zed Brew "house nights" series with tracked codes.' },
  { name: 'Lusaka Marathon Trust', type: 'partner', segment: 'Sport', city: 'Lusaka', tier: 'A', found: 'Annual run with ~6,000 entrants; registration by spreadsheet.', first: 'Registration with paid bibs and a charity add-on.' },
  { name: 'Mkushi Food Fest', type: 'event_holder', segment: 'Food', city: 'Mkushi', tier: 'C', found: 'Yearly food festival; Facebook event with 900 interested.', first: 'Find the organiser through the event page; offer ticketing.' },
  { name: 'Kabwe Gospel Night', type: 'event_holder', segment: 'Gospel', city: 'Kabwe', tier: 'C', found: 'Church-run concert, tickets sold at a shop counter.', first: 'Show how online tickets reach people outside town.' },
  { name: 'Blue Lagoon Events', type: 'partner', segment: 'Agencies', city: 'Lusaka', tier: 'B', found: 'Agency running brand launches for telcos and banks.', first: 'Make Evoke their default for brand events.' },
  { name: 'Studio 26 Lounge', type: 'venue', segment: 'Nightlife', city: 'Lusaka', tier: 'B', found: 'Rooftop lounge; weekly DJ nights by rotating promoters.', first: 'Offer the venue pack; pilot with one promoter.' },
  { name: 'Livingstone Falls Fest', type: 'event_holder', segment: 'Festival', city: 'Livingstone', tier: 'B', found: 'Tourist-heavy weekend festival; needs card payments for visitors.', first: 'Pitch diaspora/visitor card checkout.' },
  { name: 'Thandeka Styles', type: 'creator', segment: 'Fashion', city: 'Lusaka', tier: 'C', ig: '@thandekastyles', found: '22K followers; covers fashion shows.', first: 'Invite to the next fashion show with a tracked link.' },
  { name: 'Mumbwa Youth Summit', type: 'event_holder', segment: 'Conference', city: 'Mumbwa', tier: 'C', found: 'Free RSVP event with 300 places.', first: 'Free RSVP with a waiting list.' },
  { name: 'Radio 5 FM', type: 'media', segment: 'Media', city: 'Lusaka', tier: 'B', found: 'Weekend entertainment show reads out event listings.', first: 'Weekly "on Evoke this weekend" segment.' },
  { name: 'Payfast Zambia', type: 'sponsor', segment: 'Payments & telco', city: 'Lusaka', tier: 'B', found: 'Payments company sponsoring tech meetups.', first: 'Co-sponsor a creator event with a checkout offer.' },
  { name: 'Cairo Road Comedy Club', type: 'venue', segment: 'Comedy', city: 'Lusaka', tier: 'C', found: 'Small club, two shows a week.', first: 'Offer free scanning for the first month.' },
  { name: 'Chingola Rugby Club', type: 'event_holder', segment: 'Sport', city: 'Chingola', tier: 'C', found: 'Match days with gate fees; season tickets on paper.', first: 'Season passes as tickets.' },
  { name: 'Lusaka Jazz Society', type: 'event_holder', segment: 'Music', city: 'Lusaka', tier: 'B', found: 'Quarterly jazz evenings, older audience, sells out.', first: 'Seated tickets with table plans.' },
  { name: 'Wildfire Productions', type: 'partner', segment: 'Agencies', city: 'Lusaka', tier: 'A', found: 'Books international acts; last show sold on another platform.', first: 'Pitch for their next international act.' },
];
const STAGE_PLAN = ['New', 'New', 'Researched', 'Contacted', 'Contacted', 'In conversation', 'In conversation', 'Meeting', 'Onboarding', 'Won', 'Lost', 'Researched'];
const OWNER_BY_TYPE: Record<string, Key> = { partner: 'emmanueln', sponsor: 'emmanueln', media: 'emmanueln', venue: 'benji', event_holder: 'benji', creator: 'victoria' };
const FIRST_NAMES = ['Mutale', 'Chanda', 'Bwalya', 'Mwape', 'Natasha', 'Kondwani', 'Lubasi', 'Musonda', 'Taonga', 'Chipo', 'Mulenga', 'Sepo'];
const SURNAMES = ['Banda', 'Phiri', 'Mwale', 'Tembo', 'Zulu', 'Lungu', 'Daka', 'Mbewe', 'Sakala', 'Chilufya'];
const ROLES = ['Owner', 'Events manager', 'Bookings', 'Marketing lead', 'Manager', 'Promoter'];
const LOGS = [
  ['whatsapp', 'Sent a short intro with the venue pack; they asked about fees.'],
  ['call', 'Spoke to the manager; interested but wants to see it at a live event.'],
  ['meeting', 'Met at their office. They sell ~400 tickets per event, mostly cash.'],
  ['email', 'Sent the proposal and the fee sheet.'],
  ['visit', 'Visited during an event to watch the door; long queue at payment.'],
  ['whatsapp', 'Followed up; they will decide after their board meets.'],
];

async function seedCrm(ws: string) {
  const stages = await api<any[]>('admin', 'GET', `/workspaces/${ws}/crm/stages`);
  const stage = (name: string) => stages.find((s) => s.name === name)!;
  let made = 0;
  for (const [i, o] of ORGS.entries()) {
    const owner = OWNER_BY_TYPE[o.type] ?? 'emmanueln';
    const helpers: Key[] = i % 4 === 0 ? [owner, owner === 'benji' ? 'emmanueln' : 'benji'] : [owner];
    const target = pick(STAGE_PLAN, i);
    const org = await api(owner, 'POST', `/workspaces/${ws}/crm/organisations`, {
      name: o.name,
      type: o.type,
      segment: o.segment,
      city: o.city,
      region: o.city === 'Kitwe' || o.city === 'Ndola' || o.city === 'Chingola' ? 'Copperbelt' : o.city === 'Lusaka' ? 'Lusaka' : 'Other',
      tier: o.tier,
      priority: o.tier === 'A' ? 'high' : o.tier === 'B' ? 'medium' : 'low',
      instagram: o.ig,
      whatWeFound: o.found,
      notes: `First move: ${o.first}`,
      source: pick(['Instagram', 'Ticketing sites', 'Referral', 'Facebook events', 'Web research'], i),
      assigneeIds: helpers.map((k) => ids.get(k)),
      ...(target === 'New' && i % 3 === 0 ? {} : { nextStep: { title: o.first.split(':')[0]!.slice(0, 80), dueAt: i % 5 === 0 ? dueOn(-(3 + (i % 4))) : dueOn(1 + (i % 6)), assigneeId: ids.get(owner) } }),
    });
    made++;
    // People there.
    for (let c = 0; c < 1 + (i % 2); c++) {
      const first = pick(FIRST_NAMES, i * 2 + c);
      await api(owner, 'POST', `/workspaces/${ws}/crm/organisations/${org.id}/contacts`, { name: `${first} ${pick(SURNAMES, i + c)}`, role: pick(ROLES, i + c), isPrimary: c === 0 });
    }
    // History.
    const logs = target === 'New' ? 0 : 1 + (i % 3);
    for (let l = 0; l < logs; l++) {
      const [kind, body] = pick(LOGS, i + l);
      await api(owner, 'POST', `/workspaces/${ws}/crm/organisations/${org.id}/activities`, { kind, body, occurredAt: ago(20 - l * 5 - (i % 4)) });
    }
    // Move along the pipeline (with the next step or reason the rules ask for).
    if (target !== 'New') {
      const body: Record<string, unknown> = { stageId: stage(target).id };
      if (target === 'Lost') body.lostReason = 'Went with their current ticketing platform this season';
      else if (target !== 'Won') body.nextStep = { title: target === 'Meeting' ? 'Prepare the demo and fee sheet' : target === 'Onboarding' ? 'Set up their first event on Evoke' : 'Follow up on the proposal', dueAt: i % 3 === 0 ? dueOn(-2) : dueOn(2 + (i % 5)), assigneeId: ids.get(owner) };
      await api(owner, 'PATCH', `/workspaces/${ws}/crm/organisations/${org.id}`, body);
    }
    // Team discussion on some.
    if (i % 3 === 1) {
      await api('joshua', 'POST', `/workspaces/${ws}/crm/organisations/${org.id}/comments`, { body: `@[${PEOPLE.find((p) => p.key === owner)!.name}](${ids.get(owner)}) can we bring this to Friday's pipeline review?` });
      await api(owner, 'POST', `/workspaces/${ws}/crm/organisations/${org.id}/comments`, { body: 'Yes, I will have the numbers from their last event by then.' });
    }
    // Finish a task with an outcome on some, so the timeline and on-time rate show.
    if (i % 4 === 2) {
      const open = await api<any[]>(owner, 'GET', `/workspaces/${ws}/crm/tasks?assignee=all&organisationId=${org.id}`);
      if (open[0]) await api(owner, 'PATCH', `/workspaces/${ws}/crm/tasks/${open[0].id}`, { status: 'done', outcome: 'Done: they replied and asked for the fee sheet.', logAs: 'whatsapp' });
    }
  }
  return made;
}

// ── Boards ─────────────────────────────────────────────────────────────────
const LABEL_COLORS: Record<string, string> = { red: '#E5484D', orange: '#F76B15', yellow: '#FFC53D', green: '#30A46C', blue: '#3E63DD', purple: '#8E4EC6', pink: '#D6409F', gray: '#8B8D98' };
type CardSeed = { title: string; due?: number; members?: Key[]; desc?: string; labels?: string[] };
async function seedBoard(ws: string, who: Key, title: string, labels: Record<string, keyof typeof LABEL_COLORS>, lists: { title: string; cards: CardSeed[] }[]) {
  const board = await api(who, 'POST', `/workspaces/${ws}/boards`, { title });
  const labelIds = new Map<string, string>();
  for (const [name, color] of Object.entries(labels)) {
    // Labels need a workspace admin; the owner makes them.
    const l = await api('admin', 'POST', `/workspaces/${ws}/labels`, { boardId: board.id, name, color: LABEL_COLORS[color] });
    labelIds.set(name, l.id);
  }
  let cards = 0;
  for (const l of lists) {
    const list = await api(who, 'POST', `/boards/${board.id}/lists`, { title: l.title });
    for (const c of l.cards) {
      const card = await api(who, 'POST', `/lists/${list.id}/cards`, { title: c.title, ...(c.desc ? { description: c.desc } : {}) });
      cards++;
      if (c.due !== undefined) await api(who, 'PATCH', `/cards/${card.id}`, { due_date: dueOn(c.due) });
      for (const m of c.members ?? []) await api(who, 'POST', `/cards/${card.id}/members`, { userId: ids.get(m) }).catch(() => undefined);
      for (const name of c.labels ?? []) if (labelIds.has(name)) await api(who, 'POST', `/cards/${card.id}/labels`, { labelId: labelIds.get(name) });
    }
  }
  return cards;
}

// ── QA ─────────────────────────────────────────────────────────────────────
async function seedQa(ws: string) {
  const dir = process.env.QA_TEMPLATES ?? join(import.meta.dir, '../../evoke/apps/qa/templates');
  if (!existsSync(dir)) return 0;
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort().slice(-3);
  const statuses = ['testing', 'needs_fixes', 'passed'];
  for (const [i, f] of files.entries()) {
    const imported = await api('emmanuelh', 'POST', `/workspaces/${ws}/qa/builds`, undefined, readFileSync(join(dir, f), 'utf8'));
    const build = await api('emmanuelh', 'GET', `/workspaces/${ws}/qa/builds/${imported.id}`);
    for (const [r, tester] of (['bernard', 'tyrique'] as Key[]).entries()) {
      const run = await api(tester, 'POST', `/workspaces/${ws}/qa/builds/${imported.id}/runs`, { device: r === 0 ? 'iPhone 13' : 'Samsung A54' });
      const share = i === 0 ? 0.45 : 0.9 - r * 0.3;
      const todo = build.cases.slice(0, Math.floor(build.cases.length * share));
      for (const [j, c] of todo.entries()) {
        const roll = (j * 7 + i * 3 + r) % 20;
        const status = roll < 14 ? 'pass' : roll < 17 ? 'fail' : roll < 19 ? 'blocked' : 'skip';
        await api(tester, 'PUT', `/workspaces/${ws}/qa/runs/${run.id}/results/${c.id}`, {
          status,
          note: status === 'fail' ? pick(['Spinner keeps going after payment succeeds.', 'Wrong total shown on the confirmation sheet.', 'Button does nothing on the first tap.', 'Crashes when going back from the ticket screen.'], j) : status === 'blocked' ? 'No test account with a saved card.' : j % 9 === 0 ? 'Works, but the text is cut off on a small phone.' : '',
          severity: status === 'fail' ? pick(['urgent', 'high', 'medium', 'low'], j + r) : null,
        });
      }
      if (r === 0) await api(tester, 'POST', `/workspaces/${ws}/qa/runs/${run.id}/feedback`, { kind: 'improvement', title: 'Show the event date on the ticket card', body: 'I had to open the ticket to see when it is.', severity: 'low' });
      if (share > 0.8) await api(tester, 'PATCH', `/workspaces/${ws}/qa/runs/${run.id}`, { finished: true, notes: 'Felt quick; payments are the weak spot.' });
    }
    await api('emmanuelh', 'PATCH', `/workspaces/${ws}/qa/builds/${imported.id}`, { status: pick(statuses, i) });
  }
  return files.length;
}

// ── Run ────────────────────────────────────────────────────────────────────
async function main() {
  await ensurePeople();
  const existing = await db('workspaces as w').join('memberships as m', 'm.workspace_id', 'w.id').where({ 'w.name': DEMO, 'm.user_id': ids.get('admin') }).first('w.id');
  if (existing) {
    console.log(`Demo workspace already exists (${existing.id}); accounts refreshed only.`);
  } else {
    const ws = async (name: string, type: string, modules?: Record<string, boolean>) => {
      const w = await api('admin', 'POST', '/workspaces', { name, type });
      if (modules) await api('admin', 'PATCH', `/workspaces/${w.id}`, { modules });
      return w.id as string;
    };
    const company = await ws(DEMO, 'company', { crm: false, qa: false, sprints: false });
    const sales = await ws('Sales & Partnerships', 'sales');
    const eng = await ws('Engineering', 'engineering');
    const product = await ws('Product', 'product', { qa: false });
    const ops = await ws('Operations', 'operations');
    const mkt = await ws('Marketing', 'marketing');
    await addMembers(company, { joshua: 'ADMIN', emmanueln: 'MEMBER', benji: 'MEMBER', victoria: 'MEMBER', emmanuelh: 'MEMBER', andre: 'MEMBER', tyrique: 'MEMBER', bernard: 'MEMBER' });
    await addMembers(sales, { joshua: 'ADMIN', emmanueln: 'MEMBER', benji: 'MEMBER', victoria: 'MEMBER' });
    await addMembers(eng, { emmanuelh: 'ADMIN', andre: 'MEMBER', tyrique: 'MEMBER', bernard: 'MEMBER', joshua: 'VIEWER' });
    await addMembers(product, { andre: 'ADMIN', emmanuelh: 'MEMBER', joshua: 'MEMBER', bernard: 'MEMBER' });
    await addMembers(ops, { benji: 'ADMIN', joshua: 'MEMBER', victoria: 'MEMBER', emmanueln: 'MEMBER' });
    await addMembers(mkt, { victoria: 'ADMIN', emmanueln: 'MEMBER', joshua: 'MEMBER' });

    const orgs = await seedCrm(sales);
    let cards = 0;
    cards += await seedBoard(company, 'joshua', 'Company priorities · Q1 2027', { Growth: 'green', Product: 'blue', Money: 'yellow', Team: 'purple' }, [
      { title: 'Now', cards: [
        { title: 'Host facelift launch in February', due: 60, members: ['emmanuelh', 'andre'], labels: ['Product'] },
        { title: '50 venues on Evoke by end of Q1', due: 90, members: ['benji'], labels: ['Growth'] },
        { title: 'Same-day payouts for every organiser', members: ['emmanuelh'], labels: ['Money', 'Product'] },
      ] },
      { title: 'Next', cards: [
        { title: 'Copperbelt expansion: Kitwe and Ndola', members: ['benji', 'emmanueln'], labels: ['Growth'] },
        { title: 'Creator programme with tracked links', members: ['victoria'], labels: ['Growth'] },
      ] },
      { title: 'Later', cards: [{ title: 'Seated events and table plans', labels: ['Product'] }, { title: 'Second payments provider as a fallback', labels: ['Money'] }] },
      { title: 'Done', cards: [{ title: 'December payout outage review', labels: ['Money'] }, { title: 'Backboard for the whole team', members: ['emmanuelh'], labels: ['Team'] }] },
    ]);
    cards += await seedBoard(company, 'joshua', 'Hiring', { Engineering: 'blue', Sales: 'green', Operations: 'orange' }, [
      { title: 'Open roles', cards: [{ title: 'Field sales: Copperbelt', labels: ['Sales'] }, { title: 'Door and events crew lead', labels: ['Operations'] }] },
      { title: 'Interviewing', cards: [{ title: 'Mobile engineer (React Native)', due: 6, members: ['emmanuelh'], labels: ['Engineering'] }] },
      { title: 'Offer out', cards: [{ title: 'Partnerships associate', due: 3, members: ['joshua'], labels: ['Sales'] }] },
      { title: 'Joined', cards: [{ title: 'QA tester', members: ['bernard'], labels: ['Engineering'] }] },
    ]);
    cards += await seedBoard(sales, 'emmanueln', 'Partnerships', { Brand: 'pink', Venue: 'orange', Creator: 'purple', Media: 'blue' }, [
      { title: 'Ideas', cards: [{ title: 'Creator promo-code programme', members: ['victoria'], labels: ['Creator'] }, { title: 'Radio "on Evoke this weekend" segment', labels: ['Media'] }] },
      { title: 'In progress', cards: [
        { title: 'Venue partner pack v2', due: 3, members: ['benji'], labels: ['Venue'], desc: 'One page for venue managers: free scanning, mobile money at the door, payouts the same day.' },
        { title: 'Brewery house-nights proposal', due: -2, members: ['emmanueln'], labels: ['Brand'] },
        { title: 'Agency fee sheet for brand launches', due: 5, members: ['emmanueln'], labels: ['Brand'] },
      ] },
      { title: 'Done', cards: [{ title: 'Fee sheet for promoters', labels: ['Venue'] }, { title: 'Partner deck v1', members: ['joshua'] }] },
    ]);
    cards += await seedBoard(eng, 'emmanuelh', 'Host app sprint 13', { Bug: 'red', Feature: 'blue', Payments: 'yellow', Android: 'green', iOS: 'gray' }, [
      { title: 'Backlog', cards: [{ title: 'Offline scanning queue', labels: ['Feature'] }, { title: 'Organiser payouts history screen', labels: ['Feature', 'Payments'] }, { title: 'Dark mode for the host app', labels: ['Feature'] }] },
      { title: 'To do', cards: [{ title: 'Ticket scan is slow on older Android phones', due: 2, members: ['andre'], labels: ['Bug', 'Android'] }, { title: 'Refunds for cancelled events', due: 5, labels: ['Feature', 'Payments'] }] },
      { title: 'In progress', cards: [
        { title: 'Retry mobile money status before failing a payment', due: 1, members: ['andre'], labels: ['Payments'], desc: 'Ask the provider for the final status before marking a payment failed.' },
        { title: 'Seat maps for seated events', members: ['tyrique'], labels: ['Feature'] },
      ] },
      { title: 'In review', cards: [{ title: 'Guest checkout: phone number validation', members: ['tyrique', 'bernard'], labels: ['Bug'] }] },
      { title: 'Done', cards: [{ title: 'Ticket email template refresh', labels: ['Feature'] }, { title: 'Crash going back from the ticket screen', members: ['bernard'], labels: ['Bug', 'iOS'] }] },
    ]);
    cards += await seedBoard(eng, 'emmanuelh', 'Bugs from QA', { Urgent: 'red', High: 'orange', Medium: 'yellow', Low: 'gray' }, [
      { title: 'New', cards: [{ title: 'Spinner keeps going after a successful payment', members: ['bernard'], labels: ['Urgent'] }, { title: 'Wrong total on the confirmation sheet', labels: ['High'] }] },
      { title: 'Fixing', cards: [{ title: 'Button needs two taps on first open', members: ['andre'], labels: ['Medium'] }] },
      { title: 'Fixed, needs QA', cards: [{ title: 'Event date cut off on small phones', members: ['tyrique'], labels: ['Low'] }] },
    ]);
    cards += await seedBoard(product, 'andre', 'Roadmap 2027', { Attendee: 'blue', Host: 'purple', Payments: 'yellow', Platform: 'gray' }, [
      { title: 'Exploring', cards: [{ title: 'Group tickets and splitting the bill', labels: ['Attendee', 'Payments'] }, { title: 'Organiser analytics: who came back', labels: ['Host'] }] },
      { title: 'Planned', cards: [{ title: 'Rotating QR on tickets', labels: ['Attendee', 'Platform'], members: ['emmanuelh'] }, { title: 'Season passes', labels: ['Host'] }] },
      { title: 'Building', cards: [{ title: 'Host facelift', due: 60, labels: ['Host'], members: ['emmanuelh', 'andre'] }, { title: 'Per-event discounts', labels: ['Payments'], members: ['andre'] }] },
      { title: 'Shipped', cards: [{ title: 'Guest checkout', labels: ['Attendee'] }, { title: 'Same-day withdrawals', labels: ['Payments'] }] },
    ]);
    cards += await seedBoard(ops, 'benji', 'December events', { Door: 'orange', Venue: 'green', Payout: 'yellow' }, [
      { title: 'Planning', cards: [{ title: 'New Year party: door staff and scanners', due: 20, members: ['benji'], labels: ['Door'] }, { title: 'Comedy night: venue walkthrough', due: 6, members: ['victoria'], labels: ['Venue'] }] },
      { title: 'This week', cards: [{ title: 'Wristbands for the jazz evening', due: 2, members: ['benji'], labels: ['Door'] }, { title: 'Brief the door team on mobile money at the gate', due: -1, members: ['joshua'], labels: ['Door'] }] },
      { title: 'Settling', cards: [{ title: 'Kitwe show: organiser payout', due: 1, members: ['emmanueln'], labels: ['Payout'] }] },
      { title: 'Done', cards: [{ title: 'Lusaka food market: scanners returned', labels: ['Door'] }] },
    ]);
    cards += await seedBoard(mkt, 'victoria', 'Content calendar · December', { Instagram: 'pink', TikTok: 'gray', WhatsApp: 'green', Radio: 'blue' }, [
      { title: 'Ideas', cards: [{ title: '"How to pay with mobile money" explainer', labels: ['TikTok'] }, { title: 'Organiser spotlight series', labels: ['Instagram'] }] },
      { title: 'Making', cards: [{ title: 'This weekend on Evoke: carousel', due: 1, members: ['victoria'], labels: ['Instagram'] }, { title: 'Creator reel with Chalo', due: 4, members: ['victoria', 'emmanueln'], labels: ['TikTok'] }] },
      { title: 'Scheduled', cards: [{ title: 'New Year countdown story', due: 27, labels: ['Instagram', 'WhatsApp'] }, { title: 'Radio 5 weekend read-out', due: 2, labels: ['Radio'] }] },
      { title: 'Posted', cards: [{ title: 'Comedy night recap', labels: ['Instagram'] }] },
    ]);
    const builds = await seedQa(eng);
    console.log(`Seeded: 6 workspaces, ${orgs} organisations, ${cards} cards on 8 boards, ${builds} QA builds.`);
  }
  console.log('\nSign in as admin@evoke.test. Team accounts (same password, for seeing things as them):');
  for (const p of PEOPLE) console.log(`  ${p.email.padEnd(26)} ${p.name}`);
  if (!process.env.SEED_PASSWORD) console.log(`\nPassword: ${PASSWORD}   (shown once; set SEED_PASSWORD to choose it)`);
  await db.destroy();
}

main().catch(async (e) => {
  console.error(e);
  await db.destroy();
  process.exit(1);
});
