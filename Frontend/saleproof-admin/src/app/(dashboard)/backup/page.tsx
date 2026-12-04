import RedirectTo from "@/components/RedirectTo";

// This page moved into Settings. The old address still works.
export default function Page() {
  return <RedirectTo to="/settings?tab=backup" />;
}
