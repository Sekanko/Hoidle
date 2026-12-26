import { revalidateTag } from "next/cache";

import { requireAdmin } from "@/server/auth/current-user";
import { bumpCatalogRevision, getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { isCrossOrigin } from "@/server/request-guards";
import { MAINTENANCE_REQUIRED } from "@/server/services/admin-catalog.service";
import { replaceCountryImage } from "@/server/services/country-image.service";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";
import { WEBP_CONTENT_TYPE } from "@/server/services/image-processor.service";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";
import { SLUG_PATTERN } from "@/shared/slug";

const NO_STORE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const MAX_BYTES = 8_000_000;
// Multipart framing around the file; lets us refuse an oversized body before buffering it.
const MULTIPART_OVERHEAD_BYTES = 100_000;

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Context) {
  await requireAdmin();
  const { slug } = await params;
  if (!SLUG_PATTERN.test(slug)) return text(404, "This country does not exist.");

  const country = await createMongoEntityRepository().findBySlug(slug);
  const stored = country?.media ? await createS3ObjectStorage().getObject(country.media.s3Key) : null;
  if (!stored) return text(404, "This country has no border image.");
  return new Response(new Uint8Array(stored), {
    headers: { ...NO_STORE, "Content-Type": WEBP_CONTENT_TYPE },
  });
}

export async function POST(request: Request, { params }: Context) {
  if (isCrossOrigin(request)) return json(403, "Upload images from the admin panel.");
  await requireAdmin();
  const { slug } = await params;
  if (!SLUG_PATTERN.test(slug)) return json(404, "This country does not exist.");

  if (!(await getCatalogState()).maintenance) return json(409, MAINTENANCE_REQUIRED.message);

  const contentLength = request.headers.get("content-length");
  const declaredLength = contentLength === null || contentLength.trim() === "" ? Number.NaN : Number(contentLength);
  if (!Number.isFinite(declaredLength) || declaredLength < 0) return json(411, "Content-Length is required.");
  if (declaredLength > MAX_BYTES + MULTIPART_OVERHEAD_BYTES) return json(413, "Images must be 8 MB or smaller.");

  const file = (await request.formData()).get("image");
  if (!(file instanceof File) || file.size === 0) return json(400, "Choose an image to upload.");
  if (file.size > MAX_BYTES) return json(413, "Images must be 8 MB or smaller.");

  const result = await replaceCountryImage(slug, Buffer.from(await file.arrayBuffer()), {
    entities: createMongoEntityRepository(),
    storage: createS3ObjectStorage(),
  });
  if (!result.ok) return json(400, result.message);
  // updateTag throws outside Server Actions; { expire: 0 } is its Route Handler equivalent (immediate expiry).
  revalidateTag(CATALOG_CACHE_TAGS.entities, { expire: 0 });
  await bumpCatalogRevision();
  return Response.json(result, { headers: NO_STORE });
}

function text(status: number, message: string) {
  return new Response(message, { status, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" } });
}

function json(status: number, message: string) {
  return Response.json({ ok: false, message }, { status, headers: NO_STORE });
}
