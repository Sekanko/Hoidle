/** Remembered in localStorage so accepting necessary cookies does not itself set a cookie. */
export const COOKIE_CONSENT_KEY = "hoidle:cookie-consent";

const NECESSARY = "necessary";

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
    return true;
  } catch {
    return false;
  }
}
