// A workspace member's role as a small label.
import type { Role } from '../api';
import { Chip } from '~/common/components/ui';

const ROLE: Record<Role, { label: string; tone: 'blue' | 'violet' | 'green' | 'neutral' }> = {
  OWNER: { label: 'Owner', tone: 'violet' },
  ADMIN: { label: 'Admin', tone: 'blue' },
  MEMBER: { label: 'Member', tone: 'green' },
  VIEWER: { label: 'Viewer', tone: 'neutral' },
};

const RoleBadge = ({ role }: { role: Role }) => {
  const r = ROLE[role] ?? { label: role, tone: 'neutral' as const };
  return (
    <span data-testid={`role-badge-${role}`}>
      <Chip tone={r.tone}>{r.label}</Chip>
    </span>
  );
};

export default RoleBadge;
