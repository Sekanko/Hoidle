import "server-only";

/** Reads a request body as text, or returns `null` once it exceeds `maxBytes` instead of buffering the rest. */
export async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  if (!request.body) return "";

  // Content-Length may be missing (chunked), so the received bytes are counted as well.
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
}

/**
 * Whether a browser sent this request from another origin. SameSite cookies do not stop other subdomains of the
 * same site, and Route Handlers lack the origin check that Next.js gives Server Actions. Clients that are not
 * browsers omit the header, but they do not carry a victim's cookies either.
 */
export function isCrossOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin";
}
