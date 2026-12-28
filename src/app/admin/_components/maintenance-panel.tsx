"use client";

import { Play, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { changeMaintenance } from "../actions";
import { primary } from "./form";

export function MaintenancePanel({ active }: { active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await changeMaintenance(!active);
      if (result.ok) router.refresh();
      else setError(result.message);
    });
  }

  return (
    <section
      aria-label="Maintenance"
      className={`mb-5 rounded-[15px] border p-4 text-white shadow-[0_4px_8px_black] sm:px-6 ${
        active ? "border-[#d9c698] bg-[#4a4228]" : "border-black/40 bg-[#333831]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-semibold">{active ? "Maintenance is on" : "The game is live"}</h2>
          <p className="mt-1 text-sm text-white/80">
            {active
              ? "Players can't play. Edit the catalog, then reopen the game."
              : "The catalog is read-only. Start maintenance to pause the game and edit it."}
          </p>
        </div>
        <Button className={primary} disabled={pending} onClick={toggle}>
          {active ? <Play aria-hidden /> : <Wrench aria-hidden />}
          {active ? "End maintenance" : "Start maintenance"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-950/70 px-3 py-2 text-sm text-red-100">{error}</p>
      )}
    </section>
  );
}
