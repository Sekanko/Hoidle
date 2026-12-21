/** Remembered in localStorage so accepting necessary cookies does not itself set a cookie. */
export const COOKIE_CONSENT_KEY = "hoidle:cookie-consent";

const NECESSARY = "necessary";

const listeners = new Set<() => void>();

export function subscribeCookieConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The server has no localStorage, so the dialog stays out of the prerendered page. */
export function consentGrantedOnServer(): boolean {
  return true;
}

export function hasNecessaryCookieConsent(): boolean {
  try {
    return localStorage.getItem(COOKIE_CONSENT_KEY) === NECESSARY;
  } catch {
    return false;
  }
}

export function acceptNecessaryCookies(): boolean {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, NECESSARY);
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}
