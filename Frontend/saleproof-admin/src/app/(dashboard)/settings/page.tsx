import PageHeader from "@/components/PageHeader";
import SettingsHub from "@/components/SettingsHub";

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" desc="Optional tools, client features, team access and system tools in one place." />
      <SettingsHub />
    </>
  );
}