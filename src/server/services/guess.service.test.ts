// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import type { AttributeDefinition } from "@/shared/game-config.schema";

import type { EntityRecord, EntityRepository } from "../db/repositories/entity.repository";
import type { GameConfigRepository } from "../db/repositories/game-config.repository";
import { selectDailyEntity } from "./daily-selector.service";
import { isGuessable, submitGuess } from "./guess.service";

const SECRET = "test-secret-0123456789";
const PUBLISHED = new Date("2025-01-01T00:00:00Z");
const NOW = new Date("2026-07-01T10:00:00Z");

const DEFINITIONS: AttributeDefinition[] = [
  { key: "ideology", label: "Ideology", type: "exact", order: 0 },
  { key: "stability", label: "Stability", type: "number", order: 1 },
];

function entity(slug: string, overrides: Partial<EntityRecord> = {}): EntityRecord {
  return {
    name: slug.toUpperCase(),
    slug,
    attributes: { ideology: "Democratic", stability: slug.length * 10 },
    media: null,
    isActive: true,
    createdAt: new Date(PUBLISHED.getTime() + slug.charCodeAt(0)),
    publishedAt: PUBLISHED,
    ...overrides,
  };
}

const POOL = ["chile", "peru", "australia", "bulgaria", "denmark", "estonia"].map((slug) =>
  entity(slug),
);

function withMedia(record: EntityRecord): EntityRecord {
  return { ...record, media: { s3Key: `entities/${record.slug}.webp`, cropFocus: { x: 0.5, y: 0.5, rotation: 0 } } };
}

const POOL_WITH_MEDIA = POOL.map(withMedia);

function deps(pool: EntityRecord[] = POOL, now = NOW) {
  const entities: EntityRepository = {
    findActive: vi.fn().mockResolvedValue(pool),
    findBySlug: vi.fn(),
    upsertBySlug: vi.fn(),
    setMedia: vi.fn(),
  };
  const gameConfig: GameConfigRepository = {
    getAttributes: vi.fn().mockResolvedValue(DEFINITIONS),
    saveAttributes: vi.fn(),
  };
  return { entities, gameConfig, secret: SECRET, now };
}

function targetFor(puzzleDate: string, mode: "classic" | "borders", pool = POOL) {
  return selectDailyEntity(pool, { puzzleDate, mode, secret: SECRET })!;
}

describe("submitGuess", () => {
  it("marks the daily target as correct with every attribute exact", async () => {
    const target = targetFor("2026-07-01", "classic");

    const outcome = await submitGuess({ mode: "classic", slug: target.slug }, deps());

    expect(outcome).toEqual({
      ok: true,
      response: {
        puzzleDate: "2026-07-01",
        correct: true,
        guess: { slug: target.slug, name: target.name, values: target.attributes },
        results: { ideology: "exact", stability: "exact" },
      },
    });
  });

  it("compares a wrong guess against the daily target", async () => {
    const target = targetFor("2026-07-01", "classic");
    const guess = POOL.find((e) => e.slug !== target.slug && e.slug.length !== target.slug.length)!;

    const outcome = await submitGuess({ mode: "classic", slug: guess.slug }, deps());

    expect(outcome.ok && outcome.response).toMatchObject({
      correct: false,
      results: {
        ideology: "exact",
        stability: target.slug.length > guess.slug.length ? "higher" : "lower",
      },
    });
  });

  it("never includes the target in the response for a wrong guess", async () => {
    const target = targetFor("2026-07-01", "classic");
    const guess = POOL.find((e) => e.slug !== target.slug)!;

    const outcome = await submitGuess({ mode: "classic", slug: guess.slug }, deps());

    expect(JSON.stringify(outcome)).not.toContain(target.slug);
    expect(JSON.stringify(outcome)).not.toContain(target.name);
  });

  it("checks borders guesses for correctness only, without loading attributes", async () => {
    const target = targetFor("2026-07-01", "borders", POOL_WITH_MEDIA);
    const dependencies = deps(POOL_WITH_MEDIA);

    const outcome = await submitGuess({ mode: "borders", slug: target.slug }, dependencies);

    expect(outcome).toEqual({
      ok: true,
      response: {
        puzzleDate: "2026-07-01",
        correct: true,
        guess: { slug: target.slug, name: target.name, values: {} },
        results: {},
      },
    });
    expect(dependencies.gameConfig.getAttributes).not.toHaveBeenCalled();
  });

  it("picks the borders answer only from entities that have an image", async () => {
    const withImage = POOL.map((e, i) => (i % 2 === 0 ? withMedia(e) : e));
    const imaged = withImage.filter((e) => e.media !== null);
    const target = targetFor("2026-07-01", "borders", imaged);

    const outcome = await submitGuess({ mode: "borders", slug: target.slug }, deps(withImage));
    expect(outcome).toMatchObject({ ok: true, response: { correct: true } });

    for (const { slug } of withImage.filter((e) => e.media === null)) {
      const miss = await submitGuess({ mode: "borders", slug }, deps(withImage));
      expect(miss).toMatchObject({ ok: true, response: { correct: false } });
    }
  });

  it("still accepts borders guesses of entities without an image", async () => {
    const pool = [withMedia(POOL[0]), ...POOL.slice(1)];

    const outcome = await submitGuess({ mode: "borders", slug: POOL[1].slug }, deps(pool));

    expect(outcome).toMatchObject({ ok: true, response: { correct: false } });
  });

  it("reports no borders puzzle when no entity has an image", async () => {
    const outcome = await submitGuess({ mode: "borders", slug: POOL[0].slug }, deps());

    expect(outcome).toEqual({ ok: false, code: "NO_PUZZLE" });
  });

  it("uses the Warsaw puzzle day, which starts before UTC midnight", async () => {
    const lateEvening = new Date("2026-07-01T22:30:00Z");
    const warsawTarget = targetFor("2026-07-02", "classic");

    const outcomes = await Promise.all(
      POOL.map((e) => submitGuess({ mode: "classic", slug: e.slug }, deps(POOL, lateEvening))),
    );
    const correctSlugs = outcomes.flatMap((o, i) => (o.ok && o.response.correct ? [POOL[i].slug] : []));

    expect(correctSlugs).toEqual([warsawTarget.slug]);
    expect(outcomes.every((o) => o.ok && o.response.puzzleDate === "2026-07-02")).toBe(true);
  });

  it("rejects slugs that are not in the active pool", async () => {
    await expect(submitGuess({ mode: "classic", slug: "atlantis" }, deps())).resolves.toEqual({
      ok: false,
      code: "UNKNOWN_ENTITY",
    });
  });

  it("rejects unpublished entities even though they are active", async () => {
    const pool = [...POOL, entity("draft", { publishedAt: null })];

    await expect(
      submitGuess({ mode: "classic", slug: "draft" }, deps(pool)),
    ).resolves.toEqual({ ok: false, code: "UNKNOWN_ENTITY" });
  });

  it("accepts an entity published today as a guess but not as the answer", async () => {
    const fresh = entity("fresh", { publishedAt: new Date("2026-07-01T08:00:00Z") });

    const outcome = await submitGuess({ mode: "classic", slug: "fresh" }, deps([...POOL, fresh]));

    expect(outcome.ok && outcome.response.correct).toBe(false);
  });

  it("reports NO_PUZZLE when nothing was published before today", async () => {
    const fresh = entity("fresh", { publishedAt: new Date("2026-07-01T08:00:00Z") });

    await expect(submitGuess({ mode: "classic", slug: "fresh" }, deps([fresh]))).resolves.toEqual({
      ok: false,
      code: "NO_PUZZLE",
    });
  });

  it("returns only valid values of currently defined attributes", async () => {
    const odd = entity("odd", {
      attributes: { ideology: "Fascist", stability: Number.NaN, removed: "secret" },
    });

    const outcome = await submitGuess({ mode: "classic", slug: "odd" }, deps([...POOL, odd]));

    expect(outcome.ok && outcome.response.guess.values).toEqual({ ideology: "Fascist" });
    expect(outcome.ok && outcome.response.results.stability).toBe("miss");
  });
});

describe("isGuessable", () => {
  it.each([
    [true, PUBLISHED, true],
    [true, null, false],
    [false, PUBLISHED, false],
  ])("isActive=%s publishedAt=%s -> %s", (isActive, publishedAt, expected) => {
    expect(isGuessable({ isActive, publishedAt })).toBe(expected);
  });
});
