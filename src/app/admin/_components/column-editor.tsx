"use client";

import { ArrowDown, ArrowUp, EyeOff, Pencil, Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supportsOptions } from "@/shared/admin.schema";
import { ATTRIBUTE_TYPES, type AttributeDefinition, type AttributeType } from "@/shared/game-config.schema";

import { changeColumn } from "../actions";
import { field, label, primary, secondary, useCatalogForm } from "./form";

const typeNames = { exact: "Text", array: "List", number: "Number", boolean: "Yes / No" };

export function ColumnEditor({ columns }: { columns: AttributeDefinition[] }) {
  const [editing, setEditing] = useState<AttributeDefinition | "new" | null>(null);
  const form = useCatalogForm(changeColumn, () => setEditing(null));

  function change(key: string, intent: "up" | "down" | "hide") {
    const data = new FormData();
    data.set("key", key);
    data.set("intent", intent);
    form.submit(data);
  }

  function open(column: typeof editing) {
    form.clear();
    setEditing(column);
  }

  const editor = editing && (
    <form method="post" onSubmit={form.onSubmit} onChange={form.clear}
      className="space-y-4 rounded-xl border border-[#d9c698]/30 bg-black/15 p-3">
      <ColumnFields column={editing === "new" ? undefined : editing} />
      {form.feedback}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className={primary} disabled={form.pending}>
          {form.pending ? "Saving…" : "Save column"}
        </Button>
        <Button type="button" className={secondary} onClick={() => open(null)}>Cancel</Button>
      </div>
      {editing !== "new" && (
        <div className="space-y-2 border-t border-white/15 pt-3">
          <p className="text-xs text-white/75">Hiding removes this column from the game but keeps country values.</p>
          <Button type="button" className={secondary} onClick={() => change(editing.key, "hide")}>
            <EyeOff aria-hidden />Hide column
          </Button>
        </div>
      )}
    </form>
  );

  return (
    <fieldset disabled={form.pending} className="min-w-0 space-y-3">
      {editing === "new" ? editor : (
        <Button className={secondary} disabled={!!editing} onClick={() => open("new")}>
          <Plus aria-hidden />Add column
        </Button>
      )}
      {!editing && form.feedback}
      <ol className="divide-y divide-white/10">
        {columns.map((column, index) => (
          <li key={column.key} className="space-y-2 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#d9c698] tabular-nums">{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p className="font-medium">{column.label}</p>
                <p className="text-xs text-white/70">{typeNames[column.type]} · {column.key}</p>
              </div>
              <div className="flex gap-1">
                <Button size="icon-lg" className={secondary} aria-label={`Move ${column.label} up`}
                  disabled={!!editing || index === 0} onClick={() => change(column.key, "up")}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button size="icon-lg" className={secondary} aria-label={`Move ${column.label} down`}
                  disabled={!!editing || index === columns.length - 1} onClick={() => change(column.key, "down")}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button size="icon-lg" className={secondary} aria-label={`Edit ${column.label}`}
                  disabled={!!editing} onClick={() => open(column)}>
                  <Pencil aria-hidden />
                </Button>
              </div>
            </div>
            {editing && editing !== "new" && editing.key === column.key && editor}
          </li>
        ))}
      </ol>
    </fieldset>
  );
}

function ColumnFields({ column }: { column?: AttributeDefinition }) {
  const [type, setType] = useState<AttributeType>(column?.type ?? "exact");
  return (
    <>
      <input type="hidden" name="intent" value={column ? "edit" : "add"} />
      {column ? <input type="hidden" name="key" value={column.key} /> : (
        <>
          <label className={label}>
            Key
            <Input className={field} name="key" placeholder="e.g. focusTree" required maxLength={64}
              pattern="[a-zA-Z][a-zA-Z0-9]*" title="Start with a letter. Use letters and numbers only." />
          </label>
          <label className={label}>
            Type
            <select className={field} name="type" value={type}
              onChange={(e) => setType(e.target.value as AttributeType)}>
              {ATTRIBUTE_TYPES.map((value) => <option key={value} value={value}>{typeNames[value]}</option>)}
            </select>
          </label>
          <p className="text-xs text-white/75">The key and type cannot be edited later.</p>
        </>
      )}
      <label className={label}>
        Label
        <Input className={field} name="label" defaultValue={column?.label} required maxLength={160} />
      </label>
      {supportsOptions(type) && (
        <label className={label}>
          Options
          <Input className={field} name="options" defaultValue={column?.options?.join(", ")}
            placeholder="Comma-separated, or blank for any value" />
        </label>
      )}
    </>
  );
}
