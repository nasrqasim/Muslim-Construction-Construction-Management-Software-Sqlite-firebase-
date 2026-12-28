import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { UserRole } from './constants';
import { ROLE_PERMISSIONS } from './constants';

const COOKIE_NAME = 'mcw_erp_session';

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET?.trim() ||
    'muslim-construction-winder-erp-dev-secret-key-2026-roonjha';
  return new TextEncoder().encode(secret);
}

export interface SessionUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  expiresAt?: string | null;
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    expiresAt: user.expiresAt || null,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || !payload.username || !payload.role) return null;
    const expiresAt = payload.expiresAt ? String(payload.expiresAt) : null;
    if (expiresAt && Date.now() > Date.parse(expiresAt)) {
      return null;
    }
    return {
      id: String(payload.sub),
      username: String(payload.username),
      fullName: String(payload.fullName || payload.username),
      role: payload.role as UserRole,
      expiresAt,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const token = await createSessionToken(user);
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(): void {
  cookies().set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireAuth(
  permission?: keyof (typeof ROLE_PERMISSIONS)[UserRole]
): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error('UNAUTHORIZED');
  }
  if (permission && !ROLE_PERMISSIONS[user.role]?.[permission]) {
    throw new Error('FORBIDDEN');
  }
  return user;
}
