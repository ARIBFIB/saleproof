import PageHeader from "@/components/PageHeader";
import SubdomainManager from "@/components/SubdomainManager";
import SubdomainManagerApi from "@/components/SubdomainManagerApi";
import Link from "next/link";

export default function SubdomainManagerPage() {
  return (
    <>
      <PageHeader title="Subdomain Manager" desc="Create shops and map their subdomains on getsaleproof." />
      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <SubdomainManagerApi /> : <SubdomainManager />}
      <p className="muted notice">
        Export site data moved to <Link href="/settings?tab=backup">Settings &gt; Backup &amp; Export</Link>.
      </p>
    </>
  );
}