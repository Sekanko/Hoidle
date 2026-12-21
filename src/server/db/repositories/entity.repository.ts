import "server-only";

import { connectToDatabase } from "../connection";
import { type EntityDocument, EntityModel } from "../models/entity.model";

export type EntityMedia = {
  s3Key: string;
  cropFocus: { x: number; y: number; rotation: number };
};

export type EntityRecord = {
  name: string;
  slug: string;
  attributes: Record<string, unknown>;
  media: EntityMedia | null;
  isActive: boolean;
  createdAt: Date;
  publishedAt: Date | null;
};

export type EntityUpsert = {
  name: string;
  slug: string;
  attributes: Record<string, unknown>;
  /** Applied only when the entity is inserted; existing entities keep their dates. */
  createdAt: Date;
  publishedAt: Date | null;
};

export type UpsertSummary = { inserted: number; updated: number };

export interface EntityRepository {
  findActive(): Promise<EntityRecord[]>;
  findBySlug(slug: string): Promise<EntityRecord | null>;
  /** Inserts new entities and refreshes name/attributes of existing ones matched by slug. */
  upsertBySlug(entities: readonly EntityUpsert[]): Promise<UpsertSummary>;
  /** Resolves to `false` when no entity has the slug. */
  setMedia(slug: string, media: EntityMedia): Promise<boolean>;
}

/** How long the active catalog is reused; guesses and the clue image would otherwise load it on every request. */
const ACTIVE_CACHE_TTL_MS = 60_000;

type ActiveCache = { records: EntityRecord[]; expiresAt: number } | null;

// Anchored on globalThis because route handlers and server actions may get separate copies of this module.
const cacheHolder = globalThis as typeof globalThis & {
  __hoidleActiveEntities?: { value: ActiveCache; generation: number };
};
const activeCache = (cacheHolder.__hoidleActiveEntities ??= { value: null, generation: 0 });

/** Call after any write to the entities collection so admins see their edit at once. */
export function invalidateActiveEntitiesCache(): void {
  activeCache.value = null;
  // A findActive that started before this call must not store what it read.
  activeCache.generation += 1;
}

export function createMongoEntityRepository(): EntityRepository {
  return {
    async findActive() {
      const cached = activeCache.value;
      if (cached && cached.expiresAt > Date.now()) return cached.records;

      const generation = activeCache.generation;
      await connectToDatabase();
      const documents = await EntityModel.find({ isActive: true }).lean();
      const records = documents.map(toEntityRecord);
      if (generation === activeCache.generation) {
        activeCache.value = { records, expiresAt: Date.now() + ACTIVE_CACHE_TTL_MS };
      }
      return records;
    },

    async findBySlug(slug) {
      await connectToDatabase();
      const document = await EntityModel.findOne({ slug }).lean();
      return document ? toEntityRecord(document) : null;
    },

    async upsertBySlug(entities) {
      if (entities.length === 0) return { inserted: 0, updated: 0 };

      await connectToDatabase();
      const now = new Date();
      const result = await EntityModel.bulkWrite(
        entities.map((entity) => ({
          updateOne: {
            filter: { slug: entity.slug },
            update: {
              $set: { name: entity.name, attributes: entity.attributes, updatedAt: now },
              $setOnInsert: {
                slug: entity.slug,
                isActive: true,
                media: null,
                createdAt: entity.createdAt,
                publishedAt: entity.publishedAt,
              },
            },
            upsert: true,
          },
        })),
        { ordered: true, timestamps: false },
      );
      invalidateActiveEntitiesCache();
      return { inserted: result.upsertedCount, updated: result.matchedCount };
    },

    async setMedia(slug, media) {
      await connectToDatabase();
      const result = await EntityModel.updateOne(
        { slug },
        { $set: { media } },
        { runValidators: true },
      );
      invalidateActiveEntitiesCache();
      return result.matchedCount > 0;
    },
  };
}

function toEntityRecord(document: EntityDocument): EntityRecord {
  return {
    name: document.name,
    slug: document.slug,
    attributes: (document.attributes ?? {}) as Record<string, unknown>,
    media: document.media
      ? {
          s3Key: document.media.s3Key,
          cropFocus: {
            x: document.media.cropFocus.x,
            y: document.media.cropFocus.y,
            rotation: document.media.cropFocus.rotation ?? 0,
          },
        }
      : null,
    isActive: document.isActive,
    createdAt: document.createdAt,
    publishedAt: document.publishedAt ?? null,
  };
}
