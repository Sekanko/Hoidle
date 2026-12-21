import type { AttributeValue } from "@/shared/guess.schema";

export const MISSING_VALUE = "—";

export function formatAttributeValue(value: AttributeValue | undefined): string {
  if (value === undefined) return MISSING_VALUE;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "None";
  return String(value);
}

/** Shrinks long values so they fit the fixed-height result cells. */
export function valueTextClass(text: string): string {
  if (text.length <= 12) return "text-lg";
  if (text.length <= 24) return "text-[15px] leading-snug";
  if (text.length <= 48) return "text-xs leading-tight";
  if (text.length <= 72) return "text-[10px] leading-tight";
  return "text-[9px] leading-tight";
}
