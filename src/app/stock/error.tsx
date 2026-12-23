"use client";

import { RouteErrorFallback } from "@/components/RouteErrorFallback";

export default function StockError({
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
      title="Could not load stock view"
      description="There was a problem loading inventory data. Try again or return to Phone Stock."
      backHref="/stock/imeis"
      backLabel="Phone Stock"
    />
  );
}
