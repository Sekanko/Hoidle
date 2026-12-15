"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

import { ErrorCard } from "./error-card";

type SegmentErrorProps = {
  error: unknown;
  retry: () => void;
};

/** Body of the game routes' `error.tsx`; never shows the error message to the player. */
export function SegmentError({ error, retry }: SegmentErrorProps) {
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
