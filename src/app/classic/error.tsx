"use client";

import { useEffect } from "react";

import { ErrorCard } from "@/components/feedback/error-card";
import { Button } from "@/components/ui/button";

export default function ClassicError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorCard title="Oops!" subtitle="Something went wrong">
      <p>We couldn&apos;t load today&apos;s game.</p>
      <Button onClick={() => retry()} className="h-auto px-4 py-2 text-base">
        Try again
      </Button>
    </ErrorCard>
  );
}
