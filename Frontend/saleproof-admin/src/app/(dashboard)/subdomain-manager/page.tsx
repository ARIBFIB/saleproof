import PageHeader from "@/components/PageHeader";
import SubdomainManager from "@/components/SubdomainManager";
import Link from "next/link";

export default function SubdomainManagerPage() {
  return (
    <>
      <PageHeader title="Subdomain Manager" desc="Create shops and map their subdomains on getsaleproof." />
      <SubdomainManager />
      <p className="muted notice">
        Export site data moved to <Link href="/settings?tab=backup">Settings &gt; Backup &amp; Export</Link>.
      </p>
    </>
  );
}