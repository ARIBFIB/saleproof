// A module that keeps its own drafts (like Data Manager and Downloads) joins Publish Center with one of these.
// siteRoutes asks each hook what is waiting, and publishes or throws away its drafts together with the rest.
export type PublishHook = {
  id: string;
  pending(): Promise<{ title: string; meta: string } | null>;
  publish(): Promise<void>;
  discard(): Promise<void>;
};

// Every scope name Publish Center accepts besides content, theme and datasets. A new module adds its name here.
export const HOOK_IDS = ["downloads"];
