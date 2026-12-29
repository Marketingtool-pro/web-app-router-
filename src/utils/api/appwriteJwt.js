import { AUTH_USER_KEY } from '@/config';
import { appwriteAccount } from '@/utils/auth-client/appwrite';

/***************************  APPWRITE JWT  ***************************/

// An Appwrite JWT is short-lived (15 minutes by default). It used to be renewed only by
// getUser(), i.e. on a page reload, so a customer who stayed on one page longer
// than that got "Invalid or expired token" from every Windmill script.
const RENEW_BEFORE_SECONDS = 60;

let renewal = null;

// Stored token, as is.
function getAppwriteJwt() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_USER_KEY))?.access_token || '';
  } catch {
    return '';
  }
}

export function isJwtFresh(token, now = Date.now()) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).exp - now / 1000 > RENEW_BEFORE_SECONDS;
  } catch {
    return false;
  }
}

// Stored token when it is still good, otherwise a new one from the live session.
// Parallel callers share one renewal. If renewal fails, the old token is returned
// and the server gives the real answer.
export async function getFreshAppwriteJwt() {
  const current = getAppwriteJwt();
  if (!current || isJwtFresh(current)) return current;

  renewal ??= appwriteAccount
    .createJWT()
    .then(({ jwt }) => {
      const stored = localStorage.getItem(AUTH_USER_KEY);
      // Signed out while renewing: do not bring the user back
      if (stored) localStorage.setItem(AUTH_USER_KEY, JSON.stringify({ ...JSON.parse(stored), access_token: jwt }));
      return jwt;
    })
    .catch(() => current)
    .finally(() => {
      renewal = null;
    });
  return renewal;
}
