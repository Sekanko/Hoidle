/** Auth.js uses the secure prefix on HTTPS. Presence alone never grants access. */
export const SESSION_COOKIE_NAMES = ["authjs.session-token", "__Secure-authjs.session-token"] as const;
