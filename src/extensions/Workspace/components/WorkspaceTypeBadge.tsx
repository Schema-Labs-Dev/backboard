// The workspace type as a small tinted icon + label.
import { cn } from '~/common/utils/cn';
import type { WorkspaceType } from '../api';
import { typeInfo } from '../workspaceTypes';

/** Icon tile colours per type (light and smoke dark). */
export const TYPE_TINT: Record<WorkspaceType, string> = {
  company: 'bg-[#eef1fe] text-[#2747d8] dark:bg-[#2747d8]/20 dark:text-[#8ea2ff]',
  engineering: 'bg-[#ecfdf3] text-[#16a34a] dark:bg-[#16a34a]/20 dark:text-[#5ee08f]',
  product: 'bg-[#f5f0ff] text-[#7c3aed] dark:bg-[#7c3aed]/20 dark:text-[#b69cff]',
  sales: 'bg-[#fff7ed] text-[#ea580c] dark:bg-[#ea580c]/20 dark:text-[#ffa66b]',
  operations: 'bg-[#ecfeff] text-[#0e7490] dark:bg-[#0e7490]/25 dark:text-[#67d8ec]',
  marketing: 'bg-[#fdf2f8] text-[#db2777] dark:bg-[#db2777]/20 dark:text-[#ff8fc4]',
};

export function WorkspaceTypeIcon({ type, size = 36, className }: { type: WorkspaceType | undefined; size?: number; className?: string | undefined }) {
  const info = typeInfo(type);
  const Icon = info.icon;
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-[10px]', TYPE_TINT[info.value], className)} style={{ width: size, height: size }}>
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} aria-hidden />
    </span>
  );
}

export default function WorkspaceTypeBadge({ type }: { type: WorkspaceType | undefined }) {
  const info = typeInfo(type);
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold', TYPE_TINT[info.value])}>{info.label}</span>;
}
