import { readFile } from "node:fs/promises";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

import { disconnectFromDatabase } from "@/server/db/connection";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { seedCatalog } from "@/server/seed/seed-catalog";

async function main() {
  const projectDir = process.cwd();
  loadEnvConfig(projectDir);

  const csvPath = path.join(projectDir, "data", "countries.csv");
  const summary = await seedCatalog(await readFile(csvPath, "utf8"), {
    gameConfig: createMongoGameConfigRepository(),
    entities: createMongoEntityRepository(),
  });

  console.log(
    `Seeded ${summary.attributes} attributes and ${summary.countries} countries ` +
      `(${summary.inserted} inserted, ${summary.updated} updated).`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectFromDatabase);
