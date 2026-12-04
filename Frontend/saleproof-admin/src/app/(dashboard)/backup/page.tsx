import PageHeader from "@/components/PageHeader";
import BackupRestore from "@/components/BackupRestore";

export default function BackupPage() {
  return (
    <>
      <PageHeader title="Backup & Restore" desc="Save everything from this admin to a file, or bring it back from one." />
      <BackupRestore />
    </>
  );
}