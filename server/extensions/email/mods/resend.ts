// Resend (resend.com) sender: Backboard's email goes out from
// noreply@evoke.black through the same Resend account as the Evoke backend.
// Used whenever RESEND_API_KEY is set; SES stays as the fallback.
import type { EmailPayload } from './ses';

export const resendEnabled = () => Boolean(Bun.env.RESEND_API_KEY);

export async function sendViaResend({ to, subject, html, text }: EmailPayload): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Bun.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: Bun.env.EMAIL_FROM ?? 'Backboard <noreply@evoke.black>', to: [to], subject, html, text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
