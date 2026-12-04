import PageHeader from "@/components/PageHeader";
import FeatureToggles from "@/components/FeatureToggles";

export default function FeatureTogglesPage() {
  return (
    <>
      <PageHeader title="Feature Toggles" desc="Turn client features on or off." />
      <FeatureToggles />
    </>
  );
}