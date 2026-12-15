import { readFile } from "node:fs/promises";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

import { disconnectFromDatabase } from "@/server/db/connection";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { parseCountriesCsv } from "@/server/seed/countries-csv";
import { seedCatalog } from "@/server/seed/seed-catalog";
import { seedMedia } from "@/server/seed/seed-media";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";

async function main() {
  const projectDir = process.cwd();
  loadEnvConfig(projectDir);

  const csvText = await readFile(path.join(projectDir, "data", "countries.csv"), "utf8");
  const entities = createMongoEntityRepository();

  const catalog = await seedCatalog(csvText, {
    gameConfig: createMongoGameConfigRepository(),
    entities,
  });
  console.log(
    `Seeded ${catalog.attributes} attributes and ${catalog.countries} countries ` +
      `(${catalog.inserted} inserted, ${catalog.updated} updated).`,
  );

  const storage = createS3ObjectStorage();
  await storage.ensureBucket();
  const imagesDir = path.join(projectDir, "data", "borders");
  const media = await seedMedia(parseCountriesCsv(csvText).countries, {
    entities,
    storage,
    // Legacy file names point at PNGs; the repo keeps WebP copies with the same base name.
    readImage: (fileName) =>
      readFile(path.join(imagesDir, `${path.parse(fileName).name}.webp`)).catch(() => null),
  });
  console.log(
    `Uploaded ${media.uploaded} border images (${media.skipped} already had one).` +
      (media.missing.length > 0 ? ` Missing files: ${media.missing.join(", ")}.` : ""),
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectFromDatabase);
