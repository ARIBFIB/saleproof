import Icon from "@/components/Icon";
import type { Stat } from "@/lib/mock";

export default function MiniStat({ label, value, delta, icon, tone }: Stat & { tone: "dark" | "light" }) {
  return (
    <div className={"mini-stat mini-" + tone}>
      <span className="mini-icon"><Icon name={icon} size={22} /></span>
      <div className="mini-body">
        <div className="mini-value">{value}</div>
        <div className="mini-label">{label}</div>
      </div>
      {delta ? <span className="mini-delta">{delta}</span> : null}
    </div>
  );
}