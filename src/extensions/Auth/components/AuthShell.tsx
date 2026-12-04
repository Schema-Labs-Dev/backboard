// Sign in, sign up and the account emails' pages share this frame: Backboard's
// story on the left (hidden on small screens), the form on the right.
import type { ReactNode } from 'react';
import { CheckIcon } from '@heroicons/react/24/outline';
import { Logo } from '~/common/components/Logo';
import { cn } from '~/common/utils/cn';

const POINTS = [
  'Sales and partnerships: every venue, organiser and creator, with a next step and an owner',
  'Engineering: boards, sprints and QA for every build',
  'Operations: events, requests and the running of Evoke',
];

export default function AuthShell({ children, center }: { children: ReactNode; center?: boolean }) {
  return (
    <main className="grid min-h-screen bg-bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-[#17153b] p-12 text-white lg:flex lg:flex-col">
        {/* [theme-exception] the brand panel is ink in both themes */}
        {/* The grain photo the admin dashboard uses, mirrored so its dark corner sits
            under the text; the navy underneath keeps it on-brand if it's slow. */}
        <img
          src="https://images.unsplash.com/photo-1635776062127-d379bfcba9f8?w=1600&q=80&auto=format&fit=crop"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-x-[-1] object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(100deg, rgba(12,10,32,0.88) 0%, rgba(12,10,32,0.62) 45%, rgba(12,10,32,0.18) 100%)' }}
        />
        <img src="/brand/backboard-logo-white.svg" alt="Backboard" className="relative h-7 w-auto self-start" />
        <div className="relative mt-auto max-w-md">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/60">Evoke's workplace</p>
          <h2 className="mt-3 text-[34px] font-semibold leading-[1.15] tracking-[-0.02em]">Everything the team works on, in one place.</h2>
          <ul className="mt-8 grid gap-3.5">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3 text-[15px] leading-snug text-white/80">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10">
                  <CheckIcon className="h-3 w-3" strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-white/40">For the Evoke team · @evoke.black accounts</p>
      </aside>

      <section className="flex flex-col px-6 py-8 sm:px-12">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className={cn('mx-auto my-auto w-full max-w-[400px] py-10', center && 'text-center')}>{children}</div>
      </section>
    </main>
  );
}
