"use client";

import { type FormEvent, type KeyboardEvent, useId, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { GuessOption } from "@/shared/guess.schema";

import { filterSuggestions } from "../guess-suggestions";

type GuessFormProps = {
  options: readonly GuessOption[];
  excludedSlugs: ReadonlySet<string>;
  disabled?: boolean;
  onGuess: (option: GuessOption) => void;
};

export function GuessForm({ options, excludedSlugs, disabled = false, onGuess }: GuessFormProps) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const suggestions = useMemo(
    () => filterSuggestions(query, options, excludedSlugs),
    [query, options, excludedSlugs],
  );
  const open = !disabled && !dismissed && query.trim() !== "";
  const activeOption = open ? suggestions[activeIndex] : undefined;

  const changeQuery = (value: string) => {
    setQuery(value);
    setActiveIndex(0);
    setDismissed(false);
  };

  const choose = (option: GuessOption | undefined) => {
    if (!option) return;
    changeQuery("");
    onGuess(option);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || query.trim() === "") return;
    choose(suggestions[activeIndex] ?? suggestions[0]);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setDismissed(true);
      return;
    }
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + step + suggestions.length) % suggestions.length);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative w-full max-w-md md:max-w-[50%]">
      <div className="flex gap-2">
        <Input
          role="combobox"
          aria-label="Country"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeOption ? optionId(listId, activeOption) : undefined}
          placeholder="Type a country..."
          autoComplete="off"
          spellCheck={false}
          value={query}
          disabled={disabled}
          onChange={(event) => changeQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => setDismissed(true)}
          onFocus={() => setDismissed(false)}
          className="h-auto rounded-[3px] border-[rgb(53,59,51)] bg-[rgb(205,212,203)] p-2 text-base text-black placeholder:text-neutral-500 focus-visible:border-[rgb(53,59,51)] focus-visible:shadow-[0_0_5px_rgb(0,0,0)] focus-visible:ring-0 disabled:bg-[rgb(205,212,203)] md:text-base"
        />
        <Button
          type="submit"
          disabled={disabled}
          className="h-auto rounded-md border-white bg-[rgb(51,56,49)] px-3 py-1.5 text-base font-normal text-white shadow-[0_12px_32px_rgba(0,0,0,0.85),0_2px_8px_rgba(0,0,0,0.5)] transition-transform duration-300 hover:scale-105 hover:bg-[rgb(51,56,49)]"
        >
          Submit
        </Button>
      </div>

      <ul
        id={listId}
        role="listbox"
        aria-label="Matching countries"
        hidden={!open}
        className="absolute top-full z-50 mt-2 max-h-[300px] w-full overflow-y-auto rounded-[3px] shadow-[0_2px_8px_rgba(0,0,0,0.1)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {suggestions.length > 0 ? (
          suggestions.map((option, index) => (
            <li
              key={option.slug}
              id={optionId(listId, option)}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(option)}
              className={cn(
                "cursor-pointer border border-white/15 bg-[#212529] px-4 py-2 text-white first:rounded-t-[3px] last:rounded-b-[3px]",
                index === activeIndex && "brightness-125",
              )}
            >
              {option.name}
            </li>
          ))
        ) : (
          <li
            role="option"
            aria-selected={false}
            aria-disabled
            className="rounded-[3px] border border-white/15 bg-[#212529] px-4 py-2 text-white"
          >
            There&apos;s no such country
          </li>
        )}
      </ul>
    </form>
  );
}

function optionId(listId: string, option: GuessOption): string {
  return `${listId}-${option.slug}`;
}
