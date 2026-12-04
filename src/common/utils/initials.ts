// One rule for avatar initials everywhere: letters only (no "(" or "."), first
// letters of the first two words, else the first two letters; emails use the
// part before the @.
export function initials(nameOrEmail: string | null | undefined): string {
  const src = (nameOrEmail ?? '').split('@')[0] ?? '';
  const words = src.split(/[\s._-]+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  if (words.length >= 2) return `${words[0]!.charAt(0)}${words[1]!.charAt(0)}`.toUpperCase();
  return (words[0] ?? '?').slice(0, 2).toUpperCase();
}
