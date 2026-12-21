/** Must stay in sync with `images.remotePatterns` in next.config.ts: next/image throws for any other host. */
const AVATAR_HOST = "cdn.discordapp.com";
const AVATAR_PATH_PREFIX = "/avatars/";

export function isAllowedAvatarUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.hostname === AVATAR_HOST &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    url.pathname.startsWith(AVATAR_PATH_PREFIX) &&
    !url.pathname.includes("..")
  );
}

export function safeAvatarUrl(value: unknown): string | null {
  return isAllowedAvatarUrl(value) ? value : null;
}
