// @vitest-environment node
import { revalidateTag, updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { bumpCatalogRevision, getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { replaceCountryImage } from "@/server/services/country-image.service";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";

import { POST } from "./route";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  // The real updateTag throws outside a Server Action; a Route Handler must never call it.
  updateTag: vi.fn(() => {
    throw new Error("updateTag can only be called from within a Server Action.");
  }),
}));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({
  bumpCatalogRevision: vi.fn(), getCatalogState: vi.fn(),
}));
vi.mock("@/server/auth/current-user", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/server/db/repositories/entity.repository", () => ({ createMongoEntityRepository: vi.fn() }));
vi.mock("@/server/storage/s3-object-storage", () => ({ createS3ObjectStorage: vi.fn() }));
vi.mock("@/server/services/country-image.service", () => ({ replaceCountryImage: vi.fn() }));

async function upload(slug: string, headers: Record<string, string> = {}) {
  const form = new FormData();
  form.set("image", new File([new Uint8Array([1, 2, 3])], "border.png", { type: "image/png" }));
  const encoded = new Response(form);
  const body = await encoded.arrayBuffer();
  const request = new Request(`http://localhost/api/admin/countries/${slug}/image`, {
    method: "POST",
    body,
    headers: {
      "content-type": encoded.headers.get("content-type") ?? "",
      "content-length": String(body.byteLength),
      ...headers,
    },
  });
  return POST(request, { params: Promise.resolve({ slug }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCatalogState).mockResolvedValue({ maintenance: true, revision: 0, disabledModes: [] });
});

describe("POST /api/admin/countries/[slug]/image", () => {
  it("answers success and expires the catalog cache without updateTag", async () => {
    vi.mocked(replaceCountryImage).mockResolvedValue({ ok: true } as never);

    const response = await upload("france");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true });
    expect(revalidateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.entities, { expire: 0 });
    expect(bumpCatalogRevision).toHaveBeenCalledOnce();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("refuses an upload sent by another subdomain", async () => {
    expect((await upload("france", { "sec-fetch-site": "same-site" })).status).toBe(403);
    expect(replaceCountryImage).not.toHaveBeenCalled();
  });

  it("refuses an upload while the game is live", async () => {
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 0, disabledModes: [] });
    const response = await upload("france");
    expect(response.status).toBe(409);
    expect(replaceCountryImage).not.toHaveBeenCalled();
  });

  it("does not touch the cache when the image is rejected", async () => {
    vi.mocked(replaceCountryImage).mockResolvedValue({ ok: false, message: "Unsupported image." } as never);

    const response = await upload("france");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, message: "Unsupported image." });
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
