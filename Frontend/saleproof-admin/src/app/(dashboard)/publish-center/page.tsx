import PageHeader from "@/components/PageHeader";
import PublishCenter from "@/components/PublishCenter";
import PublishCenterApi from "@/components/PublishCenterApi";

export default function PublishCenterPage() {
  return (
    <>
      <PageHeader title="Publish Center" desc="Review drafts, publish, and roll back." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <PublishCenterApi /> : <PublishCenter />}
    </>
  );
}