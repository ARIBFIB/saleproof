import Link from "next/link";
import ShopIcon from "@/components/ShopIcon";
import { BASE_DOMAIN, STATUS_BADGE, STATUS_LABEL, type Shop } from "@/lib/shops";

export default function LatestShops({ shops }: { shops: Shop[] }) {
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>Latest Shops</h3>
          <span className="muted">Newest subdomains</span>
        </div>
        <Link href="/subdomain-manager" className="btn">Manage</Link>
      </div>
      {shops.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>No shops yet. Add one in Subdomain Manager.</p>
      ) : (
        <ul className="pop-list">
          {shops.map((s) => (
            <li key={s.id}>
              <ShopIcon name={s.name} icon={s.icon} />
              <div className="pop-body">
                <strong>{s.name}</strong>
                <span className="muted">{s.sub}.{BASE_DOMAIN}</span>
              </div>
              <div className="pop-end">
                <span className={"badge " + STATUS_BADGE[s.status]}>{STATUS_LABEL[s.status]}</span>
                <span className="muted">{s.created}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}