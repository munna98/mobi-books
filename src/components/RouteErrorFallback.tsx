"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Home, RotateCcw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export interface RouteErrorFallbackProps {
  error: unknown;
  retry: () => void;
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}

function getErrorDetails(error: unknown): { message: string | null; digest: string | null } {
  if (!(error instanceof Error)) {
    return { message: null, digest: null };
  }
  const withDigest = error as Error & { digest?: string };
  return {
    message: error.message || null,
    digest: typeof withDigest.digest === "string" ? withDigest.digest : null,
  };
}

export function RouteErrorFallback({
  error,
  retry,
  title = "Something went wrong",
  description = "This page ran into an unexpected error. Your saved data is safe — you can retry loading this view or return to the dashboard.",
  backHref,
  backLabel = "Go back",
}: RouteErrorFallbackProps) {
  useEffect(() => {
    console.error("Route error boundary caught:", error);
  }, [error]);

  const { message, digest } = getErrorDetails(error);

  return (
    <div className="min-h-[50vh] flex items-center justify-center py-8 px-2">
      <Card className="w-full max-w-lg border-destructive/30">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2.5 text-destructive">
            <span className="flex items-center justify-center size-9 rounded-full bg-destructive/10 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <CardTitle className="text-lg">{title}</CardTitle>
          </div>
          <CardDescription>{description}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {(message || digest) && (
            <div className="rounded-lg bg-muted/70 border border-border/70 px-3 py-2.5 text-xs text-muted-foreground space-y-1 font-mono break-words">
              {message && <div>{message}</div>}
              {digest && <div>Error ID: {digest}</div>}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="button" onClick={() => retry()}>
              <RotateCcw className="w-4 h-4 mr-1.5" />
              Try again
            </Button>

            {backHref && (
              <Link href={backHref}>
                <Button type="button" variant="outline">
                  <ArrowLeft className="w-4 h-4 mr-1.5" />
                  {backLabel}
                </Button>
              </Link>
            )}

            <Link href="/">
              <Button type="button" variant="ghost">
                <Home className="w-4 h-4 mr-1.5" />
                Home
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
