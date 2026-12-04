import Icon from "@/components/Icon";
import type { Stat } from "@/lib/mock";

export default function StatCard({ label, value, delta, icon, variant }: Stat) {
  return (
    <div className={"stat-card stat-" + variant}>
      <span className="stat-icon"><Icon name={icon} size={22} /></span>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {delta ? (
        <div className="stat-delta">
          <Icon name="arrowUp" size={14} /> {delta}
        </div>
      ) : null}
    </div>
  );
}