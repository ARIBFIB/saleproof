import Link from "next/link";
import Icon from "@/components/Icon";
import OverviewBoard from "@/components/OverviewBoard";
import OverviewBoardApi from "@/components/OverviewBoardApi";
import PageHeader from "@/components/PageHeader";

export default function OverviewPage() {
  return (
    <>
      <PageHeader title="Overview" desc="Control the client frontend from one place." />

      <div className="quick">
        <Link href="/publish-center" className="btn btn-primary">
          <Icon name="upload" size={18} /> Publish changes
        </Link>
        <Link href="/content-manager" className="btn">
          <Icon name="plus" size={18} /> Edit content
        </Link>
        <Link href="/media-library" className="btn">
          <Icon name="image" size={18} /> Upload media
        </Link>
      </div>

      {process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <OverviewBoardApi /> : <OverviewBoard />}
    </>
  );
}