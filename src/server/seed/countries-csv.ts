import "server-only";

import {
  type AttributeDefinition,
  type AttributeType,
  attributeDefinitionSchema,
} from "@/shared/game-config.schema";
import { slugify } from "@/shared/slug";

type ColumnSpec = {
  header: string;
  key: string;
  label: string;
  type: AttributeType;
  withOptions?: boolean;
};

const NAME_HEADER = "Name";
/** Optional column with the legacy border image file name, e.g. `Polska.png`. */
const IMAGE_HEADER = "url";
const NONE_VALUE = "None";

// Order follows the columns of the legacy Hoidle classic table.
const ATTRIBUTE_COLUMNS: readonly ColumnSpec[] = [
  { header: "Continents", key: "continents", label: "Continents", type: "array", withOptions: true },
  { header: "Ideology", key: "ideology", label: "Ideology", type: "exact", withOptions: true },
  {
    header: "Historical faction",
    key: "historicalFactions",
    label: "Historical Factions",
    type: "array",
    withOptions: true,
  },
  { header: "Stability", key: "stability", label: "Stability", type: "number" },
  { header: "National focus tree", key: "nationalFocusTree", label: "National Focus Tree", type: "boolean" },
  { header: "Access to the sea", key: "accessToTheSea", label: "Access To The Sea", type: "boolean" },
  { header: "Train researched", key: "trainResearched", label: "Train Researched", type: "boolean" },
  { header: "Formable nations", key: "formableNations", label: "Formable Nations", type: "array" },
  { header: "Civilian Factories", key: "civilianFactories", label: "Civilian Factories", type: "number" },
];

export type CountryRow = {
  name: string;
  slug: string;
  attributes: Record<string, string | number | boolean | string[]>;
  imageFile?: string;
};

export type ParsedCountries = {
  attributes: AttributeDefinition[];
  countries: CountryRow[];
};

export class CsvParseError extends Error {
  constructor(message: string, readonly line?: number) {
    super(line === undefined ? message : `Line ${line}: ${message}`);
    this.name = "CsvParseError";
  }
}

export function parseCountriesCsv(text: string): ParsedCountries {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const [headerLine, ...rowLines] = lines;
  if (!headerLine?.trim()) throw new CsvParseError("CSV is empty");

  const columnIndex = indexHeaders(splitRow(headerLine));
  const countries: CountryRow[] = [];
  const slugs = new Set<string>();

  rowLines.forEach((rawLine, index) => {
    if (!rawLine.trim()) return;
    const lineNumber = index + 2;
    const cells = splitRow(rawLine);
    if (cells.length !== columnIndex.size) {
      throw new CsvParseError(
        `expected ${columnIndex.size} columns, got ${cells.length}`,
        lineNumber,
      );
    }

    const cell = (header: string) => cells[columnIndex.get(header)!];
    const name = cell(NAME_HEADER);
    if (!name) throw new CsvParseError("name is empty", lineNumber);

    const slug = slugify(name);
    if (!slug) throw new CsvParseError(`cannot build a slug from "${name}"`, lineNumber);
    if (slugs.has(slug)) throw new CsvParseError(`duplicate country slug "${slug}"`, lineNumber);
    slugs.add(slug);

    const attributes: CountryRow["attributes"] = {};
    for (const column of ATTRIBUTE_COLUMNS) {
      attributes[column.key] = parseValue(column, cell(column.header), lineNumber);
    }
    const imageFile = columnIndex.has(IMAGE_HEADER) ? cell(IMAGE_HEADER) : "";
    if (imageFile && !/^[^/\\]+\.(png|jpe?g|webp)$/i.test(imageFile)) {
      throw new CsvParseError(`${IMAGE_HEADER} must be an image file name, got "${imageFile}"`, lineNumber);
    }
    countries.push({ name, slug, attributes, ...(imageFile && { imageFile }) });
  });

  if (countries.length === 0) throw new CsvParseError("CSV has no country rows");

  return { attributes: buildDefinitions(countries), countries };
}

function splitRow(line: string): string[] {
  return line.split(";").map((cell) => cell.trim());
}

function indexHeaders(headers: string[]): Map<string, number> {
  const index = new Map(headers.map((header, i) => [header, i]));
  const required = [NAME_HEADER, ...ATTRIBUTE_COLUMNS.map((column) => column.header)];
  const missing = required.filter((header) => !index.has(header));
  if (missing.length > 0) {
    throw new CsvParseError(`missing columns: ${missing.join(", ")}`, 1);
  }
  return index;
}

function parseValue(column: ColumnSpec, raw: string, line: number) {
  const fail = (expected: string): never => {
    throw new CsvParseError(`${column.header} must be ${expected}, got "${raw}"`, line);
  };

  switch (column.type) {
    case "number":
      return /^\d+$/.test(raw) ? Number(raw) : fail("a non-negative integer");
    case "boolean":
      if (raw === "true") return true;
      if (raw === "false") return false;
      return fail("true or false");
    case "exact":
      return raw || fail("a non-empty value");
    case "array": {
      const items = raw.split(",").map((item) => item.trim()).filter(Boolean);
      if (items.length === 0) return fail(`a list or "${NONE_VALUE}"`);
      if (items.includes(NONE_VALUE)) {
        return items.length === 1 ? [] : fail(`either "${NONE_VALUE}" or a list without it`);
      }
      return [...new Set(items)].sort();
    }
  }
}

function buildDefinitions(countries: readonly CountryRow[]): AttributeDefinition[] {
  return ATTRIBUTE_COLUMNS.map((column, order) =>
    attributeDefinitionSchema.parse({
      key: column.key,
      label: column.label,
      type: column.type,
      order,
      ...(column.withOptions && { options: collectOptions(countries, column.key) }),
    }),
  );
}

function collectOptions(countries: readonly CountryRow[], key: string): string[] {
  const values = new Set(countries.flatMap((country) => country.attributes[key] as string | string[]));
  return [...values].sort();
}
