import PageHeader from "@/components/PageHeader";
import MediaLibrary from "@/components/MediaLibrary";
import MediaLibraryApi from "@/components/MediaLibraryApi";

export default function MediaLibraryPage() {
  return (
    <>
      <PageHeader title="Media Library" desc="Upload and manage images and files." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <MediaLibraryApi /> : <MediaLibrary />}
    </>
  );
}
