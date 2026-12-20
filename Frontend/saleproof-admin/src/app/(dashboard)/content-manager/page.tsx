import PageHeader from "@/components/PageHeader";
import ContentEditor from "@/components/ContentEditor";
import ContentEditorApi from "@/components/ContentEditorApi";

export default function ContentManagerPage() {
  return (
    <>
      <PageHeader title="Content Manager" desc="Edit text and English/Urdu translations shown on the client site." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <ContentEditorApi /> : <ContentEditor />}
    </>
  );
}