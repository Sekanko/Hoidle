/** Liveness check for Caddy and the process supervisor. It does not touch MongoDB or storage. */
export function GET(): Response {
  return new Response("ok", {
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
  });
}
