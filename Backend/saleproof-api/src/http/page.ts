// Shared by every list endpoint: ?page=1&limit=20&sort=-createdAt&search=text
export const pageQuerySchema = {
  page: { type: "integer", minimum: 1, maximum: 100000, default: 1 },
  limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
} as const;

export function pageMeta(page: number, limit: number, total: number) {
  return { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}
