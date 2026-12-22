import { Input } from "@/components/ui/input";
import type { AttributeDefinition } from "@/shared/game-config.schema";

import { field } from "./form";

type ValueInputProps = {
  column: Pick<AttributeDefinition, "type" | "options">;
  value: string;
  onChange: (value: string) => void;
  name?: string;
  required?: boolean;
  placeholder?: string;
  /** Names the field when no <label> does. */
  ariaLabel?: string;
};

/** A controlled field for one column value, written the way `attributeInputSchema` reads it. */
export function ValueInput({ column: { type, options }, value, onChange, name, required, placeholder, ariaLabel }: ValueInputProps) {
  const choices = type === "boolean"
    ? [["true", "Yes"], ["false", "No"]]
    : type === "exact" && options?.length ? options.map((option) => [option, option]) : null;

  if (choices) {
    return (
      <select className={field} aria-label={ariaLabel} name={name} required={required} value={value}
        onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>Choose…</option>
        {choices.map(([choice, text]) => <option key={choice} value={choice}>{text}</option>)}
      </select>
    );
  }
  return (
    <Input className={field} aria-label={ariaLabel} name={name} required={required} value={value}
      type={type === "number" ? "number" : "text"} step={type === "number" ? "any" : undefined}
      placeholder={placeholder ?? (type === "array" ? "None" : undefined)}
      onChange={(event) => onChange(event.target.value)} />
  );
}
