import PageHeader from "@/components/PageHeader";
import ComponentDesigner from "@/components/ComponentDesigner";

export default function Page() {
  return (
    <>
      <PageHeader title="Component Designer" desc="Pick ready-made designs for buttons, animated backgrounds and other parts of the client site." />
      <ComponentDesigner />
    </>
  );
}
