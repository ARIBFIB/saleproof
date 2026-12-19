"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isClientError } from "@/lib/http";

// TanStack Query: caching, loading / error states and refetching for every API call (src/lib/api.ts).
export default function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            gcTime: 5 * 60_000,
            // Wrong password, no permission, not found: retrying will not help.
            retry: (count, err) => !isClientError(err) && count < 2,
          },
          // A save is never repeated automatically: it could create the same thing twice.
          mutations: { retry: false },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
