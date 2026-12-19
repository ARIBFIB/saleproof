// One record per connected service (stripe, google-login...). Values of secret fields are kept encrypted.
export type IntegrationRecord = {
  serviceId: string;
  enabled: boolean;
  // Plain text for normal fields, "v1:..." (encrypted) for the keys listed in secretKeys.
  values: Record<string, string>;
  secretKeys: string[];
  updatedAt: Date;
  updatedBy: string;
};

export type IntegrationStore = {
  list(): Promise<IntegrationRecord[]>;
  get(serviceId: string): Promise<IntegrationRecord | null>;
  upsert(rec: Omit<IntegrationRecord, "updatedAt">): Promise<IntegrationRecord>;
  remove(serviceId: string): Promise<boolean>;
};