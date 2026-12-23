"use client";

import { RouteErrorFallback } from "@/components/RouteErrorFallback";

export default function ReportsError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteErrorFallback
      error={error}
      retry={retry}
      title="Could not load report"
      description="There was a problem generating this report. You can retry or return to the Reports hub."
      backHref="/reports"
      backLabel="All Reports"
    />
  );
}
