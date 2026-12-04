// Rotates a refresh token: marks old token revoked, inserts a new one.
import { randomBytes } from 'crypto';
import { generateId } from '../../../../common/uuid';
import { db } from '../../../../common/db';
import { jwtConfig } from '../../common/config/jwt';

const REUSE_GRACE_MS = 30_000;

interface RotateResult {
  status: 200 | 401;
  token?: string;
  userId?: string;
  name?: string;
}

// Validates old refresh token, revokes it, and returns a fresh opaque token.
export async function rotateRefreshToken({ token }: { token: string }): Promise<RotateResult> {
  const now = new Date();

  // [why] Two refreshes can race with the same cookie (two tabs opening, the
  // app's startup refresh running twice). The first rotates the token; without
  // a grace window the second finds it revoked and signs the person out.
  // A token rotated in the last 30 seconds still refreshes.
  const graceStart = new Date(now.getTime() - REUSE_GRACE_MS);
  const row = await db('refresh_tokens')
    .where({ token })
    .where('expires_at', '>', now)
    .where((q) => q.whereNull('revoked_at').orWhere('revoked_at', '>', graceStart))
    .first();

  if (!row) {
    return { status: 401, name: 'refresh-token-invalid' };
  }

  // Revoke the old token (once; a reuse within the grace window keeps the first time).
  await db('refresh_tokens').where({ id: row.id }).whereNull('revoked_at').update({ revoked_at: now });

  // Issue a new refresh token.
  const newToken = randomBytes(32).toString('hex');
  const expiresAt = new Date(now.getTime() + jwtConfig.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  await db('refresh_tokens').insert({
    id: generateId(),
    user_id: row.user_id,
    token: newToken,
    expires_at: expiresAt,
    created_at: now,
  });

  return { status: 200, token: newToken, userId: row.user_id };
}
