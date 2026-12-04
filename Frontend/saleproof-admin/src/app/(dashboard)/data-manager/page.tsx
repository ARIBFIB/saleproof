import PageHeader from "@/components/PageHeader";
import DataManager from "@/components/DataManager";

export default function DataManagerPage() {
  return (
    <>
      <PageHeader title="Data Manager" desc="Upload JSON, pick how it looks on the client site, and save it." />
      <DataManager />
    </>
  );
}