// New board: a name and a starting shape. Templates set up the columns for
// the kinds of work Evoke runs on Backboard.
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { XMarkIcon } from '@heroicons/react/24/outline';
import Button from '~/common/components/Button';
import { cn } from '~/common/utils/cn';

export const BOARD_TEMPLATES: { id: string; name: string; description: string; lists: string[] }[] = [
  { id: 'blank', name: 'Blank', description: 'Three columns to start from.', lists: ['To do', 'Doing', 'Done'] },
  { id: 'sprint', name: 'Engineering sprint', description: 'From backlog to shipped, with review.', lists: ['Backlog', 'To do', 'In progress', 'In review', 'Done'] },
  { id: 'roadmap', name: 'Product roadmap', description: 'What we are thinking about, building and have shipped.', lists: ['Ideas', 'Later', 'Next', 'Now', 'Shipped'] },
  { id: 'bugs', name: 'Bugs and QA', description: 'Reported, confirmed, fixing, verifying.', lists: ['Reported', 'Confirmed', 'Fixing', 'Ready to verify', 'Closed'] },
  { id: 'event', name: 'Event launch', description: 'Everything an event needs, by stage.', lists: ['Planning', 'Marketing', 'Tickets live', 'Event day', 'Wrap-up'] },
  { id: 'content', name: 'Content calendar', description: 'Ideas to posted, across our channels.', lists: ['Ideas', 'Writing', 'Design', 'Scheduled', 'Posted'] },
  { id: 'ops', name: 'Team operations', description: 'Recurring company work and admin.', lists: ['This week', 'Waiting on someone', 'Recurring', 'Done'] },
];

interface Props {
  onClose: () => void;
  onCreate: (title: string, lists: string[]) => void;
}

const CreateBoardModal = ({ onClose, onCreate }: Props) => {
  const [title, setTitle] = useState('');
  const [template, setTemplate] = useState('blank');
  const chosen = BOARD_TEMPLATES.find((t) => t.id === template) ?? BOARD_TEMPLATES[0]!;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onCreate(trimmed, chosen.lists);
  };

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#17153b]/30 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-[10vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 rounded-2xl border border-border bg-bg-surface shadow-[0_24px_64px_rgba(23,21,59,0.22)] focus:outline-none">
          <form onSubmit={handleSubmit}>
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <Dialog.Title className="text-base font-semibold text-base">New board</Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-subtle">Name it and pick how it starts. Columns can change any time.</Dialog.Description>
              </div>
              <Dialog.Close className="rounded-lg p-1.5 text-subtle hover:bg-bg-overlay hover:text-base" aria-label="Close">
                <XMarkIcon className="h-5 w-5" />
              </Dialog.Close>
            </div>
            <div className="grid gap-4 px-5 py-5">
              <div>
                <label htmlFor="board-title" className="mb-1 block text-[12px] font-medium text-muted">
                  Name
                </label>
                <input
                  id="board-title"
                  autoFocus
                  type="text"
                  placeholder="e.g. Host app, sprint 12"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-base outline-none placeholder:text-subtle focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </div>
              <div>
                <p className="mb-1.5 text-[12px] font-medium text-muted">Start from</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {BOARD_TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplate(t.id)}
                      aria-pressed={template === t.id}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-colors',
                        template === t.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:border-border-strong hover:bg-bg-overlay/60'
                      )}
                    >
                      <p className="text-sm font-semibold text-base">{t.name}</p>
                      <p className="mt-0.5 text-xs text-subtle">{t.description}</p>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-subtle">Columns: {chosen.lists.join(' → ')}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5">
              <Button type="button" variant="secondary" size="md" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={!title.trim()}>
                Create board
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default CreateBoardModal;
