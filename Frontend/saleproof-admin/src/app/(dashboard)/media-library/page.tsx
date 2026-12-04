import PageHeader from "@/components/PageHeader";
import MediaLibrary from "@/components/MediaLibrary";

export default function MediaLibraryPage() {
  return (
    <>
      <PageHeader title="Media Library" desc="Upload and manage images and files." />
      <MediaLibrary />
    </>
  );
}