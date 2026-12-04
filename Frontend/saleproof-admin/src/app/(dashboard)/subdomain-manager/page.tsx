import PageHeader from "@/components/PageHeader";
import SubdomainManager from "@/components/SubdomainManager";
import ExportSiteData from "@/components/ExportSiteData";

export default function SubdomainManagerPage() {
  return (
    <>
      <PageHeader title="Subdomain Manager" desc="Create shops and map their subdomains on getsaleproof." />
      <SubdomainManager />
      <ExportSiteData />
    </>
  );
}