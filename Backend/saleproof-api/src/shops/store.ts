export type ShopStatus = "live" | "pending" | "paused";
export type ShopRecord = {
  id: string;
  name: string;
  city: string;
  sub: string;
  status: ShopStatus;
  icon: string | null;
  // Which saved data set this shop shows (the Data Manager comes in a later change).
  datasetId: string | null;
  createdAt: Date | null;
};

export class DuplicateSubError extends Error {
  constructor() {
    super("This subdomain is already taken.");
    this.name = "DuplicateSubError";
  }
}

export type ShopListQuery = {
  page: number;
  limit: number;
  sort: string;
  search?: string;
  status?: ShopStatus;
};

export type ShopPatch = {
  name?: string;
  city?: string;
  sub?: string;
  status?: ShopStatus;
  icon?: string | null;
  datasetId?: string | null;
};

export type ShopStore = {
  listShops(q: ShopListQuery): Promise<{ items: ShopRecord[]; total: number }>;
  countByStatus(): Promise<Record<ShopStatus, number>>;
  findShop(id: string): Promise<ShopRecord | null>;
  findShopBySub(sub: string): Promise<ShopRecord | null>;
  createShop(input: { name: string; city: string; sub: string; icon: string | null }): Promise<ShopRecord>;
  updateShop(id: string, patch: ShopPatch): Promise<ShopRecord | null>;
  deleteShop(id: string): Promise<boolean>;
  // How many shops show each data set: { datasetId: number }. Data sets nobody uses are left out.
  countByDatasets(ids: string[]): Promise<Record<string, number>>;
};
