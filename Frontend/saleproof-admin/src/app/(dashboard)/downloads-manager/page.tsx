import PageHeader from "@/components/PageHeader";
import DownloadsManager from "@/components/DownloadsManager";

export default function DownloadsManagerPage() {
  return (
    <>
      <PageHeader title="App Downloads" desc="Upload .exe, .apk, .ipa or any file and show it as a download on the client site." />
      <DownloadsManager />
    </>
  );
}