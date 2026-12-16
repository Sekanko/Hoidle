import { eraseDeletedAccount } from "@/server/auth/erase-deleted-account";
import { createSekankoClient } from "@/server/auth/sekanko-oidc";

const SECEVENT = "application/secevent+jwt";
const MAX_TOKEN_LENGTH = 20_000;

/** Receives SekankoAuth's push notice that an account was deleted (RFC 8935). */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== SECEVENT) {
    return reject(415);
  }
  const token = await request.text();
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return reject(400);
  }

  let subject: string;
  try {
    subject = (await createSekankoClient().verifyAccountDeletion(token)).subject;
  } catch (error) {
    console.error("Rejected an account deletion notice", error);
    return reject(401);
  }

  try {
    await eraseDeletedAccount(subject);
  } catch (error) {
    console.error("Could not erase a deleted account", error);
    return reject(500);
  }
  return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
}

function reject(status: number): Response {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}
