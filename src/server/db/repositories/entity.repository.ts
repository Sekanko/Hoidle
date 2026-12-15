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

export function createMongoEntityRepository(): EntityRepository {
  return {
    async findActive() {
      await connectToDatabase();
      const documents = await EntityModel.find({ isActive: true }).lean();
      return documents.map(toEntityRecord);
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
      return { inserted: result.upsertedCount, updated: result.matchedCount };
    },

    async setMedia(slug, media) {
      await connectToDatabase();
      const result = await EntityModel.updateOne(
        { slug },
        { $set: { media } },
        { runValidators: true },
      );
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
