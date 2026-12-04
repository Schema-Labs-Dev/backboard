// Ported unchanged from evoke/apps/qa/src/lib/template.ts (qa.evoke.black).
/**
 * qa-template.md → a build's QA plan.
 *
 *   ---
 *   app: Evoke Host
 *   version: 1.1.0
 *   build: 53
 *   platform: iOS TestFlight      (optional, like every key below)
 *   api: dev-api.evoke.black
 *   channel: preview
 *   commit: 2377c56
 *   date: 2026-10-27
 *   ---
 *   # Title of the round
 *   Intro paragraph(s).
 *
 *   ## Before you start          ← no test lines: an info section (markdown)
 *   - Bullets, **bold**, `code`
 *
 *   ## A · Create an event       ← "<code> · <title>" with test lines: a checklist
 *   Tags: EVOKE-105, 352
 *   - A1 | What to do | What should happen
 *
 * Pure (no Node or React imports) so tests run it under plain Node.
 */

export interface TemplateCase {
  code: string;
  steps: string;
  expected: string;
}

export interface TemplateSection {
  code: string;
  title: string;
  tags: string[];
  cases: TemplateCase[];
}

export interface TemplateInfo {
  title: string;
  body: string;
}

export interface ParsedTemplate {
  app: string;
  version: string;
  build: string;
  platform: string | null;
  api: string | null;
  channel: string | null;
  commit: string | null;
  date: string | null;
  title: string;
  intro: string;
  info: TemplateInfo[];
  sections: TemplateSection[];
}

export class TemplateError extends Error {}

const CASE_LINE = /^[-*]\s+([A-Za-z]{1,3}\d{1,3})\s*\|\s*(.+?)\s*\|\s*(.+?)\s*$/;
const SECTION_HEAD = /^##\s+(.+?)\s*$/;
// "A · Title", "A - Title", "A: Title", "Checklist A · Title"
const SECTION_CODE = /^(?:checklist\s+)?([A-Za-z]{1,3})\s*[·:\-–—]\s*(.+)$/i;

function frontMatter(text: string): { meta: Record<string, string>; rest: string } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[0]?.trim() !== '---') return { meta: {}, rest: lines.join('\n') };
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (end === -1) throw new TemplateError('The front matter (between the --- lines) is never closed.');
  const meta: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const m = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(line.trim());
    if (m) meta[m[1]!.toLowerCase()] = m[2]!.trim().replace(/^["']|["']$/g, '');
  }
  return { meta, rest: lines.slice(end + 1).join('\n') };
}

export function parseTemplate(text: string): ParsedTemplate {
  const { meta, rest } = frontMatter(text);
  for (const key of ['app', 'version', 'build']) {
    if (!meta[key]) throw new TemplateError(`The front matter needs "${key}:".`);
  }

  let title = '';
  const introLines: string[] = [];
  const info: TemplateInfo[] = [];
  const sections: TemplateSection[] = [];
  let current: { heading: string; lines: string[] } | null = null;

  const close = () => {
    if (!current) return;
    const cases: TemplateCase[] = [];
    const tags: string[] = [];
    const body: string[] = [];
    for (const raw of current.lines) {
      const line = raw.trim();
      const c = CASE_LINE.exec(line);
      if (c) {
        cases.push({ code: c[1]!.toUpperCase(), steps: c[2]!, expected: c[3]! });
        continue;
      }
      const t = /^tags\s*:\s*(.+)$/i.exec(line);
      if (t) {
        tags.push(...t[1]!.split(',').map((s) => s.trim()).filter(Boolean));
        continue;
      }
      body.push(raw);
    }
    if (cases.length > 0) {
      const m = SECTION_CODE.exec(current.heading);
      const code = (m ? m[1]! : String.fromCharCode(65 + sections.length)).toUpperCase();
      sections.push({ code, title: m ? m[2]!.trim() : current.heading, tags, cases });
    } else {
      info.push({ title: current.heading, body: body.join('\n').trim() });
    }
    current = null;
  };

  for (const line of rest.split('\n')) {
    const h1 = /^#\s+(.+?)\s*$/.exec(line);
    if (h1 && !title && !current) {
      title = h1[1]!;
      continue;
    }
    const h2 = SECTION_HEAD.exec(line);
    if (h2) {
      close();
      current = { heading: h2[1]!, lines: [] };
      continue;
    }
    if (current) current.lines.push(line);
    else introLines.push(line);
  }
  close();

  if (sections.length === 0) {
    throw new TemplateError('No test cases found. Write them as "- A1 | What to do | What should happen" under a "## A · Section" heading.');
  }
  const seen = new Set<string>();
  for (const s of sections) {
    for (const c of s.cases) {
      if (seen.has(c.code)) throw new TemplateError(`Test ${c.code} appears twice; every test needs its own code.`);
      seen.add(c.code);
    }
  }

  return {
    app: meta.app!,
    version: meta.version!,
    build: meta.build!,
    platform: meta.platform || null,
    api: meta.api || null,
    channel: meta.channel || null,
    commit: meta.commit || null,
    date: meta.date || null,
    title: title || `${meta.app} ${meta.version} (${meta.build})`,
    intro: introLines.join('\n').trim(),
    info,
    sections,
  };
}

export function caseCount(t: Pick<ParsedTemplate, 'sections'>) {
  return t.sections.reduce((n, s) => n + s.cases.length, 0);
}
