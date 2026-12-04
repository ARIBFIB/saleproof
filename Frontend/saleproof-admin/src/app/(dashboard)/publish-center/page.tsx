import PageHeader from "@/components/PageHeader";
import PublishCenter from "@/components/PublishCenter";

export default function PublishCenterPage() {
  return (
    <>
      <PageHeader title="Publish Center" desc="Review drafts, publish, and roll back." />
      <PublishCenter />
    </>
  );
}