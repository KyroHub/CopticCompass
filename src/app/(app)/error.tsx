"use client";

import { AppRouteErrorBoundary } from "@/components/AppRouteErrorBoundary";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AppRouteErrorBoundary
      error={error}
      logContext="App route failed to render"
      reset={reset}
    />
  );
}
