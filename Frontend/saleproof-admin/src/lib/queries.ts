import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api } from "@/lib/api";

// One place for query keys, so a mutation can refresh exactly the lists it changed.
//   qc.invalidateQueries({ queryKey: keys.users.all })
export const keys = {
  me: ["auth", "me"] as const,
  users: {
    all: ["users"] as const,
    list: (page: number, q = "", status = "") => ["users", "list", page, q, status] as const,
    summary: ["users", "summary"] as const,
  },
  permissions: ["permissions"] as const,
  content: ["content"] as const,
  publish: {
    all: ["publish"] as const,
    pending: ["publish", "pending"] as const,
    history: ["publish", "history"] as const,
  },
  shops: {
    all: ["shops"] as const,
    list: (page: number, q = "", status = "") => ["shops", "list", page, q, status] as const,
    check: (sub: string, exceptId = "") => ["shops", "check", sub, exceptId] as const,
  },
};

// keepPrevious: while the next page loads, keep showing the last one instead of an empty table.
type QueryOpts = { enabled?: boolean; staleTime?: number; refetchInterval?: number | false; keepPrevious?: boolean };

// Small wrappers so screens do not repeat fetch / loading / refresh code.
//   const users = useApiQuery<{ items: User[]; total: number }>(keys.users.list(page), "/admin/users?page=" + page);
//   const invite = useApiMutation<User, { email: string }>("POST", "/admin/users", { invalidate: [keys.users.all] });
export function useApiQuery<T>(key: QueryKey, path: string, opts: QueryOpts | boolean = {}) {
  const o: QueryOpts = typeof opts === "boolean" ? { enabled: opts } : opts;
  return useQuery({
    queryKey: key,
    // TanStack passes a signal, so a request is cancelled when the screen is left.
    queryFn: ({ signal }) => api<T>(path, { signal }),
    enabled: o.enabled ?? true,
    staleTime: o.staleTime,
    refetchInterval: o.refetchInterval,
    placeholderData: o.keepPrevious ? keepPreviousData : undefined,
  });
}

export function useApiMutation<T, B = unknown>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string | ((body: B) => string),
  // toBody: what goes in the request body when it is not the same as the value passed to mutate().
  opts: { invalidate?: QueryKey[]; onError?: (err: Error) => void; toBody?: (body: B) => unknown } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: B) =>
      api<T>(typeof path === "function" ? path(body) : path, {
        method,
        body: method === "DELETE" ? undefined : JSON.stringify(opts.toBody ? opts.toBody(body) : body),
      }),
    onSuccess: () => Promise.all((opts.invalidate ?? []).map((queryKey) => qc.invalidateQueries({ queryKey }))),
    onError: opts.onError,
  });
}
