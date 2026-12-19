import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api } from "@/lib/api";

// Small wrappers so screens do not repeat fetch / loading / refresh code.
//   const users = useApiQuery<{ items: User[]; total: number }>(["users", page], "/admin/users?page=" + page);
//   const invite = useApiMutation<User, { email: string }>("POST", "/admin/users", { invalidate: [["users"]] });
export function useApiQuery<T>(key: QueryKey, path: string, enabled = true) {
  return useQuery({ queryKey: key, queryFn: () => api<T>(path), enabled });
}

export function useApiMutation<T, B = unknown>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string | ((body: B) => string), opts: { invalidate?: QueryKey[] } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: B) =>
      api<T>(typeof path === "function" ? path(body) : path, { method, body: method === "DELETE" ? undefined : JSON.stringify(body) }),
    onSuccess: () => Promise.all((opts.invalidate ?? []).map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
