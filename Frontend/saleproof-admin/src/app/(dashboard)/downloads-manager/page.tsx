import PageHeader from "@/components/PageHeader";
import DownloadsManager from "@/components/DownloadsManager";
import DownloadsManagerApi from "@/components/DownloadsManagerApi";

export default function DownloadsManagerPage() {
  return (
    <>
      <PageHeader title="App Downloads" desc="Upload .exe, .apk, .ipa or any file and show it as a download on the client site." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <DownloadsManagerApi /> : <DownloadsManager />}
    </>
  );
}
