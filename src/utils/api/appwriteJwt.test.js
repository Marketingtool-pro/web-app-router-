import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createJWT } = vi.hoisted(() => ({ createJWT: vi.fn() }));
vi.mock('@/utils/auth-client/appwrite', () => ({ appwriteAccount: { createJWT } }));

import { AUTH_USER_KEY } from '@/config';
import { getFreshAppwriteJwt, isJwtFresh } from './appwriteJwt';

const token = (secondsLeft) => `h.${btoa(JSON.stringify({ exp: Date.now() / 1000 + secondsLeft }))}.s`;
const signIn = (access_token) => localStorage.setItem(AUTH_USER_KEY, JSON.stringify({ id: 'u1', access_token }));

describe('getFreshAppwriteJwt', () => {
  beforeEach(() => {
    localStorage.clear();
    createJWT.mockReset();
  });

  it('keeps a token that still has time left', async () => {
    const good = token(600);
    signIn(good);
    await expect(getFreshAppwriteJwt()).resolves.toBe(good);
    expect(createJWT).not.toHaveBeenCalled();
  });

  it('renews an expired token once for parallel calls and stores it', async () => {
    signIn(token(-5));
    createJWT.mockResolvedValue({ jwt: 'new' });
    await expect(Promise.all([getFreshAppwriteJwt(), getFreshAppwriteJwt()])).resolves.toEqual(['new', 'new']);
    expect(createJWT).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(AUTH_USER_KEY))).toEqual({ id: 'u1', access_token: 'new' });
  });

  it('returns the old token when the session is gone', async () => {
    const old = token(-5);
    signIn(old);
    createJWT.mockRejectedValue(new Error('401'));
    await expect(getFreshAppwriteJwt()).resolves.toBe(old);
  });

  it('does not sign a user back in after logout, and asks nothing when signed out', async () => {
    signIn(token(-5));
    createJWT.mockImplementation(async () => {
      localStorage.clear();
      return { jwt: 'new' };
    });
    await getFreshAppwriteJwt();
    expect(localStorage.getItem(AUTH_USER_KEY)).toBeNull();
    await expect(getFreshAppwriteJwt()).resolves.toBe('');
    expect(createJWT).toHaveBeenCalledTimes(1);
  });

  it('treats a broken token as not fresh', () => {
    expect(isJwtFresh('nonsense')).toBe(false);
    expect(isJwtFresh(token(30))).toBe(false);
  });
});
