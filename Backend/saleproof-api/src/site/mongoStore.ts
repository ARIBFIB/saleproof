import mongoose from "mongoose";
import type { SiteDoc, SiteStore } from "./store.ts";

const siteDocSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    draft: { type: mongoose.Schema.Types.Mixed, default: null },
    live: { type: mongoose.Schema.Types.Mixed, default: null },
    // Goes up on every change. Publishing only works if it is still the number that was read.
    rev: { type: Number, default: 0 },
    draftUpdatedAt: { type: Date, default: null },
    draftBy: { type: String, default: null },
    liveUpdatedAt: { type: Date, default: null },
    liveBy: { type: String, default: null },
  },
  { timestamps: true, minimize: false },
);

export const SiteDocModel = mongoose.model("SiteDoc", siteDocSchema);

export async function ensureSiteIndexes(): Promise<void> {
  await SiteDocModel.init();
}

type Raw = {
  key: string;
  draft?: unknown;
  live?: unknown;
  rev?: number;
  draftUpdatedAt?: Date | null;
  liveUpdatedAt?: Date | null;
  liveBy?: string | null;
};

const toDoc = (key: string, d: Raw | null): SiteDoc => ({
  key,
  draft: d?.draft ?? null,
  live: d?.live ?? null,
  rev: d?.rev ?? 0,
  draftUpdatedAt: d?.draftUpdatedAt ?? null,
  liveUpdatedAt: d?.liveUpdatedAt ?? null,
  liveBy: d?.liveBy ?? null,
});

export const mongoSiteStore: SiteStore = {
  async getDoc(key) {
    return toDoc(key, await SiteDocModel.findOne({ key }).lean());
  },
  async setDraft(key, draft, by) {
    const d = await SiteDocModel.findOneAndUpdate(
      { key },
      { $set: { draft, draftUpdatedAt: draft === null ? null : new Date(), draftBy: draft === null ? null : by }, $inc: { rev: 1 } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    return toDoc(key, d);
  },
  async publish(key, rev, live, by) {
    // A doc that was never saved has no row yet (rev 0), so there is nothing to publish.
    const d = await SiteDocModel.findOneAndUpdate(
      { key, rev },
      { $set: { live, draft: null, draftUpdatedAt: null, draftBy: null, liveUpdatedAt: new Date(), liveBy: by }, $inc: { rev: 1 } },
      { returnDocument: "after" },
    ).lean();
    return d ? toDoc(key, d) : null;
  },
};
