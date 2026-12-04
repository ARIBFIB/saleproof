import PageHeader from "@/components/PageHeader";
import ContentEditor from "@/components/ContentEditor";

export default function ContentManagerPage() {
  return (
    <>
      <PageHeader title="Content Manager" desc="Edit text and English/Urdu translations shown on the client site." />
      <ContentEditor />
    </>
  );
}