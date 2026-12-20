import PageHeader from "@/components/PageHeader";
import AdsManager from "@/components/AdsManager";
import AdsManagerApi from "@/components/AdsManagerApi";

export default function AdsManagerPage() {
  return (
    <>
      <PageHeader title="Ads Manager" desc="Create banners and choose where they show on client sites." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <AdsManagerApi /> : <AdsManager />}
    </>
  );
}