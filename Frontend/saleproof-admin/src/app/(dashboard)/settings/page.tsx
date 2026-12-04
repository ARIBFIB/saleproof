import PageHeader from "@/components/PageHeader";
import SettingsModules from "@/components/SettingsModules";

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" desc="Choose which optional tools appear in the admin." />
      <SettingsModules />
    </>
  );
}