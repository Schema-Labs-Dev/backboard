// Workspace types: what a workspace is for, and the sections it shows.
// Mirrors server/extensions/workspace/common/types.ts.
import {
  BriefcaseIcon,
  BuildingOffice2Icon,
  CalendarDaysIcon,
  CodeBracketIcon,
  LightBulbIcon,
  MegaphoneIcon,
} from '@heroicons/react/24/outline';
import type { ComponentType, SVGProps } from 'react';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectActiveWorkspace } from './duck/workspaceDuck';
import type { WorkspaceModule, WorkspaceModules, WorkspaceType } from './api';

export const WORKSPACE_TYPES: {
  value: WorkspaceType;
  label: string;
  description: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  modules: WorkspaceModules;
  /** Board templates offered first when creating a board here. */
  templates: string[];
}[] = [
  {
    value: 'company',
    label: 'Company',
    description: 'Everything in one place: boards, the CRM and the roadmap.',
    icon: BuildingOffice2Icon,
    modules: { crm: true, sprints: true, roadmap: true, content: false, events: false, qa: true },
    templates: ['blank', 'sprint', 'roadmap', 'ops'],
  },
  {
    value: 'engineering',
    label: 'Engineering',
    description: 'Sprints, bugs and releases for the apps and the platform.',
    icon: CodeBracketIcon,
    modules: { crm: false, sprints: true, roadmap: false, content: false, events: false, qa: true },
    templates: ['sprint', 'bugs', 'blank'],
  },
  {
    value: 'product',
    label: 'Product',
    description: 'The roadmap, specs and what we ship next.',
    icon: LightBulbIcon,
    modules: { crm: false, sprints: true, roadmap: true, content: false, events: false, qa: true },
    templates: ['roadmap', 'sprint', 'blank'],
  },
  {
    value: 'sales',
    label: 'Sales & partnerships',
    description: 'The CRM: venues, organisers, creators and partners.',
    icon: BriefcaseIcon,
    modules: { crm: true, sprints: false, roadmap: false, content: false, events: false, qa: false },
    templates: ['blank', 'ops'],
  },
  {
    value: 'operations',
    label: 'Operations',
    description: 'Events, checklists and the running of the company.',
    icon: CalendarDaysIcon,
    modules: { crm: false, sprints: false, roadmap: false, content: false, events: true, qa: false },
    templates: ['event', 'ops', 'blank'],
  },
  {
    value: 'marketing',
    label: 'Marketing',
    description: 'Campaigns and the content calendar.',
    icon: MegaphoneIcon,
    modules: { crm: false, sprints: false, roadmap: false, content: true, events: false, qa: false },
    templates: ['content', 'blank'],
  },
];

export const MODULE_INFO: { value: WorkspaceModule; label: string; description: string }[] = [
  { value: 'crm', label: 'CRM', description: 'Pipeline, organisations, contacts and follow-ups.' },
  { value: 'sprints', label: 'Sprints', description: 'Engineering boards, bugs and releases.' },
  { value: 'qa', label: 'QA', description: 'Test plans for each build, testers\' runs, results and reports.' },
  { value: 'roadmap', label: 'Roadmap', description: 'Product plans across boards.' },
  { value: 'events', label: 'Events', description: 'Event launches and checklists.' },
  { value: 'content', label: 'Content', description: 'The content calendar.' },
];

export const typeInfo = (t: WorkspaceType | undefined) => WORKSPACE_TYPES.find((x) => x.value === (t ?? 'company')) ?? WORKSPACE_TYPES[0]!;

/** The active workspace's modules (a workspace from before types counts as "company"). */
export function useWorkspaceModules(): WorkspaceModules {
  const ws = useAppSelector(selectActiveWorkspace);
  return ws?.modules ?? typeInfo(ws?.type).modules;
}
