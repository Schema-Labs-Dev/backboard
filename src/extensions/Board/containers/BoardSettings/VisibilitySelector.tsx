// VisibilitySelector — who can open this board.
import { CheckCircleIcon } from '@heroicons/react/20/solid';
import { GlobeAltIcon, LockClosedIcon, UsersIcon } from '@heroicons/react/24/outline';
import type { ComponentType, SVGProps } from 'react';

export type BoardVisibility = 'PUBLIC' | 'PRIVATE' | 'WORKSPACE';

const OPTIONS: { value: BoardVisibility; label: string; description: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { value: 'WORKSPACE', label: 'Workspace', description: 'Everyone in this workspace', icon: UsersIcon },
  { value: 'PRIVATE', label: 'Private', description: 'Only people added to the board, and workspace admins', icon: LockClosedIcon },
  { value: 'PUBLIC', label: 'Public', description: 'Anyone with the link can view, without signing in', icon: GlobeAltIcon },
];

interface Props {
  value: BoardVisibility;
  onChange: (v: BoardVisibility) => void;
  disabled?: boolean;
}

const VisibilitySelector = ({ value, onChange, disabled = false }: Props) => (
  <div className="space-y-1.5" role="radiogroup" aria-label="Visibility">
    {OPTIONS.map((opt) => {
      const on = value === opt.value;
      const Icon = opt.icon;
      return (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={on}
          disabled={disabled}
          onClick={() => {
            if (!on) onChange(opt.value);
          }}
          className={`relative flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${
            on ? 'border-primary/40 bg-bg-overlay' : 'border-border hover:bg-bg-overlay'
          }`}
        >
          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${on ? 'text-primary' : 'text-subtle'}`} aria-hidden="true" />
          <span className="min-w-0 flex-1 pr-5">
            <span className="block text-sm font-medium text-base">{opt.label}</span>
            <span className="block text-xs text-subtle">{opt.description}</span>
          </span>
          {on ? <CheckCircleIcon className="absolute right-2.5 top-2.5 h-4 w-4 text-primary" aria-hidden="true" /> : null}
        </button>
      );
    })}
  </div>
);

export default VisibilitySelector;
