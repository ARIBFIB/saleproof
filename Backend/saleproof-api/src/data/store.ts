import type { DatasetOptions, Row } from "./layouts.ts";

export type DatasetRecord = {
  id: string;
  name: string;
  layout: string;
  map: Record<string, string>;
  // Only the "custom" format has options (null for the others).
  options: DatasetOptions | null;
  // Number of columns found in the data.
  fields: number;
  records: number;
  published: boolean;
  createdAt: Date | null;
  publishedAt: Date | null;
};
export type DatasetFull = DatasetRecord & { rows: Row[] };

export type DatasetListQuery = {
  page: number;
  limit: number;
  sort: string;
  search?: string;
  layout?: string;
  status?: "draft" | "published";
};

export type DatasetStats = { total: number; published: number; drafts: number; records: number; formats: number };

export type DatasetStore = {
  listDatasets(q: DatasetListQuery): Promise<{ items: DatasetRecord[]; total: number }>;
  stats(): Promise<DatasetStats>;
  findDataset(id: string): Promise<DatasetFull | null>;
  datasetExists(id: string): Promise<boolean>;
  createDataset(input: {
    name: string;
    layout: string;
    map: Record<string, string>;
    rows: Row[];
    fields: number;
    options: DatasetOptions | null;
    by: string;
  }): Promise<DatasetRecord>;
  // Only a draft can be changed. Returns null when there is no such draft.
  updateDraft(
    id: string,
    patch: { name?: string; layout?: string; map?: Record<string, string>; options?: DatasetOptions | null },
  ): Promise<DatasetRecord | null>;
  deleteDataset(id: string): Promise<boolean>;
  // For Publish Center.
  listDrafts(): Promise<{ id: string; name: string }[]>;
  publishDrafts(ids: string[]): Promise<number>;
  deleteDrafts(ids: string[]): Promise<number>;
};
