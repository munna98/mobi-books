"use client";

import { RouteErrorFallback } from "@/components/RouteErrorFallback";

export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <RouteErrorFallback error={error} retry={retry} />;
}
