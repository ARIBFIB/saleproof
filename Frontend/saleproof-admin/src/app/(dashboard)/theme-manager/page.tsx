import PageHeader from "@/components/PageHeader";
import ThemeEditor from "@/components/ThemeEditor";

export default function Page() {
  return (
    <>
      <PageHeader title="Theme Manager" desc="Colors, fonts, logo and light/dark mode." />
      <ThemeEditor />
    </>
  );
}