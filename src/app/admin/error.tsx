"use client";

import { ErrorCard } from "@/components/feedback/error-card";
import { Button } from "@/components/ui/button";

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorCard title="Something went wrong" subtitle="The catalog is unavailable.">
      <Button onClick={retry}>Try again</Button>
    </ErrorCard>
  );
}
