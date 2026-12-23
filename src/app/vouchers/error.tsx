"use client";

import { RouteErrorFallback } from "@/components/RouteErrorFallback";

export default function VouchersError({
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
      title="Could not load voucher"
      description="There was a problem loading this voucher view. Your saved entries are unaffected."
      backHref="/vouchers"
      backLabel="Find Voucher"
    />
  );
}
