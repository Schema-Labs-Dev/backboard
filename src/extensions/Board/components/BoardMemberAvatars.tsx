// BoardMemberAvatars — stacked avatar row for board members (max 5 + overflow badge).
import { initials as toInitials } from '../../../common/utils/initials';
interface Member {
  id: string;
  display_name: string | null;
  email: string;
  avatar_url?: string | null;
}

interface Props {
  members: Member[];
  max?: number;
}

// Darker shades guarantee sufficient contrast against text-inverse (white in light mode)
const COLORS = ['bg-blue-600', 'bg-green-700', 'bg-purple-600', 'bg-pink-600', 'bg-amber-700'];

function initials(member: Member): string {
  return toInitials(member.display_name ?? member.email);
}

const BoardMemberAvatars = ({ members, max = 5 }: Props) => {
  const visible = members.slice(0, max);
  const overflow = members.length - visible.length;

  return (
    <ul className="flex items-center list-none m-0 p-0" aria-label="Board members">
      {visible.map((member, i) => (
        <li
          key={member.id}
          title={member.display_name ?? member.email}
          className={`relative -ml-2 first:ml-0 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-bg-base text-xs font-semibold text-inverse overflow-hidden ${member.avatar_url ? '' : (COLORS[i % COLORS.length] ?? '')}`}
          style={{ zIndex: visible.length - i }}
        >
          {member.avatar_url ? (
            <img
              src={member.avatar_url}
              alt={member.display_name ?? member.email}
              className="h-full w-full object-cover"
              onError={(e) => {
                // Hide broken image and let the initials text show through the parent bg
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            initials(member)
          )}
        </li>
      ))}
      {overflow > 0 && (
        <li
          className="-ml-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-bg-base bg-bg-sunken text-xs font-semibold text-base"
          title={`${String(overflow)} more member${overflow > 1 ? 's' : ''}`}
        >
          +{overflow}
        </li>
      )}
    </ul>
  );
};

export default BoardMemberAvatars;
