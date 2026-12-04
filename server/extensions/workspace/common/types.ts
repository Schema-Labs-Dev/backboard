// Workspace types and modules. A type seeds which sections a workspace shows
// (the CRM for sales, sprints for engineering…); admins can turn modules on
// or off afterwards. After Linear's teams and ClickUp's spaces.

export const WORKSPACE_TYPES = ['company', 'engineering', 'product', 'sales', 'operations', 'marketing'] as const;
export type WorkspaceType = (typeof WORKSPACE_TYPES)[number];

export const MODULES = ['crm', 'sprints', 'roadmap', 'content', 'events', 'qa'] as const;
export type Module = (typeof MODULES)[number];
export type Modules = Record<Module, boolean>;

const off: Modules = { crm: false, sprints: false, roadmap: false, content: false, events: false, qa: false };

export const DEFAULT_MODULES: Record<WorkspaceType, Modules> = {
  company: { ...off, crm: true, sprints: true, roadmap: true, qa: true },
  engineering: { ...off, sprints: true, qa: true },
  product: { ...off, roadmap: true, sprints: true, qa: true },
  sales: { ...off, crm: true },
  operations: { ...off, events: true },
  marketing: { ...off, content: true },
};

export const isWorkspaceType = (v: unknown): v is WorkspaceType => typeof v === 'string' && (WORKSPACE_TYPES as readonly string[]).includes(v);

/** Stored modules, filled out with the type's defaults for anything missing. */
export function readModules(type: string | null | undefined, stored: unknown): Modules {
  const base = DEFAULT_MODULES[isWorkspaceType(type) ? type : 'company'];
  let parsed: unknown = stored;
  if (typeof stored === 'string') {
    try {
      parsed = JSON.parse(stored);
    } catch {
      parsed = {};
    }
  }
  const out = { ...base };
  if (parsed && typeof parsed === 'object') {
    for (const m of MODULES) {
      const v = (parsed as Record<string, unknown>)[m];
      if (typeof v === 'boolean') out[m] = v;
    }
  }
  return out;
}
