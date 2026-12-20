import PageHeader from "@/components/PageHeader";
import DataManager from "@/components/DataManager";
import DataManagerApi from "@/components/DataManagerApi";

export default function DataManagerPage() {
  return (
    <>
      <PageHeader title="Data Manager" desc="Upload JSON, pick how it looks on the client site, and save it." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <DataManagerApi /> : <DataManager />}
    </>
  );
}
