import PageHeader from "@/components/PageHeader";
import Integrations from "@/components/Integrations";

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader title="Integrations" desc="Payment, login, ads, messaging, storage and backend credentials." />
      <Integrations />
    </>
  );
}